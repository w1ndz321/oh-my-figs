'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');
const {
  addEdge, canvasFromTemplate, createCanvasState, decodeCanvas, deleteEdge, edgePoints, edgeRoute, encodeCanvas,
  makeCanvasDrawio, makeCanvasSvg, moveNode, renameNode,
} = require('../assets/free-canvas.js');
const { decodeDraft, encodeDraft } = require('../assets/figure-plan.js');

const root = join(__dirname, '..');
const markup = readFileSync(join(root, 'index.html'), 'utf8');
const asset = name => readFileSync(join(root, 'assets', name), 'utf8');
const bytes = state => Buffer.from(encodeCanvas(state));
const legacy = modules => ({ format: 'oh-my-figs/plan', version: 1, modules, layout: 'pipeline', references: [] });
const singleFile = content => ({ size: content.length, arrayBuffer: async () => content });
const pathData = route => route.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');

function harness() {
  let active;
  let confirmation = false;
  const questions = [];
  const objectUrls = new Map();
  const downloads = new Map();

  class Element {
    constructor(tag = 'div', parent = null) {
      this.tag = tag;
      this.parent = parent;
      this.children = [];
      this.attributes = new Map();
      this.dataset = {};
      this.listeners = new Map();
      this.value = '';
      this.disabled = false;
      this.open = false;
      this.scrollLeft = this.scrollTop = 0;
      const classes = new Set();
      this.classList = {
        remove: name => classes.delete(name),
        toggle: (name, add = !classes.has(name)) => add ? Boolean(classes.add(name)) : !classes.delete(name),
      };
    }

    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) { this.attributes.delete(name); }
    addEventListener(name, listener) {
      if (!this.listeners.has(name)) this.listeners.set(name, []);
      this.listeners.get(name).push(listener);
    }

    fire(type, fields = {}) {
      let stopped = false;
      const event = {
        type, target: this, defaultPrevented: false,
        stopPropagation() { stopped = true; }, preventDefault() { this.defaultPrevented = true; }, ...fields,
      };
      const results = [];
      for (let target = this; target; target = target.parent) {
        for (const listener of target.listeners.get(type) ?? []) results.push(listener(event));
        if (stopped || !['click', 'keydown', 'pointerdown', 'pointermove', 'pointerup'].includes(type)) break;
      }
      return Promise.all(results);
    }

    append(...elements) { for (const element of elements) { element.parent = this; this.children.push(element); } }
    replaceChildren(...elements) {
      for (const child of this.children) child.parent = null;
      this.children = [];
      this.append(...elements);
    }

    after(element) { this.next = element; }
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
    matches(selector) { return selector.split(', ').includes(this.tag); }
    querySelector(selector) {
      return this.children.find(child => child.tag === selector || child.selector === selector) ??
        this.children.map(child => child.querySelector(selector)).find(Boolean) ?? null;
    }

    focus() {
      if (this.disabled || active === this) return;
      active?.blur();
      active = this;
      this.fire('focus');
    }

    blur() { if (active === this) { active = null; this.fire('blur'); } }
    select() { this.selectedText = true; }
    getBoundingClientRect() { return { left: 0, top: 0, right: 1200, bottom: 720, width: 1200, height: 720 }; }
    showModal() { this.open = true; }
    close() { this.open = false; this.fire('close'); }
    click() {
      if (this.disabled || this.hidden) return;
      if (this.tag === 'a') downloads.set(this.download, objectUrls.get(this.href));
      return this.fire('click');
    }
  }

  function dialogFromMarkup(id, prefix) {
    const template = markup.match(new RegExp(`<dialog id="${id}"[\\s\\S]*?</dialog>`))[0];
    const dialog = new Element('dialog');
    dialog.id = id;
    for (const match of template.matchAll(/<([a-z][\w-]*)\b([^<>]*)>/g)) {
      const [, tag, attributes] = match;
      const data = attributes.match(new RegExp(`\\bdata-${prefix}-[\\w-]+`));
      const idMatch = attributes.match(/\bid="([^"]+)"/);
      if (!data && !idMatch) continue;
      const element = new Element(tag);
      element.selector = data ? `[${data[0]}]` : `#${idMatch[1]}`;
      element.hidden = /\bhidden(?:\s|$)/.test(attributes);
      element.disabled = /\bdisabled(?:\s|$)/.test(attributes);
      if (element.selector === '[data-free-edges]' || element.selector === '[data-free-nodes]') {
        dialog.querySelector('[data-free-svg]').append(element);
      } else dialog.append(element);
    }
    return dialog;
  }

  const canvas = dialogFromMarkup('free-canvas', 'free');
  const plan = dialogFromMarkup('figure-plan', 'plan');
  const search = new Element();
  const window = new Element();
  window.dispatchEvent = event => window.fire(event.type, { detail: event.detail });
  window.confirm = message => { questions.push(message); return confirmation; };
  const document = {
    get activeElement() { return active; },
    getElementById: id => id === 'free-canvas' ? canvas : plan,
    querySelector: selector => selector === '.component-search' ? search : null,
    querySelectorAll: () => [],
    createElement: tag => new Element(tag),
    createElementNS: (_namespace, tag) => new Element(tag),
    importNode: node => node,
  };
  const globals = {
    window, document, TextEncoder, TextDecoder, Blob, setTimeout: () => {},
    CustomEvent: class { constructor(type, { detail }) { this.type = type; this.detail = detail; } },
    DOMParser: class { parseFromString() { return { documentElement: new Element('svg') }; } },
    URL: { createObjectURL(blob) { const url = `blob:test-${objectUrls.size}`; objectUrls.set(url, blob); return url; } },
  };
  runInNewContext(asset('figure-plan.js'), globals);
  runInNewContext(asset('free-canvas.js'), globals);
  const free = name => canvas.querySelector(`[data-free-${name}]`);
  const old = name => plan.querySelector(`[data-plan-${name}]`);
  const inspector = free('label');
  const load = file => { free('file').files = [file]; return free('file').fire('change'); };
  return {
    canvas, plan, free, old, inspector, load, questions, downloads,
    openPlan: () => search.next.children[0].click(),
    openCanvas: () => old('free-open').click(),
    confirm: value => { confirmation = value; },
    edit: value => { inspector.value = value; return inspector.fire('input'); },
    node: index => free('nodes').children[index],
    edge: id => free('edges').children.find(element => element.dataset.edgeId === id),
    hit: index => free('edges').children[index],
    saved: async () => {
      free('save').click();
      return JSON.parse(await downloads.get('free-figure.canvas.json').text());
    },
  };
}

