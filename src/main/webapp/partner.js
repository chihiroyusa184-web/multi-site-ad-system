// 第三方内容站通过允许的来源与广告中心通信，不接触访客编号和浏览历史。
const time=new URLSearchParams(location.search).get('channel')==='time';
const local=['trip.localhost','time.localhost'].includes(location.hostname);
const origins=local?['http://127.0.0.1:8190','http://localhost:8190']:[location.origin];
let center=origins[0],timer,observer,stamp;
const $=q=>document.querySelector(q);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tell=(type,extra={})=>window.opener?.postMessage({service:'roam',type,...extra},center);
const notice=t=>{$('#toast').textContent=t;$('#toast').classList.add('on');clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('on'),2400)};
async function render(){
 const response=await fetch('api/sites/'+(time?'watch-1':'travel-2'));
 if(!response.ok)throw Error('站点暂时无法载入');
 const site=await response.json();
 document.body.classList.add(time?'time':'trip');
 document.title=time?'时计研究所':'山野周刊';
 $('#main').innerHTML=`<header><b>${document.title}</b><span>${time?'TIME JOURNAL':'FIELD NOTES'} / 01</span><button class="btn" id="switch">回到广告中心 ↗</button></header>
 <section class="reading-layout"><div><section class="mast"><img src="${time?'studio/watch-cover.webp':'assets/hero.jpg'}" alt=""><div><span>${time?'腕间细节':'周末行记'}</span><h1>${time?'从一枚表开始':'在山与湖之间'}</h1><p>${esc(site.description)}</p></div></section>
 <div class="stories">${site.articles.map((a,i)=>`<details><summary>0${i+1}　${esc(a.title)}</summary><p>${esc(a.summary)}</p></details>`).join('')}</div></div>
 <div><aside id="slot" class="slot">从广告中心打开本站后，便可体验推荐。</aside><div class="info"><p id="state">未连接广告中心</p><button id="refresh" class="link">更新推荐 ↻</button></div></div></section>`;
 $('#switch').onclick=()=>{if(window.opener&&!window.opener.closed)window.opener.focus();else location.href=center+'/ad-v1/partners.html'};
 const connect=()=>{if(!window.opener||window.opener.closed){notice('请从广告中心重新打开合作站');return}
 origins.forEach(o=>window.opener.postMessage({service:'roam',type:'ready'},o))};
 $('#refresh').onclick=connect;
 document.querySelectorAll('details').forEach((d,i)=>d.ontoggle=()=>{if(d.open)tell('read',{articleId:site.articles[i].id})});
 window.onmessage=e=>{
  if(!window.opener||e.source!==window.opener||!origins.includes(e.origin)||e.data?.service!=='roam')return;
  center=e.origin;
  const {ad,notice:msg,eventId,enabled,personalized}=e.data;
  if(msg){notice(msg);return}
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
 window.addEventListener('focus',()=>{if(stamp)connect()});
 connect();
}
render().catch(e=>$('#main').textContent=e.message);
