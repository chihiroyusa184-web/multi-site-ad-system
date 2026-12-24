// Use a separate Tomcat for HK by default. Shanghai is the real static journal.
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const assert = require('node:assert/strict');
const offline=process.argv[2]==='local';
const hk=offline?'http://127.0.0.1:8190':'https://xn--4rr70v.site', sh='https://www.xn--fhqu4y0g6tq9c015c.com';
const origin=process.argv[2] || 'http://127.0.0.1:18832';
async function test(browser,mode,width) {
  const context=await browser.newContext({viewport:{width,height:880}});
  context.setDefaultTimeout(14000);
  const errors=[];
  let remote=0,reads=0;
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await context.route('**/*', async route=>{
    const r=route.request(), u=new URL(r.url());
    if(u.origin===sh){
      ++remote;
      if(mode!=='live')return route.abort();
      return route.continue();
    }
    if(u.origin!==hk){if(offline)errors.push(u.origin);return route.abort()}
    if(u.pathname.endsWith('/api/behavior'))++reads;
    if(offline||origin==='public')return route.continue();
    const response=await route.fetch({url:origin+u.pathname+u.search,headers:{...await r.allHeaders(),host:u.host},maxRedirects:0});
    await route.fulfill({response});
  });
  const p=await context.newPage();
  try{
    await p.goto(hk+'/ad-v1/partners.html'+(offline?'?network=1':mode==='hk'?'?mode=hk':''));
    const frame=p.frameLocator('#reader iframe');
    await frame.locator('.slot-link').waitFor();
    assert.equal(await p.locator('#balance').innerText(),'¥20');
    await frame.locator('summary').first().click();
    await frame.getByText('未开启个性化，本次阅读未记录').waitFor();
    assert.equal(reads,0);
    await p.click('.prefs');
    await p.click('[data-consent=enable]');
    await p.waitForSelector('.state.on');
    await frame.locator('.slot-link').waitFor();
    for(let i=0;i<2;i++){
      await frame.locator('summary').nth(i).click();
      await p.locator('#feed li').filter({hasText:'已更新阅读兴趣'}).nth(i).waitFor();
    }
    await p.click('[data-partner=trip]');
    await p.locator('#source').filter({hasText:offline?'本机 · 山野周刊':mode==='live'?'上海 ·':'香港副本'}).waitFor();
    await frame.locator('.slot-top').filter({hasText:'兴趣推荐 · 手表'}).waitFor();
    assert.equal(await frame.locator('summary').count(),3);
    assert.equal((await context.cookies(sh)).length,0);
    if(offline||mode==='hk')assert.equal(remote,0);else assert.ok(remote>0);
    if(mode==='blocked')await p.getByText('上海响应超时',{exact:false}).first().waitFor();
    for(let i=0;i<2;i++){
      const click=p.waitForResponse(res=>res.url().endsWith('/api/clicks'));
      const popup=p.waitForEvent('popup');
      await frame.locator('.slot-link').click();
      const res=await (await click).json();
      assert.equal(res.charged,i===0);
      assert.equal(res.balance,19);
      await (await popup).close();
    }
    await p.locator('#balance').filter({hasText:'¥19'}).waitFor();
    await p.reload();
    await p.locator('#balance').filter({hasText:'¥19'}).waitFor();
    await p.locator('#renew').click();
    await p.locator('#balance').filter({hasText:'¥20'}).waitFor();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await p.click('.prefs');
    await p.click('[data-consent=disable]');
    await p.locator('.state:not(.on)').waitFor({state:'attached'});
    assert.deepEqual(errors,[]);
    console.log('PASS',mode,width,'opt in/out, watch -> travel, event dedup, wallet 20 -> 19 -> 20, Shanghai requests', remote);
  }catch(e){
    console.error(mode,errors, (await p.locator('body').innerText()).slice(0,550));
    throw e;
  }finally{await context.close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
  try{for(const mode of (offline?['local']:process.argv.slice(3).length?process.argv.slice(3):['hk','blocked','live']))await test(browser,mode,mode==='blocked'?390:1340)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
