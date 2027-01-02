const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createCanvasState, createHistory, commitHistory, undoHistory, redoHistory,
  moveNode, renameNode, addNode, addEdge, deleteEdge, autoLayout,
  makeCanvasSvg, makeCanvasDrawio, encodeCanvas, decodeCanvas, validateCanvas,
} = require('../assets/free-canvas.js');

function editedState() {
  let state = createCanvasState(['输入', '中间', '输出'], 'pipeline');
  state = moveNode(state, 'node-2', 410, 260);
  state = renameNode(state, 'node-2', '手动模块');
  state = addEdge(state, 'node-1', 'node-3', 'right', 'left');
  return state;
}

test('template creates independent editable modules and bound sequential edges', () => {
  const first = createCanvasState();
  const second = createCanvasState();
  first.nodes[0].label = '已改';
  assert.equal(second.nodes[0].label, '输入');
  assert.deepEqual(first.edges.map(edge => [edge.source, edge.target]), [
    ['node-1', 'node-2'], ['node-2', 'node-3'], ['node-3', 'node-4'],
  ]);
});

test('move, rename, add and delete operations preserve geometry and endpoints', () => {
  let state = editedState();
  assert.deepEqual(state.nodes.find(node => node.id === 'node-2'), {
    id: 'node-2', label: '手动模块', x: 410, y: 260, width: 190, height: 80,
  });
  assert.equal(state.edges.length, 3);
  const extra = state.edges.at(-1).id;
  state = deleteEdge(state, extra);
  assert.equal(state.edges.length, 2);
  state = addNode(state, '新增');
  assert.equal(state.nodes.at(-1).label, '新增');
  const svg = makeCanvasSvg(state);
  assert.match(svg, /id="node-2"/);
  assert.match(svg, /x="410" y="260"/);
  assert.match(svg, /手动模块/);
  assert.match(svg, /marker-end="url\(#arrow\)"/);
});

test('history supports undo and redo without losing the full canvas state', () => {
  const initial = createCanvasState();
  const history = createHistory(initial);
  const moved = moveNode(initial, 'node-1', 300, 140);
  commitHistory(history, moved);
  assert.equal(history.present.nodes[0].x, 300);
  undoHistory(history);
  assert.equal(history.present.nodes[0].x, initial.nodes[0].x);
  redoHistory(history);
  assert.equal(history.present.nodes[0].x, 300);
});

test('auto layout changes positions but retains manual connections', () => {
  const state = editedState();
  const laidOut = autoLayout(state, 'parallel');
  assert.equal(laidOut.layout, 'parallel');
  assert.equal(laidOut.edges.length, state.edges.length);
  assert.notDeepEqual(laidOut.nodes.map(node => [node.x, node.y]), state.nodes.map(node => [node.x, node.y]));
});

test('JSON round trip contains only canvas data and rejects unknown fields', () => {
  const state = editedState();
  const text = encodeCanvas(state);
  const decoded = decodeCanvas(new TextEncoder().encode(text));
  assert.deepEqual(decoded, state);
  assert.doesNotMatch(text, /理由|改动|来源|assets\//);
  assert.throws(() => validateCanvas({ ...state, notes: '不应导入' }), /未知字段/);
  assert.throws(() => validateCanvas({ ...state, nodes: state.nodes.map((node, index) => index ? node : { ...node, label: '坏\u0000字' }) }), /无效模块/);
  assert.throws(() => decodeCanvas(new TextEncoder().encode('{broken')), /UTF-8 JSON/);
});

test('SVG and draw.io keep moved positions, labels, edges, and explicit endpoints', () => {
  const state = editedState();
  const svg = makeCanvasSvg(state);
  const drawio = makeCanvasDrawio(state);
  assert.match(svg, /x="410" y="260"/);
  assert.match(svg, /手动模块/);
  assert.match(svg, /id="edge-3"/);
  assert.match(drawio, /id="node-2" value="手动模块"/);
  assert.match(drawio, /x="410" y="260" width="190" height="80"/);
  assert.match(drawio, /source="node-1" target="node-3"/);
  assert.match(drawio, /exitX=1;exitY=0\.5;entryX=0;entryY=0\.5/);
  assert.doesNotMatch(drawio, /<image|href=|来源|理由|改动/);
});
