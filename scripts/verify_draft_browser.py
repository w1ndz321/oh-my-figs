"""Check portable drafts offline: --static needs only Python and Node; browser mode needs preinstalled Chromium."""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOME = (ROOT / 'index.html').as_uri()
SVG = '{http://www.w3.org/2000/svg}'
HREFS = ('assets/DAComp/index.html#request', 'assets/DSGym/index.html#request')
LABEL = '<image onload="mock"> & 🧪'
FIXTURE = {
    'format': 'oh-my-figs/plan', 'version': 1, 'layout': 'parallel',
    'modules': ['合成输入', LABEL, '合成并列模块', ''],
    'references': [{'href': HREFS[0], 'reason': '合成理由 🧪\n另起一行', 'change': '<b>合成变更</b>'},
                   {'href': HREFS[1], 'reason': '', 'change': '另一篇的合成笔记'}],
}


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False).encode('utf-8')


class HomeParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.cards = []
        self.controls = {}
        self.privacy = False

    def handle_starttag(self, tag, items):
        attrs = dict(items)
        if tag == 'article' and attrs.get('class') == 'result':
            self.cards.append({'title': attrs['data-title'], 'group': attrs['data-group'],
                               'raw': attrs['data-reference']})
        if tag == 'a' and attrs.get('class') == 'result-link':
            self.cards[-1]['href'] = attrs['href']
        if attrs.get('id') == 'plan-draft-privacy':
            self.privacy = True
        for key in ('data-plan-draft-open', 'data-plan-draft-save', 'data-plan-draft-file', 'data-plan-message'):
            if key in attrs:
                assert key not in self.controls, 'duplicate draft control'
                self.controls[key] = tag, attrs


def check_static(node):
    page = HomeParser()
    page.feed((ROOT / 'index.html').read_text(encoding='utf-8'))
    for key in ('open', 'save'):
        tag, attrs = page.controls[f'data-plan-draft-{key}']
        assert tag == 'button' and attrs['type'] == 'button' and attrs['aria-describedby'] == 'plan-draft-privacy'
    tag, attrs = page.controls['data-plan-draft-file']
    assert tag == 'input' and attrs['type'] == 'file' and 'hidden' in attrs and 'multiple' not in attrs
    assert page.controls['data-plan-message'][1]['role'] == 'status' and page.privacy
    assert len(page.cards) == len({card['href'] for card in page.cards}) == 48
    assert [card['href'] for card in page.cards if card['href'].endswith('#request')] == list(reversed(HREFS))
    node_code = '''
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { decodeDraft, encodeDraft, importDraft, makeSvg, makeInstructions, readSource } = require('./assets/figure-plan.js');
const { cards, fixture } = JSON.parse(fs.readFileSync(0, 'utf8'));
const sources = new Map(cards.map(card => [card.href, readSource(card.href, card.title, card.group, card.raw)]));
const content = value => Buffer.from(JSON.stringify(value), 'utf8');
const before = decodeDraft(content(fixture), sources);
const saved = encodeDraft(before, sources);
const restored = decodeDraft(Buffer.from(saved), sources);
const svg = makeSvg(restored), instructions = makeInstructions(restored);
assert.equal(svg, makeSvg(before));
assert.equal(instructions, makeInstructions(before));
const invalid = [
  { ...fixture, modules: ['🧪'.repeat(60) + 'x'] },
  { ...fixture, references: [{ ...fixture.references[0], change: 'x'.repeat(2001) }] },
  { ...fixture, references: [{ ...fixture.references[0], href: 'assets/DSGym/index.html#missing' }] },
];
(async () => {
  let current = before;
  for (const bad of invalid) {
    const bytes = content(bad);
    const diagnostic = await importDraft({ size: bytes.length, arrayBuffer: async () => bytes }, sources,
      () => true, assert.fail, plan => { current = plan; });
    assert.notEqual(diagnostic, '');
    assert.equal(current, before);
    assert.equal(encodeDraft(current, sources), saved);
  }
  process.stdout.write(JSON.stringify({ saved, svg, instructions, rejected: invalid.length }));
})().catch(error => { console.error(error); process.exitCode = 1; });
'''
    process = subprocess.run([node, '-e', node_code], cwd=ROOT, input=json_bytes({'cards': page.cards, 'fixture': FIXTURE}),
                             capture_output=True, check=True, timeout=15)
    output = json.loads(process.stdout)
    assert json.loads(output['saved']) == FIXTURE
    svg = ET.fromstring(output['svg'])
    assert not svg.findall(f'.//{SVG}image') and not svg.findall(f'.//{SVG}script')
    assert ''.join(svg.find(f"{SVG}g[@id='module-2']/{SVG}text").itertext()) == LABEL
    cards = {card['href']: card for card in page.cards}
    expected = [{'paper': href.split('/')[1], 'part': 'request',
                 **{key: json.loads(cards[href]['raw'])[key] for key in ('citation', 'areas')}} for href in HREFS]
    assert json.loads(svg.findtext(f'{SVG}metadata')) == {'references': expected}
    assert all(href in output['instructions'] for href in HREFS)
    print(f"PASS static: {len(page.cards)} real sources, {len(HREFS)} same-anchor references across papers, "
          f"one byte-identical SVG/TXT round trip, {output['rejected']} atomic rejections; no browser")


