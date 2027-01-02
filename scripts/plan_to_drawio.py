#!/usr/bin/env python3
"""Validate an oh-my-figs v1 plan and export editable, uncompressed draw.io XML."""

import argparse
from dataclasses import dataclass
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import stat
import sys
import unicodedata
import xml.etree.ElementTree as ET


INDEX_PATH = Path(__file__).resolve().parents[1] / 'index.html'
MAX_BYTES = 1024 * 1024
SOURCE_HREF = re.compile(r'assets/[A-Za-z0-9_-]+/index\.html#[A-Za-z0-9_-]+')
INVALID_XML = re.compile(r'[^\t\n\r\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]')
LINE_BREAK = re.compile(r'[\r\n\x85\u2028\u2029]')
LABEL_PADDING = re.compile(r'^[\s\ufeff]+|[\s\ufeff]+$')
MARGIN = 32
NODE_WIDTH = 288
ROW_GAP = 44
GUTTER = 176
NODE_STYLE = ('shape=rectangle;rounded=0;html=0;whiteSpace=nowrap;align=center;'
              'verticalAlign=middle;fontSize=16;fontColor=#172b4d;'
              'fillColor=#eaf2ff;strokeColor=#416799;strokeWidth=2;')
SOURCE_STYLE = ('shape=rectangle;rounded=0;html=0;whiteSpace=nowrap;align=left;'
                'verticalAlign=middle;spacingLeft=16;fontSize=16;fontColor=#172b4d;'
                'fillColor=#f5f7fa;strokeColor=#9daec3;')


class PlanError(ValueError):
    pass


@dataclass(frozen=True)
class Source:
    href: str
    title: str
    citation: str


class GalleryIndex(HTMLParser):
    def __init__(self):
        super().__init__()
        self.card = None
        self.source = None
        self.sources = {}

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        classes = (attributes.get('class') or '').split()
        if tag == 'article' and 'result' in classes and 'data-reference' in attributes:
            if self.card is not None:
                raise PlanError('图库索引的参考卡片结构异常。')
            self.card = attributes
        if tag == 'a' and self.card is not None and 'result-link' in classes:
            href = attributes.get('href') or ''
            if not SOURCE_HREF.fullmatch(href) or self.source is not None or href in self.sources:
                raise PlanError('图库索引的部件链接无效或重复。')
            metadata = decode_json(self.card['data-reference'] or '')
            if not isinstance(metadata, dict):
                raise PlanError('图库索引的引用元数据异常。')
            title = self.card.get('data-title') or '未知'
            citation = metadata.get('citation') or '未知'
            if any(not isinstance(text, str) or INVALID_XML.search(text) for text in (title, citation)):
                raise PlanError('图库索引的来源文字异常。')
            self.source = Source(href, ' '.join(title.split()) or '未知',
                                 ' '.join(citation.split()) or '未知')

    def handle_endtag(self, tag):
        if tag == 'article' and self.card is not None:
            if self.source is None:
                raise PlanError('图库索引的参考卡片缺少部件链接。')
            self.sources[self.source.href] = self.source
            self.card = self.source = None


def load_gallery():
    try:
        index = INDEX_PATH.read_text(encoding='utf-8')
        _, start, remainder = index.partition('<!-- COMPONENT_INDEX_START -->')
        fragment, end, _ = remainder.partition('<!-- COMPONENT_INDEX_END -->')
        if not start or not end:
            raise PlanError('图库索引缺少部件区。')
        parser = GalleryIndex()
        parser.feed(fragment)
        parser.close()
        if parser.card is not None or not parser.sources:
            raise PlanError('图库索引的部件区不完整。')
    except (OSError, ValueError, RecursionError):
        raise PlanError('无法读取脚本随附的图库索引或其部件区异常。') from None
    return parser.sources


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise PlanError('JSON 对象含重复字段。')
        result[key] = value
    return result


def reject_constant(_value):
    raise PlanError('JSON 含非标准数值。')


def decode_json(text):
    return json.loads(text, object_pairs_hook=unique_object, parse_constant=reject_constant)


def read_plan(path):
    try:
        flags = os.O_RDONLY | getattr(os, 'O_NONBLOCK', 0) | getattr(os, 'O_BINARY', 0)
        descriptor = os.open(path, flags)
        try:
            if not stat.S_ISREG(os.fstat(descriptor).st_mode):
                raise PlanError('草稿必须是普通文件。')
            with os.fdopen(descriptor, 'rb', closefd=False) as stream:
                raw = stream.read(MAX_BYTES + 1)
        finally:
            os.close(descriptor)
    except OSError:
        raise PlanError('无法读取草稿文件。') from None
    if len(raw) > MAX_BYTES:
        raise PlanError('草稿超过 1 MiB。')
    try:
        return decode_json(raw.decode('utf-8-sig'))
    except PlanError:
        raise
    except (ValueError, RecursionError):
        raise PlanError('草稿不是有效的 UTF-8 JSON。') from None