function pairedState(first, second, sourcePort, targetPort) {
  let state = moveNode(createCanvasState(['甲', '乙']), 'node-1', ...first);
  state = moveNode(state, 'node-2', ...second);
  state.edges = [];
  state = addEdge(state, 'node-1', 'node-2', sourcePort, targetPort);
  return addEdge(state, 'node-2', 'node-1', targetPort, sourcePort);
}

for (const [orientation, first, second, exit, entry] of [
  ['horizontal', [80, 180], [520, 180], 'right', 'left'],
  ['vertical', [100, 70], [100, 430], 'bottom', 'top'],
  ['diagonal', [130, 120], [620, 420], 'right', 'left'],
  ['top boundary', [100, 0], [530, 0], 'top', 'top'],
]) {
  test(`${orientation}: distinct selectable routes, shared SVG/draw.io geometry and straight survivor`, async () => {
    const ui = harness();
    ui.openPlan(); ui.openCanvas();
    const state = pairedState(first, second, exit, entry);
    await ui.load(singleFile(bytes(state)));
    const routes = state.edges.map(edge => edgeRoute(state, edge));
    const [forward, reverse] = routes;
    assert.deepEqual(forward[0], reverse[2]);
    assert.deepEqual(forward[2], reverse[0]);
    const separation = Math.hypot(forward[1].x - reverse[1].x, forward[1].y - reverse[1].y);
    assert.ok(Math.abs(separation - 48) < 1e-8);
    if (orientation !== 'top boundary') {
      for (const axis of ['x', 'y']) assert.ok(Math.abs(forward[1][axis] + reverse[1][axis] - forward[0][axis] - forward[2][axis]) < 1e-8);
    }
    assert.ok(routes.every(route => route[1].x > 0 && route[1].x < 1200 && route[1].y > 0 && route[1].y < 720));
    const svg = makeCanvasSvg(state);
    const drawio = makeCanvasDrawio(state);
    for (const [index, edge] of state.edges.entries()) {
      const route = routes[index];
      const [start, bend, end] = route;
      const data = pathData(route);
      assert.equal(ui.edge(edge.id).getAttribute('d'), data);
      assert.equal(ui.hit(index).getAttribute('d'), data);
      assert.ok(svg.includes(`id="${edge.id}" d="${data}"`));
      const cell = drawio.match(new RegExp(`<mxCell id="${edge.id}"[^]*?</mxCell>`))[0];
      const [source, target] = [state.nodes.find(node => node.id === edge.source), state.nodes.find(node => node.id === edge.target)];
      assert.ok(cell.includes(`source="${edge.source}" target="${edge.target}"`));
      assert.ok(cell.includes(`exitX=${(start.x - source.x) / source.width};exitY=${(start.y - source.y) / source.height};entryX=${(end.x - target.x) / target.width};entryY=${(end.y - target.y) / target.height};exitPerimeter=0;entryPerimeter=0;`));
      assert.ok(cell.includes(`<Array as="points"><mxPoint x="${bend.x}" y="${bend.y}"/></Array>`));
    }
    const [firstEdge, secondEdge] = state.edges;
    for (const [index, removed, kept] of [[1, secondEdge, firstEdge], [0, firstEdge, secondEdge]]) {
      ui.hit(index).click();
      assert.equal(ui.edge(removed.id).getAttribute('aria-selected'), 'true');
      assert.equal(ui.edge(kept.id).getAttribute('aria-selected'), 'false');
      assert.equal(ui.inspector.disabled, true);
      await ui.edge(removed.id).fire('keydown', { key: 'Delete' });
      const { start, end } = edgePoints(state, kept);
      assert.equal(ui.edge(removed.id), undefined);
      assert.equal(ui.edge(kept.id).getAttribute('d'), pathData([start, end]));
      const saved = await ui.saved();
      assert.deepEqual(saved.edges, [kept]);
      assert.ok(makeCanvasSvg(saved).includes(`id="${kept.id}" d="${pathData([start, end])}"`));
      assert.doesNotMatch(makeCanvasDrawio(saved), /<mxPoint/);
      ui.free('undo').click();
      assert.equal(ui.edge(removed.id).getAttribute('d'), pathData(routes[index]));
    }
  });
}

