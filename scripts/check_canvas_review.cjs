'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const { runInNewContext } = require('node:vm');
const {
  addEdge, createCanvasState, edgeRoute, encodeCanvas, makeCanvasDrawio, makeCanvasSvg, reviewCanvas,
} = require('../assets/free-canvas.js');

const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const script = readFileSync(join(root, 'assets/free-canvas.js'), 'utf8');
const id = index => `node-${index + 1}`;
const pathData = route => route.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ');
const crossings = state => reviewCanvas(state).filter(issue => issue.kind === 'crossing');

function scene(positions, connections = []) {
  let state = createCanvasState(positions.map(() => '同名模块'));
  state.nodes.forEach((node, index) => { [node.x, node.y] = positions[index]; });
  state.edges = [];
  for (const [source, target, sourcePort, targetPort] of connections) {
    state = addEdge(state, id(source), id(target), sourcePort, targetPort);
  }
  return state;
}

const straight = () => scene([[0, 100], [900, 100], [400, 100]], [[0, 1]]);
const corner = (blockerY = 250) => scene([[20, 70], [810, 370], [300, blockerY]], [[0, 1]]);
const bent = () => scene([[0, 100], [900, 100], [450, 158], [450, 42]], [[0, 1], [1, 0, 'left', 'right']]);

function dense() {
  const state = scene(Array.from({ length: 32 }, () => [200, 200]));
  for (const source of state.nodes) {
    for (const target of state.nodes) {
      if (source === target) continue;
      state.edges.push({ id: `edge-${state.edges.length + 1}`, source: source.id, target: target.id, sourcePort: 'right', targetPort: 'left' });
    }
  }
  return state;
}

test('only a positive rectangle area reports; full cover, 1-unit overlap, edge and corner contact', () => {
  assert.deepEqual(reviewCanvas(scene([[0, 0], [189, 79]])), [
    { kind: 'overlap', nodeIds: ['node-1', 'node-2'], area: 1, point: { x: 189.5, y: 79.5 } },
  ]);
  assert.equal(reviewCanvas(scene([[1010, 640], [1010, 640]]))[0].area, 15200);
  for (const point of [[190, 0], [0, 80], [190, 80], [191, 81]]) {
    assert.deepEqual(reviewCanvas(scene([[0, 0], point])), []);
  }
});

test('centerline enters unrelated open rectangles; shared endpoints, edge riding and point routes do not report', () => {
  assert.deepEqual(crossings(straight()), [
    { kind: 'crossing', edgeId: 'edge-1', nodeIds: ['node-3'], point: { x: 495, y: 140 } },
  ]);
  for (const blocker of [[400, 140], [400, 60], [400, 141]]) {
    assert.deepEqual(crossings(scene([[0, 100], [900, 100], blocker], [[0, 1]])), []);
  }
  for (const blockerX of [105, 295]) {
    assert.deepEqual(crossings(scene([[200, 0], [200, 600], [blockerX, 240]], [[0, 1, 'bottom', 'top']])), []);
  }
  assert.equal(crossings(scene([[200, 0], [200, 600], [294, 240]], [[0, 1, 'bottom', 'top']])).length, 1);
  assert.deepEqual(crossings(scene([[0, 100], [190, 100], [120, 110]], [[0, 1]])), []);
  assert.deepEqual(crossings(scene([[0, 200], [800, 100], [800, 300]], [[0, 1], [0, 2]])), []);
  assert.deepEqual(crossings(scene([[0, 100], [900, 100]], [[0, 1, 'left', 'right']])), []);
  const endpointInside = scene([[0, 100], [900, 100], [180, 135]], [[0, 1]]);
  assert.deepEqual(crossings(endpointInside)[0].nodeIds, ['node-3']);
});

test('diagonal corner tangency and bounding-box-only intersections do not report', () => {
  const state = scene([[0, 60], [790, 360], [300, 250], [600, 150]], [[0, 1]]);
  assert.deepEqual(edgeRoute(state, state.edges[0]), [{ x: 190, y: 100 }, { x: 790, y: 400 }]);
  assert.deepEqual(crossings(state), []);
  state.nodes[2].y -= 1;
  assert.deepEqual(crossings(state).map(issue => issue.nodeIds), [['node-3']]);
});