GUARD_STORAGE = '''
window.draftStorageReads = 0;
for (const key of ['localStorage', 'sessionStorage', 'indexedDB', 'caches', 'cookieStore']) {
  Object.defineProperty(window, key, { configurable: true, get() {
    window.draftStorageReads += 1;
    throw new Error('Unexpected browser storage access');
  }});
}
'''

HOLD_READ = '''() => {
window.draftReadGates = new Map();
const originalRead = File.prototype.arrayBuffer;
File.prototype.arrayBuffer = async function () {
  const bytes = await originalRead.call(this);
  if (!this.name.startsWith('hold-')) return bytes;
  return new Promise(resolve => window.draftReadGates.set(this.name, () => resolve(bytes)));
};
}
'''


def plan_dialog(page, expect):
    page.goto(HOME, wait_until='load')
    page.get_by_role('button', name='绘图方案（0）').press('Enter')
    plan = page.get_by_role('dialog', name='绘图方案')
    expect(plan.get_by_role('button', name='关闭', exact=True)).to_be_focused()
    return plan


def guard_dialogs(page):
    decisions, prompts = [], []

    def respond(dialog):
        prompts.append((dialog.type, dialog.message))
        if decisions and decisions.pop(0):
            dialog.accept()
        else:
            dialog.dismiss()

    page.on('dialog', respond)
    return decisions, prompts


def pick_file(page, control, payload, name='synthetic.json'):
    with page.expect_file_chooser() as pending:
        control.press('Enter')
    pending.value.set_files({'name': name, 'mimeType': 'application/json', 'buffer': payload})


def download(page, control, expected_name):
    with page.expect_download() as pending:
        control.press('Enter')
    result = pending.value
    assert result.suggested_filename == expected_name and result.failure() is None
    return Path(result.path()).read_bytes()


def release_read(page, name):
    page.evaluate('''async name => {
      const resume = window.draftReadGates.get(name);
      window.draftReadGates.delete(name);
      resume();
      await new Promise(resolve => setTimeout(resolve, 0));
    }''', name)