test('legacy labels retain XML-safe code points, whitespace and UTF-16 length without truncating old canvas files', () => {
  const label = ' 甲\u007f\t🧪 <&> ';
  const limit = '🧪'.repeat(60);
  const modules = [label, limit, '', '\t '];
  const sources = new Map();
  const plan = decodeDraft(Buffer.from(JSON.stringify(legacy(modules))), sources);
  const state = canvasFromTemplate(plan);
  assert.deepEqual(decodeCanvas(bytes(state)).nodes.map(node => node.label), modules);
  assert.equal(encodeDraft(plan, sources).includes('甲\u007f\\t🧪'), true);
  for (const xml of [makeCanvasSvg(state), makeCanvasDrawio(state)]) assert.ok(xml.includes('甲\u007f&#9;🧪 &lt;&amp;&gt; '));
  for (const [invalid, pattern] of [['坏\u0001字', /模块 2.*第 2 个.*U\+0001/], ['\ud800', /模块 2.*U\+D800/], ['\uffff', /模块 2.*U\+FFFF/]]) {
    const source = legacy(['甲', invalid]);
    assert.throws(() => decodeDraft(Buffer.from(JSON.stringify(source)), sources), /控制字符或不完整字符/);
    assert.throws(() => canvasFromTemplate(source), pattern);
    assert.equal(source.modules[1], invalid);
  }
  assert.throws(() => canvasFromTemplate({ modules: [`${limit}x`] }), /模块 1.*120/);
  assert.throws(() => renameNode(state, 'node-1', `${limit}x`), /120/);
  assert.throws(() => renameNode(state, 'node-1', '多\u2028行'), /单行/);
  const pastCanvas = createCanvasState();
  pastCanvas.nodes[0].label = `${limit}原有长名称`;
  assert.equal(decodeCanvas(bytes(pastCanvas)).nodes[0].label, pastCanvas.nodes[0].label);
});

