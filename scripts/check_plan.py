#!/usr/bin/env python3
"""Check generated picks, then export and independently edit SVG with no browser."""
from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import subprocess
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

import build_index

ROOT = Path(__file__).resolve().parents[1]
SVG = '{http://www.w3.org/2000/svg}'
XML_SPACE = '{http://www.w3.org/XML/1998/namespace}space'
ATTRIBUTES = {
    'svg': {'width', 'height', 'viewBox', 'role', 'aria-labelledby'},
    'title': {'id'}, 'desc': {'id'}, 'metadata': set(),
    'g': {'id', 'fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap'},
    'path': {'d'}, 'rect': {'x', 'y', 'width', 'height', 'rx', 'fill', 'stroke'},
    'text': {XML_SPACE, 'text-anchor', 'font-family', 'font-size', 'fill'}, 'tspan': {'x', 'y'},
}
SAMPLE_PATHS = ('assets/DSGym/index.html#lock', 'assets/DAComp/index.html#report')
LONG_LABEL = '<image onload="x"/> & \' 🔬 ' + '长' * 85
LONG_NOTE = '<script>alert("mock")</script> &\n' + '理由' * 850
CHANGE = '把两个阶段并排，不借用图标 <测试> & "'


class SearchCards(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.cards: list[dict[str, str]] = []
        self.prefix: list[tuple[str, str]] = []

    def handle_starttag(self, tag, items):
        attrs = dict(items)
        if tag == 'article' and attrs.get('class') == 'result':
            self.cards.append(attrs)
        if tag == 'a' and attrs.get('class') == 'result-link':
            self.cards[-1]['href'] = attrs['href']
        if tag == 'script':
            self.prefix.append(('script', attrs.get('src', '')))
        if tag == 'link' and attrs.get('rel') == 'stylesheet':
            self.prefix.append(('style', attrs.get('href', '')))


def check_page() -> tuple[list[dict[str, str]], str]:
    homepage = (ROOT / 'index.html').read_text(encoding='utf-8')
    parser = SearchCards()
    parser.feed(homepage)
    assert parser.prefix == [('script', 'assets/gallery.js'), ('style', 'assets/figure-plan.css'), ('style', 'assets/free-canvas.css'), ('script', 'assets/figure-plan.js'), ('script', 'assets/free-canvas.js')]
    assert all((ROOT / asset).is_file() for _, asset in parser.prefix)
    assert '<dialog id="figure-plan"' in homepage and '<dialog id="figure-plan" open' not in homepage
    assert len(parser.cards) == 48
    tuples = [[card[key] for key in ('data-search', 'data-title', 'data-group', 'href')] for card in parser.cards]
    fingerprint = hashlib.sha256(json.dumps(tuples, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()

    source_parts = {}
    for page in build_index.PAGES:
        data = page.read_text(encoding='utf-8')
        for part, boxes in re.findall(r'<article id="([\w-]+)" data-areas="([^"]+)"', data):
            source_parts[f'assets/{page.parent.name}/index.html#{part}'] = json.loads(html.unescape(boxes))
    entries = {entry.href: entry for entry in build_index.parse_entries()}
    assert set(source_parts) == set(entries) == {card['href'] for card in parser.cards}
    selected = {}
    for card in parser.cards:
        href = card['href']
        ref = json.loads(card['data-reference'])
        assert ref['areas'] == source_parts[href]
        assert ref['structure'] == build_index.detail(entries[href], '作用') and ref['structure']
        citation = ('Fan Nie 等，DSGym v1，第 3 页图 2' if '/DSGym/' in href
                    else 'Fangyu Lei 等，DAComp · ICLR 2026，第 2 页图 1')
        assert ref['citation'] == citation
        if href in SAMPLE_PATHS:
            selected[href] = card
    return [selected[href] for href in SAMPLE_PATHS], fingerprint


def exported(node: str, picks: list[dict[str, str]]) -> dict:
    payload = {'picks': picks, 'label': LONG_LABEL, 'note': LONG_NOTE, 'change': CHANGE}
    instructions = r'''
const fs = require('node:fs');
const {newPlan, readSource, makeSvg, makeInstructions, changeOrder} = require('./assets/figure-plan.js');
const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
const plan = newPlan();
for (const card of payload.picks) {
  const source = readSource(card.href, card['data-title'], card['data-group'], card['data-reference']);
  plan.references.set(source.href, {source, reason: payload.note, change: payload.change});
}
plan.modules[1] = payload.label;
plan.modules.push('合成新模块');
changeOrder(plan.modules, 4, -1);
plan.modules.splice(4, 1);
const pipeline = makeSvg(plan);
plan.layout = 'parallel';
process.stdout.write(JSON.stringify({pipeline, parallel: makeSvg(plan), notes: makeInstructions(plan)}));
'''
    output = subprocess.run([node, '-e', instructions], cwd=ROOT, input=json.dumps(payload), encoding='utf-8',
                            capture_output=True, check=True)
    return json.loads(output.stdout)


def inspect_svg(value: str, pick_count: int, path_count: int) -> ET.Element:
    assert '<!' not in value and '<?' not in value, 'unexpected XML declaration, CDATA or DTD'
    root = ET.fromstring(value)
    assert root.tag == SVG + 'svg'
    for element in root.iter():
        assert element.tag.startswith(SVG)
        assert set(element.attrib) <= ATTRIBUTES[element.tag[len(SVG):]]
    assert root.findall(f'.//{SVG}path') and len(root.findall(f'.//{SVG}path')) == path_count
    assert [item.attrib['id'] for item in root.findall(SVG + 'g')] == ['connections', *(f'module-{number}' for number in range(1, 5))]
    width, height = (int(root.attrib[key]) for key in ('width', 'height'))
    for group in root.findall(SVG + 'g')[1:]:
        box, text = group.find(SVG + 'rect'), group.find(SVG + 'text')
        left, top, box_width, box_height = (int(box.attrib[key]) for key in ('x', 'y', 'width', 'height'))
        assert 0 <= left < left + box_width <= width and 0 <= top < top + box_height <= height
        assert text.attrib['font-family'] == 'sans-serif'
        for line in text:
            assert left < float(line.attrib['x']) < left + box_width
            assert top < float(line.attrib['y']) < top + box_height
    assert len(json.loads(root.findtext(SVG + 'metadata'))['references']) == pick_count
    assert '理由' not in value and '把两个阶段并排' not in value
    return root


def check_exports(output: dict, picks: list[dict[str, str]]) -> str:
    for kind, edges in (('pipeline', 3), ('parallel', 7)):
        root = inspect_svg(output[kind], 2, edges)
        expected = []
        for card in picks:
            href = card['href']
            data = json.loads(card['data-reference'])
            expected.append({'paper': href.split('/')[1], 'part': href.split('#')[1],
                             'citation': data['citation'], 'areas': data['areas']})
            assert data['structure'] not in output['notes']
        assert json.loads(root.findtext(SVG + 'metadata')) == {'references': expected}
        text = root.find(f"{SVG}g[@id='module-2']/{SVG}text")
        assert ''.join(text.itertext()) == LONG_LABEL
        assert len(text.findall(SVG + 'tspan')) == 10
    notes = output['notes']
    assert notes.count(LONG_NOTE.replace('\n', '\n  ')) == 2 and notes.count(CHANGE) == 2
    assert all(path in notes for path in SAMPLE_PATHS)
    assert '4. 合成新模块' in notes and '第 3 页图 2' in notes and '第 2 页图 1' in notes

    group = root.find(f"{SVG}g[@id='module-4']")
    label = group.find(f'{SVG}text/{SVG}tspan')
    box = group.find(SVG + 'rect')
    label.text = '独立编辑 & 改名'
    box.attrib['rx'] = '12'
    ET.register_namespace('', SVG[1:-1])
    edited = ET.tostring(root, encoding='unicode')
    again = inspect_svg(edited, 2, 7).find(f"{SVG}g[@id='module-4']")
    assert again.findtext(f'{SVG}text/{SVG}tspan') == '独立编辑 & 改名' and again.find(SVG + 'rect').attrib['rx'] == '12'
    return edited


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--node', default='node')
    parser.add_argument('--expect-search-sha256')
    parser.add_argument('--evidence-dir', type=Path, help='optional existing directory; refuses to overwrite')
    args = parser.parse_args()
    picks, fingerprint = check_page()
    if args.expect_search_sha256:
        assert fingerprint == args.expect_search_sha256, 'search input or order changed'
    output = exported(args.node, picks)
    edited = check_exports(output, picks)
    if args.evidence_dir:
        for name, value in (('pipeline.svg', output['pipeline']), ('parallel.svg', output['parallel']),
                            ('parallel-edited.svg', edited), ('figure-instructions.txt', output['notes'])):
            with (args.evidence_dir / name).open('x', encoding='utf-8') as stream:
                stream.write(value)
    print(f'48 citations, locations and structure fields; search SHA-256 {fingerprint}')
    print(f'2 papers, 2 layouts (3/7 connector paths), {len(LONG_LABEL)}-character label over 10 SVG lines, '
          f'{len(LONG_NOTE)}-character note, edited text and rectangle round trip')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
