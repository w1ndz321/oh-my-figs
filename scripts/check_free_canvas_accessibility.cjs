const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { createCanvasState, renameNode, makeCanvasSvg, makeCanvasDrawio } = require('../assets/free-canvas.js');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'assets/free-canvas.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'assets/free-canvas.css'), 'utf8');

test('canvas markup exposes keyboard instructions and a live status region', () => {
  assert.match(html, /id="free-canvas-hint"/);
  assert.match(html, /role="group" aria-label="自由画布节点与连线"/);
  assert.match(html, /data-free-message role="status" aria-live="polite"/);
  assert.match(script, /setAttribute\('tabindex', '0'\)/);
  assert.match(script, /setAttribute\('role', 'button'\)/);
});

test('keyboard, focus, interruption, IME, and import-race guards are present', () => {
  for (const pattern of [
    /ArrowLeft/, /event\.key === 'F2'/, /handleNodeActivation/, /focus\(\{ preventScroll: true \}\)/,
    /keepInView/, /pointercancel/, /compositionstart/, /isComposing/, /importToken/, /inputRevision/,
    /读取期间已改动/, /未保存改动，切换模板/
  ]) assert.match(script, pattern);
  assert.match(css, /g:focus-visible rect/);
  assert.match(css, /path:focus-visible/);
  assert.match(css, /max-height:min\(52vh,420px\)/);
});

test('synthetic hostile labels remain escaped in both editable exports', () => {
  const state = renameNode(createCanvasState(['<script>alert(1)</script>', '终点']), 'node-1', '"&<>\'');
  const svg = makeCanvasSvg(state);
  const drawio = makeCanvasDrawio(state);
  assert.doesNotMatch(svg, /<script>/i);
  assert.doesNotMatch(drawio, /<script>/i);
  assert.match(svg, /&quot;&amp;&lt;&gt;&apos;/);
  assert.match(drawio, /&quot;&amp;&lt;&gt;&apos;/);
  assert.match(drawio, /source="node-1" target="node-2"/);
});
