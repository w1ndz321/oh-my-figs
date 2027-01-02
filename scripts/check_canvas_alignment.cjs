'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');
const {
  arrangeNodes, createCanvasState, addEdge, encodeCanvas, decodeCanvas, reviewCanvas,
} = require('../assets/free-canvas.js');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const script = readFileSync(join(root, 'assets/free-canvas.js'), 'utf8');
const css = readFileSync(join(root, 'assets/free-canvas.css'), 'utf8');
const nodeId = number => `node-${number}`;
const coordinates = state => state.nodes.map(node => [node.x, node.y]);
const nodeIds = state => state.nodes.map(node => node.id);
const scene = points => {
  const initial = createCanvasState(points.map((_, index) => `样例 ${index + 1}`));
  initial.edges = [];
  initial.nodes.forEach((node, index) => { [node.x, node.y] = points[index]; });
  return initial;
};
const overlapCount = state => reviewCanvas(state).filter(issue => issue.kind === 'overlap').length;

const alignments = [
  ['left', [[101, 0], [101, 640], [1000, 400]]],
  ['center', [[203, 0], [203, 640], [1000, 400]]],
  ['right', [[304, 0], [304, 640], [1000, 400]]],
  ['top', [[101, 0], [304, 0], [1000, 400]]],
  ['bottom', [[101, 640], [304, 640], [1000, 400]]],
];

for (const [action, expected] of alignments) {
  test(`${action}: aligns two rectangles to the selected frame without moving any other axis or module`, () => {
    const initial = addEdge(scene([[101, 0], [304, 640], [1000, 400]]), 'node-2', 'node-1', 'top', 'bottom');
    const before = encodeCanvas(initial);
    const result = arrangeNodes(initial, ['node-2', 'node-1'], action);
    assert.equal(result.changed, true);
    assert.deepEqual(coordinates(result.state), expected);
    assert.deepEqual(result.state.edges, initial.edges);
    assert.deepEqual(result.state.nodes.map(({ label }) => label), initial.nodes.map(({ label }) => label));
    assert.equal(overlapCount(result.state), 0);
    assert.equal(encodeCanvas(initial), before);
    const noOp = arrangeNodes(result.state, ['node-1', 'node-2'], action);
    assert.equal(noOp.state, result.state);
    assert.equal(noOp.changed, false);
    assert.match(noOp.message, /已.*对齐/);
  });
}

test('horizontal distribution honors geometric order, fixes extremes, and divides free edge space in integer units', () => {
  const initial = scene([[1010, 10], [10, 10], [260, 10], [520, 10], [900, 560]]);
  const ids = ['node-4', 'node-3', 'node-1', 'node-2'];
  const result = arrangeNodes(initial, ids, 'horizontal');
  assert.equal(result.changed, true);
  assert.deepEqual(coordinates(result.state), [[1010, 10], [10, 10], [343, 10], [677, 10], [900, 560]]);
  const starts = [10, 343, 677, 1010];
  assert.deepEqual(starts.slice(1).map((start, index) => start - starts[index] - 190), [143, 144, 143]);
  assert.equal(result.state.nodes[0].x + result.state.nodes[0].width, 1200);
  assert.deepEqual(nodeIds(result.state), nodeIds(initial));
  assert.equal(arrangeNodes(result.state, ids.reverse(), 'horizontal').changed, false);
});

test('vertical distribution breaks tied positions by draft order, works for six selections, and fits 720', () => {
  const initial = scene([[1010, 640], [0, 200], [203, 200], [406, 0], [609, 400], [812, 500]]);
  const ids = nodeIds(initial).reverse();
  const result = arrangeNodes(initial, ids, 'vertical');
  assert.equal(result.changed, true);
  assert.deepEqual(coordinates(result.state), [[1010, 640], [0, 128], [203, 256], [406, 0], [609, 384], [812, 512]]);
  const sorted = [...result.state.nodes].sort((first, second) => first.y - second.y);
  assert.deepEqual(sorted.slice(1).map((node, index) => node.y - sorted[index].y - sorted[index].height), [48, 48, 48, 48, 48]);
  assert.equal(sorted.at(-1).y + sorted.at(-1).height, 720);
});

