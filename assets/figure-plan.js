(() => {
  'use strict';

  const unknown = '未知';
  const maxModules = 8;
  const labelLimit = 120;
  const noteLimit = 2000;
  const maxReferences = 48;
  const draftLimit = 1024 * 1024;
  const draftFormat = 'oh-my-figs/plan';
  const draftVersion = 1;
  const draftSizeMessage = '草稿不能超过 1 MiB。';
  const draftChangedMessage = '等待期间方案已改动，保留当前方案。请重新选择草稿。';
  const svgNS = 'http://www.w3.org/2000/svg';
  const sourcePath = /^assets\/[A-Za-z0-9_-]+\/index\.html#[A-Za-z0-9_-]+$/;
  const presets = {
    pipeline: { name: '顺序流程', min: 1, hint: '从上到下，箭头只连接相邻步骤。' },
    parallel: { name: '并行汇合', min: 4, hint: '首尾是共同输入与输出；中间各模块为并行分支。' },
  };
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

  function newPlan() {
    return { layout: 'pipeline', modules: ['输入', '表示', '核心操作', '输出'], references: new Map() };
  }

  function validLayout(plan) {
    return Object.hasOwn(presets, plan.layout) &&
      plan.modules.length >= presets[plan.layout].min && plan.modules.length <= maxModules;
  }

  function changeOrder(modules, index, offset) {
    const target = index + offset;
    if (index < 0 || index >= modules.length || target < 0 || target >= modules.length) return index;
    [modules[index], modules[target]] = [modules[target], modules[index]];
    return target;
  }

  function forgetReference(plan, href, confirmRemoval) {
    const entry = plan.references.get(href);
    if (!entry || ((entry.reason.trim() || entry.change.trim()) && !confirmRemoval())) return false;
    return plan.references.delete(href);
  }

  function clean(value) {
    return String(value ?? '').replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '\ufffd');
  }

  function xml(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
    return clean(value).replace(/[&<>"']/g, character => entities[character]);
  }

  function readSource(href, title, group, raw) {
    if (!sourcePath.test(href)) return null;
    let source;
    try { source = JSON.parse(raw); } catch { source = null; }
    const areas = Array.isArray(source?.areas) ? source.areas.filter(box =>
      Array.isArray(box) && box.length === 4 && box.every(value => Number.isSafeInteger(value) && value >= 0) &&
      box[2] > 0 && box[3] > 0) : [];
    const text = value => typeof value === 'string' && value.trim() ? value.trim() : unknown;
    return {
      href, part: href.split('#')[1], paper: href.split('/')[1], title: text(title), group: text(group),
      citation: text(source?.citation), structure: text(source?.structure), areas,
    };
  }

  class DraftError extends Error {}

  function exactFields(value, keys) {
    return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
      Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)));
  }

  function validateDraft(draft, sources) {
    if (!exactFields(draft, ['format', 'version', 'layout', 'modules', 'references']) || draft.format !== draftFormat) {
      throw new DraftError('不是有效的绘图草稿，或包含未知字段。');
    }
    if (draft.version !== draftVersion) throw new DraftError('不支持此草稿版本。');
    if (typeof draft.layout !== 'string' || !Object.hasOwn(presets, draft.layout)) {
      throw new DraftError('草稿布局须为顺序流程或并行汇合。');
    }
    if (!Array.isArray(draft.modules) || draft.modules.length < 1 || draft.modules.length > maxModules ||
      !draft.modules.every(value => typeof value === 'string' && value.length <= labelLimit && !/[\n\r\u000b\u000c\u0085\u2028\u2029]/u.test(value))) {
      throw new DraftError(`草稿须有 1 至 ${maxModules} 个单行模块，每个不超过 ${labelLimit} 个字符单位。`);
    }
    if (!Array.isArray(draft.references) || draft.references.length > maxReferences) {
      throw new DraftError(`草稿最多可含 ${maxReferences} 条参考。`);
    }
    const references = new Map();
    for (const entry of draft.references) {
      if (!exactFields(entry, ['href', 'reason', 'change']) || typeof entry.href !== 'string') {
        throw new DraftError('草稿参考字段不完整或不受支持。');
      }
      const source = sources.get(entry.href);
      if (!source) throw new DraftError('有参考在当前图库中找不到，请使用包含这些参考的图库版本。');
      if (references.has(entry.href)) throw new DraftError('草稿包含重复参考。');
      if (![entry.reason, entry.change].every(note => typeof note === 'string' && note.length <= noteLimit)) {
        throw new DraftError(`每条参考的理由和变更须为文本，各不超过 ${noteLimit} 个字符单位。`);
      }
      references.set(entry.href, { source, reason: entry.reason, change: entry.change });
    }
    const fields = [...draft.modules, ...draft.references.flatMap(entry => [entry.reason, entry.change])];
    if (fields.some(text => clean(text) !== text)) {
      throw new DraftError('模块或笔记包含无法用于绘图的控制字符或不完整字符。');
    }
    return { layout: draft.layout, modules: [...draft.modules], references };
  }

  function encodeDraft(plan, sources) {
    const draft = {
      format: draftFormat, version: draftVersion, layout: plan.layout, modules: [...plan.modules],
      references: [...plan.references].map(([href, { reason, change }]) => ({ href, reason, change })),
    };
    const text = JSON.stringify(draft, null, 2) + '\n';
    if (new TextEncoder().encode(text).byteLength > draftLimit) throw new DraftError(draftSizeMessage);
    validateDraft(draft, sources);
    return text;
  }

  function decodeDraft(bytes, sources) {
    if (bytes.byteLength > draftLimit) throw new DraftError(draftSizeMessage);
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { throw new DraftError('草稿须为有效的 UTF-8 文本。'); }
    let draft;
    try { draft = JSON.parse(text); }
    catch { throw new DraftError('草稿不是有效的 JSON。'); }
    return validateDraft(draft, sources);
  }

  async function importDraft(file, sources, isUnchanged, confirmReplace, replace) {
    let candidate, failure;
    try {
      if (file.size > draftLimit) throw new DraftError(draftSizeMessage);
      const bytes = await file.arrayBuffer();
      if (!isUnchanged()) return draftChangedMessage;
      candidate = decodeDraft(bytes, sources);
    } catch (error) {
      failure = error instanceof DraftError ? error.message : '无法读取草稿文件，请重新选择。';
    }
    if (!isUnchanged()) return draftChangedMessage;
    if (failure) return failure;
    if (!confirmReplace()) return '已取消打开，原方案未更改。';
    if (!isUnchanged()) return draftChangedMessage;
    replace(candidate);
    return '已打开草稿并替换当前方案。';
  }

  function areaText(areas) {
    return areas.length ? areas.map(box => `(${box.join(', ')})`).join('；') : unknown;
  }

  function labelFor(value, index) {
    return clean(String(value).trim().replace(/[\r\n\t]/g, ' ')).trim() || `模块 ${index + 1}`;
  }

  function wrap(text) {
    const glyphs = segmenter ? Array.from(segmenter.segment(text), item => item.segment) : Array.from(text);
    const lines = [];
    for (let index = 0; index < glyphs.length; index += 12) lines.push(glyphs.slice(index, index + 12).join(''));
    return lines;
  }

  function drawing(plan) {
    const nodes = plan.modules.map((value, index) => {
      const lines = wrap(labelFor(value, index));
      return { index, lines, width: 264, height: 26 + lines.length * 23, left: 0, top: 0 };
    });
    const padding = 20;
    const gap = 32;
    const heightOf = list => list.reduce((height, node) => height + node.height, gap * (list.length - 1));
    const stack = (list, left, top) => {
      for (const node of list) {
        node.left = left;
        node.top = top;
        top += node.height + gap;
      }
    };
    const arrowRight = (from, to, middle) => `<path d="M${from} ${middle}H${to} m-7 -4 7 4 -7 4"/>`;
    const paths = [];
    let width, height;
    if (plan.layout === 'parallel') {
      const first = nodes[0], last = nodes.at(-1), branches = nodes.slice(1, -1);
      const branchHeight = heightOf(branches);
      height = Math.max(first.height, last.height, branchHeight) + padding * 2;
      const lane = 64;
      width = padding * 2 + first.width * 3 + lane * 2;
      const middle = height / 2;
      stack([first], padding, middle - first.height / 2);
      stack(branches, padding + first.width + lane, middle - branchHeight / 2);
      stack([last], width - padding - last.width, middle - last.height / 2);
      const leftHub = first.left + first.width + lane / 2;
      const rightHub = last.left - lane / 2;
      const center = node => node.top + node.height / 2;
      paths.push(`<path d="M${first.left + first.width} ${middle}H${leftHub} M${leftHub} ${center(branches[0])}V${center(branches.at(-1))}"/>`);
      for (const branch of branches) {
        const row = center(branch);
        paths.push(arrowRight(leftHub, branch.left, row));
        paths.push(`<path d="M${branch.left + branch.width} ${row}H${rightHub}"/>`);
      }
      paths.push(`<path d="M${rightHub} ${center(branches[0])}V${center(branches.at(-1))}"/>`);
      paths.push(arrowRight(rightHub, last.left, middle));
    } else {
      width = nodes[0].width + padding * 2;
      height = heightOf(nodes) + padding * 2;
      stack(nodes, padding, padding);
      const middle = width / 2;
      for (let index = 1; index < nodes.length; index++) {
        const bottom = nodes[index - 1].top + nodes[index - 1].height;
        paths.push(`<path d="M${middle} ${bottom}V${nodes[index].top} m-4 -7 4 7 4 -7"/>`);
      }
    }
    return { nodes, paths, width, height };
  }

  function makeSvg(plan, includeSources = true) {
    if (!validLayout(plan)) return '';
    const { nodes, paths, width, height } = drawing(plan);
    const metadata = [...plan.references.values()].map(({ source }) => ({
      paper: source.paper, citation: source.citation, part: source.part, areas: source.areas.length ? source.areas : unknown,
    }));
    const boxes = nodes.map(({ index, lines, width, height, left, top }) => {
      const middle = left + width / 2;
      const text = lines.map((line, row) => `<tspan x="${middle}" y="${top + 29 + row * 23}">${xml(line)}</tspan>`).join('');
      return `<g id="module-${index + 1}"><rect x="${left}" y="${top}" width="${width}" height="${height}" rx="6" fill="#f3f8fc" stroke="#386084"/><text xml:space="preserve" text-anchor="middle" font-family="sans-serif" font-size="17" fill="#1c1d20">${text}</text></g>`;
    });
    return `<svg xmlns="${svgNS}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="plan-svg-title plan-svg-desc">
<title id="plan-svg-title">${presets[plan.layout].name}</title><desc id="plan-svg-desc">原创布局草图，${nodes.length} 个可编辑模块。</desc>
${includeSources ? `<metadata>${xml(JSON.stringify({ references: metadata }))}</metadata>\n` : ''}<g id="connections" fill="none" stroke="#386084" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${paths.join('')}</g>
${boxes.join('\n')}
</svg>\n`;
  }

  function makeInstructions(plan) {
    if (!validLayout(plan)) return '';
    const lines = [
      '绘图指令｜原创草图', '', `结构：${presets[plan.layout].name}。${presets[plan.layout].hint}`,
      '', '模块（按当前顺序）',
      ...plan.modules.map((value, index) => `${index + 1}. ${labelFor(value, index)}`),
      '', '按模块与箭头重画。保留文字、矩形和连线为可编辑对象；不要复用出处的图像、裁片或图标。',
      '', '参考出处（定位坐标以原图左上为原点，顺序为左、上、宽、高，单位 px）',
    ];
    const note = value => clean(value).trim().replace(/\r\n?|\n/g, '\n  ') || '未填写';
    if (!plan.references.size) lines.push('无（未选择参考）');
    for (const { source, reason, change } of plan.references.values()) {
      lines.push('', `${source.paper} · ${source.title} · ${source.group}`, `引用：${source.citation}`,
        `部件定位：${source.href}`, `原图框：${areaText(source.areas)}`,
        `选择理由：${note(reason)}`, `我的变更：${note(change)}`);
    }
    return lines.join('\n') + '\n';
  }

  const drawioMargin = 32;
  const drawioNodeWidth = 288;
  const drawioRowGap = 44;
  const drawioGutter = 176;
  const drawioNodeStyle = 'shape=rectangle;rounded=0;html=0;whiteSpace=nowrap;align=center;verticalAlign=middle;fontSize=16;fontColor=#172b4d;fillColor=#eaf2ff;strokeColor=#416799;strokeWidth=2;';
  const drawioSourceStyle = 'shape=rectangle;rounded=0;html=0;whiteSpace=nowrap;align=left;verticalAlign=middle;spacingLeft=16;fontSize=16;fontColor=#172b4d;fillColor=#f5f7fa;strokeColor=#9daec3;';

  function drawioGraphemes(text) {
    if (segmenter) return Array.from(segmenter.segment(text), item => item.segment);
    return Array.from(text);
  }

  function wrapDrawio(text, columns) {
    const items = drawioGraphemes(text);
    const lines = [];
    for (let start = 0; start < items.length;) {
      let stop = Math.min(start + columns, items.length);
      if (stop < items.length && !/\s/u.test(items[stop])) {
        for (let split = stop - 1; split >= start + Math.floor(columns / 2); split -= 1) {
          if (/\s/u.test(items[split])) {
            stop = split + 1;
            break;
          }
        }
      }
      lines.push(items.slice(start, stop).join(''));
      start = stop;
    }
    return lines;
  }

  function drawioLabel(value, index) {
    return wrapDrawio(labelFor(value, index), 12).join('\n');
  }

  function drawioReady(plan) {
    return validLayout(plan) && plan.modules.every(value =>
      typeof value === 'string' && value.trim() && clean(value) === value);
  }

  function drawioXml(value) {
    return xml(value).replace(/\r/g, '&#13;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');
  }

  function drawioGeometry(x, y, width, height) {
    return `<mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry"/>`;
  }

  function drawioVertex(id, label, x, y, width, height, style = drawioNodeStyle) {
    return `<mxCell id="${id}" value="${drawioXml(label)}" style="${style}" vertex="1" parent="1">${drawioGeometry(x, y, width, height)}</mxCell>`;
  }

  function drawioEdge(source, target, parallel) {
    const ports = parallel ? 'exitX=1;exitY=0.5;entryX=0;entryY=0.5;' :
      'exitX=0.5;exitY=1;entryX=0.5;entryY=0;';
    const style = `noEdgeStyle=1;endArrow=block;endFill=1;strokeColor=#416799;strokeWidth=2;${ports}`;
    return `<mxCell id="edge-${source}-${target}" edge="1" parent="1" source="module-${source}" target="module-${target}" style="${style}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
  }

  function drawioPage(id, name, width, height, cells) {
    return `<diagram id="${id}" name="${name}"><mxGraphModel grid="1" gridSize="10" guides="1" connect="1" arrows="1" page="1" pageScale="1" pageWidth="${width}" pageHeight="${height}" math="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel></diagram>`;
  }

  function drawioNodes(plan) {
    return plan.modules.map((value, index) => {
      const label = drawioLabel(value, index);
      return { index, label, height: 28 + 22 * label.split('\n').length };
    });
  }

  function makeDrawioSources(references) {
    const rows = [];
    let width = 760;
    for (const [index, { source }] of references.entries()) {
      width = Math.max(width, source.href.length * 17 + 48);
      const lines = [...wrapDrawio(`${index + 1}. ${source.title}`, 30), ...wrapDrawio(source.citation, 30)];
      rows.push({ label: [...lines, source.href].join('\n'), height: 26 + 22 * (lines.length + 1) });
    }
    const height = rows.reduce((sum, row) => sum + row.height, 0) + Math.max(0, rows.length - 1) * 20;
    const cells = [];
    let top = drawioMargin;
    rows.forEach((row, index) => {
      cells.push(drawioVertex(`source-${index + 1}`, row.label, drawioMargin, top, width, row.height, drawioSourceStyle));
      top += row.height + 20;
    });
    return drawioPage('sources', '来源', width + 2 * drawioMargin, height + 2 * drawioMargin, cells);
  }

  function makeDrawio(plan, includeSources = false) {
    if (!drawioReady(plan)) return '';
    const nodes = drawioNodes(plan);
    const cells = [];
    const parallel = plan.layout === 'parallel';
    if (parallel) {
      const first = nodes[0], last = nodes.at(-1), branches = nodes.slice(1, -1);
      const branchHeight = branches.reduce((sum, node) => sum + node.height, 0) + drawioRowGap * (branches.length - 1);
      const contentHeight = Math.max(branchHeight, first.height, last.height);
      const middleX = drawioMargin + drawioNodeWidth + drawioGutter;
      const lastX = middleX + drawioNodeWidth + drawioGutter;
      const pageWidth = lastX + drawioNodeWidth + drawioMargin;
      const pageHeight = contentHeight + 2 * drawioMargin;
      cells.push(drawioVertex('module-1', first.label, drawioMargin,
        drawioMargin + Math.floor((contentHeight - first.height) / 2), drawioNodeWidth, first.height));
      let top = drawioMargin + Math.floor((contentHeight - branchHeight) / 2);
      branches.forEach((node, offset) => {
        cells.push(drawioVertex(`module-${offset + 2}`, node.label, middleX, top, drawioNodeWidth, node.height));
        top += node.height + drawioRowGap;
      });
      cells.push(drawioVertex(`module-${nodes.length}`, last.label, lastX,
        drawioMargin + Math.floor((contentHeight - last.height) / 2), drawioNodeWidth, last.height));
      for (let index = 2; index < nodes.length; index += 1) {
        cells.push(drawioEdge(1, index, true), drawioEdge(index, nodes.length, true));
      }
      const layout = drawioPage('layout', '布局', pageWidth, pageHeight, cells);
      const pages = [layout];
      if (includeSources && plan.references.size) pages.push(makeDrawioSources([...plan.references.values()]));
      return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile compressed="false">${pages.join('')}</mxfile>\n`;
    }
    const contentHeight = nodes.reduce((sum, node) => sum + node.height, 0) + drawioRowGap * (nodes.length - 1);
    const pageWidth = drawioNodeWidth + 2 * drawioMargin;
    const pageHeight = contentHeight + 2 * drawioMargin;
    let top = drawioMargin;
    nodes.forEach((node, index) => {
      cells.push(drawioVertex(`module-${index + 1}`, node.label, drawioMargin, top, drawioNodeWidth, node.height));
      top += node.height + drawioRowGap;
    });
    for (let index = 1; index < nodes.length; index += 1) cells.push(drawioEdge(index, index + 1, false));
    const pages = [drawioPage('layout', '布局', pageWidth, pageHeight, cells)];
    if (includeSources && plan.references.size) pages.push(makeDrawioSources([...plan.references.values()]));
    return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile compressed="false">${pages.join('')}</mxfile>\n`;
  }

  function setup() {
    const dialog = document.getElementById('figure-plan');
    const search = document.querySelector('.component-search');
    if (!dialog || typeof dialog.showModal !== 'function' || !search) return;
    const find = selector => dialog.querySelector(selector);
    const referenceList = find('[data-plan-references]');
    const moduleList = find('[data-plan-modules]');
    const layout = find('#plan-layout');
    const preview = find('[data-plan-preview]');
    const add = find('[data-plan-add]');
    const downloadSvg = find('[data-plan-svg]');
    const downloadText = find('[data-plan-text]');
    const downloadDrawio = find('[data-plan-drawio]');
    const includeDrawioSources = find('[data-plan-drawio-sources]');
    const freeOpen = find('[data-plan-free-open]');
    const message = find('[data-plan-message]');
    const picks = new Map();
    const sources = new Map();
    let plan = newPlan();
    let revision = 0;
    let draftRequest;

    function element(tag, text = '') {
      const node = document.createElement(tag);
      if (text) node.textContent = text;
      return node;
    }

    function button(text, action, label = '') {
      const node = element('button', text);
      node.type = 'button';
      if (label) node.setAttribute('aria-label', label);
      node.addEventListener('click', action);
      return node;
    }

    const toolbar = element('div');
    toolbar.className = 'plan-toolbar';
    const pickStatus = element('span');
    pickStatus.className = 'plan-visually-hidden';
    pickStatus.setAttribute('role', 'status');
    const open = button('绘图方案（0）', () => {
      if (dialog.open) return;
      draftRequest = undefined;
      message.textContent = '';
      renderReferences();
      renderModules();
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    open.setAttribute('aria-haspopup', 'dialog');
    open.setAttribute('aria-controls', dialog.id);
    toolbar.append(open, pickStatus);
    search.after(toolbar);
    find('[data-plan-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (!dialog.open) open.focus(); });

    function refreshPicks() {
      // A different selection needs a fresh decision about source disclosure.
      includeDrawioSources.checked = false;
      includeDrawioSources.disabled = !plan.references.size;
      open.textContent = `绘图方案（${plan.references.size}）`;
      for (const [href, control] of picks) control.setAttribute('aria-pressed', String(plan.references.has(href)));
    }

    function removeReference(source) {
      if (!forgetReference(plan, source.href, () => window.confirm('移除这条参考及其笔记？'))) return false;
      revision += 1;
      refreshPicks();
      return true;
    }

    for (const card of document.querySelectorAll('.result[data-reference]')) {
      const link = card.querySelector('.result-link');
      const source = readSource(link?.getAttribute('href') ?? '', card.dataset.title, card.dataset.group, card.dataset.reference);
      if (!source) continue;
      sources.set(source.href, source);
      const pick = button('选作参考', () => {
        if (plan.references.has(source.href)) {
          if (removeReference(source)) pickStatus.textContent = `已移除：${source.title}`;
          return;
        }
        if (plan.references.size >= maxReferences) {
          pickStatus.textContent = `最多可选 ${maxReferences} 条参考。`;
          return;
        }
        plan.references.set(source.href, { source, reason: '', change: '' });
        revision += 1;
        refreshPicks();
        pickStatus.textContent = `已选作参考：${source.title}`;
      }, `选作参考：${source.paper} · ${source.title}`);
      pick.className = 'plan-pick';
      pick.setAttribute('aria-pressed', 'false');
      card.classList.add('plan-pickable');
      card.append(pick);
      picks.set(source.href, pick);
    }

    function renderReferences() {
      referenceList.replaceChildren();
      find('[data-plan-empty]').hidden = Boolean(plan.references.size);
      for (const entry of plan.references.values()) {
        const { source } = entry;
        const row = element('li');
        const heading = element('h4', `${source.paper} · ${source.title}`);
        const citation = element('p', `引用：${source.citation}`);
        const link = element('a', '部件与原图定位（新标签页）');
        link.href = source.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', `${link.textContent}：${source.title}`);
        const location = element('p', `原图框（左、上、宽、高，px）：${areaText(source.areas)}`);
        const structure = element('p', `结构含义（图库解读）：${source.structure}`);
        const note = (key, title) => {
          const field = element('label', title);
          const input = element('textarea');
          input.maxLength = noteLimit;
          input.rows = 2;
          input.value = entry[key];
          input.addEventListener('input', () => {
            entry[key] = input.value;
            revision += 1;
          });
          field.append(input);
          return field;
        };
        const remove = button('移除参考', () => {
          if (!removeReference(source)) return;
          const next = row.nextElementSibling ?? row.previousElementSibling;
          row.remove();
          find('[data-plan-empty]').hidden = Boolean(plan.references.size);
          (next?.querySelector('button') ?? layout).focus();
          message.textContent = `已移除：${source.title}`;
        }, `移除参考：${source.title}`);
        row.append(heading, citation, link, location, structure, note('reason', '选择理由'), note('change', '我的变更'), remove);
        referenceList.append(row);
      }
    }

    const scale = button('放大查看', () => {
      const detail = preview.classList.toggle('plan-detail');
      scale.textContent = detail ? '查看全图' : '放大查看';
      preview.scrollLeft = preview.scrollTop = 0;
    });
    scale.className = 'plan-scale';
    scale.hidden = true;
    preview.setAttribute('id', 'plan-drawing');
    scale.setAttribute('aria-controls', 'plan-drawing');
    find('#plan-preview-title').append(scale);

    function renderPreview() {
      const ok = validLayout(plan);
      const preset = presets[plan.layout];
      find('[data-plan-layout-hint]').textContent = `${preset.hint}${ok ? '' : ` 请至少添加 ${preset.min} 个模块。`}`;
      downloadSvg.disabled = downloadText.disabled = !ok;
      downloadDrawio.disabled = !drawioReady(plan);
      preview.classList.toggle('plan-parallel', ok && plan.layout === 'parallel');
      scale.hidden = !ok || plan.layout !== 'parallel';
      if (scale.hidden) {
        preview.classList.remove('plan-detail');
        scale.textContent = '放大查看';
      }
      if (ok) {
        const markup = new DOMParser().parseFromString(makeSvg(plan, false), 'image/svg+xml');
        preview.replaceChildren(document.importNode(markup.documentElement, true));
      } else {
        preview.replaceChildren(element('p', '模块不足，暂不能预览或导出。'));
      }
    }

    function renderModules(focusIndex, control) {
      layout.value = plan.layout;
      moduleList.replaceChildren();
      for (const [index, value] of plan.modules.entries()) {
        const row = element('li');
        const label = element('label', `模块 ${index + 1}`);
        const input = element('input');
        input.type = 'text';
        input.maxLength = labelLimit;
        input.value = value;
        input.addEventListener('input', () => {
          plan.modules[index] = input.value;
          revision += 1;
          renderPreview();
        });
        label.append(input);
        const actions = element('div');
        actions.className = 'plan-module-actions';
        for (const [name, offset] of [['上移', -1], ['下移', 1]]) {
          const move = button(name, () => {
            const target = changeOrder(plan.modules, index, offset);
            revision += 1;
            renderModules(target, name);
            message.textContent = `已移到位置 ${target + 1}`;
          }, `${name}模块 ${index + 1}`);
          move.disabled = index + offset < 0 || index + offset >= plan.modules.length;
          actions.append(move);
        }
        actions.append(button('删除', () => {
          plan.modules.splice(index, 1);
          revision += 1;
          renderModules(Math.min(index, plan.modules.length - 1));
          message.textContent = `已删除模块 ${index + 1}`;
        }, `删除模块 ${index + 1}`));
        row.append(label, actions);
        moduleList.append(row);
      }
      add.disabled = plan.modules.length >= maxModules;
      renderPreview();
      if (focusIndex === -1) add.focus();
      const row = moduleList.children[focusIndex];
      if (row) {
        const keep = [...row.querySelectorAll('button:not([disabled])')].find(item => item.textContent === control);
        (keep ?? row.querySelector('input')).focus();
      }
    }

    add.addEventListener('click', () => {
      if (plan.modules.length >= maxModules) return;
      plan.modules.push('');
      revision += 1;
      renderModules(plan.modules.length - 1);
      message.textContent = `已添加模块 ${plan.modules.length}`;
    });
    layout.addEventListener('change', () => {
      plan.layout = layout.value;
      revision += 1;
      renderPreview();
    });
    const freeResume = find('[data-plan-free-resume]');
    function openCanvas(resume = false) {
      const detail = {
        modules: [...plan.modules], layout: plan.layout, resume,
        reportError: text => { message.textContent = text; },
        closeSource: () => { message.textContent = ''; dialog.close(); freeResume.hidden = false; },
      };
      window.dispatchEvent(new CustomEvent('ohmyfigs:open-free-canvas', { detail }));
    }

    freeOpen.addEventListener('click', () => openCanvas());
    freeResume.addEventListener('click', () => openCanvas(true));

    find('[data-plan-reset]').addEventListener('click', () => {
      if (!window.confirm('重置参考、笔记和布局？')) return;
      plan = newPlan();
      revision += 1;
      refreshPicks();
      renderReferences();
      renderModules();
      message.textContent = '方案已重置';
    });

    function download(name, content, type) {
      if (!content) return;
      let url;
      try {
        url = URL.createObjectURL(new Blob([content], { type }));
        const anchor = element('a');
        anchor.href = url;
        anchor.download = name;
        dialog.append(anchor);
        try { anchor.click(); } finally { anchor.remove(); }
      } catch {
        message.textContent = '未能发起下载；请检查浏览器的下载设置。';
        return;
      } finally {
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      message.textContent = '已请求下载，请检查浏览器的下载列表。';
    }
    downloadSvg.addEventListener('click', () => download('figure-plan.svg', makeSvg(plan), 'image/svg+xml;charset=utf-8'));
    downloadText.addEventListener('click', () => download('figure-instructions.txt', makeInstructions(plan), 'text/plain;charset=utf-8'));
    downloadDrawio.addEventListener('click', () => download('figure-plan.drawio',
      makeDrawio(plan, includeDrawioSources.checked), 'application/vnd.jgraph.mxfile+xml;charset=utf-8'));

    const fileInput = find('[data-plan-draft-file]');
    const openDraft = find('[data-plan-draft-open]');
    find('[data-plan-draft-save]').addEventListener('click', () => {
      let content;
      try { content = encodeDraft(plan, sources); }
      catch (error) {
        message.textContent = error instanceof DraftError ? error.message : '无法生成草稿文件。';
        return;
      }
      download('figure-plan.json', content, 'application/json;charset=utf-8');
    });

    function activeRequest(request) {
      return request && request === draftRequest && dialog.open;
    }

    function finishRequest(request, status) {
      if (!activeRequest(request)) return;
      draftRequest = undefined;
      message.textContent = status;
      const focus = document.activeElement;
      if (focus === fileInput || focus === document.body || focus === dialog) {
        (dialog.contains(request.focus) ? request.focus : openDraft).focus({ preventScroll: true });
      }
    }

    openDraft.addEventListener('click', () => {
      const request = { revision, focus: document.activeElement };
      draftRequest = request;
      fileInput.value = '';
      try { fileInput.click(); }
      catch { finishRequest(request, '无法打开文件选择器，原方案未更改。'); }
    });
    fileInput.addEventListener('cancel', () => finishRequest(draftRequest, '已取消选择，原方案未更改。'));
    fileInput.addEventListener('change', async () => {
      const request = draftRequest;
      if (!activeRequest(request)) return;
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) {
        finishRequest(request, '已取消选择，原方案未更改。');
        return;
      }
      message.textContent = '正在读取草稿…';
      const status = await importDraft(file, sources, () => activeRequest(request) && revision === request.revision,
        () => window.confirm('所选草稿文件可能含有私人笔记。要用它替换当前布局、参考和笔记吗？'),
        candidate => {
          plan = candidate;
          revision += 1;
          refreshPicks();
          renderReferences();
          renderModules();
        });
      finishRequest(request, status);
    });
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {
      newPlan, changeOrder, forgetReference, validLayout, readSource, makeSvg, makeInstructions,
      makeDrawio, encodeDraft, decodeDraft, importDraft,
    };
  } else if (typeof document !== 'undefined') setup();
})();
