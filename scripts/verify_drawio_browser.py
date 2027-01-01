#!/usr/bin/env python3
"""Check offline draw.io downloads in desktop and mobile browser contexts."""
from __future__ import annotations

import argparse
from pathlib import Path
import os
import xml.etree.ElementTree as ET

from playwright.sync_api import Error, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HOME = (ROOT / 'index.html').as_uri()


def parse_download(page, control, filename: str) -> ET.Element:
    with page.expect_download() as event:
        control.click()
    download = event.value
    assert download.suggested_filename == filename and download.failure() is None
    return ET.fromstring(Path(download.path()).read_text(encoding='utf-8'))


def graph(document: ET.Element) -> dict[str, ET.Element]:
    root = document.find("diagram[@id='layout']/mxGraphModel/root")
    assert root is not None
    return {cell.get('id', ''): cell for cell in root.findall('mxCell')}


def check_document(document: ET.Element, sources: bool) -> None:
    assert document.tag == 'mxfile' and document.get('compressed') == 'false'
    assert [page.get('id') for page in document] == (['layout', 'sources'] if sources else ['layout'])
    cells = graph(document)
    vertices = {cell_id for cell_id, cell in cells.items() if cell.get('vertex') == '1'}
    edges = [cell for cell in cells.values() if cell.get('edge') == '1']
    assert vertices == {'module-1', 'module-2', 'module-3', 'module-4'}
    assert len(edges) == 4
    assert {(edge.get('source'), edge.get('target')) for edge in edges} == {
        ('module-1', 'module-2'), ('module-1', 'module-3'),
        ('module-2', 'module-4'), ('module-3', 'module-4'),
    }
    assert '输入 & <XML>' in ''.join(cell.get('value', '') for cell in cells.values())
    if sources:
        source_root = document.find("diagram[@id='sources']/mxGraphModel/root")
        assert source_root is not None
        source_cells = [cell for cell in source_root.findall('mxCell') if cell.get('id', '').startswith('source-')]
        assert len(source_cells) == 1 and 'assets/DSGym/index.html#source' in source_cells[0].get('value', '')


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument('--executable-path', default=os.environ.get('CHROME_PATH'))
    parser.add_argument('--channel', choices=('chrome', 'chromium'))
    args = parser.parse_args()
    launch = {'headless': True}
    if args.executable_path:
        launch['executable_path'] = args.executable_path
    elif args.channel:
        launch['channel'] = args.channel
    with sync_playwright() as playwright:
        try:
            browser = playwright.chromium.launch(**launch)
        except Error:
            print('browser check unavailable: Chromium could not launch in this environment')
            return 2
        for width, height in [(390, 844), (768, 1024), (1440, 900)]:
            context = browser.new_context(offline=True, viewport={'width': width, 'height': height},
                                          has_touch=width < 800, accept_downloads=True)
            context.route('http*://**/*', lambda route: route.abort())
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(HOME, wait_until='load')
            expect(page.locator('.result')).to_have_count(48)
            first = page.locator('.result').first
            first.locator('.plan-pick').click()
            launcher = page.get_by_role('button', name='绘图方案（1）')
            launcher.click()
            dialog = page.get_by_role('dialog', name='绘图方案')
            expect(dialog).to_be_visible()
            labels = ['输入 & <XML>', '分支一 🧪', '分支二 Unicode', '输出']
            for index, label in enumerate(labels, 1):
                dialog.get_by_label(f'模块 {index}', exact=True).fill(label)
            dialog.locator('#plan-layout').select_option('parallel')
            drawio = dialog.get_by_role('button', name='下载可编辑 draw.io')
            consent = dialog.locator('[data-plan-drawio-sources]')
            expect(consent).not_to_be_checked()
            dialog.get_by_label('选择理由', exact=True).first.fill('private-reason-only')
            dialog.get_by_label('我的变更', exact=True).first.fill('private-change-only')
            assert dialog.evaluate('(d) => d.scrollWidth <= d.clientWidth + 1')
            plain = parse_download(page, drawio, 'figure-plan.drawio')
            check_document(plain, False)
            dialog.get_by_role('checkbox', name='包含出处（另加“来源”页）').check()
            with_sources = parse_download(page, drawio, 'figure-plan.drawio')
            check_document(with_sources, True)
            for document in (plain, with_sources):
                xml = ET.tostring(document, encoding='unicode')
                assert 'private-reason-only' not in xml and 'private-change-only' not in xml
            page.once('dialog', lambda prompt: prompt.accept())
            dialog.locator('[data-plan-reset]').click()
            expect(consent).not_to_be_checked()
            expect(consent).to_be_disabled()
            assert not errors
            context.close()
        browser.close()
    print('browser checked local draw.io download, parallel graph, Unicode/XML labels, and opt-in sources')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