test('refuses insufficient counts, insufficient space, unknown actions, and both kinds of module collisions atomically', () => {
  const initial = scene([[0, 0], [90, 100], [190, 0], [500, 100]]);
  const before = encodeCanvas(initial);
  for (const [ids, action, message] of [
    [['node-1', 'node-1', 'node-99'], 'left', /2 个/],
    [['node-1', 'node-2'], 'vertical', /3 个/],
    [['node-1', 'node-2', 'node-3'], 'horizontal', /空间不足/],
    [['node-1', 'node-2', 'node-3'], 'vertical', /空间不足/],
    [['node-1', 'node-3'], 'left', /重叠/],
    [['node-1', 'node-2'], 'top', /重叠/],
    [['node-1', 'node-2'], 'unknown', /不支持/],
  ]) {
    const result = arrangeNodes(initial, ids, action);
    assert.equal(result.state, initial);
    assert.equal(result.changed, false);
    assert.match(result.message, message);
    assert.equal(encodeCanvas(initial), before);
  }
  const withObstacle = scene([[0, 200], [250, 200], [1000, 200], [520, 201]]);
  const rejected = arrangeNodes(withObstacle, ['node-3', 'node-1', 'node-2'], 'horizontal');
  assert.equal(rejected.state, withObstacle);
  assert.match(rejected.message, /重叠/);
});

test('zero gap is legal; a pre-existing overlap involving no moved module is left untouched', () => {
  const initial = scene([[0, 0], [102, 100], [380, 0], [970, 400], [970, 400]]);
  const result = arrangeNodes(initial, nodeIds(initial).slice(0, 3), 'horizontal');
  assert.equal(result.changed, true);
  assert.deepEqual(coordinates(result.state), [[0, 0], [190, 100], [380, 0], [970, 400], [970, 400]]);
  assert.equal(overlapCount(result.state), 1);
  const touching = scene([[0, 0], [102, 0], [380, 0]]);
  const resolved = arrangeNodes(touching, nodeIds(touching), 'horizontal');
  assert.equal(resolved.changed, true);
  assert.equal(resolved.state.nodes[1].x, 190);
  assert.equal(overlapCount(resolved.state), 0);
});

