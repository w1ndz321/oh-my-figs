'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  decodeDraft, encodeDraft, importDraft, makeInstructions, makeSvg, newPlan, readSource, validLayout,
} = require('../assets/figure-plan.js');

const byteLimit = 1024 * 1024;
const first = 'assets/DSGym/index.html#request';
const second = 'assets/DAComp/index.html#request';
const hrefs = [first, second, ...Array.from({ length: 47 }, (_, index) => `assets/Demo/index.html#part-${index}`)];
const sources = new Map(hrefs.map(href => [href, readSource(href, '合成部件', '合成分组', JSON.stringify({
  citation: '合成出处 https://example.invalid/example', structure: '合成说明', areas: [[1, 2, 3, 4]],
}))]));
const reference = (href, reason = '', change = '') => ({ href, reason, change });
const sample = (overrides = {}) => ({
  format: 'oh-my-figs/plan', version: 1, layout: 'pipeline', modules: ['第二步 🧪', '', '第一步 <image onload="x">', '完成'],
  references: [reference(second, '合成理由\r\n第二行', '改用蓝色'), reference(first, '', '🧪')], ...overrides,
});
const bytes = value => Buffer.from(JSON.stringify(value), 'utf8');
const parsed = value => decodeDraft(bytes(value), sources);
const file = content => ({ size: content.length, arrayBuffer: async () => content });

for (const layout of ['pipeline', 'parallel']) {
  test(`${layout} round trip preserves order, editable content, SVG and instructions`, () => {
    const original = parsed(sample({ layout }));
    const text = encodeDraft(original, sources);
    assert.deepEqual(JSON.parse(text), sample({ layout }));
    assert.doesNotMatch(text, /example\.invalid|合成出处|合成说明|合成部件|"areas"/);
    const restored = decodeDraft(Buffer.from(text), sources);
    assert.deepEqual(restored, original);
    assert.notEqual(restored.modules, original.modules);
    assert.notEqual(restored.references, original.references);
    assert.equal(restored.references.get(first).source, sources.get(first));
    assert.deepEqual([...restored.references.keys()], [second, first]);
    assert.equal(makeSvg(restored), makeSvg(original));
    assert.equal(makeInstructions(restored), makeInstructions(original));
    assert.doesNotMatch(makeSvg(restored), /<image|<script/);
    assert.match(makeSvg(restored), /&lt;image/);
  });
}

test('blank and incomplete parallel drafts remain editable, without enabling drawing exports', () => {
  const draft = sample({ layout: 'parallel', modules: [''], references: [] });
  const plan = parsed(draft);
  assert.deepEqual(JSON.parse(encodeDraft(plan, sources)), draft);
  assert.equal(validLayout(plan), false);
  assert.equal(makeSvg(plan), '');
  assert.equal(makeInstructions(plan), '');
});

test('8 modules, 48 references and exact UTF-16 limits survive a round trip', () => {
  const draft = sample({ modules: Array(8).fill('🧪'.repeat(60)), references: hrefs.slice(0, 48).map(href =>
    reference(href, '🧪'.repeat(1000), '汉'.repeat(2000))) });
  assert.deepEqual(JSON.parse(encodeDraft(parsed(draft), sources)), draft);
});

test('UTF-8 BOM and CRLF formatting are portable; byte limit is inclusive', () => {
  const text = JSON.stringify(sample(), null, 2).replaceAll('\n', '\r\n');
  const content = Buffer.from('\ufeff' + text, 'utf8');
  assert.deepEqual(decodeDraft(content, sources), parsed(sample()));
  const full = Buffer.concat([content, Buffer.alloc(byteLimit - content.length, 0x20)]);
  assert.deepEqual(decodeDraft(full, sources), parsed(sample()));
  assert.throws(() => decodeDraft(Buffer.concat([full, Buffer.from(' ')]), sources), /1 MiB/);
});

test('byte budget is enforced on export, including JSON escapes', () => {
  const plan = newPlan();
  for (const href of hrefs.slice(0, 48)) {
    plan.references.set(href, { source: sources.get(href), reason: '\u0000'.repeat(2000), change: '\u0000'.repeat(2000) });
  }
  assert.throws(() => encodeDraft(plan, sources), /1 MiB/);
  assert.equal(plan.references.size, 48);
});

test('refuse damaged text on save without changing the original plan', () => {
  for (const broken of ['x\u0000y', 'x\ud800', '\uffff']) {
    const plan = newPlan();
    plan.modules[0] = broken;
    assert.throws(() => encodeDraft(plan, sources), /字符/);
    assert.equal(plan.modules[0], broken);
  }
});

