#!/usr/bin/env python3
"""Build the homepage component index from the two gallery pages.

The source of truth is each gallery article: its title, section, image alt text,
and the existing drawing and role interpretation. The generated homepage region
is deliberately plain HTML so it still works without JavaScript.
"""
from __future__ import annotations

import argparse
import html
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from search_index import component_keys, descriptions, group_name

ROOT = Path(__file__).resolve().parents[1]
PAGES = (ROOT / "assets" / "DSGym" / "index.html", ROOT / "assets" / "DAComp" / "index.html")
HOME = ROOT / "index.html"
START = "<!-- COMPONENT_INDEX_START -->"
END = "<!-- COMPONENT_INDEX_END -->"


@dataclass
class Entry:
    paper: str
    page: Path
    group_id: str
    group_title: str
    article_id: str
    title: str = ""
    images: list[tuple[str, str]] = field(default_factory=list)
    labels: list[str] = field(default_factory=list)
    texts: list[str] = field(default_factory=list)
    details: list[tuple[str, str]] = field(default_factory=list)
    areas: list[list[int]] = field(default_factory=list)
    citation: str = ""

    @property
    def href(self) -> str:
        return f"assets/{self.paper}/index.html#{self.article_id}"


class GalleryParser:
    """Small, purpose-built parser for the stable gallery article markup."""

    def __init__(self, paper: str, page: Path):
        self.paper, self.page = paper, page
        self.entries: list[Entry] = []
        self.section_id = ""
        self.section_title = ""
        self.current: Entry | None = None
        self.capture: str | None = None
        self.buffer: list[str] = []
        self.pending_label = ""
        self.section_depth = 0
        self.article_depth = 0

    def feed(self, source: str) -> list[Entry]:
        # Parsing only tags needed here keeps source text intact and avoids a dependency.
        token_re = re.compile(r"<!--[\s\S]*?-->|<[^>]+>|[^<]+")
        for token in token_re.findall(source):
            if token.startswith("<!--"):
                continue
            if token.startswith("<"):
                self.tag(token)
            elif self.capture:
                self.buffer.append(token)
        return self.entries

    @staticmethod
    def attrs(token: str) -> dict[str, str]:
        return {k.lower(): html.unescape(a or b or "") for k, a, b in re.findall(r"([\w-]+)\s*=\s*(?:\"([^\"]*)\"|'([^']*)')", token)}

    @staticmethod
    def text(value: list[str]) -> str:
        return re.sub(r"\s+", " ", html.unescape("".join(value))).strip()

    def finish_capture(self) -> None:
        if not self.capture or not self.current:
            self.capture = None
            self.buffer = []
            return
        value = self.text(self.buffer)
        if value:
            if self.capture == "title":
                self.current.title = value
            elif self.capture == "label":
                self.current.labels.append(value)
                self.pending_label = value
            else:
                self.current.texts.append(value)
                if self.pending_label:
                    self.current.details.append((self.pending_label, value))
                    self.pending_label = ""
        self.capture = None
        self.buffer = []

    def tag(self, token: str) -> None:
        closing = bool(re.match(r"</", token))
        name_match = re.match(r"</?\s*([\w-]+)", token)
        if not name_match:
            return
        name = name_match.group(1).lower()
        if closing:
            if name in {"h2", "h3", "dt", "dd"}:
                self.finish_capture()
            if name == "article" and self.current:
                if self.current.title:
                    self.entries.append(self.current)
                self.current = None
                self.article_depth = 0
            if name == "section":
                self.section_depth = max(0, self.section_depth - 1)
            return

        attrs = self.attrs(token)
        if name == "section":
            self.section_depth += 1
            if self.section_depth == 1:
                self.section_id = attrs.get("id", "")
        elif name == "h2" and self.section_depth == 1:
            self.capture = "group"
            self.buffer = []
        elif name == "article":
            self.article_depth += 1
            if self.article_depth == 1:
                self.finish_capture()
                self.current = Entry(self.paper, self.page, self.section_id, self.section_title, attrs.get("id", ""))
                self.current.areas = parse_areas(attrs.get("data-areas", ""))
        elif name == "h3" and self.current:
            self.capture = "title"
            self.buffer = []
        elif name == "img" and self.current:
            self.current.images.append((attrs.get("src", ""), attrs.get("alt", "")))
        elif name in {"dt", "dd"} and self.current:
            self.capture = "label" if name == "dt" else "text"
            self.buffer = []
        elif self.capture:
            # Text nested inside a heading/definition is handled by feed().
            pass

        # Capture the group heading separately, including its count span.
        if name == "h2" and self.section_depth == 1:
            self.capture = "group"
            self.buffer = []

    def parse_group_titles(self, source: str) -> None:
        # h2 content is independent of article parsing and includes the visible count.
        titles = re.findall(r"<h2[^>]*>([\s\S]*?)</h2>", source)
        # Assign by section order; each article already records its section id.
        by_section: dict[str, str] = {}
        for raw in titles:
            clean = re.sub(r"<[^>]+>", " ", raw)
            clean = self.text([clean])
            # h2 ids are not needed for display; order is enough below.
            # Keep all visible text, including the source's actual group count.
            by_section.setdefault("", clean)
        # Re-read section blocks to preserve the exact group heading per section.
        for match in re.finditer(r'<section\s+id="([^"]+)"[\s\S]*?<h2[^>]*>([\s\S]*?)</h2>', source):
            clean = self.text([re.sub(r"<[^>]+>", " ", match.group(2))])
            by_section[match.group(1)] = clean
        for entry in self.entries:
            entry.group_title = by_section.get(entry.group_id, entry.group_id)


