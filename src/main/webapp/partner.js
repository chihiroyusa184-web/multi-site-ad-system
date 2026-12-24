// 第三方内容站通过允许的来源与广告中心通信，不接触访客编号和浏览历史。
const linkedTime=location.origin==='http://time.localhost:8290';
const linkedTrip=location.origin==='http://trip.localhost:8291';
const publicTime=location.origin==='https://time.xn--4rr70v.site';
const shanghai=location.origin==='https://www.xn--fhqu4y0g6tq9c015c.com';
const publicTrip=shanghai||location.origin==='https://trip.xn--4rr70v.site';
const embedded=window.parent!==window;
const hostWindow=embedded?window.parent:window.opener;
const official=publicTime||publicTrip;
const time=publicTime||linkedTime||(!publicTrip&&!linkedTrip&&new URLSearchParams(location.search).get('channel')==='time');
const local=['trip.localhost','time.localhost'].includes(location.hostname);
const origins=official?['https://xn--4rr70v.site']:linkedTime||linkedTrip?['http://127.0.0.1:8290']:
 local?['http://127.0.0.1:8190','http://localhost:8190']:[location.origin];
let center=origins[0],timer,observer,stamp;
const $=q=>document.querySelector(q);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tell=(type,extra={})=>hostWindow?.postMessage({service:'roam',type,...extra},center);
const notice=t=>{$('#toast').textContent=t;$('#toast').classList.add('on');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('on'),2400)};
async function render(){
 const response=await fetch(official?'site.json':'api/sites/'+(time?'watch-1':'travel-2'));
 if(!response.ok)throw Error('站点暂时无法载入');
 const site=await response.json();
 document.body.classList.add(time?'time':'trip');
 document.title=time?'时计研究所':'山野周刊';
 $('#main').innerHTML=`<header><b>${document.title}</b><span>${time?'TIME JOURNAL':'FIELD NOTES'} / 01</span><button class="btn" id="switch">回到广告中心 ↗</button></header>
 <section class="reading-layout"><div><section class="mast"><img src="${time?'studio/watch-cover.webp':'assets/hero.jpg'}" alt=""><div><span>${time?'腕间细节':'周末行记'}</span><h1>${time?'从一枚表开始':'在山与湖之间'}</h1><p>${esc(site.description)}</p></div></section>
 <div class="stories">${site.articles.map((a,i)=>`<details><summary>0${i+1}　${esc(a.title)}</summary><p>${esc(a.summary)}</p></details>`).join('')}</div></div>
 <div><aside id="slot" class="slot">从广告中心打开本站后，便可体验推荐。</aside><div class="info"><p id="state">未连接广告中心</p><button id="refresh" class="link">更新推荐 ↻</button></div></div></section>`;
 let confirmed=false;
 const direct=()=>{
  confirmed=false;
  const label=time?'探索更多腕表与配饰':'探索更多旅行与户外用品';
  const link=document.createElement('a');
  link.href=center+'/ad-v1/ads.html?q='+encodeURIComponent(site.category);
  link.className='btn primary';link.textContent=label+' ↗';
  const pic=document.createElement('img');pic.alt='';
  pic.src=time?'studio/watch-cover.webp':'assets/hero.jpg';
  $('#slot').className='slot standalone';$('#slot').replaceChildren(pic,link);
  $('#state').textContent='独立浏览中，阅读记录不会发送给广告中心。';
  $('#refresh').textContent='前往跨站体验 ↗';
  $('#refresh').onclick=()=>location.assign(center+'/ad-v1/partners.html');
 };
 if(embedded) {
  $('#switch').textContent=time?'去山野周刊 →':'去时计研究所 →';
  $('#switch').onclick=()=>tell('switch');
 } else $('#switch').onclick=()=>{if(confirmed&&hostWindow&&!hostWindow.closed)hostWindow.focus();else location.href=center+'/ad-v1/partners.html'};
 const connect=()=>{if(!hostWindow||hostWindow.closed){direct();return}
 origins.forEach(o=>hostWindow.postMessage({service:'roam',type:'ready',siteId:site.id},o))};
 $('#refresh').onclick=connect;
 let agreed=false;
 document.querySelectorAll('details').forEach((d,i)=>d.ontoggle=()=>{
  if(!d.open||!confirmed)return;
  if(agreed)tell('read',{articleId:site.articles[i].id});
  else notice('未开启个性化，本次阅读未记录');
 });
 window.onmessage=e=>{
  if(!hostWindow||e.source!==hostWindow||!origins.includes(e.origin)||e.data?.service!=='roam')return;
  center=e.origin;confirmed=true;
  $('#refresh').textContent='更新推荐 ↻';$('#refresh').onclick=connect;
  const {ad,notice:msg,eventId,enabled,personalized}=e.data;
  if(msg){notice(msg);return}
  agreed=!!enabled;
  observer?.disconnect();stamp=eventId;
  $('#state').textContent=enabled?'合作已连接 · 已同意个性化推荐':'合作已连接 · 仅根据站点主题推荐';
  if(!ad){$('#slot').textContent='暂无广告';return}
  $('#slot').className='slot '+(ad.id==='ad-watch'?'watch':'');
  $('#slot').innerHTML=`<div class="slot-top"><b>${personalized?'兴趣推荐':'站点推荐'} · ${esc(ad.category)}</b><small>广告</small></div>
   <a class="slot-link" target="_blank" rel="noopener" href="${center}/ad-v1/ad.html?id=${encodeURIComponent(ad.id)}">
   <div class="slot-pic"><img src="${ad.id==='ad-watch'?'studio/watch-cover.webp':'assets/'+encodeURIComponent(ad.image)}" alt=""></div>
   <div class="slot-foot"><h2>${esc(ad.productName)} ↗</h2></div></a>`;
  $('.slot-link').onclick=()=>tell('clicks',{eventId});
  observer=new IntersectionObserver(([r],obs)=>{if(r.intersectionRatio>=.5&&stamp===eventId){tell('impressions',{eventId});obs.disconnect()}},{threshold:.5});
  observer.observe($('#slot'));
 };
 window.addEventListener('focus',()=>{if(confirmed&&!embedded)connect()});
 if(embedded)new ResizeObserver(()=>tell('height',{height:Math.ceil($('#main').getBoundingClientRect().height)+8})).observe($('#main'));
 connect();
 if(hostWindow&&!embedded)setTimeout(()=>{if(!confirmed)direct()},4500);
}
render().catch(e=>{if(!$('#main').children.length)$('#main').textContent=e.message});
