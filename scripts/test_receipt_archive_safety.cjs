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



(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port+'/tools/expense-category-report/';
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){const browser=await engine.launch();try{const ctx=await browser.newContext();const p=await ctx.newPage();await p.goto(url);
const result=await p.evaluate(async()=>{
 const A=OGBReceiptArchive,details=['2026-11-30','TEST STORE','消耗品費','100','未確認',...Array(9).fill('')];
 const make=n=>new Blob(['%PDF-1.4\n% test '+n+'\n%%EOF\n'],{type:'application/pdf'});
 const check=(v,msg)=>{if(!v)throw Error(msg)};
 const fail=async(fn,pattern)=>{let msg='';try{await fn()}catch(e){msg=String(e.message||e)}check(msg&&pattern.test(msg),'expected failure '+pattern+', got '+msg)};
 const first=await A.save(make(1),'one.pdf',details);const initial=JSON.stringify(await A.list());const backup1=await A.backup();check((await A.audit()).count===1,'initial audit');
 const originalAdd=IDBObjectStore.prototype.add;let calls=0;try{IDBObjectStore.prototype.add=function(...args){if(this.name==='originals'){calls++;throw new DOMException('injected write failure','QuotaExceededError')}return originalAdd.apply(this,args)};await fail(()=>A.save(make(2),'two.pdf',details),/injected write failure/)}finally{IDBObjectStore.prototype.add=originalAdd}
 check(calls===1,'injection reached original write');check(JSON.stringify(await A.list())===initial,'failed save rolled back metadata');check((await A.audit()).count===1,'failed save left originals unchanged');
 await A.save(make(2),'two.pdf',details);await A.save(make(3),'three.pdf',details);const backup3=await A.backup();const added=(await A.list()).filter(r=>r.hash!==first.hash);for(const r of added)await A.remove(r.hash);
 const preview=await A.previewRestore(backup3);check(preview.add===2&&preview.same===1,'restore preview');calls=0;try{IDBObjectStore.prototype.add=function(...args){if(this.name==='originals'&&++calls===2)throw new DOMException('injected restore failure','QuotaExceededError');return originalAdd.apply(this,args)};await fail(()=>A.restore(preview.items,preview.baseline),/injected restore failure/)}finally{IDBObjectStore.prototype.add=originalAdd}
 check(calls===2,'second original write reached');check(JSON.stringify(await A.list())===initial,'partial restore rolled back');check((await A.audit()).count===1,'restore failure left originals unchanged');
 const fourth=await A.save(make(4),'four.pdf',details);await fail(()=>A.restore(preview.items,preview.baseline),/確認後に保管庫が更新/);check((await A.audit()).count===2,'stale restore preserved newer data');await A.remove(fourth.hash);
 const confirmed=await A.previewRestore(backup3);const restored=await A.restore(confirmed.items,confirmed.baseline);check(restored.add===2&&restored.same===1,'restore after retry');
 await fail(()=>A.save(new Blob([new Uint8Array(10*1024*1024+1)]),'too-large.pdf',details),/10MB/);check((await A.audit()).count===3,'oversize preserved archive');
 await fail(()=>A.save(make(5),'wrong.pdf',details,'a'.repeat(64)),/一致しません/);check((await A.audit()).count===3,'wrong hash preserved archive');
 const password='test-only-strong-password-2026';const plain=await A.backup(),enc=await A.encryptBackup(plain,password),enc2=await A.encryptBackup(plain,password);check(await A.encrypted(enc),'encrypted signature');check(await enc.text()!==await enc2.text(),'randomized encryption');check(!await A.encrypted(plain),'legacy plain signature');const decrypted=await A.decryptBackup(enc,password);check((await A.previewRestore(decrypted)).same===3,'encrypted roundtrip');check(await decrypted.text()===await plain.text(),'decrypted bytes match');const beforeCrypto=JSON.stringify(await A.list());await fail(()=>A.decryptBackup(enc,'wrong-password-2026'),/パスワードが違うか/);const tampered=new Uint8Array(await enc.arrayBuffer());tampered[tampered.length-1]^=1;await fail(()=>A.decryptBackup(new Blob([tampered]),password),/破損/);await fail(()=>A.encryptBackup(plain,'short'),/12〜128/);check(JSON.stringify(await A.list())===beforeCrypto,'encryption errors leave archive unchanged');
 const old=await A.original(first.hash);check(await old.text()===await make(1).text(),'original bytes unchanged');
 // Simulate an old-format record and corrupt original in an isolated test database.
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('ogb-receipt-archive-v1',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 const put=record=>new Promise((resolve,reject)=>{const t=db.transaction('originals','readwrite');t.objectStore('originals').put(record);t.oncomplete=resolve;t.onabort=()=>reject(t.error)});
 let legacy='legacy Blob verified';try{let inserted=false;try{await put({hash:first.hash,blob:make(1)});inserted=true}catch(e){if(e.name!=='UnknownError'||!/Blob\/File/i.test(e.message))throw e;legacy='legacy Blob write unsupported by this browser; previous record checked unchanged';check(await (await A.original(first.hash)).text()===await make(1).text(),'legacy fixture failure preserved current original')}if(inserted)check(await (await A.original(first.hash)).text()===await make(1).text(),'legacy blob readable');await put({hash:first.hash,bytes:await make(999).arrayBuffer(),mime:'application/pdf'});await fail(()=>A.audit(),/照合に失敗/);await fail(()=>A.original(first.hash),/照合に失敗/);await fail(()=>A.previewRestore(backup1),/照合に失敗/);check((await A.list()).length===3,'corruption checks do not delete');await put({hash:first.hash,bytes:await make(1).arrayBuffer(),mime:'application/pdf'});check((await A.audit()).count===3,'original repaired in test only')}finally{db.close()}
 return 'PASS transaction rollback on injected quota errors, stale confirmation, oversize and hash rejection, corruption detection; '+legacy;
});console.log(name+' '+result);await ctx.close()}finally{await browser.close()}}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
