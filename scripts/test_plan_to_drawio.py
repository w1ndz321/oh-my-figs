"""Offline CLI and native XML contract tests; no editor or server required."""

import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

import plan_to_drawio as convert


SCRIPT = Path(convert.__file__).resolve()
EXAMPLE = SCRIPT.parents[1] / 'docs' / 'examples' / 'plan.json'
LOCK = 'assets/DSGym/index.html#lock'
DAG = 'assets/DAComp/index.html#dag'


def reference(href=LOCK, reason='', change=''):
    return {'href': href, 'reason': reason, 'change': change}


def draft(layout='pipeline', modules=None, references=None):
    return {'format': 'oh-my-figs/plan', 'version': 1, 'layout': layout,
            'modules': ['输入', '输出'] if modules is None else modules,
            'references': [] if references is None else references}


def cells(document, page='layout'):
    root = document.find(f"diagram[@id='{page}']/mxGraphModel/root")
    return {cell.get('id'): cell for cell in root.findall('mxCell')}


def terminals(graph):
    return {(cell.get('source'), cell.get('target')) for cell in graph.values() if cell.get('edge') == '1'}


def rect(cell):
    position = cell.find('mxGeometry')
    return tuple(int(position.get(key)) for key in ('x', 'y', 'width', 'height'))