function workbench() {
  let active;
  let allowReplacement = false;
  const confirmations = [];
  const downloads = new Map();
  const blobs = new Map();
  const captures = new Map();

  class Element {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.attributes = new Map();
      this.dataset = {};
      this.listeners = new Map();
      this.classes = new Set();
      this.classList = { toggle: (name, force) => force ? this.classes.add(name) : this.classes.delete(name) };
      this.textContent = this.value = '';
      this.scrollLeft = this.scrollTop = 0;
    }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) { this.attributes.delete(name); }
    matches(selector) {
      return selector.split(', ').some(part => part === this.tag ||
        (part.startsWith('[') && this.attributes.has(part.slice(1, -1))));
    }
    querySelector(selector) {
      for (const child of this.children) {
        const match = child.matches(selector) ? child : child.querySelector(selector);
        if (match) return match;
      }
      return null;
    }
    contains(element) { return this === element || this.children.some(child => child.contains(element)); }
    append(...children) {
      for (const child of children) { child.parentElement = this; this.children.push(child); }
    }
    remove() {
      const siblings = this.parentElement.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
      if (this.contains(active)) active = body;
    }
    replaceChildren(...children) {
      for (const child of [...this.children]) child.remove();
      this.append(...children);
    }
    addEventListener(type, listener, capture = false) {
      const listeners = this.listeners.get(type) ?? [];
      listeners.push({ listener, capture });
      this.listeners.set(type, listeners);
    }
    async fire(type, fields = {}) {
      let stopped = false;
      let immediate = false;
      const event = {
        target: this, defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { stopped = true; },
        stopImmediatePropagation() { stopped = immediate = true; },
        ...fields,
      };
      const chain = [this];
      const wait = [];
      if (['click', 'keydown', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel'].includes(type)) {
        for (let parent = this.parentElement; parent; parent = parent.parentElement) chain.push(parent);
      }
      for (const [targets, capture] of [[chain.slice().reverse(), true], [chain, false]]) {
        for (const target of targets) {
          for (const entry of target.listeners.get(type) ?? []) {
            if (entry.capture === capture && !immediate) wait.push(entry.listener(event));
          }
          if (stopped) break;
        }
        if (stopped) break;
      }
      await Promise.all(wait);
      return event;
    }
    click(fields) {
      if (this.disabled || this.hidden) return;
      if (this.tag === 'a') downloads.set(this.download, blobs.get(this.href));
      return this.fire('click', fields);
    }
    focus() {
      if (this.disabled || this === active || !body.contains(this)) return;
      const previous = active;
      active = this;
      previous?.fire('blur');
      this.fire('focus');
    }
    blur() { if (active === this) { active = body; this.fire('blur'); } }
    select() {}
    showModal() { this.open = true; }
    close() { this.open = false; }
    setPointerCapture(id) { captures.set(id, this); }
    hasPointerCapture(id) { return captures.get(id) === this; }
    releasePointerCapture(id) { if (captures.get(id) === this) captures.delete(id); }
    getBoundingClientRect() { return { left: 0, top: 0, right: 1200, bottom: 720, width: 1200, height: 720 }; }
    scrollIntoView() {}
  }

  const body = new Element('body');
  active = body;
  const dialog = new Element('dialog');
  body.append(dialog);
  const markup = html.match(/<dialog id="free-canvas"[^>]*>([\s\S]*?)<\/dialog>/)[1];
  const stack = [dialog];
  for (const [, close, tag, attributes] of markup.matchAll(/<(\/?)([a-z][\w-]*)\b([^<>]*)>/g)) {
    if (close) { assert.equal(stack.pop().tag, tag); continue; }
    const element = new Element(tag);
    for (const [, name, value] of attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) element.setAttribute(name, value ?? '');
    element.hidden = element.attributes.has('hidden');
    element.disabled = element.attributes.has('disabled');
    stack.at(-1).append(element);
    if (tag !== 'input' && !attributes.endsWith('/')) stack.push(element);
  }
  assert.deepEqual(stack, [dialog]);
  const window = new Element('window');
  window.confirm = message => { confirmations.push(message); return allowReplacement; };
  const document = {
    get activeElement() { return active; },
    getElementById: id => id === 'free-canvas' ? dialog : null,
    createElement: tag => new Element(tag),
    createElementNS: (_namespace, tag) => new Element(tag),
  };
  runInNewContext(script, {
    window, document, Blob, TextEncoder, TextDecoder,
    URL: { createObjectURL(blob) { const url = `blob:synthetic-${blobs.size}`; blobs.set(url, blob); return url; } },
    setTimeout() {},
  });
  const get = name => dialog.querySelector(`[data-free-${name}]`);
  const node = number => get('nodes').children.find(item => item.dataset.nodeId === nodeId(number));
  const edge = id => get('edges').children.find(item => item.dataset.edgeId === id);
  const open = (detail = { resume: true }) => window.fire('ohmyfigs:open-free-canvas', { detail });
  const load = async state => {
    const file = get('file');
    const content = Buffer.from(encodeCanvas(state));
    file.files = [{ size: content.length, arrayBuffer: async () => content }];
    await file.fire('change');
  };
  const exportText = async (control, name) => {
    await get(control).click();
    return downloads.get(name).text();
  };
  return {
    dialog, get, node, edge, open, load, captures, confirmations,
    allowReplacement: () => { allowReplacement = true; },
    active: () => active,
    selection: () => get('nodes').children.filter(group => group.getAttribute('aria-pressed') === 'true').map(group => group.dataset.nodeId),
    press: (target, key, fields) => target.fire('keydown', { key, ...fields }),
    save: async () => JSON.parse(await exportText('save', 'free-figure.canvas.json')),
    svg: () => exportText('svg-download', 'free-figure.svg'),
    drawio: () => exportText('drawio-download', 'free-figure.drawio'),
  };
}

const menuScene = () => addEdge(scene([[20, 100], [278, 120], [950, 150], [350, 500]]), 'node-1', 'node-2', 'right', 'left');
const pos = (ui, number) => ui.node(number).getAttribute('transform');

async function selectByTouch(ui, numbers) {
  await ui.get('multi').click();
  for (const number of numbers) {
    await ui.node(number).fire('pointerdown', { pointerType: 'touch', button: 0, pointerId: 10 });
    await ui.node(number).fire('pointerup', { pointerType: 'touch', button: 0, pointerId: 10 });
    await ui.node(number).click({ pointerType: 'touch', pointerId: 10, detail: 1 });
  }
}

function assertExports(svg, drawio) {
  assert.match(svg, /id="node-2"[\s\S]*?<rect x="485" y="120" width="190" height="80"/);
  assert.match(svg, /id="edge-1" d="M 210 140 L 485 160"/);
  assert.match(drawio, /id="node-2" value="样例 2"[^>]*><mxGeometry x="485" y="120" width="190" height="80"/);
  assert.match(drawio, /id="edge-1" edge="1" parent="1" source="node-1" target="node-2"[^>]*exitX=1;exitY=0.5;entryX=0;entryY=0.5;/);
  for (const text of [svg, drawio]) assert.doesNotMatch(text, /aria-pressed|free-arrange|is-selected/);
}

