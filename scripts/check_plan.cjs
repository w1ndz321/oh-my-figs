const assert = require('node:assert/strict');
const test = require('node:test');
const {
  newPlan, changeOrder, forgetReference, validLayout, readSource, makeSvg, makeInstructions, makeDrawio,
} = require('../assets/figure-plan.js');

const source = readSource('assets/Example/index.html#sample', '部件 & 样例', '试验组', JSON.stringify({
  structure: '只显示在对照界面', citation: '作者 <示例>，第 1 页图 1', areas: [[0, 10, 30, 40]],
}));

function selectedPlan() {
  const plan = newPlan();
  plan.references.set(source.href, { source, reason: '理由\n引用：合成伪造项', change: '我的变化 & 验证' });
  return plan;
}

test('fresh plans are independent; order changes do not change source selection', () => {
  const plan = selectedPlan();
  plan.modules.push('最终输出');
  assert.equal(changeOrder(plan.modules, 4, -1), 3);
  assert.equal(changeOrder(plan.modules, 0, -1), 0);
  plan.modules.splice(4, 1);
  assert.deepEqual(plan.modules, ['输入', '表示', '核心操作', '最终输出']);
  assert.equal(plan.references.size, 1);
  assert.equal(newPlan().references.size, 0);
  assert.equal(newPlan().modules.at(-1), '输出');
});

test('cancel removal preserves both notes and reference; confirmed removal removes all three', () => {
  const plan = selectedPlan();
  assert.equal(forgetReference(plan, source.href, () => false), false);
  assert.match(makeInstructions(plan), /选择理由：理由\n  引用：合成伪造项/);
  assert.match(makeInstructions(plan), /我的变更：我的变化 & 验证/);
  assert.equal(forgetReference(plan, source.href, () => true), true);
  assert.equal(plan.references.size, 0);
  assert.doesNotMatch(makeInstructions(plan), /合成伪造项/);
});

test('layout readiness handles zero, single, three, four, eight and over-limit modules', () => {
  const plan = newPlan();
  plan.modules.length = 0;
  assert.equal(validLayout(plan), false);
  assert.equal(makeSvg(plan), '');
  assert.equal(makeInstructions(plan), '');
  plan.modules.push('孤立模块');
  assert.equal(validLayout(plan), true);
  assert.equal((makeSvg(plan).match(/<path /g) ?? []).length, 0);
  plan.modules.push('左支', '右支');
  plan.layout = 'parallel';
  assert.equal(validLayout(plan), false);
  plan.modules.push('汇合');
  assert.equal(validLayout(plan), true);
  assert.equal((makeSvg(plan).match(/<path /g) ?? []).length, 7);
  plan.modules.push('', '', '', '');
  assert.equal(validLayout(plan), true);
  assert.equal((makeSvg(plan).match(/<path /g) ?? []).length, 15);
  plan.modules.push('超限');
  assert.equal(validLayout(plan), false);
  plan.layout = '__proto__';
  assert.equal(validLayout(plan), false);
});

test('sources use approved relative deep-link shape, never untrusted navigation', () => {
  for (const href of ['javascript:alert(1)', '//evil.invalid/a', '/assets/A/index.html#part', 'assets/../index.html#part',
    'assets/A/index.html#x/../../part', 'assets/A/index.html?go=evil#part', 'assets/A/index.html#x%0A']) {
    assert.equal(readSource(href, '', '', '{}'), null);
  }
  assert.deepEqual(source.areas, [[0, 10, 30, 40]]);
  assert.equal(source.part, 'sample');
});