def validate_text(value, limit, field):
    if not isinstance(value, str) or INVALID_XML.search(value):
        raise PlanError(f'{field}须为不含非法控制符或孤立代理项的字符串。')
    if len(value.encode('utf-16-le')) // 2 > limit:
        raise PlanError(f'{field}超过 {limit} 个 UTF-16 码元。')


def validate_plan(plan):
    if not isinstance(plan, dict) or plan.keys() != {'format', 'version', 'layout', 'modules', 'references'}:
        raise PlanError('草稿顶层字段必须恰为 format、version、layout、modules、references。')
    if plan['format'] != 'oh-my-figs/plan' or type(plan['version']) is not int or plan['version'] != 1:
        raise PlanError('仅支持 oh-my-figs/plan 整数版本 1。')
    if plan['layout'] not in ('pipeline', 'parallel'):
        raise PlanError('layout 必须为 pipeline 或 parallel。')
    modules = plan['modules']
    if not isinstance(modules, list) or not 1 <= len(modules) <= 8:
        raise PlanError('modules 必须是包含 1 到 8 个模块的数组。')
    for index, label in enumerate(modules, 1):
        validate_text(label, 120, f'模块 {index}')
        if LINE_BREAK.search(label):
            raise PlanError(f'模块 {index} 必须是单行。')

    references = plan['references']
    if not isinstance(references, list) or len(references) > 48:
        raise PlanError('references 必须是包含 0 到 48 个引用的数组。')
    seen = set()
    for index, entry in enumerate(references, 1):
        if not isinstance(entry, dict) or entry.keys() != {'href', 'reason', 'change'}:
            raise PlanError(f'引用 {index} 的字段必须恰为 href、reason、change。')
        href = entry['href']
        if not isinstance(href, str) or not SOURCE_HREF.fullmatch(href):
            raise PlanError(f'引用 {index} 的 href 不是图库部件相对链接。')
        if href in seen:
            raise PlanError(f'引用 {index} 重复。')
        seen.add(href)
        validate_text(entry['reason'], 2000, f'引用 {index} 的理由')
        validate_text(entry['change'], 2000, f'引用 {index} 的变更')

    gallery = load_gallery() if references else {}
    sources = []
    for index, entry in enumerate(references, 1):
        source = gallery.get(entry['href'])
        if source is None:
            raise PlanError(f'引用 {index} 的 href 不在图库索引中。')
        sources.append(source)
    return sources


def module_label(label):
    return LABEL_PADDING.sub('', label).replace('\t', ' ')


def unfinished(plan):
    if plan['layout'] == 'parallel' and len(plan['modules']) < 4:
        return '并行汇合至少需要 4 个模块（输入、两个分支、输出）。'
    for index, label in enumerate(plan['modules'], 1):
        if not module_label(label):
            return f'模块 {index} 为空。'
    return None


def glyphs(text):
    unit = ''
    regional = False
    for char in text:
        code = ord(char)
        is_regional = 0x1F1E6 <= code <= 0x1F1FF
        extends = (unicodedata.category(char).startswith('M') or char == '\u200d'
                   or 0x1F3FB <= code <= 0x1F3FF or 0xE0020 <= code <= 0xE007F)
        if unit and (extends or unit.endswith('\u200d') or (regional and is_regional)):
            unit += char
            regional = False
        else:
            if unit:
                yield unit
            unit = char
            regional = is_regional
    if unit:
        yield unit


