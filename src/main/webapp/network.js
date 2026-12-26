// 香港负责用户授权、推荐和计费。合作站只获得单次展示所需的信息。
const SHANGHAI='https://www.xn--fhqu4y0g6tq9c015c.com';
export async function start({main,api,profile,partners,esc,ico}){
 const offline=location.protocol==='http:';
 const onlyHK = offline || new URLSearchParams(location.search).get('mode')==='hk';
 const wallet=await api('demo-wallet');
 main.innerHTML=`
  <section class="network-title"><div><small>ROAM　/　合作站</small><h1>${offline?'本机演示':'跨站阅读'}</h1>
  <p>在时计研究所读两篇文章，切换到山野周刊，看看广告会怎么变。</p></div>
  <div class="network-budget"><div><small>本次模拟余额</small><strong id="balance" aria-live="polite">¥${wallet.balance}</strong></div>
  <div><p>展示免费 · 每次有效点击 1 元</p><button class="link" id="renew">重置为 20 元</button></div></div></section>
  <div class="network-controls">
  <div class="row">${partners.map(p=>`<button class="btn" data-partner="${p.slug}">${p.name}</button>`).join('')}</div>
  <div class="row"><button class="btn" data-prefs>${ico('sliders-horizontal')}${profile.enabled?'个性化已开启':'开启个性化'}</button>
  <label><input id="hk-only" type="checkbox" ${onlyHK?'checked':''} ${offline?'disabled':''}> ${offline?'离线模式':'仅用香港'}</label></div></div>
  <div class="network-line"><span id="source" role="status"></span><span id="latest" aria-live="polite"></span></div>
  <div id="reader"></div>
  <section class="panel feed"><h3>协作记录</h3><p>阅读兴趣与计费由${offline?'本机 Tomcat':'香港'}处理。关闭个性化后，合作站只按主题展示广告。</p><ol id="feed"></ol></section>`;
 const $=s=>main.querySelector(s);
 const log=t=>{
   const li=document.createElement('li');
   li.textContent=new Date().toLocaleTimeString('zh-CN')+'　'+t;
   $('#latest').textContent=t;
   $('#feed').prepend(li);
   if($('#feed').children.length>40)$('#feed').lastChild.remove();
 };
 const setBalance=n=>$('#balance').textContent='¥'+n;
 let current, queue=Promise.resolve();
 const enqueue=fn=>{queue=queue.then(fn).catch(err=>log(err.message))};
 function load(p,remote,reason=''){
   clearTimeout(current?.timeout);
   const frame=document.createElement('iframe');
   frame.title=p.name;
   frame.referrerPolicy='no-referrer';
   frame.src=remote?SHANGHAI+'/':'partner.html?channel='+p.slug;
   const origin=remote?SHANGHAI:location.origin;
   const rec={frame,p,origin,remote,ready:false};
   current=rec;
   main.querySelectorAll('[data-partner]').forEach(btn=>{
     btn.setAttribute('aria-pressed',String(btn.dataset.partner===p.slug));
     btn.classList.toggle('primary',btn.dataset.partner===p.slug);
   });
   $('#source').textContent='正在连接'+(offline?'本机':remote?'上海':'香港')+' · '+p.name;
   if(reason)log(reason);
   $('#reader').replaceChildren(frame);
   rec.timeout=setTimeout(()=>{
     if(rec!==current||rec.ready)return;
     if(remote)load(p,false,'上海响应超时，已切换到香港副本');
     else {
       $('#source').textContent=(offline?'本机':'香港')+'页面加载超时，请重新选择站点';
       log('未收到连接确认');
     }
   },remote?4500:12000);
 }
 const open=p=>load(p,p.slug==='trip'&&!$('#hk-only').checked && location.protocol==='https:');
 main.querySelectorAll('[data-partner]').forEach((b,i)=>b.onclick=()=>open(partners[i]));
 $('#hk-only').onchange=()=>{
   const u=new URL(location.href);
   if($('#hk-only').checked)u.searchParams.set('mode','hk');else u.searchParams.delete('mode');
   history.replaceState(null,'',u);
   if(current.p.slug==='trip')open(current.p);
   else log($('#hk-only').checked?'两个站点均使用香港副本':'已恢复双服务器模式');
 };
 $('#renew').onclick=()=>enqueue(async()=>{
   const data=await api('demo-wallet',{action:'reset'});
   setBalance(data.balance);log('本次模拟预算已重置');
   load(current.p,current.remote);
 });
 window.addEventListener('message',e=>{
   const r=current, m=e.data;
   if(!r||e.origin!==r.origin||e.source!==r.frame.contentWindow||m?.service!=='roam')return;
   const send=payload=>{if(current===r)r.frame.contentWindow.postMessage({service:'roam',...payload},r.origin)};
   if(m.type==='height'){
     if(Number.isFinite(m.height))r.frame.style.height=Math.min(4000,Math.max(440,m.height))+'px';
     return;
   }
   if(m.type==='ready'){
     if(m.siteId!==r.p.id)return;
     clearTimeout(r.timeout);r.ready=true;
     $('#source').textContent=offline?'本机 · '+r.p.name:r.remote?'上海 · www.上海奶娃大学.com':r.p.slug==='trip'?'香港副本 · 广告.site':'香港 · 广告.site';
     log(r.p.name+'已连接');
   }
   if(!r.ready)return;
   if(m.type==='switch'){open(partners.find(x=>x.slug!==r.p.slug));return}
   const event=r.event;
   const siteId=r.p.id;
   enqueue(async()=>{
     if(m.type==='impressions'||m.type==='clicks'){
       if(!event||m.eventId!==event.eventId)return;
       const result=await api(m.type,event);
       if(m.type==='clicks'&&Number.isInteger(result.balance)){
         setBalance(result.balance);
         log(result.charged?'有效点击 −¥1 · 余额 ¥'+result.balance:result.balance?'重复点击，未扣费':'预算用完，请重置');
         send({notice:$('#latest').textContent});
       }else log(m.type==='clicks'?'投放计划点击已记录':'广告已展示 · 免费');
       return;
     }
     if(!['ready','read'].includes(m.type))return;
     const enabled=(await api('consent')).enabled;
     if(m.type==='read'){
       if(!enabled){send({notice:'未开启个性化，本次阅读未记录'});return}
       await api('behavior',{siteId,articleId:m.articleId});
       log(r.p.name+' · 已更新阅读兴趣');
     }
     if(current!==r)return;
     const result=await api('recommend?classroom=1&siteId='+siteId);
     const ad=result.ad;
     if(Number.isInteger(result.balance))setBalance(result.balance);
     r.event=ad?{siteId,adId:ad.id,eventId:result.eventId||crypto.randomUUID(),...(result.eventId?{classroom:'1'}:{})}:null;
     // 上海静态站只有原有素材，使用当地已有的水电维修配图。
     const artwork=r.remote&&ad?.id==='ad-campus-care'?'plumbing.jpg':ad?.image;
     send({ad:ad?{id:ad.id,productName:ad.productName,category:ad.category,image:artwork}:null,
       enabled,personalized:result.personalized,eventId:r.event?.eventId});
     log(r.p.name+' · '+(result.personalized?'兴趣推荐':'主题推荐')+' · '+(ad?.category||'暂无广告'));
   });
 });
 open(partners[0]);
}
