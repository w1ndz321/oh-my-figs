#!/usr/bin/env python3
"""Cross-check browser-side draw.io XML against the offline CLI exporter."""
from __future__ import annotations

import argparse
import json
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
CLI = ROOT / 'scripts' / 'plan_to_drawio.py'
EXAMPLE = ROOT / 'docs' / 'examples' / 'plan.json'


class CardParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.card: dict[str, str] | None = None
        self.cards: dict[str, dict[str, str]] = {}

    def handle_starttag(self, tag: str, attrs) -> None:
        attributes = dict(attrs)
        if tag == 'article' and 'result' in (attributes.get('class') or '').split():
            self.card = attributes
        elif tag == 'a' and self.card is not None and 'result-link' in (attributes.get('class') or '').split():
            self.card['href'] = attributes.get('href', '')

    def handle_endtag(self, tag: str) -> None:
        if tag == 'article' and self.card is not None:
            if self.card.get('href'):
                self.cards[self.card['href']] = self.card
            self.card = None


def cells(document: ET.Element, page: str) -> dict[str, ET.Element]:
    root = document.find(f"diagram[@id='{page}']/mxGraphModel/root")
    assert root is not None, f'missing page {page}'
    return {cell.get('id', ''): cell for cell in root.findall('mxCell')}


def graph_signature(document: ET.Element) -> tuple[dict[str, tuple[str, str, str, str, str]], set[tuple[str, str]]]:
    graph = cells(document, 'layout')
    vertices = {}
    edges = set()
    for cell_id, cell in graph.items():
        if cell.get('vertex') == '1':
            geometry = cell.find('mxGeometry')
            assert geometry is not None
            vertices[cell_id] = (cell.get('value', ''), geometry.get('x', ''), geometry.get('y', ''),
                                 geometry.get('width', ''), geometry.get('height', ''))
        elif cell.get('edge') == '1':
            edges.add((cell.get('source', ''), cell.get('target', '')))
    return vertices, edges


def source_values(document: ET.Element) -> list[str]:
    graph = cells(document, 'sources')
    return [graph[f'source-{index}'].get('value', '') for index in range(1, len(graph) - 1)]


def run() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--node', default='node')
    args = parser.parse_args()
    plan = json.loads(EXAMPLE.read_text(encoding='utf-8'))
    cards = CardParser()
    cards.feed((ROOT / 'index.html').read_text(encoding='utf-8'))
    sources = {}
    for reference in plan['references']:
        card = cards.cards[reference['href']]
        sources[reference['href']] = {
            'title': card['data-title'], 'group': card.get('data-group', ''),
            'raw': card['data-reference'],
        }
    payload = {'plan': plan, 'sources': sources}
    node_code = r'''
const fs = require('node:fs');
const {readSource, makeDrawio} = require('./assets/figure-plan.js');
const payload = JSON.parse(fs.readFileSync(0, 'utf8'));
const plan = {layout: payload.plan.layout, modules: payload.plan.modules, references: new Map()};
for (const entry of payload.plan.references) {
  const item = payload.sources[entry.href];
  const source = readSource(entry.href, item.title, item.group, item.raw);
  plan.references.set(entry.href, {source, reason: entry.reason, change: entry.change});
}
process.stdout.write(JSON.stringify({plain: makeDrawio(plan), withSources: makeDrawio(plan, true)}));
'''
    result = subprocess.run([args.node, '-e', node_code], cwd=ROOT, input=json.dumps(payload, ensure_ascii=False),
                            text=True, encoding='utf-8', capture_output=True, check=True, timeout=10)
    browser = json.loads(result.stdout)
    with tempfile.TemporaryDirectory(prefix='drawio-cross-') as directory:
        output = Path(directory) / 'cli.drawio'
        cli_result = subprocess.run([sys.executable, '-B', str(CLI), str(EXAMPLE), str(output), '--include-sources'],
                                    cwd=ROOT, text=True, encoding='utf-8', capture_output=True, check=True, timeout=10)
        assert not cli_result.stderr
        cli = ET.parse(output).getroot()
    plain = ET.fromstring(browser['plain'])
    with_sources = ET.fromstring(browser['withSources'])
    assert [page.get('id') for page in plain] == ['layout']
    assert [page.get('id') for page in with_sources] == ['layout', 'sources']
    cli_nodes, cli_edges = graph_signature(cli)
    browser_nodes, browser_edges = graph_signature(plain)
    assert len(browser_nodes) == len(payload['plan']['modules'])
    assert browser_nodes == cli_nodes, (browser_nodes, cli_nodes)
    assert browser_edges == cli_edges, (browser_edges, cli_edges)
    if source_values(with_sources) != source_values(cli):
        print('browser sources:', source_values(with_sources), file=sys.stderr)
        print('cli sources:', source_values(cli), file=sys.stderr)
        raise AssertionError('source rows differ')
    for value in browser['plain'], browser['withSources']:
        assert '选择理由' not in value and '我的变更' not in value
    assert all(cell.get('source', '').startswith('module-') and cell.get('target', '').startswith('module-')
               for cell in cells(plain, 'layout').values() if cell.get('edge') == '1')
    print(f"matched {len(browser_nodes)} module cells, {len(browser_edges)} bound edges, "
          f"{len(source_values(with_sources))} source rows; default export has no sources page")
    return 0


if __name__ == '__main__':
    raise SystemExit(run())
