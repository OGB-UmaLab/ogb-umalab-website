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





const scopes=["restaurant","online-selling","small-shop","freelance","side-job"];
const data={
 "ogb-restaurant-daily-v1":{version:1,reports:[{date:"2026-12-01",target:"1000",sessions:[{type:"ランチ",cash:"1000",card:"0",qr:"0",other:"0",customers:"1"}]}]},
 "ogb-product-ledger-v1":[["SKU-01","テスト商品","100","200","","準備中"]],
 "ogb-grid-draft-v1:/tools/expense-category-report/":{fields:["経費科目","支出日","支出金額"],data:[["消耗品費","2026-12-01","1200"]]},
 "ogb-side-job-ledger-v1":{version:1,items:[{id:"demo-1",date:"2026-12-01",incomeType:"misc",kind:"income",category:"報酬",memo:"",amount:5000,withheld:0}]},
 "ogb-client-project-ledger-v1":{version:1,tool:"client-project-ledger",clients:[],items:[]},
 "ogb-restaurant-dashboard-sales-v1":{version:1,source:"daily"},
 "ogb-workspace-v1":{version:1,active:"w-food",sets:[{id:"w-food",name:"日報",steps:["restaurant-daily-report"],done:[]},{id:"w-mixed",name:"複合",steps:["restaurant-daily-report","side-job-ledger"],done:[]}]}
};
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){const b=await engine.launch();try{const src=await b.newContext({acceptDownloads:true}),dst=await b.newContext();try{const p=await src.newPage(),q=await dst.newPage();p.on('dialog',d=>d.accept());q.on('dialog',d=>d.accept());await p.goto(origin+'/tools/');await p.evaluate(d=>Object.entries(d).forEach(([k,v])=>localStorage.setItem(k,JSON.stringify(v))),data);
 let restaurantBytes;
 for(const scope of scopes){await p.goto(origin+'/tools/business/'+scope+'/');await p.locator('#businessBackupLink').click();await p.waitForURL('**/tools/?backup='+scope+'#backup-entry');assert.equal(await p.locator('#ogbBackupScope').inputValue(),scope);assert.equal(await p.locator('#ogbBackupPanel').evaluate(e=>e.open),true);assert.equal(await p.locator('#ogbBackupPasswordOptions').evaluate(e=>e.open),false);
 const d=p.waitForEvent('download');await p.locator('#ogbBackupExport').click();const file=await d,bytes=await fs.readFile(await file.path()),x=JSON.parse(bytes.toString());assert.equal(x.scope,scope);assert.equal(x.version,3);assert.ok(x.entries.some(e=>e.slug==='expense-category-report'));assert.equal(x.entries.some(e=>e.slug==='restaurant-daily-report'),scope==='restaurant');assert.equal(x.entries.some(e=>e.slug==='side-job-ledger'),scope==='side-job');if(scope==='restaurant'){assert.deepEqual(x.workspace.sets.map(s=>s.id),['w-food']);assert.ok(x.settings.some(s=>s.id==='restaurant-sales-source'));restaurantBytes=bytes}else assert.ok(!x.settings.some(s=>s.id==='restaurant-sales-source'));console.log('PASS '+name+' '+scope+' scoped export');
 }
 await p.goto(origin+'/tools/?backup=restaurant#backup-entry');await p.locator('#ogbBackupScopeOptions > summary').click();await p.locator('[data-scope-slug="product-ledger"]').uncheck();const d=p.waitForEvent('download');await p.locator('#ogbBackupExport').click();const reduced=JSON.parse((await fs.readFile(await(await d).path())).toString());assert.ok(!reduced.entries.some(e=>e.slug==='product-ledger'));await p.locator('[data-scope-slug="product-ledger"]').check();await p.locator('#ogbBackupPasswordOptions > summary').click();const password='test-business-backup-2026';await p.locator('#ogbBackupPassword').fill(password);await p.locator('#ogbBackupPasswordConfirm').fill(password);const dl=p.waitForEvent('download');await p.locator('#ogbBackupSecureExport').click();const secured=await fs.readFile(await(await dl).path());assert.equal(secured.subarray(0,8).toString(),'OGBTBE01');
 await q.goto(origin+'/tools/#backup-entry');await q.evaluate(()=>localStorage.setItem('ogb-product-ledger-v1',JSON.stringify([["EXIST","既存商品","1","2","","準備中"]])));const input=q.locator('#ogbBackupFile');await input.setInputFiles({name:'restaurant.ogbtbe',mimeType:'application/octet-stream',buffer:secured});await q.waitForFunction(()=>document.querySelector('#ogbBackupStatus').textContent.includes('パスワード付きファイルです'));await q.locator('#ogbBackupPassword').fill('wrong-password-2026');await q.locator('#ogbBackupPasswordRetry').click();await q.waitForFunction(()=>document.querySelector('#ogbBackupStatus').textContent.includes('パスワードが違うか'));assert.equal(await q.evaluate(()=>localStorage.getItem('ogb-restaurant-daily-v1')),null);
 await q.locator('#ogbBackupPassword').fill(password);await q.locator('#ogbBackupPasswordRetry').click();await q.waitForFunction(()=>document.querySelector('#ogbBackupStatus').textContent.includes('まだ復元していません'));assert.equal(await q.locator('[data-backup-slug="product-ledger"]').isDisabled(),true);assert.equal(await q.evaluate(()=>localStorage.getItem('ogb-restaurant-daily-v1')),null);await q.locator('#ogbBackupApply').click();await q.waitForFunction(()=>document.querySelector('#ogbBackupStatus').textContent.includes('復元 2種類'));const actual=await q.evaluate(()=>({daily:JSON.parse(localStorage.getItem('ogb-restaurant-daily-v1')),expense:JSON.parse(localStorage.getItem('ogb-grid-draft-v1:/tools/expense-category-report/')),product:JSON.parse(localStorage.getItem('ogb-product-ledger-v1')),side:localStorage.getItem('ogb-side-job-ledger-v1'),workspace:JSON.parse(localStorage.getItem('ogb-workspace-v1'))}));assert.deepEqual(actual.daily,data['ogb-restaurant-daily-v1']);assert.deepEqual(actual.expense,data['ogb-grid-draft-v1:/tools/expense-category-report/']);assert.equal(actual.product[0][0],'EXIST');assert.equal(actual.side,null);assert.deepEqual(actual.workspace.sets.map(s=>s.id),['w-food']);
 const bad=JSON.parse(restaurantBytes.toString());bad.entries.push({slug:'side-job-ledger',raw:JSON.stringify(data['ogb-side-job-ledger-v1'])});await input.setInputFiles({name:'mixed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await q.waitForFunction(()=>document.querySelector('#ogbBackupStatus').textContent.includes('保存範囲と内容が一致しません'));assert.equal(await q.locator('#ogbBackupApply').isDisabled(),true);console.log('PASS '+name+' scope exclusions, encrypted export/restore, existing data protection and tampered scope rejection');
 }finally{await src.close();await dst.close()}}finally{await b.close()}}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