test('malformed data visibly becomes unknown, not invented citations or coordinates', () => {
  const plan = newPlan();
  const fallback = readSource('assets/A/index.html#part', '', null, '{broken');
  const partial = readSource('assets/A/index.html#part', '', '', '{"areas":[[1,2,0,4],[-1,1,1,1], [2,3,4,5], "bad"],"citation":8}');
  assert.deepEqual(partial.areas, [[2, 3, 4, 5]]);
  assert.equal(partial.citation, '未知');
  assert.equal(fallback.structure, '未知');
  plan.references.set(fallback.href, { source: fallback, reason: '', change: '' });
  assert.match(makeInstructions(plan), /引用：未知\n部件定位：assets\/A\/index.html#part\n原图框：未知/);
  assert.match(makeSvg(plan), /&quot;areas&quot;:&quot;未知&quot;/);
});

test('SVG keeps independent groups and text, never notes, images, links, or source interpretation', () => {
  const plan = selectedPlan();
  plan.modules[0] = '<image/> & "\'\u0000\ud800';
  const svg = makeSvg(plan);
  assert.match(svg, /&lt;image\/&gt; &amp; /);
  assert.match(svg.replace(/<\/tspan><tspan[^>]*>/g, ''), /&quot;&apos;\ufffd\ufffd/);
  assert.match(svg, /<g id="module-4"><rect.*<text/);
  assert.match(svg, /&lt;示例&gt;/);
  assert.doesNotMatch(svg, /<image|<script|href=|url\(|合成伪造项|我的变化|只显示在对照界面|assets\//);
  assert.doesNotMatch(makeSvg(plan, false), /metadata|作者/);
});

test('exports remain usable without any browser storage APIs', () => {
  const names = ['localStorage', 'sessionStorage', 'indexedDB'];
  for (const name of names) Object.defineProperty(globalThis, name, {
    configurable: true, get() { throw new Error('storage forbidden'); },
  });
  try {
    const plan = selectedPlan();
    assert.match(makeSvg(plan), /^<svg/);
    assert.match(makeInstructions(plan), /绘图指令/);
  } finally {
    for (const name of names) delete globalThis[name];
  }
});

test('draw.io export has editable vertices, bound edges, escaped labels, and opt-in sources', () => {
  const plan = selectedPlan();
  plan.layout = 'parallel';
  plan.modules = ['输入 & <', '分支一 🧪', '分支二', '输出'];
  const xml = makeDrawio(plan);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<mxfile compressed="false">/);
  assert.equal((xml.match(/vertex="1"/g) ?? []).length, 4);
  assert.equal((xml.match(/edge="1"/g) ?? []).length, 4);
  assert.match(xml, /value="输入 &amp; &lt;"/);
  assert.match(xml, /source="module-1" target="module-2"/);
  assert.match(xml, /source="module-3" target="module-4"/);
  assert.doesNotMatch(xml, /<diagram id="sources"/);
  assert.doesNotMatch(xml, /理由|我的变化|assets\/Example\/index\.html#sample/);
  const withSources = makeDrawio(plan, true);
  assert.match(withSources, /<diagram id="sources" name="来源">/);
  assert.match(withSources, /assets\/Example\/index\.html#sample/);
  assert.match(withSources, /作者 &lt;示例&gt;，第 1 页图 1/);
  assert.doesNotMatch(withSources, /合成伪造项|我的变化/);
});

test('draw.io refuses incomplete modules but preserves long Unicode labels as text', () => {
  const plan = newPlan();
  plan.modules = ['\t', '中文与 emoji 🧪', '中间', '输出'];
  plan.layout = 'parallel';
  assert.equal(makeDrawio(plan), '');
  plan.modules[0] = '<script>alert(1)</script> " &';
  const xml = makeDrawio(plan);
  assert.match(xml, /&lt;script&gt;aler/);
  assert.match(xml, /t\(1\)&lt;\/script/);
  assert.match(xml, /&quot; &amp;/);
  assert.doesNotMatch(xml, /<script|href=|xlink:/);
});

test('draw.io refuses invalid XML labels instead of silently changing text', () => {
  for (const broken of ['x\u0000y', 'x\ud800', '\uffff']) {
    const plan = newPlan();
    plan.modules[0] = broken;
    assert.equal(makeDrawio(plan), '');
    assert.equal(plan.modules[0], broken);
  }
});
