// View 层所有页面共用的请求、弹窗、兴趣设置和投放组件。
const $ = (s, root=document) => root.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const page = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const main = $('#main'), dialog = $('#dialog');
let profile = {enabled:false,history:[],interests:[],hidden:[]}, sites=[], ads=[];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const html = (strings,...values) => strings.map((s,i)=>s+(i<values.length?esc(values[i]):'')).join('');
const image = obj => obj.id==='ad-watch' ? 'studio/watch-cover.webp' : 'assets/'+encodeURIComponent(obj.image);
const siteURL = id=>'site.html?id='+encodeURIComponent(id);
const adURL = id=>'ad.html?id='+encodeURIComponent(id);
const local = location.origin==='http://127.0.0.1:8190' || location.origin==='http://localhost:8190';
// 双机演示专用入口。地址固定，合作站的网页参数不能指定其他接收者。
const linked = location.origin==='http://127.0.0.1:8290';
const official = location.origin==='https://xn--4rr70v.site';
const icons={
 bookmark:'M6 3h12v18l-6-4-6 4z', next:'m9 6 6 6-6 6', back:'m15 6-6 6 6 6',
 check:'m4 12 5 5L20 6', bars:'M4 20V9m8 11V4m8 16v-7',
 cube:'m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
 more:'M5 12h.1m6.9 0h.1m6.9 0h.1',swap:'M4 8h16l-4-4M20 16H4l4 4',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
};
function ico(id){
 const inner=icons[id]?`<path d="${icons[id]}"/>`:`<use href="assets/icons.svg#${id}"/>`;
 return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}
