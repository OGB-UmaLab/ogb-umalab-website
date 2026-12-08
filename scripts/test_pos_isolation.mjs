import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";
import {mkdtemp,readFile,readdir,rm} from "node:fs/promises";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import {join} from "node:path";
import http from "node:http";
import {build,headers} from "./build_pos_practice_package.mjs";
const dir=await mkdtemp(join(tmpdir(),"ogb-pos-package-")),policy=await build(dir),files=new Set(policy.files);let externalCalls=0;
// Final candidate integrity: exact allowlist and independently computed hashes.
assert.equal(policy.practiceOnly,true);assert.equal(policy.httpsRequired,true);
assert.equal(files.size,policy.files.length);
assert.deepEqual((await readdir(dir)).sort(),[...files,"deployment-policy.json"].sort());
assert.deepEqual(JSON.parse(await readFile(join(dir,"deployment-policy.json"),"utf8")),policy);
assert.deepEqual(Object.keys(policy.checksums).sort(),[...files].sort());
for(const file of files)assert.equal(createHash("sha256").update(await readFile(join(dir,file))).digest("hex"),policy.checksums[file],file);
console.log("PASS final package allowlist and SHA-256 integrity ("+files.size+" files)");
const pos=http.createServer(async(req,res)=>{try{const name=req.url.slice(1);if(req.method!=="GET"||!files.has(name)){res.writeHead(404,headers(""));res.end();return}const type=name.endsWith(".html")?"text/html; charset=utf-8":name.endsWith(".css")?"text/css":"text/javascript";res.writeHead(200,{...headers(name),"Content-Type":type});res.end(await readFile(join(dir,name)))}catch{res.writeHead(500);res.end()}});
const other=http.createServer((req,res)=>{externalCalls++;res.writeHead(200,{"Content-Type":"text/html"});res.end("<!doctype html><title>Separate Data Lab test origin</title>")});
const listen=s=>new Promise(resolve=>s.listen(0,"127.0.0.1",resolve));await Promise.all([listen(pos),listen(other)]);const origin="http://127.0.0.1:"+pos.address().port,foreign="http://127.0.0.1:"+other.address().port;
try{for(const [name,engine] of [["Chromium",chromium],["WebKit",webkit]]){const browser=await engine.launch();try{const context=await browser.newContext(),page=await context.newPage(),main=await context.newPage();const response=await page.goto(origin+"/practice.html");assert.equal(response.headers()["x-frame-options"],"DENY");assert.match(response.headers()["content-security-policy"],/frame-ancestors 'none'/);assert.match(response.headers()["content-security-policy"],/connect-src 'none'/);await page.locator("#checkout").waitFor({state:"visible"});await page.locator("#master summary").click();await page.locator("#sample").click();await page.locator('[data-sku="D001"]').waitFor();await main.goto(foreign);assert.equal(await main.evaluate(()=>localStorage.getItem("ogb-pos-practice-register-marker-v1")),null);const names=await main.evaluate(async()=>typeof indexedDB.databases==="function"?(await indexedDB.databases()).map(x=>x.name):[]);assert.equal(names.includes("ogb-pos-development-practice-v1"),false);await main.evaluate(()=>localStorage.setItem("ogb-pos-practice-register-marker-v1","foreign-only"));assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-practice-register-marker-v1")),"initialized");const calls=externalCalls;assert.equal(await page.evaluate(async url=>{try{await fetch(url);return false}catch{return true}},foreign),true);assert.equal(externalCalls,calls);const worker=await context.request.get(origin+"/practice-sw.js");assert.match(worker.headers()["content-security-policy"],/connect-src 'self'/);for(const path of ["/tools/index.html","/docs/ogb-pos-security-design.md","/deployment-policy.json","/unknown"]){assert.equal((await context.request.get(origin+path)).status(),404)}
// The packaged issuance screen must have the same isolation guarantees.
// Seed only synthetic sentinel values on a separate local test origin.
const issuanceMarker="ogb-pos-issuance-ui-v1",issuanceName="ogb-pos-development-tax-issuance-ui-v1";
const foreignBefore=await main.evaluate(async({marker,dbName})=>{
 localStorage.setItem(marker,"foreign-sentinel");
 localStorage.setItem("ogb-pos-issuance-last-backup-check-v1","foreign-check-sentinel");
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open(dbName,1);req.onupgradeneeded=()=>req.result.createObjectStore("sentinel").put("foreign-data","record");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 });
 try{return {marker:localStorage.getItem(marker),check:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),version:db.version}}finally{db.close()}
},{marker:issuanceMarker,dbName:issuanceName});
const issue=await context.newPage();issue.on("dialog",dialog=>dialog.accept());
const issueResponse=await issue.goto(origin+"/issuance-practice.html");
assert.equal(issueResponse.headers()["x-frame-options"],"DENY");
assert.match(issueResponse.headers()["content-security-policy"],/connect-src 'none'/);
assert.match(issueResponse.headers()["content-security-policy"],/form-action 'none'/);
assert.match(issueResponse.headers()["permissions-policy"],/payment=\(\)/);
await issue.locator("#issueInitialize").waitFor({state:"visible"});
assert.equal(await issue.evaluate(k=>localStorage.getItem(k),issuanceMarker),null);
await issue.locator("#issueInitialize").click();
await issue.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験台帳を作成")&&!document.getElementById("issueWorkspace").disabled);
await issue.locator("#issueSample").click();
await issue.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
await issue.locator("#issueCashConfirm").click();
await issue.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
await issue.locator("#issueTransactions button").first().click();
await issue.waitForFunction(()=>!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled);
await issue.locator("#issueMode").selectOption("receipt");
await issue.locator("#issuePreview").click();
await issue.waitForFunction(()=>!document.getElementById("issueReview").hidden&&!document.getElementById("issueCommit").disabled);
await issue.locator("#issueCommit").click();
await issue.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await issue.locator("#issueRows").textContent(),/領収書/);
assert.equal(await issue.evaluate(k=>localStorage.getItem(k),issuanceMarker),"initialized");
assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-practice-register-marker-v1")),"initialized");
const issueCalls=externalCalls;
assert.equal(await issue.evaluate(async url=>{try{await fetch(url);return false}catch{return true}},foreign),true);
assert.equal(externalCalls,issueCalls);
await issue.reload();
await issue.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await issue.locator("#issueRows").textContent(),/領収書/);
// Phase 199: real encrypted download and recovery using only the packaged UI.
const snapshot=page=>page.evaluate(async()=>{
 const {openJournal}=await import("/journal.mjs");
 const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
 try{return {issuance:await db.readIssuanceLedger(),state:await db.recover(),cash:await db.readCash(),entries:await db.listEntries(),full:await db.readIssuanceTransferSnapshot(),fingerprint:await db.readIssuanceBackupFingerprint()}}finally{db.close()}
});
const source=await snapshot(issue),password="practice-package-recovery-test";
assert.equal(source.entries.length,1);
assert.ok(source.issuance.ledger.events.length>0);
await issue.locator("#issueBackupPassword").fill(password);
await issue.locator("#issueBackupRepeat").fill(password);
const download=issue.waitForEvent("download");
await issue.locator("#issueBackupSave").click();
const saved=await download,bytes=await readFile(await saved.path());
assert.match(saved.suggestedFilename(),/\.ogbpos$/);
assert.equal(bytes.subarray(0,8).toString(),"OGBIPK1\n");
await issue.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行"));
const sourceMeta=await issue.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
const input={name:saved.suggestedFilename(),mimeType:"application/octet-stream",buffer:bytes};
const recoveredContext=await browser.newContext();
try{
 const target=await recoveredContext.newPage();target.on("dialog",d=>d.accept());
 await target.goto(origin+"/issuance-practice.html");
 await target.locator("#issueInitialize").waitFor({state:"visible"});
 const marker=()=>target.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1"));
 const select=async(file,pw)=>{await target.locator("#issueBackupFile").setInputFiles(file);await target.locator("#issueBackupReadPassword").fill(pw)};
 const refused=async(file,pw)=>{
  await select(file,pw);await target.locator("#issueRestoreCheck").click();
  await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueRestoreControls").disabled);
  assert.equal(await target.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await marker(),null);assert.equal(await target.locator("#issueSample").isDisabled(),true);
 };
 assert.equal(await marker(),null);
 await refused({...input,buffer:bytes.subarray(0,bytes.length-1)},password);
 await refused(input,"wrong-package-password");
 await select(input,password);await target.locator("#issueRestoreCheck").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません")&&!document.getElementById("issueRestoreApply").disabled);
 assert.equal(await marker(),null);assert.equal(await target.locator("#issueSample").isDisabled(),true);
 await target.locator("#issueRestoreApply").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("復元完了")&&!document.getElementById("issueWorkspace").disabled);
 assert.deepEqual(await snapshot(target),source);
 await target.reload();
 await target.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認")&&!document.getElementById("issueWorkspace").disabled);
 assert.deepEqual(await snapshot(target),source);
 await select(input,password);await target.locator("#issueBackupVerify").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認")&&!document.getElementById("issueWorkspace").disabled);
 await select(input,password);await target.locator("#issueRestoreCheck").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await target.locator("#issueRestoreApply").isDisabled(),true);
 assert.deepEqual(await snapshot(target),source);
 assert.deepEqual(await snapshot(issue),source);
 assert.deepEqual(await issue.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]),sourceMeta);
 assert.equal(externalCalls,issueCalls);
 console.log("PASS "+name+" packaged encrypted download, truncated/wrong-password refusal, explicit independent restore, exact readback, restart and overwrite refusal");
