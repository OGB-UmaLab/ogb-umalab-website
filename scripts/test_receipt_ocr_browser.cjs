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

(async()=>{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});const origin='http://127.0.0.1:'+server.address().port;
for(const [name,launcher] of [['Chromium',chromium],['WebKit',webkit]]){const b=await launcher.launch({headless:true});try{
const p=await b.newPage({viewport:{width:1180,height:820},hasTouch:true});p.on('dialog',d=>d.accept());
await p.goto(origin+'/tools/expense-category-report/');await p.locator('#receiptOcrPanel summary').click();await p.locator('#receiptOpen').click();const f=p.frameLocator('#receiptFrameHost iframe');await f.locator('#receiptFiles').waitFor();
const data=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=1000;c.height=650;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='48px sans-serif';['TEST STORE','2026/11/30','合計  2480'].forEach((s,i)=>x.fillText(s,60,110+i*130));return c.toDataURL('image/png').split(',')[1]});
await f.locator('#receiptFiles').setInputFiles({name:'synthetic.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});assert.equal(await f.locator('.receipt-card').count(),1);assert.ok(await f.locator('#receiptApply').isDisabled());
await f.locator('#receiptRead').click();await f.locator('.receipt-card input[type=checkbox]').waitFor();await p.waitForFunction(()=>{const host=document.querySelector('#receiptParentStatus');return !!host});await f.locator('.receipt-card input[type=checkbox]:enabled').waitFor({timeout:180000});const raw=await f.locator('textarea').inputValue();assert.match(raw,/2480/);assert.match(raw,/2026/);
const card=f.locator('.receipt-card');const fields=card.locator('.receipt-fields input');await fields.nth(1).fill('2026-11-30');await fields.nth(2).fill('2480');await fields.nth(3).fill('消耗品費');await fields.nth(4).check();await f.locator('#receiptFilter').selectOption('confirmed');assert.equal(await card.isVisible(),true);await f.locator('#receiptApply').click();await p.waitForFunction(()=>document.querySelector('#data').value.includes('消耗品費,2026-11-30,2480'));assert.match(await p.locator('#summary').textContent(),/2,480円/);assert.ok(await p.evaluate(()=>localStorage.getItem('ogb-grid-draft-v1:/tools/expense-category-report/')===null));await f.locator('#receiptFilter').selectOption('all');assert.match(await card.locator('.receipt-state').textContent(),/追加済み/);
const rotated=await p.evaluate(data=>new Promise(resolve=>{const img=new Image();img.onload=()=>{const c=document.createElement('canvas');c.width=img.height;c.height=img.width;const ctx=c.getContext('2d');ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(img,0,0);resolve(c.toDataURL('image/png').split(',')[1])};img.src='data:image/png;base64,'+data}),data);
await f.locator('#receiptFiles').setInputFiles({name:'rotated.png',mimeType:'image/png',buffer:Buffer.from(rotated,'base64')});const card2=f.locator('.receipt-card').last();await card2.getByRole('button',{name:'左90°'}).click();await card2.locator('select').selectOption('contrast');await f.locator('#receiptRead').click();await card2.locator('input[type=checkbox]:enabled').waitFor({timeout:180000});assert.match(await card2.locator('textarea').inputValue(),/2480/);assert.match(await card2.locator('textarea').inputValue(),/2026/);await card2.getByRole('button',{name:'再読み取りの準備'}).click();assert.ok(await card2.locator('input[type=checkbox]').isDisabled());await card2.getByRole('button',{name:'手入力で確認'}).click();assert.ok(!await card2.locator('input[type=checkbox]').isDisabled());console.log('PASS '+name+' actual OCR, rotated enhanced OCR, filter, retry and manual fallback');}finally{await b.close()}}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