const linkButton = (url,label,style='primary')=>`<a class="btn ${style}" href="${esc(url)}">${esc(label)}${ico('arrow-right')}</a>`;
const cover = (item,lazy=true) => `<img src="${image(item)}" alt="${esc(item.name||item.productName)}" ${lazy?'loading="lazy"':''}>`;
const title=(label,heading,copy='')=>`<div class="heading"><small>${esc(label)}</small><h1>${esc(heading)}</h1>${copy?html`<p>${copy}</p>`:''}</div>`;
async function api(path,body,method=body?'POST':'GET'){
 const resp=await fetch('api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store',keepalive:path==='clicks'});
 let data;try{data=await resp.json()}catch{throw Error('服务暂时不可用，请稍后刷新重试。')}
 if(!resp.ok) throw Error(data.error||'请求失败，请重试');
 return data;
}
let timer;
function toast(message){const el=$('#toast');el.textContent=message; el.classList.add('on');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('on'),3200)}
function modal(content){
 dialog.innerHTML=`<button class="round close" aria-label="关闭" data-close>${ico('x')}</button>${content}`;
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
dialog.addEventListener('click',e=>{if(e.target===dialog) {const r=dialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
const brand='<a class="brand" href="./"><img src="mark.svg" alt="">漫游 <b>ROAM</b></a>';
function shell(){
 const nav=[['index','发现','./'],['ads','广告图鉴','ads.html'],['partners','合作站','partners.html'],['stats','数据看板','stats.html'],['console','投放工作台','console.html']];
 const active=page==='site'?'index':page==='ad'?'ads':page;
 $('#topbar').innerHTML=`<div class="wrap bar">${brand}<nav>${nav.map(([slug,name,url])=>`<a href="${url}" ${slug===active?'aria-current="page"':''}>${name}</a>`).join('')}</nav>
 <div class="actions"><a class="text-btn" href="saved.html" aria-label="我的收藏" title="我的收藏">${ico('bookmark')}<span>收藏</span></a>
 <button class="prefs" data-prefs>${ico('sliders-horizontal')}兴趣设置<i class="state ${profile.enabled?'on':''}"></i></button></div></div>`;
 $('#foot').innerHTML=`<div class="wrap">${brand}<span>课堂演示 · 广告与交易均为模拟</span><a href="partners.html">跨站体验 ↗</a><button data-prefs>隐私与兴趣设置</button></div>`;
}
function explain(){
 const total=profile.interests.reduce((a,r)=>a+r.score,0);
 const history=profile.history.map(h=>{
  const site=sites.find(s=>s.id===h.siteId),article=site?.articles.find(a=>a.id===h.articleId);
  return html`<li><a href="${siteURL(h.siteId)}">${article?.title||h.category}</a><small>${site?.name} · ${new Date(h.createdAt).toLocaleDateString('zh-CN')}</small></li>`;
 }).join('');
 modal(`<small>INTERESTS</small><h2>兴趣与隐私</h2>
 <p>${profile.enabled?'个性化已开启。最近阅读的内容影响推荐，重复阅读同一篇只算一次。':'当前仅按页面主题推荐。开启后，会根据你在漫游及主动连接的合作站阅读的文章调整广告。'}</p>
 <p>浏览记录和隐藏偏好保留最多 30 天。关闭时清除个人记录，匿名展示与点击汇总保留。收藏只保存在本机。</p>
 ${profile.enabled?`<div class="interests"><h3>兴趣分布</h3>${profile.interests.slice(0,6).map(r=>`<div class="meter">${esc(r.category)}<progress max="${total}" value="${r.score}"></progress><b>${Math.round(100*r.score/total)}%</b></div>`).join('')||'<p>打开主题站，读一篇文章试试。</p>'}
 ${history?`<details><summary>最近阅读 · ${profile.history.length} 篇</summary><ol>${history}</ol></details>`:''}
 ${profile.hidden.length?`<button class="link" data-reset>恢复隐藏的 ${profile.hidden.length} 条广告</button>`:''}</div>`:''}
 <div class="row"><button class="btn ${profile.enabled?'danger':'primary'}" data-consent="${profile.enabled?'disable':'enable'}">${profile.enabled?'关闭并清除记录':'同意并开启'}</button>
 <button class="btn" data-close>${profile.enabled?'完成':'暂不开启'}</button></div>`);
}
let saves=new Set();
try{saves=new Set(JSON.parse(localStorage.getItem('roam.saved')||'[]'))}catch{}
const bookmark = id=>`<button class="round save" data-save="${esc(id)}" aria-label="${saves.has(id)?'取消收藏':'收藏'}" aria-pressed="${saves.has(id)}">${ico('bookmark')}</button>`;
document.addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 try{
  if(b.hasAttribute('data-close'))dialog.close();
  if(b.hasAttribute('data-prefs')){profile=await api('profile');explain()}
  if(b.dataset.consent||b.hasAttribute('data-reset')){
   b.disabled=true;
   if(b.dataset.consent)await api('consent',{action:b.dataset.consent});
   else await api('feedback',{action:'reset'});
   location.reload();
  }
  if(b.dataset.save){
   const id=b.dataset.save,remove=saves.has(id);if(remove)saves.delete(id);else saves.add(id);
   try{localStorage.setItem('roam.saved',JSON.stringify([...saves]))}catch{toast('此浏览器无法保存收藏')}
   b.outerHTML=bookmark(id);if(page==='saved')saved();
   toast(remove?'已取消收藏':'已存入我的收藏');
  }
 }catch(err){b.disabled=false;toast(err.message)}
});
const filters=[
 ['全部','grid',[]],['数码科技','computer',['手表','耳机','数码','摄影','电脑维修']],
 ['旅行户外','mountain',['旅行','户外','汽车养护']],['生活美学','coffee',['图书','咖啡','家居','绿植','园艺服务','活动策划']],
 ['运动穿搭','footprints',['鞋子','健身','运动指导','洗衣护理']],
 ['居家服务','armchair',['家政','开锁','保姆','做饭','搬家','水电维修','家电维修','收纳整理','租房服务']],
 ['学习与成长','book-open',['家教','职业咨询','翻译服务','法律咨询']],
 ['关怀陪伴','sprout',['育儿照护','心理咨询','长者陪伴','宠物照护']]
];
function catalogCard(item){
 const isAd=!!item.productName;
 return `<article class="card"><a href="${isAd?adURL(item.id):siteURL(item.id)}">
 <div class="photo">${cover(item)}<span class="tag">${isAd?'广告 · ':''}${esc(item.category)}${item.id==='ad-watch'?' · 3D':''}</span></div>
 <h3>${esc(isAd?item.title:item.name)} ${ico('arrow-up-right')}</h3><p>${esc(item.description)}</p></a>${bookmark(item.id)}</article>`;
}
function library(isAd=false){
 const source=isAd?ads:sites;
 const host=$('#library');
 host.innerHTML=`<div class="section-head"><h2>${isAd?'全部广告':'探索站点'}<sup id="total"></sup></h2>
 <label class="search">${ico('search')}<input type="search" placeholder="${isAd?'搜索商品、服务或品牌':'搜索站点、文章、商品和服务'}" aria-label="搜索" id="search"></label></div>
 <div class="filters">${filters.map(([name,icon],i)=>`<button data-filter="${i}">${ico(icon)}${name}</button>`).join('')}</div>
 <div class="grid" id="cards"></div><div class="more"></div>`;
 const input=$('#search');input.value=params.get('q')||'';
 let group=filters[Number(params.get('group'))]?Number(params.get('group')):0,limit=12;
 const order=['coffee-2','camera-2','shoes-1','books-2','travel-1','housekeeping-1','audio-1','tutoring-1','watch-1','cooking-1','outdoor-1','pets-1'];
 const score=x=>order.includes(x.id)?order.indexOf(x.id):99;
 const items=isAd?[...source].sort((a,b)=>Number(b.id==='ad-campus-care')-Number(a.id==='ad-campus-care')):[...source].sort((a,b)=>score(a)-score(b));
 function draw(){
  const key=input.value.trim().toLowerCase(), cats=filters[group][2];
  const pool=!isAd&&key ? items.concat(ads) : items;
  const result=pool.filter(i=>(!group||cats.includes(i.category))&&[i.category,i.name,i.title,i.productName,i.description,...(i.articles||[]).map(a=>a.title)].join(' ').toLowerCase().includes(key));
  $('#cards').innerHTML=result.slice(0,limit).map(catalogCard).join('')||'<section class="empty">没有匹配结果。<button class="link" id="clear">清空筛选</button></section>';
  $('#total').textContent=result.length;
  all('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filter==group));
  $('.more').innerHTML=result.length>limit?`<button class="btn" id="more">加载更多 · 还剩 ${result.length-limit} ${ico('plus')}</button>`:'';
  const url=new URL(location.href);
  for(const [k,v] of [['q',input.value],['group',group]])if(v)url.searchParams.set(k,v);else url.searchParams.delete(k);
  history.replaceState(null,'',url);
 }
 host.onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(b.id==='more')limit+=12;
  else if(b.id==='clear'){input.value='';group=0;limit=12}
  else if(b.hasAttribute('data-filter')){group=+b.dataset.filter;limit=12}
  else return;draw();
 };
 input.oninput=()=>{limit=12;draw()};draw();
}
function saved(){
 const list=[...saves].reverse().map(id=>sites.concat(ads).find(i=>i.id===id)).filter(Boolean);
 main.innerHTML=title('SAVED','我的收藏','收藏保存在当前浏览器，可随时取消。')+`<div class="grid">${list.map(catalogCard).join('')||'<div class="empty">还没有收藏。<a class="link" href="./">去发现站点 →</a></div>'}</div>`;
}
function startHero(){
 const slides=[
 ['travel-2','hero.jpg','周末旅行家','去山野，过两天慢生活','沿湖散步，在木屋醒来。把两天的时间留给山与风。'],
 ['coffee-2','coffee-alt.jpg','慢饮手记','把咖啡馆搬进家里','降温、加冰，试试一杯适合午后慢慢喝的冰咖啡。'],
 ['outdoor-1','outdoor.jpg','山野观察','从一晚露营开始','选一块合适的营地，听一整夜林间的声音。']
 ];
 let i=0;
 function draw(){
 const [id,img,name,head,desc]=slides[i];
 $('#feature').innerHTML=`<img src="assets/${img}" alt="" fetchpriority="high">
 <a href="${siteURL(id)}" class="lead"><span class="lead-label"><i></i>编辑精选<span>/</span>${name}</span><div><h1>${head}</h1><p>${desc}</p><span class="go">进入站点 ${ico('arrow-up-right')}</span></div></a>
 <div class="pages"><span>0${i+1} <em>/ 0${slides.length}</em></span>
 <button class="round" id="prev" aria-label="上一张">${ico('back')}</button><button class="round" id="next" aria-label="下一张">${ico('next')}</button></div>`;
 $('#prev').onclick=()=>{i=(i+slides.length-1)%slides.length;draw()};
 $('#next').onclick=()=>{i=(i+1)%slides.length;draw()};
 }draw();
}
function home(){
 main.innerHTML=`<section class="hero"><article id="feature"></article><aside id="slot" aria-label="推荐广告"></aside></section>
 <section id="library"></section><section class="banner"><div><small>CONNECTED SITES</small><h2>去另一家网站，看看推荐会怎样变。</h2></div>${linkButton('partners.html','体验跨站推荐')}</section>`;
 startHero();library();slot('home').then(scheduleCampusPopup);
}
function impressionEvent(siteId,adId){return {siteId,adId,eventId:crypto.randomUUID()}}
function destinationURL(ad){
 if(!ad?.landingUrl)return '';
 try{
  const u=new URL(ad.landingUrl);
  if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;
 }catch{}
 return '';
}
const externalAttrs=url=>`href="${esc(url)}" target="_blank" rel="noopener noreferrer sponsored"`;
// 首页自动展示一次，详情页允许手动预览。预览不参与曝光和点击统计。
function showCampusPopup(ad,preview=false){
 const url=destinationURL(ad);
 if(!url||$('dialog[open]'))return;
 const popup=document.createElement('dialog');
 popup.id='campus-spot';
 popup.setAttribute('aria-labelledby','campus-title');
 popup.innerHTML=`
  <div class="campus-art">${cover(ad,false)}
   <span>${preview?'广告预览':'广告'}</span>
   <button class="round close" aria-label="关闭广告" autofocus>${ico('x')}</button>
  </div>
  <div class="campus-body">
   <strong>${esc(ad.productName)}</strong>
   <h2 id="campus-title">校园设施坏了，找谁修？</h2>
   <p>教室灯不亮，水龙头漏水？试试在线报修，看看后勤怎么接单。</p>
   <div class="campus-actions">
    <button class="btn" data-skip>暂不查看</button>
    <a class="btn primary" ${externalAttrs(url)}>前往修好 ${ico('arrow-up-right')}</a>
   </div>
   <small>课程模拟 · 将打开 www.cqhisbigsb.cn</small>
  </div>`;
 document.body.append(popup);
 const link=$('a',popup);
 const close=()=>popup.close();
 $('.close',popup).onclick=close;
 $('[data-skip]',popup).onclick=close;
 popup.onclick=e=>{if(e.target===popup)close()};
 let view;
 popup.onclose=()=>{view?.disconnect();popup.remove()};
 popup.showModal();
 if(!preview)view=observeAd(popup,link,impressionEvent('home',ad.id));
 link.addEventListener('click',close);
}
function scheduleCampusPopup(){
 const ad=ads.find(a=>a.id==='ad-campus-care');
 if(!destinationURL(ad)||profile.hidden.includes(ad.id))return;
 const key='roam.popup.'+ad.id;
 const timer=setTimeout(()=>{
  // 不打断正在搜索、调整偏好或已切到其他标签页的访客。
  if(document.hidden||$('dialog[open]')||$('#search').value||document.activeElement?.matches('input,textarea,select'))return;
  if($('#slot').dataset.adId===ad.id)return;
  try{
   if(sessionStorage.getItem(key))return;
   sessionStorage.setItem(key,'shown');
  }catch{return}
  showCampusPopup(ad);
 },4000);
 window.addEventListener('pagehide',()=>clearTimeout(timer),{once:true});
}
function observeAd(box,link,event){
 const report=path=>api(path,event).catch(()=>toast('统计暂时不可用'));
 link.addEventListener('click',()=>report('clicks'));
 link.addEventListener('auxclick',e=>{if(e.button===1)report('clicks')});
 const view=new IntersectionObserver(([entry],obs)=>{
  if(entry.intersectionRatio>=.5&&box.isConnected){obs.disconnect();report('impressions')}
 },{threshold:.5});
 view.observe(box);
 return view;
}
let observer, serial=0;
async function slot(siteId,exclude=''){
 const box=$('#slot'),tick=++serial;
 observer?.disconnect();
 try{
 const {ad,reason,personalized}=await api('recommend?'+new URLSearchParams({siteId,exclude}));
 if(tick!==serial)return;
 box.dataset.adId=ad?.id||'';
 if(!ad){box.innerHTML=`<div class="empty">暂无推荐。<button class="link" data-prefs>调整偏好</button></div>`;return}
 const event=impressionEvent(siteId,ad.id),is3d=ad.id==='ad-watch';
 const url=destinationURL(ad);
 box.className='slot '+(is3d?'watch':'');
 box.innerHTML=`<div class="slot-top"><span>${ico('sparkles')} ${personalized?'为你推荐':'精选推荐'}<small>广告</small></span>
 <button id="swap" aria-label="换一条广告" title="换一条广告">${ico('swap')}换一换</button></div>
 <a class="slot-link" ${url?externalAttrs(url):`href="${adURL(ad.id)}"`}><div class="slot-pic">${cover(ad,false)}</div>
 <div class="slot-foot"><div>${is3d?`<small>${ico('cube')} 3D 互动展示</small>`:html`<small>${ad.category}</small>`}
 <h2>${esc(ad.productName)}</h2></div><span class="round">${ico('arrow-up-right')}</span></div></a>
 <button id="reason">为什么推荐？</button>`;
 $('#swap').onclick=()=>slot(siteId,ad.id);
 $('#reason').onclick=()=>{
  modal(`<small>AD PREFERENCES</small><h2>为什么推荐？</h2><p>${esc(reason)}。${siteId==='home'&&!personalized?'首页默认展示编辑精选广告。':''}</p>
  ${personalized?'<p>推荐依据最近 20 篇不同文章。越近的阅读分数越高，同一篇重复阅读不叠加。</p>':''}
  <div class="row"><button class="btn primary" data-prefs>${profile.enabled?'查看兴趣与阅读记录':'开启个性化'}</button>
  <button class="btn" id="hide">${profile.enabled?'不感兴趣':'换一条看看'}</button></div>`);
  $('#hide').onclick=async()=>{try{if(profile.enabled)await api('feedback',{adId:ad.id,action:'hide'});dialog.close();await slot(siteId,ad.id)}catch(e){toast(e.message)}};
 };
 observer=observeAd(box,$('.slot-link',box),event);
 }catch(e){box.innerHTML=html`<p>${e.message}</p>`}
}

function crumbs(label,name){return `<div class="crumb"><a href="${page==='ad'?'ads.html':'./'}">${ico('arrow-left')} ${label}</a><span>/</span>${esc(name)}</div>`}
function section(label,items){return `<section class="related"><div class="section-head"><h2>${esc(label)}</h2></div><div class="grid">${items.map(catalogCard).join('')}</div></section>`}
function selectOthers(list,current){
 const rest=list.filter(i=>i.id!==current.id);
 const same=rest.find(i=>i.category===current.category);
 const result=same?[same]:[],offset=list.findIndex(i=>i.id===current.id);
 for(let i=0;i<rest.length&&result.length<4;i++){
  const item=rest[(i*7+offset+rest.length)%rest.length];
  if(!result.some(r=>r.category===item.category)&&!profile.hidden.includes(item.id))result.push(item);
 }
 return result;
}
function sitePage(){
 const site=sites.find(s=>s.id===params.get('id'));
 if(!site)throw Error('没有找到这个站点。');
 const group=filters.findIndex(f=>f[2].includes(site.category));
 const kind=group===1?'tech':group===2?'travel':group>=5?'service':group===3?'book':'sport';
 const photo=site.id==='travel-2'?'assets/hero.jpg':image(site);
 main.innerHTML=crumbs('发现',site.name)+`<div class="reading-layout ${kind}"><div>
 <section class="mast"><img src="${photo}" alt=""><div>${bookmark(site.id)}<span>${esc(site.category)} / ${({tech:'TECH LAB',travel:'OUTSIDE',service:'LOCAL LIFE',book:'JOURNAL',sport:'MOTION'})[kind]}</span>
 <h1>${esc(site.name)}</h1><p>${esc(site.description)}</p></div></section>
 <div class="read-head"><h2>${kind==='service'?'实用指南':'站内精选'}</h2><span>${site.articles.length} 篇</span></div>
 <div class="stories">${site.articles.map((a,i)=>`<button data-read="${i}"><span>0${i+1}</span><div><h3>${esc(a.title)}</h3><p>${esc(a.summary)}</p></div>${ico('arrow-up-right')}</button>`).join('')}</div>
 </div><div class="side"><aside id="slot" aria-label="推荐广告"></aside>
 <div class="info"><b>${profile.enabled?'个性化已开启':'按站点主题推荐'}</b><p>${profile.enabled?'阅读后，右侧的推荐会根据近期兴趣更新。':'开启后，你在本站的阅读也能影响其他站点的推荐。'}</p><button class="link" data-prefs>${profile.enabled?'查看我的兴趣':'设置个性化'} →</button></div>
 </div></div>${section('去其他站点逛逛',selectOthers(sites,site))}`;
 slot(site.id);
 all('[data-read]').forEach(b=>b.onclick=async()=>{
  const i=Number(b.dataset.read),a=site.articles[i];
  modal(`<small>${esc(site.name)} &nbsp;/&nbsp; 0${i+1}</small><h2>${esc(a.title)}</h2>
  <p class="body-copy">${esc(a.summary)}</p>
  <div class="read-note">${profile.enabled?'已开启个性化，阅读将用于更新推荐。':'当前未记录阅读。<button class="link" data-prefs>兴趣设置</button>'}</div>
  <div class="row"><button class="btn primary" data-close>返回站点</button>
  <button class="btn" id="next-article">下一篇 ${ico('next')}</button></div>`);
  $('#next-article').onclick=()=>all('[data-read]')[(i+1)%site.articles.length].click();
  if(profile.enabled){
   try{await api('behavior',{siteId:site.id,articleId:a.id});await slot(site.id)}
   catch(e){toast(e.message)}
  }
 });
}
async function adPage(){
 const ad=ads.find(a=>a.id===params.get('id'));if(!ad)throw Error('这条广告暂不可用。');
 const match=sites.find(s=>s.category===ad.category);
 const watch=ad.id==='ad-watch',url=destinationURL(ad);
 const destination=url?`<a class="btn primary" ${externalAttrs(url)}>前往${esc(ad.provider||new URL(url).hostname)} ↗</a>`:'';
 main.innerHTML=crumbs('广告图鉴',ad.productName)+`<section class="detail">
 <div class="product ${watch?'studio':''}" id="product">${cover(ad,false)}</div>
 <div class="detail-copy"><small>推广展示 &nbsp; / &nbsp; ${esc(ad.category)}${watch?' &nbsp; / &nbsp; 3D':''}</small>
 <h1>${esc(ad.productName)}</h1><h3>${esc(ad.title)}</h3><p>${esc(ad.description)}</p>
 <div class="row">${destination||linkButton(siteURL(match.id),'探索'+ad.category+'主题站')}${ad.id==='ad-campus-care'&&url?'<button class="btn" id="preview-campus">预览弹窗</button>':''}${bookmark(ad.id)}</div>
 <p class="muted">${destination?'将在新标签页打开 '+esc(new URL(url).hostname):'课程模拟广告，不提供真实交易。'}</p></div></section>${section('你可能还喜欢',selectOthers(ads,ad))}`;
 if($('#preview-campus'))$('#preview-campus').onclick=()=>showCampusPopup(ad,true);
 if(watch)try{
   const {mountWatch}=await import('./studio/watch.js');mountWatch($('#product'));
 }catch{ $('#product').innerHTML=cover(ad,false);toast('当前设备使用静态预览') }
}
function money(n){return '¥'+Number(n).toLocaleString('zh-CN')}
const ctr=(c,i)=>i?(100*c/i).toFixed(1)+'%':'—';
const totals=rows=>rows.reduce((r,x)=>({clicks:r.clicks+x.clicks,impressions:r.impressions+x.impressions}),{clicks:0,impressions:0});
const metrics=data=>`<div class="metrics">${data.map(([label,value])=>html`<div><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>`;
async function stats(){
 const {stats:rows,daily}=await api('stats');
 const {clicks,impressions}=totals(rows);
 const ceiling=Math.max(1,...daily.flatMap(d=>[d.impressions,d.clicks]));
 const mapped=rows.map(r=>({...r,site:r.siteId==='home'?'漫游首页':sites.find(s=>s.id===r.siteId)?.name||r.siteId,ad:ads.find(a=>a.id===r.adId)}));
 main.innerHTML=`<section class="row split">${title('ANALYTICS','投放数据','汇总全部站点的实际展示与点击。')}<button id="refresh" class="btn">${ico('rotate-cw')}刷新数据</button></section>`+
 metrics([['累计曝光',impressions],['累计点击',clicks],['点击率',ctr(clicks,impressions)],['今日曝光',daily.at(-1).impressions]])+
 `<section class="dash"><div class="panel"><div class="row split"><h3>近七日趋势</h3><span class="legend">● 曝光　<b>● 点击</b></span></div>
 <div class="chart">${daily.map(d=>`<div><span>${d.impressions} / ${d.clicks}</span><div class="bars"><i style="height:${d.impressions*100/ceiling}%"></i><i style="height:${d.clicks*100/ceiling}%"></i></div><small>${d.date.slice(5)}</small></div>`).join('')}</div>
 <p class="muted">按北京时间统计。每日数据从升级当日开始累计。</p></div>
 <div class="panel"><h3>广告点击排行</h3><div class="rank">${ads.map(a=>({...a,...totals(mapped.filter(r=>r.adId===a.id))})).filter(a=>a.clicks).sort((a,b)=>b.clicks-a.clicks).slice(0,4).map((a,i)=>`<a href="${adURL(a.id)}"><b>0${i+1}</b>${cover(a)}${esc(a.productName)}<strong>${a.clicks}</strong></a>`).join('')||'<p>点击推荐位的广告后，刷新查看排行。</p>'}</div></div></section>
 <div class="panel"><div class="row split"><h3>站点投放明细</h3><label class="search">${ico('search')}<input type="search" placeholder="筛选站点或广告" aria-label="筛选站点或广告"></label></div>
 <div class="table-wrap"><table><thead><tr><th>站点</th><th>广告</th><th>曝光</th><th>点击</th><th>点击率</th></tr></thead><tbody></tbody></table></div></div>`;
 const draw=()=>{const term=$('input').value.toLowerCase().trim();
 $('tbody').innerHTML=mapped.filter(r=>(r.site+(r.ad?.productName||r.adId)+(r.ad?.category||'')).toLowerCase().includes(term)).sort((a,b)=>b.impressions-a.impressions).map(r=>html`<tr><td>${r.site}</td><td><a href="${adURL(r.adId)}">${r.ad?.productName||r.adId}</a></td><td>${r.impressions}</td><td>${r.clicks}</td><td>${ctr(r.clicks,r.impressions)}</td></tr>`).join('')||'<tr><td colspan="5">暂无匹配数据</td></tr>'};
 $('input').oninput=draw;draw();$('#refresh').onclick=()=>location.reload();
}
async function desk(){
 const {role,demo,readOnly,campaigns}=await api('console');
 const admin=role==='admin',guest=role==='guest';
 const labels={pending:'待审核',active:'投放中',rejected:'已驳回',paused:'已暂停',exhausted:'预算用尽'};
 const control=(action,label,style='')=>html`<button class="btn ${style}" data-action="${action}">${label}</button>`;
 function row(c){
 const actions=admin?({pending:control('approve','通过','primary')+control('reject','驳回'),active:control('pause','暂停'),paused:control('resume','恢复')}[c.status]||''):'';
 return `<section class="campaign" data-id="${esc(c.id)}">${cover(c)}
 <div><small>${esc(c.category)} · ${new Date(c.createdAt).toLocaleString('zh-CN')}</small><h3>${esc(c.productName)}</h3>
 <b>${esc(c.title)}</b><p>${esc(c.description)}</p></div>
 <div><span class="badge ${esc(c.status)}">${labels[c.status]}</span><b class="balance">余额 ${money(c.budget-c.spent)}</b><p>已花 ${money(c.spent)} / ${money(c.budget)}</p>
 <progress max="${c.budget}" value="${c.spent}"></progress><p>曝光 ${c.impressions} · 点击 ${c.clicks}</p><button data-bill="${esc(c.id)}" class="link">扣费明细</button></div>
 <div class="row">${actions}${c.status==='active'?linkButton(siteURL(sites.find(s=>s.category===c.category).id),'看投放',''):''}</div></section>`;
 }
 const roles=`<div class="panels">${['advertiser','admin'].map((r,i)=>`<section class="panel"><small>0${i+1} / ${i?'ADMIN':'ADVERTISER'}</small>
 <h2>${i?'平台管理员':'广告商'}</h2><p>${i?'审核广告内容，决定通过、驳回、暂停或恢复。':'设置目标兴趣、图片和预算，跟踪展示、点击与花费。'}</p>
 <form data-role="${r}">${!demo&&!readOnly?'<input name="password" type="password" required autocomplete="current-password" placeholder="输入对应角色口令" aria-label="角色口令">':''}
 <button class="btn primary" ${readOnly?'disabled':''}>${readOnly?'仅可本机演示':'进入'+(i?'管理后台':'广告商后台')} ${ico('arrow-right')}</button></form></section>`).join('')}</div>`;
 main.innerHTML=`<div class="row split">${title('CAMPAIGNS',guest?'投放工作台':admin?'平台管理员':'广告商工作台',readOnly?'此服务器未开放后台操作。可在 IDEA 本机版体验审核流程。':(demo?'本机角色演示 · ':'')+'每次有效点击模拟扣费 1 元，预算用尽后自动停止。')}
 ${guest?'':`<div class="row"><button class="btn" id="logout">切换身份</button><button class="btn" id="reload">刷新</button>
 ${admin?'':'<button id="new" class="btn primary">＋ 新建投放</button>'}</div>`}</div>
 ${guest?roles:metrics([['全部计划',campaigns.length],['待审核',campaigns.filter(c=>c.status==='pending').length],['投放中',campaigns.filter(c=>c.status==='active').length],['累计模拟花费',money(campaigns.reduce((sum,c)=>sum+c.spent,0))]])+
 `<div class="panel"><h3>投放计划</h3>${campaigns.map(row).join('')||'<p class="empty">还没有投放计划。使用广告商身份新建一条广告。</p>'}</div>`}`;
 all('[data-role]').forEach(f=>f.onsubmit=e=>{e.preventDefault();perform(e.submitter,'session',{role:f.dataset.role,password:new FormData(f).get('password')||''})});
 if(!guest){
 all('[data-bill]').forEach(b=>b.onclick=async()=>{
  try{
   const {charges}=await api('charges/'+b.dataset.bill);
   modal(`<small>模拟扣费 · 最近 50 笔</small><h2>扣费明细</h2><p>曝光免费，每次有效点击扣 1 元。</p>
    ${charges.length?`<table><thead><tr><th>时间 / 站点</th><th>扣费</th><th>余额</th></tr></thead><tbody>${charges.map(c=>html`<tr><td>${new Date(c.chargedAt).toLocaleString('zh-CN')}<br>${sites.find(s=>s.id===c.siteId)?.name||'漫游首页'}</td><td>−${money(c.amount)}</td><td>${money(c.balance)}</td></tr>`).join('')}</tbody></table>`:'<p>还没有扣费记录。</p>'}`);
  }catch(e){toast(e.message)}
 });
 $('#logout').onclick=e=>perform(e.currentTarget,'session',null,'DELETE');$('#reload').onclick=()=>desk().catch(e=>toast(e.message));
 if(!admin)$('#new').onclick=createForm;
 all('[data-action]').forEach(b=>b.onclick=()=>perform(b,'campaigns/'+b.closest('[data-id]').dataset.id,{action:b.dataset.action}));
 }
 async function perform(b,path,body,method){
  b.disabled=true;
  try{await api(path,body,method);dialog.close();await desk();if(path==='campaigns')toast('已提交审核，切换到管理员可审核。')}
  catch(e){if(dialog.open){let err=$('.form-error',dialog);if(!err){err=document.createElement('p');err.className='form-error';dialog.append(err)}err.textContent=e.message}
  else toast(e.message);b.disabled=false}
 }
 function createForm(){
 const cats=[...new Set(sites.map(s=>s.category))];
 modal(`<small>NEW CAMPAIGN</small><div class="row split"><h2>新建投放</h2><button type="button" class="link" id="example">填入示例</button></div><form id="draft">
 <label>商品或服务名称<input name="productName" placeholder="例如，松间机械表" required maxlength="60"></label>
 <label>广告标题<input name="title" placeholder="用一句话介绍它" required maxlength="60"></label>
 <label>详情介绍<textarea name="description" required maxlength="300" rows="3"></textarea></label>
 <div class="pair"><label>目标兴趣<select name="category">${cats.map(c=>html`<option>${c}</option>`).join('')}</select></label>
 <label>模拟预算（元）<input name="budget" type="number" min="1" max="1000000" value="10" required></label></div>
 <label>选择素材</label><div id="pictures"></div><div class="row"><button class="btn primary">提交审核</button><button type="button" data-close class="btn">取消</button></div></form>`);
 const f=$('#draft');
 function pics(){
 const list=[...new Set(sites.concat(ads).filter(a=>a.category===f.elements.category.value).map(a=>a.image))];
 $('#pictures').innerHTML=list.map((img,i)=>`<label><input type="radio" name="image" aria-label="素材 ${i+1}" value="${esc(img)}" ${i===0?'checked':''}><img src="assets/${encodeURIComponent(img)}" alt=""></label>`).join('');
 }
 f.elements.category.onchange=pics;pics();
 $('#example').onclick=()=>{
  Object.entries({productName:'森林时光腕表',title:'新学期，准时出发',description:'清晰的时标与轻便表带，陪你从早课走到晚自习。',category:'手表',budget:10})
    .forEach(([key,value])=>f.elements[key].value=value);
  pics();
 };
 f.onsubmit=e=>{e.preventDefault();perform(e.submitter,'campaigns',Object.fromEntries(new FormData(f)))};
 }
}

// 合作站不共享 Cookie。仅广告中心窗口向主动打开的合作站传递一条可见素材。
const partners=[
 {slug:'time',id:'watch-1',name:'时计研究所',topic:'手表'},
 {slug:'trip',id:'travel-2',name:'山野周刊',topic:'旅行'}
];
function partnerHub(){
 if(official || (local && params.has('network'))) {
  return import('./network.js?v=2.3').then(({start})=>start({main,api,profile,partners,esc,ico}));
 }
 const openers=new Map();
 const origin=p=>official?'https://'+p.slug+'.xn--4rr70v.site':linked?(p.slug==='time'?'http://time.localhost:8290':'http://trip.localhost:8291'):local?'http://'+p.slug+'.localhost:8190':location.origin;
 const hint=official?'打开站点后请保留本页。阅读兴趣仅在你同意后参与跨站推荐。':linked?'双服务器演示 · A 提供广告中心和时计研究所，B 提供山野周刊。请保留此窗口。':
   local?'两个不同主机名，共用一个广告中心。请保留本页，分别打开两个站点。':'打开一个频道，阅读文章后再到另一个频道查看推荐。';
 main.innerHTML=title('PARTNER NETWORK','合作站体验',hint)+
 `<div class="steps"><b>${profile.enabled?'已开启个性化':'当前按页面主题推荐'}</b>
 <span>${profile.enabled?'在时计研究所读两篇文章，再去山野周刊查看广告。':'同意记录后，从一个站点阅读的兴趣可以影响另一个站点。'}</span>
 <button data-prefs class="btn">兴趣设置</button></div><div class="panels">${partners.map(p=>`<article class="panel partner">
 <img src="${p.slug==='time'?'studio/watch-cover.webp':'assets/hero.jpg'}" alt=""><small>${linked?(p.slug==='time'?'服务器 A · ':'服务器 B · '):''}${official?p.slug+'.广告.site':local||linked?new URL(origin(p)).host:p.topic}</small><h2>${p.name}</h2>
 <button class="btn primary" data-partner="${p.slug}">打开站点 ${ico('arrow-up-right')}</button></article>`).join('')}</div>
 <section class="panel feed"><h3>本次协作记录</h3><ol id="feed"><li>等待打开合作站…</li></ol></section>`;
 const log=str=>{const li=document.createElement('li');li.textContent=new Date().toLocaleTimeString()+'　'+str;$('#feed').prepend(li)};
 all('[data-partner]').forEach(b=>b.onclick=()=>{
  const p=partners.find(x=>x.slug===b.dataset.partner);
  const w=window.open(official?origin(p)+'/':origin(p)+location.pathname.replace(/partners\.html$/,'')+'partner.html?channel='+p.slug,'_blank');
  if(!w){toast('请允许打开合作站窗口');return}
  for(const key of openers.keys())if(key.closed)openers.delete(key);
  const rec={p,w};openers.set(w,rec);
  if(linked||official)rec.waiting=setTimeout(()=>log(p.name+' · 未收到连接确认，请重新打开合作站。'),9000);
 });
 window.addEventListener('message',async e=>{
  const rec=openers.get(e.source);
  if(!rec||e.origin!==origin(rec.p)||e.data?.service!=='roam')return;
  if(rec.waiting){clearTimeout(rec.waiting);rec.waiting=null;log(rec.p.name+' · 已连接 '+e.origin)}
  const {p,w}=rec,siteId=p.id;
  const send=payload=>w.postMessage({service:'roam',...payload},origin(p));
  const note=text=>log(p.name+' · '+text);
  try{
   const consent=(await api('consent')).enabled;
   const action=e.data.type;
   if(action==='read'){
    if(!consent){send({notice:'未开启个性化，本次阅读未记录'});return}
    await api('behavior',{siteId,articleId:e.data.articleId});
    note('已更新阅读兴趣');
   }else if(action==='impressions'||action==='clicks'){
    if(rec.event?.eventId===e.data.eventId){
      await api(action,rec.event);note(action==='clicks'?'点击广告':'展示广告');
    }return;
   }else if(action!=='ready')return;
   const result=await api('recommend?siteId='+siteId);
   const ad=result.ad;
   rec.event=ad?impressionEvent(siteId,ad.id):null;
   const artwork=linked&&ad?.id==='ad-campus-care'?'plumbing.jpg':ad?.image;
   send({ad:ad?{id:ad.id,productName:ad.productName,image:artwork,category:ad.category}:null,personalized:result.personalized,enabled:consent,eventId:rec.event?.eventId});
   note((result.personalized?'兴趣推荐':'主题推荐')+' · '+(ad?.category||'暂无素材'));
  }catch(err){send({notice:err.message})}
 });
}
async function init(){
 try{
  const [catalog,offers,p]=await Promise.all([api('sites'),api('ads'),api('profile')]);
  sites=catalog.sites;ads=offers.ads;profile=p;shell();
  const routes={index:home,site:sitePage,ads:()=>{main.innerHTML=title('COLLECTION','广告图鉴','随意逛逛商品与生活服务。图鉴中的浏览不产生广告费用。')+'<section id="library"></section>';library(true)},ad:adPage,stats,console:desk,saved,partners:partnerHub};
  await routes[page]();
 }catch(e){shell();main.innerHTML=`<div class="empty">${esc(e.message)} <a class="link" href="./">回到首页</a></div>`}
}
window.addEventListener('pageshow',e=>{if(e.persisted&&page!=='partners')location.reload()});
// 工作台从其他标签页回到前台时读取最新余额，不打断正在填写的表单。
document.addEventListener('visibilitychange',()=>{
 if(page==='console'&&!document.hidden&&!dialog.open&&$('#logout'))desk().catch(e=>toast(e.message));
});
init();