test('each direction follows its actual SVG polyline, including clamping near the canvas boundary', () => {
  const state = bent();
  const routes = state.edges.map(edge => edgeRoute(state, edge));
  assert.deepEqual(routes.map(route => route[1]), [{ x: 545, y: 164 }, { x: 545, y: 116 }]);
  routes.forEach((route, index) => assert.ok(makeCanvasSvg(state).includes(`id="edge-${index + 1}" d="${pathData(route)}"`)));
  assert.deepEqual(crossings(state).map(({ edgeId, nodeIds }) => [edgeId, nodeIds]), [
    ['edge-1', ['node-3']], ['edge-2', ['node-4']],
  ]);
  const straightened = { ...state, edges: state.edges.slice(0, 1) };
  assert.deepEqual(crossings(straightened), []);
  const clamped = scene([[0, 0], [900, 0], [450, 20]], [[0, 1, 'top', 'top'], [1, 0, 'top', 'top']]);
  assert.deepEqual(clamped.edges.map(edge => edgeRoute(clamped, edge)[1].y), [50, 2]);
  assert.deepEqual(crossings(clamped).map(issue => issue.edgeId), ['edge-1']);
});

test('result identity and order ignore input array order and duplicate names; review never changes formats', () => {
  const state = straight();
  state.nodes.push({ ...state.nodes[2], id: 'node-10', x: 500 });
  state.edges.push({ ...state.edges[0], id: 'edge-10', source: 'node-2', target: 'node-1', sourcePort: 'left', targetPort: 'right' });
  const before = [encodeCanvas(state), makeCanvasSvg(state), makeCanvasDrawio(state)];
  state.nodes.forEach(Object.freeze);
  state.edges.forEach(Object.freeze);
  Object.freeze(state.nodes);
  Object.freeze(state.edges);
  Object.freeze(state);
  const issues = reviewCanvas(state);
  assert.equal(issues[0].kind, 'overlap');
  assert.deepEqual(issues.map(({ edgeId, nodeIds }) => [edgeId, nodeIds]), [
    [undefined, ['node-3', 'node-10']],
    ['edge-1', ['node-3']], ['edge-1', ['node-10']], ['edge-10', ['node-3']], ['edge-10', ['node-10']],
  ]);
  assert.deepEqual(reviewCanvas({ ...state, nodes: [...state.nodes].reverse(), edges: [...state.edges].reverse() }), issues);
  assert.deepEqual([encodeCanvas(state), makeCanvasSvg(state), makeCanvasDrawio(state)], before);
});

