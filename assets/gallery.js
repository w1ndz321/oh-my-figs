const $=s=>document.querySelector(s);

function initComponentSearch(){
  const results=$('[data-component-results]'), form=$('.component-search');
  const input=$('#component-query'), clear=$('#component-clear'), status=$('.search-status');
  const empty=$('[data-no-results]'), emptyClear=$('[data-no-results-clear]');
  if(!results || !form || !input || !clear || !status || !empty)return;

  const normalise=value=>(value||'').normalize('NFKC').toLowerCase();
  const wordPattern=/[a-z][a-z0-9]*|[0-9]+(?:[.,][0-9]+)*%?|\p{Script=Han}+/gu;
  const han=/\p{Script=Han}/u, digit=/[0-9]/, asciiWord=/[a-z0-9]/, decimal=/[.,]/;
  const commonChinese=/请问|请找|想找|我想|哪[个些]|什么|怎么|如何|有没有|能不能|可以|能够|这个部件|这个|一个|图中|里面|的|了|吗|呢/g;
  const commonEnglish=new Set('a an and are as at be by can could did do does for from has have how i in is it me of on or please show find look looking see tell where that the their them these this to was were what which who why will with would you your called part parts component components figure figures'.split(' '));
  const runs=value=>normalise(value).match(wordPattern)||[];
  const phrase=parts=>parts.join(' ').replace(/(\p{Script=Han}) (?=\p{Script=Han})/gu,'$1');
  const wordStem=word=>word.length>4 && word.endsWith('ies') ? word.slice(0,-3)+'y'
    : word.length>3 && /[^siu]s$/.test(word) ? word.slice(0,-1) : word;
  const glossary=new Map(Object.entries({
    arrow:'箭头', branch:'分支', dashed:'虚线', solid:'实心', hollow:'空心', outline:'轮廓',
    icon:'图标', label:'标签', node:'节点', percent:'百分', percentage:'百分', quarter:'季度',
    dataset:'数据集', data_set:'数据集', folder:'文件夹', file:'文件', format:'格式',
    lock:'锁', padlock:'锁', read_only:'只读', writable:'可写', mount:'挂载', mounted:'挂载', workspace:'工作区',
    directory:'目录', tree:'目录树', indentation:'缩进', table:['表格','目标表','来源表','表规格'], source_table:'来源表', dependency:'依赖',
    rule:'规则', score:'评分', count:'数量', kernel:'内核', variable:'变量', restart:'重启',
    funnel:'漏斗', standardization:'标准化', report:'报告', insight:'洞察', chart:'图表',
    heatmap:'热图', bar_chart:'柱图', bubble_chart:'气泡图', line_chart:'折线图',
  }));
  function terms(value){
    const parts=runs(normalise(value).replace(commonChinese,' '));
    const output=[];
    for(let index=0;index<parts.length;index++){
      const raw=parts[index];
      if(han.test(raw)){
        const letters=Array.from(raw);
        output.push(...(letters.length===1?letters:letters.slice(1).map((letter,offset)=>letters[offset]+letter)));
        continue;
      }
      const word=wordStem(raw);
      const pair=word+'_'+wordStem(parts[index+1]||'');
      if(glossary.has(pair)){output.push(pair);index++;}
      else if(!commonEnglish.has(raw) && !commonEnglish.has(word))output.push(word);
    }
    return output;
  }
  function contains(text,query){
    for(let index=text.indexOf(query);index!==-1;index=text.indexOf(query,index+1)){
      const after=index+query.length;
      if(index && asciiWord.test(query[0]) && asciiWord.test(text[index-1]))continue;
      if(after<text.length && asciiWord.test(query.at(-1)) && asciiWord.test(text[after]))continue;
      if(index>1 && digit.test(query[0]) && decimal.test(text[index-1]) && digit.test(text[index-2]))continue;
      if(after+1<text.length && digit.test(query.at(-1)) && decimal.test(text[after]) && digit.test(text[after+1]))continue;
      return true;
    }
    return false;
  }
  function oneEdit(left,right,swapOnly){
    if(Math.abs(left.length-right.length)>(swapOnly?0:1))return false;
    if(left.length>right.length)return oneEdit(right,left,swapOnly);
    let index=0;
    while(index<left.length && left[index]===right[index])index++;
    if(left.length<right.length)return left.slice(index)===right.slice(index+1);
    return (!swapOnly && left.slice(index+1)===right.slice(index+1)) ||
      (left[index]===right[index+1] && left[index+1]===right[index] && left.slice(index+2)===right.slice(index+2));
  }

  const cards=[...results.querySelectorAll('.result')];
  const documents=cards.map((card,index)=>{
    const {title='',keys='',paper='',group='',search=''}=card.dataset;
    const keyFields=keys.split('\n'), details=search.split('\n');
    const fieldTerms=[title,...keyFields,...details].map(terms);
    const texts=details.map(text=>phrase(runs(text)));
    const heading=phrase(runs(title));
    const primary=new Set(terms([title,keys].join(' ')));
    const words=new Set(fieldTerms.flat());
    const translated=new Set(), translatedPrimary=new Set();
    for(const [word,equivalents] of glossary){
      const matches=text=>[equivalents].flat().some(hanText=>text.includes(hanText));
      if(matches(heading))translatedPrimary.add(word);
      if(translatedPrimary.has(word) || texts.some(matches))translated.add(word);
    }
    return {card,index,paper:normalise(paper),title:heading,keys:keyFields.map(key=>phrase(runs(key))),
      group:phrase(runs(group)),texts,primary,words,translated,translatedPrimary,fieldTerms};
  });
  const papers=new Set(documents.map(document=>document.paper));
  const frequencies=new Map(), expandedFrequencies=new Map();
  const recordWord=(counts,word)=>counts.set(word,(counts.get(word)||0)+1);
  for(const {words,translated} of documents){
    for(const word of words)recordWord(frequencies,word);
    for(const word of new Set([...words,...translated]))recordWord(expandedFrequencies,word);
  }
  const vocabulary=[...frequencies.keys()].filter(word=>/^[a-z]{4,}$/.test(word));
  const weight=(counts,word)=>counts.has(word)?1+Math.log((cards.length+1)/(counts.get(word)+1)):2;

  function rank(query){
    const parts=runs(query);
    const scope=new Set(parts.filter(part=>papers.has(part)));
    const remaining=parts.filter(part=>!scope.has(part));
    const eligible=documents.filter(document=>!scope.size || scope.has(document.paper));
    if(!remaining.length)return scope.size?eligible:[];
    const literal=phrase(remaining);
    const wanted=[...new Set(terms(remaining.join(' ')))];
    if(!wanted.length)return scope.size?eligible:[];
    const counts=wanted.length>1?expandedFrequencies:frequencies;
    const uniqueEvidence=new Map();
    for(const word of wanted){
      const candidates=!expandedFrequencies.has(word) && /^[a-z]{4,}$/.test(word)?vocabulary.filter(candidate=>oneEdit(word,candidate,wanted.length===1)):[];
      const term=candidates.length===1?candidates[0]:word;
      const confidence=term===word?1:.7;
      if(confidence>(uniqueEvidence.get(term)?.confidence||0)){
        uniqueEvidence.set(term,{term,weight:weight(counts.has(term)?counts:expandedFrequencies,term),confidence});
      }
    }
    const evidence=[...uniqueEvidence.values()];
    const totalWeight=evidence.reduce((sum,item)=>sum+item.weight,0);
    const orderedTerms=[...uniqueEvidence.keys()];
    const ranked=[];
    for(const document of eligible){
      const exact=literal===document.title || document.keys.includes(literal)?3
        : contains(document.title,literal)?2
        : document.texts.some(text=>contains(text,literal)) || contains(document.group,literal)?1:0;
      let matched=0, covered=0, primary=0;
      for(const item of evidence){
        const direct=document.words.has(item.term);
        if(!direct && ((evidence.length===1 && frequencies.has(item.term)) || !document.translated.has(item.term)))continue;
        const strength=item.weight*item.confidence*(direct?1:.8);
        matched++;
        covered+=strength;
        if(document.primary.has(item.term) || document.translatedPrimary.has(item.term))primary+=strength;
      }
      const coverage=covered/totalWeight;
      if(!exact && !(matched>=2 && coverage>=.23) && !(primary && coverage>=.5) && !(matched && evidence.length===1))continue;
      let nearby=0;
      for(let index=1;index<orderedTerms.length;index++){
        if(document.fieldTerms.some(field=>field.some((word,position)=>word===orderedTerms[index-1] &&
            field.slice(position+1,position+5).includes(orderedTerms[index]))))nearby++;
      }
      const value=12*exact+4*coverage+primary/totalWeight+.5*nearby/Math.max(1,evidence.length-1);
      ranked.push({document,value});
    }
    return ranked.sort((left,right)=>right.value-left.value || left.document.index-right.document.index).map(item=>item.document);
  }

  let editing=false, composing=false;
  const readQuery=()=>new URL(location.href).searchParams.get('q')||'';
  function apply(value,syncInput=false){
    const query=value.trim();
    const visible=query?rank(query).map(document=>document.card):cards;
    const visibleSet=new Set(visible);
    const hidden=cards.filter(card=>!visibleSet.has(card));
    for(const card of cards)card.hidden=!visibleSet.has(card);
    let next=results.firstElementChild;
    for(const card of [...visible,...hidden]){
      if(card!==next)results.insertBefore(card,next);
      next=card.nextElementSibling;
    }
    if(syncInput && input.value!==value)input.value=value;
    clear.disabled=!query;
    empty.hidden=!query || visible.length!==0;
    status.textContent=query
      ? `找到 ${visible.length} 个部件，按相关性排序（共 ${cards.length} 个）`
      : `显示全部 ${cards.length} 个部件`;
    return query;
  }
  function update(value,syncInput=false){
    const query=apply(value,syncInput);
    const url=new URL(location.href);
    if(query?(url.searchParams.get('q')===query):!url.searchParams.has('q'))return;
    if(query)url.searchParams.set('q',query);
    else url.searchParams.delete('q');
    try{
      if(editing && query)history.replaceState(history.state,'',url);
      else history.pushState(history.state,'',url);
    }catch(error){
      if(error.name!=='SecurityError')throw error;
    }
    editing=Boolean(query);
  }
  function clearQuery(){
    update('',true);
    editing=false;
    input.focus();
  }
  function restore(){
    editing=false;
    composing=false;
    apply(readQuery(),true);
  }

  input.addEventListener('compositionstart',()=>{composing=true;});
  input.addEventListener('compositionend',()=>{composing=false;update(input.value);});
  for(const type of ['input','search'])input.addEventListener(type,event=>{
    if(!composing && !event.isComposing)update(input.value);
  });
  input.addEventListener('keydown',event=>{
    if(event.key==='Escape' && input.value && !composing && !event.isComposing){
      event.preventDefault();
      clearQuery();
    }
  });
  input.addEventListener('blur',()=>{editing=false;});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!composing){update(input.value);editing=false;}
  });
  clear.addEventListener('click',clearQuery);
  emptyClear?.addEventListener('click',clearQuery);
  window.addEventListener('popstate',restore);
  window.addEventListener('pageshow',event=>{if(event.persisted)restore();});
  for(const image of results.querySelectorAll('img')){
    image.addEventListener('error',()=>{
      image.hidden=true;
      image.closest('.result-image')?.classList.add('missing');
    },{once:true});
  }
  restore();
  if(readQuery().trim() && !location.hash)document.getElementById('component-index')?.scrollIntoView({block:'start'});
}

