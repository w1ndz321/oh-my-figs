const $=s=>document.querySelector(s);
const intro=$('#intro'), content=$('#content'), viewer=$('#viewer');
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