function workbench() {
  let active;
  const downloads = new Map();
  const objects = new Map();
  const confirmations = [];
  const scrollCalls = [];

  const captures = new Map();

  class Element {
    constructor(tag) {
      this.tag = tag;
      this.children = [];
      this.attributes = new Map();
      this.listeners = new Map();
      this.dataset = {};
      this.classes = new Set();
      this.classList = { toggle: (name, apply) => apply ? this.classes.add(name) : this.classes.delete(name) };
      this.disabled = false;
      this.hidden = false;
      this.value = '';
      this.textContent = '';
      this.scrollLeft = this.scrollTop = 0;
    }

    get firstElementChild() { return this.children[0] ?? null; }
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
    contains(target) { return this === target || this.children.some(child => child.contains(target)); }
    append(...children) {
      for (const child of children) {
        child.parentElement = this;
        this.children.push(child);
      }
    }
    replaceChildren(...children) {
      for (const child of this.children) child.parentElement = null;
      this.children.length = 0;
      this.append(...children);
    }
    remove() {
      const parent = this.parentElement;
      parent.children.splice(parent.children.indexOf(this), 1);
      this.parentElement = null;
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
        target: this, ...fields,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() { stopped = true; },
        stopImmediatePropagation() { stopped = immediate = true; },
      };
      const path = [this];
      for (let parent = this.parentElement; parent; parent = parent.parentElement) path.push(parent);
      const results = [];
      const notify = (element, phase) => {
        for (const { listener, capture } of element.listeners.get(type) ?? []) {
          if (immediate) break;
          if (capture === phase) results.push(listener(event));
        }
      };
      for (const element of [...path].reverse()) {
        notify(element, true);
        if (stopped) break;
      }
      if (!stopped) {
        const bubbles = ['click', 'keydown', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel'].includes(type);
        for (const element of bubbles ? path : [this]) {
          notify(element, false);
          if (stopped) break;
        }
      }
      await Promise.all(results);
      return event;
    }
    setPointerCapture(pointerId) { captures.set(pointerId, this); }
    hasPointerCapture(pointerId) { return captures.get(pointerId) === this; }
    releasePointerCapture(pointerId) {
      assert.ok(dialog.contains(this), 'pointer capture must be released before detaching the group');
      assert.ok(this.hasPointerCapture(pointerId));
      captures.delete(pointerId);
    }
    click() {
      if (this.disabled || this.hidden) return;
      if (this.tag === 'a') downloads.set(this.download, objects.get(this.href));
      if (this.tag === 'button') this.focus();
      return this.fire('click');
    }
    focus() {
      if (active === this || this.hidden || this.disabled) return;
      const prior = active;
      active = this;
      prior?.fire('blur');
      this.fire('focus');
    }
    blur() {
      if (active !== this) return;
      active = null;
      this.fire('blur');
    }
    select() { this.textSelected = true; }
    getBoundingClientRect() { return { left: 0, top: 0, right: 1200, bottom: 720, width: 1200, height: 720 }; }
    scrollIntoView(options) { scrollCalls.push({ target: this, ...options }); }
    showModal() { this.open = true; }
  }

  const dialog = new Element('dialog');
  const source = html.match(/<dialog id="free-canvas"[^>]*>([\s\S]*?)<\/dialog>/)[1];
  const stack = [dialog];
  for (const [, close, tag, attributes] of source.matchAll(/<(\/?)([a-z][\w-]*)\b([^<>]*)>/g)) {
    if (close) {
      assert.equal(stack.pop().tag, tag);
      continue;
    }
    const element = new Element(tag);
    for (const [, name, value] of attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) element.setAttribute(name, value ?? '');
    element.hidden = element.attributes.has('hidden');
    element.disabled = element.attributes.has('disabled');
    stack.at(-1).append(element);
    if (tag !== 'input' && !attributes.endsWith('/')) stack.push(element);
  }
  assert.deepEqual(stack, [dialog]);

  const window = new Element('window');
  window.confirm = message => { confirmations.push(message); return true; };
  const document = {
    get activeElement() { return active; },
    getElementById: name => name === 'free-canvas' ? dialog : null,
    createElement: tag => new Element(tag),
    createElementNS: (_namespace, tag) => new Element(tag),
  };
  runInNewContext(script, {
    window, document, Blob, TextEncoder, TextDecoder,
    URL: { createObjectURL(blob) { const url = `blob:test-${objects.size}`; objects.set(url, blob); return url; } },
    setTimeout: () => {},
  });
  const get = name => dialog.querySelector(`[data-free-${name}]`);
  const open = detail => window.fire('ohmyfigs:open-free-canvas', { detail });
  const load = async state => {
    const content = Buffer.from(encodeCanvas(state));
    get('file').files = [{ size: content.length, arrayBuffer: async () => content }];
    await get('file').fire('change');
  };
  const exportAll = async () => {
    for (const button of ['save', 'svg-download', 'drawio-download']) await get(button).click();
    return Promise.all(['free-figure.canvas.json', 'free-figure.svg', 'free-figure.drawio'].map(name => downloads.get(name).text()));
  };
  return {
    blurWindow: () => window.fire('blur'),
    get, open, load, exportAll, scrollCalls, confirmations, active: () => active,
    rows: () => get('review-list').children.map(item => item.firstElementChild),
    node: index => get('nodes').children.find(node => node.dataset.nodeId === id(index)),
    edge: number => get('edges').children.find(edge => edge.dataset.edgeId === `edge-${number}`),
  };
}