initComponentSearch();

const intro=$('#intro'), content=$('#content'), viewer=$('#viewer');
if(intro && viewer){
const viewport=$('#viewport'), stage=$('#stage'), full=$('#stage img');
const svg=$('#stage svg'), detail=$('#detail'), scale=$('#scale');
let regions=[], large=false, part=null;

// 每个条目只保存一份裁片和解读。缩略图直接链接到可分享的部件地址。
function showIntro(article){
  part=article;
  $('#part-title').textContent=part.querySelector('h3').textContent;
  const piece=part.querySelector('.piece').cloneNode(true);
  const images=part.querySelectorAll('img');
  if(images.length===1 && images[0].naturalWidth<images[0].naturalHeight*1.6)piece.classList.add('portrait');
  content.replaceChildren(piece,part.querySelector('dl').cloneNode(true));
  if(!intro.open)intro.showModal();
  intro.scrollTop=0;
}
function route(){
  if(viewer.open)viewer.close();
  const target=document.getElementById(location.hash.slice(1));
  if(target?.matches('article'))showIntro(target);
  else {
    part=null;
    if(intro.open)intro.close();
  }
}
if(typeof intro.showModal==='function'){
  document.documentElement.classList.add('interactive');
  for(const link of document.querySelectorAll('.part')){
    link.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      history.pushState({component:true},'',link.hash);
      showIntro(link.closest('article'));
    });
  }
  window.addEventListener('popstate',route);
  intro.addEventListener('close',()=>{
    if(intro.open || !part || location.hash!=='#'+part.id)return;
    if(history.state?.component)history.back();
    else history.replaceState(null,'',location.pathname+location.search);
  });
  route();
}
for(const dialog of [viewer,intro]){
  dialog.querySelector('.close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    const b=dialog.getBoundingClientRect();
    if(e.target===dialog && (e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))dialog.close();
  });
}
for(const img of document.querySelectorAll('main img')){
  function missing(){
    img.hidden=true;
    const piece=img.closest('.piece');
    if(!piece.querySelector('img:not([hidden])'))piece.hidden=true;
    if(intro.open && part===img.closest('article'))showIntro(part);
  }
  if(img.complete && !img.naturalWidth)missing();
  else img.addEventListener('error',missing,{once:true});
}