test('real handlers: Shift-click, Shift+Enter, Space, visible count, limits, clear, and Escape are UI-only', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(menuScene());
  await ui.node(1).click();
  await ui.node(3).fire('pointerdown', { shiftKey: true, pointerId: 4 });
  assert.equal(ui.captures.size, 0);
  assert.deepEqual(ui.selection(), ['node-1']);
  await ui.node(3).click({ shiftKey: true });
  assert.deepEqual(ui.selection(), ['node-1', 'node-3']);
  assert.equal(ui.get('arrange-panel').hidden, false);
  assert.equal(ui.get('arrange-top').disabled, false);
  assert.equal(ui.get('arrange-horizontal').disabled, true);
  ui.node(2).focus();
  assert.deepEqual(ui.selection(), ['node-1', 'node-3']);
  await ui.press(ui.node(2), 'Enter', { shiftKey: true });
  assert.equal(ui.get('selection-count').textContent, '已选 3 个模块');
  assert.equal(ui.get('arrange-horizontal').disabled, false);
  await ui.press(ui.node(2), ' ', { repeat: true });
  assert.equal(ui.selection().length, 3);
  await ui.press(ui.node(2), ' ');
  assert.equal(ui.get('selection-count').textContent, '已选 2 个模块');
  await ui.get('clear-selection').click();
  assert.deepEqual(ui.selection(), []);
  assert.equal(ui.get('multi').getAttribute('aria-pressed'), 'true');
  assert.equal(ui.active(), ui.get('multi'));
  assert.equal(ui.get('arrange-top').disabled, true);
  await ui.press(ui.node(2), 'Enter');
  assert.equal((await ui.press(ui.node(2), 'Escape')).defaultPrevented, true);
  assert.equal(ui.get('multi').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(ui.selection(), []);
  await ui.press(ui.node(2), ' ', { shiftKey: true });
  assert.deepEqual(ui.selection(), ['node-2']);
  await ui.get('svg').click();
  assert.deepEqual(ui.selection(), []);
  assert.equal(ui.get('multi').getAttribute('aria-pressed'), 'true');
  await ui.get('close').click();
  await ui.open();
  assert.equal(ui.get('arrange-panel').hidden, true);
  assert.equal(ui.get('undo').disabled, true);
  await ui.load(menuScene());
  assert.equal(ui.confirmations.length, 0);
});

test('real handlers: touch picks do not drag; one change updates exports and supports one undo and redo', async () => {
  const ui = workbench();
  const initial = menuScene();
  await ui.open();
  await ui.load(initial);
  await selectByTouch(ui, [3, 1, 2]);
  assert.equal(ui.captures.size, 0);
  assert.equal(ui.get('svg').classes.has('is-multiselecting'), true);
  assert.equal(ui.node(2).classes.has('is-selected'), true);
  assert.equal(pos(ui, 2), 'translate(278 120)');
  assert.equal(ui.get('undo').disabled, true);
  const action = ui.get('arrange-horizontal');
  action.focus();
  await action.click();
  assert.equal(ui.active(), action);
  assert.equal(pos(ui, 2), 'translate(485 120)');
  assert.equal(ui.edge('edge-1').getAttribute('d'), 'M 210 140 L 485 160');
  assert.match(ui.get('arrange-feedback').textContent, /已等距分布 3 个模块/);
  await action.click();
  assert.match(ui.get('arrange-feedback').textContent, /已等距分布/);
  await ui.press(action, 'z', { ctrlKey: true });
  assert.equal(pos(ui, 2), 'translate(278 120)');
  assert.equal(ui.get('undo').disabled, true);
  assert.equal(ui.get('redo').disabled, false);
  assert.deepEqual(ui.selection(), ['node-1', 'node-2', 'node-3']);
  assert.equal(ui.get('arrange-feedback').textContent, '');
  await ui.press(ui.node(2), 'z', { metaKey: true, shiftKey: true });
  assert.equal(pos(ui, 2), 'translate(485 120)');
  assert.equal(ui.get('redo').disabled, true);
  assertExports(await ui.svg(), await ui.drawio());
  const saved = await ui.save();
  assert.deepEqual(saved, { ...initial, nodes: initial.nodes.map(node => node.id === 'node-2' ? { ...node, x: 485 } : node) });
  assert.deepEqual(decodeCanvas(Buffer.from(encodeCanvas(saved))), saved);
  await ui.load(saved);
  assert.equal(ui.confirmations.length, 0);
  assert.deepEqual(ui.selection(), []);
  assert.equal(ui.get('arrange-panel').hidden, true);
});

