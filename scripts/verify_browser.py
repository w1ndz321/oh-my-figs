#!/usr/bin/env python3
"""Run file:// interaction checks with an existing Playwright-compatible Chrome."""
from __future__ import annotations

import argparse
import os
from pathlib import Path
from urllib.parse import parse_qs, urlparse

try:
    from playwright.sync_api import sync_playwright
except Exception as exc:
    print(f"browser check unavailable: {exc}")
    raise SystemExit(2)

ROOT = Path(__file__).resolve().parents[1]
HOME = (ROOT / "index.html").as_uri()
GALLERY = (ROOT / "assets" / "DSGym" / "index.html").as_uri()


def assert_home_layout(page, width: int) -> None:
    page.set_viewport_size({"width": width, "height": 844})
    page.goto(HOME, wait_until="load")
    assert page.locator("body").evaluate("node => node.scrollWidth <= window.innerWidth")
    assert page.locator(".paper-card").first.bounding_box()["y"] < page.locator("#component-index").bounding_box()["y"]
    assert page.locator(".paper-card").count() == 2
    assert page.locator(".paper-card img").evaluate_all(
        "imgs => imgs.every(img => img.complete && img.naturalWidth > 0)"
    )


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

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(**launch_options)
            page = browser.new_page(viewport={"width": 390, "height": 844})
            for width in (1366, 390, 320):
                assert_home_layout(page, width)

            page.goto(HOME, wait_until="load")
            assert page.locator(".result").count() == 48
            assert page.locator(".search-status").inner_text() == "显示全部 48 个部件"
            assert page.locator("#component-query").is_visible()

            query = page.locator("#component-query")
            query.click()
            query.press_sequentially("DSGym lock", delay=2)
            assert query.input_value() == "DSGym lock"
            assert page.locator(".result:not([hidden])").count() == 1
            assert page.locator(".result:not([hidden]) .result-link strong").inner_text() == "数据文件夹上的锁"
            assert parse_qs(urlparse(page.url).query)["q"] == ["DSGym lock"]

            query.fill("两处数据集旁边表示只读的锁")
            assert page.locator(".result:not([hidden])").count() >= 1
            assert page.locator(".result:not([hidden]) .result-link strong").first.inner_text() == "数据文件夹上的锁"
            query.fill("第三季度 40% 不健康商机报告")
            assert page.locator(".result:not([hidden]) .result-link strong").first.inner_text() == "带数字的报告"
            query.fill("只读")
            assert page.locator(".result:not([hidden])").count() == 2
            query.fill("漏斗")
            assert page.locator(".result:not([hidden])").count() == 4
            assert {href.rsplit("#", 1)[1] for href in page.locator(".result:not([hidden]) a").evaluate_all("links => links.map(link => link.href)")} == {"formats", "funnel", "task", "bubble"}

            query.fill("完全不存在的术语")
            assert page.locator(".result:not([hidden])").count() == 0
            assert page.locator("[data-no-results]").is_visible()
            page.locator("[data-no-results-clear]").click()
            assert page.locator(".result:not([hidden])").count() == 48
            assert query.input_value() == ""
            assert page.locator("#component-clear").is_disabled()
            assert page.locator("#component-query").evaluate("node => document.activeElement === node")
            assert "q=" not in page.url

            page.locator("#component-query").fill("DSGym lock")
            page.locator(".result:not([hidden]) .result-link").click()
            assert page.url.endswith("assets/DSGym/index.html#lock")
            page.go_back(wait_until="load")
            assert page.url.startswith(HOME)
            assert query.input_value() == "DSGym lock"
            assert page.locator(".result:not([hidden])").count() == 1

            gallery = browser.new_page(viewport={"width": 390, "height": 844})
            gallery.goto(GALLERY + "#source", wait_until="load")
            assert gallery.locator("#intro[open]").is_visible()
            assert gallery.locator("#part-title").inner_text() == "来源标记"
            gallery.goto(GALLERY, wait_until="load")
            gallery.locator('.part[href="#source"]').click()
            assert gallery.locator("#intro[open]").is_visible()
            gallery.go_back(wait_until="load")
            assert not gallery.locator("#intro[open]").is_visible()
            gallery.go_forward(wait_until="load")
            assert gallery.locator("#intro[open]").is_visible()

            no_script = browser.new_context(java_script_enabled=False, viewport={"width": 320, "height": 844})
            static_page = no_script.new_page()
            static_page.goto(HOME, wait_until="load")
            assert static_page.locator(".result").count() == 48
            assert static_page.locator(".result-link").first.is_visible()
            assert static_page.locator(".paper-card").first.is_visible()
            no_script.close()
            gallery.close()
            browser.close()
    except Exception as exc:
        print(f"browser check unavailable or failed: {exc}")
        raise SystemExit(2)
    print("browser checked file:// keyboard search, composition-aware input, 1366/390/320 layout, reset focus, deep-link back/forward, and no-script fallback")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