test('real workbench handlers select the path and its obstruction and target the visible collision point', async () => {
  const bench = workbench();
  await bench.open({ resume: true });
  await bench.load(straight());
  assert.equal(bench.get('review-panel').hidden, true);
  assert.equal(bench.get('review-status').getAttribute('role'), 'status');
  assert.equal(bench.get('review').getAttribute('aria-controls'), bench.get('review-panel').getAttribute('id'));
  await bench.get('review').click();
  assert.equal(bench.get('review').getAttribute('aria-expanded'), 'true');
  assert.equal(bench.active(), bench.get('review-status'));
  const [issue] = bench.rows();
  assert.equal(issue.tag, 'button');
  assert.match(issue.textContent, /模块 1「同名模块」 → 模块 2「同名模块」 穿过 模块 3「同名模块」/);
  await issue.click();
  assert.equal(bench.active(), bench.edge(1));
  assert.equal(bench.edge(1).getAttribute('aria-selected'), 'true');
  assert.ok(bench.node(2).classes.has('is-review-related'));
  const marker = bench.get('review-marker');
  assert.equal(marker.getAttribute('visibility'), 'visible');
  assert.equal(marker.getAttribute('aria-hidden'), 'true');
  assert.deepEqual([marker.getAttribute('cx'), marker.getAttribute('cy')], ['495', '140']);
  assert.deepEqual(bench.scrollCalls.at(-1), { target: marker, block: 'center', inline: 'center' });
  assert.equal((await bench.edge(1).fire('keydown', { key: 'Escape' })).defaultPrevented, true);
  assert.equal(bench.active(), issue);
  await bench.get('review').click();
  assert.equal(bench.get('review').getAttribute('aria-expanded'), 'false');
  assert.equal(marker.getAttribute('visibility'), 'hidden');
  assert.equal(bench.rows().length, 0);
  await issue.fire('click');
  assert.equal(marker.getAttribute('visibility'), 'hidden');
});

