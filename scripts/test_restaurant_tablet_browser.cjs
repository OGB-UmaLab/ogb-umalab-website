'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const slugs=["daily-report","reservation-ledger","expiry-waste","stock-planner","shift-planner","price-history","recipe-book","monthly-close","hourly-performance","menu-abc","menu-profit","price-simulator","sales-target","supplier-compare"];
const paired=["reservation-ledger","expiry-waste","monthly-close"];
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer(async(req,res)=>{try{
 let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';
 const f=path.resolve(root,'.'+p);if(!f.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 const b=await fs.readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(b);
 }catch(e){res.writeHead(404);res.end();}});
(async()=>{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const origin='http://127.0.0.1:'+server.address().port;
 for(const [engine,launcher] of [['Chromium',chromium],['WebKit',webkit]]){
  const browser=await launcher.launch({headless:true});
  try{
   const context=await browser.newContext({viewport:{width:1180,height:820},hasTouch:true});
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
   for(const slug of ['hub',...slugs]){
    await page.setViewportSize({width:1180,height:820});
    await page.goto(origin+(slug==='hub'?'/tools/business/restaurant/':'/tools/restaurant-'+slug+'/'),{waitUntil:'domcontentloaded'});
    await page.locator('body.restaurant-tablet').waitFor();
    await page.waitForFunction(()=>[...document.styleSheets].some(s=>s.href?.endsWith('/restaurant-tablet.css')));
    if(slug!=='hub'&&await page.locator('#sample').isVisible())await page.locator('#sample').click();
    for(const [w,h] of [[1180,820],[1024,768],[820,1180],[768,1024],[390,844]]){
     await page.setViewportSize({width:w,height:h});
     const layout=await page.evaluate(()=>{
      const main=document.querySelector('main'),r=main.getBoundingClientRect();
      const overflow=[...main.querySelectorAll('.restaurant-scroll')].filter(e=>e.clientWidth>0&&(e.getBoundingClientRect().right>r.right+2||e.getBoundingClientRect().left<r.left-2)).length;
      const pair=document.querySelector('.restaurant-pair');
      return {width:document.documentElement.clientWidth,mainWidth:r.width,overflow,
       pair:pair?getComputedStyle(pair).display:null,
       tableLabels:[...main.querySelectorAll('.restaurant-scroll')].every(e=>e.tabIndex===0&&e.getAttribute('aria-label')),
       sticky:[...main.querySelectorAll('.restaurant-scroll th:first-child')].every(e=>getComputedStyle(e).position==='sticky'),
       controls:[...main.querySelectorAll('button:not([hidden]),input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select')].filter(e=>e.getBoundingClientRect().height>0&&getComputedStyle(e).visibility!=='hidden').every(e=>e.getBoundingClientRect().height>=43)};
     });
     assert.ok(layout.mainWidth<=layout.width+2,engine+' '+slug+' main width '+w);
     assert.equal(layout.overflow,0,engine+' '+slug+' table containment '+w);
     assert.ok(layout.tableLabels,engine+' '+slug+' table keyboard access');
     if(w>=768)assert.ok(layout.sticky,engine+' '+slug+' fixed first column');
     if(paired.includes(slug))assert.equal(layout.pair,w>=1000?'grid':'block',engine+' '+slug+' pair '+w);
     assert.ok(layout.controls,engine+' '+slug+' touch controls '+w);
    }
    console.log('PASS '+engine+' restaurant tablet '+slug+' 5 viewport sizes');
   }
   assert.deepEqual(errors,[],engine+' page errors');
   await context.close();
   const desktop=await browser.newPage({viewport:{width:1440,height:900}});
   await desktop.goto(origin+'/tools/restaurant-stock-planner/');
   assert.ok(await desktop.locator('main').evaluate(e=>e.getBoundingClientRect().width>=1300));
   await desktop.close();
  }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
