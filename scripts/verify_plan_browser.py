#!/usr/bin/env python3
"""Replay the figure-plan workflow in a preinstalled, isolated Chromium over file://."""
from __future__ import annotations

import argparse
import re
from pathlib import Path
import xml.etree.ElementTree as ET

from check_plan import CHANGE, LONG_LABEL, LONG_NOTE, ROOT, SAMPLE_PATHS, SVG, inspect_svg

HOME = (ROOT / 'index.html').as_uri()
LOCK, REPORT = SAMPLE_PATHS
LOCK_NAME = '数据文件夹上的锁'
REPORT_NAME = '带数字的报告'
BLOCK_STORAGE = '''
window.planStorageReads = 0;
for (const key of ['localStorage', 'sessionStorage', 'indexedDB']) {
  Object.defineProperty(window, key, { configurable: true, get() {
    window.planStorageReads++;
    throw new DOMException('storage blocked by test', 'SecurityError');
  }});
}
'''


def picker(page, href):
    return page.locator('.result:not([hidden])').filter(has=page.locator(f'a[href="{href}"]')).locator('.plan-pick')


def tab_until(page, target, reverse=False):
    for _ in range(35):
        if target.evaluate('node => document.activeElement === node'):
            return
        page.keyboard.press('Shift+Tab' if reverse else 'Tab')
    raise AssertionError('keyboard traversal did not reach the intended control')


def read_download(page, control, filename):
    with page.expect_download() as event:
        control.click()
    download = event.value
    assert download.suggested_filename == filename and download.failure() is None
    return Path(download.path()).read_text(encoding='utf-8')