test('real handlers: refused space and collisions explain why without history, coordinates, or redo changes', async () => {
  const ui = workbench();
  const initial = scene([[0, 0], [90, 110], [380, 0], [190, 50]]);
  await ui.open();
  await ui.load(initial);
  ui.node(2).focus();
  await ui.press(ui.node(2), 'ArrowRight');
  await ui.get('undo').click();
  assert.equal(ui.get('redo').disabled, false);
  await selectByTouch(ui, [1, 3]);
  assert.deepEqual(ui.selection(), ['node-1', 'node-2', 'node-3']);
  await ui.get('arrange-vertical').click();
  assert.match(ui.get('arrange-feedback').textContent, /空间不足/);
  await ui.get('arrange-horizontal').click();
  assert.match(ui.get('arrange-feedback').textContent, /重叠/);
  assert.equal(ui.get('undo').disabled, true);
  assert.equal(ui.get('redo').disabled, false);
  await ui.load(initial);
  assert.equal(ui.confirmations.length, 0);
  assert.deepEqual(await ui.save(), initial);
});

test('real handlers: multi-selection cannot delete, rename, drag or select a wire; connecting still takes two endpoints', async () => {
  const ui = workbench();
  const initial = menuScene();
  await ui.open();
  await ui.load(initial);
  await selectByTouch(ui, [2]);
  assert.equal(ui.get('delete').disabled, true);
  assert.equal(ui.get('label').disabled, true);
  await ui.press(ui.node(2), 'Delete');
  await ui.press(ui.node(2), 'Backspace');
  await ui.press(ui.node(2), 'F2');
  await ui.press(ui.node(2), 'ArrowRight');
  await ui.node(2).fire('pointerdown', { pointerId: 6, clientX: 290, clientY: 125 });
  await ui.node(2).fire('pointermove', { pointerId: 6, clientX: 400, clientY: 125 });
  await ui.node(2).fire('pointerup', { pointerId: 6 });
  assert.equal(ui.captures.size, 0);
  await ui.edge('edge-1').click();
  await ui.press(ui.edge('edge-1'), 'Enter');
  assert.equal(ui.edge('edge-1').getAttribute('aria-selected'), 'false');
  assert.deepEqual(ui.selection(), ['node-2']);
  assert.deepEqual(await ui.save(), initial);
  await ui.get('connect').click();
  assert.deepEqual(ui.selection(), []);
  assert.equal(ui.get('arrange-panel').hidden, true);
  await ui.press(ui.node(2), 'Enter', { shiftKey: true });
  await ui.press(ui.node(3), ' ');
  assert.equal(ui.get('connect').getAttribute('aria-pressed'), 'false');
  assert.deepEqual((await ui.save()).edges.at(-1), {
    id: 'edge-2', source: 'node-2', target: 'node-3', sourcePort: 'right', targetPort: 'left',
  });
  await ui.node(2).fire('pointerdown', { pointerId: 7, clientX: 290, clientY: 125 });
  assert.equal(ui.captures.get(7), ui.node(2));
  await ui.node(2).fire('pointermove', { pointerId: 7, clientX: 300, clientY: 125 });
  await ui.node(2).fire('pointerup', { pointerId: 7 });
  assert.equal(pos(ui, 2), 'translate(288 120)');
});

test('real handlers: preserve invalid or composing rename; a real rename is distinct from selection', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(menuScene());
  const input = ui.get('label');
  ui.node(1).focus();
  await ui.press(ui.node(1), 'F2');
  assert.equal(ui.active(), input);
  input.value = '坏\u0001名称';
  await input.fire('input');
  await ui.node(2).click({ shiftKey: true });
  assert.equal(input.value, '坏\u0001名称');
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.deepEqual(ui.selection(), ['node-1']);
  await input.fire('compositionstart');
  input.value = '改名后';
  await input.fire('input');
  await ui.get('multi').click();
  assert.equal(ui.get('arrange-panel').hidden, true);
  assert.equal(input.value, '改名后');
  await input.fire('compositionend');
  await ui.press(input, 'Enter');
  await ui.press(ui.node(2), 'Enter', { shiftKey: true });
  assert.deepEqual(ui.selection(), ['node-1', 'node-2']);
  await ui.get('undo').click();
  assert.match(ui.node(1).getAttribute('aria-label'), /样例 1/);
  assert.equal(ui.get('undo').disabled, true);
  await ui.get('redo').click();
  assert.match(ui.node(1).getAttribute('aria-label'), /改名后/);
});

