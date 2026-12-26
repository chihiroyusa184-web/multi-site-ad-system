// Run against the local demo with a fresh browser profile.
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const assert=require('node:assert/strict');
const root='http://127.0.0.1:8190/ad-v1/',dest='https://www.cqhisbigsb.cn/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  for(const width of [1340,390]){
   const page=await browser.newPage({viewport:{width,height:890}});
   page.setDefaultTimeout(9500);
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const ctx=page.context();
   const counts=async()=>{
    const r=await (await ctx.request.get(root+'api/stats')).json();
    const row=r.stats.find(x=>x.siteId==='home'&&x.adId==='ad-campus-care');
    return [row?.impressions||0,row?.clicks||0];
   };
   const [views,clicks]=await counts();
   await page.goto(root);
   const spot=page.locator('dialog#campus-spot[open]');
   const link=spot.locator('a');
   await page.waitForSelector('#slot .slot-link');
   await page.waitForTimeout(2000);
   assert.equal(await spot.count(),0);
   await spot.waitFor();
   assert.equal(await link.getAttribute('href'),dest);
   assert.match(await link.getAttribute('rel'),/noreferrer/);
   await spot.locator('img').evaluate(i=>i.decode());
   await page.screenshot({path:'target/spot-'+width+'.png',animations:'disabled'});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(width===1340){
    // Avoid visiting an external service in routine tests.
    if(!process.env.ROAM_LINK_LIVE)await ctx.route(dest,r=>r.fulfill({body:'OK'}));
     const [popup,res]=await Promise.all([page.waitForEvent('popup'),page.waitForResponse(r=>r.url().endsWith('/api/clicks')),link.click()]);
     await popup.waitForLoadState('domcontentloaded');
     assert.equal(popup.url(),dest);
     if(process.env.ROAM_LINK_LIVE)assert.match(await popup.title(),/修好/);
     assert.equal(res.status(),200);
     await popup.close();
   }else await spot.locator('[data-skip]').click();
   await spot.waitFor({state:'detached'});
   await page.reload();
   await page.waitForSelector('#slot .slot-link');
   await page.waitForTimeout(4400);
   assert.equal(await spot.count(),0);
   const expected=[views+1,clicks+(width===1340?1:0)];
   assert.deepEqual(await counts(),expected);
   await page.fill('#search','修好');
   await page.locator('#cards a[href$="ad-campus-care"]').click();
   await page.locator('.detail').waitFor();
   assert.equal(await page.locator('.detail a.btn').getAttribute('href'),dest);
   await page.click('#preview-campus');
   await spot.waitFor();
   await page.keyboard.press('Escape');
   await spot.waitFor({state:'detached'});
   await page.click('#preview-campus');
   await spot.locator('.close').click();
   await spot.waitFor({state:'detached'});
   assert.deepEqual(await counts(),expected);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.goto(root+'ads.html?q=修好');
   assert.equal(await page.locator('#total').innerText(),'1');
   await page.goto(root+'site.html?id=plumbing-1');
   for(let i=0;i<4;i++){
    const slot=page.locator('.slot-link');
    if(await slot.getAttribute('href')===dest)break;
    await Promise.all([page.waitForResponse(r=>r.url().includes('/api/recommend')),page.click('#swap')]);
    await page.waitForTimeout(100);
   }
   assert.equal(await page.locator('.slot-link').getAttribute('href'),dest);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'delayed popup, frequency cap, counts, previews, search, repair recommendations');
   await ctx.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