test('inspector follows mouse, F2, Enter, Escape, history and label edits without stealing IME keys', async () => {
  const ui = harness();
  ui.openPlan(); ui.openCanvas();
  assert.equal(ui.inspector.disabled, true);
  assert.equal(ui.inspector.value, '');
  ui.node(0).focus();
  await ui.node(0).fire('keydown', { key: 'F2' });
  assert.equal(ui.inspector.disabled, false);
  assert.equal(ui.inspector.selectedText, true);
  await ui.inspector.fire('compositionstart');
  ui.edit('正在组合');
  await ui.inspector.fire('keydown', { key: 'Enter', isComposing: true });
  assert.equal(ui.inspector.value, '正在组合');
  await ui.inspector.fire('compositionend');
  await ui.inspector.fire('keydown', { key: 'Enter' });
  assert.match(ui.node(0).getAttribute('aria-label'), /正在组合/);
  ui.free('undo').click();
  assert.equal(ui.inspector.value, '输入');
  ui.free('redo').click();
  assert.equal(ui.inspector.value, '正在组合');
  ui.edit('点击连线前的文字');
  ui.edge('edge-1').click();
  assert.equal(ui.inspector.value, '');
  assert.equal(ui.inspector.disabled, true);
  assert.match(ui.node(0).getAttribute('aria-label'), /点击连线前的文字/);
  await ui.node(1).fire('keydown', { key: 'Enter' });
  assert.equal(ui.inspector.value, '表示');
  await ui.node(1).fire('keydown', { key: 'F2' });
  ui.edit('取消此编辑');
  await ui.inspector.fire('keydown', { key: 'Escape' });
  assert.equal(ui.inspector.value, '表示');
  ui.free('svg').click();
  assert.equal(ui.inspector.disabled, true);
  assert.equal(ui.inspector.value, '');
  ui.free('add').click();
  assert.equal(ui.inspector.disabled, false);
  ui.free('undo').click();
  assert.equal(ui.inspector.disabled, true);
});

test('auto layout is undoable; close, same-template reopen and rejected conversion retain local work', async () => {
  const ui = harness();
  ui.openPlan(); ui.openCanvas();
  ui.node(0).click();
  ui.edit('关闭前的未保存文字');
  await ui.node(0).fire('keydown', { key: 'ArrowRight' });
  const moved = ui.node(0).getAttribute('transform');
  ui.free('auto').click();
  assert.notEqual(ui.node(0).getAttribute('transform'), moved);
  ui.free('undo').click();
  assert.equal(ui.node(0).getAttribute('transform'), moved);
  await ui.canvas.fire('cancel');
  assert.equal(ui.canvas.open, false);
  ui.openPlan(); ui.openCanvas();
  assert.equal(ui.canvas.open, true);
  assert.equal(ui.questions.length, 0);
  assert.equal(ui.inspector.value, '关闭前的未保存文字');
  assert.equal(ui.node(0).getAttribute('transform'), moved);
  ui.free('close').click();
  ui.openPlan();
  const oldInput = ui.old('modules').children[1].querySelector('input');
  oldInput.value = '坏\u0000字';
  await oldInput.fire('input');
  ui.openCanvas();
  assert.equal(ui.canvas.open, false);
  assert.equal(ui.plan.open, true);
  assert.match(ui.old('message').textContent, /模块 2.*U\+0000.*均未更改/);
  assert.equal(ui.questions.length, 0);
  assert.equal(oldInput.value, '坏\u0000字');
  ui.old('free-resume').click();
  assert.equal(ui.canvas.open, true);
  assert.equal(ui.inspector.value, '关闭前的未保存文字');
  ui.free('close').click();
  ui.openPlan();
  const currentInput = ui.old('modules').children[1].querySelector('input');
  currentInput.value = '表示';
  await currentInput.fire('input');
  const layout = ui.plan.querySelector('#plan-layout');
  layout.value = 'parallel';
  await layout.fire('change');
  ui.openCanvas();
  assert.equal(ui.plan.open, true);
  assert.match(ui.old('message').textContent, /取消切换/);
  assert.equal(ui.questions.length, 1);
  ui.confirm(true);
  ui.openCanvas();
  assert.equal(ui.plan.open, false);
  assert.equal(ui.canvas.open, true);
  assert.equal(ui.inspector.disabled, true);
  assert.equal((await ui.saved()).layout, 'parallel');
});