class DrawioTests(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory(prefix='plan-drawio-')
        self.addCleanup(scratch.cleanup)
        self.scratch = Path(scratch.name)

    def run_cli(self, *arguments):
        return subprocess.run([sys.executable, '-B', str(SCRIPT), *map(str, arguments)],
                              cwd=self.scratch, capture_output=True, text=True, encoding='utf-8', timeout=5)

    def write_plan(self, plan):
        source = self.scratch / 'input.json'
        source.write_text(json.dumps(plan, ensure_ascii=False), encoding='utf-8')
        return source

    def render(self, plan, include_sources=False):
        sources = convert.validate_plan(plan)
        return ET.fromstring(convert.make_drawio(plan, sources if include_sources else ()))

    def assert_native_graph(self, document, expected_vertices, expected_edges):
        self.assertEqual(document.tag, 'mxfile')
        self.assertEqual(document.get('compressed'), 'false')
        root = document.find('diagram/mxGraphModel/root')
        graph = cells(document)
        self.assertEqual(len(graph), len(root))
        self.assertEqual(set(graph), {'0', '1'} | set(expected_vertices) |
                         {f"edge-{source.split('-')[1]}-{target.split('-')[1]}"
                          for source, target in expected_edges})
        self.assertEqual(graph['1'].get('parent'), '0')
        for vertex_id in expected_vertices:
            cell = graph[vertex_id]
            self.assertEqual(cell.get('vertex'), '1')
            self.assertEqual(cell.get('parent'), '1')
            self.assertIn('shape=rectangle;', cell.get('style'))
            self.assertIn('html=0;', cell.get('style'))
            self.assertIsNotNone(cell.get('value'))
        self.assertEqual(terminals(graph), expected_edges)
        for cell in graph.values():
            if cell.get('edge') == '1':
                self.assertIn(cell.get('source'), expected_vertices)
                self.assertIn(cell.get('target'), expected_vertices)
                self.assertIn('endArrow=block;', cell.get('style'))
                self.assertEqual(cell.get('parent'), '1')
                geometry = cell.find('mxGeometry')
                self.assertEqual(geometry.attrib, {'relative': '1', 'as': 'geometry'})
                self.assertEqual(len(geometry), 0)

    def test_cli_example_default_and_sources(self):
        (self.scratch / 'index.html').write_text('not the gallery index', encoding='utf-8')
        sample = convert.read_plan(EXAMPLE)
        outputs = [self.scratch / name for name in ('example.drawio', 'with-sources.drawio', 'again.drawio')]
        for output, flag in zip(outputs, [(), ('--include-sources',), ()]):
            result = self.run_cli(EXAMPLE, output, *flag)
            self.assertEqual(result.returncode, 0, result.stderr)
        raw = outputs[0].read_bytes()
        self.assertEqual(raw, outputs[2].read_bytes())
        main = ET.fromstring(raw)
        self.assertEqual([page.get('id') for page in main], ['layout'])
        self.assert_native_graph(main, {f'module-{index}' for index in range(1, 5)},
                                 {('module-1', 'module-2'), ('module-1', 'module-3'),
                                  ('module-2', 'module-4'), ('module-3', 'module-4')})
        for index, original in enumerate(sample['modules'], 1):
            self.assertEqual(cells(main)[f'module-{index}'].get('value').replace('\n', ''), original)
        raw_with_sources = outputs[1].read_bytes()
        with_sources = ET.fromstring(raw_with_sources)
        self.assertEqual([page.get('id') for page in with_sources], ['layout', 'sources'])
        self.assertEqual(ET.tostring(main[0]).strip(), ET.tostring(with_sources[0]).strip())
        provenance = cells(with_sources, 'sources')
        self.assertEqual(provenance['source-1'].get('value').splitlines(),
                         ['1. 数据文件夹上的锁', 'Fan Nie 等，DSGym v1，第 3 页图 2', LOCK])
        self.assertEqual(provenance['source-2'].get('value').splitlines()[-1], DAG)
        for entry in sample['references']:
            self.assertNotIn(entry['href'].encode(), raw)
            for field in ('reason', 'change'):
                self.assertNotIn(entry[field].encode('utf-8'), raw_with_sources)
        self.assertFalse(any('href' in node.attrib or 'link' in node.attrib for node in with_sources.iter()))

    def test_pipeline_range_and_coordinates(self):
        for count in range(1, 9):
            with self.subTest(count=count):
                document = self.render(draft(modules=['混合节点 Mixed'] * count))
                ids = [f'module-{index}' for index in range(1, count + 1)]
                self.assert_native_graph(document, set(ids), set(zip(ids, ids[1:])))
                vertices = [rect(cells(document)[cell_id]) for cell_id in ids]
                for first, second in zip(vertices, vertices[1:]):
                    self.assertEqual(first[0], second[0])
                    self.assertGreaterEqual(second[1] - (first[1] + first[3]), convert.ROW_GAP)

    def test_parallel_range_and_gutters(self):
        for count in range(4, 9):
            with self.subTest(branches=count - 2):
                document = self.render(draft('parallel', ['长文本' * 40] * count))
                ids = [f'module-{index}' for index in range(1, count + 1)]
                expected = {(ids[0], branch) for branch in ids[1:-1]} | {(branch, ids[-1]) for branch in ids[1:-1]}
                self.assert_native_graph(document, set(ids), expected)
                graph = cells(document)
                first, *branches, last = [rect(graph[cell_id]) for cell_id in ids]
                for branch in branches:
                    self.assertGreaterEqual(branch[0] - (first[0] + first[2]), convert.GUTTER)
                    self.assertGreaterEqual(last[0] - (branch[0] + branch[2]), convert.GUTTER)
                for upper, lower in zip(branches, branches[1:]):
                    self.assertGreaterEqual(lower[1] - (upper[1] + upper[3]), convert.ROW_GAP)
                model = document.find('diagram/mxGraphModel')
                for x_coord, y_coord, width, height in [first, *branches, last]:
                    self.assertGreaterEqual(x_coord, convert.MARGIN)
                    self.assertGreaterEqual(y_coord, convert.MARGIN)
                    self.assertLessEqual(x_coord + width + convert.MARGIN, int(model.get('pageWidth')))
                    self.assertLessEqual(y_coord + height + convert.MARGIN, int(model.get('pageHeight')))

    def test_move_and_edit_one_vertex_then_round_trip(self):
        document = self.render(draft('parallel', ['输入', '较长的分支标签', '分支二', '合并']))
        graph = cells(document)
        original = {cell_id: ET.tostring(cell) for cell_id, cell in graph.items()}
        moving = graph['module-2']
        geometry = moving.find('mxGeometry')
        geometry.set('x', str(int(geometry.get('x')) + 50))
        geometry.set('y', str(int(geometry.get('y')) + 30))
        moving.set('value', '新名称 & edited')
        reread = cells(ET.fromstring(ET.tostring(document, encoding='utf-8')))
        self.assertEqual(reread['module-2'].get('value'), '新名称 & edited')
        self.assertNotEqual(ET.tostring(reread['module-2']), original['module-2'])
        self.assertEqual({key: ET.tostring(cell) for key, cell in reread.items() if key != 'module-2'},
                         {key: raw for key, raw in original.items() if key != 'module-2'})
        self.assertIn(('module-1', 'module-2'), terminals(reread))
        self.assertIn(('module-2', 'module-4'), terminals(reread))

    def test_unfinished_draft_check_vs_export(self):
        for count in range(1, 4):
            with self.subTest(count=count):
                plan = draft('parallel', ['待定'] * count)
                self.assertEqual(convert.validate_plan(plan), [])
                with self.assertRaisesRegex(convert.PlanError, '至少需要 4'):
                    convert.make_drawio(plan)
        for plan in [draft('parallel', ['一个分支'] * 3), draft(modules=['\t \ufeff \ufeff '])]:
            with self.subTest(layout=plan['layout']):
                source = self.write_plan(plan)
                check = self.run_cli(source, '--check')
                self.assertEqual(check.returncode, 0, check.stderr)
                self.assertIn('尚不可导出', check.stdout)
                output = self.scratch / 'incomplete.drawio'
                result = self.run_cli(source, output)
                self.assertEqual(result.returncode, 1)
                self.assertFalse(output.exists())

    def test_escaping_and_inert_label(self):
        label = '''<!DOCTYPE x><script src="https://example.invalid/">&amp;'</script>'''
        payload = convert.make_drawio(draft(modules=[label]))
        self.assertIn(b'&lt;', payload)
        self.assertIn(b'&quot;', payload)
        self.assertIn(b'&amp;amp;', payload)
        self.assertNotIn(b'<!DOCTYPE', payload)
        self.assertNotIn(b'<script', payload)
        document = ET.fromstring(payload)
        cell = cells(document)['module-1']
        self.assertEqual(cell.get('value').replace('\n', ''), label)
        self.assertEqual(set(cell.attrib), {'id', 'value', 'style', 'vertex', 'parent'})
        self.assertEqual([item.tag for item in cell], ['mxGeometry'])
        self.assertIsNone(document.find('.//script'))

    def test_chinese_and_emoji_wrapping(self):
        label = '甲乙丙丁戊己庚辛壬癸' * 12
        complex_label = '界' * 11 + '👩🏽\u200d🔬' + 'e\u0301' * 11 + '🇹🇼' + '末'
        graph = cells(self.render(draft(modules=[label, complex_label])))
        chinese = graph['module-1'].get('value').splitlines()
        mixed = graph['module-2'].get('value').splitlines()
        self.assertEqual([len(line) for line in chinese], [12] * 10)
        self.assertEqual(''.join(chinese), label)
        self.assertEqual(''.join(mixed), complex_label)
        self.assertTrue(mixed[0].endswith('👩🏽\u200d🔬'))
        self.assertTrue(mixed[1].endswith('🇹🇼'))
        self.assertGreater(rect(graph['module-1'])[3], rect(graph['module-2'])[3])

    def test_utf16_limits(self):
        convert.validate_plan(draft(modules=['🧪' * 60, '字' * 120], references=[
            reference(reason='🧪' * 1000, change='字' * 1999 + '\n')]))
        for plan in [draft(modules=['🧪' * 60 + 'x']), draft(modules=['字' * 121]),
                     draft(references=[reference(reason='🧪' * 1001)]),
                     draft(references=[reference(change='字' * 2001)])]:
            with self.subTest(field=next(iter(plan['references']), {}).keys()):
                with self.assertRaisesRegex(convert.PlanError, 'UTF-16'):
                    convert.validate_plan(plan)

    def test_rejects_schema_and_bad_text(self):
        valid = draft()
        bad = [[], {**valid, 'other': None}, {key: value for key, value in valid.items() if key != 'layout'},
               {**valid, 'version': 2}, {**valid, 'version': True}, {**valid, 'version': 1.0},
               {**valid, 'format': 'other'}, {**valid, 'layout': 'tree'}, {**valid, 'layout': []},
               draft(modules=[]), draft(modules=['阶段'] * 9), draft(modules=[44]),
               draft(modules=['甲\n乙']), draft(modules=['甲\r乙']), draft(modules=['甲\u2028乙']),
               draft(modules=['甲\x85乙']), draft(modules=['\ud83d']), draft(modules=['a\x00b']),
               draft(modules=['\ufffe']), draft(references={}), draft(references=[reference(), reference()]),
               draft(references=[{**reference(), 'citation': 'not from the index'}]),
               draft(references=[{'href': LOCK, 'reason': ''}]), draft(references=[reference(change=1)]),
               draft(references=[reference(reason='\udfff')])]
        for index, plan in enumerate(bad):
            with self.subTest(case=index):
                with self.assertRaises(convert.PlanError):
                    convert.validate_plan(plan)

    def test_rejects_malicious_and_unindexed_hrefs(self):
        for href in ['https://example.invalid/asset#lock', '//example.invalid/asset#lock',
                     '/assets/DSGym/index.html#lock', '../' + LOCK, 'assets/../index.html#lock',
                     'assets/DSGym/index.html?file=x#lock', 'assets/DSGym/index.html#%6cock',
                     LOCK + '\n', 'assets\\DSGym\\index.html#lock', LOCK.replace('DSGym', 'dsgym'),
                     'assets/DSGym/index.html#execution', 'assets/Synthetic/index.html#lock']:
            with self.subTest(href=href):
                with self.assertRaises(convert.PlanError):
                    convert.validate_plan(draft(references=[reference(href)]))
        original = Path.read_text
        paths_read = []

        def record_read(path, *args, **kwargs):
            paths_read.append(path)
            return original(path, *args, **kwargs)

        with patch.object(Path, 'read_text', record_read):
            convert.validate_plan(draft(references=[reference(LOCK), reference(DAG)]))
            self.assertEqual(paths_read, [convert.INDEX_PATH])
            with self.assertRaises(convert.PlanError):
                convert.validate_plan(draft(references=[reference('../' + LOCK)]))
            self.assertEqual(paths_read, [convert.INDEX_PATH])

    def test_reference_limit_and_input_order(self):
        all_sources = convert.load_gallery()
        self.assertEqual(len(all_sources), 48)
        hrefs = list(reversed(all_sources))
        plan = draft(references=[reference(href) for href in hrefs])
        graph = cells(self.render(plan, include_sources=True), 'sources')
        self.assertEqual([graph[f'source-{index}'].get('value').splitlines()[-1]
                          for index in range(1, 49)], hrefs)
        with self.assertRaisesRegex(convert.PlanError, '到 48'):
            convert.validate_plan(draft(references=[*plan['references'], reference()]))

    def test_json_and_file_size(self):
        source = self.scratch / 'raw.json'
        raw = json.dumps(draft(), ensure_ascii=False).encode('utf-8')
        padding = b' ' * (convert.MAX_BYTES - len(raw))
        source.write_bytes(raw + padding)
        self.assertEqual(convert.read_plan(source), draft())
        source.write_bytes(raw + padding + b' ')
        with self.assertRaisesRegex(convert.PlanError, '1 MiB'):
            convert.read_plan(source)
        bom = b'\xef\xbb\xbf'
        source.write_bytes(bom + raw)
        self.assertEqual(convert.read_plan(source), draft())
        for payload in [b'\xff', bom + bom + raw, raw[:-1], b'NaN', b'[[Infinity]]',
                        b'{"version":1,"version":2}', b'{"references":[{"href":1,"href":2}]}',
                        b'[' * 5000 + b']' * 5000]:
            with self.subTest(prefix=payload[:40]):
                source.write_bytes(payload)
                with self.assertRaises(convert.PlanError):
                    convert.validate_plan(convert.read_plan(source))
        with self.assertRaises(convert.PlanError):
            convert.read_plan(self.scratch)

    def test_no_clobber_existing_file_or_symlink(self):
        source = self.write_plan(draft())
        existing = self.scratch / 'existing.drawio'
        original = b'already present'
        existing.write_bytes(original)
        result = self.run_cli(source, existing)
        self.assertEqual(result.returncode, 1)
        self.assertIn('未覆盖', result.stderr)
        self.assertEqual(existing.read_bytes(), original)
        dangling = self.scratch / 'link.drawio'
        target = self.scratch / 'absent.drawio'
        dangling.symlink_to(target)
        self.assertEqual(self.run_cli(source, dangling).returncode, 1)
        self.assertFalse(target.exists())
        self.assertTrue(dangling.is_symlink())

    def test_invalid_input_does_not_create_output(self):
        source = self.write_plan({**draft(), 'unexpected': '<script>synthetic marker</script>'})
        output = self.scratch / 'absent.drawio'
        result = self.run_cli(source, output)
        self.assertEqual(result.returncode, 1)
        self.assertNotIn('synthetic marker', result.stderr)
        self.assertFalse(output.exists())
        self.assertEqual(self.run_cli(source).returncode, 2)
        self.assertEqual(self.run_cli(source, '--check', output).returncode, 2)

    def test_missing_index_only_affects_referenced_plans(self):
        with patch.object(convert, 'INDEX_PATH', self.scratch / 'absent.html'):
            self.assertEqual(convert.validate_plan(draft()), [])
            with self.assertRaisesRegex(convert.PlanError, '图库索引'):
                convert.validate_plan(draft(references=[reference()]))


if __name__ == '__main__':
    unittest.main()
