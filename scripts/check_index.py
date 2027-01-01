#!/usr/bin/env python3
"""Regression checks for the generated cross-paper component index."""
from __future__ import annotations

import html
import json
import re
import struct
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_index
from search_index import SearchDocument, rank

EXPECTED_PAPERS = {"DSGym": 32, "DAComp": 16}
EXPECTED_GROUPS = {
    ("DSGym", "tasks"): 8,
    ("DSGym", "interaction"): 6,
    ("DSGym", "execution"): 18,
    ("DAComp", "architecture"): 4,
    ("DAComp", "implementation"): 4,
    ("DAComp", "evolution"): 4,
    ("DAComp", "analysis"): 4,
}


def png_size(path: Path) -> tuple[int, int]:
    with path.open("rb") as stream:
        header = stream.read(24)
    if header[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError(f"not a PNG: {path}")
    return struct.unpack(">II", header[16:24])


def home_fragment() -> str:
    source = build_index.HOME.read_text(encoding="utf-8")
    pattern = re.compile(re.escape(build_index.START) + r"\n([\s\S]*?)\n" + re.escape(build_index.END))
    match = pattern.search(source)
    if not match:
        raise AssertionError("homepage component markers are missing")
    return match.group(1)


def check_generated(entries: list[build_index.Entry]) -> None:
    expected = build_index.render(entries)
    source = build_index.HOME.read_text(encoding="utf-8")
    assert build_index.update_home(expected, check=True), "homepage is stale"
    assert source.count(build_index.START) == 1
    assert source.count(build_index.END) == 1


def check_gallery_geometry(entries: list[build_index.Entry]) -> None:
    for page in build_index.PAGES:
        paper = page.parent.name
        width, height = png_size(page.parent / ("figure2.png" if paper == "DSGym" else "figure1.png"))
        source = page.read_text(encoding="utf-8")
        for article_id, raw in re.findall(r'<article id="([^"]+)" data-areas="([^"]+)"', source):
            areas = json.loads(html.unescape(raw))
            assert areas, f"empty location for {paper}#{article_id}"
            for area in areas:
                assert len(area) == 4 and all(isinstance(value, int) for value in area)
                x, y, box_width, box_height = area
                assert x >= 0 and y >= 0 and box_width > 0 and box_height > 0
                assert x + box_width <= width and y + box_height <= height


def check_home_links(entries: list[build_index.Entry]) -> None:
    fragment = home_fragment()
    cards = re.findall(
        r'<article class="result" data-search="([^"]+)"[^>]*>\s*'
        r'<a class="result-link" href="([^"]+)">\s*'
        r'<span class="result-image"><img src="([^"]+)" alt="([^"]*)"',
        fragment,
    )
    assert len(cards) == len(entries) == 48, f"expected 48 cards, found {len(cards)}"
    expected_hrefs = {entry.href for entry in entries}
    actual_hrefs = {html.unescape(href) for _, href, _, _ in cards}
    assert actual_hrefs == expected_hrefs, "homepage deep links do not match gallery articles"
    assert len(actual_hrefs) == len(cards), "duplicate homepage deep link"
    for _, href, image, alt in cards:
        href = html.unescape(href)
        image = html.unescape(image)
        assert (ROOT / image).is_file(), f"missing index image: {image}"
        assert alt.strip(), f"missing alt text for {href}"
        assert href.startswith("assets/") and "#" in href
    lowered = fragment.lower()
    for marker in ("javascript:", "data:text/html", "<script", "onerror=", "onload="):
        assert marker not in lowered, f"unsafe marker in generated fragment: {marker}"


def check_search_semantics(entries: list[build_index.Entry]) -> None:
    def matches(query: str) -> list[build_index.Entry]:
        parts = query.casefold().split()
        return [entry for entry in entries if all(part in build_index.search_blob(entry).casefold() for part in parts)]

    funnel = matches("漏斗")
    assert len(funnel) == 4, f"漏斗 should match 4 interpreted components, found {len(funnel)}"
    assert {entry.article_id for entry in funnel} == {"formats", "funnel", "task", "bubble"}
    lock = matches("DSGym lock")
    assert [(entry.paper, entry.article_id) for entry in lock] == [("DSGym", "lock")]
    fragment = home_fragment()
    assert " 组" not in fragment, "component cards must distinguish parts from groups"
    assert fragment.count("class=\"result-detail\"") == 48


def check_ranked_search(entries: list[build_index.Entry]) -> None:
    documents = [
        SearchDocument(f"{entry.paper}#{entry.article_id}", entry.title, entry.group_title, build_index.search_blob(entry))
        for entry in entries
    ]
    assert rank("两处数据集旁边表示只读的锁", documents)[0][0].key == "DSGym#lock"
    assert rank("带有百分比和第三季度限定的报告", documents)[0][0].key == "DAComp#report"
    assert rank("完全不存在的术语", documents) == []


def check_escaping() -> None:
    entry = build_index.Entry(
        paper="Example",
        page=ROOT / "index.html",
        group_id="group",
        group_title="Group",
        article_id="part",
        title='<script>alert("x")</script>',
        images=[('part.png', '" onerror="alert(1)')],
        labels=["画法", "作用"],
        texts=["safe", "safe"],
        details=[("画法", "safe"), ("作用", "safe")],
    )
    rendered = build_index.render([entry]).lower()
    assert "<script>alert" not in rendered
    assert "onerror=\"alert" not in rendered
    assert "&lt;script&gt;" in rendered


def main() -> int:
    entries = build_index.parse_entries()
    assert Counter(entry.paper for entry in entries) == Counter(EXPECTED_PAPERS)
    assert Counter((entry.paper, entry.group_id) for entry in entries) == Counter(EXPECTED_GROUPS)
    assert len({(entry.paper, entry.group_id) for entry in entries}) == 7
    check_generated(entries)
    check_gallery_geometry(entries)
    check_home_links(entries)
    check_search_semantics(entries)
    check_ranked_search(entries)
    check_escaping()
    print("checked 48 components, 7 groups, 48 deep links, 48 image paths, 48 locations, and search semantics")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
