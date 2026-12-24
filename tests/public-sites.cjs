// 本机测试从正式发布包解压的内容。用浏览器测试路由映射三个域名，不改 hosts 或公网解析。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const dir=process.argv[2], target=process.argv[3]||'http://127.0.0.1:18791';
const domain='xn--4rr70v.site', root='https://'+domain;
async function check(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
 try{
 const context=await browser.newContext({viewport:{width:1280,height:840}});
 context.setDefaultTimeout(10000);
 const failures=[];
 context.on('page',p=>p.on('pageerror',e=>failures.push(e.message)));
 await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),host=u.hostname;
   const name=u.pathname==='/'?'index.html':u.pathname.slice(1);
   if(host===domain){
     const result=await route.fetch({url:target+u.pathname+u.search,headers:{...req.headers(),host:domain},maxRedirects:0});
     return route.fulfill({response:result});
   }
   const sh=host==='www.xn--fhqu4y0g6tq9c015c.com';
   const slug=sh?'trip':host.split('.')[0];
   if(!sh&&(!['time','trip'].includes(slug)||host!==slug+'.'+domain)) return route.abort();
   const file=path.join(dir,'public',/^(assets|studio)\//.test(name)?'shared':slug,name);
   if(!fs.existsSync(file)){failures.push(name);return route.fulfill({status:404,body:''})}
   return route.fulfill({path:file});
 });
 const p=await context.newPage();
 await p.goto(root+'/ad-v1/');
 await p.locator('#search').fill('手表');
 await p.waitForSelector('a[href="ad.html?id=ad-watch"]');
 assert.ok(await p.locator('#cards a[href^="site.html"]').count()>0);
 assert.ok(await p.locator('#cards a[href^="ad.html"]').count()>0);
 console.log('Unified search OK');
 await p.goto(root+'/ad-v1/partners.html');
 async function partner(slug) {
   await p.locator('[data-partner="'+slug+'"]').click();
   const win=p.frameLocator('#reader iframe');
   await win.locator('.slot-link').waitFor();
   assert.equal(new URL(p.frames()[1].url()).hostname,slug==='trip'?'www.xn--fhqu4y0g6tq9c015c.com':domain);
   return win;
 }
 const normal=await partner('time');
 await normal.locator('summary').first().click();
 await normal.getByText('未开启个性化，本次阅读未记录').waitFor();
 await p.click('.prefs');await p.click('[data-consent=enable]');await p.waitForSelector('.state.on');
 let time=await partner('time');
 for(let i=0;i<2;i++){
    await time.locator('summary').nth(i).click();
    await p.locator('#feed li').filter({hasText:'已更新阅读兴趣'}).nth(i).waitFor();
 }
 const trip=await partner('trip');
 await trip.locator('.slot-top').filter({hasText:'手表'}).waitFor();
 console.log('Opt-in, time -> trip and out-of-domain cookie isolation OK');
 assert.equal((await context.cookies('https://www.xn--fhqu4y0g6tq9c015c.com')).length,0);
 await p.click('.prefs');await p.click('[data-consent=disable]');await p.waitForSelector('.state:not(.on)',{state:'attached'});
 for(const slug of ['time','trip']){
   const q=await context.newPage();
   await q.setViewportSize({width:390,height:840});
   await q.goto('https://'+slug+'.'+domain+'/?channel='+(slug==='time'?'trip':'time'));
   await q.locator('#slot.standalone a').waitFor();
   assert.equal(await q.title(),slug==='time'?'时计研究所':'山野周刊');
   assert.equal(await q.locator('summary').count(),3);
   assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await q.close();
 }
 assert.deepEqual(failures,[]);
 console.log('Opt-out and direct mobile reading OK');
 }finally{await browser.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1});