test('import validates first, confirms only dirty replacements, and resets inspector only on acceptance', async () => {
  const ui = harness();
  const candidate = bytes(createCanvasState(['导入后']));
  ui.openPlan(); ui.openCanvas();
  ui.node(0).click();
  ui.edit('导入按钮前的文字');
  ui.free('open').click();
  assert.equal(ui.inspector.value, '导入按钮前的文字');
  await ui.load(singleFile(Buffer.from('{')));
  assert.equal(ui.questions.length, 0);
  assert.match(ui.free('message').textContent, /UTF-8 JSON/);
  await ui.load(singleFile(candidate));
  assert.equal(ui.questions.length, 1);
  assert.equal(ui.inspector.disabled, false);
  assert.match(ui.node(0).getAttribute('aria-label'), /导入按钮前的文字/);
  ui.confirm(true);
  await ui.load(singleFile(candidate));
  assert.equal(ui.questions.length, 2);
  assert.equal(ui.inspector.disabled, true);
  assert.equal(ui.inspector.value, '');
  await ui.load(singleFile(candidate));
  assert.equal(ui.questions.length, 2);
  ui.node(0).click();
  assert.equal(ui.inspector.value, '导入后');
});

test('in-flight import cannot overwrite typing, newer imports, or a closed and resumed canvas', async () => {
  const ui = harness();
  ui.openPlan(); ui.openCanvas();
  ui.node(0).click();
  const slowContent = bytes(createCanvasState(['慢请求']));
  function startImport() {
    let resolveRead;
    const pendingRead = new Promise(resolve => { resolveRead = resolve; });
    const done = ui.load({ size: slowContent.length, arrayBuffer: () => pendingRead });
    return async () => { resolveRead(slowContent); await done; };
  }
  let finish = startImport();
  ui.edit('读取期间输入');
  await finish();
  assert.match(ui.free('message').textContent, /读取期间已改动/);
  assert.equal(ui.inspector.value, '读取期间输入');
  finish = startImport();
  ui.free('close').click();
  ui.openPlan(); ui.openCanvas();
  await finish();
  assert.equal(ui.inspector.value, '读取期间输入');
  assert.equal(ui.questions.length, 0);
  finish = startImport();
  ui.confirm(true);
  await ui.load(singleFile(bytes(createCanvasState(['新请求']))));
  await finish();
  assert.match(ui.node(0).getAttribute('aria-label'), /新请求/);
  assert.match(ui.free('message').textContent, /已导入/);
});

test('mixed ports retain bindings while a drag updates both routes and undo restores them', async () => {
  const ui = harness();
  ui.openPlan(); ui.openCanvas();
  let state = pairedState([80, 140], [540, 420], 'right', 'top');
  state = addEdge(deleteEdge(state, 'edge-2'), 'node-2', 'node-1', 'left', 'bottom');
  await ui.load(singleFile(bytes(state)));
  const paths = state.edges.map(edge => ui.edge(edge.id).getAttribute('d'));
  await ui.node(0).fire('pointerdown', { clientX: 110, clientY: 160, pointerId: 1 });
  await ui.node(0).fire('pointermove', { clientX: 230, clientY: 190, pointerId: 1 });
  const moved = moveNode(state, 'node-1', 200, 170);
  for (const [index, edge] of moved.edges.entries()) {
    const data = ui.edge(edge.id).getAttribute('d');
    assert.notEqual(data, paths[index]);
    assert.equal(data, pathData(edgeRoute(moved, edge)));
  }
  await ui.node(0).fire('pointerup', { pointerId: 1 });
  ui.free('undo').click();
  for (const [index, edge] of state.edges.entries()) assert.equal(ui.edge(edge.id).getAttribute('d'), paths[index]);
});

test('invalid pending name survives a close or refused action until explicit Escape', async () => {
  const ui = harness();
  ui.openPlan(); ui.openCanvas();
  await ui.node(0).fire('keydown', { key: 'F2' });
  ui.edit('坏\u0001名');
  ui.free('save').click();
  assert.equal(ui.downloads.has('free-figure.canvas.json'), false);
  assert.equal(ui.inspector.getAttribute('aria-invalid'), 'true');
  ui.edge('edge-1').click();
  assert.equal(ui.inspector.disabled, false);
  ui.free('close').click();
  ui.openPlan(); ui.old('free-resume').click();
  assert.equal(ui.inspector.value, '坏\u0001名');
  await ui.node(0).fire('keydown', { key: 'F2' });
  await ui.inspector.fire('keydown', { key: 'Escape' });
  assert.equal(ui.inspector.value, '输入');
  assert.equal(ui.inspector.getAttribute('aria-invalid'), null);
  assert.equal((await ui.saved()).nodes[0].label, '输入');
});