def check_desktop(page, expect):
    plan = plan_dialog(page, expect)
    decisions, prompts = guard_dialogs(page)
    opener = plan.get_by_role('button', name='打开草稿 JSON')
    saver = plan.get_by_role('button', name='保存草稿 JSON')
    status = plan.get_by_role('status')
    first = plan.get_by_label('模块 1', exact=True)
    second = plan.get_by_label('模块 2', exact=True)
    svg = plan.get_by_role('button', name='下载可编辑 SVG')
    instructions = plan.get_by_role('button', name='下载绘图指令')

    saver.focus()
    page.keyboard.press('Tab')
    expect(opener).to_be_focused()
    expect(opener).to_have_accessible_description(re.compile('私人笔记'))
    decisions.append(True)
    pick_file(page, opener, json_bytes(FIXTURE))
    expect(status).to_contain_text('已打开草稿')
    assert not decisions and len(prompts) == 1 and prompts[0][0] == 'confirm'
    assert '私人笔记' in prompts[0][1] and '替换' in prompts[0][1]
    expect(second).to_have_value(LABEL)
    expect(plan.locator('[data-plan-preview] image')).to_have_count(0)
    expect(plan.locator('[data-plan-preview] script')).to_have_count(0)
    links = plan.locator('[data-plan-references] a')
    assert links.evaluate_all('links => links.map(link => link.getAttribute("href"))') == list(HREFS)
    plan.get_by_label('选择理由', exact=True).first.fill('跨设备合成理由 🧪\n保留换行')
    first.fill('跨设备合成输入')
    plan.get_by_role('button', name='下移模块 1', exact=True).press('Enter')
    expect(first).to_have_value(LABEL)
    saved = download(page, saver, 'figure-plan.json')
    value = json.loads(saved)
    assert value == {**FIXTURE, 'modules': [LABEL, '跨设备合成输入', '合成并列模块', ''],
                     'references': [{**FIXTURE['references'][0], 'reason': '跨设备合成理由 🧪\n保留换行'},
                                    FIXTURE['references'][1]]}
    before_svg = download(page, svg, 'figure-plan.svg')
    before_txt = download(page, instructions, 'figure-instructions.txt')

    with page.expect_file_chooser():
        opener.press('Enter')
    plan.locator('[data-plan-draft-file]').dispatch_event('cancel')
    expect(status).to_contain_text('已取消选择')
    expect(opener).to_be_focused()
    decisions.append(False)
    pick_file(page, opener, json_bytes(FIXTURE))
    expect(status).to_contain_text('已取消打开')
    expect(opener).to_be_focused()
    assert not decisions and len(prompts) == 2
    pick_file(page, opener, b'{"x":"\xc0\xaf"}')
    expect(status).to_contain_text('UTF-8')
    expect(opener).to_be_focused()
    assert len(prompts) == 2
    assert download(page, saver, 'figure-plan.json') == saved

    page.evaluate('''() => {
      window.draftCreateUrl = URL.createObjectURL;
      URL.createObjectURL = () => { throw new Error('synthetic download failure'); };
    }''')
    saver.press('Enter')
    expect(status).to_contain_text('未能发起下载')
    expect(saver).to_be_focused()
    page.evaluate('() => { URL.createObjectURL = window.draftCreateUrl; }')
    assert download(page, saver, 'figure-plan.json') == saved

    page.evaluate(HOLD_READ)
    pick_file(page, opener, json_bytes(FIXTURE), 'hold-edit.json')
    page.wait_for_function('name => window.draftReadGates.has(name)', arg='hold-edit.json')
    first.fill('读取期间编辑')
    release_read(page, 'hold-edit.json')
    expect(status).to_contain_text('方案已改动')
    expect(first).to_have_value('读取期间编辑')
    expect(first).to_be_focused()
    assert len(prompts) == 2

    pick_file(page, opener, json_bytes(FIXTURE), 'hold-old.json')
    page.wait_for_function('name => window.draftReadGates.has(name)', arg='hold-old.json')
    decisions.append(True)
    pick_file(page, opener, saved)
    expect(first).to_have_value(LABEL)
    expect(status).to_contain_text('已打开草稿')
    release_read(page, 'hold-old.json')
    expect(second).to_have_value('跨设备合成输入')
    expect(status).to_contain_text('已打开草稿')
    assert not decisions and len(prompts) == 3
    assert page.url == HOME and page.evaluate('window.draftStorageReads') == 0
    return saved, before_svg, before_txt


