(() => {
  'use strict';

  const canvasWidth = 1200;
  const canvasHeight = 720;
  const nodeWidth = 190;
  const nodeHeight = 80;
  const labelLimit = 120;
  const maxNodes = 32;
  const reviewPageSize = 8;
  const draftLimit = 1024 * 1024;
  const draftFormat = 'oh-my-figs/free-canvas';
  const draftVersion = 1;
  const svgNS = 'http://www.w3.org/2000/svg';
  const arrangements = new Map([
    ['left', { axis: 'x', anchor: 0 }],
    ['center', { axis: 'x', anchor: 0.5 }],
    ['right', { axis: 'x', anchor: 1 }],
    ['top', { axis: 'y', anchor: 0 }],
    ['bottom', { axis: 'y', anchor: 1 }],
    ['horizontal', { axis: 'x' }],
    ['vertical', { axis: 'y' }],
  ]);
  const segmenter = typeof Intl.Segmenter === 'function' ?
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

  const invalidXml = /[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u;
  const lineBreak = /[\n\r\u000b\u000c\u0085\u2028\u2029]/u;

  function xml(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;', '\t': '&#9;', '\n': '&#10;', '\r': '&#13;' };
    return value.replace(/[&<>"'\t\n\r]/g, character => entities[character]);
  }

  function exactFields(value, keys) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)));
  }

  function labelValue(value, limit = labelLimit, singleLine = true) {
    if (typeof value !== 'string') throw new Error('名称须为文本。');
    const invalid = value.match(invalidXml);
    if (invalid) {
      const code = invalid[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
      throw new Error(`第 ${invalid.index + 1} 个 UTF-16 单位处的 U+${code} 无法保留在 XML 1.0 中。`);
    }
    if (singleLine && lineBreak.test(value)) throw new Error('名称须为单行文本。');
    if (value.length > limit) throw new Error(`名称不得超过 ${limit} 个 UTF-16 单位。`);
    return value;
  }

  function canvasFromTemplate(detail) {
    const modules = detail.modules ?? ['输入', '表示', '核心操作', '输出'];
    if (!Array.isArray(modules) || !modules.length || modules.length > maxNodes) throw new Error('无效模板模块列表。');
    const labels = modules.map((label, index) => {
      try { return labelValue(label); }
      catch (error) { throw new Error(`模块 ${index + 1}：${error.message}`); }
    });
    return createCanvasState(labels, detail.layout);
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function nodeId(index) {
    return `node-${index + 1}`;
  }

  function edgeId(index) {
    return `edge-${index + 1}`;
  }

  function gridPosition(index, count) {
    const columns = Math.min(4, Math.max(1, count));
    const rows = Math.ceil(count / columns);
    const column = index % columns;
    const row = Math.floor(index / columns);
    const horizontalGap = (canvasWidth - columns * nodeWidth) / (columns + 1);
    const top = rows === 1 ? (canvasHeight - nodeHeight) / 2 : 20;
    const verticalStep = rows === 1 ? 0 : (canvasHeight - nodeHeight - 40) / (rows - 1);
    return { x: Math.round(horizontalGap + column * (nodeWidth + horizontalGap)), y: Math.round(top + row * verticalStep) };
  }

  function positionFor(index, count, layout) {
    if (layout === 'parallel' && count >= 3 && count <= 8) {
      if (index === 0) return { x: 30, y: 320 };
      if (index === count - 1) return { x: 980, y: 320 };
      const branches = count - 2;
      const span = Math.min(580, Math.max(0, branches - 1) * 126);
      const top = (canvasHeight - nodeHeight - span) / 2;
      const step = branches > 1 ? span / (branches - 1) : 0;
      return { x: 505, y: Math.round(top + (index - 1) * step) };
    }
    return gridPosition(index, count);
  }

  function defaultEdges(count, layout) {
    const edges = [];
    if (layout === 'parallel' && count >= 3) {
      for (let index = 1; index < count - 1; index += 1) {
        edges.push({ id: edgeId(edges.length), source: nodeId(0), target: nodeId(index), sourcePort: 'right', targetPort: 'left' });
        edges.push({ id: edgeId(edges.length), source: nodeId(index), target: nodeId(count - 1), sourcePort: 'right', targetPort: 'left' });
      }
      return edges;
    }
    for (let index = 1; index < count; index += 1) {
      edges.push({ id: edgeId(edges.length), source: nodeId(index - 1), target: nodeId(index), sourcePort: 'bottom', targetPort: 'top' });
    }
    return edges;
  }

  function createCanvasState(labels = ['输入', '表示', '核心操作', '输出'], layout = 'pipeline') {
    const safeLayout = layout === 'parallel' ? 'parallel' : 'pipeline';
    const values = labels.length ? labels : ['输入'];
    const nodes = values.slice(0, maxNodes).map((label, index) => {
      const point = positionFor(index, Math.min(values.length, maxNodes), safeLayout);
      return { id: nodeId(index), label: labelValue(label), x: point.x, y: point.y, width: nodeWidth, height: nodeHeight };
    });
    return { format: draftFormat, version: draftVersion, width: canvasWidth, height: canvasHeight,
      layout: safeLayout, nodes, edges: defaultEdges(nodes.length, safeLayout) };
  }

  function snapshot(state) {
    return JSON.parse(JSON.stringify({ format: draftFormat, version: draftVersion, width: canvasWidth,
      height: canvasHeight, layout: state.layout, nodes: state.nodes, edges: state.edges }));
  }

  function cloneState(state) {
    return snapshot(state);
  }

  function createHistory(initial) {
    return { past: [], present: cloneState(initial), future: [] };
  }

  function commitHistory(history, next) {
    const candidate = cloneState(next);
    if (JSON.stringify(candidate) === JSON.stringify(history.present)) return history.present;
    history.past.push(history.present);
    history.present = candidate;
    history.future = [];
    return history.present;
  }

  function undoHistory(history) {
    if (!history.past.length) return history.present;
    history.future.unshift(history.present);
    history.present = history.past.pop();
    return history.present;
  }

  function redoHistory(history) {
    if (!history.future.length) return history.present;
    history.past.push(history.present);
    history.present = history.future.shift();
    return history.present;
  }

  function findNode(state, id) {
    return state.nodes.find(node => node.id === id);
  }

  function moveNode(state, id, x, y) {
    const node = findNode(state, id);
    if (!node || !Number.isFinite(x) || !Number.isFinite(y)) return cloneState(state);
    const next = cloneState(state);
    const moved = findNode(next, id);
    moved.x = clamp(Math.round(x), 0, canvasWidth - moved.width);
    moved.y = clamp(Math.round(y), 0, canvasHeight - moved.height);
    return next;
  }

  function renameNode(state, id, label) {
    const node = findNode(state, id);
    if (!node) return cloneState(state);
    const next = cloneState(state);
    findNode(next, id).label = labelValue(label);
    return next;
  }

  function nextId(items, prefix) {
    let index = items.length + 1;
    while (items.some(item => item.id === `${prefix}-${index}`)) index += 1;
    return `${prefix}-${index}`;
  }

  function rectangleIntersection(first, second) {
    const x = Math.max(first.x, second.x);
    const y = Math.max(first.y, second.y);
    const width = Math.min(first.x + first.width, second.x + second.width) - x;
    const height = Math.min(first.y + first.height, second.y + second.height) - y;
    return width > 0 && height > 0 ? { x, y, width, height } : null;
  }

  function arrangeNodes(state, selection, action) {
    const unchanged = message => ({ state, changed: false, message });
    const operation = arrangements.get(action);
    if (!operation) return unchanged('不支持此排列操作。');
    const { axis, anchor } = operation;
    const distribute = anchor === undefined;
    const size = axis === 'x' ? 'width' : 'height';
    const ids = new Set(selection);
    const nodes = state.nodes.filter(node => ids.has(node.id));
    if (nodes.length < (distribute ? 3 : 2)) {
      return unchanged(distribute ? '等距分布至少需要选中 3 个模块。' : '对齐至少需要选中 2 个模块。');
    }
    const start = Math.min(...nodes.map(node => node[axis]));
    const end = Math.max(...nodes.map(node => node[axis] + node[size]));
    const positions = new Map();
    if (distribute) {
      const gapSpace = end - start - nodes.reduce((total, node) => total + node[size], 0);
      if (gapSpace < 0) return unchanged('所选模块在这一方向的外框空间不足，无法等距分布。请先拉开两端。');
      nodes.sort((first, second) => first[axis] - second[axis]);
      let occupied = 0;
      nodes.forEach((node, index) => {
        positions.set(node.id, start + occupied + Math.round(index * gapSpace / (nodes.length - 1)));
        occupied += node[size];
      });
    } else {
      const reference = start + (end - start) * anchor;
      for (const node of nodes) positions.set(node.id, Math.round(reference - node[size] * anchor));
    }
    const moved = nodes.filter(node => positions.get(node.id) !== node[axis]);
    if (!moved.length) return unchanged(distribute ? '所选模块已等距分布。' : '所选模块已按此方式对齐。');
    const next = cloneState(state);
    for (const node of next.nodes) {
      if (positions.has(node.id)) node[axis] = positions.get(node.id);
    }
    for (const { id } of moved) {
      const node = findNode(next, id);
      if (node.x < 0 || node.y < 0 || node.x + node.width > canvasWidth || node.y + node.height > canvasHeight) {
        return unchanged('排列会超出画布边界，位置未改变。');
      }
      if (next.nodes.some(other => other.id !== id && rectangleIntersection(node, other))) {
        return unchanged('排列后有移动的模块会与其他模块重叠，位置未改变。请先留出空间。');
      }
    }
    return { state: next, changed: true, message: `已${distribute ? '等距分布' : '对齐'} ${nodes.length} 个模块，可撤销。` };
  }

  function findFreePosition(nodes, preferred) {
    const candidates = [{ x: preferred.x, y: preferred.y }];
    for (let y = 0; y <= canvasHeight - nodeHeight; y += 20) {
      for (let x = 0; x <= canvasWidth - nodeWidth; x += 20) candidates.push({ x, y });
    }
    candidates.sort((first, second) => {
      const firstDistance = (first.x - preferred.x) ** 2 + (first.y - preferred.y) ** 2;
      const secondDistance = (second.x - preferred.x) ** 2 + (second.y - preferred.y) ** 2;
      return firstDistance - secondDistance;
    });
    return candidates.find(point => !nodes.some(node => rectangleIntersection(
      { x: point.x, y: point.y, width: nodeWidth, height: nodeHeight }, node))) ?? preferred;
  }

  function addNode(state, label = '新模块') {
    if (state.nodes.length >= maxNodes) return cloneState(state);
    const next = cloneState(state);
    const id = nextId(next.nodes, 'node');
    const preferred = positionFor(next.nodes.length, next.nodes.length + 1, next.layout);
    const point = findFreePosition(next.nodes, preferred);
    next.nodes.push({ id, label: labelValue(label), x: point.x, y: point.y, width: nodeWidth, height: nodeHeight });
    return next;
  }

  function addEdge(state, source, target, sourcePort = 'right', targetPort = 'left') {
    if (!source || !target || source === target || !findNode(state, source) || !findNode(state, target)) return cloneState(state);
    if (state.edges.some(edge => edge.source === source && edge.target === target)) return cloneState(state);
    const next = cloneState(state);
    next.edges.push({ id: nextId(next.edges, 'edge'), source, target, sourcePort, targetPort });
    return next;
  }

  function deleteEdge(state, id) {
    const next = cloneState(state);
    next.edges = next.edges.filter(edge => edge.id !== id);
    return next;
  }

  function deleteNode(state, id) {
    if (!findNode(state, id) || state.nodes.length <= 1) return cloneState(state);
    const next = cloneState(state);
    next.nodes = next.nodes.filter(node => node.id !== id);
    next.edges = next.edges.filter(edge => edge.source !== id && edge.target !== id);
    return next;
  }

  function autoLayout(state, layout = state.layout) {
    const next = cloneState(state);
    next.layout = layout === 'parallel' ? 'parallel' : 'pipeline';
    next.nodes.forEach((node, index) => Object.assign(node, positionFor(index, next.nodes.length, next.layout)));
    return next;
  }

  function portPoint(node, port) {
    if (port === 'top') return { x: node.x + node.width / 2, y: node.y };
    if (port === 'bottom') return { x: node.x + node.width / 2, y: node.y + node.height };
    if (port === 'left') return { x: node.x, y: node.y + node.height / 2 };
    return { x: node.x + node.width, y: node.y + node.height / 2 };
  }

  function edgePoints(state, edge) {
    const source = findNode(state, edge.source);
    const target = findNode(state, edge.target);
    if (!source || !target) return null;
    return { start: portPoint(source, edge.sourcePort), end: portPoint(target, edge.targetPort) };
  }

  function edgePairKey(source, target) {
    return `${source}:${target}`;
  }

  function edgeLookup(state) {
    return new Map(state.edges.map(edge => [edgePairKey(edge.source, edge.target), edge]));
  }

  function edgeRoute(state, edge, pairs = edgeLookup(state)) {
    const points = edgePoints(state, edge);
    if (!points) return [];
    const reverse = pairs.get(edgePairKey(edge.target, edge.source));
    const reversePoints = reverse && edgePoints(state, reverse);
    if (!reversePoints) return [points.start, points.end];
    const sourceX = (points.start.x + reversePoints.end.x) / 2;
    const sourceY = (points.start.y + reversePoints.end.y) / 2;
    const targetX = (points.end.x + reversePoints.start.x) / 2;
    const targetY = (points.end.y + reversePoints.start.y) / 2;
    const deltaX = targetX - sourceX;
    const deltaY = targetY - sourceY;
    const length = Math.hypot(deltaX, deltaY);
    const offset = 24;
    const normalX = length ? -deltaY * offset / length : (edge.source < edge.target ? offset : -offset);
    const normalY = length ? deltaX * offset / length : 0;
    const marginX = Math.abs(normalX) + 2;
    const marginY = Math.abs(normalY) + 2;
    const middle = {
      x: clamp((sourceX + targetX) / 2, marginX, canvasWidth - marginX) + normalX,
      y: clamp((sourceY + targetY) / 2, marginY, canvasHeight - marginY) + normalY,
    };
    return [points.start, middle, points.end];
  }

  function edgePath(route) {
    return route.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ');
  }

  function segmentInterior(start, end, node) {
    const deltaX = end.x - start.x;
    const deltaY = end.y - start.y;
    if ((!deltaX && !deltaY) ||
        Math.max(start.x, end.x) <= node.x || Math.min(start.x, end.x) >= node.x + node.width ||
        Math.max(start.y, end.y) <= node.y || Math.min(start.y, end.y) >= node.y + node.height) return null;
    let enter = 0;
    let exit = 1;
    if (deltaX) {
      const left = (node.x - start.x) / deltaX;
      const right = (node.x + node.width - start.x) / deltaX;
      enter = Math.max(enter, Math.min(left, right));
      exit = Math.min(exit, Math.max(left, right));
    }
    if (deltaY) {
      const top = (node.y - start.y) / deltaY;
      const bottom = (node.y + node.height - start.y) / deltaY;
      enter = Math.max(enter, Math.min(top, bottom));
      exit = Math.min(exit, Math.max(top, bottom));
    }
    if (exit <= enter) return null;
    const middle = (enter + exit) / 2;
    const point = { x: start.x + middle * deltaX, y: start.y + middle * deltaY };
    // A very short interval may still cross a corner. Require an interior
    // witness instead of discarding all intervals below a fixed tolerance.
    if (exit - enter <= 8 * Number.EPSILON &&
        !(point.x > node.x && point.x < node.x + node.width &&
          point.y > node.y && point.y < node.y + node.height)) return null;
    return point;
  }

  function reviewCanvas(state) {
    const byId = (first, second) => first.id.length - second.id.length ||
      (first.id < second.id ? -1 : first.id > second.id ? 1 : 0);
    const nodes = [...state.nodes].sort(byId);
    const issues = [];
    for (const [index, first] of nodes.entries()) {
      for (let other = index + 1; other < nodes.length; other += 1) {
        const second = nodes[other];
        const box = rectangleIntersection(first, second);
        if (box) issues.push({ kind: 'overlap', nodeIds: [first.id, second.id], area: box.width * box.height,
          point: { x: box.x + box.width / 2, y: box.y + box.height / 2 } });
      }
    }
    const pairs = edgeLookup(state);
    for (const edge of [...state.edges].sort(byId)) {
      const route = edgeRoute(state, edge, pairs);
      for (const node of nodes) {
        if (node.id === edge.source || node.id === edge.target) continue;
        for (let index = 1; index < route.length; index += 1) {
          const point = segmentInterior(route[index - 1], route[index], node);
          if (!point) continue;
          issues.push({ kind: 'crossing', edgeId: edge.id, nodeIds: [node.id], point });
          break;
        }
      }
    }
    return issues;
  }

  function wrapLabel(label) {
    if (!label.trim()) return ['未命名模块'];
    const glyphs = segmenter ? Array.from(segmenter.segment(label), item => item.segment) : Array.from(label);
    const maxLines = 3;
    const lineLength = 10;
    const lines = [];
    for (let index = 0; index < glyphs.length && lines.length < maxLines; index += lineLength) {
      lines.push(glyphs.slice(index, index + lineLength).join(''));
    }
    if (glyphs.length > maxLines * lineLength) {
      const last = Array.from(lines.at(-1));
      lines[lines.length - 1] = `${last.slice(0, lineLength - 1).join('')}…`;
    }
    return lines.length ? lines : ['未命名模块'];
  }

  function labelBaseline(node, index, lineCount) {
    return node.y + node.height / 2 + (index - (lineCount - 1) / 2) * 20 + 5;
  }

  function makeCanvasSvg(state) {
    const lines = [];
    const nodeMarkup = state.nodes.map(node => {
      const lines = wrapLabel(node.label);
      const text = lines.map((line, index) =>
        `<tspan x="${node.x + node.width / 2}" y="${labelBaseline(node, index, lines.length)}">${xml(line)}</tspan>`).join('');
      return `<g id="${xml(node.id)}" role="group" aria-label="${xml(`模块：${node.label}`)}"><rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="12" fill="#f5f9ff" stroke="#2f5d86" stroke-width="2"/><text text-anchor="middle" font-family="sans-serif" font-size="16" fill="#172b4d">${text}</text></g>`;
    }).join('');
    const pairs = edgeLookup(state);
    for (const edge of state.edges) {
      const route = edgeRoute(state, edge, pairs);
      if (!route.length) continue;
      const source = findNode(state, edge.source);
      const target = findNode(state, edge.target);
      lines.push(`<path id="${xml(edge.id)}" d="${edgePath(route)}" fill="none" stroke="#47789f" stroke-width="3" marker-end="url(#arrow)" aria-label="${xml(`连线：${source.label} 到 ${target.label}`)}"/>`);
    }
    return `<svg xmlns="${svgNS}" width="${canvasWidth}" height="${canvasHeight}" viewBox="0 0 ${canvasWidth} ${canvasHeight}" role="img" aria-labelledby="free-canvas-title free-canvas-desc"><title id="free-canvas-title">自由画布方法图</title><desc id="free-canvas-desc">包含 ${state.nodes.length} 个可编辑模块和 ${state.edges.length} 条绑定连线。</desc><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#47789f"/></marker></defs><g id="connections">${lines.join('')}</g><g id="modules">${nodeMarkup}</g></svg>\n`;
  }

  function makeCanvasDrawio(state) {
    const cells = ['<mxCell id="0"/><mxCell id="1" parent="0"/>'];
    for (const node of state.nodes) {
      cells.push(`<mxCell id="${xml(node.id)}" value="${xml(node.label)}" style="shape=rectangle;rounded=1;html=0;whiteSpace=wrap;overflow=hidden;align=center;verticalAlign=middle;fontSize=16;fontColor=#172b4d;fillColor=#f5f9ff;strokeColor=#2f5d86;strokeWidth=2;" vertex="1" parent="1"><mxGeometry x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" as="geometry"/></mxCell>`);
    }
    const pairs = edgeLookup(state);
    for (const edge of state.edges) {
      const route = edgeRoute(state, edge, pairs);
      if (!route.length) continue;
      const bends = route.slice(1, -1);
      const geometry = bends.length ? `<mxGeometry relative="1" as="geometry"><Array as="points">${bends.map(point => `<mxPoint x="${point.x}" y="${point.y}"/>`).join('')}</Array></mxGeometry>` : '<mxGeometry relative="1" as="geometry"/>';
      const ports = `exitX=${edge.sourcePort === 'left' ? 0 : edge.sourcePort === 'right' ? 1 : 0.5};exitY=${edge.sourcePort === 'top' ? 0 : edge.sourcePort === 'bottom' ? 1 : 0.5};entryX=${edge.targetPort === 'left' ? 0 : edge.targetPort === 'right' ? 1 : 0.5};entryY=${edge.targetPort === 'top' ? 0 : edge.targetPort === 'bottom' ? 1 : 0.5};`;
      cells.push(`<mxCell id="${xml(edge.id)}" edge="1" parent="1" source="${xml(edge.source)}" target="${xml(edge.target)}" style="noEdgeStyle=1;endArrow=block;endFill=1;strokeColor=#47789f;strokeWidth=2;${ports}exitPerimeter=0;entryPerimeter=0;">${geometry}</mxCell>`);
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile compressed="false"><diagram id="free-layout" name="自由画布"><mxGraphModel grid="1" gridSize="20" guides="1" connect="1" arrows="1" page="1" pageScale="1" pageWidth="${canvasWidth}" pageHeight="${canvasHeight}" math="0"><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>\n`;
  }

  function validateCanvas(value) {
    if (!exactFields(value, ['format', 'version', 'width', 'height', 'layout', 'nodes', 'edges']) || value.format !== draftFormat || value.version !== draftVersion) {
      throw new Error('不是有效的自由画布画稿，或包含未知字段。');
    }
    if (value.width !== canvasWidth || value.height !== canvasHeight || !['pipeline', 'parallel'].includes(value.layout)) throw new Error('画稿尺寸或布局类型不受支持。');
    if (!Array.isArray(value.nodes) || value.nodes.length < 1 || value.nodes.length > maxNodes) throw new Error(`画稿须有 1 至 ${maxNodes} 个模块。`);
    const ids = new Set();
    const nodes = value.nodes.map(node => {
      if (!exactFields(node, ['id', 'label', 'x', 'y', 'width', 'height']) || typeof node.id !== 'string' || !/^node-[0-9]+$/.test(node.id) || ids.has(node.id) || ![node.x, node.y, node.width, node.height].every(Number.isFinite) || node.width !== nodeWidth || node.height !== nodeHeight || node.x < 0 || node.y < 0 || node.x + node.width > canvasWidth || node.y + node.height > canvasHeight) throw new Error('画稿含有无效模块。');
      let label;
      try {
        if (typeof node.label === 'string' && /[\r\n]/u.test(node.label)) throw new Error('名称须为单行文本。');
        label = labelValue(node.label, Infinity, false);
      } catch (error) { throw new Error(`画稿含有无效模块 ${node.id}：${error.message}`); }
      ids.add(node.id);
      return { id: node.id, label, x: Math.round(node.x), y: Math.round(node.y), width: nodeWidth, height: nodeHeight };
    });
    if (!Array.isArray(value.edges) || value.edges.length > maxNodes * maxNodes) throw new Error('画稿含有过多连线。');
    const edgeIds = new Set();
    const edgePairs = new Set();
    const edges = value.edges.map(edge => {
      if (!exactFields(edge, ['id', 'source', 'target', 'sourcePort', 'targetPort']) || typeof edge.id !== 'string' || !/^edge-[0-9]+$/.test(edge.id) || edgeIds.has(edge.id) || !ids.has(edge.source) || !ids.has(edge.target) || edge.source === edge.target || !['top', 'right', 'bottom', 'left'].includes(edge.sourcePort) || !['top', 'right', 'bottom', 'left'].includes(edge.targetPort)) throw new Error('画稿含有无效连线或端点。');
      const pair = `${edge.source}\u0000${edge.target}`;
      if (edgePairs.has(pair)) throw new Error('画稿含有重复连线。');
      edgeIds.add(edge.id);
      edgePairs.add(pair);
      return { id: edge.id, source: edge.source, target: edge.target, sourcePort: edge.sourcePort, targetPort: edge.targetPort };
    });
    return { format: draftFormat, version: draftVersion, width: canvasWidth, height: canvasHeight, layout: value.layout, nodes, edges };
  }

  function encodeCanvas(state) {
    const text = JSON.stringify(snapshot(state), null, 2) + '\n';
    if (new TextEncoder().encode(text).byteLength > draftLimit) throw new Error('画稿不能超过 1 MiB。');
    validateCanvas(JSON.parse(text));
    return text;
  }

  function decodeCanvas(bytes) {
    if (bytes.byteLength > draftLimit) throw new Error('画稿不能超过 1 MiB。');
    let value;
    try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
    catch { throw new Error('画稿必须是有效的 UTF-8 JSON。'); }
    return validateCanvas(value);
  }

  function setup() {
    const dialog = document.getElementById('free-canvas');
    if (!dialog) return;
    const svg = dialog.querySelector('[data-free-svg]');
    const canvas = dialog.querySelector('[data-free-canvas-surface]');
    const labelInput = dialog.querySelector('[data-free-label]');
    const message = dialog.querySelector('[data-free-message]');
    const connectButton = dialog.querySelector('[data-free-connect]');
    const multiButton = dialog.querySelector('[data-free-multi]');
    const arrangePanel = dialog.querySelector('[data-free-arrange-panel]');
    const selectionCount = dialog.querySelector('[data-free-selection-count]');
    const arrangeFeedback = dialog.querySelector('[data-free-arrange-feedback]');
    const clearButton = dialog.querySelector('[data-free-clear-selection]');
    const arrangementButtons = new Map([...arrangements.keys()].map(action =>
      [action, dialog.querySelector(`[data-free-arrange-${action}]`)]));
    const deleteButton = dialog.querySelector('[data-free-delete]');
    const undoButton = dialog.querySelector('[data-free-undo]');
    const redoButton = dialog.querySelector('[data-free-redo]');
    const importInput = dialog.querySelector('[data-free-file]');
    const reviewButton = dialog.querySelector('[data-free-review]');
    const reviewPanel = dialog.querySelector('[data-free-review-panel]');
    const reviewStatus = dialog.querySelector('[data-free-review-status]');
    const reviewList = dialog.querySelector('[data-free-review-list]');
    const reviewPager = dialog.querySelector('[data-free-review-pager]');
    const reviewPrev = dialog.querySelector('[data-free-review-prev]');
    const reviewNext = dialog.querySelector('[data-free-review-next]');
    const reviewJump = dialog.querySelector('[data-free-review-jump]');
    const reviewPageInput = dialog.querySelector('[data-free-review-page]');
    const reviewMarker = svg.querySelector('[data-free-review-marker]');
    let state = createCanvasState();
    let history = createHistory(state);
    let savedState = cloneState(state);
    let templateKey = null;
    let selectedNode = null;
    let selectedEdge = null;
    let multiSelecting = false;
    const selectedNodes = new Set();
    let connectSource = null;
    let connecting = false;
    let drag = null;
    let suppressClickPointerId = null;
    let focusNodeId = state.nodes[0]?.id ?? null;
    let focusEdgeId = null;
    let revision = 0;
    let inputRevision = 0;
    let importToken = 0;
    let nodeGroups = new Map();
    let edgePaths = new Map();
    let reviewedState = null;
    let reviewIssues = [];
    let reviewOverlaps = 0;
    let reviewPage = 0;
    let reviewTarget = null;

    const setMessage = text => { message.textContent = text; };
    const find = selector => dialog.querySelector(selector);
    const isComposing = event => event.isComposing || event.keyCode === 229;
    const isTextEditing = target => target === labelInput || target?.isContentEditable ||
      target?.matches?.('input, textarea, [contenteditable="true"]');
    const composingLabel = () => labelInput.dataset.composing === 'true';
    const pendingLabelEdit = () => Boolean(selectedNode && labelInput.value !== findNode(state, selectedNode)?.label);
    const isDirty = () => JSON.stringify(state) !== JSON.stringify(savedState) || pendingLabelEdit() || composingLabel();
    const canDelete = () => !multiSelecting && Boolean(selectedNode || selectedEdge);

    function syncSelectionControls() {
      const node = selectedNode && findNode(state, selectedNode);
      labelInput.disabled = !node;
      labelInput.setAttribute('placeholder', multiSelecting ? '退出多选后可改名' : '先选择一个模块');
      labelInput.value = node ? node.label : '';
      labelInput.removeAttribute('aria-invalid');
      deleteButton.disabled = !canDelete();
    }

    function resetMultiSelection() {
      multiSelecting = false;
      selectedNodes.clear();
    }

    function startMultiSelection() {
      if (selectedNode && !connecting) selectedNodes.add(selectedNode);
      selectedNode = null;
      selectedEdge = null;
      connecting = false;
      connectSource = null;
      multiSelecting = true;
    }

    function toggleMultiSelection() {
      if (!applyLabelEdit()) return;
      cancelDrag();
      clearReviewTarget();
      if (multiSelecting) resetMultiSelection();
      else startMultiSelection();
      syncSelectionControls();
      updateVisual();
      multiButton.focus();
      setMessage(multiSelecting ? '多选已开启：点按或按 Enter／空格切换模块。' : '已退出多选并清空选择。');
    }

    function applyLabelEdit() {
      if (composingLabel()) { setMessage('请先完成模块名称的输入法组合。'); return false; }
      if (!pendingLabelEdit()) return true;
      let next;
      try {
        next = renameNode(drag ? history.present : state, selectedNode, labelInput.value);
      } catch (error) {
        labelInput.setAttribute('aria-invalid', 'true');
        setMessage(error.message);
        return false;
      }
      cancelDrag();
      state = commitHistory(history, next);
      revision += 1;
      syncSelectionControls();
      const text = nodeGroups.get(selectedNode)?.querySelector('text');
      if (text) renderLabel(text, findNode(state, selectedNode));
      updateVisual();
      setMessage('模块文字已更新。');
      return true;
    }

    function setOpen() {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      }
      focusNodeId = selectedEdge ? null : selectedNode ?? selectedNodes.values().next().value ?? state.nodes[0]?.id ?? null;
      focusEdgeId = selectedEdge;
      render();
    }

    function download(name, content, type) {
      if (!content) return false;
      let url;
      try {
        url = URL.createObjectURL(new Blob([content], { type }));
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = name;
        dialog.append(anchor);
        anchor.click();
        anchor.remove();
        setMessage(`已准备下载 ${name}。`);
        return true;
      } catch {
        setMessage('未能发起下载，请检查浏览器的下载设置。');
        return false;
      } finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }

    function pointFromEvent(event) {
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: 0, y: 0 };
      return { x: (event.clientX - rect.left) * canvasWidth / rect.width, y: (event.clientY - rect.top) * canvasHeight / rect.height };
    }

    function keepInView(element) {
      if (!element || !canvas) return;
      const viewport = canvas.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const padding = 28;
      if (bounds.left < viewport.left + padding) canvas.scrollLeft -= viewport.left + padding - bounds.left;
      else if (bounds.right > viewport.right - padding) canvas.scrollLeft += bounds.right - (viewport.right - padding);
      if (bounds.top < viewport.top + padding) canvas.scrollTop -= viewport.top + padding - bounds.top;
      else if (bounds.bottom > viewport.bottom - padding) canvas.scrollTop += bounds.bottom - (viewport.bottom - padding);
    }

    function restoreFocus(location = null) {
      const active = document.activeElement;
      if (!location && (active === labelInput || (!reviewPanel.hidden &&
          (active === reviewButton || reviewPanel.contains(active))))) return;
      const element = focusEdgeId ? edgePaths.get(focusEdgeId)?.path : nodeGroups.get(focusNodeId);
      if (!element) return;
      try { element.focus({ preventScroll: true }); } catch { element.focus(); }
      if (location) location.scrollIntoView({ block: 'center', inline: 'center' });
      else keepInView(element);
    }

    function selectNode(id, shouldFocus = false) {
      if (!findNode(state, id)) return;
      clearReviewTarget();
      resetMultiSelection();
      selectedNode = id;
      selectedEdge = null;
      focusNodeId = id;
      focusEdgeId = null;
      syncSelectionControls();
      updateVisual();
      if (shouldFocus) restoreFocus();
    }

    function selectEdge(id, shouldFocus = false) {
      if (!state.edges.some(edge => edge.id === id)) return;
      clearReviewTarget();
      resetMultiSelection();
      selectedEdge = id;
      selectedNode = null;
      focusEdgeId = id;
      focusNodeId = null;
      syncSelectionControls();
      updateVisual();
      if (shouldFocus) restoreFocus();
    }

    function reconcileSelection() {
      for (const id of selectedNodes) {
        if (!findNode(state, id)) selectedNodes.delete(id);
      }
      if (selectedNode && !findNode(state, selectedNode)) selectedNode = null;
      if (selectedEdge && !state.edges.some(edge => edge.id === selectedEdge)) selectedEdge = null;
      if (connectSource && !findNode(state, connectSource)) connectSource = null;
    }

    function commit(next, status, redraw = render) {
      const before = JSON.stringify(state);
      state = commitHistory(history, next);
      if (before === JSON.stringify(state)) {
        reconcileSelection();
        redraw();
        return false;
      }
      revision += 1;
      selectedEdge = null;
      reconcileSelection();
      redraw();
      if (status) setMessage(status);
      return true;
    }

    function clearReviewTarget() {
      if (!reviewTarget) return;
      for (const id of reviewTarget.issue.nodeIds) nodeGroups.get(id)?.classList.toggle('is-review-related', false);
      reviewMarker.setAttribute('visibility', 'hidden');
      if (message.textContent === reviewTarget.status) setMessage('');
      reviewTarget = null;
    }

    function reviewIssueText(issue) {
      const name = id => {
        const index = state.nodes.findIndex(node => node.id === id);
        const label = state.nodes[index].label;
        const preview = label.slice(0, 36).replace(/[\uD800-\uDBFF]$/, '').trim();
        return `模块 ${index + 1}「${preview || '未命名'}${label.length > 36 ? '…' : ''}」`;
      };
      if (issue.kind === 'overlap') {
        return `模块重叠：${issue.nodeIds.map(name).join(' 与 ')}（面积 ${issue.area} 平方画布单位）`;
      }
      const edge = state.edges.find(item => item.id === issue.edgeId);
      return `连线穿过：${name(edge.source)} → ${name(edge.target)} 穿过 ${name(issue.nodeIds[0])}`;
    }

    function locateReviewIssue(issue, button) {
      if (reviewPanel.hidden || reviewedState !== state) return;
      if (pendingLabelEdit() || composingLabel()) {
        setMessage('请先应用或取消模块名称编辑，再定位检查结果。');
        return;
      }
      if (issue.kind === 'overlap') selectNode(issue.nodeIds[0]);
      else selectEdge(issue.edgeId);
      const status = `已定位。${button.textContent}。按 Escape 返回此项。`;
      reviewTarget = { issue, button, status };
      for (const id of issue.nodeIds) nodeGroups.get(id)?.classList.toggle('is-review-related', true);
      reviewMarker.setAttribute('cx', issue.point.x);
      reviewMarker.setAttribute('cy', issue.point.y);
      reviewMarker.setAttribute('visibility', 'visible');
      setMessage(status);
      restoreFocus(reviewMarker);
    }

    function renderReviewPage() {
      const start = reviewPage * reviewPageSize;
      const visible = reviewIssues.slice(start, start + reviewPageSize);
      const overlaps = reviewOverlaps;
      const crossings = reviewIssues.length - overlaps;
      const pages = Math.ceil(reviewIssues.length / reviewPageSize);
      const status = drag?.moved ? '拖动中，松开后更新检查结果。' : !pages ? '未发现模块矩形重叠或连线穿过。' :
        `发现 ${reviewIssues.length} 项：模块重叠 ${overlaps} 项，连线穿过 ${crossings} 项。` +
        (pages > 1 ? `第 ${reviewPage + 1}/${pages} 页（第 ${start + 1}–${start + visible.length} 项）。` : '');
      if (reviewStatus.textContent !== status) reviewStatus.textContent = status;
      const active = document.activeElement;
      const restoreListFocus = reviewList.contains(active) || (pages < 2 && reviewPager.contains(active));
      reviewPager.hidden = pages < 2;
      reviewPageInput.max = String(Math.max(1, pages));
      reviewPageInput.value = String(reviewPage + 1);
      reviewPrev.disabled = reviewPage === 0;
      reviewNext.disabled = reviewPage + 1 >= pages;
      reviewList.hidden = !visible.length;
      reviewList.start = start + 1;
      const items = visible.map(issue => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = reviewIssueText(issue);
        button.addEventListener('click', () => {
          if (button.parentElement === item && item.parentElement === reviewList) locateReviewIssue(issue, button);
        });
        item.append(button);
        return item;
      });
      reviewList.replaceChildren(...items);
      reviewList.scrollTop = 0;
      if (restoreListFocus) (items[0]?.firstElementChild ?? reviewButton).focus();
      else if (reviewPrev.disabled && active === reviewPrev) reviewNext.focus();
      else if (reviewNext.disabled && active === reviewNext) reviewPrev.focus();
    }

    function syncReview() {
      if (reviewPanel.hidden || reviewedState === state) return;
      clearReviewTarget();
      reviewPage = 0;
      if (drag?.moved) {
        if (reviewedState === null) return;
        reviewedState = null;
        reviewIssues = [];
      } else {
        reviewedState = state;
        reviewIssues = reviewCanvas(state);
      }
      reviewOverlaps = reviewIssues.filter(issue => issue.kind === 'overlap').length;
      renderReviewPage();
    }

    reviewButton.addEventListener('click', () => {
      reviewPanel.hidden = !reviewPanel.hidden;
      reviewButton.setAttribute('aria-expanded', String(!reviewPanel.hidden));
      if (reviewPanel.hidden) {
        clearReviewTarget();
        reviewedState = null;
        reviewIssues = [];
        reviewList.replaceChildren();
        reviewStatus.textContent = '';
      } else if (drag?.moved) {
        reviewPage = 0;
        reviewOverlaps = 0;
        renderReviewPage();
      } else syncReview();
      if (!reviewPanel.hidden) reviewStatus.focus();
    });

    function showReviewPage(page) {
      if (reviewPanel.hidden || !Number.isInteger(page) || page < 0 || page * reviewPageSize >= reviewIssues.length) return;
      clearReviewTarget();
      reviewPage = page;
      renderReviewPage();
    }

    reviewPrev.addEventListener('click', () => showReviewPage(reviewPage - 1));
    reviewNext.addEventListener('click', () => showReviewPage(reviewPage + 1));
    reviewJump.addEventListener('submit', event => {
      event.preventDefault();
      showReviewPage(Number(reviewPageInput.value) - 1);
    });

    function updateVisual() {
      syncReview();
      multiButton.setAttribute('aria-pressed', String(multiSelecting));
      svg.classList.toggle('is-multiselecting', multiSelecting);
      arrangePanel.hidden = !multiSelecting;
      if (arrangeFeedback.textContent) arrangeFeedback.textContent = '';
      const count = selectedNodes.size;
      const countText = `已选 ${count} 个模块`;
      if (selectionCount.textContent !== countText) selectionCount.textContent = countText;
      clearButton.disabled = !count;
      for (const [action, button] of arrangementButtons) {
        const minimum = arrangements.get(action).anchor === undefined ? 3 : 2;
        button.disabled = !multiSelecting || count < minimum;
      }
      deleteButton.disabled = !canDelete();
      for (const [id, group] of nodeGroups) {
        const node = findNode(state, id);
        if (!node) continue;
        group.setAttribute('transform', `translate(${node.x} ${node.y})`);
        const selected = id === selectedNode || selectedNodes.has(id);
        group.classList.toggle('is-selected', selected || id === connectSource);
        group.setAttribute('aria-pressed', String(selected));
        group.setAttribute('aria-selected', String(selected));
        group.setAttribute('aria-label', `模块：${node.label}；位置 ${node.x}，${node.y}`);
      }
      const pairs = edgeLookup(state);
      for (const edge of state.edges) {
        const elements = edgePaths.get(edge.id);
        if (!elements) continue;
        const { path, hit } = elements;
        const data = edgePath(edgeRoute(state, edge, pairs));
        path.setAttribute('d', data);
        hit.setAttribute('d', data);
        path.setAttribute('aria-label', `连线：${findNode(state, edge.source).label} 到 ${findNode(state, edge.target).label}`);
        path.classList.toggle('is-selected', edge.id === selectedEdge);
        path.setAttribute('aria-selected', String(edge.id === selectedEdge));
      }
      undoButton.disabled = !history.past.length && !pendingLabelEdit();
      redoButton.disabled = !history.future.length;
      connectButton.setAttribute('aria-pressed', String(connecting));
      connectButton.textContent = connecting ? '取消连线' : '添加连线';
    }

    function takeDrag() {
      if (!drag) return null;
      const gesture = drag;
      drag = null;
      const { group, pointerId } = gesture;
      suppressClickPointerId = pointerId;
      if (group.hasPointerCapture?.(pointerId)) group.releasePointerCapture(pointerId);
      return gesture;
    }

    function cancelDrag() {
      const gesture = takeDrag();
      if (gesture?.moved) {
        state = history.present;
        revision += 1;
      }
      return Boolean(gesture);
    }

    function finishDrag(status = '模块位置已更新。') {
      const gesture = takeDrag();
      if (!gesture) return;
      const before = history.present;
      if (gesture.moved) state = commitHistory(history, state);
      focusNodeId = gesture.id;
      focusEdgeId = null;
      render();
      if (history.present !== before) setMessage(status);
    }

    function handleNodeActivation(id, extend = false) {
      if (!applyLabelEdit()) return;
      if (!connecting && (multiSelecting || extend)) {
        cancelDrag();
        clearReviewTarget();
        if (!multiSelecting) startMultiSelection();
        if (selectedNodes.has(id)) selectedNodes.delete(id);
        else selectedNodes.add(id);
        focusNodeId = id;
        focusEdgeId = null;
        syncSelectionControls();
        updateVisual();
        restoreFocus();
        return;
      }
      if (!connecting) {
        selectNode(id, true);
        return;
      }
      if (!connectSource) {
        connectSource = id;
        selectNode(id, true);
        setMessage('已选择起点，请再选择终点。');
        return;
      }
      if (connectSource === id) {
        connectSource = null;
        selectNode(id, true);
        setMessage('起点已取消。');
        return;
      }
      const sourceNode = findNode(state, connectSource);
      const targetNode = findNode(state, id);
      if (!sourceNode || !targetNode) {
        connectSource = null;
        render();
        setMessage('连线起点已不存在，请重新选择起点。');
        return;
      }
      const sourcePort = targetNode.x >= sourceNode.x ? 'right' : 'left';
      const targetPort = targetNode.x >= sourceNode.x ? 'left' : 'right';
      const next = addEdge(state, connectSource, id, sourcePort, targetPort);
      connectSource = null;
      connecting = false;
      if (next.edges.length === state.edges.length) {
        render();
        setMessage('这条连线已存在，或不能连接同一模块。');
      } else {
        selectedNode = id;
        focusNodeId = id;
        focusEdgeId = null;
        commit(next, '已添加绑定连线。');
        syncSelectionControls();
      }
    }

    function moveFocusedNode(id, key) {
      if (multiSelecting) { setMessage('请先退出多选，再用方向键移动单个模块。'); return; }
      if (connecting || !applyLabelEdit()) return;
      const cancelled = cancelDrag();
      const node = findNode(state, id);
      if (!node) return;
      const step = 10;
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[key];
      if (!delta) return;
      const next = moveNode(state, id, node.x + delta[0], node.y + delta[1]);
      if (JSON.stringify(next) !== JSON.stringify(state)) {
        selectNode(id, true);
        commit(next, `模块已移动到 ${next.nodes.find(item => item.id === id).x}，${next.nodes.find(item => item.id === id).y}。`);
      } else if (cancelled) updateVisual();
    }

    function renderLabel(text, node) {
      text.replaceChildren();
      const lines = wrapLabel(node.label);
      lines.forEach((line, index) => {
        const tspan = document.createElementNS(svgNS, 'tspan');
        tspan.setAttribute('x', node.width / 2); tspan.setAttribute('y', String(labelBaseline(node, index, lines.length) - node.y)); tspan.textContent = line; text.append(tspan);
      });
    }

    function render(retainControl = null) {
      cancelDrag();
      clearReviewTarget();
      const edgeGroup = svg.querySelector('[data-free-edges]');
      edgeGroup.replaceChildren();
      svg.querySelector('[data-free-nodes]').replaceChildren();
      nodeGroups = new Map();
      edgePaths = new Map();
      for (const edge of state.edges) {
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('fill', 'none');
        path.setAttribute('marker-end', 'url(#free-arrow)');
        path.setAttribute('tabindex', '0');
        path.setAttribute('role', 'button');
        path.setAttribute('focusable', 'true');
        path.dataset.edgeId = edge.id;
        const hit = document.createElementNS(svgNS, 'path');
        hit.setAttribute('class', 'free-edge-hit');
        hit.setAttribute('aria-hidden', 'true');
        hit.setAttribute('focusable', 'false');
        const choose = event => {
          event.stopPropagation();
          if (multiSelecting) { setMessage('多选仅用于模块；请先退出多选再选择连线。'); return; }
          if (applyLabelEdit()) {
            selectEdge(edge.id, true);
            setMessage('已选择连线，可按 Delete 删除。');
          }
        };
        path.addEventListener('focus', () => { focusEdgeId = edge.id; focusNodeId = null; });
        path.addEventListener('click', choose);
        hit.addEventListener('click', choose);
        path.addEventListener('keydown', event => {
          if (isComposing(event)) return;
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            choose(event);
          }
        });
        edgeGroup.append(hit);
        edgePaths.set(edge.id, { path, hit });
      }
      edgeGroup.append(...Array.from(edgePaths.values(), elements => elements.path));
      for (const node of state.nodes) {
        const group = document.createElementNS(svgNS, 'g');
        group.dataset.nodeId = node.id;
        group.setAttribute('transform', `translate(${node.x} ${node.y})`);
        group.setAttribute('tabindex', '0');
        group.setAttribute('role', 'button');
        group.setAttribute('focusable', 'true');
        group.setAttribute('aria-describedby', 'free-canvas-hint');
        group.setAttribute('aria-label', `模块：${node.label}；位置 ${node.x}，${node.y}`);
        group.setAttribute('aria-selected', String(node.id === selectedNode));
        const rect = document.createElementNS(svgNS, 'rect');
        rect.setAttribute('width', node.width); rect.setAttribute('height', node.height); rect.setAttribute('rx', '12');
        const text = document.createElementNS(svgNS, 'text');
        text.setAttribute('x', node.width / 2); text.setAttribute('text-anchor', 'middle');
        text.setAttribute('y', '35');
        renderLabel(text, node);
        group.append(rect, text);
        group.addEventListener('focus', () => { focusNodeId = node.id; focusEdgeId = null; });
        group.addEventListener('keydown', event => {
          if (isComposing(event)) return;
          if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            event.preventDefault();
            moveFocusedNode(node.id, event.key);
            return;
          }
          if (event.key === 'F2') {
            event.preventDefault();
            if (multiSelecting) { setMessage('请先退出多选，再按 F2 改名。'); return; }
            if (selectedNode !== node.id && !applyLabelEdit()) return;
            if (selectedNode !== node.id) selectNode(node.id, false);
            labelInput.focus();
            labelInput.select();
            setMessage('正在编辑模块名称；按 Enter 应用，按 Escape 取消。');
            return;
          }
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (!event.repeat) handleNodeActivation(node.id, event.shiftKey);
          }
        });
        group.addEventListener('pointerdown', event => {
          if (connecting || multiSelecting || event.shiftKey || drag || event.button > 0) return;
          event.stopPropagation();
          if (!applyLabelEdit()) return;
          group.focus({ preventScroll: true });
          selectNode(node.id);
          const origin = pointFromEvent(event);
          drag = { id: node.id, group, pointerId: event.pointerId, origin, x: node.x, y: node.y, moved: false };
          group.setPointerCapture?.(event.pointerId);
        });
        group.addEventListener('pointermove', event => {
          if (drag?.group !== group || drag.pointerId !== event.pointerId) return;
          const point = pointFromEvent(event);
          const next = moveNode(state, node.id, drag.x + point.x - drag.origin.x, drag.y + point.y - drag.origin.y);
          if (JSON.stringify(next) === JSON.stringify(state)) return;
          drag.moved = true;
          state = next;
          revision += 1;
          updateVisual();
        });
        group.addEventListener('click', event => {
          event.stopPropagation();
          handleNodeActivation(node.id, event.shiftKey);
        });
        nodeGroups.set(node.id, group);
        svg.querySelector('[data-free-nodes]').append(group);
      }
      updateVisual();
      if (!retainControl || retainControl.disabled || retainControl !== document.activeElement) restoreFocus();
    }

    function removeSelection() {
      if (multiSelecting) { setMessage('多选不支持删除；请退出多选，再单独选择要删除的项。'); return; }
      if (!applyLabelEdit()) return;
      const cancelled = cancelDrag();
      if (selectedEdge) {
        const id = selectedEdge;
        selectedEdge = null;
        focusEdgeId = null;
        focusNodeId = state.nodes[0]?.id ?? null;
        commit(deleteEdge(state, id), '已删除连线。');
        return;
      }
      if (!selectedNode) {
        if (cancelled) updateVisual();
        return;
      }
      const id = selectedNode;
      const index = state.nodes.findIndex(node => node.id === id);
      const next = deleteNode(state, id);
      if (next.nodes.length === state.nodes.length) {
        if (cancelled) updateVisual();
        setMessage('至少保留一个模块。');
        return;
      }
      const replacement = next.nodes[Math.min(index, next.nodes.length - 1)]?.id ?? null;
      selectedNode = replacement;
      focusNodeId = replacement;
      focusEdgeId = null;
      if (connectSource === id) connectSource = null;
      commit(next, '已删除模块及其连线。');
      syncSelectionControls();
    }

    dialog.querySelector('[data-free-add]').addEventListener('click', () => {
      if (!applyLabelEdit()) return;
      const cancelled = cancelDrag();
      const next = addNode(state, `模块 ${state.nodes.length + 1}`);
      if (next.nodes.length !== state.nodes.length) {
        focusNodeId = next.nodes.at(-1).id;
        focusEdgeId = null;
        if (!multiSelecting) selectedNode = focusNodeId;
        commit(next, '已添加模块，请使用 Tab 或方向键继续编辑。');
        syncSelectionControls();
      } else if (cancelled) updateVisual();
    });
    multiButton.addEventListener('click', toggleMultiSelection);
    clearButton.addEventListener('click', () => {
      selectedNodes.clear();
      updateVisual();
      multiButton.focus();
      setMessage('已清空选择，多选仍开启。');
    });
    for (const [action, button] of arrangementButtons) {
      button.addEventListener('click', () => {
        if (!multiSelecting) return;
        const result = arrangeNodes(state, selectedNodes, action);
        if (result.changed) commit(result.state, null, updateVisual);
        arrangeFeedback.textContent = result.message;
      });
    }
    connectButton.addEventListener('click', () => {
      if (!applyLabelEdit()) return;
      resetMultiSelection();
      connecting = !connecting;
      connectSource = null;
      render();
      setMessage(connecting ? '连线模式：用 Tab 找到节点，按 Enter 依次选择起点和终点。' : '已退出连线模式。');
    });
    deleteButton.addEventListener('click', removeSelection);
    function stepHistory(redo) {
      const canStep = redo ? history.future.length : history.past.length || pendingLabelEdit();
      if (!drag && !canStep) return;
      const active = document.activeElement;
      const retainControl = active === canvas || active?.matches?.('button') ? active : null;
      if (!applyLabelEdit()) return;
      if (active?.dataset?.nodeId || active?.dataset?.edgeId) {
        focusNodeId = active.dataset.nodeId ?? null;
        focusEdgeId = active.dataset.edgeId ?? null;
      }
      const cancelled = cancelDrag();
      const before = history.present;
      state = redo ? redoHistory(history) : undoHistory(history);
      if (state !== before) revision += 1;
      reconcileSelection();
      if (focusEdgeId && !state.edges.some(edge => edge.id === focusEdgeId)) focusEdgeId = null;
      if (focusNodeId && !findNode(state, focusNodeId)) focusNodeId = null;
      if (!focusNodeId && !focusEdgeId) {
        focusEdgeId = selectedEdge;
        if (!focusEdgeId) focusNodeId = selectedNode ?? selectedNodes.values().next().value ?? state.nodes[0]?.id ?? null;
      }
      syncSelectionControls();
      render(retainControl);
      if (state !== before) setMessage(redo ? '已重做。' : '已撤销。');
      else if (cancelled) setMessage('已取消未完成的拖动。');
    }

    undoButton.addEventListener('click', () => stepHistory(false));
    redoButton.addEventListener('click', () => stepHistory(true));
    dialog.querySelector('[data-free-auto]').addEventListener('click', () => {
      if (!applyLabelEdit()) return;
      cancelDrag();
      commit(autoLayout(state, state.layout), '已回到自动布局，连线保持不变。');
    });
    dialog.querySelector('[data-free-svg-download]').addEventListener('click', () => {
      if (applyLabelEdit()) download('free-figure.svg', makeCanvasSvg(state), 'image/svg+xml;charset=utf-8');
    });
    dialog.querySelector('[data-free-drawio-download]').addEventListener('click', () => {
      if (applyLabelEdit()) download('free-figure.drawio', makeCanvasDrawio(state), 'application/vnd.jgraph.mxfile+xml;charset=utf-8');
    });
    dialog.querySelector('[data-free-save]').addEventListener('click', () => {
      if (!applyLabelEdit()) return;
      try {
        if (download('free-figure.canvas.json', encodeCanvas(state), 'application/json;charset=utf-8')) savedState = cloneState(state);
      } catch (error) { setMessage(error.message || '无法保存画稿。'); }
    });
    dialog.querySelector('[data-free-open]').addEventListener('click', () => {
      importToken += 1;
      if (!applyLabelEdit()) return;
      importInput.value = '';
      importInput.click();
    });

    function replaceCanvas(candidate) {
      takeDrag();
      importToken += 1;
      state = candidate;
      history = createHistory(state);
      savedState = cloneState(state);
      revision += 1;
      resetMultiSelection();
      selectedNode = null; selectedEdge = null; connecting = false; connectSource = null;
      focusNodeId = state.nodes[0]?.id ?? null; focusEdgeId = null;
      labelInput.dataset.composing = 'false';
      syncSelectionControls();
    }

    importInput.addEventListener('change', async () => {
      const file = importInput.files[0]; importInput.value = '';
      if (!file) return;
      const request = ++importToken;
      const startRevision = revision;
      const startInputRevision = inputRevision;
      const unchanged = () => revision === startRevision && inputRevision === startInputRevision;
      try {
        if (Number.isFinite(file.size) && file.size > draftLimit) {
          setMessage('画稿不能超过 1 MiB，未读取文件。');
          return;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!dialog.open || request !== importToken) return;
        if (!unchanged()) { setMessage('画布在读取期间已改动，未导入文件。'); return; }
        const candidate = decodeCanvas(bytes);
        if (isDirty() && !window.confirm('导入画稿会替换当前自由画布，当前未保存改动将丢失。继续吗？')) {
          setMessage('已取消导入，当前自由画布未更改。');
          return;
        }
        if (!dialog.open || request !== importToken) return;
        if (!unchanged()) { setMessage('画布在确认期间已改动，未导入文件。'); return; }
        replaceCanvas(candidate);
        render();
        setMessage('已导入自由画布画稿。');
      } catch (error) {
        if (dialog.open && request === importToken) setMessage(error.message || '无法读取画稿。');
      }
    });
    labelInput.addEventListener('input', () => {
      inputRevision += 1;
      undoButton.disabled = !history.past.length && !pendingLabelEdit();
      labelInput.removeAttribute('aria-invalid');
    });
    labelInput.addEventListener('compositionstart', () => { labelInput.dataset.composing = 'true'; inputRevision += 1; });
    labelInput.addEventListener('compositionend', () => {
      labelInput.dataset.composing = 'false';
      inputRevision += 1;
      if (document.activeElement !== labelInput) applyLabelEdit();
    });
    labelInput.addEventListener('keydown', event => {
      if (isComposing(event) || composingLabel()) return;
      if (event.key === 'Enter') {
        event.preventDefault();
        if (applyLabelEdit()) { labelInput.blur(); restoreFocus(); }
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        syncSelectionControls();
        updateVisual();
        labelInput.blur();
        restoreFocus();
        setMessage('已取消模块名称编辑。');
      }
    });
    labelInput.addEventListener('change', applyLabelEdit);
    labelInput.addEventListener('blur', () => { if (!composingLabel()) applyLabelEdit(); });
    dialog.addEventListener('pointerdown', event => {
      if (event.pointerId === suppressClickPointerId) suppressClickPointerId = null;
    }, true);
    svg.addEventListener('click', event => {
      if (suppressClickPointerId === null || !event.detail ||
          (event.pointerId != null && event.pointerId !== suppressClickPointerId)) return;
      suppressClickPointerId = null;
      event.stopImmediatePropagation();
    }, true);
    svg.addEventListener('click', () => {
      if (!applyLabelEdit()) return;
      selectedNodes.clear();
      selectedNode = null; selectedEdge = null; connectSource = null; focusNodeId = null; focusEdgeId = null;
      clearReviewTarget();
      syncSelectionControls();
      updateVisual();
    });
    dialog.addEventListener('keydown', event => {
      if (isComposing(event) || composingLabel() || isTextEditing(event.target)) return;
      if (event.key === 'Escape' && reviewTarget && svg.contains(event.target)) {
        event.preventDefault();
        reviewTarget.button.focus();
        return;
      }
      if (event.key === 'Escape' && connecting) { event.preventDefault(); connecting = false; connectSource = null; render(); setMessage('已退出连线模式。'); return; }
      if (event.key === 'Escape' && multiSelecting) { event.preventDefault(); toggleMultiSelection(); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); stepHistory(event.shiftKey); return; }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); stepHistory(true); return; }
      if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeSelection(); }
    });
    dialog.addEventListener('pointerup', event => {
      if (drag && drag.pointerId === event.pointerId) finishDrag();
    });
    dialog.addEventListener('pointercancel', event => {
      if (drag && drag.pointerId === event.pointerId) finishDrag('手势已中断，已保留模块当前位置。');
    });
    window.addEventListener('blur', () => finishDrag('窗口失焦，已保留模块当前位置。'));
    function closeCanvas() {
      importToken += 1;
      finishDrag();
      if (multiSelecting) {
        resetMultiSelection();
        updateVisual();
        setMessage('已退出多选并清空选择。');
      }
      dialog.close();
    }

    find('[data-free-close]').addEventListener('click', closeCanvas);
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeCanvas(); });
    window.addEventListener('ohmyfigs:open-free-canvas', event => {
      const detail = event.detail || {};
      const report = detail.reportError ?? setMessage;
      const key = JSON.stringify([detail.layout ?? 'pipeline', detail.modules ?? null]);
      if (detail.resume || key === templateKey) {
        detail.closeSource?.();
        setOpen();
        setMessage('已继续本页自由画布。');
        return;
      }
      let candidate;
      try { candidate = canvasFromTemplate(detail); }
      catch (error) { report(`未进入自由画布：${error.message} 原方案与自由画布均未更改。`); return; }
      if (isDirty() && !window.confirm('自由画布有未保存改动，切换模板会丢失这些改动。继续吗？')) {
        report('已取消切换。可选「继续自由画布」保留当前画稿。');
        return;
      }
      detail.closeSource?.();
      templateKey = key;
      replaceCanvas(candidate);
      setOpen();
      setMessage('已从固定模板进入自由画布；可用 Tab、方向键和 Enter 编辑模块。');
    });
    syncSelectionControls();
    render();
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { createCanvasState, createHistory, commitHistory, undoHistory, redoHistory, moveNode, renameNode,
      addNode, addEdge, deleteEdge, deleteNode, autoLayout, portPoint, edgePoints, edgeRoute, makeCanvasSvg, makeCanvasDrawio, canvasFromTemplate,
      validateCanvas, encodeCanvas, decodeCanvas, reviewCanvas, arrangeNodes, canvasWidth, canvasHeight, nodeWidth, nodeHeight };
  } else if (typeof document !== 'undefined') setup();
})();