// Phase 200: continue actual packaged UI operations after independent recovery.
const previousRecord=()=>target.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
const verifiedBefore=await previousRecord();
assert.ok(verifiedBefore.every(Boolean));
await target.locator("#issueSample").click();
await target.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
const pending=await snapshot(target);
assert.equal(pending.state.pending.kind,"sale");
assert.deepEqual(pending.entries,source.entries);
assert.equal(pending.state.nextSequence,source.state.nextSequence);
await target.locator("#issueCashConfirm").click();
await target.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
const sale=await snapshot(target),entry=sale.entries.find(e=>e.event.id===pending.state.pending.id);
assert.ok(entry);
assert.equal(entry.sequence,source.state.nextSequence);
assert.equal(sale.state.nextSequence,source.state.nextSequence+1);
assert.deepEqual(sale.entries.slice(0,-1),source.entries);
assert.equal(sale.cash.totals.expected,source.cash.totals.expected+110);
assert.equal(sale.state.pending,null);
const transactionRow=target.locator('#issueTransactions [data-transaction-id="'+entry.event.id+'"]');
assert.equal(await transactionRow.count(),1);
assert.match(await transactionRow.textContent(),new RegExp("取引 "+entry.sequence+" "));
await transactionRow.getByRole("button",{name:"取引を選択",exact:true}).click();
await target.waitForFunction(seq=>document.getElementById("issueSelectedTx").textContent.includes("取引 "+seq+" ")&&!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled,entry.sequence);
await target.locator("#issueMode").selectOption("receipt");
await target.locator("#issueRecipient").fill("復旧後の架空購入者");
await target.locator("#issuePreview").click();
await target.waitForFunction(()=>!document.getElementById("issueReview").hidden&&!document.getElementById("issueCommit").disabled);
await target.locator("#issueCommit").click();
await target.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了")&&!document.getElementById("issueWorkspace").disabled);
const issued=await snapshot(target),document=issued.issuance.ledger.events.at(-1).document;
assert.equal(document.transactionId,entry.event.id);
assert.equal(document.number,source.issuance.ledger.nextNumber);
assert.equal(issued.issuance.ledger.nextNumber,source.issuance.ledger.nextNumber+1);
assert.deepEqual(issued.issuance.ledger.events.slice(0,-1),source.issuance.ledger.events);
assert.deepEqual(issued.entries,sale.entries);
assert.deepEqual(issued.cash,sale.cash);
await target.locator("#issueClosingActual").fill(String(sale.cash.totals.expected));
assert.match(await target.locator("#issueClosingDifference").textContent(),/過不足：0円（一致）/);
await target.locator("#issueCloseDay").click();
await target.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験営業日を締めました")&&!document.getElementById("issueWorkspace").disabled);
const closed=await snapshot(target),day=closed.cash.book.days.at(-1);
assert.equal(day.close.actual,sale.cash.totals.expected);
assert.equal(day.close.difference,0);
assert.deepEqual(closed.entries,issued.entries);
assert.deepEqual(closed.issuance,issued.issuance);
assert.notEqual(closed.fingerprint,source.fingerprint);
assert.deepEqual(await previousRecord(),verifiedBefore);
await select(input,password);await target.locator("#issueBackupVerify").click();
await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
assert.deepEqual(await previousRecord(),verifiedBefore);
assert.deepEqual(await snapshot(target),closed);
const nextDownload=target.waitForEvent("download");
await target.locator("#issueBackupQuickSave").click();
const nextFile=await nextDownload,nextBytes=await readFile(await nextFile.path());
await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行")&&!document.getElementById("issueWorkspace").disabled);
assert.deepEqual(await previousRecord(),verifiedBefore);
await select({name:nextFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:nextBytes},"");
await target.locator("#issueBackupVerify").click();
await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認")&&!document.getElementById("issueWorkspace").disabled);
const verifiedAfter=await previousRecord();
assert.notDeepEqual(verifiedAfter,verifiedBefore);
assert.equal(JSON.parse(verifiedAfter[1]).fingerprint,closed.fingerprint);
await target.reload();
await target.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認")&&!document.getElementById("issueWorkspace").disabled);
assert.deepEqual(await snapshot(target),closed);
assert.deepEqual(await previousRecord(),verifiedAfter);
assert.match(await target.locator("#issueBackupCheckState").textContent(),/照合記録と一致しました/);
assert.deepEqual(await snapshot(issue),source);
assert.deepEqual(await issue.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]),sourceMeta);
assert.equal(externalCalls,issueCalls);
console.log("PASS "+name+" final packaged recovery continuation: sequential sale and receipt, zero cash difference, stale file rejected, fresh backup verified, restart exact and source unchanged");

}finally{await recoveredContext.close()}
const foreignAfter=await main.evaluate(async({marker,dbName})=>{
 const db=await new Promise((resolve,reject)=>{const req=indexedDB.open(dbName);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 try{
  const data=await new Promise((resolve,reject)=>{const tx=db.transaction("sentinel","readonly"),req=tx.objectStore("sentinel").get("record");tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error)});
  return {marker:localStorage.getItem(marker),check:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),version:db.version,data,stores:Array.from(db.objectStoreNames)}
 }finally{db.close()}
},{marker:issuanceMarker,dbName:issuanceName});
assert.deepEqual(foreignAfter,{...foreignBefore,data:"foreign-data",stores:["sentinel"]});
for(const path of ["/tools/assets/pos-practice-receiver.mjs","/tools/assets/pos-practice-inventory.mjs","/scripts/test_pos_journal_browser.mjs"]){assert.equal((await context.request.get(origin+path)).status(),404)}
console.log("PASS "+name+" packaged issuance sale and receipt, independent origin sentinel DB and metadata unchanged, outbound blocked and receiver files unavailable");
await context.close();console.log("PASS "+name+" isolated package, origin storage separation, CSP blocked outbound request, no repository files exposed")}finally{await browser.close()}}}finally{pos.close();other.close();await rm(dir,{recursive:true,force:true})}
