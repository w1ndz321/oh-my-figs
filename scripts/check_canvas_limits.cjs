const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const {
  createCanvasState, addNode, autoLayout, deleteNode, edgePoints,
  encodeCanvas, decodeCanvas, makeCanvasSvg, makeCanvasDrawio,
} = require('../assets/free-canvas.js');

const width = 1200;
const height = 720;
const nodeWidth = 190;
const nodeHeight = 80;

function labels(count) {
  return Array.from({ length: count }, (_, index) => `模块 ${index + 1}`);
}

function assertSafeGeometry(state, message) {
  assert.ok(state.nodes.every(node => node.x >= 0 && node.y >= 0 &&
    node.x + node.width <= width && node.y + node.height <= height), `${message}: bounds`);
  for (let firstIndex = 0; firstIndex < state.nodes.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < state.nodes.length; secondIndex += 1) {
      const first = state.nodes[firstIndex];
      const second = state.nodes[secondIndex];
      assert.ok(!(first.x < second.x + nodeWidth && first.x + nodeWidth > second.x &&
        first.y < second.y + nodeHeight && first.y + nodeHeight > second.y),
      `${message}: ${first.id} overlaps ${second.id}`);
    }
  }
}

test('parallel fifth module and legacy eight-module layout stay bounded and separate', () => {
  let five = createCanvasState(labels(4), 'parallel');
  five = addNode(five, '第五模块');
  assert.equal(five.nodes.length, 5);
  assertSafeGeometry(five, 'parallel five');

  const eight = autoLayout(createCanvasState(labels(8), 'parallel'), 'parallel');
  assertSafeGeometry(eight, 'parallel eight');
});

test('pipeline and parallel layouts remain safe from 17 through 32 modules', () => {
  for (const layout of ['pipeline', 'parallel']) {
    for (const count of [17, 18, 19, 20, 21, 22, 23, 24, 32]) {
      const state = autoLayout(createCanvasState(labels(count), layout), layout);
      assert.equal(state.nodes.length, count);
      assertSafeGeometry(state, `${layout} ${count}`);
    }
  }
});

test('adding modules preserves existing manual positions and finds a free slot', () => {
  let state = createCanvasState(labels(4), 'pipeline');
  state.nodes[1].x = 410;
  state.nodes[1].y = 260;
  const before = { x: state.nodes[1].x, y: state.nodes[1].y };
  state = addNode(state, '新增');
  assert.deepEqual({ x: state.nodes[1].x, y: state.nodes[1].y }, before);
  assertSafeGeometry(state, 'manual add');
});

test('deleting a node removes its edges and never leaves a drawable dangling endpoint', () => {
  const state = createCanvasState(['起点', '中间', '终点'], 'pipeline');
  const deleted = deleteNode(state, 'node-1');
  assert.equal(deleted.edges.some(edge => edge.source === 'node-1' || edge.target === 'node-1'), false);
  assert.equal(edgePoints({ ...state, nodes: deleted.nodes, edges: state.edges }, state.edges[0]), null);
});

test('long legacy labels round-trip without truncating and stay inside SVG modules', () => {
  const legacyLabel = '合法旧模块名称'.repeat(30);
  const state = createCanvasState(['起点', '终点'], 'pipeline');
  state.nodes[0].label = legacyLabel;
  const restored = decodeCanvas(new TextEncoder().encode(encodeCanvas(state)));
  assert.equal(restored.nodes[0].label, legacyLabel);

  const svg = makeCanvasSvg(restored);
  const moduleMarkup = svg.match(/<g id="node-1"[\s\S]*?<\/g>/)?.[0] ?? '';
  const moduleY = Number(moduleMarkup.match(/<rect x="[^"]+" y="([^"]+)"/)?.[1]);
  const baselines = [...moduleMarkup.matchAll(/<tspan[^>]* y="([^"]+)"/g)].map(match => Number(match[1]));
  assert.ok(baselines.length <= 3);
  assert.ok(baselines.every(baseline => baseline >= moduleY && baseline <= moduleY + nodeHeight));
  assert.match(svg, new RegExp(legacyLabel));

  const drawio = makeCanvasDrawio(restored);
  assert.match(drawio, /overflow=hidden/);
  assert.match(drawio, new RegExp(legacyLabel));
});

test('oversized import is rejected before file bytes are read', () => {
  const source = fs.readFileSync(require.resolve('../assets/free-canvas.js'), 'utf8');
  const sizeCheck = source.indexOf('file.size');
  const arrayBuffer = source.indexOf('file.arrayBuffer()');
  assert.ok(sizeCheck >= 0 && sizeCheck < arrayBuffer, 'file size must be checked before arrayBuffer');
  assert.throws(() => decodeCanvas(new Uint8Array(1024 * 1024 + 1)), /不能超过 1 MiB/);
});