def parse_areas(value: str) -> list[list[int]]:
    try:
        areas = json.loads(value)
    except (ValueError, RecursionError):
        return []
    if not isinstance(areas, list):
        return []
    return [box for box in areas if isinstance(box, list) and len(box) == 4
            and all(type(number) is int and 0 <= number <= 1_000_000 for number in box)
            and box[2] > 0 and box[3] > 0]


def gallery_citation(source: str) -> str:
    match = re.search(r"<footer>\s*(?:原图取自\s*)?([^<]+)<a\b[^>]*>([^<]+)</a>\s*(第\s*\d+\s*页图\s*\d+)", source)
    if not match:
        return ""
    authors, edition, location = (html.unescape(value).strip() for value in match.groups())
    return f"{authors}{edition}，{location}"


def parse_entries() -> list[Entry]:
    all_entries: list[Entry] = []
    for page in PAGES:
        paper = page.parent.name
        parser = GalleryParser(paper, page)
        source = page.read_text(encoding="utf-8")
        entries = parser.feed(source)
        parser.parse_group_titles(source)
        citation = gallery_citation(source)
        for entry in entries:
            entry.citation = citation
        all_entries.extend(entries)
    return all_entries


def detail(entry: Entry, label: str) -> str:
    for current_label, text in entry.details:
        if current_label == label:
            return text
    return ""


def render(entries: list[Entry]) -> str:
    groups = len({(entry.paper, entry.group_id) for entry in entries})
    cards: list[str] = []
    for entry in entries:
        if not entry.images:
            continue
        src, alt = entry.images[0]
        drawing = detail(entry, "画法") or (entry.texts[0] if entry.texts else "")
        role = detail(entry, "作用") or (entry.texts[-1] if entry.texts else "")
        blob = html.escape("\n".join(descriptions(entry.images, entry.texts)), quote=True)
        title = html.escape(entry.title, quote=True)
        group = html.escape(group_name(entry.group_title), quote=True)
        keys = html.escape("\n".join(component_keys(entry.article_id, entry.images)), quote=True)
        paper = html.escape(entry.paper, quote=True)
        reference = html.escape(json.dumps({
            "citation": entry.citation,
            "areas": entry.areas,
            "structure": detail(entry, "作用"),
        }, ensure_ascii=False, separators=(",", ":")), quote=True)
        cards.append(
            f'''      <article class="result" data-search="{blob}" data-title="{title}" data-group="{group}" data-paper="{paper}" data-keys="{keys}" data-reference="{reference}">
        <a class="result-link" href="{html.escape(entry.href, quote=True)}">
          <span class="result-image"><img src="{html.escape('assets/' + entry.paper + '/' + src, quote=True)}" alt="{html.escape(alt, quote=True)}" loading="lazy"></span>
          <span class="result-copy"><strong>{html.escape(entry.title)}</strong><span class="result-meta">{html.escape(entry.paper)} · {html.escape(entry.group_title)}</span><span class="result-detail"><b>本意</b> {html.escape(role or drawing)} </span></span>
        </a>
      </article>'''
        )
    return f'''<section id="component-index" aria-labelledby="component-index-title">
  <div class="index-heading">
    <div>
      <h2 id="component-index-title">按部件检索</h2>
      <p>从现有解读生成的跨论文视觉索引：可按术语、含义、作用、画法或图像线索搜索；结果按本地相关性排序，证据不足时不推荐。</p>
    </div>
    <span class="index-total" data-index-total>{len(cards)} 个部件 · {groups} 个分组</span>
  </div>
  <form class="component-search" role="search" action="" method="get">
    <label for="component-query">搜索部件</label>
    <input id="component-query" name="q" type="search" aria-controls="component-results" placeholder="例如：只读、箭头、任务对象" autocomplete="off" spellcheck="false">
    <button type="button" id="component-clear" disabled>清空</button>
  </form>
  <p class="search-status" role="status" aria-live="polite">显示全部 {len(cards)} 个部件</p>
  <div id="component-results" class="results" data-component-results>
{chr(10).join(cards)}
  </div>
  <p class="no-results" hidden data-no-results>没有匹配的部件。试试更短的术语，或 <button type="button" data-no-results-clear>清空搜索</button>。</p>
  <noscript>关闭脚本时仍显示全部部件及深链；对照和绘图方案需要脚本。</noscript>
</section>'''


def update_home(fragment: str, check: bool = False) -> bool:
    source = HOME.read_text(encoding="utf-8")
    pattern = re.compile(re.escape(START) + r"[\s\S]*?" + re.escape(END))
    replacement = f"{START}\n{fragment}\n{END}"
    if not pattern.search(source):
        raise SystemExit("homepage is missing component index markers")
    updated = pattern.sub(lambda match: replacement, source, count=1)
    if check:
        return updated == source
    if updated != source:
        HOME.write_text(updated, encoding="utf-8")
    return True


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="fail if homepage is not generated from current galleries")
    args = parser.parse_args()
    entries = parse_entries()
    if len(entries) != 48:
        raise SystemExit(f"expected 48 gallery articles, found {len(entries)}")
    for entry in entries:
        if not entry.article_id or not entry.images or not entry.images[0][0]:
            raise SystemExit(f"missing anchor or card image in {entry.href}")
    fragment = render(entries)
    ok = update_home(fragment, check=args.check)
    if args.check and not ok:
        raise SystemExit("index is stale; run scripts/build_index.py")
    print(f"generated {len(entries)} components across {len({(e.paper, e.group_id) for e in entries})} groups")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