def wrap_label(text, columns):
    items = list(glyphs(text))
    lines = []
    start = 0
    while start < len(items):
        stop = min(start + columns, len(items))
        if stop < len(items) and not items[stop].isspace():
            for split in range(stop - 1, start + columns // 2 - 1, -1):
                if items[split].isspace():
                    stop = split + 1
                    break
        lines.append(''.join(items[start:stop]))
        start = stop
    return lines


def labels_and_heights(modules):
    wrapped = [wrap_label(module_label(label), 12) for label in modules]
    return [('\n'.join(lines), 28 + 22 * len(lines)) for lines in wrapped]


def diagram_page(document, page_id, name, width, height):
    diagram = ET.SubElement(document, 'diagram', id=page_id, name=name)
    graph = ET.SubElement(diagram, 'mxGraphModel', grid='1', gridSize='10', guides='1',
                          connect='1', arrows='1', page='1', pageScale='1',
                          pageWidth=str(width), pageHeight=str(height), math='0')
    root = ET.SubElement(graph, 'root')
    ET.SubElement(root, 'mxCell', id='0')
    ET.SubElement(root, 'mxCell', id='1', parent='0')
    return root


def vertex(root, cell_id, label, x, y, width, height, style=NODE_STYLE):
    cell = ET.SubElement(root, 'mxCell', id=cell_id, value=label, style=style, vertex='1', parent='1')
    ET.SubElement(cell, 'mxGeometry', x=str(x), y=str(y), width=str(width), height=str(height),
                  attrib={'as': 'geometry'})


def edge(root, source, target, parallel):
    ports = ('exitX=1;exitY=0.5;entryX=0;entryY=0.5;' if parallel else
             'exitX=0.5;exitY=1;entryX=0.5;entryY=0;')
    style = 'noEdgeStyle=1;endArrow=block;endFill=1;strokeColor=#416799;strokeWidth=2;' + ports
    cell = ET.SubElement(root, 'mxCell', id=f'edge-{source}-{target}', edge='1', parent='1',
                         source=f'module-{source}', target=f'module-{target}', style=style)
    ET.SubElement(cell, 'mxGeometry', relative='1', attrib={'as': 'geometry'})


def draw_layout(document, plan):
    nodes = labels_and_heights(plan['modules'])
    count = len(nodes)
    parallel = plan['layout'] == 'parallel'
    if parallel:
        first, *branches, last = nodes
        branch_height = sum(height for _, height in branches) + ROW_GAP * (len(branches) - 1)
        content_height = max(branch_height, first[1], last[1])
        middle_x = MARGIN + NODE_WIDTH + GUTTER
        last_x = middle_x + NODE_WIDTH + GUTTER
        root = diagram_page(document, 'layout', '布局', last_x + NODE_WIDTH + MARGIN,
                            content_height + 2 * MARGIN)
        vertex(root, 'module-1', first[0], MARGIN, MARGIN + (content_height - first[1]) // 2,
               NODE_WIDTH, first[1])
        top = MARGIN + (content_height - branch_height) // 2
        for index, (label, height) in enumerate(branches, 2):
            vertex(root, f'module-{index}', label, middle_x, top, NODE_WIDTH, height)
            top += height + ROW_GAP
        vertex(root, f'module-{count}', last[0], last_x, MARGIN + (content_height - last[1]) // 2,
               NODE_WIDTH, last[1])
        for index in range(2, count):
            edge(root, 1, index, parallel)
            edge(root, index, count, parallel)
    else:
        content_height = sum(height for _, height in nodes) + ROW_GAP * (count - 1)
        root = diagram_page(document, 'layout', '布局', NODE_WIDTH + 2 * MARGIN,
                            content_height + 2 * MARGIN)
        top = MARGIN
        for index, (label, height) in enumerate(nodes, 1):
            vertex(root, f'module-{index}', label, MARGIN, top, NODE_WIDTH, height)
            top += height + ROW_GAP
        for index in range(1, count):
            edge(root, index, index + 1, parallel)


def draw_sources(document, sources):
    rows = []
    width = max(760, max(len(source.href) for source in sources) * 17 + 48)
    for index, source in enumerate(sources, 1):
        lines = wrap_label(f'{index}. {source.title}', 30) + wrap_label(source.citation, 30)
        rows.append(('\n'.join([*lines, source.href]), 26 + 22 * (len(lines) + 1)))
    height = sum(row_height for _, row_height in rows) + 20 * (len(rows) - 1)
    root = diagram_page(document, 'sources', '来源', width + 2 * MARGIN, height + 2 * MARGIN)
    top = MARGIN
    for index, (label, row_height) in enumerate(rows, 1):
        vertex(root, f'source-{index}', label, MARGIN, top, width, row_height, SOURCE_STYLE)
        top += row_height + 20


def make_drawio(plan, sources=()):
    pending = unfinished(plan)
    if pending:
        raise PlanError(pending)
    document = ET.Element('mxfile', compressed='false')
    draw_layout(document, plan)
    if sources:
        draw_sources(document, sources)
    ET.indent(document, space='  ')
    return ET.tostring(document, encoding='utf-8', xml_declaration=True) + b'\n'


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plan', type=Path, help='UTF-8 v1 draft JSON')
    parser.add_argument('output', nargs='?', type=Path, help='new .drawio file (never overwritten)')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='validate a draft without exporting')
    mode.add_argument('--include-sources', action='store_true', help='add a page of local source labels')
    args = parser.parse_args(argv)
    if args.check != (args.output is None):
        parser.error('provide either an output path or --check')
    if args.output is not None and args.output.suffix.lower() != '.drawio':
        parser.error('output must have a .drawio extension')
    try:
        plan = read_plan(args.plan)
        sources = validate_plan(plan)
        if args.check:
            pending = unfinished(plan)
            print(f'草稿合法，尚不可导出：{pending}' if pending else '草稿合法，可以导出。')
            return 0
        payload = make_drawio(plan, sources if args.include_sources else ())
        with args.output.open('xb') as stream:
            stream.write(payload)
    except PlanError as error:
        print(f'错误：{error}', file=sys.stderr)
        return 1
    except FileExistsError:
        print('错误：输出路径已存在，未覆盖。', file=sys.stderr)
        return 1
    except OSError:
        print('错误：无法写完输出；若新文件已建立，可能不完整。', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
