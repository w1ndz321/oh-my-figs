const $=s=>document.querySelector(s);

function initComponentSearch(){
  const results=$('[data-component-results]');
  if(!results)return;
  const form=$('.component-search'), input=$('#component-query');
  const clear=$('#component-clear'), status=$('.search-status');
  const empty=$('[data-no-results]'), emptyClear=$('[data-no-results-clear]');
  if(!input || !clear || !status || !empty)return;
  const cards=[...results.querySelectorAll('.result')];
  const total=cards.length;
  const synonyms=new Map([['统一','标准化'],['汇总','标准化'],['只读权限','只读'],['图形','图表']]);
  const stopPhrases=new Set(['一个','这一','其中','可以','能够','有关','关于','请找','请问','哪个','什么','如何','表示','说明','展示','图中','里面','需要','用于','以及','然后','看到','想找','的部件','这个部件']);
  const tokenPattern=/[a-z0-9]+(?:[._/-][a-z0-9]+)*|[\u3400-\u9fff]+/gi;
  const normalise=value=>String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ').trim();
  const addWordTokens=(raw,output)=>{
    const compact=raw.replaceAll(',','');
    output.push(compact);
    if(compact!==raw)output.push(raw);
    if(/^\d+(?:[.,]\d+)?%?$/.test(raw))return;
    for(const part of raw.split(/[._/-]/))if(part && part!==raw)output.push(part);
  };
  const addCjkTokens=(raw,output)=>{
    if(raw.length<=4)output.push(raw);
    for(let index=0;index<raw.length-1;index++)output.push(raw.slice(index,index+2));
  };
  const tokens=value=>{
    const output=[];
    for(const match of normalise(value).matchAll(tokenPattern)){
      const raw=match[0];
      if(raw.charCodeAt(0)<128)addWordTokens(raw,output);
      else addCjkTokens(raw,output);
    }
    return output;
  };
  const queryTokens=value=>[...new Set(tokens(value).map(token=>synonyms.get(token)||token).filter(token=>!stopPhrases.has(token)))];
  const compact=value=>normalise(value).replace(/[^a-z0-9\u3400-\u9fff%]+/g,'');
  const orderedSpan=(wanted,document)=>{
    const distinct=new Set(wanted), positions=[];
    document.forEach((token,index)=>{if(distinct.has(token))positions.push(index)});
    let best=document.length+1;
    for(const start of positions){
      const found=new Set([document[start]]);
      let end=start;
      for(let index=start+1;index<Math.min(document.length,start+Math.max(10,wanted.length*4));index++){
        if(distinct.has(document[index])){
          found.add(document[index]);
          end=index;
          if(found.size===distinct.size){best=Math.min(best,end-start+1);break;}
        }
      }
    }
    return best===document.length+1?null:best;
  };
  const documents=cards.map(card=>({card,title:card.dataset.title||'',group:card.dataset.group||'',tokens:tokens(card.dataset.search||'')}));
  const frequencies=new Map();
  for(const document of documents)for(const token of new Set(document.tokens))frequencies.set(token,(frequencies.get(token)||0)+1);
  const idf=token=>Math.log((total+1)/((frequencies.get(token)||0)+1))+1;
  function score(query,document){
    const wanted=queryTokens(query);
    if(!wanted.length)return null;
    const available=new Set(document.tokens);
    const matched=wanted.filter(token=>available.has(token));
    if(!matched.length)return null;
    const totalWeight=wanted.reduce((sum,token)=>sum+idf(token),0);
    const matchedWeight=matched.reduce((sum,token)=>sum+idf(token),0);
    const coverage=matchedWeight/totalWeight;
    const queryCompact=compact(query);
    const phrase=Boolean(queryCompact) && compact(document.card.dataset.search||'').includes(queryCompact);
    const titlePhrase=Boolean(queryCompact) && compact(document.title).includes(queryCompact);
    const rare=matched.some(token=>(frequencies.get(token)||0)<=Math.max(6,Math.floor(total/8)));
    const span=orderedSpan(wanted,document.tokens);
    const close=span!==null && span<=Math.max(5,wanted.length*2);
    const groupTokens=new Set(queryTokens(document.group));
    const groupMatch=wanted.some(token=>groupTokens.has(token));
    if(!phrase && !titlePhrase && !rare)return null;
    if(coverage<.24 && !titlePhrase && !phrase)return null;
    let value=matchedWeight;
    if(titlePhrase)value+=2.6;
    if(phrase)value+=1.5;
    if(close)value+=.55;
    if(groupMatch)value+=.35;
    value+=coverage;
    if(span!==null)value+=.2/Math.max(1,span);
    return value;
  }
  function apply(value, updateUrl, syncInput=false){
    const query=value.trim();
    const ranked=[];
    for(const document of documents){
      const scoreValue=score(query,document);
      if(scoreValue!==null)ranked.push({document,value:scoreValue});
    }
    ranked.sort((left,right)=>right.value-left.value || cards.indexOf(left.document.card)-cards.indexOf(right.document.card));
    const visible=new Set(ranked.map(item=>item.document.card));
    const ordered=query ? ranked.map(item=>item.document.card) : cards;
    for(const card of ordered){card.hidden=query && !visible.has(card);results.append(card)}
    if(query)for(const card of cards)if(!visible.has(card)){card.hidden=true;results.append(card)}
    if(syncInput && input.value!==value)input.value=value;
    clear.disabled=!query;
    empty.hidden=ranked.length!==0;
    status.textContent=query
      ? `找到 ${ranked.length} 个部件，按相关性排序（共 ${total} 个）`
      : `显示全部 ${total} 个部件`;
    if(updateUrl){
      const url=new URL(location.href);
      if(query)url.searchParams.set('q',query);
      else url.searchParams.delete('q');
      history.replaceState(history.state,'',url);
    }
  }
  const initial=new URL(location.href).searchParams.get('q')||'';
  input.addEventListener('input',event=>{
    if(event.isComposing)return;
    apply(input.value,true);
  });
  input.addEventListener('compositionend',()=>apply(input.value,true));
  form?.addEventListener('submit',event=>{
    event.preventDefault();
    apply(input.value,true);
  });
  clear?.addEventListener('click',()=>{
    apply('',true,true);
    input.focus();
  });
  emptyClear?.addEventListener('click',()=>{
    apply('',true,true);
    input.focus();
  });
  window.addEventListener('popstate',()=>apply(new URL(location.href).searchParams.get('q')||'',false,true));
  for(const image of results.querySelectorAll('img')){
    image.addEventListener('error',()=>{
      image.hidden=true;
      image.closest('.result-image')?.classList.add('missing');
    },{once:true});
  }
  apply(initial,false,true);
  if(initial)document.getElementById('component-index')?.scrollIntoView({block:'start'});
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