function layOut(focus) {
  const W=full.naturalWidth, H=full.naturalHeight;
  const available=(window.visualViewport?.height||innerHeight)*.96-70;
  const fit=Math.min(viewport.clientWidth, available*W/H);
  let width=fit;
  if(large) width=Math.max(fit*1.65,Math.min(W,Math.max(1240,fit*2.4)));
  if(regions.length && !focus){
    const x0=Math.min(...regions.map(b=>b[0])), x1=Math.max(...regions.map(b=>b[0]+b[2]));
    const y0=Math.min(...regions.map(b=>b[1])), y1=Math.max(...regions.map(b=>b[1]+b[3]));
    focus=[(x0+x1)/2,(y0+y1)/2];
    if(large) width=Math.max(fit,Math.min(width,viewport.clientWidth*W/(x1-x0+88),available*W/(y1-y0+88)));
  }
  if(!focus)focus=[W/2,H/2];
  stage.style.width=width+'px';
  stage.classList.toggle('magnified',large);
  scale.textContent=large?'查看全图':'放大';
  viewport.scrollTo(focus[0]*width/W-viewport.clientWidth/2,focus[1]*width/W-viewport.clientHeight/2);
}

function highlight(){
  const W=full.naturalWidth, H=full.naturalHeight, ns=svg.namespaceURI;
  svg.setAttribute('viewBox','0 0 '+W+' '+H);
  svg.replaceChildren();
  if(!regions.length)return;
  const cutouts=regions.map(([x,y,w,h])=>[x-4,y-2,w+8,h+7]);
  const shade=document.createElementNS(ns,'path');
  shade.setAttribute('d','M0 0H'+W+'V'+H+'H0Z '+cutouts.map(([x,y,w,h])=>'M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z').join(' '));
  shade.setAttribute('fill-rule','evenodd');
  shade.setAttribute('fill','rgba(17,24,39,.24)');
  svg.append(shade);
  for(const [x,y,w,h] of cutouts){
    for(const [stroke,weight] of [['#fff',4.5],['#0064db',2.3]]){
      const rect=document.createElementNS(ns,'rect');
      const attrs={x,y,width:w,height:h,stroke,fill:'none','stroke-width':weight,'vector-effect':'non-scaling-stroke'};
      for(const [key,value] of Object.entries(attrs)) rect.setAttribute(key,value);
      svg.append(rect);
    }
  }
}

function openFigure(article){
  if(!full.naturalWidth||typeof viewer.showModal!=='function'){
    window.open($('.paper').href,'_blank','noopener');
    return;
  }
  regions=article?JSON.parse(article.dataset.areas):[];
  detail.textContent=article?article.querySelector('h3').textContent:$('h1').textContent;
  large=Boolean(article)&&innerWidth<=720;
  highlight();
  viewer.showModal();
  layOut();
}
$('#original').addEventListener('click',e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!full.complete)return;
  e.preventDefault();
  openFigure(null);
});
$('#locate').onclick=()=>openFigure(part);
scale.onclick=()=>{large=!large;layOut()};
stage.onclick=e=>{
  const b=stage.getBoundingClientRect();
  const p=[(e.clientX-b.left)*full.naturalWidth/b.width,(e.clientY-b.top)*full.naturalHeight/b.height];
  large=!large;
  layOut(p);
};
window.addEventListener('resize',()=>{if(viewer.open)layOut()});
}