def check_second_device(page, expect, desktop):
    saved, before_svg, before_txt = desktop
    plan = plan_dialog(page, expect)
    decisions, prompts = guard_dialogs(page)
    opener = plan.get_by_role('button', name='打开草稿 JSON')
    saver = plan.get_by_role('button', name='保存草稿 JSON')
    status = plan.get_by_role('status')
    svg = plan.get_by_role('button', name='下载可编辑 SVG')
    instructions = plan.get_by_role('button', name='下载绘图指令')
    decisions.append(True)
    pick_file(page, opener, saved)
    expect(status).to_contain_text('已打开草稿')
    assert download(page, saver, 'figure-plan.json') == saved
    assert download(page, svg, 'figure-plan.svg') == before_svg
    assert download(page, instructions, 'figure-instructions.txt') == before_txt
    assert plan.evaluate('node => node.scrollWidth <= node.clientWidth + 1')
    incomplete = {**FIXTURE, 'modules': [''], 'references': []}
    decisions.append(True)
    pick_file(page, opener, json_bytes(incomplete))
    expect(status).to_contain_text('已打开草稿')
    expect(svg).to_be_disabled()
    expect(instructions).to_be_disabled()
    expect(plan.get_by_label('模块 1', exact=True)).to_have_value('')
    assert json.loads(download(page, saver, 'figure-plan.json')) == incomplete
    assert not decisions and len(prompts) == 2 and page.url == HOME
    assert page.evaluate('window.draftStorageReads') == 0
    page.reload(wait_until='load')
    page.get_by_role('button', name='绘图方案（0）').press('Enter')
    expect(page.get_by_role('dialog', name='绘图方案').get_by_label('模块 1', exact=True)).to_have_value('输入')


def check_browser(executable, scratch):
    from playwright.sync_api import expect, sync_playwright

    blocked, errors = [], []

    def block(route):
        blocked.append(True)
        route.abort()

    with tempfile.TemporaryDirectory(dir=scratch, prefix='draft-browser-') as temp:
        os.environ['TMPDIR'] = temp
        os.environ['TMP'] = temp
        os.environ['TEMP'] = temp
        with sync_playwright() as runtime:
            browser = runtime.chromium.launch(
                executable_path=executable, headless=True, downloads_path=temp,
                args=['--disable-background-networking', '--disable-component-update', '--disable-sync',
                      '--disable-gpu', '--renderer-process-limit=1'],
            )
            try:
                desktop = None
                for width in (1366, 320):
                    context = browser.new_context(offline=True, accept_downloads=True, service_workers='block',
                                                  viewport={'width': width, 'height': 844})
                    try:
                        context.set_default_timeout(5000)
                        context.route(re.compile(r'^(?:https?|wss?)://', re.I), block)
                        context.add_init_script(GUARD_STORAGE)
                        page = context.new_page()
                        page.on('pageerror', lambda _error: errors.append(True))
                        if desktop is None:
                            desktop = check_desktop(page, expect)
                        else:
                            check_second_device(page, expect, desktop)
                    finally:
                        context.close()
                assert not blocked, f'{len(blocked)} unexpected network requests'
                assert not errors, f'{len(errors)} unexpected page errors'
            finally:
                browser.close()
    print('PASS Chromium: 2 offline contexts (1366px/320px), actual JSON/SVG/TXT downloads, cancel, invalid UTF-8, '
          'download failure, edit/read races, keyboard focus, 0 storage reads and external requests')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--static', action='store_true', help='only run stdlib + Node checks; never launch a browser')
    parser.add_argument('--node', default='node')
    parser.add_argument('--executable-path', type=Path, help='approved preinstalled local Chromium binary')
    parser.add_argument('--scratch-dir', type=Path, help='existing approved scratch directory for browser artifacts')
    args = parser.parse_args()
    if args.static:
        if args.executable_path or args.scratch_dir:
            parser.error('--static does not use browser or scratch arguments')
        check_static(args.node)
    else:
        if not args.executable_path or not args.executable_path.is_file() or not args.scratch_dir or not args.scratch_dir.is_dir():
            parser.error('provide an approved local Chromium binary and scratch directory, or use --static')
        check_browser(str(args.executable_path.resolve()), args.scratch_dir.resolve())
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