def expect_no_overflow(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    pane = page.locator('#figure-plan')
    if pane.is_visible():
        assert pane.evaluate('node => node.scrollWidth <= node.clientWidth + 1')


def check_desktop(context, page, expect):
    page.goto(HOME, wait_until='load')
    expect(page.locator('.result')).to_have_count(48)
    expect_no_overflow(page)
    query = page.locator('#component-query')
    query.press_sequentially('DSGym lock')
    expect(query).to_have_value('DSGym lock')
    expect(page.locator('.result:not([hidden])')).to_have_count(1)
    lock = picker(page, LOCK)
    lock.click()
    expect(lock).to_have_attribute('aria-pressed', 'true')
    query.fill('第三季度 40% 不健康商机报告')
    expect(page.locator('.result:not([hidden]) .result-link strong').first).to_have_text(REPORT_NAME)
    report = picker(page, REPORT)
    report.click()
    expect(report).to_have_attribute('aria-pressed', 'true')
    report.click()
    expect(report).to_have_attribute('aria-pressed', 'false')
    report.click()
    launcher = page.get_by_role('button', name='绘图方案（2）')
    launcher.click()
    plan = page.get_by_role('dialog', name='绘图方案')
    refs = plan.locator('[data-plan-references] > li')
    expect(refs).to_have_count(2)
    lock_ref, report_ref = (refs.filter(has_text=name) for name in (LOCK_NAME, REPORT_NAME))
    expect(lock_ref).to_contain_text('Fan Nie 等，DSGym v1，第 3 页图 2')
    expect(lock_ref).to_contain_text('(2350, 427, 168, 151)；(2346, 1092, 169, 153)')
    expect(lock_ref).to_contain_text('结构含义（图库解读）')
    expect(report_ref).to_contain_text('Fangyu Lei 等，DAComp · ICLR 2026，第 2 页图 1')
    expect(report_ref).to_contain_text('(1922, 492, 846, 258)')
    reason = lock_ref.get_by_label('选择理由', exact=True)
    reason.fill(LONG_NOTE)
    lock_ref.get_by_label('我的变更', exact=True).fill(CHANGE)
    report_ref.get_by_label('选择理由', exact=True).fill('观察两种论文结构的表达差异')
    expect(reason).to_have_value(LONG_NOTE)

    with context.expect_page() as event:
        lock_ref.get_by_role('link', name=f'部件与原图定位（新标签页）：{LOCK_NAME}').click()
    gallery = event.value
    gallery.wait_for_load_state()
    assert gallery.url.endswith(LOCK)
    expect(gallery.locator('#part-title')).to_have_text(LOCK_NAME)
    gallery.locator('#locate').click()
    expect(gallery.locator('#viewer[open] svg rect')).to_have_count(4)
    gallery.close()
    expect(reason).to_have_value(LONG_NOTE)

    page.once('dialog', lambda dialog: dialog.dismiss())
    lock_ref.get_by_role('button', name=f'移除参考：{LOCK_NAME}').click()
    expect(refs).to_have_count(2)
    page.once('dialog', lambda dialog: dialog.dismiss())
    plan.get_by_role('button', name='重置方案').click()
    expect(reason).to_have_value(LONG_NOTE)
    page.keyboard.press('Escape')
    expect(plan).to_be_hidden()
    expect(launcher).to_be_focused()
    launcher.press('Enter')
    expect(reason).to_have_value(LONG_NOTE)
    expect(refs).to_have_count(2)

    plan.get_by_label('模块 2', exact=True).fill(LONG_LABEL)
    expect(plan.get_by_label('模块 2', exact=True)).to_have_value(LONG_LABEL)
    plan.get_by_role('button', name='添加模块').click()
    plan.get_by_label('模块 5', exact=True).fill('可修改输出')
    plan.get_by_role('button', name='上移模块 5', exact=True).click()
    plan.get_by_role('button', name='删除模块 5', exact=True).click()
    expect(plan.get_by_label('模块 4', exact=True)).to_have_value('可修改输出')
    assert page.evaluate('document.querySelectorAll("[data-plan-preview] script, [data-plan-preview] image").length') == 0
    svg_control = plan.get_by_role('button', name='下载可编辑 SVG')
    pipeline = read_download(page, svg_control, 'figure-plan.svg')
    pipeline_root = inspect_svg(pipeline, 2, 3)
    assert ''.join(pipeline_root.find(f"{SVG}g[@id='module-2']/{SVG}text").itertext()) == LONG_LABEL
    plan.get_by_label('结构', exact=True).select_option('parallel')
    parallel = read_download(page, svg_control, 'figure-plan.svg')
    root = inspect_svg(parallel, 2, 7)
    notes = read_download(page, plan.get_by_role('button', name='下载绘图指令'), 'figure-instructions.txt')
    assert all(path in notes for path in SAMPLE_PATHS)
    assert CHANGE in notes and LONG_NOTE.replace('\n', '\n  ') in notes
    assert '4. 可修改输出' in notes and '并行汇合' in notes
    assert '不健康商机的占比，不能读作模型准确率' not in notes

    group = root.find(f"{SVG}g[@id='module-4']")
    group.find(f'{SVG}text/{SVG}tspan').text = '独立编辑后 & 实测'
    group.find(SVG + 'rect').set('rx', '12')
    ET.register_namespace('', SVG[1:-1])
    edit_page = context.new_page()
    edit_page.set_content(ET.tostring(root, encoding='unicode'))
    expect(edit_page.locator('#module-4 text')).to_have_text('独立编辑后 & 实测')
    expect(edit_page.locator('#module-4 rect')).to_have_attribute('rx', '12')
    edit_page.close()

    plan.get_by_role('button', name='删除模块 3', exact=True).click()
    expect(svg_control).to_be_disabled()
    expect(plan.locator('[data-plan-preview]')).to_contain_text('模块不足')
    page.once('dialog', lambda dialog: dialog.accept())
    plan.get_by_role('button', name='重置方案').click()
    expect(plan.locator('[data-plan-empty]')).to_be_visible()
    expect(plan.get_by_label('结构', exact=True)).to_have_value('pipeline')
    expect(plan.get_by_label('模块 4', exact=True)).to_have_value('输出')
    plan.get_by_role('button', name='关闭', exact=True).click()
    expect(page.get_by_role('button', name='绘图方案（0）')).to_be_focused()
    expect(query).to_have_value('第三季度 40% 不健康商机报告')


def check_mobile(page, expect, width):
    page.goto(HOME, wait_until='load')
    expect_no_overflow(page)
    query = page.locator('#component-query')
    tab_until(page, query)
    page.keyboard.type('DSGym lock')
    expect(query).to_have_value('DSGym lock')
    lock = picker(page, LOCK)
    tab_until(page, lock)
    page.keyboard.press('Space')
    expect(lock).to_have_attribute('aria-pressed', 'true')
    launcher = page.get_by_role('button', name='绘图方案（1）')
    tab_until(page, launcher, reverse=True)
    page.keyboard.press('Enter')
    plan = page.get_by_role('dialog', name='绘图方案')
    close = plan.get_by_role('button', name='关闭', exact=True)
    expect(close).to_be_focused()
    expect_no_overflow(page)
    reason = plan.get_by_label('选择理由', exact=True)
    tab_until(page, reason)
    page.keyboard.type('keyboard draft')
    layout = plan.get_by_label('结构', exact=True)
    tab_until(page, layout)
    page.keyboard.press('ArrowDown')
    expect(layout).to_have_value('parallel')
    expect_no_overflow(page)
    preview = plan.locator('[data-plan-preview]')
    assert preview.evaluate('node => node.scrollWidth <= node.clientWidth + 1')
    plan.get_by_role('button', name='放大查看').click()
    assert preview.evaluate('node => node.scrollWidth > node.clientWidth')
    preview.evaluate('node => node.scrollLeft = node.scrollWidth')
    assert preview.evaluate('node => node.scrollLeft > 0')
    plan.get_by_role('button', name='查看全图').click()
    assert preview.evaluate('node => node.scrollLeft === 0 && node.scrollWidth <= node.clientWidth + 1')
    expect_no_overflow(page)
    layout.focus()
    down = plan.get_by_role('button', name='下移模块 1', exact=True)
    tab_until(page, down)
    page.keyboard.press('Enter')
    expect(plan.get_by_label('模块 2', exact=True)).to_have_value('输入')
    expect(plan.get_by_role('button', name='下移模块 2', exact=True)).to_be_focused()
    page.keyboard.press('Escape')
    expect(plan).to_be_hidden()
    expect(launcher).to_be_focused()
    if width == 390:
        launcher.tap()
    else:
        page.keyboard.press('Enter')
    expect(reason).to_have_value('keyboard draft')
    page.reload(wait_until='load')
    expect(query).to_have_value('DSGym lock')
    expect(picker(page, LOCK)).to_have_attribute('aria-pressed', 'false')
    expect(page.get_by_role('button', name='绘图方案（0）')).to_be_visible()


def check_no_script(context, expect):
    page = context.new_page()
    page.goto(HOME, wait_until='load')
    expect_no_overflow(page)
    expect(page.locator('.result')).to_have_count(48)
    expect(page.locator('.plan-pick')).to_have_count(0)
    expect(page.locator('#figure-plan')).to_be_hidden()
    assert '绘图方案需要脚本' in page.locator('#component-index noscript').inner_text()
    page.locator(f'.result-link[href="{LOCK}"]').click()
    assert page.url.endswith(LOCK)
    expect(page.locator('#lock h3')).to_have_text(LOCK_NAME)


def run(args) -> None:
    from playwright.sync_api import expect, sync_playwright

    expect.set_options(timeout=5000)
    blocked_requests = []
    page_errors = []

    def block(route):
        blocked_requests.append(True)
        route.abort()

    def configure(context, storage=True):
        context.set_default_timeout(5000)
        context.route(re.compile(r'^https?://', re.I), block)
        if storage:
            context.add_init_script(BLOCK_STORAGE)
        context.on('page', lambda page: page.on('pageerror', lambda _error: page_errors.append(True)))

    with sync_playwright() as runtime:
        browser = runtime.chromium.launch(
            executable_path=args.executable_path, headless=True, downloads_path=args.scratch_dir,
            args=['--disable-background-networking', '--disable-component-update', '--disable-sync',
                  '--disable-gpu', '--renderer-process-limit=1'],
        )
        for width in (1366, 320, 390):
            context = browser.new_context(offline=True, viewport={'width': width, 'height': 844},
                                          accept_downloads=True, service_workers='block',
                                          is_mobile=width != 1366, has_touch=width != 1366)
            configure(context)
            page = context.new_page()
            if width == 1366:
                check_desktop(context, page, expect)
            else:
                check_mobile(page, expect, width)
            assert page.evaluate('window.planStorageReads') == 0
            context.close()
            print(f'PASS {width}px / offline / storage blocked without reads', flush=True)
        no_script = browser.new_context(offline=True, java_script_enabled=False,
                                        viewport={'width': 320, 'height': 844}, service_workers='block')
        configure(no_script, storage=False)
        check_no_script(no_script, expect)
        no_script.close()
        assert not blocked_requests, f'{len(blocked_requests)} unexpected HTTP(S) requests'
        assert not page_errors, f'{len(page_errors)} uncaught page errors'
        browser.close()
    print('PASS no-script deep link; actual downloads and editable SVG; 0 HTTP(S) requests; 0 page errors')


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--executable-path', required=True, help='approved local Chromium binary; no install')
    parser.add_argument('--scratch-dir', required=True, help='existing authorized scratch directory for browser downloads')
    args = parser.parse_args()
    if not Path(args.executable_path).is_file() or not Path(args.scratch_dir).is_dir():
        parser.error('browser binary or scratch directory is missing; do not install or reroute')
    run(args)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