test('the panel uses the drawn bends and lists a hostile-looking rename only as text', async () => {
  const bench = workbench();
  await bench.open({ resume: true });
  await bench.load(bent());
  const state = bent();
  for (const [index, edge] of state.edges.entries()) {
    assert.equal(bench.edge(index + 1).getAttribute('d'), pathData(edgeRoute(state, edge)));
  }
  await bench.get('review').click();
  assert.equal(bench.rows().length, 2);
  assert.match(bench.rows()[1].textContent, /模块 4「同名模块」/);
  const blocker = bench.node(3);
  await blocker.fire('keydown', { key: 'F2' });
  const label = bench.get('label');
  label.value = '<img src=x onerror=alert(1)>';
  await label.fire('input');
  await label.fire('change');
  const row = bench.rows()[1];
  assert.match(row.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(row.children.length, 0);
  assert.equal(Object.hasOwn(row, 'innerHTML'), false);
  await row.click();
  await bench.get('delete').click();
  assert.equal(bench.rows().length, 0);
  assert.match(bench.get('review-status').textContent, /未发现/);
});

test('pointer drag clears stale results during motion; undo, redo and layout refresh without history or export side effects', async () => {
  const bench = workbench();
  await bench.open({ resume: true });
  await bench.load(straight());
  const initial = await bench.exportAll();
  await bench.get('review').click();
  const [stale] = bench.rows();
  await stale.click();
  assert.deepEqual(await bench.exportAll(), initial);
  assert.equal(bench.get('undo').disabled, true);
  const blocker = bench.node(2);
  await blocker.fire('pointerdown', { pointerId: 1, clientX: 450, clientY: 120 });
  await blocker.fire('pointermove', { pointerId: 1, clientX: 450, clientY: 320 });
  assert.equal(bench.rows().length, 0);
  assert.match(bench.get('review-status').textContent, /拖动中/);
  await stale.fire('click');
  assert.equal(bench.get('review-marker').getAttribute('visibility'), 'hidden');
  await blocker.fire('pointerup', { pointerId: 1 });
  assert.match(bench.get('review-status').textContent, /未发现/);
  assert.equal(bench.rows().length, 0);
  assert.equal(bench.get('undo').disabled, false);
  const adjusted = await bench.exportAll();
  assert.notEqual(adjusted[0], initial[0]);
  await bench.get('undo').click();
  assert.equal(bench.rows().length, 1);
  assert.deepEqual(await bench.exportAll(), initial);
  assert.equal(bench.get('undo').disabled, true);
  await bench.rows()[0].click();
  assert.equal(bench.get('redo').disabled, false);
  await bench.get('redo').click();
  assert.equal(bench.rows().length, 0);
  assert.deepEqual(await bench.exportAll(), adjusted);
  await bench.get('undo').click();
  await bench.get('auto').click();
  assert.equal(bench.rows().length, 0);
  await bench.get('undo').click();
  assert.equal(bench.rows().length, 1);
});

async function openCorner(blockerY) {
  const bench = workbench();
  await bench.open({ resume: true });
  await bench.load(corner(blockerY));
  await bench.get('review').click();
  assert.equal(bench.edge(1).getAttribute('d'), 'M 210 110 L 810 410');
  return bench;
}

async function dragBlocker(bench, from, to, pointerId = 1) {
  const blocker = bench.node(2);
  await blocker.fire('pointerdown', { pointerId, clientX: from[0], clientY: from[1] });
  await blocker.fire('pointermove', { pointerId, clientX: to[0], clientY: to[1] });
  return blocker;
}

function assertCorner(bench, blockerY, count) {
  assert.equal(bench.node(2).getAttribute('transform'), `translate(300 ${blockerY})`);
  assert.equal(bench.rows().length, count);
  assert.match(bench.get('review-status').textContent, count ? /发现 1 项/ : /未发现/);
  if (count) assert.match(bench.rows()[0].textContent, /穿过 模块 3/);
}

test('U09: undo during preview refreshes immediately and background release cannot change selection or redo', async () => {
  const bench = await openCorner();
  assertCorner(bench, 250, 0);
  const first = await dragBlocker(bench, [320, 270], [320, 269]);
  await first.fire('pointerup', { pointerId: 1 });
  assertCorner(bench, 249, 1);
  const held = await dragBlocker(bench, [320, 269], [670, 615]);
  assert.equal(held.getAttribute('transform'), 'translate(650 595)');
  assert.match(bench.get('review-status').textContent, /拖动中/);
  assert.equal((await held.fire('keydown', { key: 'z', metaKey: true })).defaultPrevented, true);
  assertCorner(bench, 250, 0);
  assert.equal(held.parentElement, null);
  assert.equal(held.hasPointerCapture(1), false);
  assert.equal(bench.active(), bench.node(2));
  const svg = bench.get('svg');
  await svg.fire('pointerup', { pointerId: 1 });
  await svg.fire('click', { pointerId: 1, detail: 1 });
  await held.fire('pointercancel', { pointerId: 1 });
  await bench.blurWindow();
  assertCorner(bench, 250, 0);
  assert.equal(bench.node(2).getAttribute('aria-selected'), 'true');
  assert.equal(bench.get('undo').disabled, true);
  assert.equal(bench.get('redo').disabled, false);
  await bench.get('redo').click();
  assertCorner(bench, 249, 1);
  assert.equal(bench.node(2).getAttribute('aria-selected'), 'true');
  assert.equal(bench.get('redo').disabled, true);
});

test('redo during preview ignores other pointers and late events, preserving one committed move', async () => {
  const bench = await openCorner();
  const first = await dragBlocker(bench, [320, 270], [320, 269]);
  await first.fire('pointerup', { pointerId: 1 });
  await bench.get('undo').click();
  const held = await dragBlocker(bench, [320, 270], [670, 615]);
  await bench.get('svg').fire('pointercancel', { pointerId: 2 });
  await held.fire('pointermove', { pointerId: 2, clientX: 500, clientY: 500 });
  assert.equal(held.getAttribute('transform'), 'translate(650 595)');
  assert.match(bench.get('review-status').textContent, /拖动中/);
  assert.equal((await held.fire('keydown', { key: 'z', metaKey: true, shiftKey: true })).defaultPrevented, true);
  assertCorner(bench, 249, 1);
  assert.equal(held.hasPointerCapture(1), false);
  await held.fire('pointermove', { pointerId: 1, clientX: 800, clientY: 600 });
  await bench.get('svg').fire('pointercancel', { pointerId: 1 });
  await bench.blurWindow();
  assertCorner(bench, 249, 1);
  assert.equal(bench.get('redo').disabled, true);
  await bench.get('undo').click();
  assertCorner(bench, 250, 0);
  assert.equal(bench.get('undo').disabled, true);
  assert.equal(bench.get('redo').disabled, false);
});

test('re-render and deletion both discard preview, and undo restores the last committed node position', async () => {
  const bench = await openCorner();
  const held = await dragBlocker(bench, [320, 270], [320, 269]);
  assert.match(bench.get('review-status').textContent, /拖动中/);
  await bench.open({ resume: true });
  assertCorner(bench, 250, 0);
  assert.equal(held.hasPointerCapture(1), false);
  await bench.get('svg').fire('pointerup', { pointerId: 1 });
  assert.equal(bench.get('undo').disabled, true);

  const deleted = await dragBlocker(bench, [320, 270], [320, 269]);
  await deleted.fire('keydown', { key: 'Delete' });
  assert.equal(bench.node(2), undefined);
  assert.equal(deleted.hasPointerCapture(1), false);
  assert.match(bench.get('review-status').textContent, /未发现/);
  assert.equal(bench.node(1).getAttribute('aria-selected'), 'true');
  await bench.get('svg').fire('pointercancel', { pointerId: 1 });
  await bench.blurWindow();
  await bench.get('undo').click();
  assertCorner(bench, 250, 0);
  assert.equal(bench.get('undo').disabled, true);
  assert.equal(bench.get('redo').disabled, false);
});

test('empty-history shortcut cancels preview; a fresh gesture and real interruption still work', async () => {
  const bench = await openCorner();
  const held = await dragBlocker(bench, [320, 270], [320, 269]);
  assert.equal(bench.get('undo').disabled, true);
  await held.fire('keydown', { key: 'z', ctrlKey: true });
  assertCorner(bench, 250, 0);
  const svg = bench.get('svg');
  await svg.fire('pointerup', { pointerId: 1 });
  await svg.fire('pointerdown', { pointerId: 1 });
  await svg.fire('click', { pointerId: 1, detail: 1 });
  assert.equal(bench.node(2).getAttribute('aria-selected'), 'false');

  const fresh = await dragBlocker(bench, [320, 270], [320, 269]);
  await svg.fire('pointercancel', { pointerId: 1 });
  assertCorner(bench, 249, 1);
  assert.equal(fresh.hasPointerCapture(1), false);
  const next = await dragBlocker(bench, [320, 269], [320, 270]);
  await bench.blurWindow();
  assertCorner(bench, 250, 0);
  assert.equal(next.hasPointerCapture(1), false);
  await bench.get('undo').click();
  assertCorner(bench, 249, 1);
});

test('N02: the file and drag handlers normalize corner positions to integers before review', async () => {
  const bench = await openCorner(249.9999999999999);
  assertCorner(bench, 250, 0);
  const held = await dragBlocker(bench, [320, 270], [320, 269.51]);
  assertCorner(bench, 250, 0);
  await held.fire('pointermove', { pointerId: 1, clientX: 320, clientY: 269.49 });
  assert.match(bench.get('review-status').textContent, /拖动中/);
  await held.fire('pointerup', { pointerId: 1 });
  assertCorner(bench, 249, 1);
  await bench.load(corner(249.49));
  assertCorner(bench, 249, 1);
  assert.equal(bench.get('undo').disabled, true);
});

test('overlap locates both duplicate-name nodes; deleting, loading and switching never keep stale results', async () => {
  const bench = workbench();
  await bench.open({ resume: true });
  await bench.load(scene([[770, 480], [900, 481]]));
  await bench.get('review').click();
  assert.match(bench.rows()[0].textContent, /模块 1「同名模块」 与 模块 2「同名模块」.*面积 4740/);
  await bench.rows()[0].click();
  assert.equal(bench.active(), bench.node(0));
  assert.equal(bench.node(0).getAttribute('aria-selected'), 'true');
  assert.ok(bench.node(0).classes.has('is-review-related'));
  assert.ok(bench.node(1).classes.has('is-review-related'));
  assert.equal(bench.get('review-marker').getAttribute('cx'), '930');
  await bench.get('delete').click();
  assert.equal(bench.rows().length, 0);
  await bench.get('undo').click();
  assert.equal(bench.rows().length, 1);
  await bench.load(straight());
  assert.equal(bench.confirmations.length, 0);
  assert.match(bench.rows()[0].textContent, /连线穿过/);
  await bench.open({ modules: ['仅一个模块'], layout: 'parallel' });
  assert.equal(bench.confirmations.length, 0);
  assert.equal(bench.rows().length, 0);
  assert.match(bench.get('review-status').textContent, /未发现/);
  assert.equal(bench.get('undo').disabled, true);
});

test('an invalid pending rename is not committed or discarded by review; keyboard movement refreshes findings', async () => {
  const bench = workbench();
  await bench.open({ resume: true });
  await bench.load(scene([[0, 100], [900, 100], [400, 139]], [[0, 1]]));
  await bench.node(2).fire('keydown', { key: 'F2' });
  const label = bench.get('label');
  label.value = '无效\u0001名称';
  await label.fire('input');
  await bench.get('review').click();
  assert.match(bench.rows()[0].textContent, /同名模块/);
  await bench.rows()[0].click();
  assert.match(bench.get('message').textContent, /请先应用或取消/);
  assert.equal(label.value, '无效\u0001名称');
  assert.equal(bench.get('review-marker').getAttribute('visibility'), 'hidden');
  assert.equal(bench.node(2).getAttribute('aria-selected'), 'true');
  label.focus();
  await label.fire('keydown', { key: 'Escape' });
  assert.equal(bench.active(), bench.node(2));
  assert.equal(bench.get('undo').disabled, true);
  assert.equal((await bench.node(2).fire('keydown', { key: 'ArrowDown' })).defaultPrevented, true);
  assert.equal(bench.rows().length, 0);
  await bench.get('undo').click();
  assert.equal(bench.rows().length, 1);
});

test('32 nodes and 992 directed edges keep all 30,256 findings reachable with eight rows per page', async () => {
  const state = dense();
  const findings = reviewCanvas(state);
  assert.equal(findings.length, 30256);
  assert.equal(findings.filter(issue => issue.kind === 'overlap').length, 496);
  const bench = workbench();
  await bench.open({ resume: true });
  await bench.load(state);
  await bench.get('review').click();
  const list = bench.get('review-list');
  assert.equal(list.children.length, 8);
  assert.match(bench.get('review-status').textContent, /30256 项：模块重叠 496 项，连线穿过 29760 项。第 1\/3782 页/);
  assert.equal(bench.get('review-prev').disabled, true);
  await bench.get('review-next').click();
  assert.equal(list.start, 9);
  assert.equal(list.children.length, 8);
  assert.match(bench.get('review-status').textContent, /第 2\/3782 页/);
  const pageInput = bench.get('review-page');
  const jump = () => bench.get('review-jump').fire('submit');
  assert.equal(pageInput.max, '3782');
  pageInput.value = '63';
  assert.equal((await jump()).defaultPrevented, true);
  assert.equal(list.start, 497);
  assert.match(bench.rows()[0].textContent, /连线穿过/);
  await bench.get('review-prev').click();
  assert.equal(list.start, 489);
  assert.match(bench.rows().at(-1).textContent, /模块重叠/);
  pageInput.value = '3783';
  await jump();
  assert.equal(list.start, 489);
  pageInput.value = '3782';
  await jump();
  assert.equal(list.start, 30249);
  assert.equal(list.children.length, 8);
  assert.equal(bench.get('review-next').disabled, true);
  assert.match(bench.rows().at(-1).textContent, /模块 30「同名模块」$/);
  await bench.load(scene([[0, 0]]));
  assert.equal(list.children.length, 0);
  assert.equal(bench.get('review-pager').hidden, true);
  assert.equal(bench.active(), bench.get('review'));
});

test('a narrow crossing with a representable interior point is distinct from a tangent', () => {
  assert.equal(crossings(corner(250)).length, 0);
  assert.equal(crossings(corner(250.0000000000001)).length, 0);
  const [issue] = crossings(corner(249.9999999999999));
  assert.ok(issue.point.x > 300 && issue.point.x < 490);
  assert.ok(issue.point.y > 249.9999999999999 && issue.point.y < 250);
});