const invalidDrafts = [
  ['invalid XML in label', sample({modules:['x\ufffe']}), /字符/],
  ['isolated surrogate in notes', sample({references:[reference(first, 'a\udc00')]}), /字符/],
  ['nonobject root', null, /草稿/],
  ['missing field', { ...sample(), modules: undefined }, /字段/],
  ['extra root field', { ...sample(), source: '合成伪出处' }, /字段/],
  ['prototype root field', { ...sample(), ['__proto__']: { polluted: true } }, /字段/],
  ['wrong format', sample({ format: 'other' }), /草稿/],
  ['unknown version', sample({ version: 2 }), /版本/],
  ['string version', sample({ version: '1' }), /版本/],
  ['prototype layout', sample({ layout: '__proto__' }), /布局/],
  ['coercible layout', sample({ layout: ['parallel'] }), /布局/],
  ['zero modules', sample({ modules: [] }), /模块/],
  ['nine modules', sample({ modules: Array(9).fill('') }), /模块/],
  ['not a module string', sample({ modules: [null] }), /模块/],
  ['multiline module', sample({ modules: ['上\r\n下'] }), /单行/],
  ['Unicode line separator', sample({ modules: ['上\u2028下'] }), /单行/],
  ['module one unit over', sample({ modules: ['🧪'.repeat(60) + 'x'] }), /120/],
  ['references object', sample({ references: {} }), /参考/],
  ['49 references', sample({ references: hrefs.map(href => reference(href)) }), /48/],
  ['duplicate full href', sample({ references: [reference(first), reference(first, '不同笔记')] }), /重复/],
  ['unknown anchor', sample({ references: [reference('assets/DSGym/index.html#missing')] }), /找不到/],
  ['wrong case', sample({ references: [reference(first.toLowerCase())] }), /找不到/],
  ['external href', sample({ references: [reference(`https://example.invalid/${first}`)] }), /找不到/],
  ['noncanonical href', sample({ references: [reference(`./${first}`)] }), /找不到/],
  ['path traversal', sample({ references: [reference(`assets/Demo/../../${first}`)] }), /找不到/],
  ['missing href field', sample({ references: [{ reason: '', change: '' }] }), /字段/],
  ['extra citation', sample({ references: [{ ...reference(first), citation: '合成伪出处' }] }), /字段/],
  ['malicious entry key', sample({ references: [{ ...reference(first), constructor: 'mock' }] }), /字段/],
  ['nonstring note', sample({ references: [reference(first, [])] }), /文本/],
  ['reason one unit over', sample({ references: [reference(first, '🧪'.repeat(1000) + 'x')] }), /2000/],
  ['change one unit over', sample({ references: [reference(first, '', '汉'.repeat(2001))] }), /2000/],
];

for (const [name, draft, diagnostic] of invalidDrafts) {
  test(`rejects ${name} without invoking replacement`, async () => {
    const content = bytes(draft);
    assert.throws(() => decodeDraft(content, sources), diagnostic);
    const old = parsed(sample());
    const before = encodeDraft(old, sources);
    let current = old;
    const status = await importDraft(file(content), sources, () => true, assert.fail, plan => { current = plan; });
    assert.match(status, diagnostic);
    assert.equal(current, old);
    assert.equal(encodeDraft(current, sources), before);
    assert.equal(Object.prototype.polluted, undefined);
  });
}

test('rejects malformed JSON and invalid UTF-8 even within a JSON string', () => {
  assert.throws(() => decodeDraft(Buffer.from('{]'), sources), /JSON/);
  const content = Buffer.concat([Buffer.from('{"note":"'), Buffer.from([0xc0, 0xaf]), Buffer.from('"}')]);
  assert.throws(() => decodeDraft(content, sources), /UTF-8/);
});

test('oversize file is rejected before reading; file errors do not reveal local details', async () => {
  const tooLarge = { size: byteLimit + 1, arrayBuffer: assert.fail };
  assert.match(await importDraft(tooLarge, sources, () => true, assert.fail, assert.fail), /1 MiB/);
  const broken = { size: 20, arrayBuffer: async () => { throw new Error('synthetic local details'); } };
  const diagnostic = await importDraft(broken, sources, () => true, assert.fail, assert.fail);
  assert.match(diagnostic, /无法读取/);
  assert.doesNotMatch(diagnostic, /synthetic/);
});

test('confirmation cancel retains the old plan; acceptance commits a complete fresh plan once', async () => {
  const old = parsed(sample());
  let current = old;
  let commits = 0;
  const replace = plan => { current = plan; commits += 1; };
  const contents = file(bytes(sample({ modules: ['替换'], references: [] })));
  assert.match(await importDraft(contents, sources, () => true, () => false, replace), /取消/);
  assert.equal(current, old);
  assert.equal(commits, 0);
  assert.match(await importDraft(contents, sources, () => true, () => true, replace), /已打开/);
  assert.deepEqual(current.modules, ['替换']);
  assert.equal(current.references.size, 0);
  assert.equal(commits, 1);
});

test('edit during read or confirmation does not overwrite the edited plan', async () => {
  let revision = 0;
  const old = parsed(sample());
  const content = bytes(sample({ modules: ['替换'] }));
  const isUnchanged = () => revision === 0;
  let finishRead;
  const slow = { size: content.length, arrayBuffer: () => new Promise(resolve => { finishRead = resolve; }) };
  const pending = importDraft(slow, sources, isUnchanged, assert.fail, assert.fail);
  old.modules[0] = '仍在编辑';
  revision += 1;
  finishRead(content);
  assert.match(await pending, /已改动/);
  assert.equal(old.modules[0], '仍在编辑');
  const start = revision;
  assert.match(await importDraft(file(content), sources, () => revision === start, () => {
    revision += 1;
    return true;
  }, assert.fail), /已改动/);
});

test('a newer open can finish before an older read without being overwritten', async () => {
  let latest = 1;
  let finishOld;
  let current;
  const olderBytes = bytes(sample({ modules: ['旧请求'] }));
  const slow = { size: olderBytes.length, arrayBuffer: () => new Promise(resolve => { finishOld = resolve; }) };
  const older = importDraft(slow, sources, () => latest === 1, assert.fail, assert.fail);
  latest = 2;
  const newer = await importDraft(file(bytes(sample({ modules: ['新请求'] }))), sources, () => latest === 2,
    () => true, plan => { current = plan; });
  assert.match(newer, /已打开/);
  finishOld(olderBytes);
  assert.match(await older, /已改动/);
  assert.deepEqual(current.modules, ['新请求']);
});
