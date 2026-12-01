'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer(async(req,res)=>{try{
 let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';
 const f=path.resolve(root,'.'+p);if(!f.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 const b=await fs.readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(b);
 }catch(e){res.writeHead(404);res.end();}});





const configs=[
["restaurant-daily-report","ogb-restaurant-daily-v1","save","restore"],
["restaurant-price-history","ogb-restaurant-price-history-v1","draftSave","draftRestore"],
["restaurant-recipe-book","ogb-restaurant-recipe-book-v1","save","restore"],
["restaurant-stock-planner","ogb-restaurant-stock-v1","save","restore"],
["restaurant-reservation-ledger","ogb-restaurant-reservation-ledger-v1","draftSave","draftRestore"],
["restaurant-shift-planner","ogb-restaurant-shifts-v1","save","restore"],
["restaurant-expiry-waste","ogb-restaurant-expiry-waste-v1","draftSave","draftRestore"],
["restaurant-monthly-close","ogb-restaurant-monthly-close-v1","save","restore"],
["product-ledger","ogb-product-ledger-v1",null,null],
["daily-sales-ledger","ogb-daily-sales-ledger-v1","draftSave","draftRestore"],
["side-job-ledger","ogb-side-job-ledger-v1","save","restore"],
["client-project-ledger","ogb-client-project-ledger-v1","draftSave","draftRestore"]
];
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){const b=await engine.launch();try{for(const [slug,key,save,restore] of configs){const src=await b.newContext({acceptDownloads:true}),dst=await b.newContext();try{
 const url=origin+'/tools/'+slug+'/',p=await src.newPage(),q=await dst.newPage();p.on('dialog',d=>d.accept());q.on('dialog',d=>d.accept());p.on('pageerror',e=>console.log(slug+' source error: '+e.message));q.on('pageerror',e=>console.log(slug+' destination error: '+e.message));await p.goto(url);console.log('START '+name+' '+slug);
 if(slug==='product-ledger'){await p.locator('#name').fill('TEST PRODUCT');await p.locator('#sku').fill('SKU-TEST-01');await p.locator('#cost').fill('100');await p.locator('#price').fill('300');await p.locator('#save').click()}else{await p.locator('#sample').click();await p.locator('#'+save).click()}
 const read=page=>page.evaluate(k=>{const x=JSON.parse(localStorage.getItem(k));if(!x)throw Error('legacy save missing '+k);if(!Array.isArray(x))delete x.savedAt;return x},key);
 const original=await read(p);await p.locator('#ogbToolBackupPanel > summary').click();assert.equal(await p.locator('#ogbToolBackupPasswordOptions').evaluate(e=>e.open),false);const dl=p.waitForEvent('download',{timeout:12000});await p.locator('#ogbToolBackupPlain').click();const file=await dl.catch(async e=>{console.log('save status '+await p.locator('#ogbToolBackupStatus').textContent());throw e}),bytes=await fs.readFile(await file.path());assert.equal(bytes.subarray(0,8).toString(),'OGBTBK01');
 await q.goto(url);await q.locator('#ogbToolBackupPanel > summary').click();await q.locator('#ogbToolBackupImport').setInputFiles({name:'backup.ogbtbk',mimeType:'application/octet-stream',buffer:bytes});await q.waitForFunction(()=>document.querySelector('#ogbToolBackupStatus').textContent.includes('復元完了'),{},{timeout:12000}).catch(async e=>{console.log('restore status '+await q.locator('#ogbToolBackupStatus').textContent());throw e});assert.deepEqual(await read(q),original);
 if(slug==='restaurant-monthly-close')assert.equal(await q.evaluate(()=>["salesOK","laborOK","expenseOK","costOK","scopeOK"].some(k=>document.getElementById(k).checked)),false);
 await q.reload();if(restore){await q.locator('#'+restore).click();await q.locator('#'+save).click();assert.deepEqual(await read(q),original)}else assert.equal(await q.locator('#rows').innerText().then(s=>s.includes('TEST PRODUCT')),true);
 await q.locator('#ogbToolBackupPanel > summary').click();await q.locator('#ogbToolBackupImport').setInputFiles({name:'backup.ogbtbk',mimeType:'application/octet-stream',buffer:bytes});await q.waitForFunction(()=>document.querySelector('#ogbToolBackupStatus').textContent.includes('復元完了'),{},{timeout:12000}).catch(async e=>{console.log('retry status '+await q.locator('#ogbToolBackupStatus').textContent());throw e});assert.deepEqual(await read(q),original);
 if(slug==='restaurant-monthly-close'){await q.locator('#sales').fill('777');await q.locator('#ogbToolBackupImport').setInputFiles({name:'backup.ogbtbk',mimeType:'application/octet-stream',buffer:bytes});await q.waitForFunction(()=>document.querySelector('#ogbToolBackupStatus').textContent.includes('異なる入力'));assert.equal(await q.locator('#sales').inputValue(),'777');assert.deepEqual(await read(q),original)}
 console.log('PASS '+name+' '+slug+' original data, related IDs, legacy restore, repeat restore');
 }finally{await src.close();await dst.close()}}}finally{await b.close()}}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