test('real handlers: refused dirty replacement preserves draft and multi-selection; review can locate and return', async () => {
  const ui = workbench();
  const initial = scene([[0, 0], [150, 5], [390, 230], [900, 90]]);
  await ui.open();
  await ui.load(initial);
  await selectByTouch(ui, [3, 4]);
  await ui.get('arrange-top').click();
  assert.equal(pos(ui, 3), 'translate(390 90)');
  await ui.load(menuScene());
  assert.equal(ui.confirmations.length, 1);
  assert.equal(pos(ui, 3), 'translate(390 90)');
  assert.deepEqual(ui.selection(), ['node-3', 'node-4']);
  await ui.get('review').click();
  const item = ui.get('review-list').children[0].children[0];
  await item.click();
  assert.equal(ui.get('arrange-panel').hidden, true);
  assert.deepEqual(ui.selection(), ['node-1']);
  assert.equal(ui.get('review-marker').getAttribute('visibility'), 'visible');
  await ui.press(ui.node(1), 'Escape');
  assert.equal(ui.active(), item);
  ui.allowReplacement();
  await ui.load(menuScene());
  assert.equal(ui.confirmations.length, 2);
  assert.deepEqual(ui.selection(), []);
});

test('real handlers: entering multi-selection cancels an unfinished drag and ignores its delayed events', async () => {
  const ui = workbench();
  const initial = menuScene();
  await ui.open();
  await ui.load(initial);
  await ui.node(2).fire('pointerdown', { pointerId: 8, clientX: 290, clientY: 125 });
  await ui.node(2).fire('pointermove', { pointerId: 8, clientX: 350, clientY: 125 });
  assert.equal(pos(ui, 2), 'translate(338 120)');
  await ui.get('multi').click();
  assert.deepEqual(ui.selection(), ['node-2']);
  assert.equal(pos(ui, 2), 'translate(278 120)');
  assert.equal(ui.captures.has(8), false);
  await ui.get('svg').fire('pointerup', { pointerId: 8 });
  await ui.get('svg').click({ pointerId: 8, detail: 1 });
  assert.deepEqual(ui.selection(), ['node-2']);
  assert.equal(ui.get('undo').disabled, true);
  await ui.load(initial);
  assert.equal(ui.confirmations.length, 0);
});

test('real handlers: selection and focus during a pending clean import do not cancel or dirty it', async () => {
  const ui = workbench();
  const initial = menuScene();
  await ui.open();
  await ui.load(initial);
  const next = scene([[90, 110], [400, 200]]);
  const content = Buffer.from(encodeCanvas(next));
  let resolveBytes;
  const bytes = new Promise(resolve => { resolveBytes = resolve; });
  const file = ui.get('file');
  file.files = [{ size: content.length, arrayBuffer: () => bytes }];
  const pending = file.fire('change');
  await ui.press(ui.node(2), 'Enter', { shiftKey: true });
  ui.node(1).focus();
  await ui.press(ui.node(1), ' ');
  assert.deepEqual(ui.selection(), ['node-1', 'node-2']);
  resolveBytes(content);
  await pending;
  assert.equal(ui.confirmations.length, 0);
  assert.equal(pos(ui, 1), 'translate(90 110)');
  assert.equal(ui.get('arrange-panel').hidden, true);
  assert.deepEqual(ui.selection(), []);
});

test('static affordances: labelled live count and feedback, wrap rules, and multi-only native touch scrolling', () => {
  assert.match(html, /data-free-multi aria-pressed="false" aria-controls="free-arrange-panel"/);
  assert.match(html, /data-free-selection-count role="status" aria-live="polite"/);
  assert.match(html, /data-free-arrange-feedback role="status" aria-live="polite"/);
  assert.match(css, /\.free-toolbar\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.free-arrange \.free-toolbar button\{[^}]*max-width:100%/);
  assert.match(css, /svg\.is-multiselecting\{touch-action:pan-x pan-y\}/);
});

