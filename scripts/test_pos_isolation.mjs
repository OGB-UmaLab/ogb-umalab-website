import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import http from "node:http";
import {build,headers} from "./build_pos_practice_package.mjs";
const dir=await mkdtemp(join(tmpdir(),"ogb-pos-package-")),policy=await build(dir),files=new Set(policy.files);let externalCalls=0;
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
