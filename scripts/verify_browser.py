#!/usr/bin/env python3
"""Offline file:// regression with an already installed headless Chromium."""
from __future__ import annotations

import argparse
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse

try:
    from playwright.sync_api import Error, expect, sync_playwright
except ImportError:
    print("browser check unavailable: Playwright is not installed")
    raise SystemExit(2)

ROOT = Path(__file__).resolve().parents[1]
HOME = (ROOT / "index.html").as_uri()
GALLERY = (ROOT / "assets" / "DSGym" / "index.html").as_uri()
WIDTHS = (1366, 768, 390, 320)
VISIBLE = ".result:visible"


def visible_parts(page) -> list[str]:
    return page.locator(f"{VISIBLE} .result-link").evaluate_all("links => links.map(link => link.getAttribute('href'))")


def assert_browse(page, browse_order: list[str]) -> None:
    expect(page.locator(VISIBLE)).to_have_count(48)
    expect(page.locator(".search-status")).to_have_text("显示全部 48 个部件")
    expect(page.locator("[data-no-results]")).to_be_hidden()
    expect(page.locator("#component-clear")).to_be_disabled()
    assert visible_parts(page) == browse_order


def query_value(page) -> list[str] | None:
    return parse_qs(urlparse(page.url).query).get("q")


def assert_home_layout(page, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 844})
    page.goto(HOME, wait_until="load")
    assert page.locator("body").evaluate("node => node.scrollWidth <= window.innerWidth")
    assert page.locator(".paper-card").first.bounding_box()["y"] < page.locator("#component-index").bounding_box()["y"]
    expect(page.locator(".paper-card")).to_have_count(2)
    assert page.locator(".paper-card img").evaluate_all("imgs => imgs.every(img => img.complete && img.naturalWidth > 0)")
    browse_order = page.locator(".result-link").evaluate_all("links => links.map(link => link.getAttribute('href'))")
    assert len(browse_order) == len(set(browse_order)) == 48
    assert_browse(page, browse_order)

    query = page.locator("#component-query")
    query.fill("漏斗")
    expect(page.locator(VISIBLE)).to_have_count(4)
    assert [link.rsplit("#", 1)[1] for link in visible_parts(page)][0] == "funnel"
    assert {link.rsplit("#", 1)[1] for link in visible_parts(page)} == {"formats", "funnel", "task", "bubble"}
    page.locator("#component-clear").click()
    assert_browse(page, browse_order)
    expect(query).to_have_value("")
    expect(query).to_be_focused()
    assert query_value(page) is None


def assert_home_interactions(page) -> None:
    page.goto(HOME + "?from=local#component-index", wait_until="load")
    browse_order = visible_parts(page)
    query = page.locator("#component-query")
    query.click()
    query.press_sequentially("DSGym lock", delay=2)
    expect(query).to_have_value("DSGym lock")
    expect(page.locator(VISIBLE)).to_have_count(1)
    expect(page.locator(f"{VISIBLE} strong")).to_have_text("数据文件夹上的锁")
    query.press("Enter")
    assert query_value(page) == ["DSGym lock"]
    page.go_back()
    expect(query).to_have_value("")
    assert_browse(page, browse_order)
    page.go_forward()
    expect(query).to_have_value("DSGym lock")
    expect(page.locator(VISIBLE)).to_have_count(1)

    query.press("Escape")
    assert_browse(page, browse_order)
    assert query_value(page) is None
    assert parse_qs(urlparse(page.url).query).get("from") == ["local"]
    assert urlparse(page.url).fragment == "component-index"
    query.dispatch_event("compositionstart")
    query.evaluate("node => { node.value = 'zhidu'; node.dispatchEvent(new Event('input')); }")
    assert_browse(page, browse_order)
    query.evaluate("node => { node.value = '只读'; node.dispatchEvent(new CompositionEvent('compositionend')); }")
    expect(page.locator(VISIBLE)).to_have_count(2)
    assert query_value(page) == ["只读"]

    query.fill("完全不存在的术语")
    expect(page.locator(VISIBLE)).to_have_count(0)
    expect(page.locator("[data-no-results]")).to_be_visible()
    page.locator("[data-no-results-clear]").click()
    assert_browse(page, browse_order)
    expect(query).to_be_focused()

    query.fill("DSGym lock")
    page.locator(f"{VISIBLE} .result-link").click()
    assert page.url.endswith("assets/DSGym/index.html#lock")
    expect(page.locator("#intro[open]")).to_be_visible()
    page.go_back()
    expect(query).to_have_value("DSGym lock")
    expect(page.locator(VISIBLE)).to_have_count(1)
    assert query_value(page) == ["DSGym lock"]


def assert_deep_links(page) -> None:
    page.goto(GALLERY + "#source", wait_until="load")
    expect(page.locator("#intro[open]")).to_be_visible()
    expect(page.locator("#part-title")).to_have_text("来源标记")
    page.goto(GALLERY, wait_until="load")
    page.locator('.part[href="#source"]').click()
    expect(page.locator("#intro[open]")).to_be_visible()
    page.go_back()
    expect(page.locator("#intro[open]")).to_have_count(0)
    page.go_forward()
    expect(page.locator("#intro[open]")).to_be_visible()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--executable-path", default=os.environ.get("CHROME_PATH"))
    parser.add_argument("--channel", choices=("chrome", "chromium"))
    args = parser.parse_args()
    launch_options = {"headless": True}
    if args.executable_path:
        launch_options["executable_path"] = args.executable_path
    elif args.channel:
        launch_options["channel"] = args.channel

    with sync_playwright() as playwright:
        try:
            browser = playwright.chromium.launch(**launch_options)
        except Error:
            print("browser check unavailable: Chromium could not launch in this environment")
            return 2
        with browser.new_context(offline=True, viewport={"width": 390, "height": 844}) as context:
            context.route("http*://**/*", lambda route: route.abort())
            page = context.new_page()
            for width in WIDTHS:
                assert_home_layout(page, width)
                print(f"{width}px: 48 initial, 4 ranked, 48 restored")
            assert_home_interactions(page)
            assert_deep_links(context.new_page())
        with browser.new_context(java_script_enabled=False, offline=True, viewport={"width": 320, "height": 844}) as context:
            context.route("http*://**/*", lambda route: route.abort())
            static_page = context.new_page()
            static_page.goto(HOME, wait_until="load")
            expect(static_page.locator(VISIBLE)).to_have_count(48)
            expect(static_page.locator(".result-link").first).to_be_visible()
            expect(static_page.locator(".paper-card").first).to_be_visible()
        browser.close()
    print("browser checked file:// layout, keyboard, synthetic composition, history, deep links, and no-script fallback")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