for (const modifier of ['ctrlKey', 'metaKey']) {
  test(`history focus: ${modifier} undo and Shift-redo keep the third, unselected module after left alignment`, async () => {
    const ui = workbench();
    await ui.open();
    await ui.load(scene([[20, 100], [278, 240], [950, 150]]));
    await ui.node(1).click({ shiftKey: true });
    await ui.node(2).click();
    const align = ui.get('arrange-left');
    align.focus();
    await align.click({ detail: 1 });
    assert.equal(pos(ui, 2), 'translate(20 240)');
    const beforeUndo = ui.node(3);
    beforeUndo.focus();
    assert.equal(ui.active(), beforeUndo);
    assert.equal((await ui.press(ui.active(), 'z', { [modifier]: true })).defaultPrevented, true);
    assert.equal(pos(ui, 2), 'translate(278 240)');
    assert.notEqual(ui.node(3), beforeUndo);
    assert.equal(ui.active().dataset.nodeId, 'node-3');
    assert.equal(ui.active(), ui.node(3));
    assert.deepEqual(ui.selection(), ['node-1', 'node-2']);
    const beforeRedo = ui.active();
    assert.equal((await ui.press(beforeRedo, 'Z', { [modifier]: true, shiftKey: true })).defaultPrevented, true);
    assert.equal(pos(ui, 2), 'translate(20 240)');
    assert.notEqual(ui.node(3), beforeRedo);
    assert.equal(ui.active().dataset.nodeId, 'node-3');
    assert.equal(ui.active(), ui.node(3));
    assert.deepEqual(ui.selection(), ['node-1', 'node-2']);
  });
}

test('history focus: single selection is independent of focused modules and paths, including Cmd/Ctrl+Y', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(addEdge(scene([[20, 100], [278, 240], [950, 150]]), 'node-1', 'node-2'));
  ui.node(1).focus();
  await ui.press(ui.active(), 'ArrowRight');
  ui.node(3).focus();
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  assert.equal(pos(ui, 1), 'translate(20 100)');
  assert.equal(ui.active(), ui.node(3));
  assert.deepEqual(ui.selection(), ['node-1']);

  const unselectedEdge = ui.edge('edge-1');
  unselectedEdge.focus();
  await ui.press(ui.active(), 'y', { metaKey: true });
  assert.equal(pos(ui, 1), 'translate(30 100)');
  assert.notEqual(ui.edge('edge-1'), unselectedEdge);
  assert.equal(ui.active(), ui.edge('edge-1'));
  assert.equal(ui.active().getAttribute('aria-selected'), 'false');
  assert.deepEqual(ui.selection(), ['node-1']);

  await ui.press(ui.active(), 'Enter');
  assert.equal(ui.edge('edge-1').getAttribute('aria-selected'), 'true');
  ui.node(3).focus();
  await ui.press(ui.active(), 'z', { metaKey: true });
  assert.equal(ui.active(), ui.node(3));
  await ui.press(ui.active(), 'y', { ctrlKey: true });
  assert.equal(pos(ui, 1), 'translate(30 100)');
  assert.equal(ui.active(), ui.node(3));
  assert.deepEqual(ui.selection(), []);
  assert.equal(ui.edge('edge-1').getAttribute('aria-selected'), 'true');
});

test('history focus: missing modules fall back without selecting or stealing focus when restored', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(scene([[20, 100], [278, 240], [950, 150]]));
  await ui.get('add').click();
  assert.equal(ui.active(), ui.node(4));
  assert.deepEqual(ui.selection(), ['node-4']);
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  assert.equal(ui.node(4), undefined);
  assert.equal(ui.active(), ui.node(1));
  assert.deepEqual(ui.selection(), []);
  await ui.press(ui.active(), 'z', { ctrlKey: true, shiftKey: true });
  assert.ok(ui.node(4));
  assert.equal(ui.active(), ui.node(1));
  assert.deepEqual(ui.selection(), []);

  await ui.node(4).click();
  await ui.press(ui.active(), 'Delete');
  assert.equal(ui.node(4), undefined);
  assert.equal(ui.active(), ui.node(3));
  assert.deepEqual(ui.selection(), ['node-3']);
  await ui.press(ui.active(), 'z', { metaKey: true });
  assert.ok(ui.node(4));
  assert.equal(ui.active(), ui.node(3));
  assert.deepEqual(ui.selection(), ['node-3']);
  ui.node(4).focus();
  await ui.press(ui.active(), 'Z', { metaKey: true, shiftKey: true });
  assert.equal(ui.node(4), undefined);
  assert.equal(ui.active(), ui.node(3));
  assert.deepEqual(ui.selection(), ['node-3']);
});

test('history focus: undo prunes a removed member of a multi-selection without reselecting it on redo', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(scene([[20, 100], [278, 240], [950, 150]]));
  await ui.node(2).click({ shiftKey: true });
  await ui.get('add').click();
  assert.equal(ui.active(), ui.node(4));
  await ui.press(ui.active(), 'Enter');
  assert.deepEqual(ui.selection(), ['node-2', 'node-4']);
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  assert.equal(ui.node(4), undefined);
  assert.equal(ui.active(), ui.node(2));
  assert.deepEqual(ui.selection(), ['node-2']);
  await ui.press(ui.active(), 'y', { ctrlKey: true });
  assert.ok(ui.node(4));
  assert.equal(ui.active(), ui.node(2));
  assert.deepEqual(ui.selection(), ['node-2']);
});

