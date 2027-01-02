const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {pathToFileURL} = require('node:url');
const {performance} = require('node:perf_hooks');

const root = path.resolve(__dirname, '..');
const home = pathToFileURL(path.join(root, 'index.html'));
const markup = fs.readFileSync(home, 'utf8');
const script = new vm.Script(fs.readFileSync(path.join(root, 'assets/gallery.js'), 'utf8'), {filename: 'assets/gallery.js'});
const decode = value => value.replace(/&(?:amp|lt|gt|quot|#x27);/g, entity => ({
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'",
})[entity]);
const definitions = [...markup.matchAll(/<article class="result"([^>]*)>\s*<a class="result-link" href="([^"]+)"/g)]
  .map(([, attributes, href]) => ({
    hidden: /\shidden(?:\s|$|=)/.test(attributes),
    dataset: Object.fromEntries([...attributes.matchAll(/\bdata-([a-z]+)="([^"]*)"/g)].map(([, key, value]) => [key, decode(value)])),
    href: decode(href),
  }));
const keyOf = href => href.replace(/^assets\/([^/]+)\/index\.html#/, '$1#');
const originalOrder = definitions.map(({href}) => keyOf(href));
assert.equal(originalOrder.length, 48);
assert.equal(new Set(originalOrder).size, 48);

function boot(relative = '', historyBlocked = false) {
  const state = {untouched: true};
  const locations = [new URL(relative, home)];
  let index = 0;
  const location = {get href() { return locations[index].href; }, get hash() { return locations[index].hash; }};
  const window = new EventTarget();
  const fire = (target, type, properties = {}) => target.dispatchEvent(Object.assign(new Event(type, {cancelable: true}), properties));
  const history = {
    state,
    pushState(current, title, url) {
      assert.equal(current, state);
      if (historyBlocked) throw new DOMException('test-only local URL restriction', 'SecurityError');
      locations.splice(++index, locations.length, new URL(url));
    },
    replaceState(current, title, url) {
      assert.equal(current, state);
      if (historyBlocked) throw new DOMException('test-only local URL restriction', 'SecurityError');
      locations[index] = new URL(url);
    },
    back() { assert(index > 0); index--; fire(window, 'popstate'); },
    forward() { assert(index < locations.length - 1); index++; fire(window, 'popstate'); },
  };
  const element = properties => Object.assign(new EventTarget(), properties);
  const input = element({value: '', focus: () => { document.activeElement = input; }});
  const form = element({});
  const clear = element({disabled: true});
  const emptyClear = element({});
  const status = element({textContent: '显示全部 48 个部件'});
  const empty = element({hidden: true});
  const imageClassList = new Set();
  const image = element({hidden: false, closest: selector => (assert.equal(selector, '.result-image'), {classList: imageClassList})});
  const children = definitions.map(definition => ({
    ...definition,
    get nextElementSibling() { return children[children.indexOf(this) + 1] || null; },
  }));
  let moves = 0;
  const results = {
    querySelectorAll(selector) {
      assert(['.result', 'img'].includes(selector));
      return selector === '.result' ? [...children] : [image];
    },
    get firstElementChild() { return children[0] || null; },
    insertBefore(card, reference) {
      assert(children.includes(card));
      assert(reference === null || children.includes(reference));
      if (card === reference) return;
      children.splice(children.indexOf(card), 1);
      children.splice(reference === null ? children.length : children.indexOf(reference), 0, card);
      moves++;
    },
  };
  const selectors = new Map([
    ['.component-search', form], ['#component-query', input], ['#component-clear', clear],
    ['.search-status', status], ['[data-no-results]', empty], ['[data-no-results-clear]', emptyClear],
    ['[data-component-results]', results],
  ]);
  let scrolls = 0;
  const document = {
    activeElement: null,
    querySelector: selector => selectors.get(selector) || null,
    getElementById: id => id === 'component-index' ? {scrollIntoView: () => { scrolls++; }} : null,
  };
  script.runInNewContext({document, location, history, window, URL});
  return {
    input, form, clear, status, empty, emptyClear, image, imageClassList, document, history, window, fire,
    get url() { return new URL(location.href); },
    get scrolls() { return scrolls; },
    get moves() { return moves; },
    get visible() { return children.filter(card => !card.hidden); },
    get order() { return children.map(card => keyOf(card.href)); },
    get hits() { return this.visible.map(card => keyOf(card.href)); },
    type(value, properties) { input.value = value; fire(input, 'input', properties); return this.hits; },
    navigate(card) { history.pushState(state, '', new URL(card.href, location.href)); },
  };
}

function assertBrowse(page) {
  assert.deepEqual(page.hits, originalOrder);
  assert.deepEqual(page.order, originalOrder);
  assert.equal(page.status.textContent, '显示全部 48 个部件');
  assert.equal(page.empty.hidden, true);
  assert.equal(page.clear.disabled, true);
}

function checkInteraction() {
  const page = boot('?source=sample#component-index');
  assertBrowse(page);
  assert.equal(page.moves, 0);
  assert.equal(page.scrolls, 0);
  page.type(' 　 ');
  assertBrowse(page);
  assert.equal(page.input.value, ' 　 ');
  assert.equal(page.url.searchParams.has('q'), false);

  page.input.focus();
  for (const prefix of ['D', 'DSGym', 'DSGym ', 'DSGym l', 'DSGym lock']) {
    page.type(prefix);
    assert.equal(page.input.value, prefix);
  }
  assert.deepEqual(page.hits, ['DSGym#lock']);
  assert.equal(page.order[0], 'DSGym#lock');
  assert.equal(page.url.searchParams.get('q'), 'DSGym lock');
  assert.equal(page.fire(page.form, 'submit'), false);
  page.history.back();
  assertBrowse(page);
  assert.equal(page.input.value, '');
  page.history.forward();
  assert.deepEqual(page.hits, ['DSGym#lock']);
  assert.equal(page.input.value, 'DSGym lock');

  assert.equal(page.fire(page.input, 'keydown', {key: 'Escape'}), false);
  assertBrowse(page);
  assert.equal(page.input.value, '');
  assert.equal(page.document.activeElement, page.input);
  assert.equal(page.url.searchParams.has('q'), false);
  assert.equal(page.url.searchParams.get('source'), 'sample');
  assert.equal(page.url.hash, '#component-index');
  page.history.back();
  assert.deepEqual(page.hits, ['DSGym#lock']);
  page.history.forward();
  assertBrowse(page);

  page.fire(page.input, 'compositionstart');
  page.type('lou', {isComposing: true});
  page.type('漏');
  assertBrowse(page);
  assert.equal(page.fire(page.input, 'keydown', {key: 'Escape', isComposing: true}), true);
  assert.equal(page.fire(page.form, 'submit'), false);
  assertBrowse(page);
  page.input.value = '漏斗';
  page.fire(page.input, 'compositionend');
  assert.equal(page.hits[0], 'DSGym#funnel');
  assert.equal(page.order[0], 'DSGym#funnel');
  assert.equal(page.url.searchParams.get('q'), '漏斗');
  const updatedMoves = page.moves;
  page.type('漏斗');
  assert.equal(page.moves, updatedMoves);
  page.fire(page.clear, 'click');
  assertBrowse(page);

  page.type('日食期间给鲸鱼修剪胡须');
  assert.deepEqual(page.hits, []);
  assert.match(page.status.textContent, /找到 0 个部件/);
  assert.equal(page.empty.hidden, false);
  assert.equal(page.clear.disabled, false);
  page.fire(page.emptyClear, 'click');
  assertBrowse(page);
  assert.equal(page.document.activeElement, page.input);

  page.type('DAComp request');
  assert.deepEqual(page.hits, ['DAComp#request']);
  page.type('');
  assertBrowse(page);
  page.history.back();
  assert.deepEqual(page.hits, ['DAComp#request']);
  page.navigate(page.visible[0]);
  assert.equal(page.url.hash, '#request');
  assert.equal(page.url.pathname, new URL('assets/DAComp/index.html', home).pathname);
  page.history.back();
  assert.deepEqual(page.hits, ['DAComp#request']);
  assert.equal(page.input.value, 'DAComp request');
  page.history.forward();
  assert.equal(page.url.hash, '#request');

  const nativeClear = boot('?q=lock');
  nativeClear.input.value = '';
  nativeClear.fire(nativeClear.input, 'search');
  assertBrowse(nativeClear);
  nativeClear.history.back();
  assert.deepEqual(nativeClear.hits, ['DSGym#lock']);

  const linked = boot('?q=DAComp%20counts');
  assert.deepEqual(linked.hits, ['DAComp#counts']);
  assert.equal(linked.scrolls, 1);
  linked.input.value = 'other';
  linked.fire(linked.window, 'pageshow', {persisted: true});
  assert.equal(linked.input.value, 'DAComp counts');
  linked.fire(linked.image, 'error');
  assert.equal(linked.image.hidden, true);
  assert.equal(linked.imageClassList.has('missing'), true);
  assertBrowse(boot('?q=%20%20'));
  const localOnly = boot('', true);
  assert.deepEqual(localOnly.type('DSGym lock'), ['DSGym#lock']);
  assert.equal(localOnly.url.searchParams.has('q'), false);
  localOnly.fire(localOnly.clear, 'click');
  assertBrowse(localOnly);
}

const rankedCases = [
  ['两处数据集旁边表示只读的锁', 'DSGym#lock', 1],
  ['带有百分比和第三季度限定的报告', 'DAComp#report', 1],
  ['想找用两个相反方向的竖箭头连接管理器与代码卡的部件。', 'DSGym#exchange', 3],
  ['哪张小图把粗箭头画在外侧、细箭头留给各节点的局部依赖？', 'DAComp#dag', 3],
  ['我要找标出两层各自修复和新增几条 SQL 的数量文字。', 'DAComp#counts', 3],
  ['在数据工程图中，说明先给谁打分并用粗体列出依赖来源表', 'DAComp#spec', 3],
  ['读者怎么比较两棵树的同一层，旧目录和新目录的缩进保持一致？', 'DAComp#tree', 3],
  ['标题边的回转剪头指向整个环境，并不是一行代码', 'DSGym#restart', 3],
  ['标淮化漏斗', 'DSGym#funnel', 3],
  ['图中 Jupyter／Kernel 写在每张 Worker 卡内部，跨轮状态隔离。', 'DSGym#kernel', 3],
  ['Where can I find the list with Allocate Workers, Delegate Code, and Check Status?', 'DSGym#actions', 3],
  ['Which diagram part shows the exact import scanpy as sc on both sides?', 'DSGym#handoff', 3],
  ['Help me find Sales Velocity & Funnel Conversion outside the SQL tree.', 'DAComp#bubble', 3],
  ['DAComp — Raw Data Sources', 'DAComp#raw', 1],
  ['DATA＃：ＤＳＧｙｍ，　ｌｏｃｋ', 'DSGym#lock', 1],
  ['ＤＡＣｏｍｐ：ＤＥ－ＤＡＧ', 'DAComp#dag', 1],
  ['DSGym／lcok', 'DSGym#lock', 1],
  ['Jupytor kernel', 'DSGym#kernel', 1],
  ['40％，第三季度', 'DAComp#report', 1],
  ['数据文件夹上的锁', 'DSGym#lock', 1],
  ['查找热图、柱图、气泡图还有折线图在同一排的卡片', 'DAComp#visuals', 3],
  ['zombie / Salesforce', 'DAComp#request', 1],
  ['１．１９０７', 'DSGym#answer', 1],
  ['Look for a padlock showing that datasets mounted in either environment are read-only, next to a folder.', 'DSGym#lock', 3],
  ['What shows the writable workspace beside the read-only dataset?', 'DSGym#workspace', 3],
  ['What is the chart panel with heatmaps, bar charts, bubble charts and a line chart side by side?', 'DAComp#visuals', 3],
  ['Which dashed frame groups two mounts but leaves the kernel outside?', 'DSGym#mounts', 3],
  ['Which card explains the percentage for an unhealthy pipeline in the third quarter?', 'DAComp#report', 3],
  ['提示：哪块代码有绿色背景，标签之外还能看到分析和回显？', 'DSGym#code', 3],
  ['只想找选择的路线填实、其他路线只画轮廓的箭头。', 'DSGym#dispatch', 3],
  ['能看到项目符号并列的三项操作，包括分配工人和检查状态的是哪一个？', 'DSGym#actions', 3],
  ['两个运行环境的能力排法一致，但底部多一行指定所需的领域依赖。', 'DSGym#workers', 3],
];
const noResults = [
  '完全不存在的术语', '恒星光谱配色和山体滑坡', '日食期间给鲸鱼修剪胡须',
  'quantum walrus moonlight recipe', 'DSGym trumpet maple fossil comet',
  'DAComp 木星，trumpet／volcano', '，？！… ⛅', 'which would it be?',
  'DAComp Kaggle', '山脉药方／accordion，pluto',
  'Can I use a torque wrench on a lock inside a vacuum chamber near Pluto?',
  '离开任务卡去海边收集珊瑚并拍摄帝企鹅', 'fish lake dock',
  'clocks', 'DSGym dock', '1907',
];

function checkSearch() {
  const page = boot();
  const details = rankedCases.map(([query, expected, limit]) => {
    const hits = page.type(query);
    const rank = hits.indexOf(expected) + 1;
    return {query, expected, limit, rank, count: hits.length, top: hits.slice(0, 3)};
  });
  const negatives = noResults.map(query => ({query, hits: page.type(query)}));
  const failedRanks = details.filter(({rank, limit, count}) => rank === 0 || rank > limit || count === 48);
  const failedNegatives = negatives.filter(({hits}) => hits.length);
  if (process.argv.includes('--details') || failedRanks.length || failedNegatives.length) {
    for (const item of details) console.log(JSON.stringify(item));
    for (const {query, hits} of negatives) console.log(JSON.stringify({query, count: hits.length, top: hits.slice(0, 3)}));
  }
  assert.deepEqual(failedRanks, []);
  assert.deepEqual(failedNegatives, []);
  assert.deepEqual(page.type('DSGym lock'), ['DSGym#lock']);
  assert.deepEqual(page.type('request').slice(0, 2), ['DSGym#request', 'DAComp#request']);
  assert.deepEqual(new Set(page.type('漏斗')), new Set(['DSGym#formats', 'DSGym#funnel', 'DSGym#task', 'DAComp#bubble']));
  assert.equal(page.hits[0], 'DSGym#funnel');
  assert.deepEqual(new Set(page.type('只读')), new Set(['DSGym#lock', 'DSGym#workspace']));
  assert.deepEqual(page.type('DSGym'), originalOrder.filter(key => key.startsWith('DSGym#')));
  assert.deepEqual(page.type('DAComp'), originalOrder.filter(key => key.startsWith('DAComp#')));
  for (const key of originalOrder) {
    const query = key.replace('#', ' ');
    const expectedPath = 'assets/'+key.replace('#', '/index.html#');
    assert.equal(page.type(query)[0], key, query);
    assert.equal(page.visible[0].href, expectedPath, query);
  }
  page.fire(page.clear, 'click');
  assertBrowse(page);
  return {top1: details.filter(item => item.rank === 1).length, top3: details.filter(item => item.rank >= 1 && item.rank <= 3).length};
}

const start = performance.now();
checkInteraction();
const {top1, top3} = checkSearch();
console.log(`gallery.js: 48 links and default/restore order; ${top1}/${rankedCases.length} top 1, ${top3}/${rankedCases.length} top 3; ${noResults.length}/${noResults.length} zero-result controls; ${(performance.now()-start).toFixed(1)} ms`);
