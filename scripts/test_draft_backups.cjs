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





const groups={tax:["annual-income-summary","consumption-tax-simulator","depreciation-calculator","income-tax-simulator","resident-tax-simulator","side-income-summary","tax-filing-check","tax-reserve-planner","withholding-tax-calculator"],form:["cash-register-close","inventory-reorder"],row:["business-expense-allocation","invoice-maker"],ledger:["returns-refunds","packing-checklist"]};
const buttons={tax:["taxDraftSave","taxDraftRestore"],form:["formDraftSave","formDraftRestore"],row:["rowDraftSave","rowDraftRestore"],ledger:["draftSave","draftRestore"]};
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){const b=await engine.launch();try{for(const [kind,slugs] of Object.entries(groups)){for(const slug of slugs){const src=await b.newContext({acceptDownloads:true}),dst=await b.newContext();try{
 const url=origin+'/tools/'+slug+'/',p=await src.newPage(),q=await dst.newPage();p.on('dialog',d=>d.accept());q.on('dialog',d=>d.accept());await p.goto(url);await p.locator('#sample').click();
 const key=await p.evaluate(({kind,slug})=>kind==='tax'?'ogb-tax-form-draft-2026-v1:'+location.pathname:kind==='form'?'ogb-form-draft-v1:'+slug:kind==='row'?'ogb-row-draft-v1:'+slug:'ogb-'+slug+'-v1',{kind,slug});await p.locator('#'+buttons[kind][0]).click();const original=await p.evaluate(k=>{const x=JSON.parse(localStorage.getItem(k));if(!x)throw Error('legacy save failed');delete x.savedAt;return x},key);
 await p.locator('#ogbToolBackupPanel > summary').click();assert.equal(await p.locator('#ogbToolBackupPasswordOptions').evaluate(el=>el.open),false);const d=p.waitForEvent('download',{timeout:12000});await p.locator('#ogbToolBackupPlain').click();const file=await d,bytes=await fs.readFile(await file.path());assert.equal(bytes.subarray(0,8).toString(),'OGBTBK01');
 await q.goto(url);await q.locator('#ogbToolBackupPanel > summary').click();await q.locator('#ogbToolBackupImport').setInputFiles({name:'backup.ogbtbk',mimeType:'application/octet-stream',buffer:bytes});await q.waitForFunction(()=>document.querySelector('#ogbToolBackupStatus').textContent.includes('復元完了'),{},{timeout:12000});const read=()=>q.evaluate(k=>{const x=JSON.parse(localStorage.getItem(k));delete x.savedAt;return x},key);assert.deepEqual(await read(),original);if(kind==='tax'||kind==='row')assert.equal(await q.evaluate(()=>[...document.querySelectorAll('main input[type=checkbox]')].some(e=>e.checked)),false);
 // Check persistence and compatibility with the old save/restore controls.
 await q.reload();await q.locator('#'+buttons[kind][1]).click();await q.locator('#'+buttons[kind][0]).click();assert.deepEqual(await read(),original);
 // Re-read the same backup without doubling or replacing different contents.
 await q.locator('#ogbToolBackupPanel > summary').click();await q.locator('#ogbToolBackupImport').setInputFiles({name:'backup.ogbtbk',mimeType:'application/octet-stream',buffer:bytes});await q.waitForFunction(()=>document.querySelector('#ogbToolBackupStatus').textContent.includes('復元完了'),{},{timeout:12000});assert.deepEqual(await read(),original);
 if(slug==='income-tax-simulator'){await q.locator('#business').fill('777');await q.locator('#ogbToolBackupImport').setInputFiles({name:'backup.ogbtbk',mimeType:'application/octet-stream',buffer:bytes});await q.waitForFunction(()=>document.querySelector('#ogbToolBackupStatus').textContent.includes('異なる入力'));assert.equal(await q.locator('#business').inputValue(),'777');assert.deepEqual(await read(),original)}
 console.log('PASS '+name+' '+slug+' file backup, restore, legacy controls and persistence');
 }finally{await src.close();await dst.close()}}}}finally{await b.close()}}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