test('history focus: disappearing paths fall back to the surviving selection or first module', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(scene([[20, 100], [278, 240], [950, 150]]));
  await ui.get('connect').click();
  await ui.node(1).click();
  await ui.node(2).click();
  ui.edge('edge-1').focus();
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  assert.equal(ui.edge('edge-1'), undefined);
  assert.equal(ui.active(), ui.node(2));
  assert.deepEqual(ui.selection(), ['node-2']);
  await ui.press(ui.active(), 'y', { ctrlKey: true });
  assert.ok(ui.edge('edge-1'));
  assert.equal(ui.active(), ui.node(2));
  await ui.edge('edge-1').click();
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  assert.equal(ui.edge('edge-1'), undefined);
  assert.equal(ui.active(), ui.node(1));
  assert.deepEqual(ui.selection(), []);
});

test('history focus: toolbar supports clicks with or without native button focus', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(scene([[20, 100], [278, 240], [950, 150]]));
  ui.node(1).focus();
  await ui.press(ui.active(), 'ArrowRight');
  await ui.press(ui.active(), 'ArrowRight');
  ui.node(3).focus();
  const undo = ui.get('undo');
  const redo = ui.get('redo');
  ui.active().blur();
  await undo.click({ detail: 1 });
  assert.equal(pos(ui, 1), 'translate(30 100)');
  assert.equal(ui.active(), ui.node(3));
  undo.focus();
  await undo.click({ detail: 1 });
  assert.equal(undo.disabled, true);
  assert.equal(ui.active(), ui.node(3));
  redo.focus();
  await redo.click({ detail: 1 });
  assert.equal(redo.disabled, false);
  assert.equal(ui.active(), redo);
  await ui.press(ui.active(), 'Z', { ctrlKey: true, shiftKey: true });
  assert.equal(redo.disabled, true);
  assert.equal(pos(ui, 1), 'translate(40 100)');
  assert.equal(ui.active(), ui.node(3));
  const surface = ui.get('canvas-surface');
  surface.focus();
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  assert.equal(pos(ui, 1), 'translate(30 100)');
  assert.equal(ui.active(), surface);
  assert.deepEqual(ui.selection(), ['node-1']);
});

test('history focus: text shortcuts and IME do not change canvas history or the editing caret', async () => {
  const ui = workbench();
  await ui.open();
  await ui.load(scene([[20, 100], [278, 240], [950, 150]]));
  ui.node(1).focus();
  await ui.press(ui.active(), 'ArrowRight');
  await ui.press(ui.active(), 'ArrowRight');
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  for (const fields of [{ isComposing: true }, { keyCode: 229 }]) {
    const event = await ui.press(ui.active(), 'z', { ctrlKey: true, ...fields });
    assert.equal(event.defaultPrevented, false);
    assert.equal(pos(ui, 1), 'translate(30 100)');
  }
  await ui.press(ui.active(), 'F2');
  const input = ui.get('label');
  assert.equal(ui.active(), input);
  input.value = '尚未应用的样例';
  input.selectionStart = 1;
  input.selectionEnd = 3;
  await input.fire('input');
  for (const modifier of ['ctrlKey', 'metaKey']) {
    for (const [key, shiftKey] of [['z', false], ['Z', true], ['y', false]]) {
      const event = await ui.press(input, key, { [modifier]: true, shiftKey });
      assert.equal(event.defaultPrevented, false);
      assert.equal(ui.active(), input);
      assert.deepEqual([input.value, input.selectionStart, input.selectionEnd], ['尚未应用的样例', 1, 3]);
      assert.equal(pos(ui, 1), 'translate(30 100)');
      assert.match(ui.node(1).getAttribute('aria-label'), /样例 1/);
      assert.equal(ui.get('redo').disabled, false);
    }
  }
  await input.fire('compositionstart');
  ui.node(3).focus();
  const event = await ui.press(ui.active(), 'z', { metaKey: true });
  assert.equal(event.defaultPrevented, false);
  assert.equal(ui.active(), ui.node(3));
  assert.equal(pos(ui, 1), 'translate(30 100)');
  input.focus();
  await input.fire('compositionend');
  await ui.press(input, 'Escape');
  assert.equal(ui.active(), ui.node(3));
  await ui.press(ui.active(), 'z', { ctrlKey: true });
  assert.equal(pos(ui, 1), 'translate(20 100)');
  assert.equal(ui.active(), ui.node(3));
});
