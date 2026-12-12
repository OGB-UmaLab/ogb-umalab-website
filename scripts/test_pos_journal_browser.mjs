import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import http from 'node:http';
import fs from 'node:fs/promises';
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');if(url.pathname==='/pos-dev/practice-sw.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-cache','Content-Security-Policy':"default-src 'none'; connect-src 'self'"});res.end(await fs.readFile('.'+url.pathname));return}if(['/pos-dev/practice.html','/pos-dev/practice.css','/pos-dev/practice.mjs','/pos-dev/issuance-practice.html','/pos-dev/issuance-practice.mjs','/pos-dev/issuance-practice.css','/pos-dev/recovery.html','/pos-dev/recovery.mjs'].includes(url.pathname)){res.writeHead(200,{'Content-Type':url.pathname.endsWith('.html')?'text/html; charset=utf-8':url.pathname.endsWith('.css')?'text/css':'text/javascript','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});res.end(await fs.readFile('.'+url.pathname));return}if(url.pathname==='/pos-dev/issuance-print.css'){res.writeHead(200,{'Content-Type':'text/css; charset=utf-8','X-Content-Type-Options':'nosniff'});res.end(await fs.readFile('.'+url.pathname));return}if(url.pathname==='/issuance-print-test'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});res.end('<!doctype html><meta charset="utf-8"><title>Isolated issuance print test</title><link rel="stylesheet" href="/pos-dev/issuance-print.css">');return}if(url.pathname==='/inventory-test'){const page=await fs.readFile('tools/inventory-movement/index.html','utf8'),panel=page.match(/<details id="posStockPractice"[\s\S]*?<\/details>/)?.[0];if(!panel)throw Error("Inventory panel missing");res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset=utf-8>'+panel+'<script type="module" src="/tools/assets/pos-practice-inventory.mjs"></script>');return}if(url.pathname==='/receiver-test'){const page=await fs.readFile('tools/business/small-shop/index.html','utf8'),panel=page.match(/<details id="posPracticeReceive"[\s\S]*?<\/details>/)?.[0];if(!panel)throw Error("Receiver panel missing");res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset=utf-8>'+panel+'<script type="module" src="/tools/assets/pos-practice-receiver.mjs"></script>');return}if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'"});res.end('<!doctype html><meta charset=utf-8><title>POS journal test</title>');return}if(!['/pos-dev/journal.mjs','/pos-dev/issuance-simulation.mjs','/pos-dev/return-issuance-simulation.mjs','/pos-dev/issuance-backup.mjs','/pos-dev/issuance-search.mjs','/pos-dev/issuance-print.mjs','/pos-dev/core.mjs','/pos-dev/backup.mjs','/pos-dev/backup-crypto.mjs','/pos-dev/catalog.mjs','/pos-dev/full-backup.mjs','/pos-dev/cashbook.mjs','/pos-dev/transfer.mjs','/tools/assets/pos-practice-receiver.mjs','/tools/assets/pos-practice-inventory.mjs'].includes(url.pathname)){res.writeHead(404);res.end();return}res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await fs.readFile('.'+url.pathname))}catch{res.writeHead(500);res.end()}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
try{for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){const b=await engine.launch();try{
// Phase 2 step 2: characterize existing layout before modifying product UI.
// Overflow and initial visibility are baseline observations, not pass/fail thresholds yet.
const viewportsPhase2=[[1280,800],[1366,768],[1920,1080],[1024,768],[768,1024],[390,844]];
const phase2Measure=async(page,stage,ids)=>{
 await page.evaluate(()=>window.scrollTo(0,0));
 const metrics=await page.evaluate(({stage,ids})=>{
  const root=document.documentElement,w=root.clientWidth,h=root.clientHeight;
  const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";
  const rect=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height),inInitialViewport:r.top>=0&&r.left>=0&&r.right<=w+1&&r.bottom<=h+1}};
  const controls=ids.map(id=>{const e=document.getElementById(id);return e&&visible(e)?{id,...rect(e),disabled:e.matches(":disabled")}: {id,visible:false}});
  const overflow=[...document.querySelectorAll("main *")].filter(e=>{if(!visible(e))return false;const r=e.getBoundingClientRect();return r.right>w+1||r.left< -1}).slice(0,20).map(e=>({tag:e.tagName,id:e.id||null,text:(e.textContent||"").trim().slice(0,70),...rect(e)}));
  return {stage,viewport:{width:w,height:h},documentWidth:root.scrollWidth,documentHeight:root.scrollHeight,horizontalOverflow:Math.max(0,root.scrollWidth-w),controls,overflow};
 },{stage,ids});
 console.log("POS_PHASE2_LAYOUT "+name+" "+JSON.stringify(metrics));
};
for(const [width,height] of viewportsPhase2){
 const ctx=await b.newContext({viewport:{width,height}});
 try{
  const u=await ctx.newPage();await u.goto(origin+"/pos-dev/practice.html");await u.locator("#checkout").waitFor({state:"visible"});
  await phase2Measure(u,"register-initial",["refresh","barcodeInput","barcodeAdd","search","received","prepare","master","cashPanel","history","backupPanel"]);
  assert.equal(await u.evaluate(()=>["status","capacityAlert","pending","checkout","practiceModeLinks","documentArchivePanel","offlinePanel","backupPanel"].every((id,i,ids)=>i===0||Boolean(document.getElementById(ids[i-1]).compareDocumentPosition(document.getElementById(id))&Node.DOCUMENT_POSITION_FOLLOWING))),true,"Checkout must precede administration without moving safety messages after checkout");
  const jump=(id,focus)=>u.locator('#practiceNav button[data-pos-jump="'+id+'"]'+(focus?'[data-pos-focus="'+focus+'"]':''));
  assert.match(await u.locator("#setupStepsHelp").innerText(),/カテゴリー.*販売商品.*開始現金/);assert.match(await u.locator("#productChoiceHelp").innerText(),/1点追加/);assert.match(await u.locator("#cartHelp").innerText(),/数量を変更/);assert.match(await u.locator("#paymentHelp").innerText(),/次の画面.*確認.*確定/);
  // Cross-panel navigation: return restores the source menu focus without closing or saving.
  for(const id of ["master","cashPanel","history","fiscalPanel","backupPanel","transferPanel","offlinePanel"]){
   await jump(id).click();
   const panel=u.locator("#"+id),ret=panel.locator('[data-pos-return="'+id+'"]');
   assert.equal(await ret.isVisible(),true);await ret.scrollIntoViewIfNeeded();
   assert.ok(await ret.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=document.documentElement.clientWidth+1}));
   await ret.click();assert.equal(await jump(id).evaluate(e=>e===document.activeElement),true);
   if(await panel.evaluate(e=>e.tagName==="DETAILS")){assert.equal(await panel.evaluate(e=>e.open),true);await panel.locator(":scope > summary").click();}
  }
  await jump("transferPanel").click();const transferStart=u.locator("#transferFrom"),previousStart=await transferStart.inputValue();await transferStart.fill("2000-01-01");await u.locator('[data-pos-return="transferPanel"]').click();assert.equal(await transferStart.inputValue(),"2000-01-01");await transferStart.fill(previousStart);await u.locator("#transferPanel > summary").click();
  assert.equal(await u.locator("#historyRows .history-row").count(),0);
  console.log("PASS "+name+" phase2 cross-panel navigation, return focus and unsaved input retention "+width+"x"+height);
  await jump("checkout","received").click();assert.equal(await u.evaluate(()=>document.activeElement.id),"received");
  await jump("master").click();assert.equal(await u.locator("#master").evaluate(e=>e.open),true);assert.equal(await u.locator("#master summary").evaluate(e=>document.activeElement===e),true);await u.locator("#master summary").click();
  await u.locator("#master summary").click();await u.locator("#sample").click();await u.locator('[data-sku="D001"]').waitFor({state:"visible"});await u.locator("#master summary").click();
  await u.locator("#barcodeInput").focus();await u.keyboard.press("Tab");assert.equal(await u.evaluate(()=>document.activeElement.id),"barcodeAdd");
  await u.locator("#barcodeInput").fill("4901234567894");await u.locator("#barcodeInput").press("Enter");assert.equal(await u.locator("#total").innerText(),"400円");assert.equal(await u.evaluate(()=>document.activeElement.id),"barcodeInput");
  await phase2Measure(u,"register-cart",["barcodeInput","barcodeAdd","search","cart","total","received","exactCash","prepare"]);
  const edit=u.locator('[data-cart-edit="0"]'),plus=u.locator('[data-cart-row="0"] [data-cart-adjust="1"]'),minus=u.locator('[data-cart-row="0"] [data-cart-adjust="-1"]');
  assert.equal(await edit.evaluate(e=>e.open),false);assert.equal(await u.locator('[data-discount="0"]').isVisible(),false);
  await plus.focus();await u.keyboard.press("Enter");assert.equal(await u.locator("#total").innerText(),"800円");assert.equal(await plus.evaluate(e=>document.activeElement===e),true);
  await minus.click();assert.equal(await u.locator("#total").innerText(),"400円");
  await u.locator('[data-sku="D001"]').click();assert.equal(await u.locator("#total").innerText(),"800円");await minus.click();assert.equal(await u.locator("#total").innerText(),"400円");
  await edit.locator("summary").click();const qty=u.locator('[data-quantity="0"]');await qty.fill("0");await qty.press("Enter");assert.equal(await u.locator("#total").innerText(),"400円");assert.equal(await edit.evaluate(e=>e.open),true);
  await qty.fill("2");await qty.press("Enter");assert.equal(await u.locator("#total").innerText(),"800円");assert.equal(await edit.evaluate(e=>e.open),false);assert.equal(await edit.locator("summary").evaluate(e=>document.activeElement===e),true);
  await minus.click();await edit.locator("summary").click();await u.locator('[data-discount="0"]').fill("50");await u.locator('[data-discount="0"]').press("Enter");assert.equal(await u.locator("#total").innerText(),"350円");
  await edit.locator("summary").click();await u.locator('[data-discount-percent="0"]').fill("10");await u.locator('[data-discount-percent="0"]').press("Enter");assert.equal(await u.locator("#total").innerText(),"360円");
  await edit.locator("summary").click();await u.locator('[data-discount="0"]').fill("0");await u.locator('[data-discount="0"]').press("Enter");assert.equal(await u.locator("#total").innerText(),"400円");
  console.log("PASS "+name+" phase2 compact cart, repeated quantity focus, invalid quantity refusal and keyboard discount "+width+"x"+height);
  const layout=await u.evaluate(()=>{const r=document.getElementById("cart"),p=document.getElementById("prepare"),c=document.getElementById("checkout");return {columns:getComputedStyle(c).gridTemplateColumns.split(" ").length,cartScroll:getComputedStyle(r).overflowY,cartHeight:r.clientHeight,cartContent:r.scrollHeight,buttonTop:p.getBoundingClientRect().top,viewport:document.documentElement.clientHeight}});
  assert.equal(layout.columns,width>=900?2:1,"Checkout column count");
  assert.equal(layout.cartScroll,width>=900&&height>=600?"auto":"visible","Responsive cart scroll");
  assert.equal(await u.locator("#cart").getAttribute("tabindex"),"0");
  await u.locator("#cart").focus();assert.equal(await u.evaluate(()=>document.activeElement.id),"cart");
  console.log("POS_PHASE2_CHECKOUT "+name+" "+JSON.stringify({width,height,...layout}));
  const received=u.locator("#received"),prepare=u.locator("#prepare"),payStatus=u.locator("#paymentStatus");
  const contrast=async(locator,parent=false)=>locator.evaluate((e,parent)=>{const rgb=s=>s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(Number),lum=c=>rgb(c).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0),fg=lum(getComputedStyle(e).color),bg=lum(getComputedStyle(parent?e.parentElement:e).backgroundColor);return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)},parent);
  assert.ok(await contrast(u.locator("#total"),true)>=4.5);assert.ok(await contrast(u.locator("#change"),true)>=4.5);assert.ok(await contrast(prepare)>=4.5);
  await received.fill("100");assert.equal(await prepare.isDisabled(),true);assert.equal(await payStatus.innerText(),"不足金額 300円");assert.equal(await received.getAttribute("aria-invalid"),"true");await received.press("Enter");assert.equal(await u.locator("#pending").isHidden(),true);
  assert.equal(await payStatus.getAttribute("data-state"),"error");assert.ok(await contrast(payStatus)>=4.5);assert.ok(await contrast(prepare)>=4.5);
  await received.fill("abc");assert.equal(await prepare.isDisabled(),true);assert.match(await payStatus.innerText(),/整数/);
  await u.locator('[data-cash-amount="5000"]').click();assert.equal(await received.inputValue(),"5000");assert.equal(await u.locator("#change").innerText(),"4,600円");
  await u.locator('[data-cash-amount="10000"]').click();assert.equal(await received.inputValue(),"10000");assert.equal(await u.locator("#change").innerText(),"9,600円");
  await u.locator("#clearReceived").click();assert.equal(await received.inputValue(),"");assert.equal(await prepare.isDisabled(),true);assert.equal(await u.locator("#total").innerText(),"400円");
  await u.locator("#exactCash").click();assert.equal(await received.inputValue(),"400");assert.equal(await u.locator("#change").innerText(),"0円");
  await u.locator('[data-cash-amount="1000"]').click();assert.equal(await received.inputValue(),"1000");assert.equal(await u.locator("#change").innerText(),"600円");assert.equal(await received.getAttribute("aria-invalid"),"false");
  assert.equal(await u.locator("#historyRows").innerText(),"");await received.press("Enter");assert.equal(await u.evaluate(()=>document.activeElement.id),"prepare");assert.equal(await u.locator("#pending").isHidden(),true);
  await u.keyboard.press("Enter");await u.locator("#pending").waitFor({state:"visible"});assert.match(await u.locator("#pendingSummary").innerText(),/400円.*1,000円.*600円/);
  const confirmAction=u.locator("#confirmCash"),cancelAction=u.locator("#abandonCash");
  assert.ok(await contrast(confirmAction)>=4.5);assert.ok(await contrast(cancelAction)>=4.5);assert.notEqual(await confirmAction.evaluate(e=>getComputedStyle(e).backgroundColor),await cancelAction.evaluate(e=>getComputedStyle(e).backgroundColor));assert.match(await confirmAction.innerText(),/会計確定/);assert.match(await cancelAction.innerText(),/会計中止/);console.log("PASS "+name+" phase2 readable amounts, warning contrast and distinct confirmation actions "+width+"x"+height);
  console.log("PASS "+name+" phase2 cash entry shortcuts, insufficient and invalid refusal, explicit two-stage checkout "+width+"x"+height);
  assert.match(await u.locator("#pendingHelp").innerText(),/販売.*返品.*会計確定.*会計中止.*分からない場合は、どちらも押さず確認/);assert.equal(await u.locator("#checkout").isHidden(),true);assert.equal(await u.locator("#historyRows .history-row").count(),0);
  await phase2Measure(u,"register-pending",["confirmCash","abandonCash","prepare"]);
  assert.equal(await jump("checkout","received").isDisabled(),true);assert.equal(await jump("master").isDisabled(),true);for(const id of ["cashPanel","history","fiscalPanel","backupPanel","transferPanel","offlinePanel"])assert.equal(await jump(id).isDisabled(),true);
  await jump("pending").click();assert.equal(await u.evaluate(()=>document.activeElement.id),"pending-title");assert.equal(await u.locator("#checkout").isHidden(),true);
  await u.reload();await u.locator("#pending").waitFor({state:"visible"});assert.equal(await u.locator("#completedSale").isHidden(),true);await u.locator("#confirmCash").click();await u.locator("#checkout").waitFor({state:"visible"});assert.match(await u.locator("#historyRows").innerText(),/400円/);
  await u.locator("#completedSale").waitFor({state:"visible"});assert.equal(await u.locator("#completedSaleNumber").innerText(),"保存済み取引 #1");assert.equal(await u.locator("#completedSaleTotal").innerText(),"400円");assert.equal(await u.locator("#completedSaleReceived").innerText(),"1,000円");assert.equal(await u.locator("#completedSaleChange").innerText(),"600円");
  assert.equal(await u.locator("#total").innerText(),"0円");assert.equal(await u.locator("#received").inputValue(),"");
  await u.locator("#completedSaleReceipt").click();await u.locator("#receipt").waitFor({state:"visible"});assert.match(await u.locator("#receiptLines").innerText(),/取引 #1/);assert.match(await u.locator("#receiptLines").innerText(),/合計 400円/);assert.equal(await u.locator("#nextCustomer").isDisabled(),true);
  const paper=u.locator("#receiptPaperBody");assert.equal(await u.locator("#receiptPaper").inputValue(),"a4");const receiptContents=await u.locator("#receiptLines").innerText();
  await u.locator("#receiptPaper").selectOption("58");assert.equal(await paper.getAttribute("data-paper"),"58");assert.ok(Math.abs(await paper.evaluate(e=>e.getBoundingClientRect().width)-48*96/25.4)<2);assert.equal(await u.locator("#receiptLines").innerText(),receiptContents);
  await u.locator("#receiptPaper").selectOption("80");assert.equal(await paper.getAttribute("data-paper"),"80");assert.ok(Math.abs(await paper.evaluate(e=>e.getBoundingClientRect().width)-72*96/25.4)<2);await u.locator("#receiptSwitch").click();assert.equal(await u.locator("#receiptTitle").innerText(),"練習領収書");assert.equal(await u.locator("#receiptLines").innerText(),receiptContents);
  await u.emulateMedia({media:"print"});assert.equal(await u.locator("#practiceNav").isHidden(),true);assert.equal(await u.locator("#receiptLayoutControls").isHidden(),true);assert.equal(await u.locator(".receipt-invalid").isVisible(),true);assert.equal(await paper.isVisible(),true);await u.emulateMedia({media:"screen"});
  await u.evaluate(()=>{window.__phase2PrintCalls=0;window.print=()=>{window.__phase2PrintCalls++}});await u.locator("#receiptPrint").click();assert.equal(await u.evaluate(()=>window.__phase2PrintCalls),1);assert.match(await u.locator("#receiptPrintStatus").innerText(),/完了は確認できません/);assert.equal(await u.locator("#historyRows .history-row").count(),1);
  await u.locator("#receiptPaper").selectOption("a4");assert.equal(await paper.getAttribute("data-paper"),"a4");assert.equal(await u.locator("#receiptPrintStatus").innerText(),"");console.log("PASS "+name+" phase2 simulated receipt widths, practice warning, print media and request only "+width+"x"+height);
  await u.locator("#receiptClose").click();await u.locator("#nextCustomer").click();assert.equal(await u.locator("#completedSale").isHidden(),true);assert.equal(await u.evaluate(()=>document.activeElement.id),"barcodeInput");
  await u.locator('[data-sku="D001"]').click();assert.equal(await u.locator("#total").innerText(),"400円");await u.locator("#exactCash").click();await u.locator("#prepare").click();await u.locator("#pending").waitFor({state:"visible"});assert.equal(await u.locator("#completedSale").isHidden(),true);
  await u.locator("#confirmCash").click();await u.locator("#completedSale").waitFor({state:"visible"});assert.equal(await u.locator("#completedSaleNumber").innerText(),"保存済み取引 #2");
  await u.locator('[data-sku="D001"]').click();assert.equal(await u.locator("#completedSale").isHidden(),true);await u.locator('[data-cart-row="0"] [data-cart-adjust="-1"]').click();assert.equal(await u.locator("#total").innerText(),"0円");assert.equal(await u.locator("#completedSale").isHidden(),true);await u.reload();await u.locator("#checkout").waitFor({state:"visible"});assert.equal(await u.locator("#completedSale").isHidden(),true);assert.equal(await u.locator("#historyRows .history-row").count(),2);
  console.log("PASS "+name+" phase2 saved-sale confirmation, exact receipt, next customer and transient state "+width+"x"+height);
  await jump("history").click();await u.locator("#historyToday").click();await u.waitForFunction(()=>!document.getElementById("historyToday").disabled&&document.getElementById("historyInfo").textContent==="2件表示");assert.equal(await u.locator("#historyDate").inputValue(),await u.evaluate(()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())));
  await u.locator("#historyNumber").fill("1");await u.locator("#historyNumber").press("Enter");await u.waitForFunction(()=>!document.getElementById("historySearch").disabled&&document.getElementById("historyInfo").textContent==="1件表示");
  assert.equal(await u.locator('[data-sequence="2"]').count(),0);await u.locator('[data-sequence="1"]').click();await u.waitForFunction(()=>document.querySelector('[data-sequence="1"]')?.getAttribute("aria-current")==="true");assert.match(await u.locator("#selectedTransactionSummary").innerText(),/取引 #1/);assert.equal(await u.evaluate(()=>document.activeElement.id),"transactionDetailHeading");
  assert.equal(await u.locator("#startReturn").isDisabled(),true);await u.locator("#returnReason").selectOption("customer-return");assert.equal(await u.locator("#startReturn").isDisabled(),false);
  u.once("dialog",d=>d.dismiss());await u.locator("#startReturn").click();await u.waitForFunction(()=>!document.getElementById("startReturn").disabled);assert.equal(await u.locator("#pending").isHidden(),true);
  await u.locator("#closeDetail").click();assert.equal(await u.locator("#transactionDetail").isHidden(),true);assert.equal(await u.locator('[data-sequence="1"]').getAttribute("aria-current"),null);assert.equal(await u.locator('[data-sequence="1"]').evaluate(e=>e===document.activeElement),true);
  await u.locator("#historyReset").click();await u.waitForFunction(()=>!document.getElementById("historyReset").disabled&&document.getElementById("historyInfo").textContent==="2件表示");await u.locator('[data-sequence="2"]').click();await u.waitForFunction(()=>document.querySelector('[data-sequence="2"]')?.getAttribute("aria-current")==="true");assert.match(await u.locator("#selectedTransactionSummary").innerText(),/取引 #2/);assert.equal(await u.locator("#returnReason").inputValue(),"");
  await u.locator('[data-sku="D001"]').click();assert.match(await u.locator("#returnAvailability").innerText(),/会計中/);assert.equal(await u.locator("#startReturn").isDisabled(),true);await u.locator('[data-cart-row="0"] [data-cart-adjust="-1"]').click();await u.locator("#closeDetail").click();
  console.log("PASS "+name+" phase2 history date shortcut, exact search, selected row, return cancellation and cart lock "+width+"x"+height);
  await u.locator("#master summary").click();await phase2Measure(u,"register-product-settings",["sku","productName","price","saveProduct"]);
  assert.match(await u.locator("#masterCategoryInfo").innerText(),/登録 2件/);assert.equal(await u.locator("#masterRows .master-row").count(),4);
  await u.locator("#masterCategoryFilter").selectOption({label:"飲料"});assert.equal(await u.locator("#masterRows .master-row").count(),2);
  await u.locator("#masterSearch").fill("4901234567894");assert.equal(await u.locator("#masterRows .master-row").count(),1);
  await u.locator('[data-edit-sku="D001"]').click();assert.match(await u.locator("#masterEditInfo").innerText(),/D001.*コーヒー/);assert.equal(await u.locator("#sku").evaluate(e=>e.readOnly),true);
  await u.locator("#productName").fill("保存しない変更");await u.locator("#cancelProductEdit").click();assert.equal(await u.locator("#masterEditInfo").innerText(),"");assert.equal(await u.locator("#sku").evaluate(e=>e.readOnly),false);
  await u.locator("#masterActiveFilter").selectOption("inactive");assert.equal(await u.locator("#masterRows .master-row").count(),0);
  await u.locator("#masterFilterReset").click();assert.equal(await u.locator("#masterRows .master-row").count(),4);
  u.once("dialog",d=>d.accept());await u.locator('[data-toggle-sku="D001"]').click();await u.waitForFunction(()=>!document.querySelector('[data-sku="D001"]')&&!document.getElementById("masterActiveFilter").disabled);
  await u.locator("#masterActiveFilter").selectOption("inactive");assert.equal(await u.locator("#masterRows .master-row").count(),1);assert.match(await u.locator("#masterRows").innerText(),/D001.*販売停止/s);
  u.once("dialog",d=>d.accept());await u.locator('[data-toggle-sku="D001"]').click();await u.waitForFunction(()=>!!document.querySelector('[data-sku="D001"]')&&!document.getElementById("masterActiveFilter").disabled);
  assert.equal(await u.locator("#masterRows .master-row").count(),0);await u.locator("#masterFilterReset").click();assert.equal(await u.locator("#masterRows .master-row").count(),4);
  assert.equal(await u.locator("#historyRows .history-row").count(),2);
  console.log("PASS "+name+" phase2 catalog category and state filters, exact barcode search, cancel edit and suspend resume "+width+"x"+height);
  await u.locator("#master summary").click();await jump("transferPanel").click();
  const importCsv="SKU,商品名,仕入単価,販売価格,出品先,出品状況\nP101,移行試験A,20,100,店舗,出品中\nP102,移行試験B,30,200,店舗,準備中\nP103,移行試験C,40,300,店舗,出品中\nP104,移行試験D,50,400,店舗,出品停止\nP105,移行試験E,60,500,店舗,販売終了\nP106,移行試験F,70,600,店舗,出品中";
  await u.locator("#productCsv").setInputFiles({name:"phase2-import.csv",mimeType:"text/csv",buffer:Buffer.from(importCsv)});await u.locator("#importCategory").selectOption({label:"飲料"});await u.locator("#importTax").selectOption("10");await u.locator("#importPriceConfirmed").check();await u.locator("#importActive").check();
  await u.locator("#previewProducts").click();await u.waitForFunction(()=>!document.getElementById("applyProducts").disabled);assert.equal(await u.locator("#productImportRows .product-import-row").count(),6);assert.match(await u.locator("#productImportSummary").innerText(),/新規 6件.*販売中 3件.*販売停止 3件.*登録後 10件/);assert.match(await u.locator("#productImportRows").innerText(),/P106.*600円/s);assert.equal(await u.locator('[data-sku="P101"]').count(),0);
  await u.locator("#importTax").selectOption("8");assert.equal(await u.locator("#productImportPreview").isHidden(),true);assert.equal(await u.locator("#applyProducts").isDisabled(),true);
  await u.locator("#importTax").selectOption("10");await u.locator("#previewProducts").click();await u.waitForFunction(()=>!document.getElementById("applyProducts").disabled);
  await u.locator('[data-sku="D001"]').click();assert.equal(await u.locator("#applyProducts").isDisabled(),true);assert.match(await u.locator("#productImportBlock").innerText(),/会計明細/);await u.locator('[data-cart-row="0"] [data-cart-adjust="-1"]').click();assert.equal(await u.locator("#applyProducts").isDisabled(),false);
  u.once("dialog",d=>d.dismiss());await u.locator("#applyProducts").click();await u.waitForFunction(()=>!document.getElementById("applyProducts").disabled);assert.equal(await u.locator('[data-sku="P101"]').count(),0);
  u.once("dialog",d=>d.accept());await u.locator("#applyProducts").click();await u.waitForFunction(()=>!!document.querySelector('[data-sku="P101"]')&&document.getElementById("productImportPreview").hidden);assert.equal(await u.locator('[data-sku="P102"]').count(),0);assert.equal(await u.locator('[data-sku="P106"]').count(),1);
  await u.locator("#productCsv").setInputFiles({name:"duplicate.csv",mimeType:"text/csv",buffer:Buffer.from(importCsv)});await u.locator("#previewProducts").click();await u.waitForFunction(()=>!document.getElementById("previewProducts").disabled&&document.getElementById("status").textContent.includes("重複"));assert.equal(await u.locator("#productImportPreview").isHidden(),true);assert.equal(await u.locator("#applyProducts").isDisabled(),true);
  await u.locator("#transferPanel summary").click();await u.locator("#master summary").click();assert.equal(await u.locator("#masterRows .master-row").count(),10);assert.equal(await u.locator("#historyRows .history-row").count(),2);
  console.log("PASS "+name+" phase2 complete CSV preview, invalidate on change, cart lock, cancel, import and duplicate refusal "+width+"x"+height);
  assert.equal(await u.locator("#setupGuide").isVisible(),true);assert.match(await u.locator("#setupProductState").innerText(),/販売可能 7件/);assert.equal(await u.locator("#setupDayState").innerText(),"未登録");
  await u.locator("#setupDayGo").click();assert.equal(await u.evaluate(()=>document.activeElement.id),"openingCash");assert.equal(await u.locator("#cashPanel").evaluate(e=>e.open),true);
  await u.locator("#openingCash").fill("1000");u.once("dialog",d=>d.dismiss());await u.locator("#openDay").click();await u.waitForFunction(()=>!document.getElementById("openDay").disabled);assert.equal(await u.locator("#setupDayState").innerText(),"未登録");
  u.once("dialog",d=>d.accept());await u.locator("#openDay").click();await u.waitForFunction(()=>document.getElementById("cashDayStatus").textContent.includes("営業中")&&!document.getElementById("refresh").disabled);assert.equal(await u.locator("#setupGuide").isHidden(),true);
  await u.reload();await u.locator("#checkout").waitFor({state:"visible"});assert.equal(await u.locator("#setupGuide").isHidden(),true);assert.equal(await u.locator("#historyRows .history-row").count(),2);
  console.log("PASS "+name+" phase2 live setup guidance, opening cash cancellation, start and reload "+width+"x"+height);
  await jump("cashPanel").click();const cashExpected=async()=>Number((await u.locator("#cashTotals .cash-expected").innerText()).replace(/[^0-9-]/g,"")),beforeCash=await cashExpected();
  assert.equal(await u.locator("#prepareMovement").isDisabled(),true);await u.locator("#movementKind").selectOption("in");await u.locator("#movementAmount").fill("0");await u.locator("#movementReason").fill("練習釣銭補充");assert.equal(await u.locator("#prepareMovement").isDisabled(),true);
  await u.locator("#movementAmount").fill("200");assert.equal(await u.locator("#movementEstimate").isVisible(),true);assert.equal(Number((await u.locator("#movementAfter").innerText()).replace(/[^0-9-]/g,"")),beforeCash+200);assert.equal(await cashExpected(),beforeCash);
  await u.locator('[data-sku="D001"]').click();assert.equal(await u.locator("#prepareMovement").isDisabled(),true);assert.equal(await u.locator("#closeDay").isDisabled(),true);assert.equal(await u.locator("#movementEstimate").isHidden(),true);await u.locator('[data-cart-row="0"] [data-cart-adjust="-1"]').click();assert.equal(await u.locator("#prepareMovement").isDisabled(),false);
  await u.locator("#prepareMovement").click();await u.locator("#movementPending").waitFor({state:"visible"});assert.equal(await u.locator("#checkout").isHidden(),true);assert.equal(await cashExpected(),beforeCash);assert.match(await u.locator("#movementSummary").innerText(),/入金 200円/);
  await u.reload();await jump("movementPending").click();await u.locator("#movementPending").waitFor({state:"visible"});assert.equal(await u.locator("#movementEstimate").isHidden(),true);await u.locator("#confirmMovement").click();await u.locator("#checkout").waitFor({state:"visible"});assert.equal(await cashExpected(),beforeCash+200);
  await u.locator("#movementKind").selectOption("out");await u.locator("#movementAmount").fill("50");await u.locator("#movementReason").fill("練習出金");assert.equal(Number((await u.locator("#movementAfter").innerText()).replace(/[^0-9-]/g,"")),beforeCash+150);await u.locator("#prepareMovement").click();await u.locator("#movementPending").waitFor({state:"visible"});u.once("dialog",d=>d.accept());await u.locator("#abandonMovement").click();await u.locator("#checkout").waitFor({state:"visible"});assert.equal(await cashExpected(),beforeCash+200);assert.equal(await u.locator("#movementAmount").inputValue(),"");assert.equal(await u.locator("#movementReason").inputValue(),"");assert.equal(await u.locator("#historyRows .history-row").count(),2);
  await u.locator("#cashPanel summary").click();
  console.log("PASS "+name+" phase2 cash movement estimate, cart lock, restart confirmation and cancellation "+width+"x"+height);
  await jump("cashPanel").click();const closingCash=await cashExpected();assert.ok(closingCash>=50);const actual=u.locator("#actualCash"),close=u.locator("#closeDay"),closeEstimate=u.locator("#closingEstimate");
  assert.equal(await actual.inputValue(),"");assert.equal(await close.isDisabled(),true);await actual.fill("abc");assert.equal(await close.isDisabled(),true);assert.equal(await actual.getAttribute("aria-invalid"),"true");
  await actual.fill(String(closingCash));assert.equal(await closeEstimate.getAttribute("data-balance"),"match");assert.equal(await u.locator("#closingDifference").innerText(),"0円");
  await actual.fill(String(closingCash+100));assert.equal(await closeEstimate.getAttribute("data-balance"),"difference");assert.equal(Number((await u.locator("#closingDifference").innerText()).replace(/[^0-9-]/g,"")),100);
  await actual.fill(String(closingCash-50));assert.equal(Number((await u.locator("#closingDifference").innerText()).replace(/[^0-9-]/g,"")),-50);assert.equal(await close.isDisabled(),false);assert.equal(await u.locator("#closeBackupFlow").isHidden(),true);
  await u.locator('[data-sku="D001"]').click();assert.equal(await close.isDisabled(),true);assert.equal(await closeEstimate.isHidden(),true);await u.locator('[data-cart-row="0"] [data-cart-adjust="-1"]').click();assert.equal(await close.isDisabled(),false);
  u.once("dialog",d=>d.dismiss());await close.click();await u.waitForFunction(()=>!document.getElementById("closeDay").disabled);assert.equal(await u.locator("#closeBackupFlow").isHidden(),true);assert.match(await u.locator("#cashDayStatus").innerText(),/営業中/);
  u.once("dialog",d=>d.accept());await close.click();await u.waitForFunction(()=>document.getElementById("cashDayStatus").textContent.includes("締め済み")&&!document.getElementById("refresh").disabled);assert.equal(await closeEstimate.isHidden(),true);assert.match(await u.locator("#closingSavedSummary").innerText(),/過不足 -50円/);assert.match(await u.locator("#closeBackupState").innerText(),/未確認/);assert.equal(await actual.inputValue(),"");
  await u.reload();await u.locator("#checkout").waitFor({state:"visible"});await jump("cashPanel").click();assert.match(await u.locator("#closingSavedSummary").innerText(),/過不足 -50円/);assert.match(await u.locator("#closeBackupState").innerText(),/未確認/);await u.locator("#closeBackupGo").click();assert.equal(await u.locator("#backupPanel").evaluate(e=>e.open),true);assert.equal(await u.evaluate(()=>document.activeElement.id),"saveBackup");assert.equal(await u.locator("#historyRows .history-row").count(),2);
  await u.locator("#cashPanel summary").click();
  console.log("PASS "+name+" phase2 closing actual count, signed variance, cancel, saved closing and backup route "+width+"x"+height);
  await jump("fiscalPanel").click();const reportDate=await u.evaluate(()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));await u.locator("#fiscalYear").fill(reportDate.slice(0,4));await u.locator("#fiscalMonth").selectOption("1");await u.locator("#fiscalCurrent").click();await u.waitForFunction(()=>!document.getElementById("fiscalViewMonth").disabled&&!document.getElementById("fiscalOverview").hidden);
  assert.match(await u.locator("#fiscalStatus").innerText(),/差引売上 800円/);assert.equal(await u.locator("#fiscalViewMonth").inputValue(),reportDate.slice(0,7));const fiscalDay=u.locator('[data-fiscal-date="'+reportDate+'"]');assert.deepEqual(await fiscalDay.locator("td").allTextContents(),[reportDate,"800円","0円","800円","2","0","締め済み","-50円"]);
  assert.equal(await u.locator("#fiscalRows tbody tr").count(),13);assert.deepEqual(await u.locator('[data-fiscal-sku="D001"] td').allTextContents(),["D001","コーヒー","2","0","2","800円","0円","800円"]);await u.locator("#fiscalProductSearch").fill("存在しない");assert.match(await u.locator("#fiscalProductRows").innerText(),/該当する商品はありません/);await u.locator("#fiscalProductSearch").fill("コーヒー");assert.equal(await u.locator('[data-fiscal-sku="D001"]').count(),1);await u.locator("#fiscalProductSearch").fill("");await u.locator("#fiscalProductSort").selectOption("quantity");assert.equal(await u.locator('[data-fiscal-sku="D001"]').count(),1);const emptyMonth=await u.locator("#fiscalViewMonth option").evaluateAll((opts,month)=>opts.find(o=>o.value!==month).value,reportDate.slice(0,7));await u.locator("#fiscalViewMonth").selectOption(emptyMonth);assert.match(await u.locator("#fiscalDayRows").innerText(),/記録はありません/);assert.match(await u.locator("#fiscalProductRows").innerText(),/商品取引はありません/);
  await u.locator("#fiscalViewMonth").selectOption(reportDate.slice(0,7));assert.equal(await fiscalDay.count(),1);assert.equal(await u.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true,"Fiscal report page horizontal overflow");
  await u.locator("#fiscalYear").fill(String(Number(reportDate.slice(0,4))-1));await u.locator("#fiscalYear").press("Tab");assert.equal(await u.locator("#fiscalOverview").isHidden(),true);assert.equal(await u.locator("#fiscalExport").isDisabled(),true);assert.equal(await u.locator("#historyRows .history-row").count(),2);
  await u.locator("#fiscalPanel summary").click();
  console.log("PASS "+name+" phase2 daily monthly report, verified closing variance, empty month and invalidation "+width+"x"+height);
  await u.locator("#master summary").click();
  await u.locator("#master summary").click();await jump("backupPanel").click();await phase2Measure(u,"register-backup",["saveBackup","verifyFile","verifyBackup","restoreFile","previewBackup","applyBackup"]);
  assert.equal(await u.locator("#backupAdvanced").evaluate(e=>e.open),false);assert.equal(await u.locator("#archiveCreate").isHidden(),true);assert.equal(await u.locator("#saveBackup").isVisible(),true);assert.equal(await u.locator("#verifyBackup").isVisible(),true);assert.equal(await u.locator("#previewBackup").isVisible(),true);assert.equal(await u.locator("#applyBackup").isDisabled(),true);assert.equal(await u.locator("#combinedPanel").isHidden(),true);
  assert.equal(await u.evaluate(()=>{const ids=["backupDailySave","backupDailyVerify","backupDailyRestore","backupAdvanced"];return ids.slice(1).every((id,i)=>!!(document.getElementById(ids[i]).compareDocumentPosition(document.getElementById(id))&Node.DOCUMENT_POSITION_FOLLOWING))}),true);
  assert.match(await u.locator("#backupHelp").innerText(),/端末の外にも保存.*忘れると復元できません/);assert.match(await u.locator("#backupVerifyHelp").innerText(),/書き換わりません/);assert.match(await u.locator("#backupRestoreHelp").innerText(),/内容確認だけでは台帳を書き換えません/);console.log("PASS "+name+" phase2 plain language daily guidance and unchanged safety gates "+width+"x"+height);
  await u.locator("#backupAdvanced > summary").click();assert.equal(await u.locator("#archiveCreate").isVisible(),true);assert.equal(await u.locator("#periodSave").isVisible(),true);await u.locator("#backupAdvanced > summary").click();assert.equal(await u.locator("#archiveCreate").isHidden(),true);assert.equal(await u.locator("#historyRows .history-row").count(),2);
  console.log("PASS "+name+" phase2 daily backup order and advanced disclosure "+width+"x"+height);
  assert.equal(await u.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true,"Backup page horizontal overflow");
  const issue=await ctx.newPage();issue.on("dialog",d=>d.accept());await issue.goto(origin+"/pos-dev/issuance-practice.html");
  await issue.locator("#issueInitialize").waitFor({state:"visible"});await issue.locator("#issueInitialize").click();await issue.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験台帳を作成"));
  await phase2Measure(issue,"issuance-initial",["issueSample","issuePreview","issueSearch","issueBackupSave"]);
  await issue.locator("#issueSample").click();await issue.locator("#issuePending").waitFor({state:"visible"});await issue.locator("#issueFollowupCash").waitFor({state:"visible"});
  await phase2Measure(issue,"issuance-pending",["issueFollowupCashJump","issueCashConfirm","issueCashAbandon"]);
  await issue.locator("#issueFollowupCashJump").click();assert.equal(await issue.locator("#issueCashConfirm").evaluate(e=>document.activeElement===e),true);await issue.locator("#issueCashConfirm").click();await issue.locator("#issueFollowupPanel").waitFor({state:"hidden"});
  await issue.locator("#issueTransactions button").first().click();await issue.waitForFunction(()=>document.getElementById("issueSelectedTx").textContent.includes("売上 110円")&&!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled);
  await issue.locator("#issuePreview").click();await issue.locator("#issueReview").waitFor({state:"visible"});
  await phase2Measure(issue,"issuance-review",["issueCommit","issueCommitPrint","issueDiscard"]);
  await issue.locator("#issueDiscard").click();await issue.locator("#issueReview").waitFor({state:"hidden"});
  console.log("PASS "+name+" phase2 viewport "+width+"x"+height+" register keyboard, cash recovery and isolated issuance preview");
 }finally{await ctx.close()}
}
// Phase 2 step 22: simulated touch interactions in both tablet orientations.
for(const [width,height] of [[1024,768],[768,1024]]){
 const touch=await b.newContext({viewport:{width,height},hasTouch:true});
 try{
  const page=await touch.newPage();await page.goto(origin+"/pos-dev/practice.html");await page.locator("#checkout").waitFor({state:"visible"});
  await page.locator("#master > summary").tap();await page.locator("#sample").tap();await page.locator('[data-sku="D001"]').waitFor({state:"visible"});await page.locator("#master > summary").tap();
  const product=page.locator('[data-sku="D001"]');assert.ok((await product.boundingBox()).height>=104);
  await product.tap();assert.equal(await page.locator("#total").innerText(),"400円");
  const plus=page.locator('[data-cart-row="0"] [data-cart-adjust="1"]'),minus=page.locator('[data-cart-row="0"] [data-cart-adjust="-1"]'),remove=page.locator('[data-cart-row="0"] [data-cart-adjust="null"]');
  for(const control of [plus,minus,remove]){const b=await control.boundingBox();assert.ok(b.width>=56&&b.height>=56)}
  await plus.tap();assert.equal(await page.locator("#total").innerText(),"800円");await minus.tap();assert.equal(await page.locator("#total").innerText(),"400円");
  const tender=page.locator('[data-cash-amount="1000"]'),clear=page.locator("#clearReceived"),prepare=page.locator("#prepare");
  assert.ok((await tender.boundingBox()).height>=56);assert.ok((await prepare.boundingBox()).height>=64);assert.equal(await page.locator(".payment-shortcuts").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length),2);
  await tender.tap();assert.equal(await page.locator("#change").innerText(),"600円");await clear.tap();assert.equal(await prepare.isDisabled(),true);assert.equal(await page.locator("#total").innerText(),"400円");await tender.tap();
  assert.equal(await page.locator("#historyRows .history-row").count(),0);await prepare.tap();await page.locator("#pending").waitFor({state:"visible"});assert.equal(await page.locator("#checkout").isHidden(),true);
  const confirm=page.locator("#confirmCash"),abandon=page.locator("#abandonCash");assert.ok((await confirm.boundingBox()).height>=60);assert.ok((await abandon.boundingBox()).height>=60);assert.equal(await page.locator("#historyRows .history-row").count(),0);
  await confirm.tap();await page.locator("#completedSale").waitFor({state:"visible"});assert.equal(await page.locator("#historyRows .history-row").count(),1);assert.equal(await page.locator("#completedSaleChange").innerText(),"600円");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
  console.log("PASS "+name+" phase2 tablet touch targets, quantity, tender and explicit confirmation "+width+"x"+height);
 }finally{await touch.close()}
}

// Phase 2 step 24: reversible text enlargement without changing transaction state.
for(const [width,height] of [[390,844],[768,1024],[1280,800]]){
 const zoom=await b.newContext({viewport:{width,height}});
 try{
  const page=await zoom.newPage();await page.goto(origin+"/pos-dev/practice.html");await page.locator("#checkout").waitFor({state:"visible"});
  const toggle=page.locator("#textSizeToggle"),font=()=>page.evaluate(()=>parseFloat(getComputedStyle(document.documentElement).fontSize));
  const standard=await font();assert.equal(await toggle.getAttribute("aria-pressed"),"false");
  await page.locator("#master > summary").click();await page.locator("#sample").click();await page.locator('[data-sku="D001"]').waitFor({state:"visible"});await page.locator("#master > summary").click();
  await page.locator('[data-sku="D001"]').click();await page.locator("#received").fill("1000");assert.equal(await page.locator("#change").innerText(),"600円");
  await toggle.click();assert.equal(await toggle.getAttribute("aria-pressed"),"true");assert.ok(Math.abs(await font()-standard*1.5)<.1);
  assert.equal(await page.locator("#received").inputValue(),"1000");assert.equal(await page.locator("#total").innerText(),"400円");assert.equal(await page.locator("#change").innerText(),"600円");assert.equal(await page.locator("#historyRows .history-row").count(),0);
  const fits=async ids=>{for(const id of ids){const rect=await page.locator("#"+id).boundingBox();assert.ok(rect&&rect.x>=-1&&rect.x+rect.width<=width+1,id+" outside viewport")}assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true)};
  await fits(["textSizeToggle","practiceNav","barcodeInput","total","change","received","prepare"]);
  await toggle.click();assert.equal(await toggle.getAttribute("aria-pressed"),"false");assert.equal(await font(),standard);assert.equal(await page.locator("#received").inputValue(),"1000");
  await toggle.click();await page.locator("#prepare").click();await page.locator("#pending").waitFor({state:"visible"});await fits(["pendingSummary","confirmCash","abandonCash"]);
  await toggle.click();assert.equal(await page.locator("#pending").isVisible(),true);assert.equal(await page.locator("#historyRows .history-row").count(),0);await toggle.click();
  await page.locator("#confirmCash").click();await page.locator("#completedSale").waitFor({state:"visible"});assert.equal(await page.locator("#historyRows .history-row").count(),1);
  await page.locator("#completedSaleReceipt").click();await page.locator("#receipt").waitFor({state:"visible"});await page.emulateMedia({media:"print"});assert.equal(await toggle.isHidden(),true);assert.equal(await font(),standard);await page.emulateMedia({media:"screen"});
  await page.reload();await page.locator("#checkout").waitFor({state:"visible"});assert.equal(await toggle.getAttribute("aria-pressed"),"false");assert.equal(await font(),standard);assert.equal(await page.locator("#historyRows .history-row").count(),1);
  console.log("PASS "+name+" phase2 large text, reflow, pending safety, print isolation and saved history "+width+"x"+height);
 }finally{await zoom.close()}
}

// Phase 2 step 26: a complete practice business day through the public UI.
{
 const daily=await b.newContext({viewport:{width:1024,height:768},hasTouch:true,acceptDownloads:true});
 try{
  const page=await daily.newPage();await page.goto(origin+"/pos-dev/practice.html");await page.locator("#checkout").waitFor({state:"visible"});
  const control=id=>page.locator("#"+id),jump=id=>page.locator('#practiceNav [data-pos-jump="'+id+'"]').first();
  const money=async id=>Number((await control(id).innerText()).replace(/[^0-9-]/g,""));
  const expected=async()=>{
   // After reload the cash details are closed; read the actual visible UI, not innerText of collapsed content.
   await page.waitForFunction(()=>!document.getElementById("refresh").disabled);
   if(!await control("cashPanel").evaluate(e=>e.open))await jump("cashPanel").tap();
   const cash=page.locator("#cashTotals .cash-expected");await cash.waitFor({state:"visible"});
   const shown=await cash.innerText(),match=/^理論現金：(-?[\d,]+)円$/.exec(shown);
   assert.ok(match,"Unexpected cash balance label: "+JSON.stringify(shown));return Number(match[1].replaceAll(",",""));
  };
  const count=async n=>{await page.waitForFunction(n=>document.querySelectorAll("#historyRows .history-row").length===n,n);assert.equal(await page.locator("#historyRows .history-row").count(),n)};
  await jump("master").tap();await control("sample").tap();await page.locator('[data-sku="D001"]').waitFor({state:"visible"});await page.locator("#master > summary").tap();
  await jump("cashPanel").tap();await control("openingCash").fill("10000");page.once("dialog",d=>d.accept());await control("openDay").tap();await page.waitForFunction(()=>document.getElementById("cashDayStatus").textContent.includes("営業中")&&!document.getElementById("refresh").disabled);
  assert.equal(await expected(),10000);await count(0);const date=await control("cashDate").inputValue();assert.match(date,/^\d{4}-\d{2}-\d{2}$/);
  const sell=async(received,change,historyCount, restart=false)=>{
   await jump("checkout").tap();await page.locator('[data-sku="D001"]').tap();assert.equal(await money("total"),400);await control("received").fill(String(received));assert.equal(await money("change"),change);
   await count(historyCount);await control("prepare").tap();await control("pending").waitFor({state:"visible"});assert.equal(await control("checkout").isHidden(),true);await count(historyCount);
   if(restart){await page.reload();await control("pending").waitFor({state:"visible"});await count(historyCount)}
   await control("confirmCash").tap();await control("completedSale").waitFor({state:"visible"});await count(historyCount+1);
   assert.equal(await money("completedSaleTotal"),400);assert.equal(await money("completedSaleReceived"),received);assert.equal(await money("completedSaleChange"),change);
   assert.match(await control("completedSaleNumber").innerText(),new RegExp("#"+(historyCount+1)+"$"));await control("nextCustomer").tap();
  };
  await sell(1000,600,0,true);assert.equal(await expected(),10400);
  await sell(400,0,1);assert.equal(await expected(),10800);
  await jump("history").tap();await page.locator('[data-sequence="1"]').tap();await page.waitForFunction(()=>document.querySelector('[data-sequence="1"]')?.getAttribute("aria-current")==="true");await control("returnReason").selectOption("customer-return");page.once("dialog",d=>d.accept());await control("startReturn").tap();await control("pending").waitFor({state:"visible"});assert.match(await control("pendingSummary").innerText(),/400円/);await count(2);
  await control("confirmCash").tap();await control("checkout").waitFor({state:"visible"});await count(3);assert.equal(await expected(),10400);
  await page.locator('[data-sequence="1"]').tap();await page.waitForFunction(()=>document.getElementById("transactionLines").textContent.includes("全額取消済み"));assert.equal(await control("startReturn").isDisabled(),true);await control("closeDetail").tap();
  await jump("cashPanel").tap();
  for(const [kind,amount,after] of [["in",500,10900],["out",200,10700]]){
   await control("movementKind").selectOption(kind);await control("movementAmount").fill(String(amount));await control("movementReason").fill(kind==="in"?"釣銭補充":"現金回収");assert.equal(await money("movementAfter"),after);
   await control("prepareMovement").tap();await control("movementPending").waitFor({state:"visible"});assert.equal(await control("checkout").isHidden(),true);assert.equal(await expected(),kind==="in"?10400:10900);
   await control("confirmMovement").tap();await control("checkout").waitFor({state:"visible"});assert.equal(await expected(),after);await count(3);
  }
  await control("actualCash").fill("10700");assert.equal(await money("closingExpected"),10700);assert.equal(await money("closingDifference"),0);page.once("dialog",d=>d.accept());await control("closeDay").tap();await page.waitForFunction(()=>document.getElementById("cashDayStatus").textContent.includes("締め済み")&&!document.getElementById("refresh").disabled);
  assert.match(await control("closingSavedSummary").innerText(),/実査 10,700円.*過不足 0円/);assert.equal(await control("closeDay").isDisabled(),true);assert.match(await control("closeBackupState").innerText(),/未確認/);
  await control("closeBackupGo").tap();const download=page.waitForEvent("download");await control("saveBackup").tap();const saved=await download,bytes=await fs.readFile(await saved.path());assert.ok(bytes.length>0);await control("verifyFile").setInputFiles({name:saved.suggestedFilename(),mimeType:"application/json",buffer:bytes});await control("verifyBackup").tap();await page.waitForFunction(()=>document.getElementById("verifyStatus").textContent.includes("完全一致を確認"));assert.match(await control("closeBackupState").innerText(),/完全一致を確認.*3取引/);assert.equal(await control("applyBackup").isDisabled(),true);await count(3);
  await jump("fiscalPanel").tap();await control("fiscalCurrent").tap();await page.waitForFunction(()=>!document.getElementById("fiscalOverview").hidden&&!document.getElementById("fiscalViewMonth").disabled);assert.equal(await control("fiscalViewMonth").inputValue(),date.slice(0,7));assert.deepEqual(await page.locator('[data-fiscal-date="'+date+'"] td').allTextContents(),[date,"800円","400円","400円","2","1","締め済み","0円"]);
  await page.reload();await control("checkout").waitFor({state:"visible"});await count(3);await jump("cashPanel").tap();assert.equal(await expected(),10700);assert.match(await control("closingSavedSummary").innerText(),/実査 10,700円.*過不足 0円/);assert.equal(await control("closeDay").isDisabled(),true);assert.match(await control("closeBackupState").innerText(),/未確認/);
  await control("closeBackupGo").tap();await control("verifyFile").setInputFiles({name:saved.suggestedFilename(),mimeType:"application/json",buffer:bytes});await control("verifyBackup").tap();await page.waitForFunction(()=>document.getElementById("verifyStatus").textContent.includes("完全一致を確認"));await count(3);
  console.log("PASS "+name+" phase2 complete business day: opening 10000, sales 800, refund 400, cash in 500, cash out 200, closing 10700, verified backup, fiscal totals and restart");
 }finally{await daily.close()}
}

// Phase 2 step 27: two consecutive business days and a return of a prior-day sale.
{
 const multi=await b.newContext({viewport:{width:1024,height:768},timezoneId:"Asia/Tokyo",acceptDownloads:true});
 try{
  const page=await multi.newPage(),d1="2026-12-01",d2="2026-12-02";
  await page.clock.setFixedTime(new Date(d1+"T10:00:00+09:00"));
  await page.goto(origin+"/pos-dev/practice.html");await page.locator("#checkout").waitFor({state:"visible"});
  const c=id=>page.locator("#"+id),jump=id=>page.locator('#practiceNav [data-pos-jump="'+id+'"]').first(),idle=()=>page.waitForFunction(()=>!document.getElementById("refresh").disabled);
  const count=async n=>{await idle();await page.waitForFunction(n=>document.querySelectorAll("#historyRows .history-row").length===n,n)};
  const openCash=async()=>{await idle();if(!await c("cashPanel").evaluate(e=>e.open))await jump("cashPanel").click()};
  const balance=async n=>{await openCash();const cash=page.locator("#cashTotals .cash-expected");await cash.waitFor({state:"visible"});assert.equal(await cash.innerText(),"理論現金："+n.toLocaleString("ja-JP")+"円")};
  const open=async(date,amount)=>{await openCash();await c("cashDate").fill(date);await c("openingCash").fill(String(amount));page.once("dialog",d=>d.accept());await c("openDay").click();await idle();assert.equal(await c("cashDayStatus").innerText(),date+" 営業中");await balance(amount)};
  const sell=async(qty,received,sequence)=>{
   await jump("checkout").click();for(let i=0;i<qty;i++)await page.locator('[data-sku="D001"]').click();
   assert.equal(await c("total").innerText(),(qty*400).toLocaleString("ja-JP")+"円");await c("received").fill(String(received));await c("prepare").click();await c("pending").waitFor({state:"visible"});await count(sequence-1);await c("confirmCash").click();await c("completedSale").waitFor({state:"visible"});await count(sequence);assert.equal(await c("completedSaleNumber").innerText(),"保存済み取引 #"+sequence);await c("nextCustomer").click();
  };
  const close=async(date,amount)=>{await balance(amount);assert.equal(await c("actualCash").inputValue(),"");await c("actualCash").fill(String(amount));assert.equal(await c("closingDifference").innerText(),"0円");page.once("dialog",d=>d.accept());await c("closeDay").click();await idle();assert.equal(await c("cashDayStatus").innerText(),date+" 締め済み");assert.equal(await c("closeDay").isDisabled(),true);assert.match(await c("closingSavedSummary").innerText(),/過不足 0円/)};
  const backup=async()=>{await c("closeBackupGo").click();const dl=page.waitForEvent("download");await c("saveBackup").click();const file=await dl,bytes=await fs.readFile(await file.path());await idle();return {name:file.suggestedFilename(),mimeType:"application/json",buffer:bytes}};
  const verify=async(file,ok)=>{await c("verifyFile").setInputFiles(file);await c("verifyBackup").click();await idle();assert.match(await c("verifyStatus").innerText(),ok?/完全一致を確認/:/一致しません/);assert.equal(await c("applyBackup").isDisabled(),true)};
  await jump("master").click();await c("sample").click();await page.locator('[data-sku="D001"]').waitFor({state:"visible"});await idle();await page.locator("#master > summary").click();
  await open(d1,5000);await sell(1,1000,1);await close(d1,5400);const first=await backup();await verify(first,true);
  await page.clock.setFixedTime(new Date(d2+"T10:00:00+09:00"));await page.reload();await c("checkout").waitFor({state:"visible"});await count(1);await openCash();assert.equal(await c("cashDayStatus").innerText(),d1+" 締め済み");await balance(5400);
  // A closed day cannot be reopened; no extra business-day record may be created.
  await c("cashDate").fill(d1);await c("openingCash").fill("5000");page.once("dialog",d=>d.accept());await c("openDay").click();await idle();assert.match(await c("status").innerText(),/Cannot open this business day/);assert.equal(await c("cashDayStatus").innerText(),d1+" 締め済み");await count(1);
  await open(d2,5000);await sell(2,1000,2);await balance(5800);
  await jump("history").click();await c("historyDate").fill(d1);await c("historySearch").click();await count(1);assert.equal(await page.locator('[data-sequence="1"]').count(),1);await page.locator('[data-sequence="1"]').click();await idle();assert.match(await c("transactionLines").innerText(),new RegExp(d1));
  await c("returnReason").selectOption("customer-return");page.once("dialog",d=>d.accept());await c("startReturn").click();await c("pending").waitFor({state:"visible"});assert.match(await c("pendingSummary").innerText(),/400円/);
  await page.reload();await c("pending").waitFor({state:"visible"});assert.equal(await c("checkout").isHidden(),true);await c("confirmCash").click();await c("checkout").waitFor({state:"visible"});await count(3);await balance(5400);
  await page.locator('[data-sequence="1"]').click();await idle();assert.match(await c("transactionLines").innerText(),/全額取消済み.*#3/);assert.equal(await c("startReturn").isDisabled(),true);await c("closeDetail").click();
  await c("historyToday").click();await count(2);assert.equal(await c("historyDate").inputValue(),d2);assert.deepEqual((await page.locator("#historyRows [data-sequence]").evaluateAll(es=>es.map(e=>e.dataset.sequence))).sort(),["2","3"]);await c("historyReset").click();await count(3);
  await close(d2,5400);assert.match(await c("cashCloseHistory").innerText(),new RegExp(d1));assert.match(await c("cashCloseHistory").innerText(),new RegExp(d2));const second=await backup();await verify(first,false);await verify(second,true);
  await jump("fiscalPanel").click();await c("fiscalYear").fill("2026");await c("fiscalMonth").selectOption("1");await c("fiscalCurrent").click();await page.waitForFunction(()=>!document.getElementById("fiscalOverview").hidden&&!document.getElementById("fiscalViewMonth").disabled);await c("fiscalViewMonth").selectOption("2026-12");
  assert.deepEqual(await page.locator('[data-fiscal-date="'+d1+'"] td').allTextContents(),[d1,"400円","0円","400円","1","0","締め済み","0円"]);
  assert.deepEqual(await page.locator('[data-fiscal-date="'+d2+'"] td').allTextContents(),[d2,"800円","400円","400円","1","1","締め済み","0円"]);
  assert.match(await c("fiscalMonthSummary").innerText(),/差引売上 800円.*販売取引 2件.*返品取引 1件/);
  await page.reload();await c("checkout").waitFor({state:"visible"});await count(3);await balance(5400);assert.match(await c("cashCloseHistory").innerText(),new RegExp(d1));assert.match(await c("cashCloseHistory").innerText(),new RegExp(d2));await c("closeBackupGo").click();await verify(second,true);
  console.log("PASS "+name+" phase2 consecutive business days, prior-day return, historical closing, backup staleness and fiscal separation");
 }finally{await multi.close()}
}

// Phase 2 step 28: interruption and restart during a single business day.
{
 const outage=await b.newContext({viewport:{width:1024,height:768},acceptDownloads:true});
 try{
  let page=await outage.newPage();const url=origin+"/pos-dev/practice.html";
  await page.goto(url);await page.locator("#checkout").waitFor({state:"visible"});
  const c=id=>page.locator("#"+id),jump=id=>page.locator('#practiceNav [data-pos-jump="'+id+'"]').first(),idle=()=>page.waitForFunction(()=>!document.getElementById("refresh").disabled);
  const count=async n=>{await idle();await page.waitForFunction(n=>document.querySelectorAll("#historyRows .history-row").length===n,n)};
  const balance=async n=>{await idle();if(!await c("cashPanel").evaluate(e=>e.open))await jump("cashPanel").click();const cash=page.locator("#cashTotals .cash-expected");await cash.waitFor({state:"visible"});assert.equal(await cash.innerText(),"理論現金："+n.toLocaleString("ja-JP")+"円")};
  const reopen=async id=>{await page.close();page=await outage.newPage();await page.goto(url);await c(id).waitFor({state:"visible"});await idle()};
  const add=async qty=>{for(let i=0;i<qty;i++)await page.locator('[data-sku="D001"]').click()};
  await jump("master").click();await c("sample").click();await page.locator('[data-sku="D001"]').waitFor({state:"visible"});await idle();await page.locator("#master > summary").click();
  await jump("cashPanel").click();await c("openingCash").fill("5000");page.once("dialog",d=>d.accept());await c("openDay").click();await idle();assert.match(await c("cashDayStatus").innerText(),/営業中/);await balance(5000);await count(0);
  await jump("offlinePanel").click();await c("offlineInstall").click();await page.waitForFunction(()=>document.getElementById("offlineStatus").textContent.includes("オフライン準備完了"),{},{timeout:30000});await idle();
  await add(1);await c("received").fill("1000");assert.equal(await c("change").innerText(),"600円");await outage.setOffline(true);await c("networkNotice").waitFor({state:"visible"});assert.equal(await c("received").inputValue(),"1000");assert.equal(await c("total").innerText(),"400円");await count(0);
  // Close the page after the pending record is saved, not during an unobserved write.
  await c("prepare").click();await c("pending").waitFor({state:"visible"});await count(0);await reopen("pending");assert.equal(await c("networkNotice").isVisible(),true);assert.equal(await c("checkout").isHidden(),true);assert.match(await c("pendingSummary").innerText(),/400円.*1,000円.*600円/);await count(0);
  await c("confirmCash").click();await c("completedSale").waitFor({state:"visible"});await count(1);assert.equal(await c("completedSaleNumber").innerText(),"保存済み取引 #1");await c("nextCustomer").click();await balance(5400);
  await add(2);await c("exactCash").click();await c("prepare").click();await c("pending").waitFor({state:"visible"});await count(1);await c("confirmCash").click();await c("completedSale").waitFor({state:"visible"});await count(2);assert.equal(await c("completedSaleNumber").innerText(),"保存済み取引 #2");await c("nextCustomer").click();await balance(6200);
  await add(1);await c("exactCash").click();await c("prepare").click();await c("pending").waitFor({state:"visible"});await count(2);await reopen("pending");page.once("dialog",d=>d.accept());await c("abandonCash").click();await c("checkout").waitFor({state:"visible"});await count(2);await balance(6200);assert.equal(await c("total").innerText(),"0円");
  await c("movementKind").selectOption("out");await c("movementAmount").fill("100");await c("movementReason").fill("未実施の出金");await c("prepareMovement").click();await c("movementPending").waitFor({state:"visible"});await idle();await page.close();page=await outage.newPage();await page.goto(url);await jump("movementPending").waitFor({state:"visible"});await jump("movementPending").click();await c("movementPending").waitFor({state:"visible"});assert.equal(await c("checkout").isHidden(),true);assert.match(await c("movementSummary").innerText(),/出金 100円/);await balance(6200);page.once("dialog",d=>d.accept());await c("abandonMovement").click();await c("checkout").waitFor({state:"visible"});await balance(6200);await count(2);
  await c("movementKind").selectOption("in");await c("movementAmount").fill("300");await c("movementReason").fill("釣銭補充");await c("prepareMovement").click();await c("movementPending").waitFor({state:"visible"});await c("confirmMovement").click();await c("checkout").waitFor({state:"visible"});await balance(6500);await count(2);
  await outage.setOffline(false);await c("networkNotice").waitFor({state:"hidden"});await balance(6500);await count(2);
  await c("actualCash").fill("6500");assert.equal(await c("closingDifference").innerText(),"0円");page.once("dialog",d=>d.accept());await c("closeDay").click();await idle();assert.match(await c("closingSavedSummary").innerText(),/実査 6,500円.*過不足 0円/);
  await c("closeBackupGo").click();const dl=page.waitForEvent("download");await c("saveBackup").click();const file=await dl,bytes=await fs.readFile(await file.path());await idle();await c("verifyFile").setInputFiles({name:file.suggestedFilename(),mimeType:"application/json",buffer:bytes});await c("verifyBackup").click();await idle();assert.match(await c("verifyStatus").innerText(),/完全一致を確認.*2取引/);assert.equal(await c("applyBackup").isDisabled(),true);
  await reopen("checkout");await balance(6500);await count(2);assert.match(await c("closingSavedSummary").innerText(),/過不足 0円/);assert.equal(await c("networkNotice").isHidden(),true);
  console.log("PASS "+name+" phase2 offline business day, page close recovery, explicit sale and movement cancellation, reconnect and verified closing");
 }finally{await outage.close()}
}

// Phase 2 step 29: recover a missing practice database from a verified file and resume sales.
{
 const recovery=await b.newContext({viewport:{width:1024,height:768},timezoneId:"Asia/Tokyo",acceptDownloads:true});
 try{
  const page=await recovery.newPage(),url=origin+"/pos-dev/practice.html",d1="2026-12-01",d2="2026-12-02",marker="ogb-pos-practice-register-marker-v1";
  await page.clock.setFixedTime(new Date(d1+"T10:00:00+09:00"));await page.goto(url);await page.locator("#checkout").waitFor({state:"visible"});
  const c=id=>page.locator("#"+id),jump=id=>page.locator('#practiceNav [data-pos-jump="'+id+'"]').first(),idle=()=>page.waitForFunction(()=>!document.getElementById("refresh").disabled);
  const count=async n=>{await idle();await page.waitForFunction(n=>document.querySelectorAll("#historyRows .history-row").length===n,n)};
  const balance=async n=>{await idle();if(!await c("cashPanel").evaluate(e=>e.open))await jump("cashPanel").click();const cash=page.locator("#cashTotals .cash-expected");await cash.waitFor({state:"visible"});assert.equal(await cash.innerText(),"理論現金："+n.toLocaleString("ja-JP")+"円")};
  const open=async(date,amount)=>{await jump("cashPanel").click();await c("cashDate").fill(date);await c("openingCash").fill(String(amount));page.once("dialog",d=>d.accept());await c("openDay").click();await idle();assert.equal(await c("cashDayStatus").innerText(),date+" 営業中");await balance(amount)};
  const sell=async(qty,seq)=>{await jump("checkout").click();for(let i=0;i<qty;i++)await page.locator('[data-sku="D001"]').click();await c("exactCash").click();await c("prepare").click();await c("pending").waitFor({state:"visible"});await count(seq-1);await c("confirmCash").click();await c("completedSale").waitFor({state:"visible"});await count(seq);assert.equal(await c("completedSaleNumber").innerText(),"保存済み取引 #"+seq);await c("nextCustomer").click()};
  const close=async(date,amount)=>{await balance(amount);await c("actualCash").fill(String(amount));assert.equal(await c("closingDifference").innerText(),"0円");page.once("dialog",d=>d.accept());await c("closeDay").click();await idle();assert.equal(await c("cashDayStatus").innerText(),date+" 締め済み")};
  const backup=async()=>{await c("closeBackupGo").click();const dl=page.waitForEvent("download");await c("saveBackup").click();const file=await dl,bytes=await fs.readFile(await file.path());await idle();return {name:file.suggestedFilename(),mimeType:"application/json",buffer:bytes}};
  const verify=async(file,n)=>{await c("verifyFile").setInputFiles(file);await c("verifyBackup").click();await idle();assert.match(await c("verifyStatus").innerText(),new RegExp("完全一致を確認.*"+n+"取引"))};
  await jump("master").click();await c("sample").click();await page.locator('[data-sku="D001"]').waitFor({state:"visible"});await idle();await page.locator("#master > summary").click();
  await open(d1,5000);await sell(2,1);await close(d1,5800);const saved=await backup();await verify(saved,1);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),marker),"initialized");
  // Delete only the synthetic IndexedDB in this isolated test context; retain the device marker.
  await page.goto(origin);await page.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase("ogb-pos-development-practice-v1");req.onsuccess=resolve;req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("test database deletion blocked"))}));
  await page.clock.setFixedTime(new Date(d2+"T10:00:00+09:00"));await page.goto(url);await page.waitForFunction(()=>document.getElementById("status").textContent.includes("database missing"));assert.equal(await c("checkout").isHidden(),true);assert.equal(await c("saveBackup").isDisabled(),true);assert.equal(await page.evaluate(k=>localStorage.getItem(k),marker),"restore-required");
  await c("backupPanel").waitFor({state:"visible"});await page.locator("#backupPanel > summary").click();assert.equal(await c("applyBackup").isDisabled(),true);
  await c("restoreFile").setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from("not a valid backup")});await c("previewBackup").click();await page.waitForFunction(()=>document.getElementById("backupStatus").textContent.includes("処理を中止しました"));assert.equal(await c("applyBackup").isDisabled(),true);assert.equal(await c("checkout").isHidden(),true);
  await c("restoreFile").setInputFiles(saved);await c("previewBackup").click();await page.waitForFunction(()=>document.getElementById("backupStatus").textContent.includes("消失復旧用：1取引"));assert.equal(await c("checkout").isHidden(),true);
  page.once("dialog",d=>d.dismiss());await c("applyBackup").click();await page.waitForFunction(()=>!document.getElementById("applyBackup").disabled);assert.equal(await c("checkout").isHidden(),true);assert.equal(await page.evaluate(k=>localStorage.getItem(k),marker),"restore-required");
  page.once("dialog",d=>d.accept());await c("applyBackup").click();await c("checkout").waitFor({state:"visible"});await count(1);assert.equal(await page.evaluate(k=>localStorage.getItem(k),marker),"initialized");assert.match(await c("backupStatus").innerText(),/復元完了/);assert.equal(await page.locator('[data-sku="D001"]').count(),1);await verify(saved,1);await balance(5800);assert.match(await c("cashCloseHistory").innerText(),new RegExp(d1));
  await open(d2,5000);await sell(1,2);await balance(5400);
  await jump("history").click();await page.locator('[data-sequence="1"]').click();await idle();await c("returnReason").selectOption("customer-return");page.once("dialog",d=>d.accept());await c("startReturn").click();await c("pending").waitFor({state:"visible"});assert.match(await c("pendingSummary").innerText(),/800円/);await c("confirmCash").click();await c("checkout").waitFor({state:"visible"});await count(3);await balance(4600);
  await page.locator('[data-sequence="1"]').click();await idle();assert.match(await c("transactionLines").innerText(),/全額取消済み.*#3/);assert.equal(await c("startReturn").isDisabled(),true);await c("closeDetail").click();
  await close(d2,4600);const latest=await backup();await verify(latest,3);
  await page.reload();await c("checkout").waitFor({state:"visible"});await count(3);await balance(4600);assert.match(await c("cashCloseHistory").innerText(),new RegExp(d1));assert.match(await c("cashCloseHistory").innerText(),new RegExp(d2));await c("closeBackupGo").click();await verify(latest,3);
  await jump("fiscalPanel").click();await c("fiscalYear").fill("2026");await c("fiscalMonth").selectOption("1");await c("fiscalCurrent").click();await page.waitForFunction(()=>!document.getElementById("fiscalOverview").hidden&&!document.getElementById("fiscalViewMonth").disabled);await c("fiscalViewMonth").selectOption("2026-12");assert.deepEqual(await page.locator('[data-fiscal-date="'+d1+'"] td').allTextContents(),[d1,"800円","0円","800円","1","0","締め済み","0円"]);assert.deepEqual(await page.locator('[data-fiscal-date="'+d2+'"] td').allTextContents(),[d2,"400円","800円","-400円","1","1","締め済み","0円"]);
  console.log("PASS "+name+" phase2 missing database recovery, invalid backup refusal, preview cancellation, sequence continuity, prior-day return and verified resumption");
  // Phase 2 step 30: reconcile restored live data with reports and a read-only historical backup.
  assert.match(await c("fiscalMonthSummary").innerText(),/差引売上 400円.*販売取引 2件.*返品取引 1件/);
  assert.deepEqual(await page.locator('[data-fiscal-sku="D001"] td').allTextContents(),["D001","コーヒー","3","2","1","1,200円","800円","400円"]);
  const liveDayRows=await c("fiscalDayRows").innerText(),liveProducts=await c("fiscalProductRows").innerText(),liveSummary=await c("fiscalMonthSummary").innerText();
  await c("fiscalFile").setInputFiles(saved);await c("fiscalArchive").click();await idle();assert.match(await c("fiscalStatus").innerText(),/過去バックアップ（読取専用）.*差引売上 800円/);await c("fiscalViewMonth").selectOption("2026-12");
  assert.deepEqual(await page.locator('[data-fiscal-date="'+d1+'"] td').allTextContents(),[d1,"800円","0円","800円","1","0","締め済み","0円"]);assert.equal(await page.locator('[data-fiscal-date="'+d2+'"]').count(),0);
  assert.deepEqual(await page.locator('[data-fiscal-sku="D001"] td').allTextContents(),["D001","コーヒー","2","0","2","800円","0円","800円"]);
  await count(3);await balance(4600);
  await c("fiscalCurrent").click();await idle();assert.match(await c("fiscalStatus").innerText(),/現在の台帳.*差引売上 400円/);await c("fiscalViewMonth").selectOption("2026-12");
  assert.equal(await c("fiscalDayRows").innerText(),liveDayRows);assert.equal(await c("fiscalProductRows").innerText(),liveProducts);assert.equal(await c("fiscalMonthSummary").innerText(),liveSummary);
  await c("closeBackupGo").click();await verify(latest,3);await count(3);
  console.log("PASS "+name+" phase2 cross-functional reconciliation: restored day and product totals, read-only prior archive, unchanged live journal and verified full backup");
 }finally{await recovery.close()}
}

const context=await b.newContext(),p=await context.newPage(),q=await context.newPage();await p.goto(origin);await q.goto(origin);
const setup=async page=>page.evaluate(async()=>{const {openJournal}=await import('/pos-dev/journal.mjs');globalThis.reg='22222222-2222-4222-8222-222222222222';globalThis.j=await openJournal({registerId:reg,name:'ogb-pos-development-browser-test'});globalThis.sale=(id,received=1000)=>({id,registerId:reg,businessDate:'2026-12-02',createdAt:'2026-12-02T01:00:00.000Z',lines:[{sku:'A',name:'商品A',unitPrice:108,quantity:2,rate:8,discount:0}],received});globalThis.a='11111111-1111-4111-8111-111111111111';globalThis.b='33333333-3333-4333-8333-333333333333';globalThis.c='44444444-4444-4444-8444-444444444444';globalThis.d='55555555-5555-4555-8555-555555555555';globalThis.rev=id=>({id,registerId:reg,businessDate:'2026-12-02',createdAt:'2026-12-02T01:01:00.000Z',reason:'entry-error'})});
await setup(p);await setup(q);
p.on("console",message=>{if(message.text().startsWith("ISSUANCE BENCHMARK STEP ")||message.text().startsWith("PASS full 100k IndexedDB benchmark:"))console.log(name+" "+message.text())});
const issuanceResult=await p.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name="ogb-pos-development-tax-issuance-browser",opts={registerId,name,experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true};
 const reject=async f=>{try{await f()}catch{return}throw Error("Invalid issuance operation accepted")};
 await reject(()=>openJournal({...opts,experimentalIssuance:false}));
 await reject(()=>openJournal({...opts,name:"ogb-pos-development-tax-ordinary"}));
 let db=await openJournal(opts),cat=await db.readCatalog();
 if(db.exportFullBackup||db.restoreFullBackup||db.exportRollingSeparatedPracticeBackup)throw Error("Legacy backup exposed for issuance journal");
 cat=await db.migrateTaxCatalog(cat.revision,"tax-inclusive","tax-catalog-migration-verified");
 await db.saveIssuerProfile(cat.revision,{effectiveFrom:"2026-12-01",issuer:{name:"練習商店",registrationNumber:"T1234567890123",simplifiedEligible:true}},"issuer-profile-verified");
 const date="2026-12-02",at=date+"T05:00:00.000Z",sale={id:crypto.randomUUID(),registerId,businessDate:date,createdAt:date+"T01:00:00.000Z",priceBasis:"tax-inclusive",lines:[{sku:"A",name:"商品A",unitPrice:110,quantity:1,taxCategory:"standard",discount:0}],received:110};
 await db.openDay(date,1000,"opening-cash-verified");
 const issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient:"購入者A"},evidence={environment:"issuance-simulation",status:"registered",registrationNumber:"T1234567890123",validFrom:"2026-12-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},eo={registrationEvidence:evidence},confirm="issuance-simulation-commit-verified";
 await reject(()=>db.previewIssuanceCommand(issue,eo));await db.prepareTaxSale(sale);await reject(()=>db.previewIssuanceCommand(issue,eo));await db.confirmCash(sale.id,"cash-exchange-verified");
 await reject(()=>db.previewIssuanceCommand(issue));const first=await db.previewIssuanceCommand(issue,eo);
 if((await db.readIssuanceLedger()).ledger.events.length!==0)throw Error("Preview wrote issuance history");
 const peer=await openJournal({...opts,allowCreate:false}),competitor={...issue,requestId:crypto.randomUUID(),recipient:"別購入者"},other=await peer.previewIssuanceCommand(competitor,eo);
 await reject(()=>db.commitIssuanceCommand(first.token,"wrong"));const committed=await db.commitIssuanceCommand(first.token,confirm);await reject(()=>peer.commitIssuanceCommand(other.token,confirm));
 if(committed.event.document.number!==1||committed.event.document.draft.total!==110)throw Error("Issuance snapshot");
 const repeat=await peer.previewIssuanceCommand(issue,eo);if(!(await peer.commitIssuanceCommand(repeat.token,confirm)).duplicate)throw Error("Request retry not idempotent");
 const output={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"},o=await db.previewIssuanceCommand(output);await db.commitIssuanceCommand(o.token,confirm);
 peer.close();db.close();db=await openJournal({...opts,allowCreate:false});
 const before=await db.readIssuanceLedger();if(before.view.documents[0].outputs[0].resolution!==null||before.ledger.nextNumber!==2)throw Error("Pending output lost on restart");
 const unknown={requestId:crypto.randomUUID(),type:"unknown",at,documentId:issue.requestId,outputRequestId:output.requestId,confirmation:"simulated-delivery-unknown"},u=await db.previewIssuanceCommand(unknown);await db.commitIssuanceCommand(u.token,confirm);
 const correction={requestId:crypto.randomUUID(),type:"correct",at,documentId:issue.requestId,recipient:"購入者B",reason:"宛名訂正"},cp=await db.previewIssuanceCommand(correction,eo);
 const pendingSale={...sale,id:crypto.randomUUID()};await db.prepareTaxSale(pendingSale);await reject(()=>db.commitIssuanceCommand(cp.token,confirm));await db.abandon(pendingSale.id,"no-cash-moved");
 const retry=await db.previewIssuanceCommand(correction,eo);await db.commitIssuanceCommand(retry.token,confirm);const after=await db.readIssuanceLedger();
 if(after.ledger.nextNumber!==3||after.view.documents[0].status!=="superseded"||after.view.documents[1].document.revisionOf!==issue.requestId||(await db.getEntry(sale.id)).event.cart.total!==110)throw Error("Issuance correction history");
 if((await db.recover()).nextSequence!==2)throw Error("Issuance altered transaction sequence");
 
 const refund={id:crypto.randomUUID(),registerId,businessDate:date,createdAt:date+"T04:00:00.000Z",reason:"customer-return",selection:[{lineIndex:0,quantity:1}]};
 const retCommand={requestId:crypto.randomUUID(),type:"issue",at,transactionId:refund.id,mode:"return",recipient:"返品購入者",roundingConfirmation:null};
 await reject(()=>db.previewIssuanceCommand(retCommand,eo));
 await db.preparePartialReversal(refund,sale.id);await reject(()=>db.previewIssuanceCommand(retCommand,eo));await db.confirmCash(refund.id,"cash-exchange-verified");
 await reject(()=>db.previewIssuanceCommand({...retCommand,mode:"standard",roundingConfirmation:undefined},eo));
 const rp=await db.previewIssuanceCommand(retCommand,eo),rc=await db.commitIssuanceCommand(rp.token,confirm);
 if(rc.event.document.number!==3||rc.event.document.draft.refund!==110||rc.event.document.draft.originalId!==sale.id||rc.event.document.draft.documentTax!==10)throw Error("Return issuance content");
 await reject(()=>db.previewIssuanceCommand({...retCommand,requestId:crypto.randomUUID()},eo));
 const re=await db.previewIssuanceCommand(retCommand,eo);if(!(await db.commitIssuanceCommand(re.token,confirm)).duplicate)throw Error("Return retry not idempotent");
 db.close();db=await openJournal({...opts,allowCreate:false});
 const retView=await db.readIssuanceLedger();if(retView.ledger.nextNumber!==4||retView.view.documents[2].document.transactionId!==refund.id||(await db.recover()).nextSequence!==3)throw Error("Return issuance restart");

 const search=await db.searchIssuanceDocuments({mode:"return",minAmount:110,maxAmount:110});
 if(search.matches!==1||search.rows[0].documentId!==retCommand.requestId)throw Error("Return issuance search");
 const history=await db.getIssuanceDocumentHistory(correction.requestId);
 if(history.chain.length!==2||history.chain[0].status!=="superseded"||history.selected.number!==2)throw Error("Revision history");
 const pendingOut={requestId:crypto.randomUUID(),type:"output",at,documentId:retCommand.requestId,medium:"paper-simulation"},op=await db.previewIssuanceCommand(pendingOut);await db.commitIssuanceCommand(op.token,confirm);
 // Migrate only after validating a current complete backup; physical rows stay local.
 const beforeMigration=await db.readIssuanceLedger(),bundle=await db.exportIssuancePeriods({maxEvents:2});
 const migration=await db.previewIssuanceStorageMigration(bundle.controlText,bundle.partTexts);
 if((await db.readIssuanceStorage()).storageMode!=="single-ledger")throw Error("Migration preview wrote data");
 await reject(()=>db.migrateIssuanceStorage(migration.token,"wrong"));
 const migrated=await db.migrateIssuanceStorage(migration.token,"issuance-storage-migration-verified");
 if(!migrated.identical||migrated.events!==beforeMigration.ledger.events.length||JSON.stringify(await db.readIssuanceLedger())!==JSON.stringify(beforeMigration))throw Error("Migration changed history");
 if((await db.readIssuanceStorage()).storageMode!=="partitioned-ledger")throw Error("Partition layout missing");
 await reject(()=>db.previewIssuanceStorageMigration(bundle.controlText,bundle.partTexts));
 db.close();db=await openJournal({...opts,allowCreate:false});
 if(!(await db.verifyIssuancePeriods(bundle.controlText,bundle.partTexts)).identical)throw Error("Partition restart mismatch");
 const inspect=()=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,5);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const raw=r.result,tx=raw.transaction("state"),s=tx.objectStore("state"),head=s.get("issuance-simulation-ledger-v1"),keys=s.getAllKeys(IDBKeyRange.bound("issuance-simulation-part-v1:","issuance-simulation-part-v1:\uffff"));tx.oncomplete=()=>{raw.close();resolve({head:head.result,keys:keys.result})};tx.onabort=()=>{raw.close();reject(tx.error)}}});
 const physical=await inspect();if(physical.head.events||physical.head.version!==2||physical.keys.length!==migrated.partitions)throw Error("Physical records not separated");
 // A subsequent month is appended without replacing the old month.
 const resolveOutput={requestId:crypto.randomUUID(),type:"unknown",at:"2027-01-01T01:00:00.000Z",documentId:retCommand.requestId,outputRequestId:pendingOut.requestId,confirmation:"simulated-delivery-unknown"};
 const rpo=await db.previewIssuanceCommand(resolveOutput);await db.commitIssuanceCommand(rpo.token,confirm);
 const newOutput={...pendingOut,requestId:crypto.randomUUID(),at:resolveOutput.at},nop=await db.previewIssuanceCommand(newOutput);await db.commitIssuanceCommand(nop.token,confirm);
 const physicalNext=await inspect();if(physicalNext.keys.length!==physical.keys.length+1||JSON.stringify(physicalNext.head.parts[0])!==JSON.stringify(physical.head.parts[0]))throw Error("Old physical period changed");
 if((await db.getIssuanceDocumentHistory(retCommand.requestId)).selected.number!==3)throw Error("Archived search failed");
 const dashboard=await db.readIssuanceDashboard({mode:"return"},retCommand.requestId);
 if(JSON.stringify(dashboard.search)!==JSON.stringify(await db.searchIssuanceDocuments({mode:"return"}))||JSON.stringify(dashboard.storage)!==JSON.stringify(await db.readIssuanceStorage())||JSON.stringify(dashboard.detail)!==JSON.stringify(await db.getIssuanceDocumentHistory(retCommand.requestId)))throw Error("Combined dashboard mismatch");
 if((await db.readIssuanceDashboard({},crypto.randomUUID())).detail!==null)throw Error("Missing dashboard document");
 await reject(()=>db.readIssuanceDashboard({page:0}));
 const missingId=crypto.randomUUID(),batchIds=[dashboard.detail.selected.transactionId,missingId],batch=await db.readIssuanceDashboard({mode:"return"},retCommand.requestId,batchIds);
 if(batch.transactionStatuses.length!==2||batch.transactionStatuses[0].latest.documentId!==retCommand.requestId||batch.transactionStatuses[0].count!==1||batch.transactionStatuses[1].count!==0||batch.transactionStatuses[1].latest!==null)throw Error("Transaction status batch mismatch");
 if(JSON.stringify(batch.search)!==JSON.stringify(dashboard.search)||JSON.stringify(batch.storage)!==JSON.stringify(dashboard.storage)||JSON.stringify(batch.detail)!==JSON.stringify(dashboard.detail))throw Error("Transaction batch changed existing dashboard");
 await reject(()=>db.readIssuanceDashboard({},null,[missingId,missingId]));await reject(()=>db.readIssuanceDashboard({},null,Array.from({length:21},()=>crypto.randomUUID())));await reject(()=>db.readIssuanceDashboard({},null,["invalid"]));
 console.log("PASS bounded transaction status batch, missing history, invalid IDs and unchanged dashboard");
 console.log("PASS issuance dashboard one snapshot: exact search, storage, selected history after physical migration");
 const areas=(await db.readIssuanceStorage()).areas;
 if(areas.sealedEvents!==beforeMigration.ledger.events.length||areas.currentEvents!==2||areas.sealedPartitions!==1||areas.serializedBytes!==areas.sealedBytes+areas.currentBytes+areas.headerBytes)throw Error("Partition area capacity mismatch");
 // Deliberately damage only this synthetic fixture, then restore the exact
 // original test records. Every public read/write must refuse damaged history.
 const rawState=(mode,fn)=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,5);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const raw=r.result,tx=raw.transaction("state",mode),s=tx.objectStore("state");let value;try{value=fn(s)}catch(e){tx.abort();raw.close();reject(e);return}tx.oncomplete=()=>{raw.close();resolve(value?.result)};tx.onabort=()=>{raw.close();reject(tx.error)}}});
 const oldKey=physicalNext.keys[0],oldRecord=await rawState("readonly",s=>s.get(oldKey)),oldHead=physicalNext.head;
 const put=(key,value)=>rawState("readwrite",s=>s.put(value,key)),remove=key=>rawState("readwrite",s=>s.delete(key));
 const refuse=async()=>{await reject(()=>db.readIssuanceLedger());await reject(()=>db.readIssuanceDashboard());await reject(()=>db.exportIssuancePeriods());await reject(()=>db.previewIssuanceCommand({...newOutput,requestId:crypto.randomUUID()}))};
 await remove(oldKey);await refuse();await put(oldKey,oldRecord);
 const orphan=physicalNext.keys.at(-1).replace(/\d+$/,"999999");await put(orphan,oldRecord);await refuse();await remove(orphan);
 await put(oldKey,{...oldRecord,month:"2025-01"});await refuse();await put(oldKey,oldRecord);
 const corrupt=structuredClone(oldRecord);corrupt.events[0].document.recipient="購入者Z";
 await put(oldKey,corrupt);await refuse();await put(oldKey,oldRecord);
 await put("issuance-simulation-ledger-v1",{...oldHead,ledgerBytes:oldHead.ledgerBytes+1});await refuse();await put("issuance-simulation-ledger-v1",oldHead);
 if(JSON.stringify(await db.readIssuanceDashboard({mode:"return"},retCommand.requestId))!==JSON.stringify(dashboard))throw Error("Exact fixture repair mismatch");
 console.log("PASS issuance partition integrity: missing/orphan/foreign-month/semantic corruption/byte metadata refusal and exact recovery");
 const pendingInput={...sale,id:crypto.randomUUID(),createdAt:"2027-01-01T02:00:00.000Z"};
 // Keep the original test's business day; the issue timestamp must follow the later history.
 pendingInput.createdAt=date+"T06:00:00.000Z";await db.prepareTaxSale(pendingInput);
 const password="issuance-backup-browser-password",file=await db.exportIssuanceSimulationBackup({password}),source=await db.readIssuanceLedger();
 const verified=await db.verifyIssuanceSimulationBackup(file,{password});if(!verified.identical||verified.documents!==3||verified.nextNumber!==4||verified.unresolvedOutputs!==1||verified.pendingId!==pendingInput.id)throw Error("Issuance backup summary");
 await reject(()=>db.previewIssuanceSimulationRestore(file,{password}));
 const normal=await openJournal({...opts,name:"ogb-pos-development-tax-ordinary-backup-refusal",experimentalIssuance:false});
 if(normal.restoreIssuanceSimulationBackup)throw Error("Ordinary journal exposed issuance restore");await reject(()=>normal.previewFullRestore(file,{password}));normal.close();
 const targetOpts={...opts,name:name+"-restored"},target=await openJournal(targetOpts);
 await reject(()=>target.previewIssuanceSimulationRestore(file,{password:"incorrect-password"}));
 const plan=await target.previewIssuanceSimulationRestore(file,{password});
 if(plan.documents!==3||plan.nextNumber!==4||(await target.readIssuanceLedger()).ledger.events.length!==0||(await target.recover()).nextSequence!==1)throw Error("Issuance preview modified target");
 await reject(()=>target.restoreIssuanceSimulationBackup(plan.token,"wrong"));await target.restoreIssuanceSimulationBackup(plan.token,"issuance-simulation-restore-verified");
 if(!(await target.verifyIssuanceSimulationBackup(file,{password})).identical||JSON.stringify(await target.readIssuanceLedger())!==JSON.stringify(source)||(await target.recover()).pending.id!==pendingInput.id)throw Error("Issuance restored state mismatch");
 await reject(()=>target.previewIssuanceSimulationRestore(file,{password}));target.close();
 const restarted=await openJournal({...targetOpts,allowCreate:false});await restarted.confirmCash(pendingInput.id,"cash-exchange-verified");
 const next={...issue,requestId:crypto.randomUUID(),at:"2027-01-01T03:00:00.000Z",transactionId:pendingInput.id},np=await restarted.previewIssuanceCommand(next,eo),nr=await restarted.commitIssuanceCommand(np.token,confirm);
 if(nr.event.document.number!==4||nr.nextNumber!==5||(await restarted.recover()).nextSequence!==4)throw Error("Restored issuance number continuation");restarted.close();
 const stale=await openJournal({...opts,name:name+"-stale"}),sp=await stale.previewIssuanceSimulationRestore(file,{password}),sc=await stale.readCatalog();await stale.migrateTaxCatalog(sc.revision,"tax-inclusive","tax-catalog-migration-verified");await reject(()=>stale.restoreIssuanceSimulationBackup(sp.token,"issuance-simulation-restore-verified"));if((await stale.recover()).nextSequence!==1||(await stale.readIssuanceLedger()).ledger.events.length!==0)throw Error("Stale restore wrote data");stale.close();
 // Expanded storage is restricted to an explicitly named synthetic database.
 const {decodeIssuanceBackup,encodeIssuancePeriodBackup}=await import("/pos-dev/issuance-backup.mjs");
 const expanded=await decodeIssuanceBackup(file,registerId,{password}),profile="load10k",loadOpts={...opts,name:"ogb-pos-development-tax-issuance-load10k-browser",experimentalIssuanceCapacity:profile};
 await reject(()=>openJournal({...loadOpts,experimentalIssuanceCapacity:"standard"}));
 await reject(()=>openJournal({...opts,experimentalIssuanceCapacity:profile}));
 const lastAt="2027-01-01T04:00:00.000Z",outId=newOutput.requestId;
 expanded.ledger.events.push({command:{requestId:crypto.randomUUID(),type:"delivered",at:lastAt,documentId:retCommand.requestId,outputRequestId:outId,confirmation:"simulated-delivery-confirmed"},document:null});
 while(expanded.ledger.events.length+2<=9999){const o={requestId:crypto.randomUUID(),type:"output",at:lastAt,documentId:retCommand.requestId,medium:"paper-simulation"};expanded.ledger.events.push({command:o,document:null},{command:{requestId:crypto.randomUUID(),type:"unknown",at:lastAt,documentId:retCommand.requestId,outputRequestId:o.requestId,confirmation:"simulated-delivery-unknown"},document:null})}
 const packed=await encodeIssuancePeriodBackup(expanded.full,expanded.ledger,registerId,{profile});
 const regular=await openJournal({...opts,name:name+"-capacity-refusal"});await reject(()=>regular.previewIssuancePeriodsRestore(packed.controlText,packed.partTexts));regular.close();
 let load=await openJournal(loadOpts);const lp=await load.previewIssuancePeriodsRestore(packed.controlText,packed.partTexts);
 await load.restoreIssuanceSimulationBackup(lp.token,"issuance-simulation-restore-verified");
 if(!(await load.verifyIssuancePeriods(packed.controlText,packed.partTexts)).identical)throw Error("10k restored mismatch");
 let ls=await load.readIssuanceStorage();if(ls.eventLimit!==10000||ls.storageMode!=="partitioned-ledger"||ls.usedEvents<9998||ls.partitions.length<20)throw Error("10k capacity or partitions mismatch");
 load.close();load=await openJournal({...loadOpts,allowCreate:false});await load.confirmCash(pendingInput.id,"cash-exchange-verified");
 const lc={requestId:crypto.randomUUID(),type:"correct",at:lastAt,documentId:correction.requestId,recipient:"容量試験訂正",reason:"宛名訂正"},lcp=await load.previewIssuanceCommand(lc,eo);await load.commitIssuanceCommand(lcp.token,confirm);
 if((await load.getIssuanceDocumentHistory(lc.requestId)).selected.number!==4||(await load.searchIssuanceDocuments({recipient:"容量試験訂正"})).matches!==1)throw Error("10k correction or search failed");
 const loadBackup=await load.exportIssuancePeriods();if(!(await load.verifyIssuancePeriods(loadBackup.controlText,loadBackup.partTexts)).identical)throw Error("10k export mismatch");
 console.log("PASS isolated 10k IndexedDB restore, physical partitions, restart, correction/search, export and default profile refusal");load.close();
 // Independent source transactions exercise IndexedDB original-transaction lookup,
 // unlike repeated outputs on one document. Keep browser fixture modest for CI.
 const independentProfile="load50k",independentOpts={...opts,name:"ogb-pos-development-tax-issuance-load50k-browser",experimentalIssuanceCapacity:independentProfile};
 await reject(()=>openJournal({...independentOpts,experimentalIssuanceCapacity:"load10k"}));await reject(()=>openJournal({...loadOpts,experimentalIssuanceCapacity:independentProfile}));
 const {makeTaxCashSale}=await import("/pos-dev/core.mjs"),{emptyIssuanceSimulation,applyIssuanceSimulation}=await import("/pos-dev/issuance-simulation.mjs");
 const distinctLedger=emptyIssuanceSimulation(registerId),distinctEntries=[];
 for(let i=1;i<=1000;i++){
  const tx=makeTaxCashSale({...sale,id:crypto.randomUUID()}),entry={sequence:i,event:tx},cmd={...issue,requestId:crypto.randomUUID(),transactionId:tx.id,recipient:"独立帳票 "+i};
  distinctEntries.push(entry);
  const ev=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),cmd,"issuance-simulation-verified",()=>({entry,issuerHistory:expanded.full.catalog.issuerHistory,registrationEvidence:evidence})).event;
  ev.document.number=i;ev.document.documentNumber="SIM-"+registerId+"-"+String(i).padStart(8,"0");
  const o={requestId:crypto.randomUUID(),type:"output",at,documentId:cmd.requestId,medium:"paper-simulation"};
  distinctLedger.events.push(ev,{command:o,document:null},{command:{requestId:crypto.randomUUID(),type:"delivered",at,documentId:cmd.requestId,outputRequestId:o.requestId,confirmation:"simulated-delivery-confirmed"},document:null});
 }
 distinctLedger.nextNumber=1001;
 const {emptyCashBook}=await import("/pos-dev/cashbook.mjs"),distinctFull={version:2,journal:{version:1,registerId,nextSequence:1001,pending:null,entries:distinctEntries,abandoned:[]},catalog:expanded.full.catalog,cashbook:emptyCashBook(registerId)};
 const distinctPacked=await encodeIssuancePeriodBackup(distinctFull,distinctLedger,registerId,{profile:independentProfile});
 const independent=await openJournal(independentOpts),ip=await independent.previewIssuancePeriodsRestore(distinctPacked.controlText,distinctPacked.partTexts);await independent.restoreIssuanceSimulationBackup(ip.token,"issuance-simulation-restore-verified");
 if(!(await independent.verifyIssuancePeriods(distinctPacked.controlText,distinctPacked.partTexts)).identical)throw Error("Independent documents restore mismatch");
 const ss=await independent.readIssuanceStorage(),found=await independent.searchIssuanceDocuments({recipient:"独立帳票 1000"});
 if(ss.eventLimit!==50000||ss.documents!==1000||ss.usedEvents!==3000||found.matches!==1||found.rows[0].number!==1000)throw Error("Independent source lookup mismatch");
 // A missing or invalid source in the middle of a later batch must reject
 // the whole result. This modifies only the isolated synthetic test database.
 const sourceRow=distinctEntries[511],sourceKey=sourceRow.event.id;
 const alterSource=(operation)=>new Promise((resolve,reject)=>{
  const r=indexedDB.open(independentOpts.name,5);r.onerror=()=>reject(r.error);r.onsuccess=()=>{
   const raw=r.result,tx=raw.transaction("events","readwrite"),store=tx.objectStore("events");operation(store);
   tx.oncomplete=()=>{raw.close();resolve()};tx.onabort=()=>{raw.close();reject(tx.error)}
  }
 });
 await alterSource(store=>store.delete(sourceKey));
 await reject(()=>independent.readIssuanceDashboard({recipient:"独立帳票 1000"}));
 await reject(()=>independent.previewIssuanceCommand({requestId:crypto.randomUUID(),type:"correct",at,documentId:found.rows[0].documentId,recipient:"不正検出",reason:"試験"},eo));
 await alterSource(store=>store.put(sourceRow));
 const badSource=structuredClone(sourceRow);badSource.event.cart.total++;
 await alterSource(store=>store.put(badSource));
 await reject(()=>independent.readIssuanceDashboard({recipient:"独立帳票 1000"}));
 await alterSource(store=>store.put(sourceRow));
 if(!(await independent.verifyIssuancePeriods(distinctPacked.controlText,distinctPacked.partTexts)).identical)throw Error("Source batch repair mismatch");
 // An unrelated valid append from another connection invalidates an earlier
 // correction preview even though its candidate document is unchanged.
 const staleCorrection={requestId:crypto.randomUUID(),type:"correct",at,documentId:found.rows[0].documentId,recipient:"別端末更新後の訂正",reason:"試験"};
 const stalePlan=await independent.previewIssuanceCommand(staleCorrection,eo);
 const peerIndependent=await openJournal({...independentOpts,allowCreate:false});
 const otherDoc=distinctLedger.events[0].document.documentId;
 const otherOut={requestId:crypto.randomUUID(),type:"output",at,documentId:otherDoc,medium:"paper-simulation"};
 const otherPlan=await peerIndependent.previewIssuanceCommand(otherOut);
 await peerIndependent.commitIssuanceCommand(otherPlan.token,confirm);
 await reject(()=>independent.commitIssuanceCommand(stalePlan.token,confirm));
 const unchanged=await independent.getIssuanceDocumentHistory(found.rows[0].documentId);
 if(unchanged.selected.number!==1000||unchanged.chain.length!==1)throw Error("Stale unrelated append changed correction history");
 const freshPlan=await independent.previewIssuanceCommand(staleCorrection,eo);
 const fresh=await independent.commitIssuanceCommand(freshPlan.token,confirm);
 if(fresh.event.document.number!==1001)throw Error("Fresh preview after concurrent append failed");
 peerIndependent.close();
 console.log("PASS exact preview snapshot rejects unrelated concurrent append and allows fresh confirmation");
 independent.close();console.log("PASS isolated 50k profile IndexedDB: 1000 independent committed sales, 3000 events, exact restore and search, missing and corrupted later-batch source rejection");
 const highest="load100k",highestOpts={...opts,name:"ogb-pos-development-tax-issuance-load100k-browser",experimentalIssuanceCapacity:highest};
 await reject(()=>openJournal({...highestOpts,experimentalIssuanceCapacity:"load50k"}));
 await reject(()=>openJournal({...independentOpts,experimentalIssuanceCapacity:highest}));
 const high=await openJournal(highestOpts),hp=await high.previewIssuancePeriodsRestore(distinctPacked.controlText,distinctPacked.partTexts);
 await high.restoreIssuanceSimulationBackup(hp.token,"issuance-simulation-restore-verified");
 const hs=await high.readIssuanceStorage();if(hs.eventLimit!==100000||hs.usedEvents!==3000||hs.storageMode!=="partitioned-ledger")throw Error("100k profile isolation or restore mismatch");
 high.close();console.log("PASS isolated 100k profile IndexedDB: profile gate, 3000-event restore and physical layout");
 {
 // Phase 101: real IndexedDB load benchmark, same semantics and source
 // validation as ordinary operations, no persistent cache. Timings are
 // observational, not hardware-independent pass/fail thresholds.
 const benchmark=[],mem=()=>Number.isFinite(performance.memory?.usedJSHeapSize)?performance.memory.usedJSHeapSize:null;
 const timed=async(label,operation)=>{const start=performance.now(),heapBefore=mem(),result=await operation();const row={label,ms:Math.round((performance.now()-start)*10)/10,heapBefore,heapAfter:mem()};benchmark.push(row);console.log("ISSUANCE BENCHMARK STEP "+JSON.stringify(row));return result};
 let bigLedger=emptyIssuanceSimulation(registerId),bigEntries=[];
 let lastDoc,unusedTx;
 await timed("generate-10001-sales",async()=>{
  for(let i=1;i<=10001;i++){
   const tx=makeTaxCashSale({...sale,id:crypto.randomUUID()}),entry={sequence:i,event:tx};bigEntries.push(entry);
   if(i===10001){unusedTx=tx.id;continue}
   const cmd={...issue,requestId:crypto.randomUUID(),transactionId:tx.id,recipient:"長期負荷帳票 "+i};
   const ev=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),cmd,"issuance-simulation-verified",()=>({entry,issuerHistory:expanded.full.catalog.issuerHistory,registrationEvidence:evidence})).event;
   ev.document.number=i;ev.document.documentNumber="SIM-"+registerId+"-"+String(i).padStart(8,"0");bigLedger.events.push(ev);lastDoc=cmd.requestId;
   for(let k=0;k<(i<=4998?5:4);k++){
    const o={requestId:crypto.randomUUID(),type:"output",at,documentId:cmd.requestId,medium:"paper-simulation"};
    bigLedger.events.push({command:o,document:null},{command:{requestId:crypto.randomUUID(),type:k%2?"unknown":"delivered",at,documentId:cmd.requestId,outputRequestId:o.requestId,confirmation:k%2?"simulated-delivery-unknown":"simulated-delivery-confirmed"},document:null})
   }
  }
  bigLedger.nextNumber=10001;
 });
 if(bigLedger.events.length!==99996||bigEntries.length!==10001)throw Error("Benchmark fixture mismatch");
 let bigFull={version:2,journal:{version:1,registerId,nextSequence:10002,pending:null,entries:bigEntries,abandoned:[]},catalog:expanded.full.catalog,cashbook:emptyCashBook(registerId)};
 let bigPacked=await timed("encode-initial-99996",()=>encodeIssuancePeriodBackup(bigFull,bigLedger,registerId,{profile:highest}));
 bigLedger=null;bigEntries=null;bigFull=null;
 const benchOpts={...highestOpts,name:highestOpts.name+"-full-benchmark"};
 let bench=await openJournal(benchOpts);
 const bp=await timed("restore-preview-99996",()=>bench.previewIssuancePeriodsRestore(bigPacked.controlText,bigPacked.partTexts));
 if(bp.issuanceEvents!==99996||bp.documents!==10000)throw Error("Full load preview counts mismatch");
 await timed("restore-commit-99996",()=>bench.restoreIssuanceSimulationBackup(bp.token,"issuance-simulation-restore-verified"));
 bigPacked=null;
 bench.close();bench=await timed("restart",()=>openJournal({...benchOpts,allowCreate:false}));
 const searchFilter={recipient:"長期負荷帳票 10000"};
 const bs=await timed("search",()=>bench.searchIssuanceDocuments(searchFilter));
 const bh=await timed("history",()=>bench.getIssuanceDocumentHistory(lastDoc));
 const bc=await timed("storage",()=>bench.readIssuanceStorage());
 const bd=await timed("dashboard",()=>bench.readIssuanceDashboard(searchFilter,lastDoc));
 if(bs.matches!==1||bh.selected.number!==10000||bc.usedEvents!==99996||bc.partitions.length!==200||JSON.stringify(bd)!==JSON.stringify({search:bs,storage:bc,detail:bh}))throw Error("Full load dashboard mismatch");
 const newIssue={...issue,requestId:crypto.randomUUID(),transactionId:unusedTx,recipient:"容量境界新規"};
 const newPlan=await timed("issue-preview",()=>bench.previewIssuanceCommand(newIssue,eo));
 const newResult=await timed("issue-commit",()=>bench.commitIssuanceCommand(newPlan.token,confirm));
 if(newResult.event.document.number!==10001)throw Error("Full load issuance numbering");
 const change={requestId:crypto.randomUUID(),type:"correct",at,documentId:lastDoc,recipient:"容量境界訂正",reason:"試験訂正"};
 const benchmarkCorrectionPlan=await timed("correction-preview",()=>bench.previewIssuanceCommand(change,eo));
 const cr=await timed("correction-commit",()=>bench.commitIssuanceCommand(benchmarkCorrectionPlan.token,confirm));
 if(cr.event.document.number!==10002)throw Error("Full load correction numbering");
 const out={requestId:crypto.randomUUID(),type:"output",at,documentId:change.requestId,medium:"paper-simulation"};
 const outPlan=await timed("output-preview",()=>bench.previewIssuanceCommand(out));
 await timed("output-commit",()=>bench.commitIssuanceCommand(outPlan.token,confirm));
 const reserved=await bench.readIssuanceStorage();if(reserved.usedEvents!==99999||reserved.reservedEvents!==1||reserved.availableEvents!==0)throw Error("Full load reserve mismatch");
 const delivery={requestId:crypto.randomUUID(),type:"delivered",at,documentId:change.requestId,outputRequestId:out.requestId,confirmation:"simulated-delivery-confirmed"};
 const dp=await timed("delivery-preview",()=>bench.previewIssuanceCommand(delivery));
 await timed("delivery-commit",()=>bench.commitIssuanceCommand(dp.token,confirm));
 const finalSummary=await timed("storage-100000",()=>bench.readIssuanceStorage());
 if(finalSummary.usedEvents!==100000||finalSummary.remainingEvents!==0||finalSummary.unresolvedOutputs!==0||finalSummary.nextNumber!==10003)throw Error("Full load final counts mismatch");
 await reject(()=>bench.previewIssuanceCommand({...delivery,requestId:crypto.randomUUID()}));
 const bigBackup=await timed("export-100000",()=>bench.exportIssuancePeriods());
 if(!(await timed("verify-100000",()=>bench.verifyIssuancePeriods(bigBackup.controlText,bigBackup.partTexts))).identical)throw Error("Full load final backup mismatch");
 bench.close();
 console.log("PASS full 100k IndexedDB benchmark: "+JSON.stringify({events:100000,transactions:10001,documents:10002,partitions:finalSummary.partitions.length,serializedBytes:finalSummary.usedBytes,heapMeasurement:mem()===null?"unavailable":"nonstandard browser estimate",measurements:benchmark}));
 }
 db.close();return retView.ledger.events.length
});assert.equal(issuanceResult,5);console.log("PASS "+name+" isolated issuance journal committed-sale gate, atomic numbering, competing preview refusal, request retry, pending cash rejection, restart recovery, search/history, encrypted atomic backup/restore, stale target refusal and restored number continuation");



// Phase 106: a separate browser context for a near-64MiB document ledger.
// Use one committed source and a genuine correction chain so the source
// snapshot stays comfortably below its separate 96MiB backup budget.
const capacityContext=await b.newContext(),capacityPage=await capacityContext.newPage();
try{
 await capacityPage.goto(origin);
 const byteResult=await capacityPage.evaluate(async()=>{
  const {openJournal}=await import("/pos-dev/journal.mjs");
  const {makeTaxCashSale}=await import("/pos-dev/core.mjs");
  const {emptyIssuanceSimulation,applyIssuanceSimulation,issuanceCapacity,readIssuanceStorageSummary}=await import("/pos-dev/issuance-simulation.mjs");
  const {encodeIssuancePeriodBackup,packIssuancePeriods,unpackIssuancePeriods}=await import("/pos-dev/issuance-backup.mjs");
  const {emptyCatalog,promoteTaxCatalog,appendCatalogIssuer}=await import("/pos-dev/catalog.mjs");
  const {emptyCashBook}=await import("/pos-dev/cashbook.mjs");
  const registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",profile="load100k",at="2026-12-03T01:00:00.000Z",businessDate="2026-12-02",confirm="issuance-simulation-commit-verified";
  const opts={registerId,name:"ogb-pos-development-tax-issuance-load100k-byte-boundary",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,experimentalIssuanceCapacity:profile};
  const issuer={name:"容量試験商店",registrationNumber:"T1234567890123",simplifiedEligible:true},issuerFirst={effectiveFrom:"2026-12-01",issuer};
  const catalog=appendCatalogIssuer(promoteTaxCatalog(emptyCatalog(registerId),"tax-inclusive","tax-catalog-migration-verified"),issuerFirst,"issuer-profile-verified");
  const evidence={environment:"issuance-simulation",status:"registered",registrationNumber:issuer.registrationNumber,validFrom:"2026-12-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
  const sale=makeTaxCashSale({id:crypto.randomUUID(),registerId,businessDate,createdAt:businessDate+"T01:00:00.000Z",priceBasis:"tax-inclusive",lines:Array.from({length:200},(_,i)=>({sku:"BIG-"+i,name:"大容量日本語商品".repeat(20)+i,unitPrice:7,quantity:1,taxCategory:"standard",discount:0})),received:2000});
  const entry={sequence:1,event:sale},resolve=()=>({entry,issuerHistory:[issuerFirst],registrationEvidence:evidence}),limit=issuanceCapacity(profile).bytes,encoder=new TextEncoder(),actual=v=>encoder.encode(JSON.stringify(v)).length;
  let ledger=emptyIssuanceSimulation(registerId),previous=null,eventBytes=0,overflow=null;
  const start=performance.now();
  for(let i=1;i<=2000;i++){
   const recipient="容量境界 "+i,issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient};
   const event=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),issue,"issuance-simulation-verified",resolve).event;
   event.document.number=i;event.document.documentNumber="SIM-"+registerId+"-"+String(i).padStart(8,"0");
   if(previous!==null){event.command={requestId:issue.requestId,type:"correct",at,documentId:previous,recipient,reason:"容量境界訂正"};event.document.revisionOf=previous}
   const n=actual(event),projected=actual({...ledger,nextNumber:i+1,events:[]})+eventBytes+n+ledger.events.length;
   if(projected>limit){overflow=event.command;break}
   eventBytes+=n;ledger.events.push(event);ledger.nextNumber=i+1;previous=event.document.documentId
  }
  if(!overflow||!previous||ledger.events.length<500)throw Error("64MiB fixture not reached");
  const summary=readIssuanceStorageSummary(ledger,resolve,profile);
  if(summary.usedBytes!==actual(ledger)||summary.remainingBytes<1024||summary.remainingBytes>200000)throw Error("64MiB fixture capacity mismatch");
  const full={version:2,journal:{version:1,registerId,nextSequence:2,pending:null,entries:[entry],abandoned:[]},catalog,cashbook:emptyCashBook(registerId)};
  let packed=await encodeIssuancePeriodBackup(full,ledger,registerId,{profile,maxEvents:50});
  const documents=ledger.events.length,expectedBytes=summary.usedBytes,fileCount=packed.partTexts.length;
  ledger=null;
  let db=await openJournal(opts);
  const restoreStart=performance.now(),plan=await db.previewIssuancePeriodsRestore(packed.controlText,packed.partTexts);
  if(plan.issuanceEvents!==documents||plan.documents!==documents)throw Error("64MiB restore plan mismatch");
  await db.restoreIssuanceSimulationBackup(plan.token,"issuance-simulation-restore-verified");
  const restoreMs=Math.round(performance.now()-restoreStart);
  db.close();db=await openJournal({...opts,allowCreate:false});
  if(!(await db.verifyIssuancePeriods(packed.controlText,packed.partTexts)).identical)throw Error("64MiB restored backup mismatch");
  packed=null;
  const storage=await db.readIssuanceStorage(),found=await db.searchIssuanceDocuments({status:"current",pageSize:1});
  if(storage.usedBytes!==expectedBytes||storage.documents!==documents||found.matches!==1||found.rows[0].documentId!==previous)throw Error("64MiB read mismatch");
  let refused=false;try{await db.previewIssuanceCommand(overflow,{registrationEvidence:evidence})}catch(e){if(!/capacity/.test(String(e)))throw e;refused=true}
  if(!refused)throw Error("64MiB overflow accepted");
  const output={requestId:crypto.randomUUID(),type:"output",at,documentId:previous,medium:"paper-simulation"};
  const op=await db.previewIssuanceCommand(output);await db.commitIssuanceCommand(op.token,confirm);
  if((await db.readIssuanceStorage()).reservedEvents!==1)throw Error("64MiB output reserve missing");
  const delivered={requestId:crypto.randomUUID(),type:"delivered",at,documentId:previous,outputRequestId:output.requestId,confirmation:"simulated-delivery-confirmed"};
  const dp=await db.previewIssuanceCommand(delivered);await db.commitIssuanceCommand(dp.token,confirm);
  const after=await db.readIssuanceStorage();
  if(after.usedEvents!==documents+2||after.nextNumber!==documents+1||after.unresolvedOutputs!==0||after.usedBytes>limit)throw Error("64MiB completion mismatch");
  const plainElapsedMs=Math.round(performance.now()-start);
  // Phase 113: export the real restored and subsequently updated IndexedDB
  // ledger, encrypt each period, then combine into a single portable file.
  // Retain neither the old plaintext parts nor the original large fixture.
  const password="synthetic-64MiB-backup-test-only",expectedFingerprint=await db.readIssuanceBackupFingerprint();
  const encryptedStart=performance.now();
  let encrypted=await db.exportIssuancePeriods({password,maxEvents:50});
  const encryptedParts=encrypted.partTexts.length,encodeMs=Math.round(performance.now()-encryptedStart);
  let packageFile=packIssuancePeriods(encrypted,profile);encrypted=null;
  const packageBytes=packageFile.size;
  if(packageBytes<=after.usedBytes)throw Error("Encrypted transport unexpectedly small");
  const reject=async(operation,pattern)=>{
   try{await operation()}catch(e){if(!pattern.test(String(e)))throw e;return}
   throw Error("Invalid large encrypted backup accepted")
  };
  await reject(()=>unpackIssuancePeriods(packageFile.slice(0,packageFile.size-1),profile),/length mismatch/);
  await reject(()=>unpackIssuancePeriods(packageFile),/aggregate limit/);
  const unpackStart=performance.now();
  let decoded=await unpackIssuancePeriods(packageFile,profile);packageFile=null;
  const unpackMs=Math.round(performance.now()-unpackStart);
  // A separate, empty register database with the same synthetic register ID.
  const targetOpts={...opts,name:opts.name+"-encrypted-restore"};
  let target=await openJournal(targetOpts);
  try{
   const emptyFingerprint=await target.readIssuanceBackupFingerprint();
   await reject(()=>target.previewIssuancePeriodsRestore(decoded.controlText,decoded.partTexts,{password:"incorrect-64MiB-test-password"}),/Incorrect password/);
   if(await target.readIssuanceBackupFingerprint()!==emptyFingerprint)throw Error("Wrong password changed empty target");
   // Mutate the last encrypted part without changing its string length.
   const i=decoded.partTexts.length-1,original=decoded.partTexts[i],damaged=JSON.parse(original);
   if(typeof damaged.ciphertext!=="string"||!damaged.ciphertext.length)throw Error("Missing encrypted ciphertext");
   damaged.ciphertext=(damaged.ciphertext[0]==="A"?"B":"A")+damaged.ciphertext.slice(1);
   decoded.partTexts[i]=JSON.stringify(damaged);
   await reject(()=>target.previewIssuancePeriodsRestore(decoded.controlText,decoded.partTexts,{password}),/Incorrect password|damaged encrypted backup/);
   decoded.partTexts[i]=original;
   if(await target.readIssuanceBackupFingerprint()!==emptyFingerprint)throw Error("Damaged part changed empty target");
   const restoreStart=performance.now();
   const plan=await target.previewIssuancePeriodsRestore(decoded.controlText,decoded.partTexts,{password});
   if(plan.documents!==documents||plan.issuanceEvents!==documents+2||plan.unresolvedOutputs!==0||plan.nextNumber!==documents+1)throw Error("Encrypted restore preview mismatch");
   if(await target.readIssuanceBackupFingerprint()!==emptyFingerprint)throw Error("Encrypted preview wrote data");
   await target.restoreIssuanceSimulationBackup(plan.token,"issuance-simulation-restore-verified");
   const encryptedRestoreMs=Math.round(performance.now()-restoreStart);
   target.close();target=await openJournal({...targetOpts,allowCreate:false});
   const verifyStart=performance.now();
   const verified=await target.verifyIssuancePeriods(decoded.controlText,decoded.partTexts,{password,includeFingerprint:true});
   const verifyMs=Math.round(performance.now()-verifyStart);
   if(!verified.identical||verified.fingerprint!==expectedFingerprint||verified.issuanceEvents!==documents+2||verified.transactions!==1)throw Error("Encrypted restore exact fingerprint mismatch");
   decoded=null;
   const restored=await target.readIssuanceStorage();
   if(restored.usedBytes!==after.usedBytes||restored.nextNumber!==after.nextNumber||restored.usedEvents!==after.usedEvents)throw Error("Encrypted restart capacity mismatch");
   if(await db.readIssuanceBackupFingerprint()!==expectedFingerprint)throw Error("Encrypted backup changed original register");
   return {documents,bytes:expectedBytes,files:fileCount,restoreMs,elapsedMs:plainElapsedMs,finalBytes:after.usedBytes,encrypted:{parts:encryptedParts,packageBytes,encodeMs,unpackMs,restoreMs:encryptedRestoreMs,verifyMs,elapsedMs:Math.round(performance.now()-encryptedStart)}}
  }finally{target.close();db.close()}
 });
 console.log("PASS "+name+" 64MiB browser backup and boundary: "+JSON.stringify(byteResult));
}finally{await capacityContext.close()}

const printPage=await context.newPage({});await printPage.goto(origin+"/issuance-print-test");await printPage.waitForFunction(()=>Array.from(document.styleSheets).some(sheet=>sheet.href?.endsWith("/pos-dev/issuance-print.css")));await printPage.emulateMedia({media:"print"});
const printResult=await printPage.evaluate(async()=>{
 const {renderIssuancePrint}=await import("/pos-dev/issuance-print.mjs"),{makeTaxCashSale}=await import("/pos-dev/core.mjs"),{emptyIssuanceSimulation,applyIssuanceSimulation}=await import("/pos-dev/issuance-simulation.mjs");
 const registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",at="2026-12-03T01:00:00.000Z",businessDate="2026-12-02",sale=makeTaxCashSale({id:crypto.randomUUID(),registerId,businessDate,createdAt:"2026-12-02T01:00:00.000Z",priceBasis:"tax-inclusive",lines:Array.from({length:20},(_,i)=>({sku:"SKU-"+i,name:"架空商品"+i+"長い商品名の確認".repeat(5),unitPrice:110,quantity:1,taxCategory:i%2?"standard":"reduced",discount:0})),received:2200});
 const issuerHistory=[{effectiveFrom:"2026-01-01",issuer:{name:"架空商店",registrationNumber:"T0000000000000",simplifiedEligible:true}}],registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:"T0000000000000",validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},resolve=()=>({entry:{sequence:1,event:sale},issuerHistory,registrationEvidence});
 const command={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient:"架空宛名"+"長い宛名".repeat(20)},ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),command,"issuance-simulation-verified",resolve).ledger;
 if(!Array.from(document.styleSheets).some(sheet=>sheet.href?.endsWith("/pos-dev/issuance-print.css")))throw Error("Print stylesheet missing");
 const box=document.createElement("div");document.body.append(box);const results=[];
 try{for(const paper of ["58","80","a4"]){const m=renderIssuancePrint(box,ledger,resolve,command.requestId,{paper}),article=box.firstElementChild;const width=article.getBoundingClientRect().width;if(Math.abs(width-m.layout.contentWidth*96/25.4)>2||article.scrollWidth>article.clientWidth+2||article.querySelectorAll(".issuance-print-line").length!==20||!article.textContent.includes("練習用・発行不可"))throw Error("Print layout mismatch "+paper+" width="+width+" scroll="+article.scrollWidth+" client="+article.clientWidth);for(const pair of article.querySelectorAll(".issuance-print-pair,.issuance-print-line")){if(pair.scrollWidth>pair.clientWidth+2||getComputedStyle(pair).breakInside!=="avoid")throw Error("Print row overflow or split protection missing "+paper)}results.push({paper,width,lines:20})}}finally{box.remove()}return results
});assert.equal(printResult.length,3);await printPage.close();console.log("PASS "+name+" isolated issuance print layout 58/80/A4, long text and 20 lines, no horizontal overflow");

const iuContext=await b.newContext(),iu=await iuContext.newPage();iu.on("dialog",dialog=>dialog.accept());await iu.goto(origin+"/pos-dev/issuance-practice.html");
await iu.locator("#issueInitialize").waitFor({state:"visible"});await iu.locator("#issueInitialize").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験台帳を作成"));
await iu.locator("#issueSample").click();await iu.locator("#issuePending").waitFor({state:"visible"});await iu.locator("#issueFollowupCash").waitFor({state:"visible"});await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled);assert.match(await iu.locator("#issuePendingSummary").textContent(),/売上 110円 ／ 現金預かり 110円 ／ 釣銭 0円/);assert.match(await iu.locator("#issuePendingSummary").textContent(),/架空商品 × 1/);assert.equal(await iu.locator("#issueSample").isDisabled(),true);await iu.locator("#issueFollowupCashJump").click();assert.equal(await iu.locator("#issueCashConfirm").evaluate(e=>document.activeElement===e),true);await iu.locator("#issueCashConfirm").click();await iu.locator("#issueFollowupPanel").waitFor({state:"hidden"});
assert.equal(await iu.locator("#issuePreview").isDisabled(),true);
await iu.locator("#issueTransactions button").first().click();await iu.waitForFunction(()=>document.getElementById("issueSelectedTx").textContent.includes("売上 110円")&&!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled);assert.match(await iu.locator("#issueSelectedTx").textContent(),/売上 110円/);assert.equal(await iu.locator("#issueTransactions [aria-current=true]").count(),1);assert.equal(await iu.locator("#issueMode option[value=return]").isDisabled(),true);
await iu.locator("#issueMode").selectOption("standard");await iu.locator("#issueRecipient").fill("架空の旧入力");await iu.locator("#issueEvidence").check();await iu.locator("#issuePreview").click();await iu.locator("#issueReview").waitFor({state:"visible"});
await iu.locator("#issueClearTx").click();await iu.waitForFunction(()=>document.getElementById("issueSelectedTx").textContent==="取引未選択"&&!document.getElementById("issueWorkspace").disabled);assert.equal(await iu.locator("#issueReview").isHidden(),true);assert.equal(await iu.locator("#issuePreview").isDisabled(),true);assert.equal(await iu.locator("#issueTransactions [aria-current=true]").count(),0);
await iu.locator("#issueTransactions button").first().click();await iu.waitForFunction(()=>document.getElementById("issueSelectedTx").textContent.includes("売上 110円")&&!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled);assert.equal(await iu.locator("#issueRecipient").inputValue(),"");assert.equal(await iu.locator("#issueEvidence").isChecked(),false);assert.equal(await iu.locator("#issueMode").inputValue(),"receipt");
await iu.locator("#issueMode").selectOption("standard");await iu.locator("#issueRecipient").fill("架空購入者A");await iu.locator("#issueEvidence").check();await iu.locator("#issuePreview").click();await iu.locator("#issueReview").waitFor({state:"visible"});
await iu.locator("#issueRecipient").fill("架空購入者B");assert.equal(await iu.locator("#issueReview").isHidden(),true);assert.equal(await iu.locator("#issueReviewBody").textContent(),"");await iu.locator("#issuePreview").click();await iu.locator("#issueReview").waitFor({state:"visible"});assert.match(await iu.locator("#issueReviewBody").textContent(),/確認する操作：新規発行/);assert.match(await iu.locator("#issueCommit").textContent(),/新規発行/);await iu.locator("#issueCommit").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了"));assert.match(await iu.locator("#issueRows").textContent(),/架空購入者B/);assert.match(await iu.locator("#issueCommitResultBody").textContent(),/新規発行：SIM-/);await iu.locator("#issueCloseCommitResult").click();assert.equal(await iu.locator("#issueCommitResult").isHidden(),true);
assert.equal(await iu.locator("#issuePreview").isDisabled(),true);assert.match(await iu.locator("#issueTransactions .issue-tx-status").first().textContent(),/発行済み（1件）/);assert.match(await iu.locator("#issueTxIssuanceStatus").textContent(),/発行履歴あり/);assert.equal(await iu.locator("#issueExistingDocument").isVisible(),true);
assert.equal(await iu.locator("#issueAction option[value=cancel]").isDisabled(),false);assert.equal(await iu.locator("#issueAction option[value=delivered]").isDisabled(),true);assert.equal(await iu.locator("#issueAction option[value=unknown]").isDisabled(),true);
await iu.locator("#issueAction").selectOption("cancel");await iu.locator("#issueReason").fill("試験取消の確認だけ");await iu.locator("#issueActionPreview").click();await iu.locator("#issueReview").waitFor({state:"visible"});assert.match(await iu.locator("#issueReviewBody").textContent(),/取消理由：試験取消の確認だけ/);assert.match(await iu.locator("#issueReviewBody").textContent(),/元取引・発行番号・履歴は削除しません/);await iu.locator("#issueDiscard").click();assert.equal(await iu.locator("#issueReviewBody").textContent(),"");
await iu.locator("#issueAction").selectOption("correct");await iu.locator("#issueCorrectRecipient").fill("架空購入者C");await iu.locator("#issueReason").fill("試験訂正");await iu.locator("#issueActionPreview").click();await iu.locator("#issueReview").waitFor({state:"visible"});const phase127Correction=await iu.locator("#issueReviewBody").textContent();assert.match(phase127Correction,/訂正前の宛名：架空購入者B/);assert.match(phase127Correction,/訂正後の宛名：架空購入者C/);assert.match(phase127Correction,/訂正理由：試験訂正/);assert.match(await iu.locator("#issueCommit").textContent(),/宛名訂正/);await iu.locator("#issueCommit").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了"));assert.match(await iu.locator("#issueHistory").textContent(),/訂正済み/);assert.match(await iu.locator("#issueCommitResultBody").textContent(),/訂正後の帳票と元の履歴を保持/);
await iu.locator("#issueAction").selectOption("output");await iu.locator("#issueActionPreview").click();await iu.locator("#issueReview").waitFor({state:"visible"});assert.match(await iu.locator("#issueReviewBody").textContent(),/出力要求のみを記録します。実際の印刷は行いません/);assert.match(await iu.locator("#issueReviewBody").textContent(),/対象宛名：架空購入者C/);await iu.locator("#issueCommit").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了"));await iu.reload();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));await iu.locator("#issueFollowupOutputs").waitFor({state:"visible"});assert.match(await iu.locator("#issueFollowupOutputCount").textContent(),/1件/);await iu.locator("#issueQuery").fill("一致しない宛名");await iu.locator("#issueFollowupOutputJump").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("1件"));assert.equal(await iu.locator("#issueQuery").inputValue(),"");assert.equal(await iu.locator("#issueFilterDelivery").inputValue(),"pending");await iu.locator("#issueRows button").first().click();await iu.locator("#issueOutputResolution").waitFor({state:"visible"});
for(const type of ["correct","output","cancel"])assert.equal(await iu.locator("#issueAction option[value="+type+"]").isDisabled(),true);
for(const type of ["delivered","unknown"])assert.equal(await iu.locator("#issueAction option[value="+type+"]").isDisabled(),false);
assert.equal(await iu.locator("#issueActionPreview").isDisabled(),true);assert.match(await iu.locator("#issueActionHint").textContent(),/交付結果を確認するまで/);
await iu.locator("#issueOutputDelivered").click();await iu.locator("#issueReview").waitFor({state:"visible"});assert.match(await iu.locator("#issueReviewBody").textContent(),/実際に交付したことを確認/);await iu.locator("#issueDiscard").click();assert.equal(await iu.locator("#issueOutputResolution").isVisible(),true);await iu.locator("#issueOutputUnknown").click();await iu.locator("#issueReview").waitFor({state:"visible"});assert.match(await iu.locator("#issueReviewBody").textContent(),/自動で再印刷・再交付は行いません/);assert.match(await iu.locator("#issueCommit").textContent(),/交付結果不明/);assert.equal(await iu.locator("#issueCommitResult").isHidden(),true);console.log("PASS "+name+" explicit review action, original and corrected recipient, cancellation preview, output and delivery consequences");await iu.locator("#issueCommit").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了"));
await iu.locator("#issueFollowupPanel").waitFor({state:"hidden"});assert.equal(await iu.locator("#issueOutputResolution").isHidden(),true);assert.match(await iu.locator("#issueCommitResultBody").textContent(),/交付結果不明を記録しました/);await iu.locator("#issueAllDocuments").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));assert.equal(await iu.locator("#issueFilterDelivery").inputValue(),"");assert.equal(await iu.locator("#issueAllDocuments").isHidden(),true);console.log("PASS "+name+" output resolution shortcuts, cancelled preview, explicit result confirmation and return to unfiltered delivery");
const phase132Before=await iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return JSON.stringify(await j.readIssuanceLedger())}finally{j.close()}});
await iu.locator("#issueTransactions button").first().click();await iu.waitForFunction(()=>document.getElementById("issueTxIssuanceStatus").textContent.includes("発行履歴あり")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issuePreview").isDisabled(),true);assert.equal(await iu.locator("#issueRefund").isEnabled(),true);assert.match(await iu.locator("#issueRefundStatus").textContent(),/返品可能：1点 ／ 110円/);assert.match(await iu.locator("#issueTxIssuanceStatus").textContent(),/2件/);assert.match(await iu.locator("#issueTransactions .issue-tx-status").first().textContent(),/発行済み（2件）/);
await iu.locator("#issueExistingDocument").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("選択取引の発行履歴を表示しました"));
assert.match(await iu.locator("#issueSelectedSummary").textContent(),/架空購入者C/);assert.match(await iu.locator("#issueHistory").textContent(),/訂正済み/);assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);assert.equal(await iu.locator("#issueReview").isHidden(),true);
const phase132After=await iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return JSON.stringify(await j.readIssuanceLedger())}finally{j.close()}});assert.equal(phase132After,phase132Before);
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件")&&!document.getElementById("issueWorkspace").disabled);
await iu.locator("#issueTransactionDocuments").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("選択取引の全帳票を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueTxSearchLabel").textContent(),/取引 1 の帳票のみ表示/);assert.equal(await iu.locator("#issueRows button").count(),2);assert.equal(await iu.locator("#issueDetail").isHidden(),true);
await iu.locator("#issueFilterStatus").selectOption("superseded");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("1件")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issueTxSearchScope").isVisible(),true);assert.match(await iu.locator("#issueRows").textContent(),/訂正済み/);
await iu.locator("#issueClearTxSearch").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("取引の絞り込みを解除しました")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issueFilterStatus").inputValue(),"superseded");assert.equal(await iu.locator("#issueTxSearchScope").isHidden(),true);
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件")&&!document.getElementById("issueWorkspace").disabled);
console.log("PASS "+name+" existing transaction issuance blocks duplicate issue, opens latest corrected history, preserves refund and ledger");
const phase121Rows=await iu.locator("#issueRows").textContent();
await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});
await iu.locator("#issueCorrectRecipient").fill("架空の訂正宛名");await iu.locator("#issueReason").fill("架空の訂正理由");
await iu.locator("#issueSearch").click();await iu.locator("#issueDetail").waitFor({state:"hidden"});assert.equal(await iu.locator("#issueHistory").textContent(),"");assert.equal(await iu.locator("#issueReview").isHidden(),true);
await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});assert.equal(await iu.locator("#issueCorrectRecipient").inputValue(),"");assert.equal(await iu.locator("#issueReason").inputValue(),"");assert.equal(await iu.locator("#issueAction").inputValue(),"correct");
await iu.locator("#issueQuery").fill("検索に一致しない架空の宛名");assert.equal(await iu.locator("#issueDetail").isHidden(),true);assert.equal(await iu.locator("#issuePrintPreview").isDisabled(),true);assert.equal(await iu.locator("#issueActionPreview").isDisabled(),true);
await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("0件"));assert.equal(await iu.locator("#issueRows button").count(),0);
await iu.locator("#issueQuery").fill("");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));assert.equal(await iu.locator("#issueRows").textContent(),phase121Rows);assert.equal(await iu.locator("#issueDetail").isHidden(),true);
console.log("PASS "+name+" document selection reset on filter and search, cleared action fields, no stale actions and unchanged list");
await iu.locator("#issueMin").fill("不正な金額");
assert.equal(await iu.locator("#issueRows button").count(),0);assert.match(await iu.locator("#issueSearchInfo").textContent(),/検索条件が変更/);
assert.equal(await iu.locator("#issuePrev").isDisabled(),true);assert.equal(await iu.locator("#issueNext").isDisabled(),true);
await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("検索できませんでした"));assert.equal(await iu.locator("#issueRows button").count(),0);
await iu.locator("#issueRefresh").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));
assert.equal(await iu.locator("#issueRows button").count(),0);assert.match(await iu.locator("#issueSearchInfo").textContent(),/検索できませんでした/);
await iu.locator("#issueMin").fill("");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));assert.equal(await iu.locator("#issueRows").textContent(),phase121Rows);
console.log("PASS "+name+" stale search rows removed, invalid filter isolated from dashboard refresh and valid search recovery");
const readPhase123Ledger=()=>iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return JSON.stringify(await j.readIssuanceLedger())}finally{j.close()}});
const phase123Before=await readPhase123Ledger();
assert.equal(await iu.locator("#issueResetSearch").isDisabled(),true);
await iu.locator("#issueQuery").fill("架空の一致しない宛名");await iu.locator("#issueMin").fill("100");await iu.locator("#issueFilterStatus").selectOption("current");await iu.locator("#issueFilterDelivery").selectOption("pending");
await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("0件"));
await iu.locator("#issueAllDocuments").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("交付状態による絞り込みを解除"));
assert.equal(await iu.locator("#issueFilterDelivery").inputValue(),"");assert.equal(await iu.locator("#issueQuery").inputValue(),"架空の一致しない宛名");assert.equal(await iu.locator("#issueMin").inputValue(),"100");assert.equal(await iu.locator("#issueFilterStatus").inputValue(),"current");
await iu.locator("#issueMin").fill("不正な金額");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("検索できませんでした"));
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("検索条件をすべて解除しました"));
for(const id of ["issueQuery","issueTxFrom","issueTxTo","issueFrom","issueTo","issueMin","issueMax","issueFilterMode","issueFilterStatus","issueFilterDelivery"])assert.equal(await iu.locator("#"+id).inputValue(),"");
assert.equal(await iu.locator("#issueRows").textContent(),phase121Rows);assert.equal(await iu.locator("#issueDetail").isHidden(),true);assert.equal(await iu.locator("#issueResetSearch").isDisabled(),true);assert.equal(await readPhase123Ledger(),phase123Before);
console.log("PASS "+name+" full search reset, delivery-only reset preserves other filters, invalid input recovery and unchanged persisted ledger");
await iu.locator("#issueMin").fill("０");await iu.locator("#issueMax").fill("９９９，９９９，９９９，９９９，９９９");
await iu.locator("#issueMax").press("Enter");await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));assert.equal(await iu.locator("#issueRows").textContent(),phase121Rows);
await iu.locator("#issueMin").fill("1,23");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("金額下限は0以上の整数"));assert.equal(await iu.locator("#issueRows button").count(),0);
await iu.locator("#issueMin").fill("1,000");await iu.locator("#issueMax").fill("100");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("金額下限は金額上限以下"));
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));
await iu.locator("#issueTxFrom").fill("2026-12-02");await iu.locator("#issueTxTo").fill("2026-12-01");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("取引日の開始日は終了日以前"));
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));
await iu.locator("#issueFrom").fill("2026-12-02");await iu.locator("#issueTo").fill("2026-12-01");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("発行日の開始日は終了日以前"));
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));
await iu.locator("#issueQuery").fill("一致しない架空の宛名");await iu.locator("#issueQuery").press("Enter");await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("条件に一致する帳票がありません"));assert.equal(await iu.locator("#issueRows button").count(),0);
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));assert.equal(await iu.locator("#issueRows").textContent(),phase121Rows);assert.equal(await readPhase123Ledger(),phase123Before);
console.log("PASS "+name+" localized search amounts, specific range errors, Enter search, no-match guidance and unchanged ledger");
await iu.locator("#issueFilterStatus").selectOption("current");await iu.locator("#issueSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("1件"));
const phase125Rows=await iu.locator("#issueRows").textContent();
await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});
assert.equal(await iu.locator("#issueRows [aria-current=true]").count(),1);assert.equal(await iu.locator("#issueRows .issue-selected-row").count(),1);assert.match(await iu.locator("#issueSelectedSummary").textContent(),/操作対象：.*現行/);
await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});
await iu.locator("#issueCloseDetail").click();await iu.locator("#issueDetail").waitFor({state:"hidden"});
assert.equal(await iu.locator("#issueSelectedSummary").textContent(),"");assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);assert.equal(await iu.locator("#issueRows [aria-current=true]").count(),0);assert.equal(await iu.locator("#issueRows .issue-selected-row").count(),0);assert.equal(await iu.locator("#issueRows").textContent(),phase125Rows);assert.equal(await iu.locator("#issueFilterStatus").inputValue(),"current");
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件"));assert.equal(await iu.locator("#issueRows").textContent(),phase121Rows);assert.equal(await readPhase123Ledger(),phase123Before);
console.log("PASS "+name+" selected document highlight, verified target summary, close detail keeps search and unchanged persisted ledger");
await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});
for(const type of ["correct","output"])assert.equal(await iu.locator("#issueAction option[value="+type+"]").isDisabled(),false);
for(const type of ["delivered","unknown","cancel"])assert.equal(await iu.locator("#issueAction option[value="+type+"]").isDisabled(),true);
assert.match(await iu.locator("#issueActionHint").textContent(),/通常の取消ができません/);
await iu.locator("#issueRows button").nth(1).click();await iu.locator("#issueDetail").waitFor({state:"visible"});
assert.equal(await iu.locator("#issueAction").isDisabled(),true);assert.equal(await iu.locator("#issueActionPreview").isDisabled(),true);assert.equal(await iu.locator("#issuePrintPreview").isDisabled(),false);
await iu.locator("#issueCloseDetail").click();assert.equal(await readPhase123Ledger(),phase123Before);
console.log("PASS "+name+" state-specific document actions, pending and historical restrictions, read-only preview and unchanged ledger");
await iu.locator("#issueTransactions button").first().click();await iu.locator("#issueRefund").click();await iu.locator("#issuePending").waitFor({state:"visible"});await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled);assert.equal(await iu.locator("#issueRefund").isDisabled(),true);
assert.match(await iu.locator("#issuePendingSummary").textContent(),/返品 ／ 返金額 110円/);assert.match(await iu.locator("#issuePendingSummary").textContent(),/元売上：取引 1/);assert.doesNotMatch(await iu.locator("#issuePendingSummary").textContent(),/現金預かり/);assert.equal(await iu.locator("#issueSample").isDisabled(),true);
const phase138Ledger=await readPhase123Ledger();
assert.match(await iu.locator("#issueCashGate").textContent(),/未確定の現金処理/);assert.equal(await iu.locator("#issueCashGate").isVisible(),true);
await iu.locator("#issueExistingDocument").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("選択取引の発行履歴を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issueAction").isDisabled(),true);assert.equal(await iu.locator("#issueActionPreview").isDisabled(),true);assert.match(await iu.locator("#issueActionHint").textContent(),/現金処理の確認/);
await iu.locator("#issuePrintPreview").click();await iu.waitForFunction(()=>!document.getElementById("issuePrintPreviewBody").hidden&&!document.getElementById("issueWorkspace").disabled);assert.equal(await iu.locator("#issuePrintExecute").isDisabled(),true);assert.equal(await readPhase123Ledger(),phase138Ledger);
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("2件")&&!document.getElementById("issueWorkspace").disabled);
await iu.locator("#issueCashConfirm").click();await iu.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);assert.equal(await iu.locator("#issueCashGate").isHidden(),true);assert.equal(await iu.locator("#issuePendingSummary").textContent(),"");assert.equal(await iu.locator("#issueSample").isEnabled(),true);
console.log("PASS "+name+" pending cash gate blocks issuance actions and print, permits read-only preview, unchanged ledger and recovery");assert.equal(await iu.locator("#issueRefund").isDisabled(),true);assert.match(await iu.locator("#issueRefundStatus").textContent(),/返品可能な数量がありません/);await iu.locator("#issueTransactions button").nth(1).click();await iu.waitForFunction(()=>document.getElementById("issueSelectedTx").textContent.includes("返品 110円")&&!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled);assert.match(await iu.locator("#issueSelectedTx").textContent(),/返品 110円/);assert.equal(await iu.locator("#issueMode").inputValue(),"return");assert.match(await iu.locator("#issueTransactions .issue-tx-status").first().textContent(),/発行済み（2件）/);assert.match(await iu.locator("#issueTransactions .issue-tx-status").nth(1).textContent(),/未発行/);console.log("PASS "+name+" mixed sale and return transaction issuance labels");
for(const type of ["receipt","standard","simplified"])assert.equal(await iu.locator("#issueMode option[value="+type+"]").isDisabled(),true);
assert.equal(await iu.locator("#issueRecipient").inputValue(),"");assert.equal(await iu.locator("#issueEvidence").isChecked(),false);
console.log("PASS "+name+" transaction selection reset, clear action, matching issuance modes and selected transaction context");
await iu.locator("#issueEvidence").check();await iu.locator("#issuePreview").click();await iu.evaluate(()=>{document.getElementById("issuePrintPanel").scrollIntoView=()=>{throw Error("Synthetic post-commit display failure")}});
await iu.locator("#issueCommitPrint").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("記録は保存済みです"));
assert.match(await iu.locator("#issueCommitResultBody").textContent(),/再度確定せず/);assert.equal(await iu.locator("#issueReview").isHidden(),true);
await iu.evaluate(()=>{delete document.getElementById("issuePrintPanel").scrollIntoView});
const phase129Saved=await readPhase123Ledger();assert.equal(await iu.locator("#issueRecoverCommit").isVisible(),true);
await iu.evaluate(()=>{document.getElementById("issueDetail").scrollIntoView=()=>{throw Error("Synthetic recovery display failure")}});
await iu.locator("#issueRecoverCommit").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.includes("保存済み履歴を表示できませんでした"));
assert.equal(await iu.locator("#issueRecoverCommit").isVisible(),true);assert.equal(await readPhase123Ledger(),phase129Saved);
await iu.evaluate(()=>{delete document.getElementById("issueDetail").scrollIntoView});
await iu.locator("#issueRecoverCommit").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("保存済みの操作履歴を確認しました"));
assert.match(await iu.locator("#issueSelectedSummary").textContent(),/適格返還請求書/);assert.equal(await iu.locator("#issueRows button").count(),1);assert.equal(await iu.locator("#issueReview").isHidden(),true);assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);assert.equal(await readPhase123Ledger(),phase129Saved);assert.equal(await iu.locator("#issueCommitResult").isHidden(),true);
console.log("PASS "+name+" saved-operation recovery retries read-only, verifies exact history, no duplicate issuance or automatic print");
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("3件"));assert.match(await iu.locator("#issueRows").textContent(),/適格返還請求書/);
await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});
const phase134Ledger=await readPhase123Ledger();
await iu.locator("#issueTransactions button").first().click();await iu.waitForFunction(()=>document.getElementById("issueTxIssuanceStatus").textContent.includes("発行履歴あり")&&!document.getElementById("issueWorkspace").disabled);
await iu.locator("#issueTransactionDocuments").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("選択取引の全帳票を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issueRows button").count(),2);assert.doesNotMatch(await iu.locator("#issueRows").textContent(),/適格返還請求書/);
await iu.locator("#issueTransactions button").nth(1).click();await iu.waitForFunction(()=>document.getElementById("issueSelectedTx").textContent.includes("返品 110円")&&!document.getElementById("issueWorkspace").disabled);
await iu.locator("#issueTransactionDocuments").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("選択取引の全帳票を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issueRows button").count(),1);assert.match(await iu.locator("#issueRows").textContent(),/適格返還請求書/);assert.equal(await readPhase123Ledger(),phase134Ledger);
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("3件")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issueTxSearchScope").isHidden(),true);await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});
const phase135Ledger=await readPhase123Ledger();
assert.equal(await iu.locator("#issueOriginalTransaction").isVisible(),true);
await iu.locator("#issueOriginalTransaction").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("元売上を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueSelectedTx").textContent(),/取引 1 .*売上 110円/);assert.equal(await iu.locator("#issueDetail").isHidden(),true);assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);assert.equal(await iu.locator("#issuePreview").isDisabled(),true);
await iu.locator("#issueTxDetailOpen").click();await iu.waitForFunction(()=>!document.getElementById("issueTxDetail").hidden&&!document.getElementById("issueWorkspace").disabled);assert.equal(await iu.locator("#issueRefund").isDisabled(),true);assert.match(await iu.locator("#issueRefundStatus").textContent(),/返品可能な数量がありません/);const phase136Sale=await iu.locator("#issueTxDetailBody").textContent();assert.match(phase136Sale,/架空商品 × 1/);assert.match(phase136Sale,/税込合計 110円/);assert.match(phase136Sale,/累積返金 110円/);assert.match(phase136Sale,/残り返金可能額 0円/);assert.match(phase136Sale,/全数量返品済み/);assert.match(phase136Sale,/返品取引 2/);
await iu.locator("#issueExistingDocument").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("選択取引の発行履歴を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.equal(await iu.locator("#issueOriginalTransaction").isHidden(),true);assert.match(await iu.locator("#issueSelectedSummary").textContent(),/取引 1/);
await iu.locator("#issueDocumentTransaction").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("帳票に対応する取引を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueSelectedTx").textContent(),/取引 1 .*売上 110円/);
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("3件")&&!document.getElementById("issueWorkspace").disabled);
await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});
await iu.locator("#issueDocumentTransaction").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("帳票に対応する取引を表示しました")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueSelectedTx").textContent(),/取引 2 .*返品 110円/);assert.equal(await iu.locator("#issueRefund").isDisabled(),true);assert.equal(await iu.locator("#issuePreview").isDisabled(),true);
assert.equal(await iu.locator("#issueTxDetail").isHidden(),true);assert.equal(await iu.locator("#issueTxDetailBody").textContent(),"");
await iu.locator("#issueTxDetailOpen").click();await iu.waitForFunction(()=>!document.getElementById("issueTxDetail").hidden&&!document.getElementById("issueWorkspace").disabled);const phase136Return=await iu.locator("#issueTxDetailBody").textContent();assert.match(phase136Return,/元売上：取引 1/);assert.match(phase136Return,/架空商品 × 1/);assert.match(phase136Return,/返金額 110円/);assert.doesNotMatch(phase136Return,/現金預かり/);
await iu.locator("#issueTxDetailClose").click();await iu.waitForFunction(()=>document.getElementById("issueTxDetail").hidden&&!document.getElementById("issueWorkspace").disabled);assert.equal(await iu.locator("#issueTxDetailBody").textContent(),"");assert.equal(await readPhase123Ledger(),phase135Ledger);
console.log("PASS "+name+" read-only source transaction detail, sale return balance, return original, cleared details and unchanged ledger");
console.log("PASS "+name+" verified refund eligibility, pending cash gate, full-return refusal and original sale navigation");
await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});
console.log("PASS "+name+" document to exact sale and return, original sale navigation, no automatic action and unchanged ledger");
console.log("PASS "+name+" exact transaction scope distinguishes sale and return, supports compound filters, reset and unchanged ledger");
console.log("PASS "+name+" committed result summary, dismissal, saved result distinguished from injected post-commit UI failure and recovery without duplicate issuance");

await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});assert.match(await iu.locator("#issuePrintPreviewBody").textContent(),/返還額/);
const printBefore=await iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return JSON.stringify(await j.readIssuanceLedger())}finally{j.close()}});
for(const [paper,width] of [["58",48],["80",72],["a4",190]]){
 await iu.locator("#issuePaper").selectOption(paper);assert.equal(await iu.locator("#issuePrintWidth").inputValue(),String(width));await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});
 const article=iu.locator("#issuePrintPreviewBody article");assert.equal(await article.getAttribute("data-paper"),paper);assert.equal(await article.getAttribute("data-width"),String(width));assert.match(await article.textContent(),/練習用・発行不可/);assert.match(await article.textContent(),/返還額/);assert.match(await article.textContent(),/110円/);
 await iu.locator("#issuePrintClear").click();assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true)
}
await iu.locator("#issuePaper").selectOption("58");await iu.locator("#issuePrintWidth").fill("42");await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});assert.equal(await iu.locator("#issuePrintPreviewBody article").getAttribute("data-width"),"42");
await iu.locator("#issuePrintWidth").fill("55");assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);await iu.locator("#issuePrintPreview").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("処理を中止"));assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);
await iu.locator("#issuePrintWidth").fill("48");await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});
const printAfter=await iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return JSON.stringify(await j.readIssuanceLedger())}finally{j.close()}});assert.equal(printBefore,printAfter);
await iu.emulateMedia({media:"print"});assert.equal(await iu.locator("#issueWorkspace").isHidden(),true);assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);assert.equal(await iu.locator("#issuePrintBlock").isVisible(),true);

await iu.emulateMedia({media:"screen"});
await iu.evaluate(()=>{window.__practicePrintCalls=[];window.print=()=>{const sheet=document.getElementById("issuePrintSheet");window.__practicePrintCalls.push({authorized:document.body.classList.contains("issue-print-authorized"),text:sheet.textContent,paper:sheet.querySelector("article")?.dataset.paper});window.dispatchEvent(new Event("afterprint"))}});
await iu.locator("#issuePrintExecute").click();await iu.waitForFunction(()=>document.getElementById("issuePrintStatus").textContent.includes("印刷結果は自動判定しません"));
const calls=await iu.evaluate(()=>window.__practicePrintCalls);assert.equal(calls.length,1);assert.equal(calls[0].authorized,true);assert.equal(calls[0].paper,"58");assert.match(calls[0].text,/練習用・発行不可/);assert.match(calls[0].text,/返還額/);assert.equal(await iu.locator("#issuePrintSheet article").count(),0);
const outputAfterPrint=await iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return await j.readIssuanceLedger()}finally{j.close()}});
const outputBeforePrint=JSON.parse(printAfter);assert.equal(outputAfterPrint.ledger.events.length,outputBeforePrint.ledger.events.length+1);assert.equal(outputAfterPrint.ledger.nextNumber,outputBeforePrint.ledger.nextNumber);assert.equal(outputAfterPrint.ledger.events.at(-1).command.type,"output");assert.equal(outputAfterPrint.view.documents.at(-1).outputs.at(-1).resolution,null);
await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});assert.equal(await iu.locator("#issuePrintExecute").isDisabled(),true);
await iu.locator("#issueAction").selectOption("unknown");await iu.locator("#issueActionPreview").click();await iu.locator("#issueCommit").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了"));
await iu.locator("#issuePrintPreview").click();await iu.locator("#issuePrintPreviewBody").waitFor({state:"visible"});assert.equal(await iu.locator("#issuePrintExecute").isEnabled(),true);
await iu.evaluate(()=>{window.print=()=>{throw Error("Synthetic printer failure")}});
await iu.locator("#issuePrintExecute").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("出力要求は保存済みです"));assert.equal(await iu.locator("#issuePrintSheet article").count(),0);assert.equal(await iu.evaluate(()=>document.body.classList.contains("issue-print-authorized")),false);assert.match(await iu.locator("#issueCommitResultBody").textContent(),/実際の印刷・交付結果は自動判定できません/);assert.match(await iu.locator("#issueCommitResultBody").textContent(),/再印刷せず/);assert.equal(await iu.locator("#issueRecoverCommit").isVisible(),true);
const failedPrint=await iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return await j.readIssuanceLedger()}finally{j.close()}});
assert.equal(failedPrint.ledger.nextNumber,outputBeforePrint.ledger.nextNumber);assert.equal(failedPrint.ledger.events.at(-1).command.type,"output");assert.equal(failedPrint.view.documents.at(-1).outputs.at(-1).resolution,null);
console.log("PASS "+name+" explicit practice print: stored output request, unchanged numbering, unresolved delivery, duplicate refusal and simulated printer failure");
const phase130Saved=await readPhase123Ledger();await iu.evaluate(()=>{window.__recoveryPrintCalls=0;window.print=()=>{window.__recoveryPrintCalls++}});
await iu.locator("#issueRecoverCommit").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("保存済みの操作履歴を確認しました"));
assert.equal(await iu.locator("#issueOutputResolution").isVisible(),true);assert.equal(await iu.locator("#issuePrintPreviewBody").isHidden(),true);assert.equal(await iu.locator("#issuePrintExecute").isDisabled(),true);assert.equal(await iu.evaluate(()=>window.__recoveryPrintCalls),0);assert.equal(await readPhase123Ledger(),phase130Saved);
await iu.locator("#issueResetSearch").click();await iu.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("3件"));await iu.locator("#issueRows button").first().click();await iu.locator("#issueDetail").waitFor({state:"visible"});
console.log("PASS "+name+" printer failure retains pending output, read-only recovery, no automatic printing or changed ledger");


await iu.locator("#issuePaper").selectOption("58");await iu.locator("#issuePrintWidth").fill("43");await iu.locator("#issuePrintWidth").press("Tab");await iu.waitForFunction(()=>JSON.parse(localStorage.getItem("ogb-pos-issuance-print-settings-v1")).widths["58"]===43);
await iu.locator("#issuePaper").selectOption("80");await iu.locator("#issuePrintWidth").fill("70");await iu.locator("#issuePrintWidth").press("Tab");await iu.waitForFunction(()=>JSON.parse(localStorage.getItem("ogb-pos-issuance-print-settings-v1")).widths["80"]===70);
await iu.locator("#issuePaper").selectOption("58");assert.equal(await iu.locator("#issuePrintWidth").inputValue(),"43");
await iu.locator("#issuePrintWidth").fill("55");await iu.locator("#issuePrintWidth").press("Tab");assert.equal(await iu.evaluate(()=>JSON.parse(localStorage.getItem("ogb-pos-issuance-print-settings-v1")).widths["58"]),43);
await iu.reload();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));await iu.locator("#issueRows button").first().click();assert.equal(await iu.locator("#issuePaper").inputValue(),"58");assert.equal(await iu.locator("#issuePrintWidth").inputValue(),"43");
await iu.locator("#issuePaper").selectOption("80");assert.equal(await iu.locator("#issuePrintWidth").inputValue(),"70");await iu.locator("#issuePrintReset").click();assert.equal(await iu.locator("#issuePrintWidth").inputValue(),"72");assert.equal(await iu.locator("#issuePaper").inputValue(),"80");
await iu.evaluate(()=>localStorage.setItem("ogb-pos-issuance-print-settings-v1",'{"version":999}'));await iu.reload();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));await iu.locator("#issueRows button").first().click();assert.equal(await iu.locator("#issuePrintWidth").inputValue(),"72");assert.match(await iu.locator("#issuePrintPreferenceStatus").textContent(),/初期値/);
const prefsLedger=await iu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return await j.readIssuanceLedger()}finally{j.close()}});assert.deepEqual(prefsLedger,failedPrint);
console.log("PASS "+name+" device-local print preferences: per-paper memory, reload, invalid width refusal, reset, corrupt preference fallback and unchanged ledger");


{
await iu.locator("#issueTransferCheck").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("締め済み営業日"));
assert.equal(await iu.locator("#issueTransferSales").isDisabled(),true);
assert.equal(await iu.locator("#issueCloseDay").isDisabled(),true);assert.match(await iu.locator("#issueClosingTotals").textContent(),/理論現金 1,000円/);
for(const invalid of ["-1","1.5","1,00","1000000001"]){await iu.locator("#issueClosingActual").fill(invalid);assert.equal(await iu.locator("#issueCloseDay").isDisabled(),true)}
await iu.locator("#issueClosingActual").fill("１，０００");assert.match(await iu.locator("#issueClosingDifference").textContent(),/過不足：0円（一致）/);
await iu.locator("#issueCloseDay").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験営業日を締めました")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueClosingSaved").textContent(),/実査現金 1,000円 ／ 過不足 0円/);assert.equal(await iu.locator("#issueClosingActual").inputValue(),"");
await iu.locator("#issueTransferCheck").click();await iu.waitForFunction(()=>document.getElementById("issueTransferStatus").textContent.includes("純売上 0円"));
const salesDownload=iu.waitForEvent("download");await iu.locator("#issueTransferSales").click();const salesFile=await salesDownload,salesText=await fs.readFile(await salesFile.path(),"utf8");
const stockDownload=iu.waitForEvent("download");await iu.locator("#issueTransferStock").click();const stockFile=await stockDownload,stockText=await fs.readFile(await stockFile.path(),"utf8");
const transferCheck=await p.evaluate(async({salesText,stockText})=>{const {decode,merge,empty}=await import("/tools/assets/pos-practice-receiver.mjs");const sales=await decode(salesText),first=merge(empty(),sales),again=merge(first.value,sales);return {days:sales.days,added:first.added,duplicates:again.duplicates,stock:JSON.parse(stockText).payload}}, {salesText,stockText});
assert.equal(transferCheck.days.length,1);assert.equal(transferCheck.days[0].sales,110);assert.equal(transferCheck.days[0].refunds,110);assert.equal(transferCheck.days[0].net,0);assert.equal(transferCheck.days[0].transactions.length,2);assert.equal(transferCheck.added,1);assert.equal(transferCheck.duplicates,1);assert.equal(transferCheck.stock.days[0].events.length,2);
await iu.locator("#issueTransferTo").fill("2020-01-01");assert.equal(await iu.locator("#issueTransferSales").isDisabled(),true);
console.log("PASS "+name+" issuance closed-day Data Lab transfer: original transactions only, correction/print exclusion, receiver duplicate refusal, stock transfer and stale preview invalidation");
}
await iu.locator("#issueStorageRefresh").click();await iu.waitForFunction(()=>document.getElementById("issueStorageStatus").textContent.includes("帳票 3件"));
assert.match(await iu.locator("#issueStorageStatus").textContent(),/未確認出力 1件/);
assert.match(await iu.locator("#issueStorageMonths").textContent(),/帳票 3件/);
assert.match(await iu.locator("#issueStorageTransactionMonths").textContent(),/帳票 3件/);
console.log("PASS "+name+" issuance storage summary: counts, bytes, event/transaction periods, unresolved output");


const ipw="issuance-ui-backup-password";await iu.locator("#issueBackupPassword").fill(ipw);await iu.locator("#issueBackupRepeat").fill("mismatch-password");await iu.locator("#issueBackupSave").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("一致しません"));
await iu.locator("#issueBackupPassword").fill(ipw);await iu.locator("#issueBackupRepeat").fill(ipw);const iDownload=iu.waitForEvent("download");await iu.locator("#issueBackupSave").click();const iFile=await iDownload,iBytes=await fs.readFile(await iFile.path()),iInput={name:iFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:iBytes};
assert.match(iInput.name,/\.ogbpos$/);assert.equal(iBytes.subarray(0,8).toString(),"OGBIPK1\n");
await iu.locator("#issueBackupRetry").waitFor({state:"visible"});
const retryDownload=iu.waitForEvent("download");await iu.locator("#issueBackupRetry").click();const retryFile=await retryDownload;
assert.equal(retryFile.suggestedFilename(),iInput.name);assert.deepEqual(await fs.readFile(await retryFile.path()),iBytes);
assert.equal(await iu.locator("#issueBackupPassword").inputValue(),"");
await iu.locator("#issueRefresh").click();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));
assert.equal(await iu.locator("#issueBackupRetry").isHidden(),true);
assert.equal(await iu.locator("#issueBackupRetry").getAttribute("href"),null);
console.log("PASS "+name+" backup retry: same encrypted bytes, cleared password, invalidated on refresh");
async function issueBackupInput(page,password=ipw){await page.locator("#issueBackupFile").setInputFiles(iInput);await page.locator("#issueBackupReadPassword").fill(password)}
await issueBackupInput(iu);await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));await issueBackupInput(iu);await iu.locator("#issueRestoreCheck").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止"));assert.equal(await iu.locator("#issueRestoreApply").isDisabled(),true);
// Separate fixture: two tabs share one isolated issuance journal.
{
 const ctx=await b.newContext(),a=await ctx.newPage(),other=await ctx.newPage(),url=origin+"/pos-dev/issuance-practice.html";
 for(const tab of [a,other])tab.on("dialog",d=>d.accept());
 await a.goto(url);await a.locator("#issueInitialize").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験台帳を作成")&&!document.getElementById("issueWorkspace").disabled);
 await a.locator("#issueSample").click();await a.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 await other.goto(url);await other.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認")&&!document.getElementById("issueWorkspace").disabled);
 const first=await a.locator("#issuePendingInfo").textContent();
 await other.locator("#issueCashAbandon").click();await other.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 await other.locator("#issueSample").click();await other.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 const second=await other.locator("#issuePendingInfo").textContent();assert.notEqual(first,second);
 await a.locator("#issueCashConfirm").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("確定・中止は行っていません")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await a.locator("#issuePendingInfo").textContent(),second);assert.equal(await a.locator("#issueTransactions button").count(),0);
 await other.locator("#issueCashAbandon").click();await other.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 await other.locator("#issueSample").click();await other.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 const third=await other.locator("#issuePendingInfo").textContent();assert.notEqual(second,third);
 await a.locator("#issueCashAbandon").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("確定・中止は行っていません")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await a.locator("#issuePendingInfo").textContent(),third);assert.equal(await a.locator("#issueTransactions button").count(),0);
 await a.locator("#issueCashConfirm").click();await a.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await a.locator("#issueTransactions button").count(),1);
 await other.locator("#issueCashAbandon").click();await other.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("確定・中止は行っていません")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await other.locator("#issueTransactions button").count(),1);assert.equal(await other.locator("#issueCashConfirm").isDisabled(),true);assert.equal(await other.locator("#issuePendingSummary").textContent(),"");
 console.log("PASS "+name+" pending sale and return summaries, cash amounts, original sale, clear on resolution and block new sale");
 console.log("PASS "+name+" stale pending cash identity: cross-tab replacement and disappearance never confirm or abandon another transaction");
 assert.match(await a.locator("#issueCashStatus").textContent(),/1,110円/);
 await other.locator("#issueSample").click();await other.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await other.locator("#issueCloseDay").isDisabled(),true);
 await other.locator("#issueCashConfirm").click();await other.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 assert.match(await other.locator("#issueCashStatus").textContent(),/1,220円/);
 await a.locator("#issueClosingActual").fill("1110");await a.locator("#issueCloseDay").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("締め処理は行っていません")&&!document.getElementById("issueWorkspace").disabled);assert.equal(await a.locator("#issueClosingActual").inputValue(),"");assert.equal(await a.locator("#issueCloseDay").isDisabled(),true);
 assert.match(await a.locator("#issueCashStatus").textContent(),/営業中.*1,220円/);assert.equal(await a.locator("#issueTransactions button").count(),2);
 await a.locator("#issueClosingActual").fill("1,200");assert.match(await a.locator("#issueClosingDifference").textContent(),/-20円（現金不足）/);await a.locator("#issueCloseDay").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験営業日を締めました")&&!document.getElementById("issueWorkspace").disabled);assert.match(await a.locator("#issueClosingSaved").textContent(),/実査現金 1,200円 ／ 過不足 -20円/);
 assert.match(await a.locator("#issueCashStatus").textContent(),/締め済み.*1,220円/);assert.equal(await a.locator("#issueCloseDay").isDisabled(),true);
 await other.locator("#issueClosingActual").fill("1220");await other.locator("#issueCloseDay").click();await other.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("締め処理は行っていません")&&!document.getElementById("issueWorkspace").disabled);assert.match(await other.locator("#issueClosingSaved").textContent(),/実査現金 1,200円 ／ 過不足 -20円/);
 assert.match(await other.locator("#issueCashStatus").textContent(),/締め済み.*1,220円/);assert.equal(await other.locator("#issueCloseDay").isDisabled(),true);
 await ctx.close();console.log("PASS "+name+" closing binds displayed date and totals, refuses stale totals and duplicate closing");
}
// Committed cash operations must never look uncommitted after a rendering failure.
{
 const ctx=await b.newContext(),a=await ctx.newPage();a.on("dialog",d=>d.accept());await a.goto(origin+"/pos-dev/issuance-practice.html");
 await a.locator("#issueInitialize").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験台帳を作成")&&!document.getElementById("issueWorkspace").disabled);
 const inject=()=>a.evaluate(()=>{const box=document.getElementById("issueTransactions"),original=box.replaceChildren;box.replaceChildren=function(...args){box.replaceChildren=original;throw Error("Synthetic cash display failure")}});
 const waitSaved=async()=>{await a.waitForFunction(()=>!document.getElementById("issueCashSavedRecovery").hidden&&!document.getElementById("issueCashRecover").disabled);assert.match(await a.locator("#issueCashSavedMessage").textContent(),/記録は保存済み/);assert.equal(await a.locator("#issueSample").isDisabled(),true);assert.equal(await a.locator("#issueCashConfirm").isDisabled(),true);assert.equal(await a.locator("#issueCloseDay").isDisabled(),true)};
 const snapshot=()=>a.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),j=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});try{return JSON.stringify({state:await j.recover(),cash:await j.readCash(),entries:await j.listEntries(),ledger:await j.readIssuanceLedger()})}finally{j.close()}});
 const recover=async()=>{const before=await snapshot();await a.locator("#issueCashRecover").click();await a.waitForFunction(()=>document.getElementById("issueCashSavedRecovery").hidden&&!document.getElementById("issueWorkspace").disabled);assert.equal(await snapshot(),before);assert.equal(await a.locator("#issueCashRecoveryResult").isVisible(),true);assert.match(await a.locator("#issueCashRecoveryResultText").textContent(),/再実行していません/);assert.equal(await a.locator("#issueQuery").inputValue(),"");assert.equal(await a.locator("#issueResetSearch").isDisabled(),true)};
 await inject();await a.locator("#issueSample").click();await waitSaved();assert.ok(JSON.parse(await snapshot()).state.pending);await recover();assert.equal(await a.locator("#issuePending").isVisible(),true);
 await inject();await a.locator("#issueCashConfirm").click();await waitSaved();const committed=JSON.parse(await snapshot());assert.equal(committed.state.pending,null);assert.equal(committed.entries.length,1);
 await inject();await a.locator("#issueCashRecover").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("再確認できませんでした")&&!document.getElementById("issueCashRecover").disabled);assert.equal(await a.locator("#issueSample").isDisabled(),true);
 await recover();assert.equal(await a.locator("#issueTransactions button").count(),1);assert.match(await a.locator("#issueStatus").textContent(),/取引 1（確定済み）/);
 assert.match(await a.locator("#issueCashRecoveryResultText").textContent(),/売上 110円/);
 await a.locator("#issueTransactions button").first().click();await a.waitForFunction(()=>!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await a.locator("#issueCashRecoveryResult").isVisible(),true);
 await a.locator("#issueCashRecoveryDismiss").click();assert.equal(await a.locator("#issueCashRecoveryResult").isHidden(),true);
 await a.locator("#issuePreview").click();await a.locator("#issueReview").waitFor({state:"visible"});await a.locator("#issueCommit").click();await a.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await a.locator("#issueRows button").count(),1);
 await a.locator("#issueQuery").fill("一致しない宛名");await a.locator("#issueSearch").click();await a.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("0件")&&!document.getElementById("issueWorkspace").disabled);
 await a.locator("#issueSample").click();await a.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 await inject();await a.locator("#issueCashAbandon").click();await waitSaved();const abandoned=JSON.parse(await snapshot());assert.equal(abandoned.state.pending,null);assert.equal(abandoned.entries.length,1);await recover();assert.match(await a.locator("#issueStatus").textContent(),/中止済み/);assert.equal(await a.locator("#issueRows button").count(),1);assert.match(await a.locator("#issueSearchInfo").textContent(),/^1件/);
 // A second tab replaces the saved pending operation before recovery.
 await inject();await a.locator("#issueSample").click();await waitSaved();
 const prior=JSON.parse(await snapshot()).state.pending;
 const other=await ctx.newPage();other.on("dialog",d=>d.accept());await other.goto(origin+"/pos-dev/issuance-practice.html");await other.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&!document.getElementById("issuePending").hidden);
 await other.locator("#issueCashAbandon").click();await other.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 await other.locator("#issueSample").click();await other.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 const next=JSON.parse(await snapshot()).state.pending;assert.notEqual(next.id,prior.id);
 await recover();assert.match(await a.locator("#issueStatus").textContent(),/中止済み/);assert.match(await a.locator("#issuePendingInfo").textContent(),new RegExp(next.id));assert.equal(JSON.parse(await snapshot()).state.pending.id,next.id);
 await a.locator("#issueCashAbandon").click();await a.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 await other.close();
 await a.locator("#issueClosingActual").fill("1120");assert.match(await a.locator("#issueClosingDifference").textContent(),/\+10円（現金過剰）/);await inject();await a.locator("#issueCloseDay").click();await waitSaved();const closed=JSON.parse(await snapshot());assert.equal(closed.cash.book.days.at(-1).close.actual,1120);assert.equal(closed.cash.book.days.at(-1).close.difference,10);await recover();assert.match(await a.locator("#issueStatus").textContent(),/締め済み記録を確認/);assert.match(await a.locator("#issueClosingSaved").textContent(),/実査現金 1,120円 ／ 過不足 \+10円/);assert.equal(await a.locator("#issueCloseDay").isDisabled(),true);
 console.log("PASS "+name+" exact saved cash operation verification, replaced pending operation remains untouched, closing identity");
 console.log("PASS "+name+" recovery result remains visible until dismissal, restores full document listing, preserves saved records");
 await ctx.close();console.log("PASS "+name+" durable cash preparation, confirmation, abandonment and closing survive UI failure; recovery retries read-only");
}
const freshIssueContext=await b.newContext(),fi=await freshIssueContext.newPage();fi.on("dialog",dialog=>dialog.accept());await fi.goto(origin+"/pos-dev/issuance-practice.html");await fi.locator("#issueInitialize").waitFor({state:"visible"});assert.match(await fi.locator("#issueRecoveryNotice").textContent(),/台帳を開けていません.*保存ファイルがある場合/);
await fi.locator("#issueBackupFile").setInputFiles({...iInput,buffer:iBytes.subarray(0,iBytes.length-1)});await fi.locator("#issueBackupReadPassword").fill(ipw);await fi.locator("#issueRestoreCheck").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止"));assert.equal(await fi.locator("#issueRestoreApply").isDisabled(),true);assert.equal(await fi.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
await issueBackupInput(fi,"wrong-password-test");await fi.locator("#issueRestoreCheck").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("パスワードが違うか"));assert.equal(await fi.locator("#issueRestoreApply").isDisabled(),true);
assert.ok((await fi.locator("#issueBackupSelection").textContent()).includes(iInput.name));
assert.match(await fi.locator("#issueBackupSelection").textContent(),/バイト/);
await fi.locator("#issueBackupMode").selectOption("period");assert.equal(await fi.locator("#issueBackupFile").evaluate(e=>e.files.length),0);assert.match(await fi.locator("#issueBackupSelection").textContent(),/管理ファイル：未選択/);
await fi.locator("#issueBackupMode").selectOption("single");assert.match(await fi.locator("#issueBackupSelection").textContent(),/1つ選択/);
await fi.locator("#issueRestoreCheck").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("バックアップファイルを選択してください"));
await issueBackupInput(fi,"");await fi.locator("#issueRestoreCheck").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("保存時のパスワードを入力"));
assert.equal(await fi.locator("#issueRestoreApply").isDisabled(),true);assert.equal(await fi.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
console.log("PASS "+name+" backup selection: filename, size, mode clearing, missing file and Japanese password guidance");
 // Simulate a delayed file read and an input event while the check is pending.
 // Dispatch on the disabled input deliberately to exercise queued/stale events.
 await issueBackupInput(fi);
 await fi.evaluate(()=>{
  const original=Blob.prototype.text;
  window.__phase172Paused=false;
  Blob.prototype.text=async function(){
   const result=await original.call(this);
   if(!window.__phase172Paused){await new Promise(resolve=>{window.__phase172Release=resolve;window.__phase172Paused=true})}
   return result
  };
  window.__phase172Reset=()=>{Blob.prototype.text=original}
 });
 await fi.locator("#issueRestoreCheck").click();
 await fi.waitForFunction(()=>window.__phase172Paused);
 await fi.evaluate(()=>{
  const input=document.getElementById("issueBackupReadPassword");
  input.value="changed-during-check";
  input.dispatchEvent(new Event("input",{bubbles:true}));
  window.__phase172Release()
 });
 await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("確認中にファイルまたは入力内容が変わりました")&&!document.getElementById("issueRestoreControls").disabled);
 await fi.evaluate(()=>window.__phase172Reset());
 assert.equal(await fi.locator("#issueRestoreApply").isDisabled(),true);
 assert.equal(await fi.locator("#issueRestoreSummary").isHidden(),true);
 assert.equal(await fi.locator("#issueRestoreSummaryRows tr").count(),0);
 assert.equal(await fi.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
 console.log("PASS "+name+" input change during asynchronous restore check invalidates stale preview");
await issueBackupInput(fi);await fi.locator("#issueRestoreCheck").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("帳票 3件"));assert.equal(await fi.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
await fi.locator("#issueRestoreSummary").waitFor({state:"visible"});
const sourceDay=(await iu.locator("#issueCashStatus").textContent()).match(/\d{4}-\d{2}-\d{2}/)[0];
const summaryRow=label=>fi.locator("#issueRestoreSummaryRows tr").filter({has:fi.locator("th",{hasText:label})}).locator("td");
assert.equal(await summaryRow("取引の対象期間").textContent(),sourceDay);
assert.match(await summaryRow("帳票履歴の記録期間").textContent(),/\d{4}-\d{2}-\d{2}/);
assert.equal(await summaryRow("確定済み取引").textContent(),"2件");
assert.equal(await summaryRow("発行帳票").textContent(),"3件");
assert.equal(await summaryRow("最終営業日").textContent(),sourceDay+" ／ 締め済み");
assert.equal(await summaryRow("未確定現金処理").textContent(),"なし");
assert.match(await summaryRow("未確認の帳票出力").textContent(),/^\d+件$/);
await fi.locator("#issueBackupReadPassword").fill("different-password");assert.equal(await fi.locator("#issueRestoreApply").isDisabled(),true);assert.equal(await fi.locator("#issueRestoreSummary").isHidden(),true);assert.equal(await fi.locator("#issueRestoreSummaryRows tr").count(),0);
await issueBackupInput(fi);await fi.locator("#issueRestoreCheck").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));await fi.locator("#issueRestoreApply").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("復元完了"));assert.equal(await fi.locator("#issueRestoreSummary").isHidden(),true);assert.equal(await fi.locator("#issueWorkspace").isDisabled(),false);console.log("PASS "+name+" restore preview: verified date ranges, counts, closing and pending status, invalidation and explicit apply");assert.match(await fi.locator("#issueSearchInfo").textContent(),/^3件/);await fi.locator("#issueFollowupOutputs").waitFor({state:"visible"});assert.match(await fi.locator("#issueFollowupOutputCount").textContent(),/1件/);assert.equal(await fi.locator("#issueFollowupCash").isHidden(),true);await fi.locator("#issueFollowupOutputJump").click();await fi.waitForFunction(()=>document.getElementById("issueSearchInfo").textContent.startsWith("1件"));assert.equal(await fi.locator("#issueFilterDelivery").inputValue(),"pending");console.log("PASS "+name+" restored pending output guidance, focused search and cash follow-up");await issueBackupInput(fi);await fi.locator("#issueBackupVerify").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
await fi.goto(origin);await fi.evaluate(()=>new Promise((resolve,reject)=>{const q=indexedDB.deleteDatabase("ogb-pos-development-tax-issuance-ui-v1");q.onsuccess=resolve;q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error("Delete blocked"))}));
await fi.goto(origin+"/pos-dev/issuance-practice.html");await fi.waitForFunction(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")==="restore-required"&&document.getElementById("issueStatus").textContent.includes("新規作成は停止しました"));assert.equal(await fi.locator("#issueWorkspace").evaluate(e=>e.disabled),true);assert.equal(await fi.locator("#issueSample").isDisabled(),true);assert.equal(await fi.locator("#issuePreview").isDisabled(),true);assert.equal(await fi.locator("#issueInitialize").isHidden(),true);
await issueBackupInput(fi);await fi.locator("#issueRestoreCheck").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));assert.equal(await fi.locator("#issueWorkspace").evaluate(e=>e.disabled),true);assert.equal(await fi.locator("#issueSample").isDisabled(),true);await fi.locator("#issueRestoreApply").click();await fi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("復元完了"));assert.match(await fi.locator("#issueSearchInfo").textContent(),/^3件/);await fi.reload();await fi.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));await freshIssueContext.close();
// A restore may have committed before its final state marker fails.
{
 const ctx=await b.newContext(),page=await ctx.newPage();
 page.on("dialog",d=>d.accept());
 const readLedger=()=>page.evaluate(async()=>{
  const {openJournal}=await import("/pos-dev/journal.mjs");
  const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
  try{return JSON.stringify(await db.readIssuanceLedger())}finally{db.close()}
 });
 try{
  await page.goto(origin+"/pos-dev/issuance-practice.html");await page.locator("#issueInitialize").waitFor({state:"visible"});
  await issueBackupInput(page);await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));
  await page.evaluate(()=>{
   const original=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){if(this===localStorage&&k==="ogb-pos-issuance-ui-v1"&&v==="initialized")return;return original.call(this,k,v)}
  });
  await page.locator("#issueRestoreApply").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("通常業務への復帰を完了できませんでした"));
  assert.match(await page.locator("#issueBackupStatus").textContent(),/復元直後の一致は確認済み.*復元を繰り返さず/);
  assert.equal(await page.locator("#issueSample").isDisabled(),true);
  assert.equal(await page.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await page.locator("#issueRestoreCheck").isDisabled(),true);
  assert.match(await page.locator("#issueRecoveryNotice").textContent(),/先に画面を再読込/);
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),"restoring");
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-last-backup-check-v1")),null);
  const before=await readLedger();
  await page.reload();
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("初期設定・復元の中断")&&!document.getElementById("issueRestoreControls").disabled);
  assert.match(await page.locator("#issueRecoveryNotice").textContent(),/既存台帳が見つかりました.*再復元せず業務に復帰/);
  assert.equal(await page.locator("#issueSample").isDisabled(),true);
  assert.equal(await readLedger(),before);
  await issueBackupInput(page);await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));
  assert.equal(await page.locator("#issueRestoreApply").textContent(),"一致を再確認して業務へ復帰");
  assert.match(await page.locator("#issueRestoreSummaryRows").textContent(),/既存台帳の確認・業務復帰（取引・帳票を書き換えません）/);
  await page.locator("#issueRestoreApply").click();
  await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("業務復帰完了（再復元なし）"));
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),"initialized");
  assert.equal(await readLedger(),before);
  assert.match(await page.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
  assert.match(await page.locator("#issueRecoveryNotice").textContent(),/現在の台帳に対する完全一致確認が可能/)
 }finally{await ctx.close()}
}
console.log("PASS "+name+" completed restore with failed final state marker remains locked and recovers by exact verification");
// Initialization and restoration use the same exclusive lifecycle lock.
{
 const ctx=await b.newContext(),page=await ctx.newPage(),peer=await ctx.newPage();
 page.on("dialog",d=>d.accept());
 try{
  await page.goto(origin+"/pos-dev/issuance-practice.html");await page.locator("#issueInitialize").waitFor({state:"visible"});
  await peer.goto(origin);
  await peer.evaluate(()=>{
   window.__phase168Held=false;
   window.__phase168Lock=navigator.locks.request("ogb-pos-issuance-register-lifecycle-v1",{mode:"exclusive"},()=>new Promise(resolve=>{window.__phase168Release=resolve;window.__phase168Held=true}))
  });
  await peer.waitForFunction(()=>window.__phase168Held);
  await page.locator("#issueInitialize").click();
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("別画面で台帳の初期設定・復元を実行中"));
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
  await issueBackupInput(page);await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));
  await page.locator("#issueRestoreApply").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("別画面で台帳の初期設定・復元を実行中"));
  assert.equal(await page.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
  assert.equal(await page.locator("#issueSample").isDisabled(),true);
  await assert.rejects(()=>peer.evaluate(async()=>{
   const {openJournal}=await import("/pos-dev/journal.mjs");
   const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});db.close()
  }),/Existing register database missing/);
  await peer.evaluate(async()=>{window.__phase168Release();await window.__phase168Lock});
  await page.reload();await page.locator("#issueInitialize").waitFor({state:"visible"});
  await issueBackupInput(page);await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));
  await page.locator("#issueRestoreApply").click();
  await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("復元完了"));
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),"initialized");
  assert.match(await page.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
  assert.match(await page.locator("#issueSearchInfo").textContent(),/^3件/)
 }finally{await peer.evaluate(()=>window.__phase168Release?.()).catch(()=>{});await ctx.close()}
}
console.log("PASS "+name+" common lifecycle lock refuses concurrent initialization and restore without creating a database");
// A stale new-register screen must never configure a database that
// has appeared since startup. Also refuse creation if the marker write is ignored.
{
 const ctx=await b.newContext(),page=await ctx.newPage(),peer=await ctx.newPage();
 page.on("dialog",d=>d.accept());
 try{
  await page.goto(origin+"/pos-dev/issuance-practice.html");await page.locator("#issueInitialize").waitFor({state:"visible"});
  await page.evaluate(()=>{
   const original=Storage.prototype.setItem;
   window.__phase167Restore=()=>{Storage.prototype.setItem=original};
   Storage.prototype.setItem=function(k,v){if(this===localStorage&&k==="ogb-pos-issuance-ui-v1")return;return original.call(this,k,v)}
  });
  await page.locator("#issueInitialize").click();
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("初期設定の状態記録を保存できません"));
  assert.equal(await page.locator("#issueSample").isDisabled(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
  await page.evaluate(()=>window.__phase167Restore());
  await peer.goto(origin);
  const read=async(create)=>peer.evaluate(async create=>{
   const {openJournal}=await import("/pos-dev/journal.mjs");
   const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:create});
   try{return JSON.stringify(await db.readCatalog())}finally{db.close()}
  },create);
  await assert.rejects(()=>read(false),/Existing register database missing/);
  const before=await read(true);
  await page.locator("#issueInitialize").click();
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("既存台帳が見つかりました"));
  assert.equal(await page.locator("#issueSample").isDisabled(),true);
  assert.equal(await page.locator("#issueInitialize").isHidden(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
  assert.equal(await read(false),before)
 }finally{await ctx.close()}
}
console.log("PASS "+name+" initialization refuses ignored state marker and stale new-register screen without changing existing catalog");
// A completed restore is not repeated if its final verification record
// cannot be saved. Exercise a real writer lock in an isolated new register.
{
 const ctx=await b.newContext(),page=await ctx.newPage(),peer=await ctx.newPage();
 page.on("dialog",d=>d.accept());
 const readLedger=()=>page.evaluate(async()=>{
  const {openJournal}=await import("/pos-dev/journal.mjs");
  const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
  try{return JSON.stringify(await db.readIssuanceLedger())}finally{db.close()}
 });
 try{
  await page.goto(origin+"/pos-dev/issuance-practice.html");await page.locator("#issueInitialize").waitFor({state:"visible"});
  await peer.goto(origin);
  await peer.evaluate(()=>{
   window.__phase156Held=false;
   window.__phase156Lock=navigator.locks.request("ogb-pos-issuance-backup-record-v1",{mode:"exclusive"},()=>new Promise(resolve=>{window.__phase156Release=resolve;window.__phase156Held=true}))
  });
  await peer.waitForFunction(()=>window.__phase156Held);
  await issueBackupInput(page);await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));
  await page.locator("#issueRestoreApply").click();
  await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("復元完了"));
  const message=await page.locator("#issueBackupStatus").textContent();
  assert.match(message,/最終再確認および照合記録の保存は未完了/);
  assert.match(message,/復元を繰り返さず/);assert.doesNotMatch(message,/確認待ちの現金処理・帳票出力はありません/);
  assert.match(await page.locator("#issueBackupWorkflow").textContent(),/復元を繰り返さず/);
  assert.match(await page.locator("#issueSearchInfo").textContent(),/^3件/);
  assert.equal(await page.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-last-backup-check-v1")),null);
  const restored=await readLedger();
  await peer.evaluate(async()=>{window.__phase156Release();await window.__phase156Lock});
  await issueBackupInput(page);await page.locator("#issueBackupVerify").click();
  await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
  assert.equal(await readLedger(),restored);
  assert.ok(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-last-backup-check-v1")));
  assert.match(await page.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
  await page.reload();await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
  assert.equal(await readLedger(),restored);
  // Clearing localStorage on a peer must lock the live register even
  // though its IndexedDB remains. Never initialize over surviving data.
  await peer.evaluate(()=>localStorage.clear());
  await page.waitForFunction(()=>document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("別画面で台帳状態が変更"));
  assert.equal(await page.locator("#issueSample").isDisabled(),true);
  assert.equal(await page.locator("#issueBackupVerify").isDisabled(),true);
  assert.equal(await readLedger(),restored);
  await page.reload();
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("台帳状態記録の消失")&&document.getElementById("issueWorkspace").disabled&&!document.getElementById("issueRestoreControls").disabled);
  assert.equal(await page.locator("#issueWorkspace").evaluate(e=>e.disabled),true);
  assert.equal(await page.locator("#issueSample").isDisabled(),true);
  assert.equal(await page.locator("#issueBackupVerify").isDisabled(),true);
  assert.equal(await page.locator("#issueInitialize").isHidden(),true);
  await issueBackupInput(page,"wrong-password-test");await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("パスワードが違うか"));
  assert.equal(await page.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await readLedger(),restored);
  await issueBackupInput(page);await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
  assert.equal(await readLedger(),restored);
  // A peer transition to initialized invalidates even a verified preview.
  await peer.evaluate(()=>localStorage.setItem("ogb-pos-issuance-ui-v1","initialized"));
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("別画面で台帳状態が変更")&&document.getElementById("issueRestoreApply").disabled);
  assert.equal(await page.locator("#issueRestoreSummary").isHidden(),true);
  assert.equal(await page.locator("#issueRestoreCheck").isDisabled(),true);
  assert.equal(await readLedger(),restored);
  await peer.evaluate(()=>localStorage.removeItem("ogb-pos-issuance-ui-v1"));
  await page.reload();
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("台帳状態記録の消失"));
  // Also suspend file reading while a real peer changes the target.
  await issueBackupInput(page);
  await page.evaluate(()=>{
   const original=Blob.prototype.text;
   window.__phase166Paused=false;
   Object.defineProperty(Blob.prototype,"text",{configurable:true,writable:true,value:async function(){
    const result=await original.call(this);
    if(!window.__phase166Paused){await new Promise(resolve=>{window.__phase166Release=resolve;window.__phase166Paused=true})}
    return result
   }})
  });
  await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>window.__phase166Paused);
  await peer.evaluate(()=>localStorage.setItem("ogb-pos-issuance-ui-v1","initialized"));
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("別画面で台帳状態が変更"));
  await page.evaluate(()=>window.__phase166Release());
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("再読込してください"));
  assert.equal(await page.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await page.locator("#issueRestoreSummary").isHidden(),true);
  assert.equal(await readLedger(),restored);
  await peer.evaluate(()=>localStorage.removeItem("ogb-pos-issuance-ui-v1"));
  await page.reload();
  await page.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("台帳状態記録の消失"));
  await issueBackupInput(page);await page.locator("#issueRestoreCheck").click();
  await page.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));
  console.log("PASS "+name+" peer initialized transition invalidates completed and in-flight restore previews");
  assert.equal(await page.locator("#issueRestoreApply").textContent(),"一致を再確認して業務へ復帰");
  assert.match(await page.locator("#issueRestoreSummaryRows").textContent(),/既存台帳の確認・業務復帰（取引・帳票を書き換えません）/);
  await page.locator("#issueRestoreApply").click();
  await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("業務復帰完了（再復元なし）"));
  assert.equal(await page.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),"initialized");
  assert.match(await page.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
  assert.equal(await readLedger(),restored);
  console.log("PASS "+name+" peer storage clear locks register; exact file recovers surviving ledger without overwrite")
 }finally{await peer.evaluate(()=>window.__phase156Release?.()).catch(()=>{});await ctx.close()}
}
console.log("PASS "+name+" completed restore survives verification-record lock conflict, explicit read-only recheck avoids duplicate restoration");
// Period save and restore through the same explicit pristine-target workflow.
await iu.locator("#issueBackupPassword").fill(ipw);await iu.locator("#issueBackupRepeat").fill(ipw);await iu.locator("#issuePeriodSave").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("分割ファイル"));
const periodLinks=iu.locator("#issuePeriodDownloads a"),periodInputs=[];
for(let i=0;i<await periodLinks.count();i++){const download=iu.waitForEvent("download");await periodLinks.nth(i).click();const file=await download;periodInputs.push({name:file.suggestedFilename(),mimeType:"application/json",buffer:await fs.readFile(await file.path())})}
assert.ok(periodInputs.length>=2);
async function periodInput(page,parts=periodInputs.slice(1),password=ipw){await page.locator("#issueBackupMode").selectOption("period");await page.locator("#issuePeriodControlFile").setInputFiles(periodInputs[0]);await page.locator("#issuePeriodPartFiles").setInputFiles(parts);await page.locator("#issueBackupReadPassword").fill(password)}
await periodInput(iu);await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
await periodInput(iu);await iu.locator("#issueRestoreCheck").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止"));assert.equal(await iu.locator("#issueRestoreApply").isDisabled(),true);
const periodContext=await b.newContext(),pi=await periodContext.newPage();pi.on("dialog",dialog=>dialog.accept());await pi.goto(origin+"/pos-dev/issuance-practice.html");await pi.locator("#issueInitialize").waitFor({state:"visible"});
await periodInput(pi,[]);await pi.locator("#issueRestoreCheck").click();await pi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止"));assert.equal(await pi.locator("#issueRestoreApply").isDisabled(),true);
await periodInput(pi,periodInputs.slice(1),"wrong-password-test");await pi.locator("#issueRestoreCheck").click();await pi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止"));
await periodInput(pi,periodInputs.slice(1).reverse());await pi.locator("#issueRestoreCheck").click();await pi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));assert.equal(await pi.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
await pi.locator("#issueBackupMode").selectOption("single");assert.equal(await pi.locator("#issueRestoreApply").isDisabled(),true);
await periodInput(pi);await pi.locator("#issueRestoreCheck").click();await pi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません"));await pi.locator("#issueRestoreApply").click();await pi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("復元完了"));assert.match(await pi.locator("#issueSearchInfo").textContent(),/^3件/);
await periodInput(pi);await pi.locator("#issueBackupVerify").click();await pi.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));await pi.reload();await pi.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));await periodContext.close();console.log("PASS "+name+" issuance period backup UI: independent downloads, password and missing file refusal, unchanged preview, mode invalidation, pristine atomic restore and exact verification");
// Same downloaded backup is required for a read-only migration preview.
await iu.locator("#issueStorageRefresh").click();assert.match(await iu.locator("#issueStorageLayout").textContent(),/単一台帳/);
await periodInput(iu,[]);await iu.locator("#issueMigrationCheck").click();await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("処理を中止"));assert.equal(await iu.locator("#issueMigrationApply").isDisabled(),true);
await periodInput(iu,periodInputs.slice(1),"wrong-password-test");await iu.locator("#issueMigrationCheck").click();await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("処理を中止"));
// Both verification and migration must reject a selection invalidated during file reading.
for(const operation of ["verify","migration"]){
 await periodInput(iu);
 const before=await iu.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
 await iu.evaluate(()=>{
  // Split-file transport reads arrayBuffer(), not text().
  const original=Blob.prototype.arrayBuffer;
  window.__phase173Paused=false;
  Blob.prototype.arrayBuffer=async function(){
   const result=await original.call(this);
   if(!window.__phase173Paused){await new Promise(resolve=>{window.__phase173Release=resolve;window.__phase173Paused=true})}
   return result
  };
  window.__phase173Reset=()=>{Blob.prototype.arrayBuffer=original}
 });
 const button=operation==="verify"?"#issueBackupVerify":"#issueMigrationCheck";
 const status=operation==="verify"?"issueBackupStatus":"issueMigrationStatus";
 await iu.locator(button).click();await iu.waitForFunction(()=>window.__phase173Paused);
 await iu.evaluate(()=>{
  const input=document.getElementById("issueBackupReadPassword");input.value="changed-during-check";input.dispatchEvent(new Event("input",{bubbles:true}));window.__phase173Release()
 });
 await iu.waitForFunction(status=>document.getElementById(status).textContent.includes("ファイルまたは入力内容が変わりました")&&!document.getElementById("issueRestoreControls").disabled,status);
 await iu.evaluate(()=>window.__phase173Reset());
 assert.equal(await iu.locator("#issueMigrationApply").isDisabled(),true);
 assert.equal(await iu.locator("#issueRestoreApply").isDisabled(),true);
 assert.deepEqual(await iu.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]),before);
 assert.match(await iu.locator("#issueStorageLayout").textContent(),/単一台帳/)
}
console.log("PASS "+name+" changed backup selection refuses stale verification record and migration preview");
await periodInput(iu);await iu.locator("#issueMigrationCheck").click();await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("まだ台帳を書き換えていません"));assert.match(await iu.locator("#issueStorageLayout").textContent(),/単一台帳/);
await iu.locator("#issueBackupReadPassword").fill("changed-password");assert.equal(await iu.locator("#issueMigrationApply").isDisabled(),true);
await periodInput(iu);await iu.locator("#issueMigrationCheck").click();await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("まだ台帳を書き換えていません"));
// Another tab holding the lifecycle lock must prevent a confirmed migration.
{
 const peer=await iuContext.newPage();
 const before=await iu.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
 try{
  await peer.goto(origin);
  await peer.evaluate(()=>{
   window.__phase175Held=false;
   window.__phase175Lock=navigator.locks.request("ogb-pos-issuance-register-lifecycle-v1",{mode:"exclusive"},()=>new Promise(resolve=>{window.__phase175Release=resolve;window.__phase175Held=true}))
  });
  await peer.waitForFunction(()=>window.__phase175Held);
  await iu.locator("#issueMigrationApply").click();
  await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("別画面で台帳の初期設定・復元を実行中")&&!document.getElementById("issueBackupControls").disabled);
  assert.equal(await iu.locator("#issueMigrationApply").isDisabled(),true);
  assert.match(await iu.locator("#issueStorageLayout").textContent(),/単一台帳/);
  assert.deepEqual(await iu.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]),before);
  await peer.evaluate(async()=>{window.__phase175Release();await window.__phase175Lock});
 }finally{await peer.evaluate(()=>window.__phase175Release?.()).catch(()=>{});await peer.close()}
}
await iu.reload();await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
assert.match(await iu.locator("#issueStorageLayout").textContent(),/単一台帳/);
await periodInput(iu);await iu.locator("#issueMigrationCheck").click();await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("まだ台帳を書き換えていません"));
console.log("PASS "+name+" shared lifecycle lock refuses competing migration and permits a newly verified attempt");
// Abort a real migration write transaction before it can commit.
const phase176Before=await iu.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
await iu.evaluate(()=>{
 const original=IDBDatabase.prototype.transaction;
 window.__phase176Aborted=false;
 IDBDatabase.prototype.transaction=function(...args){
  const tx=original.apply(this,args);
  if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readwrite"){
   IDBDatabase.prototype.transaction=original;
   tx.addEventListener("abort",()=>{window.__phase176Aborted=true},{once:true});
   queueMicrotask(()=>tx.abort())
  }
  return tx
 }
});
await iu.locator("#issueMigrationApply").click();
await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("今回の移行完了を確認できませんでした"));
assert.equal(await iu.evaluate(()=>window.__phase176Aborted),true);
assert.equal(await iu.locator("#issueSample").isDisabled(),true);
assert.equal(await iu.locator("#issueRestoreCheck").isDisabled(),true);
assert.equal(await iu.locator("#issueMigrationCheck").isDisabled(),true);
assert.equal(await iu.locator("#issueBackupRetry").getAttribute("href"),null);
assert.equal(await iu.locator("#issuePeriodDownloads a").count(),0);
assert.equal(await iu.locator("#issueStorageLayout").textContent(),"保管方式未確認");
assert.equal(await iu.locator("#issueStorageAreas").textContent(),"");
assert.equal(await iu.locator("#issueStoragePartitions").textContent(),"");
assert.deepEqual(await iu.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]),phase176Before);
await iu.reload();await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
assert.match(await iu.locator("#issueStorageLayout").textContent(),/単一台帳/);
await periodInput(iu);await iu.locator("#issueMigrationCheck").click();await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("まだ台帳を書き換えていません"));
console.log("PASS "+name+" aborted migration clears stale state and recovers without ledger change");
// Abort only after real partition writes AND the replacement header have
// succeeded, but before the shared transaction commits. Compare raw storage,
// including the absence of orphan partitions, not just a logical record count.
const phase186Physical=()=>iu.evaluate(async()=>{
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open("ogb-pos-development-tax-issuance-ui-v1");
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  request.onupgradeneeded=()=>request.transaction.abort()
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction("state","readonly"),store=tx.objectStore("state"),keys=store.getAllKeys(),values=store.getAll();
   tx.oncomplete=()=>resolve(JSON.stringify([keys.result,values.result]));tx.onabort=()=>reject(tx.error??Error("snapshot aborted"));tx.onerror=()=>{}
  })
 }finally{db.close()}
});
const phase186Before=await phase186Physical();
const phase186Marker=()=>iu.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
const phase186Record=await phase186Marker();
await iu.evaluate(()=>{
 const original=IDBObjectStore.prototype.put;
 window.__phase186={parts:0,header:false,aborted:false,committed:false};
 IDBObjectStore.prototype.put=function(value,...args){
  const request=original.call(this,value,...args),tx=this.transaction;
  if(this.name!=="state"||tx.db.name!=="ogb-pos-development-tax-issuance-ui-v1"||tx.mode!=="readwrite")return request;
  if(value?.version===1&&Number.isSafeInteger(value.index)&&Array.isArray(value.events)&&typeof value.month==="string"){
   request.addEventListener("success",()=>{window.__phase186.parts++},{once:true})
  }
  if(value?.storageMode==="partitioned-ledger"&&value.version===2){
   IDBObjectStore.prototype.put=original;
   tx.addEventListener("abort",()=>{window.__phase186.aborted=true},{once:true});
   tx.addEventListener("complete",()=>{window.__phase186.committed=true},{once:true});
   request.addEventListener("success",()=>{window.__phase186.header=true;tx.abort()},{once:true})
  }
  return request
 }
});
await iu.locator("#issueMigrationApply").click();
await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("今回の移行完了を確認できませんでした"));
const phase186Outcome=await iu.evaluate(()=>window.__phase186);
assert.ok(phase186Outcome.parts>0);
assert.equal(phase186Outcome.header,true);
assert.equal(phase186Outcome.aborted,true);
assert.equal(phase186Outcome.committed,false);
assert.equal(await iu.locator("#issueStorageLayout").textContent(),"保管方式未確認");
assert.equal(await iu.locator("#issueMigrationApply").isDisabled(),true);
assert.equal(await iu.locator("#issueRestoreCheck").isDisabled(),true);
assert.equal(await phase186Physical(),phase186Before);
assert.deepEqual(await phase186Marker(),phase186Record);
await iu.reload();await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
assert.match(await iu.locator("#issueStorageLayout").textContent(),/単一台帳/);
assert.equal(await phase186Physical(),phase186Before);
assert.deepEqual(await phase186Marker(),phase186Record);
await periodInput(iu);await iu.locator("#issueMigrationCheck").click();await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("まだ台帳を書き換えていません"));
console.log("PASS "+name+" migration rollback after successful physical partition and header writes preserves every raw state record");
// Two independently confirmed previews may exist before one tab migrates.
const phase177Peer=await iuContext.newPage(),phase177ApplyPeer=await iuContext.newPage(),phase178Peer=await iuContext.newPage(),phase179Peer=await iuContext.newPage(),phase180Peer=await iuContext.newPage();
for(const peer of [phase177Peer,phase177ApplyPeer,phase178Peer,phase179Peer,phase180Peer]){
 // Preserve the original missed-notification tests.
 if(peer===phase177Peer||peer===phase177ApplyPeer||peer===phase180Peer)await peer.addInitScript(()=>{Object.defineProperty(window,"BroadcastChannel",{value:undefined,configurable:true})});
 peer.on("dialog",d=>d.accept());
 await peer.goto(origin+"/pos-dev/issuance-practice.html");
 await peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
 await periodInput(peer);
 if(peer!==phase180Peer){
  await peer.locator("#issueMigrationCheck").click();
  await peer.waitForFunction(()=>!document.getElementById("issueMigrationApply").disabled&&document.getElementById("issueMigrationStatus").textContent.includes("まだ台帳を書き換えていません"))
 }
}
// Pause both backup creation paths until another tab commits migration.
const phase181Single=await iuContext.newPage(),phase181Period=await iuContext.newPage();
for(const [peer,buttonId] of [[phase181Single,"issueBackupSave"],[phase181Period,"issuePeriodSave"]]){
 peer.on("dialog",d=>d.accept());
 await peer.goto(origin+"/pos-dev/issuance-practice.html");
 await peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
 await peer.evaluate(()=>{
  const original=IDBDatabase.prototype.transaction;
  window.__phase181Paused=false;window.__phase181DownloadClicks=0;
  const click=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(...args){if(this.download)window.__phase181DownloadClicks++;return click.apply(this,args)};
  IDBDatabase.prototype.transaction=function(...args){
   const tx=original.apply(this,args);
   if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readonly"){
    IDBDatabase.prototype.transaction=original;
    Object.defineProperty(tx,"oncomplete",{configurable:true,set(fn){
     tx.addEventListener("complete",event=>{window.__phase181Release=()=>fn.call(tx,event);window.__phase181Paused=true},{once:true})
    }})
   }
   return tx
  }
 });
 await peer.locator("#"+buttonId).click();
 await peer.waitForFunction(()=>window.__phase181Paused)
}
// Hold a real backup comparison read across the migration notification.
const phase182Peer=await iuContext.newPage();
phase182Peer.on("dialog",d=>d.accept());
await phase182Peer.goto(origin+"/pos-dev/issuance-practice.html");
await phase182Peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
await periodInput(phase182Peer);
const phase182Record=()=>phase182Peer.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
const phase182Before=await phase182Record();
await phase182Peer.evaluate(()=>{
 const original=IDBDatabase.prototype.transaction;
 window.__phase182Paused=false;
 IDBDatabase.prototype.transaction=function(...args){
  const tx=original.apply(this,args);
  if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readonly"){
   IDBDatabase.prototype.transaction=original;
   Object.defineProperty(tx,"oncomplete",{configurable:true,set(fn){
    tx.addEventListener("complete",event=>{window.__phase182Release=()=>fn.call(tx,event);window.__phase182Paused=true},{once:true})
   }})
  }
  return tx
 }
});
await phase182Peer.locator("#issueBackupVerify").click();
await phase182Peer.waitForFunction(()=>window.__phase182Paused);
// Stop an actual restore file read before decoding; migration must retire it.
const phase183Peer=await iuContext.newPage();
phase183Peer.on("dialog",d=>d.accept());
await phase183Peer.goto(origin+"/pos-dev/issuance-practice.html");
await phase183Peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
await periodInput(phase183Peer);
const phase183Record=()=>phase183Peer.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
const phase183Before=await phase183Record();
await phase183Peer.evaluate(()=>{
 const original=Blob.prototype.arrayBuffer,transaction=IDBDatabase.prototype.transaction;
 window.__phase183Paused=false;window.__phase183Reads=0;window.__phase183Writes=0;
 Blob.prototype.arrayBuffer=async function(...args){
  const data=await original.apply(this,args);
  if(this instanceof File&&!window.__phase183Paused){
   window.__phase183Paused=true;
   await new Promise(resolve=>{window.__phase183Release=resolve})
  }
  return data
 };
 IDBDatabase.prototype.transaction=function(...args){
  if(this.name==="ogb-pos-development-tax-issuance-ui-v1"){
   if(args[1]==="readonly")window.__phase183Reads++;
   if(args[1]==="readwrite")window.__phase183Writes++
  }
  return transaction.apply(this,args)
 }
});
await phase183Peer.locator("#issueRestoreCheck").click();
await phase183Peer.waitForFunction(()=>window.__phase183Paused&&typeof window.__phase183Release==="function");
// Suspend the completion callback of an actual readonly transaction in a
// peer refresh. The database transaction itself completes normally.
await phase179Peer.evaluate(()=>{
 const original=IDBDatabase.prototype.transaction;
 window.__phase179Paused=false;
 IDBDatabase.prototype.transaction=function(...args){
  const tx=original.apply(this,args);
  if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readonly"){
   IDBDatabase.prototype.transaction=original;
   Object.defineProperty(tx,"oncomplete",{configurable:true,set(fn){
    tx.addEventListener("complete",event=>{
     window.__phase179Release=()=>fn.call(tx,event);window.__phase179Paused=true
    },{once:true})
   }})
  }
  return tx
 }
});
await phase179Peer.locator("#issueRefresh").click();
await phase179Peer.waitForFunction(()=>window.__phase179Paused);
// Fail the first readonly transaction after the real migration commits.
await iu.evaluate(()=>{
 const original=IDBDatabase.prototype.transaction;
 window.__phase174Committed=false;window.__phase174Failed=false;
 IDBDatabase.prototype.transaction=function(...args){
  if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&window.__phase174Committed&&args[1]==="readonly"&&!window.__phase174Failed){
   window.__phase174Failed=true;throw Error("Synthetic post-migration refresh failure")
  }
  const tx=original.apply(this,args);
  if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readwrite")tx.addEventListener("complete",()=>{window.__phase174Committed=true},{once:true});
  return tx
 }
});
await iu.locator("#issueMigrationApply").click();
await iu.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("移行を繰り返さず再読込してください"));
assert.equal(await iu.evaluate(()=>window.__phase174Committed&&window.__phase174Failed),true);
assert.equal(await iu.locator("#issueStorageLayout").textContent(),"保管方式未確認");
assert.equal(await iu.locator("#issueStoragePartitions").textContent(),"");
assert.equal(await iu.locator("#issueSample").isDisabled(),true);
assert.equal(await iu.locator("#issueMigrationApply").isDisabled(),true);
assert.equal(await iu.locator("#issueRestoreCheck").isDisabled(),true);
await iu.reload();await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
console.log("PASS "+name+" committed migration survives failed refresh without duplicate migration");
try{
 await phase183Peer.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("別画面から保管方式の変更通知"));
 await phase183Peer.evaluate(()=>window.__phase183Release());
 await phase183Peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保管状態を再確認してから復元内容"));
 assert.deepEqual(await phase183Record(),phase183Before);
 assert.deepEqual(await phase183Peer.evaluate(()=>[window.__phase183Reads,window.__phase183Writes]),[0,0]);
 assert.equal(await phase183Peer.locator("#issueRestoreSummary").isHidden(),true);
 assert.equal(await phase183Peer.locator("#issueRestoreCheck").isDisabled(),true);
 assert.equal(await phase183Peer.locator("#issueRestoreApply").isDisabled(),true);
 await phase183Peer.locator("#issueStorageRefresh").click();
 await phase183Peer.waitForFunction(()=>document.getElementById("issueStorageLayout").textContent.includes("期間別分割保管")&&!document.getElementById("issueRestoreCheck").disabled);
 // Restoring over a populated register is still refused after rechecking.
 await periodInput(phase183Peer);await phase183Peer.locator("#issueRestoreCheck").click();
 await phase183Peer.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await phase183Peer.locator("#issueRestoreApply").isDisabled(),true);
 assert.equal(await phase183Peer.evaluate(()=>window.__phase183Writes),0);
 assert.deepEqual(await phase183Record(),phase183Before);
 console.log("PASS "+name+" migration notice invalidates pending restore file read without changing register or verification records");
 await phase182Peer.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("別画面から保管方式の変更通知"));
 await phase182Peer.evaluate(()=>window.__phase182Release());
 await phase182Peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保管状態を再確認してから照合"));
 assert.deepEqual(await phase182Record(),phase182Before);
 assert.equal(await phase182Peer.locator("#issueBackupVerify").isDisabled(),true);
 assert.doesNotMatch(await phase182Peer.locator("#issueBackupStatus").textContent(),/^完全一致を確認/);
 await phase182Peer.locator("#issueStorageRefresh").click();
 await phase182Peer.waitForFunction(()=>document.getElementById("issueStorageLayout").textContent.includes("期間別分割保管")&&!document.getElementById("issueBackupVerify").disabled);
 await periodInput(phase182Peer);await phase182Peer.locator("#issueBackupVerify").click();
 await phase182Peer.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 console.log("PASS "+name+" migration notification stops in-flight backup comparison without changing its record and permits new verification");
 for(const peer of [phase181Single,phase181Period]){
  await peer.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("別画面から保管方式の変更通知"));
  await peer.evaluate(()=>window.__phase181Release());
  await peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保管状態を再確認してから保存"));
  assert.equal(await peer.evaluate(()=>window.__phase181DownloadClicks),0);
  assert.equal(await peer.locator("#issueBackupRetry").getAttribute("href"),null);
  assert.equal(await peer.locator("#issuePeriodDownloads a").count(),0);
  for(const id of ["issueBackupSave","issuePeriodSave","issueBackupQuickSave"])assert.equal(await peer.locator("#"+id).isDisabled(),true);
  await peer.locator("#issueStorageRefresh").click();
  await peer.waitForFunction(()=>document.getElementById("issueStorageLayout").textContent.includes("期間別分割保管")&&!document.getElementById("issuePeriodSave").disabled);
  await peer.locator("#issuePeriodSave").click();
  await peer.waitForFunction(()=>document.querySelectorAll("#issuePeriodDownloads a").length>1&&!document.getElementById("issueWorkspace").disabled)
 }
 console.log("PASS "+name+" migration notice interrupts both backup creation paths without resurrecting old download links");
 // A screen without notifications and without an old preview must still
 // identify the committed migration before reading the selected files.
 assert.match(await phase180Peer.locator("#issueStorageLayout").textContent(),/単一台帳/);
 await phase180Peer.evaluate(()=>{
  const original=Blob.prototype.arrayBuffer,transaction=IDBDatabase.prototype.transaction;
  window.__phase180FileReads=0;window.__phase180Writes=0;
  Blob.prototype.arrayBuffer=function(...args){if(this instanceof File)window.__phase180FileReads++;return original.apply(this,args)};
  IDBDatabase.prototype.transaction=function(...args){if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readwrite")window.__phase180Writes++;return transaction.apply(this,args)}
 });
 await phase180Peer.locator("#issueMigrationCheck").click();
 await phase180Peer.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("移行前確認は不要です")&&!document.getElementById("issueWorkspace").disabled);
 assert.deepEqual(await phase180Peer.evaluate(()=>[window.__phase180FileReads,window.__phase180Writes]),[0,0]);
 assert.match(await phase180Peer.locator("#issueStorageLayout").textContent(),/期間別分割保管/);
 assert.equal(await phase180Peer.locator("#issueMigrationCheck").isDisabled(),true);
 assert.equal(await phase180Peer.locator("#issueMigrationApply").isDisabled(),true);
 console.log("PASS "+name+" missed peer notification detected before obsolete migration preview or file reading");
 await phase179Peer.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("別画面から保管方式の変更通知"));
 await phase179Peer.evaluate(()=>window.__phase179Release());
 await phase179Peer.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled);
 assert.equal(await phase179Peer.locator("#issueStorageLayout").textContent(),"保管方式の再確認が必要です");
 assert.equal(await phase179Peer.locator("#issueStoragePartitions").textContent(),"");
 assert.equal(await phase179Peer.locator("#issueMigrationApply").isDisabled(),true);
 assert.equal(await phase179Peer.locator("#issueMigrationCheck").isDisabled(),true);
 assert.match(await phase179Peer.locator("#issueStatus").textContent(),/保管状態を再確認/);
 await phase179Peer.locator("#issueRefresh").click();
 await phase179Peer.waitForFunction(()=>document.getElementById("issueStorageLayout").textContent.includes("期間別分割保管")&&!document.getElementById("issueWorkspace").disabled);
 assert.match(await phase179Peer.locator("#issueMigrationStatus").textContent(),/再確認が完了/);
 assert.equal(await phase179Peer.locator("#issueMigrationApply").isDisabled(),true);
 console.log("PASS "+name+" peer notice survives an earlier in-flight full refresh and clears on a new verified refresh");
 await phase178Peer.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("別画面から保管方式の変更通知"));
 assert.equal(await phase178Peer.locator("#issueMigrationApply").isDisabled(),true);
 assert.equal(await phase178Peer.locator("#issueMigrationCheck").isDisabled(),true);
 assert.equal(await phase178Peer.locator("#issueStorageLayout").textContent(),"保管方式の再確認が必要です");
 assert.equal(await phase178Peer.locator("#issueStoragePartitions").textContent(),"");
 // A read failure after a notification must keep the protection active.
 const phase184Record=()=>phase178Peer.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
 const phase184Before=await phase184Record();
 await phase178Peer.evaluate(()=>{
  const original=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(...args){
   if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readonly"){
    IDBDatabase.prototype.transaction=original;
    throw Error("Synthetic storage status read failure")
   }
   return original.apply(this,args)
  }
 });
 await phase178Peer.locator("#issueStorageRefresh").click();
 await phase178Peer.waitForFunction(()=>document.getElementById("issueStorageStatus").textContent.includes("保管状態を確認できませんでした")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await phase178Peer.locator("#issueStorageLayout").textContent(),"保管方式の再確認が必要です");
 assert.equal(await phase178Peer.locator("#issueStoragePartitions").textContent(),"");
 assert.match(await phase178Peer.locator("#issueBackupCheckState").textContent(),/保管状態が未確認/);
 assert.match(await phase178Peer.locator("#issueBackupWorkflow").textContent(),/保存・照合は再確認後/);
 assert.equal(await phase178Peer.locator("#issueBackupReminder").isHidden(),false);
 assert.equal(await phase178Peer.locator("#issueBackupRetry").getAttribute("href"),null);
 assert.equal(await phase178Peer.locator("#issuePeriodDownloads a").count(),0);
 for(const id of ["issueBackupSave","issuePeriodSave","issueBackupQuickSave","issueBackupVerify","issueRestoreCheck","issueRestoreApply","issueMigrationCheck","issueMigrationApply"])assert.equal(await phase178Peer.locator("#"+id).isDisabled(),true);
 assert.deepEqual(await phase184Record(),phase184Before);
 await phase178Peer.locator("#issueStorageRefresh").click();
 await phase178Peer.waitForFunction(()=>document.getElementById("issueStorageLayout").textContent.includes("期間別分割保管")&&!document.getElementById("issueBackupVerify").disabled);
 assert.match(await phase178Peer.locator("#issueMigrationStatus").textContent(),/再確認が完了/);
 assert.equal(await phase178Peer.locator("#issueRestoreCheck").isDisabled(),false);
 assert.match(await phase178Peer.locator("#issueBackupCheckState").textContent(),/照合記録と一致しました/);
 assert.doesNotMatch(await phase178Peer.locator("#issueBackupStatus").textContent(),/^完全一致を確認/);
 assert.deepEqual(await phase184Record(),phase184Before);
 console.log("PASS "+name+" storage recovery refreshes backup fingerprint without falsely recording a new file verification");
 console.log("PASS "+name+" failed storage reread retains all backup and restore protections until verified retry");
 assert.equal(await phase178Peer.locator("#issueMigrationApply").isDisabled(),true);
 console.log("PASS "+name+" committed migration notifies another tab before failed local refresh and retires its old preview");
 await phase177Peer.locator("#issueStorageRefresh").click();
 await phase177Peer.waitForFunction(()=>document.getElementById("issueStorageLayout").textContent.includes("期間別分割保管")&&document.getElementById("issueMigrationStatus").textContent.includes("以前の移行確認を解除"));
 assert.equal(await phase177Peer.locator("#issueMigrationApply").isDisabled(),true);
 assert.equal(await phase177Peer.locator("#issueMigrationCheck").isDisabled(),true);
 // An old preview submitted without refreshing must also be refused before any migration write.
 await phase177ApplyPeer.evaluate(()=>{
  const original=IDBDatabase.prototype.transaction;
  window.__phase177Writes=0;
  IDBDatabase.prototype.transaction=function(...args){if(this.name==="ogb-pos-development-tax-issuance-ui-v1"&&args[1]==="readwrite")window.__phase177Writes++;return original.apply(this,args)}
 });
 await phase177ApplyPeer.locator("#issueMigrationApply").click();
 await phase177ApplyPeer.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("移行は実行していません")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await phase177ApplyPeer.evaluate(()=>window.__phase177Writes),0);
 assert.equal(await phase177ApplyPeer.locator("#issueMigrationApply").isDisabled(),true);
 assert.match(await phase177ApplyPeer.locator("#issueStorageLayout").textContent(),/期間別分割保管/);
 await periodInput(phase177Peer);await phase177Peer.locator("#issueBackupVerify").click();
 await phase177Peer.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"))
}finally{await phase177Peer.close();await phase177ApplyPeer.close();await phase178Peer.close();await phase179Peer.close();await phase180Peer.close();await phase181Single.close();await phase181Period.close();await phase182Peer.close();await phase183Peer.close()}
console.log("PASS "+name+" stale peer migration plans are retired on refresh or preflight without a duplicate write");
assert.match(await iu.locator("#issueStorageLayout").textContent(),/期間別分割保管/);assert.match(await iu.locator("#issueStorageAreas").textContent(),/確定区画/);assert.match(await iu.locator("#issueStoragePartitions").textContent(),/末尾・追記可能/);assert.match(await iu.locator("#issueStorageStatus").textContent(),/2000件/);assert.equal(await iu.locator("#issueMigrationCheck").isDisabled(),true);
await periodInput(iu);await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
await iu.reload();await iu.waitForFunction(()=>document.getElementById("issueStorageLayout").textContent.includes("期間別分割保管"));assert.match(await iu.locator("#issueSearchInfo").textContent(),/^3件/);
console.log("PASS "+name+" issuance physical migration UI: complete backup required, wrong password, preview invalidation, exact migration, capacity display, restart and verification");
const recorded=await iu.evaluate(()=>localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"));assert.ok(recorded&&Number.isFinite(Date.parse(recorded)));
assert.match(await iu.locator("#issueBackupLastCheck").textContent(),/照合時点の記録/);
// Earlier transfer tests already closed this day. Do not close it again.
assert.match(await iu.locator("#issueCashStatus").textContent(),/締め済み/);
assert.equal(await iu.locator("#issueBackupReminder").isVisible(),true);
await iu.locator("#issueBackupJump").click();assert.equal(await iu.locator("#issueBackupSave").evaluate(e=>document.activeElement===e),true);
const closeDownload=iu.waitForEvent("download");await iu.locator("#issueBackupQuickSave").click();const closeFile=await closeDownload,closeBytes=await fs.readFile(await closeFile.path());
await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行"));
assert.equal(await iu.evaluate(()=>localStorage.getItem("ogb-pos-issuance-last-backup-check-v1")),recorded);
assert.match(await iu.locator("#issueBackupQuickStatus").textContent(),/保存操作を実行/);assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合待ち/);
await iu.locator("#issueBackupQuickRetry").waitFor({state:"visible"});
assert.equal(await iu.locator("#issueBackupQuickRetry").getAttribute("href"),await iu.locator("#issueBackupRetry").getAttribute("href"));
const quickRetryDownload=iu.waitForEvent("download");await iu.locator("#issueBackupQuickRetry").click();const quickRetryFile=await quickRetryDownload;
assert.equal(quickRetryFile.suggestedFilename(),closeFile.suggestedFilename());assert.deepEqual(await fs.readFile(await quickRetryFile.path()),closeBytes);
await iu.locator("#issueBackupMode").selectOption("single");await iu.locator("#issueBackupQuickVerify").click();assert.equal(await iu.locator("#issueBackupFile").evaluate(e=>document.activeElement===e),true);await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
assert.ok(Date.parse(await iu.evaluate(()=>localStorage.getItem("ogb-pos-issuance-last-backup-check-v1")))>=Date.parse(recorded));
await iu.reload();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));await iu.locator("#issueBackupReminder").waitFor({state:"visible"});assert.match(await iu.locator("#issueBackupLastCheck").textContent(),/照合時点の記録/);
assert.equal(await iu.locator("#issueBackupChanges").isHidden(),true);
assert.equal(await iu.locator("#issueBackupQuickRetry").isHidden(),true);assert.equal(await iu.locator("#issueBackupQuickRetry").getAttribute("href"),null);
assert.equal(await iu.locator("#issueBackupQuickStatus").textContent(),"");
assert.match(await iu.locator("#issueBackupCheckState").textContent(),/一致しました/);assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
// Simulate a failure only in the complete snapshot digest, not in ordinary
// transactions or the browser's other integrity mechanisms.
await iu.evaluate(()=>{
 const subtle=crypto.subtle,original=subtle.digest;
 Object.defineProperty(subtle,"digest",{configurable:true,value:function(algorithm,data){
  const prefix=new TextDecoder().decode(new Uint8Array(data.buffer??data,data.byteOffset??0,Math.min(data.byteLength,64)));
  if(prefix.startsWith('{"environment":"issuance-simulation","notice":'))return Promise.reject(Error("synthetic fingerprint unavailable"));
  return original.call(this,algorithm,data)
 }})
});
await iu.locator("#issueRefresh").click();
await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("確認できませんでした"));
assert.equal(await iu.locator("#issueWorkspace").isDisabled(),false);
assert.equal(await iu.locator("#issueBackupChanges").isHidden(),true);assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/再確認が必要/);
await iu.evaluate(()=>delete crypto.subtle.digest);
await iu.locator("#issueRefresh").click();await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("一致しました"));
const previousRecord=await iu.evaluate(()=>{const key="ogb-pos-issuance-last-backup-counts-v1",old=localStorage.getItem(key);localStorage.setItem(key,"broken");return old});
await iu.reload();await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));assert.match(await iu.locator("#issueBackupCheckState").textContent(),/現在の内容は未確認/);
await iu.evaluate(v=>localStorage.setItem("ogb-pos-issuance-last-backup-counts-v1",v),previousRecord);
await iu.locator("#issueRefresh").click();await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("一致しました"));
console.log("PASS "+name+" backup status: digest failure, corrupt metadata, safe recovery and unchanged operational access");
// Fail each of the two metadata writes separately, after a real match.
const phase151Record=()=>iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")}));
const phase151Previous=await phase151Record(),phase151Ledger=await readPhase123Ledger();
await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled);
for(const failingKey of ["ogb-pos-issuance-last-backup-counts-v1","ogb-pos-issuance-last-backup-check-v1"]){
 await iu.evaluate(key=>{
  const original=Storage.prototype.setItem;
  Object.defineProperty(Storage.prototype,"setItem",{configurable:true,writable:true,value:function(k,v){
   if(this===localStorage&&k===key)throw new DOMException("Synthetic storage write failure","QuotaExceededError");
   return original.call(this,k,v)
  }});
  window.__phase151RestoreStorage=()=>{Storage.prototype.setItem=original;delete window.__phase151RestoreStorage}
 },failingKey);
 try{
  await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
  await iu.locator("#issueBackupVerify").click();
  await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("照合記録の保存を完了できませんでした")&&!document.getElementById("issueWorkspace").disabled);
  assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録の保存を完了できませんでした/);
  assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
  assert.deepEqual(await phase151Record(),phase151Previous);
  assert.equal(await readPhase123Ledger(),phase151Ledger)
 }finally{await iu.evaluate(()=>window.__phase151RestoreStorage?.())}
}
await iu.locator("#issueBackupVerify").click();
await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
assert.ok(Date.parse((await phase151Record()).at)>=Date.parse(phase151Previous.at));
assert.equal(await readPhase123Ledger(),phase151Ledger);
console.log("PASS "+name+" backup metadata write failures refuse completion, preserve previous records and allow successful re-verification");
// Real second-page storage events must invalidate an already matched state
// and an in-flight fingerprint check without touching the journal.
{
 const peer=await iuContext.newPage();await peer.goto(origin);
 const baseline=await phase151Record(),ledger=await readPhase123Ledger();
 const updatePeer=()=>peer.evaluate(()=>{
  const ck="ogb-pos-issuance-last-backup-check-v1",mk="ogb-pos-issuance-last-backup-counts-v1",m=JSON.parse(localStorage.getItem(mk));
  m.at=new Date(Date.parse(m.at)-1000).toISOString();
  const counts=JSON.stringify(m);localStorage.setItem(mk,counts);localStorage.setItem(ck,m.at);
  return {at:m.at,counts}
 });
 const waitPeerRecord=expected=>iu.waitForFunction(({at,counts})=>localStorage.getItem("ogb-pos-issuance-last-backup-check-v1")===at&&localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")===counts,expected);
 try{
  await waitPeerRecord(await updatePeer());
  await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("別画面で照合記録が変更"));
  assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
  assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/現在の一致状態は未確認/);
  await iu.locator("#issueRefresh").click();
  await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("一致しました")&&!document.getElementById("issueWorkspace").disabled);
  // Pause the full snapshot digest, change metadata from a real peer, then release.
  await iu.evaluate(()=>{
   const subtle=crypto.subtle,original=subtle.digest;
   window.__phase152Paused=false;
   Object.defineProperty(subtle,"digest",{configurable:true,value:async function(algorithm,data){
    const bytes=new Uint8Array(data.buffer??data,data.byteOffset??0,data.byteLength);
    const text=new TextDecoder().decode(bytes.subarray(0,64)),result=await original.call(this,algorithm,data);
    if(text.startsWith('{"environment":"issuance-simulation","notice":')&&Object.hasOwn(JSON.parse(new TextDecoder().decode(bytes)),"ledger")){
     delete subtle.digest;
     await new Promise(resolve=>{window.__phase152Release=resolve;window.__phase152Paused=true})
    }
    return result
   }})
  });
  await iu.locator("#issueRefresh").click();await iu.waitForFunction(()=>window.__phase152Paused);
  await waitPeerRecord(await updatePeer());
  await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("別画面で照合記録が変更"));
  await iu.evaluate(()=>window.__phase152Release());
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled);
  assert.match(await iu.locator("#issueBackupCheckState").textContent(),/別画面で照合記録が変更/);
  assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/現在の一致状態は未確認/);
  assert.equal(await readPhase123Ledger(),ledger);
  await iu.locator("#issueRefresh").click();
  await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("一致しました")&&!document.getElementById("issueWorkspace").disabled);
  assert.notDeepEqual(await phase151Record(),baseline);assert.equal(await readPhase123Ledger(),ledger);
  // Repeat the race during saved-file verification, not merely a refresh.
  await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
  await iu.evaluate(()=>{
   const subtle=crypto.subtle,original=subtle.digest;
   window.__phase152Paused=false;delete window.__phase152Release;
   Object.defineProperty(subtle,"digest",{configurable:true,value:async function(algorithm,data){
    const bytes=new Uint8Array(data.buffer??data,data.byteOffset??0,data.byteLength);
    const text=new TextDecoder().decode(bytes.subarray(0,64)),result=await original.call(this,algorithm,data);
    if(text.startsWith('{"environment":"issuance-simulation","notice":')&&Object.hasOwn(JSON.parse(new TextDecoder().decode(bytes)),"ledger")){
     delete subtle.digest;
     await new Promise(resolve=>{window.__phase152Release=resolve;window.__phase152Paused=true})
    }
    return result
   }})
  });
  await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>window.__phase152Paused);
  const peerRecord=await updatePeer();await waitPeerRecord(peerRecord);
  await iu.waitForFunction(()=>document.getElementById("issueBackupCheckState").textContent.includes("別画面で照合記録が変更"));
  await iu.evaluate(()=>window.__phase152Release());
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("照合中に別画面で照合記録が変更"));
  assert.deepEqual(await phase151Record(),peerRecord);
  assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
  assert.equal(await readPhase123Ledger(),ledger);
  await iu.locator("#issueBackupVerify").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
  assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
  assert.ok(Date.parse((await phase151Record()).at)>=Date.parse(peerRecord.at));
  assert.equal(await readPhase123Ledger(),ledger);
  console.log("PASS "+name+" concurrent saved-file verification preserves peer metadata, refuses stale completion and re-verifies")
 }finally{await iu.evaluate(()=>{window.__phase152Release?.();delete crypto.subtle.digest});await peer.close()}
}
console.log("PASS "+name+" cross-page backup metadata change invalidates prior and in-flight matches, explicit refresh recovers");
// A real competing tab holds the same writer lock. A verification must
// refuse immediately, preserve both metadata keys, and recover after release.
{
 const peer=await iuContext.newPage();await peer.goto(origin);
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 try{
  await peer.evaluate(()=>{
   window.__phase154Held=false;
   window.__phase154Lock=navigator.locks.request("ogb-pos-issuance-backup-record-v1",{mode:"exclusive"},()=>new Promise(resolve=>{window.__phase154Release=resolve;window.__phase154Held=true}))
  });
  await peer.waitForFunction(()=>window.__phase154Held);
  await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
  await iu.locator("#issueBackupVerify").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("別画面で照合記録を保存中"));
  assert.deepEqual(await phase151Record(),before);assert.equal(await readPhase123Ledger(),ledger);
  assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
  await peer.evaluate(async()=>{window.__phase154Release();await window.__phase154Lock});
  await iu.locator("#issueBackupVerify").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
  assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
  assert.equal(await readPhase123Ledger(),ledger)
 }finally{await peer.evaluate(()=>window.__phase154Release?.());await peer.close()}
}
console.log("PASS "+name+" exclusive backup metadata writer lock rejects competing tab and permits retry");
// Simulate an interrupted metadata commit even when both legacy keys
// already match. A reload must not promote the pending write to success.
{
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 const pendingKey="ogb-pos-issuance-backup-record-pending-v1";
 await iu.evaluate(k=>localStorage.setItem(k,"synthetic-interrupted-write"),pendingKey);
 await iu.reload();
 await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認")&&!document.getElementById("issueWorkspace").disabled);
 assert.match(await iu.locator("#issueBackupCheckState").textContent(),/途中で中断/);
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/復元や取引の再実行は不要/);
 assert.equal(await iu.locator("#issueBackupReminder").isVisible(),true);
 assert.deepEqual(await phase151Record(),before);
 assert.equal(await readPhase123Ledger(),ledger);
 await iu.locator("#issueRefresh").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));
 assert.match(await iu.locator("#issueBackupCheckState").textContent(),/途中で中断/);
 assert.equal(await iu.evaluate(k=>localStorage.getItem(k),pendingKey),"synthetic-interrupted-write");
 await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.equal(await iu.evaluate(k=>localStorage.getItem(k),pendingKey),null);
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger);
 // An orphaned half-record from older versions must not look like a first use.
 await iu.evaluate(()=>localStorage.removeItem("ogb-pos-issuance-last-backup-check-v1"));
 await iu.reload();
 await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認")&&!document.getElementById("issueWorkspace").disabled);
 assert.match(await iu.locator("#issueBackupCheckState").textContent(),/途中で中断/);
 await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.equal(await iu.evaluate(k=>localStorage.getItem(k),pendingKey),null);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" interrupted backup record and orphaned metadata fail closed, explicit re-verification repairs without ledger writes");
// Silent storage failure must be detected before legacy writes and after
// removing the interruption marker. Real recovery is a new file comparison.
for(const operation of ["mark","unmark"]){
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 const pendingKey="ogb-pos-issuance-backup-record-pending-v1";
 await iu.evaluate(({operation,key})=>{
  const set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
  window.__phase162Ignored=false;
  Object.defineProperty(Storage.prototype,"setItem",{configurable:true,writable:true,value:function(k,v){
   if(this===localStorage&&k===key&&operation==="mark"){window.__phase162Ignored=true;return}
   return set.call(this,k,v)
  }});
  Object.defineProperty(Storage.prototype,"removeItem",{configurable:true,writable:true,value:function(k){
   if(this===localStorage&&k===key&&operation==="unmark"){window.__phase162Ignored=true;return}
   return remove.call(this,k)
  }});
  window.__phase162Restore=()=>{Storage.prototype.setItem=set;Storage.prototype.removeItem=remove;delete window.__phase162Restore}
 },{operation,key:pendingKey});
 try{
  await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
  await iu.locator("#issueBackupVerify").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("照合記録の保存を完了できませんでした"));
  assert.equal(await iu.evaluate(()=>window.__phase162Ignored),true);
  assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
  assert.deepEqual(await phase151Record(),before);
  assert.equal(await readPhase123Ledger(),ledger);
  assert.equal(await iu.evaluate(k=>localStorage.getItem(k)!==null,pendingKey),operation==="unmark")
 }finally{await iu.evaluate(()=>window.__phase162Restore?.())}
 if(operation==="unmark"){
  await iu.reload();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
  assert.match(await iu.locator("#issueBackupCheckState").textContent(),/途中で中断/)
 }
 await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.equal(await iu.evaluate(k=>localStorage.getItem(k),pendingKey),null);
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" pending marker silent write and removal failures refuse success and preserve previous record");
// Do not trust a storage method's return or exception as proof of what
// was written. Roll back only our own values, and retain the pending
// token when recovery itself cannot be confirmed.
for(const variant of ["ignored-counts","ignored-time","throw-after-counts","throw-after-time","rollback-ignored"]){
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 const pendingKey="ogb-pos-issuance-backup-record-pending-v1";
 await iu.waitForFunction(at=>Date.now()>Date.parse(at),before.at);
 await iu.evaluate(variant=>{
  const original=Storage.prototype.setItem,ck="ogb-pos-issuance-last-backup-check-v1",mk="ogb-pos-issuance-last-backup-counts-v1";
  let counts=0,times=0;window.__phase163Injected=false;
  Object.defineProperty(Storage.prototype,"setItem",{configurable:true,writable:true,value:function(k,v){
   if(this!==localStorage)return original.call(this,k,v);
   if(k===mk){
    counts++;
    if(variant==="ignored-counts"&&counts===1){window.__phase163Injected=true;return}
    if(variant==="throw-after-counts"&&counts===1){original.call(this,k,v);window.__phase163Injected=true;throw Error("Synthetic post-write failure")}
    if(variant==="rollback-ignored"&&counts===2)return
   }
   if(k===ck){
    times++;
    if(variant==="ignored-time"&&times===1){window.__phase163Injected=true;return}
    if(variant==="throw-after-time"&&times===1){original.call(this,k,v);window.__phase163Injected=true;throw Error("Synthetic post-write failure")}
    if(variant==="rollback-ignored"&&times===1){window.__phase163Injected=true;throw Error("Synthetic write failure")}
   }
   return original.call(this,k,v)
  }});
  window.__phase163Restore=()=>{Storage.prototype.setItem=original;delete window.__phase163Restore}
 },variant);
 try{
  await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
  await iu.locator("#issueBackupVerify").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("照合記録の保存を完了できませんでした"));
  assert.equal(await iu.evaluate(()=>window.__phase163Injected),true);
  assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
  assert.equal(await readPhase123Ledger(),ledger);
  if(variant==="rollback-ignored"){
   const partial=await phase151Record();assert.equal(partial.at,before.at);assert.notEqual(partial.counts,before.counts);
   assert.ok(await iu.evaluate(k=>localStorage.getItem(k),pendingKey));
   assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/変更前の照合記録を保持できたか確認できません/);
   assert.doesNotMatch(await iu.locator("#issueBackupCheckState").textContent(),/保持されていることを確認しました/)
  }else{
   assert.deepEqual(await phase151Record(),before);
   assert.equal(await iu.evaluate(k=>localStorage.getItem(k),pendingKey),null);
   assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/変更前の照合記録が保持されていることを確認しました/);
   assert.match(await iu.locator("#issueBackupCheckState").textContent(),/変更前の照合記録が保持されていることを確認しました/)
  }
 }finally{await iu.evaluate(()=>window.__phase163Restore?.())}
 if(variant==="rollback-ignored"){
  await iu.reload();await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
  assert.match(await iu.locator("#issueBackupCheckState").textContent(),/途中で中断/)
 }
 await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.equal(await iu.evaluate(k=>localStorage.getItem(k),pendingKey),null);
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" actual-value metadata rollback handles ignored writes, post-write exceptions and failed rollback; confirmed preservation and uncertain recovery are distinguished");
// Invalid metadata is never a trustworthy historical timestamp or match.
{
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 for(const variant of ["future","invalid-date","mismatched-date","negative-count","bad-fingerprint"]){
  await iu.evaluate(({before,variant})=>{
   const ck="ogb-pos-issuance-last-backup-check-v1",mk="ogb-pos-issuance-last-backup-counts-v1",m=JSON.parse(before.counts);
   let at=before.at;
   if(variant==="future"){at="9999-12-31T00:00:00.000Z";m.at=at}
   if(variant==="invalid-date"){at="not-a-date";m.at=at}
   if(variant==="mismatched-date")m.at=new Date(Date.parse(at)-1000).toISOString();
   if(variant==="negative-count")m.transactions=-1;
   if(variant==="bad-fingerprint")m.fingerprint="bad";
   localStorage.setItem(ck,at);localStorage.setItem(mk,JSON.stringify(m))
  },{before,variant});
  const invalid=await phase151Record();
  await iu.locator("#issueRefresh").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));
  assert.match(await iu.locator("#issueBackupCheckState").textContent(),/照合記録に異常.*現在の内容は未確認/);
  assert.match(await iu.locator("#issueBackupLastCheck").textContent(),/照合日時は確認できません/);
  assert.equal(await iu.locator("#issueBackupReminder").isVisible(),true);
  assert.deepEqual(await phase151Record(),invalid);assert.equal(await readPhase123Ledger(),ledger)
 }
 await iu.reload();await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
 assert.match(await iu.locator("#issueBackupCheckState").textContent(),/照合記録に異常/);
 await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.match(await iu.locator("#issueBackupLastCheck").textContent(),/照合時点の記録/);
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" malformed and contradictory backup metadata rejected without editing records; saved-file re-verification repairs");
// Matching digest with inconsistent counts is metadata corruption, not a ledger change.
{
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 await iu.evaluate(()=>{
  const key="ogb-pos-issuance-last-backup-counts-v1",m=JSON.parse(localStorage.getItem(key));
  m.transactions++;m.issuanceEvents++;localStorage.setItem(key,JSON.stringify(m))
 });
 const bad=await phase151Record();
 await iu.locator("#issueRefresh").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));
 assert.match(await iu.locator("#issueBackupCheckState").textContent(),/件数と内容が矛盾/);
 assert.equal(await iu.locator("#issueBackupChanges").isHidden(),true);
 assert.equal(await iu.locator("#issueBackupReminder").isVisible(),true);
 assert.deepEqual(await phase151Record(),bad);assert.equal(await readPhase123Ledger(),ledger);
 await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 const fixed=JSON.parse((await phase151Record()).counts),original=JSON.parse(before.counts);
 assert.deepEqual([fixed.transactions,fixed.issuanceEvents,fixed.fingerprint],[original.transactions,original.issuanceEvents,original.fingerprint]);
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" same-snapshot backup counts and digest distinguish inconsistent metadata from ledger change");
// A failed final snapshot digest after successful file comparison must
// invalidate both kinds of offered download without editing prior records.
for(const mode of ["single","period"]){
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 await iu.locator("#issueBackupMode").selectOption("single");
 if(mode==="single"){
  const dl=iu.waitForEvent("download");await iu.locator("#issueBackupQuickSave").click();await dl;
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行"));
  assert.ok(await iu.locator("#issueBackupQuickRetry").getAttribute("href"))
 }else{
  await iu.locator("#issuePeriodSave").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.querySelectorAll("#issuePeriodDownloads a").length>=2)
 }
 await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
 await iu.evaluate(()=>{
  const subtle=crypto.subtle,original=subtle.digest;let whole=0;
  window.__phase159Rejected=false;
  Object.defineProperty(subtle,"digest",{configurable:true,value:async function(algorithm,data){
   const bytes=new Uint8Array(data.buffer??data,data.byteOffset??0,data.byteLength);
   const prefix=new TextDecoder().decode(bytes.subarray(0,64));
   if(prefix.startsWith('{"environment":"issuance-simulation","notice":')&&Object.hasOwn(JSON.parse(new TextDecoder().decode(bytes)),"ledger")&&++whole===2){
    window.__phase159Rejected=true;throw Error("Synthetic final fingerprint read failure")
   }
   return original.call(this,algorithm,data)
  }})
 });
 try{
  await iu.locator("#issueBackupVerify").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("照合結果の再確認ができませんでした"));
  assert.equal(await iu.evaluate(()=>window.__phase159Rejected),true);
  assert.equal(await iu.locator("#issueBackupQuickRetry").getAttribute("href"),null);
  assert.equal(await iu.locator("#issueBackupRetry").getAttribute("href"),null);
  assert.equal(await iu.locator("#issuePeriodDownloads a").count(),0);
  assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/今回の照合は未完了/);
  assert.deepEqual(await phase151Record(),before);assert.equal(await readPhase123Ledger(),ledger)
 }finally{await iu.evaluate(()=>delete crypto.subtle.digest)}
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" final fingerprint failure revokes single and period download links; saved-file recheck preserves ledger");
// A refresh must retire the transient file-comparison result while
// retaining the validated historical record and current comparison state.
{
 const before=await phase151Record(),ledger=await readPhase123Ledger();
 assert.match(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
 await iu.locator("#issueRefresh").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));
 assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);
 assert.doesNotMatch(await iu.locator("#issueBackupQuickStatus").textContent(),/完全一致を確認/);
 assert.match(await iu.locator("#issueBackupCheckState").textContent(),/一致しました/);
 assert.match(await iu.locator("#issueBackupLastCheck").textContent(),/照合時点の記録/);
 assert.deepEqual(await phase151Record(),before);assert.equal(await readPhase123Ledger(),ledger);
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" refresh retires transient success notice while retaining verified history");
// A future issuer configuration changes no sales or issuance event counts.
await iu.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs");
 const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
 try{
  const c=await db.readCatalog(),before=await db.readIssuanceBackupFingerprint();
  await db.saveIssuerProfile(c.revision,{effectiveFrom:"2099-01-01",issuer:{...c.issuerHistory.at(-1).issuer,simplifiedEligible:false}},"issuer-profile-verified");
  const after=await db.readIssuanceBackupFingerprint();if(before===after)throw Error("Unchanged-count catalog fingerprint missed")
 }finally{db.close()}
});
await iu.locator("#issueRefresh").click();await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));await iu.locator("#issueBackupChanges").waitFor({state:"visible"});assert.match(await iu.locator("#issueBackupReminderText").textContent(),/保存対象の内容が変わりました/);assert.doesNotMatch(await iu.locator("#issueBackupStatus").textContent(),/完全一致を確認/);assert.doesNotMatch(await iu.locator("#issueBackupQuickStatus").textContent(),/完全一致を確認/);
const beforeOldBackupCheck=await iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")}));
const beforeOldBackupLedger=await readPhase123Ledger();
await iu.locator("#issueBackupFile").setInputFiles({name:closeFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:closeBytes});
await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("一致しません")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/今回の照合は未完了.*一致しません.*前回の照合記録は更新していません/);
assert.deepEqual(await iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")})),beforeOldBackupCheck);
assert.equal(await readPhase123Ledger(),beforeOldBackupLedger);
// A catalog change on another connection after export snapshot creation.
await iu.evaluate(()=>{
 const subtle=crypto.subtle,original=subtle.digest;
 Object.defineProperty(subtle,"digest",{configurable:true,value:async function(algorithm,data){
  const prefix=new TextDecoder().decode(new Uint8Array(data.buffer??data,data.byteOffset??0,Math.min(data.byteLength,64)));
  const result=await original.call(this,algorithm,data);
  if(prefix.startsWith('{"environment":"issuance-simulation","notice":')){
   delete subtle.digest;
   const {openJournal}=await import("/pos-dev/journal.mjs"),other=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
   try{const c=await other.readCatalog();await other.saveIssuerProfile(c.revision,{effectiveFrom:"2099-02-01",issuer:{...c.issuerHistory.at(-1).issuer,simplifiedEligible:true}},"issuer-profile-verified")}finally{other.close()}
  }
  return result
 }})
});
let staleExportDownloads=0;const staleExportDownload=()=>staleExportDownloads++;iu.on("download",staleExportDownload);
await iu.locator("#issueBackupQuickSave").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("作成中に保存対象が変更されました")&&!document.getElementById("issueWorkspace").disabled);
iu.off("download",staleExportDownload);assert.equal(staleExportDownloads,0);
assert.equal(await iu.locator("#issueBackupQuickRetry").isHidden(),true);assert.equal(await iu.locator("#issueBackupQuickRetry").getAttribute("href"),null);
assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/作成中に保存対象が変更/);
assert.deepEqual(await iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")})),beforeOldBackupCheck);
assert.equal(await readPhase123Ledger(),beforeOldBackupLedger);
const initialConfigDownload=iu.waitForEvent("download");await iu.locator("#issueBackupQuickSave").click();const initialConfigFile=await initialConfigDownload,initialConfigBytes=await fs.readFile(await initialConfigFile.path());
await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行")&&!document.getElementById("issueWorkspace").disabled);
await iu.locator("#issueBackupFile").setInputFiles({name:initialConfigFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:initialConfigBytes});
// Change the catalog after exact comparison, during the full snapshot digest.
// Period control hashes also begin with environment/notice; distinguish them
// from the actual whole-journal fingerprint by the top-level ledger field.
await iu.evaluate(()=>{
 const subtle=crypto.subtle,original=subtle.digest;
 Object.defineProperty(subtle,"digest",{configurable:true,value:async function(algorithm,data){
  const bytes=new Uint8Array(data.buffer??data,data.byteOffset??0,data.byteLength),prefix=new TextDecoder().decode(bytes.subarray(0,64));
  const result=await original.call(this,algorithm,data);
  if(prefix.startsWith('{"environment":"issuance-simulation","notice":')&&Object.hasOwn(JSON.parse(new TextDecoder().decode(bytes)),"ledger")){
   delete subtle.digest;
   const {openJournal}=await import("/pos-dev/journal.mjs"),other=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
   try{const c=await other.readCatalog();await other.saveIssuerProfile(c.revision,{effectiveFrom:"2099-03-01",issuer:{...c.issuerHistory.at(-1).issuer,simplifiedEligible:false}},"issuer-profile-verified")}finally{other.close()}
  }
  return result
 }})
});
await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("照合中に保存対象が変更されました")&&!document.getElementById("issueWorkspace").disabled);
assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/今回の照合は未完了.*照合中に保存対象が変更/);
assert.equal(await iu.locator("#issueBackupQuickRetry").getAttribute("href"),null);
assert.deepEqual(await iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")})),beforeOldBackupCheck);
assert.equal(await readPhase123Ledger(),beforeOldBackupLedger);
const configDownload=iu.waitForEvent("download");await iu.locator("#issueBackupQuickSave").click();const configFile=await configDownload,configBytes=await fs.readFile(await configFile.path());
await iu.locator("#issueBackupFile").setInputFiles({name:configFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:configBytes});await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));await iu.locator("#issueBackupChanges").waitFor({state:"hidden"});assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
console.log("PASS "+name+" stale backup verification failure does not replace previous successful check, correct file clears failure");
console.log("PASS "+name+" concurrent export change refuses stale download, preserves check record, fresh save verifies");
console.log("PASS "+name+" concurrent verification change after snapshot comparison refuses success record and stale links, latest file verifies");
// Another connection completes the unresolved output after the verified copy.
// No source transaction or issued document is changed; a new event is appended.
await iu.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs");
 const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
 try{
  const {view}=await db.readIssuanceLedger(),row=view.documents.find(r=>r.outputs.some(o=>o.resolution===null));
  if(!row)throw Error("Expected pending output for backup-change test");
  const out=row.outputs.find(o=>o.resolution===null);
  const cmd={requestId:crypto.randomUUID(),type:"unknown",at:new Date().toISOString(),documentId:row.document.documentId,outputRequestId:out.requestId,confirmation:"simulated-delivery-unknown"};
  const p=await db.previewIssuanceCommand(cmd);await db.commitIssuanceCommand(p.token,"issuance-simulation-commit-verified")
 }finally{db.close()}
});
const beforeStaleRetryCheck=await iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")}));
const beforeStaleRetryLedger=await readPhase123Ledger();
let staleRetryCount=0;const onStaleRetry=()=>staleRetryCount++;iu.on("download",onStaleRetry);
await iu.locator("#issueBackupQuickRetry").click();
await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("再保存できませんでした")&&!document.getElementById("issueWorkspace").disabled);
iu.off("download",onStaleRetry);assert.equal(staleRetryCount,0);assert.equal(await iu.locator("#issueBackupQuickRetry").getAttribute("href"),null);assert.equal(await iu.locator("#issueBackupRetry").isHidden(),true);
assert.deepEqual(await iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")})),beforeStaleRetryCheck);
assert.equal(await readPhase123Ledger(),beforeStaleRetryLedger);
// The stale retry already makes the change reminder visible via its fingerprint.
// Wait for the explicit refresh to finish updating the transaction/event counts.
await iu.locator("#issueRefresh").click();
await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("保存状態を再確認しました"));
await iu.locator("#issueBackupChanges").waitFor({state:"visible"});
assert.match(await iu.locator("#issueBackupReminderText").textContent(),/件数が変わりました/);
assert.deepEqual(await iu.evaluate(()=>({at:localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),counts:localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")})),beforeStaleRetryCheck);
assert.equal(await readPhase123Ledger(),beforeStaleRetryLedger);
console.log("PASS "+name+" stale backup retry refused, links removed, verified history and ledger preserved");
await iu.locator("#issueBackupFile").setInputFiles({name:configFile.suggestedFilename(),mimeType:"application/octet-stream",buffer:configBytes});await iu.locator("#issueBackupVerify").click();await iu.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止"));assert.equal(await iu.locator("#issueBackupChanges").isVisible(),true);
// Offer a backup, change the ledger through another connection, then
// verify a new file created by that connection without refreshing this UI.
for(const [index,mode] of ["single","period"].entries()){
 await iu.locator("#issueBackupMode").selectOption("single");
 if(mode==="single"){
  const dl=iu.waitForEvent("download");await iu.locator("#issueBackupQuickSave").click();await dl;
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行"));
  assert.ok(await iu.locator("#issueBackupQuickRetry").getAttribute("href"))
 }else{
  await iu.locator("#issuePeriodSave").click();
  await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.querySelectorAll("#issuePeriodDownloads a").length>=2)
 }
 const fresh=await iu.evaluate(async index=>{
  const {openJournal}=await import("/pos-dev/journal.mjs");
  const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
  try{
   const c=await db.readCatalog();
   await db.saveIssuerProfile(c.revision,{effectiveFrom:"2099-0"+(4+index)+"-01",issuer:{...c.issuerHistory.at(-1).issuer,simplifiedEligible:!c.issuerHistory.at(-1).issuer.simplifiedEligible}},"issuer-profile-verified");
   const text=await db.exportIssuanceSimulationBackup(),fingerprint=await db.readIssuanceBackupFingerprint();
   return {text,fingerprint}
  }finally{db.close()}
 },index);
 const ledger=await readPhase123Ledger();
 await iu.locator("#issueBackupFile").setInputFiles({name:"current.json",mimeType:"application/json",buffer:Buffer.from(fresh.text)});
 await iu.locator("#issueBackupVerify").click();
 await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 assert.equal(await iu.locator("#issueBackupQuickRetry").getAttribute("href"),null);
 assert.equal(await iu.locator("#issueBackupRetry").getAttribute("href"),null);
 assert.equal(await iu.locator("#issuePeriodDownloads a").count(),0);
 assert.equal(JSON.parse((await phase151Record()).counts).fingerprint,fresh.fingerprint);
 assert.match(await iu.locator("#issueBackupWorkflow").textContent(),/照合記録と一致しています/);
 assert.equal(await readPhase123Ledger(),ledger)
}
console.log("PASS "+name+" successful newer backup verification retires stale single and period links without changing ledger");
console.log("PASS "+name+" closing backup reminder, one-file download, verified timestamp only after readback, reload");
// Exercise actual UI operations on the migrated register after all earlier
// backup tests, so the old fixtures remain valid for those tests.
await iu.reload();
await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
const phase187Snapshot=()=>iu.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs");
 const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
 try{return {issuance:await db.readIssuanceLedger(),storage:await db.readIssuanceStorage(),state:await db.recover(),cash:await db.readCash(),entries:await db.listEntries()}}finally{db.close()}
});
const phase187Before=await phase187Snapshot();
assert.equal(phase187Before.storage.storageMode,"partitioned-ledger");
const phase187Target=phase187Before.issuance.view.documents.find(row=>row.status==="current"&&!row.outputs.some(o=>o.resolution===null));
assert.ok(phase187Target,"Expected a current document with no unresolved output");
const phase187Id=phase187Target.document.documentId;
const phase187Open=async()=>{
 await iu.locator('#issueRows [data-document-id="'+phase187Id+'"] button').click();
 await iu.waitForFunction(()=>!document.getElementById("issueDetail").hidden&&!document.getElementById("issueWorkspace").disabled)
};
await phase187Open();
await iu.locator("#issueAction").selectOption("output");
await iu.locator("#issueActionPreview").click();
await iu.waitForFunction(()=>!document.getElementById("issueReview").hidden&&!document.getElementById("issueCommit").disabled);
assert.equal((await phase187Snapshot()).issuance.ledger.events.length,phase187Before.issuance.ledger.events.length);
await iu.locator("#issueCommit").click();
await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了")&&!document.getElementById("issueWorkspace").disabled);
const phase187Pending=await phase187Snapshot();
assert.equal(phase187Pending.issuance.ledger.events.length,phase187Before.issuance.ledger.events.length+1);
const phase187Out=phase187Pending.issuance.ledger.events.at(-1);
assert.equal(phase187Out.command.type,"output");assert.equal(phase187Out.command.documentId,phase187Id);
assert.equal(phase187Pending.issuance.ledger.nextNumber,phase187Before.issuance.ledger.nextNumber);
await iu.reload();
await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
assert.equal(await iu.locator("#issueFollowupOutputs").isVisible(),true);
assert.deepEqual((await phase187Snapshot()).issuance,phase187Pending.issuance);
await phase187Open();
await iu.locator("#issueAction").selectOption("delivered");
await iu.locator("#issueActionPreview").click();
await iu.waitForFunction(()=>!document.getElementById("issueReview").hidden&&!document.getElementById("issueCommit").disabled);
await iu.locator("#issueCommit").click();
await iu.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了")&&!document.getElementById("issueWorkspace").disabled);
const phase187After=await phase187Snapshot();
assert.equal(phase187After.storage.storageMode,"partitioned-ledger");
assert.equal(phase187After.issuance.ledger.events.length,phase187Before.issuance.ledger.events.length+2);
assert.deepEqual(phase187After.issuance.ledger.events.slice(0,-2),phase187Before.issuance.ledger.events);
assert.equal(phase187After.issuance.ledger.nextNumber,phase187Before.issuance.ledger.nextNumber);
const phase187Last=phase187After.issuance.ledger.events.at(-1).command;
assert.equal(phase187Last.type,"delivered");assert.equal(phase187Last.outputRequestId,phase187Out.command.requestId);
assert.deepEqual(phase187After.state,phase187Before.state);assert.deepEqual(phase187After.cash,phase187Before.cash);assert.deepEqual(phase187After.entries,phase187Before.entries);
const phase187Download=iu.waitForEvent("download");await iu.locator("#issueBackupSave").click();const phase187File=await phase187Download;
const phase187Bytes=await fs.readFile(await phase187File.path());
await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行"));
await iu.locator("#issueBackupMode").selectOption("single");
await iu.locator("#issueBackupFile").setInputFiles({name:phase187File.suggestedFilename(),mimeType:"application/octet-stream",buffer:phase187Bytes});
await iu.locator("#issueBackupVerify").click();
await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
await iu.reload();
await iu.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
assert.deepEqual(await phase187Snapshot(),phase187After);
assert.match(await iu.locator("#issueBackupCheckState").textContent(),/照合記録と一致しました/);
console.log("PASS "+name+" migrated register continues UI output and delivery confirmation, preserves existing history and cash, verifies new backup and restart");
// Restore the actual file downloaded after migration and continued work into
// a completely independent empty browser context. The backup represents
// logical records, not the source's particular physical storage layout.
const phase188Read=page=>page.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs");
 const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
 try{return {issuance:await db.readIssuanceLedger(),state:await db.recover(),cash:await db.readCash(),entries:await db.listEntries(),full:await db.readIssuanceTransferSnapshot(),fingerprint:await db.readIssuanceBackupFingerprint()}}finally{db.close()}
});
const phase188Source=await phase188Read(iu);
const phase188Context=await b.newContext();
try{
 const target=await phase188Context.newPage();
 target.on("dialog",d=>d.accept());await target.goto(origin+"/pos-dev/issuance-practice.html");
 await target.locator("#issueInitialize").waitFor({state:"visible"});
 assert.equal(await target.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
 await target.locator("#issueBackupMode").selectOption("single");
 const file={name:phase187File.suggestedFilename(),mimeType:"application/octet-stream",buffer:phase187Bytes};
 await target.locator("#issueBackupFile").setInputFiles(file);
 await target.locator("#issueRestoreCheck").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません")&&!document.getElementById("issueRestoreApply").disabled);
 assert.equal(await target.evaluate(()=>localStorage.getItem("ogb-pos-issuance-ui-v1")),null);
 assert.equal(await target.locator("#issueSample").isDisabled(),true);
 await target.locator("#issueRestoreApply").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("復元完了")&&!document.getElementById("issueWorkspace").disabled);
 assert.deepEqual(await phase188Read(target),phase188Source);
 await target.reload();
 await target.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
 assert.deepEqual(await phase188Read(target),phase188Source);
 await target.locator("#issueBackupFile").setInputFiles(file);
 await target.locator("#issueBackupVerify").click();
 await target.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 await target.locator("#issueBackupFile").setInputFiles(file);
 await target.locator("#issueRestoreCheck").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
 assert.equal(await target.locator("#issueRestoreApply").isDisabled(),true);
 assert.deepEqual(await phase188Read(target),phase188Source);
 assert.deepEqual(await phase188Read(iu),phase188Source);
 console.log("PASS "+name+" actual post-migration backup restores full logical records into independent empty register, survives restart and rejects overwrite");
 // Advance the isolated destination's clock, not the source or real system.
 // The restored source day is already closed; start the next business day.
 const phase189Last=phase188Source.cash.book.days.at(-1);
 assert.ok(phase189Last?.close);
 const phase189Time=new Date(Math.max(Date.now()+86400000,Date.parse(phase189Last.date+"T03:00:00.000Z")+86400000));
 await target.clock.setFixedTime(phase189Time);
 await target.locator("#issueSample").click();
 await target.waitForFunction(()=>!document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 const phase189Pending=await phase188Read(target);
 assert.equal(phase189Pending.state.pending.kind,"sale");
 assert.equal(phase189Pending.state.nextSequence,phase188Source.state.nextSequence);
 assert.deepEqual(phase189Pending.entries,phase188Source.entries);
 await target.locator("#issueCashConfirm").click();
 await target.waitForFunction(()=>document.getElementById("issuePending").hidden&&!document.getElementById("issueWorkspace").disabled);
 const phase189Sale=await phase188Read(target),phase189Entry=phase189Sale.entries.find(e=>e.event.id===phase189Pending.state.pending.id);
 assert.ok(phase189Entry);
 assert.equal(phase189Entry.sequence,phase188Source.state.nextSequence);
 assert.equal(phase189Sale.state.nextSequence,phase188Source.state.nextSequence+1);
 assert.deepEqual(phase189Sale.entries.filter(e=>e.event.id!==phase189Entry.event.id),phase188Source.entries);
 assert.deepEqual(phase189Sale.cash.book.days.slice(0,-1),phase188Source.cash.book.days);
 assert.equal(phase189Sale.cash.totals.expected,1110);
 assert.equal(phase189Sale.state.pending,null);
 await target.locator("#issueTransactions button").filter({hasText:"取引 "+phase189Entry.sequence+" "}).count().then(async count=>{
  // The list order is ascending by sequence; identify the exact transaction
  // by its selected summary rather than relying on its button label.
  if(count===1){await target.locator("#issueTransactions button").filter({hasText:"取引 "+phase189Entry.sequence+" "}).click()}
  else{await target.locator("#issueTransactions button").last().click()}
 });
 await target.waitForFunction(seq=>document.getElementById("issueSelectedTx").textContent.includes("取引 "+seq+" ")&&!document.getElementById("issuePreview").disabled&&!document.getElementById("issueWorkspace").disabled,phase189Entry.sequence);
 await target.locator("#issueMode").selectOption("receipt");
 await target.locator("#issueRecipient").fill("復元後の架空購入者");
 await target.locator("#issuePreview").click();
 await target.waitForFunction(()=>!document.getElementById("issueReview").hidden&&!document.getElementById("issueCommit").disabled);
 await target.locator("#issueCommit").click();
 await target.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験確定完了")&&!document.getElementById("issueWorkspace").disabled);
 const phase189After=await phase188Read(target),phase189Document=phase189After.issuance.ledger.events.at(-1).document;
 assert.equal(phase189Document.transactionId,phase189Entry.event.id);
 assert.equal(phase189Document.number,phase188Source.issuance.ledger.nextNumber);
 assert.equal(phase189After.issuance.ledger.nextNumber,phase188Source.issuance.ledger.nextNumber+1);
 assert.deepEqual(phase189After.issuance.ledger.events.slice(0,-1),phase188Source.issuance.ledger.events);
 assert.deepEqual(phase189After.entries,phase189Sale.entries);
 assert.deepEqual(phase189After.cash,phase189Sale.cash);
 assert.notEqual(phase189After.fingerprint,phase188Source.fingerprint);
 await target.reload();
 await target.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
 assert.deepEqual(await phase188Read(target),phase189After);
 assert.equal(await target.locator("#issueBackupChanges").isVisible(),true);
 await target.locator("#issueBackupFile").setInputFiles(file);
 await target.locator("#issueBackupVerify").click();
 await target.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
 assert.deepEqual(await phase188Read(target),phase189After);
 assert.deepEqual(await phase188Read(iu),phase188Source);
 console.log("PASS "+name+" restored register resumes next business day, continues transaction and document numbers, preserves history and rejects stale backup");
 // Close the resumed business day, preserve the restored earlier closing
 // records, and verify the new file actually downloaded from the UI.
 const phase190Record=()=>target.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
 const phase190PreviousRecord=await phase190Record();
 assert.ok(phase190PreviousRecord[0]&&phase190PreviousRecord[1]);
 assert.match(await target.locator("#issueClosingTotals").textContent(),/理論現金 1,110円/);
 await target.locator("#issueClosingActual").fill("1110");
 assert.match(await target.locator("#issueClosingDifference").textContent(),/過不足：0円（一致）/);
 await target.locator("#issueCloseDay").click();
 await target.waitForFunction(()=>document.getElementById("issueStatus").textContent.includes("試験営業日を締めました")&&!document.getElementById("issueWorkspace").disabled);
 const phase190Closed=await phase188Read(target),phase190Day=phase190Closed.cash.book.days.at(-1);
 assert.equal(phase190Day.close.actual,1110);
 assert.equal(phase190Day.close.totals.expected,1110);
 assert.equal(phase190Day.close.difference,0);
 assert.deepEqual(phase190Closed.cash.book.days.slice(0,-1),phase188Source.cash.book.days);
 assert.deepEqual(phase190Closed.entries,phase189After.entries);
 assert.deepEqual(phase190Closed.issuance,phase189After.issuance);
 assert.deepEqual(phase190Closed.state,phase189After.state);
 assert.notEqual(phase190Closed.fingerprint,phase189After.fingerprint);
 assert.deepEqual(await phase190Record(),phase190PreviousRecord);
 assert.match(await target.locator("#issueClosingSaved").textContent(),/実査現金 1,110円 ／ 過不足 0円/);
 assert.equal(await target.locator("#issueCloseDay").isDisabled(),true);
 assert.equal(await target.locator("#issueBackupReminder").isVisible(),true);
 const phase190Download=target.waitForEvent("download");
 await target.locator("#issueBackupQuickSave").click();
 const phase190File=await phase190Download,phase190Bytes=await fs.readFile(await phase190File.path());
 await target.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("保存操作を実行"));
 assert.deepEqual(await phase190Record(),phase190PreviousRecord);
 assert.match(await target.locator("#issueBackupWorkflow").textContent(),/照合待ち/);
 await target.locator("#issueBackupMode").selectOption("single");
 await target.locator("#issueBackupFile").setInputFiles({name:phase190File.suggestedFilename(),mimeType:"application/octet-stream",buffer:phase190Bytes});
 await target.locator("#issueBackupVerify").click();
 await target.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認"));
 const phase190VerifiedRecord=await phase190Record();
 assert.notEqual(phase190VerifiedRecord[1],phase190PreviousRecord[1]);
 assert.equal(JSON.parse(phase190VerifiedRecord[1]).fingerprint,phase190Closed.fingerprint);
 assert.equal(await target.locator("#issueBackupChanges").isHidden(),true);
 assert.deepEqual(await phase188Read(target),phase190Closed);
 await target.reload();
 await target.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
 assert.match(await target.locator("#issueCashStatus").textContent(),/締め済み/);
 assert.match(await target.locator("#issueBackupCheckState").textContent(),/照合記録と一致しました/);
 assert.deepEqual(await phase190Record(),phase190VerifiedRecord);
 assert.deepEqual(await phase188Read(target),phase190Closed);
 assert.deepEqual(await phase188Read(iu),phase188Source);
 console.log("PASS "+name+" resumed day closing preserves historical cash and issuance, verifies actual new backup, survives restart and leaves source unchanged");
 // Recover the newly closed day into another pristine context. A valid old
 // file alone cannot prove that it is the newest external backup; instead
 // verify explicit preview invalidation and reject stale files against the
 // actual restored current register.
 const phase191Context=await b.newContext();
 try{
  const recovery=await phase191Context.newPage();recovery.on("dialog",d=>d.accept());
  await recovery.clock.setFixedTime(phase189Time);
  await recovery.goto(origin+"/pos-dev/issuance-practice.html");
  await recovery.locator("#issueInitialize").waitFor({state:"visible"});
  const latest={name:phase190File.suggestedFilename(),mimeType:"application/octet-stream",buffer:phase190Bytes};
  const corrupt={...latest,buffer:phase190Bytes.subarray(0,phase190Bytes.length-1)};
  const record=()=>recovery.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
  await recovery.locator("#issueBackupMode").selectOption("single");
  await recovery.locator("#issueBackupFile").setInputFiles(corrupt);
  await recovery.locator("#issueRestoreCheck").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueRestoreCheck").disabled);
  assert.equal(await recovery.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await recovery.locator("#issueRestoreSummary").isHidden(),true);
  assert.deepEqual(await record(),[null,null,null]);
  await assert.rejects(()=>phase188Read(recovery),/Existing register database missing/);
  await recovery.locator("#issueBackupFile").setInputFiles(file);
  await recovery.locator("#issueRestoreCheck").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません")&&!document.getElementById("issueRestoreApply").disabled);
  assert.deepEqual(await record(),[null,null,null]);
  await recovery.locator("#issueBackupFile").setInputFiles(latest);
  assert.equal(await recovery.locator("#issueRestoreApply").isDisabled(),true);
  assert.equal(await recovery.locator("#issueRestoreSummary").isHidden(),true);
  assert.deepEqual(await record(),[null,null,null]);
  await assert.rejects(()=>phase188Read(recovery),/Existing register database missing/);
  await recovery.locator("#issueRestoreCheck").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません")&&!document.getElementById("issueRestoreApply").disabled);
  await recovery.locator("#issueRestoreApply").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("復元完了")&&!document.getElementById("issueWorkspace").disabled);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.match(await recovery.locator("#issueCashStatus").textContent(),/締め済み/);
  const restoredRecord=await record();
  assert.equal(JSON.parse(restoredRecord[2]).fingerprint,phase190Closed.fingerprint);
  await recovery.locator("#issueBackupFile").setInputFiles(file);
  await recovery.locator("#issueBackupVerify").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
  assert.deepEqual(await record(),restoredRecord);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  await recovery.locator("#issueBackupFile").setInputFiles(latest);
  await recovery.locator("#issueBackupVerify").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認")&&!document.getElementById("issueWorkspace").disabled);
  await recovery.reload();
  await recovery.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.match(await recovery.locator("#issueBackupCheckState").textContent(),/照合記録と一致しました/);
  assert.deepEqual(await phase188Read(target),phase190Closed);
  assert.deepEqual(await phase188Read(iu),phase188Source);
  console.log("PASS "+name+" second-generation backup rejects truncation and stale preview, restores exact closed day, refuses old-file comparison and preserves both sources")
 }finally{await phase191Context.close()}
 // Save actual separate control and part files from both generations,
 // then exercise missing and mixed parts even when file names are plausible.
 const phase192Download=async page=>{
  await page.locator("#issuePeriodSave").click();
  await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.querySelectorAll("#issuePeriodDownloads a").length>=2);
  const links=page.locator("#issuePeriodDownloads a"),files=[];
  for(let n=0;n<await links.count();n++){
   const pending=page.waitForEvent("download");await links.nth(n).click();
   const downloaded=await pending;
   files.push({name:downloaded.suggestedFilename(),mimeType:"application/json",buffer:await fs.readFile(await downloaded.path())});
   await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled)
  }
  return files
 };
 const phase192Old=await phase192Download(iu),phase192New=await phase192Download(target);
 assert.ok(phase192Old.length>=2&&phase192New.length>=2);
 const phase192Mixed=phase192New.slice(1).map((part,n)=>n===0?{...part,buffer:phase192Old[1].buffer}:part);
 assert.notDeepEqual(phase192Mixed[0].buffer,phase192New[1].buffer);
 const phase192Context=await b.newContext();
 try{
  const recovery=await phase192Context.newPage();recovery.on("dialog",d=>d.accept());
  await recovery.clock.setFixedTime(phase189Time);
  await recovery.goto(origin+"/pos-dev/issuance-practice.html");
  await recovery.locator("#issueInitialize").waitFor({state:"visible"});
  const input=async parts=>{
   await recovery.locator("#issueBackupMode").selectOption("period");
   await recovery.locator("#issuePeriodControlFile").setInputFiles(phase192New[0]);
   await recovery.locator("#issuePeriodPartFiles").setInputFiles(parts)
  };
  const record=()=>recovery.evaluate(()=>[localStorage.getItem("ogb-pos-issuance-ui-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-check-v1"),localStorage.getItem("ogb-pos-issuance-last-backup-counts-v1")]);
  for(const parts of [phase192New.slice(2),phase192Mixed]){
   await input(parts);
   await recovery.locator("#issueRestoreCheck").click();
   await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueRestoreCheck").disabled);
   assert.equal(await recovery.locator("#issueRestoreApply").isDisabled(),true);
   assert.equal(await recovery.locator("#issueRestoreSummary").isHidden(),true);
   assert.deepEqual(await record(),[null,null,null]);
   await assert.rejects(()=>phase188Read(recovery),/Existing register database missing/)
  }
  await input(phase192New.slice(1).reverse());
  await recovery.locator("#issueRestoreCheck").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("まだ台帳を書き換えていません")&&!document.getElementById("issueRestoreApply").disabled);
  assert.deepEqual(await record(),[null,null,null]);
  await recovery.locator("#issueRestoreApply").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("復元完了")&&!document.getElementById("issueWorkspace").disabled);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  const verifiedRecord=await record();
  assert.equal(JSON.parse(verifiedRecord[2]).fingerprint,phase190Closed.fingerprint);
  await input(phase192Mixed);
  await recovery.locator("#issueBackupVerify").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
  assert.deepEqual(await record(),verifiedRecord);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  await input(phase192New.slice(1));
  await recovery.locator("#issueBackupVerify").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認")&&!document.getElementById("issueWorkspace").disabled);
  await recovery.reload();
  await recovery.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.match(await recovery.locator("#issueBackupCheckState").textContent(),/照合記録と一致しました/);
  assert.deepEqual(await phase188Read(target),phase190Closed);
  assert.deepEqual(await phase188Read(iu),phase188Source);
  console.log("PASS "+name+" post-recovery period backups reject missing and mixed-generation parts even with plausible names, restore exact records and preserve sources");
  // Logical restoration does not copy the source's physical layout.
  // Migrate the restored destination only after validating its actual file set.
  const phase193Storage=()=>recovery.evaluate(async()=>{
   const {openJournal}=await import("/pos-dev/journal.mjs");
   const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
   try{return await db.readIssuanceStorage()}finally{db.close()}
  });
  const phase193Before=await phase193Storage(),phase193Record=await record();
  assert.equal(phase193Before.storageMode,"single-ledger");
  // Compare the actual exported bytes for both closed days before and
  // after physical migration, including the original sale and return.
  const phase194From=phase190Closed.cash.book.days[0].date,phase194To=phase190Day.date;
  const phase194Export=async page=>{
   await page.locator("#issueTransferFrom").fill(phase194From);
   await page.locator("#issueTransferTo").fill(phase194To);
   await page.locator("#issueTransferCheck").click();
   await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&!document.getElementById("issueTransferSales").disabled&&!document.getElementById("issueTransferStock").disabled);
   assert.match(await page.locator("#issueTransferStatus").textContent(),/純売上 110円/);
   const files={};
   for(const [kind,id] of [["sales","issueTransferSales"],["stock","issueTransferStock"]]){
    const pending=page.waitForEvent("download");await page.locator("#"+id).click();
    const downloaded=await pending;files[kind]=await fs.readFile(await downloaded.path(),"utf8");
    await page.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled)
   }
   return files
  };
  const phase194Before=await phase194Export(recovery);
  // Exercise every fiscal start month using actual restored journal data.
  const phase197Reports=page=>page.evaluate(async()=>{
   const {openJournal}=await import("/pos-dev/journal.mjs"),{fiscalReport}=await import("/pos-dev/transfer.mjs"),{validateReportingSnapshot}=await import("/pos-dev/full-backup.mjs");
   const db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-tax-issuance-ui-v1",experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true,allowCreate:false});
   try{
    // Issuance journal exposes its own read-only, issuance-validated snapshot.
    // Apply the same reporting validator and counts as the standard audit API.
    const full=validateReportingSnapshot(await db.readIssuanceTransferSnapshot()),reports=[];
    const dates=full.cashbook.days.map(d=>d.date);
    for(let startMonth=1;startMonth<=12;startMonth++){
     const years=[...new Set(dates.map(date=>Number(date.slice(0,4))-(Number(date.slice(5,7))<startMonth?1:0)))].sort((a,b)=>a-b);
     const fiscal=years.map(year=>fiscalReport(full,year,startMonth));
     reports.push({startMonth,fiscal})
    }
    return {reports,audit:{entries:full.journal.entries.length,abandoned:full.journal.abandoned.length,closedDays:full.cashbook.days.filter(d=>d.close).length}}
   }finally{db.close()}
  });
  const phase197Before=await phase197Reports(recovery);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase193Record);
  await input(phase192Mixed);
  await recovery.locator("#issueMigrationCheck").click();
  await recovery.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("処理を中止")&&!document.getElementById("issueWorkspace").disabled);
  assert.equal(await recovery.locator("#issueMigrationApply").isDisabled(),true);
  assert.deepEqual(await phase193Storage(),phase193Before);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase193Record);
  await input(phase192New.slice(1));
  await recovery.locator("#issueMigrationCheck").click();
  await recovery.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("まだ台帳を書き換えていません")&&!document.getElementById("issueMigrationApply").disabled);
  assert.deepEqual(await phase193Storage(),phase193Before);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase193Record);
  await recovery.locator("#issueMigrationApply").click();
  await recovery.waitForFunction(()=>document.getElementById("issueMigrationStatus").textContent.includes("移行完了：")&&!document.getElementById("issueWorkspace").disabled);
  const phase193After=await phase193Storage();
  assert.equal(phase193After.storageMode,"partitioned-ledger");
  assert.equal(phase193After.usedEvents,phase193Before.usedEvents);
  assert.equal(phase193After.eventLimit,phase193Before.eventLimit);
  assert.equal(phase193After.byteLimit,phase193Before.byteLimit);
  assert.ok(phase193After.partitions.length>0);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase193Record);
  await recovery.reload();
  await recovery.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
  assert.deepEqual(await phase193Storage(),phase193After);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase193Record);
  assert.equal(await recovery.locator("#issueMigrationCheck").isDisabled(),true);
  assert.equal(await recovery.locator("#issueMigrationApply").isDisabled(),true);
  await input(phase192New.slice(1));
  await recovery.locator("#issueBackupVerify").click();
  await recovery.waitForFunction(()=>document.getElementById("issueBackupStatus").textContent.includes("完全一致を確認")&&!document.getElementById("issueWorkspace").disabled);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await phase188Read(target),phase190Closed);
  assert.deepEqual(await phase188Read(iu),phase188Source);
  console.log("PASS "+name+" restored destination migrates only with matching complete files, preserves logical records and verification metadata, survives restart and refuses duplicate migration");
  const phase194Record=await record(),phase194After=await phase194Export(recovery);
  assert.deepEqual(phase194After,phase194Before);
  const phase194Receiver=await recovery.evaluate(async({before,after})=>{
   const {decode,merge,empty}=await import("/tools/assets/pos-practice-receiver.mjs");
   const initial=await decode(before.sales),repeated=await decode(after.sales);
   const first=merge(empty(),initial),again=merge(first.value,repeated);
   return {days:initial.days,added:first.added,duplicates:again.duplicates,stock:JSON.parse(after.stock).payload}
  },{before:phase194Before,after:phase194After});
  assert.equal(phase194Receiver.days.length,2);
  assert.equal(phase194Receiver.added,2);
  assert.equal(phase194Receiver.duplicates,2);
  assert.equal(phase194Receiver.days.reduce((n,d)=>n+d.sales,0),220);
  assert.equal(phase194Receiver.days.reduce((n,d)=>n+d.refunds,0),110);
  assert.equal(phase194Receiver.days.reduce((n,d)=>n+d.net,0),110);
  const phase194Transactions=phase194Receiver.days.flatMap(d=>d.transactions),phase194Stock=phase194Receiver.stock.days.flatMap(d=>d.events);
  assert.deepEqual(phase194Transactions.map(t=>[t.id,t.sequence]),phase190Closed.entries.map(e=>[e.event.id,e.sequence]));
  assert.deepEqual(phase194Stock.map(t=>[t.id,t.sequence]),phase190Closed.entries.map(e=>[e.event.id,e.sequence]));
  assert.equal(phase194Stock.length,3);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase194Record);
  assert.deepEqual(await phase188Read(target),phase190Closed);
  assert.deepEqual(await phase188Read(iu),phase188Source);
  console.log("PASS "+name+" migration preserves exact sales and stock transfer bytes, original transaction IDs and receiver duplicate protection");
  // Feed the actual downloaded stock files into a separate practice
  // inventory database. Preserve the receiver's own return decisions.
  const phase195Record=await record();
  const phase195Result=await recovery.evaluate(async({before,after,from})=>{
   const inventory=await import("/tools/assets/pos-practice-inventory.mjs");
   const name="ogb-pos-practice-inventory-migration-continuity";
   let db=await inventory.openInventory(name);
   const check=(ok,message)=>{if(!ok)throw Error(message)};
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const reject=async fn=>{let refused=false;try{await fn()}catch{refused=true}check(refused,"Expected refusal")};
   try{
    await db.opening({sku:"SIM-001",date:from,quantity:10},"practice-opening-verified");
    const empty=await db.read(),preview=await db.preview(before);
    check(preview.added===2&&preview.duplicates===0,"Initial inventory preview");
    check(same(await db.read(),empty),"Preview changed inventory");
    const imported=await db.apply(preview.token,"practice-stock-verified");
    check(imported.added===2&&imported.duplicates===0,"Initial import");
    const pending=inventory.summarize(await db.read()),row=pending.rows.find(r=>r.sku==="SIM-001");
    check(row&&row.sold===2&&row.pending===1&&row.current===8&&row.restocked===0,"Stock before return decision");
    check(pending.returns.length===1&&pending.returns[0].canRestock&&pending.returns[0].decision===null,"Original return linkage");
    const {id,sku}=pending.returns[0];
    const decision={id,sku,restock:true};
    await db.returnDecision(decision,"practice-return-verified");
    const snapshot=await db.read(),summary=inventory.summarize(snapshot);
    const final=summary.rows.find(r=>r.sku==="SIM-001");
    check(final.sold===2&&final.restocked===1&&final.pending===0&&final.current===9,"Restock balance");
    const repeated=await db.preview(after);
    check(repeated.added===0&&repeated.duplicates===2,"Migrated duplicate preview");
    check(same(await db.read(),snapshot),"Duplicate preview changed inventory");
    const result=await db.apply(repeated.token,"practice-stock-verified");
    check(result.added===0&&result.duplicates===2,"Duplicate import");
    check(same(await db.read(),snapshot),"Duplicate import changed inventory or decisions");
    await reject(()=>db.returnDecision(decision,"practice-return-verified"));
    check(same(await db.read(),snapshot),"Repeated return decision changed inventory");
    db.close();db=await inventory.openInventory(name);
    check(same(await db.read(),snapshot),"Inventory restart changed records");
    check(same(inventory.summarize(await db.read()),summary),"Inventory restart changed totals");
    return {imported,duplicate:result,current:final.current,returns:summary.returns.length}
   }finally{db.close()}
  },{before:phase194Before.stock,after:phase194After.stock,from:phase194From});
  assert.deepEqual(phase195Result,{imported:{added:2,duplicates:0},duplicate:{added:0,duplicates:2},current:9,returns:1});
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase195Record);
  assert.deepEqual(await phase188Read(target),phase190Closed);
  assert.deepEqual(await phase188Read(iu),phase188Source);
  console.log("PASS "+name+" migrated stock files preserve inventory opening and return decisions, duplicate import and duplicate restock refused, persistent balance exact");
  // Use the persistent sales receiver with the real downloaded files.
  // A syntactically valid, checksummed conflicting day must also be refused.
  const phase196Record=await record();
  const phase196Result=await recovery.evaluate(async({before,after})=>{
   const receiver=await import("/tools/assets/pos-practice-receiver.mjs");
   const {packetText}=await import("/pos-dev/transfer.mjs");
   const name="ogb-pos-practice-receiver-migration-continuity";
   let db=await receiver.openReceiver({name});
   const check=(ok,message)=>{if(!ok)throw Error(message)};
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   try{
    const empty=await db.read(),preview=await db.prepare(before);
    check(preview.added===2&&preview.duplicates===0&&preview.days===2,"Initial sales preview");
    check(same(await db.read(),empty),"Preview changed sales");
    const imported=await db.apply(preview.token,"practice-import-verified");
    check(imported.added===2&&imported.duplicates===0,"Initial sales import");
    const snapshot=await db.read();
    const months=[...new Set(snapshot.days.map(d=>d.date.slice(0,7)))];
    const monthly=()=>months.map(m=>receiver.monthly(snapshot,m));
    const totals=monthly();
    check(totals.reduce((n,m)=>n+m.sales,0)===220&&totals.reduce((n,m)=>n+m.refunds,0)===110&&totals.reduce((n,m)=>n+m.net,0)===110,"Monthly totals");
    check(totals.every(m=>m.short===0&&m.over===0&&m.overlapUnverified===0),"Cash and return reconciliation");
    const again=await db.prepare(after);
    check(again.added===0&&again.duplicates===2,"Migrated duplicate preview");
    const duplicate=await db.apply(again.token,"practice-import-verified");
    check(duplicate.added===0&&duplicate.duplicates===2&&same(await db.read(),snapshot),"Duplicate changed sales");
    const conflict=structuredClone(await receiver.decode(after));
    conflict.days.at(-1).actual+=1;conflict.days.at(-1).difference+=1;
    const conflictText=await packetText(conflict);
    check(same(await receiver.decode(conflictText),conflict),"Conflict fixture must pass checksum and internal validation");
    const stale=await db.prepare(after);
    let denied=false;
    try{await db.prepare(conflictText)}catch(e){denied=/同一営業日の内容が異なります/.test(e.message)}
    check(denied,"Conflicting closed day not rejected");
    denied=false;try{await db.apply(stale.token,"practice-import-verified")}catch{denied=true}
    check(denied&&same(await db.read(),snapshot),"Failed preview retained obsolete token or changed data");
    db.close();db=await receiver.openReceiver({name});
    const persisted=await db.read();
    check(same(persisted,snapshot)&&same(months.map(m=>receiver.monthly(persisted,m)),totals),"Persistent monthly sales mismatch");
    return {imported,duplicate,net:totals.reduce((n,m)=>n+m.net,0),days:persisted.days.length}
   }finally{db.close()}
  },{before:phase194Before.sales,after:phase194After.sales});
  assert.deepEqual(phase196Result,{imported:{added:2,duplicates:0},duplicate:{added:0,duplicates:2},net:110,days:2});
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase196Record);
  assert.deepEqual(await phase188Read(target),phase190Closed);
  assert.deepEqual(await phase188Read(iu),phase188Source);
  console.log("PASS "+name+" persistent sales receiver preserves monthly totals, rejects duplicate and valid conflicting closed day and invalidates old import preview");
  const phase197Record=await record(),phase197After=await phase197Reports(recovery);
  assert.deepEqual(phase197After,phase197Before);
  assert.deepEqual(phase197After.audit,{entries:3,abandoned:phase190Closed.full.journal.abandoned.length,closedDays:2});
  assert.equal(phase197After.reports.length,12);
  for(const {startMonth,fiscal} of phase197After.reports){
   const totals=fiscal.map(f=>f.total),sum=k=>totals.reduce((n,t)=>n+t[k],0);
   assert.equal(sum("sales"),220);assert.equal(sum("refunds"),110);assert.equal(sum("net"),110);
   assert.equal(sum("salesCount"),2);assert.equal(sum("refundCount"),1);
   assert.equal(sum("closedDays"),2);assert.equal(sum("unclosedDays"),0);assert.equal(sum("unmanagedDays"),0);
   assert.equal(sum("over"),0);assert.equal(sum("short"),0);
   assert.ok(fiscal.every(f=>!f.pending&&f.months.length===12));
   assert.ok(fiscal.every(f=>Number(f.start.slice(5))===startMonth));
   const tax=fiscal.flatMap(f=>f.taxCsv.filter(row=>row[0]==="年度計"));
   assert.deepEqual([2,3,4,5,6,7,8,9,10].map(i=>tax.reduce((n,row)=>n+row[i],0)),[220,20,200,110,10,100,110,10,100]);
   const monthRows=fiscal.flatMap(f=>f.months);
   for(const day of phase190Closed.cash.book.days){
    const month=day.date.slice(0,7);
    assert.equal(monthRows.filter(m=>m.month===month).length,1)
   }
   for(const m of monthRows){
    const days=phase190Closed.cash.book.days.filter(d=>d.date.startsWith(m.month));
    assert.equal(m.sales,days.reduce((n,d)=>n+d.close.totals.sales,0));
    assert.equal(m.refunds,days.reduce((n,d)=>n+d.close.totals.refunds,0));
    assert.equal(m.closedDays,days.length)
   }
  }
  await recovery.reload();
  await recovery.waitForFunction(()=>!document.getElementById("issueWorkspace").disabled&&document.getElementById("issueStatus").textContent.includes("試験専用台帳を確認"));
  assert.deepEqual(await phase197Reports(recovery),phase197Before);
  assert.deepEqual(await phase188Read(recovery),phase190Closed);
  assert.deepEqual(await record(),phase197Record);
  assert.deepEqual(await phase188Read(target),phase190Closed);
  assert.deepEqual(await phase188Read(iu),phase188Source);
  console.log("PASS "+name+" recovered and migrated fiscal reports reconcile all twelve start months, tax amounts and closed days without changing ledgers")
 }finally{await phase192Context.close()}
}finally{await phase188Context.close()}
await iuContext.close();console.log("PASS "+name+" isolated issuance UI: explicit setup, committed sample, preview invalidation, correction, output recovery, search, return, print refusal, encrypted backup, exact verification, pristine restore and missing DB recovery");

const same=await Promise.all([p.evaluate(()=>j.prepareSale(sale(a))),q.evaluate(()=>j.prepareSale(sale(a)))]);assert.deepEqual(same[0],same[1]);assert.equal(same[0].status,'pending');assert.equal(await p.evaluate(()=>j.getEntry(a)),null);
await assert.rejects(()=>q.evaluate(()=>j.prepareSale(sale(b))),/pending/);await assert.rejects(()=>q.evaluate(()=>j.confirmCash(a,'yes')),/confirmation/);await assert.rejects(()=>q.evaluate(()=>j.prepareSale(sale(a,900))),/pending/);
await p.reload();await setup(p);let recovery=await p.evaluate(()=>j.recover());assert.equal(recovery.pending.id,'11111111-1111-4111-8111-111111111111');assert.equal(recovery.requiresCashReconciliation,true);
const commit=await Promise.all([p.evaluate(()=>j.confirmCash(a,'cash-exchange-verified')),q.evaluate(()=>j.confirmCash(a,'cash-exchange-verified'))]);assert.deepEqual(commit[0],commit[1]);assert.equal(commit[0].entry.sequence,1);assert.equal(commit[0].entry.event.payment.change,784);
assert.equal((await p.evaluate(()=>j.prepareSale(sale(a)))).status,'committed');await assert.rejects(()=>p.evaluate(()=>j.prepareSale(sale(a,900))),/conflict/);assert.equal((await p.evaluate(()=>j.listEntries())).length,1);
await p.evaluate(()=>j.prepareSale(sale(b)));await assert.rejects(()=>p.evaluate(()=>j.abandon(b,'yes')),/confirmation/);await q.evaluate(()=>j.abandon(b,'no-cash-moved'));await assert.rejects(()=>p.evaluate(()=>j.prepareSale(sale(b))),/cannot be reused/);await assert.rejects(()=>p.evaluate(()=>j.confirmCash(b,'cash-exchange-verified')),/not found/);assert.equal((await p.evaluate(()=>j.recover())).pending,null);assert.equal((await p.evaluate(()=>j.listEntries())).length,1);
await p.evaluate(()=>j.prepareReversal(rev(c),a));await p.reload();await setup(p);assert.equal((await p.evaluate(()=>j.recover())).pending.kind,'reversal');const reverse=await p.evaluate(()=>j.confirmCash(c,'cash-exchange-verified'));assert.equal(reverse.entry.sequence,2);assert.equal(reverse.entry.event.refund,216);assert.equal(reverse.entry.event.delta,-216);await assert.rejects(()=>q.evaluate(()=>j.prepareReversal(rev(d),a)),/already reversed/);assert.equal((await p.evaluate(()=>j.prepareReversal(rev(c),a))).status,'committed');await assert.rejects(()=>p.evaluate(()=>j.abandon(a,'no-cash-moved')),/cannot be abandoned/);
const entries=await p.evaluate(()=>j.listEntries({after:1,limit:1}));assert.equal(entries[0].sequence,2);assert.equal((await p.evaluate(()=>j.getEntry(a))).event.cart.total,216);
await assert.rejects(()=>p.evaluate(async()=>{const {openJournal}=await import('/pos-dev/journal.mjs');await openJournal({registerId:'66666666-6666-4666-8666-666666666666',name:'ogb-pos-development-browser-test'})}),/Register state mismatch/);
const backupText=await p.evaluate(()=>j.exportBackup());const fresh=await b.newContext();const f=await fresh.newPage();await f.goto(origin);await setup(f);
const preview=await f.evaluate(t=>j.previewRestore(t),backupText);assert.equal(preview.kind,'empty');assert.equal(preview.addedEntries,2);assert.equal(preview.addedAbandoned,1);await assert.rejects(()=>f.evaluate(t=>j.restoreBackup(t,'yes'),preview.token),/confirmation/);await f.evaluate(t=>j.restoreBackup(t,'restore-verified'),preview.token);assert.equal(await f.evaluate(()=>j.exportBackup()),backupText);
const duplicate=await f.evaluate(t=>j.previewRestore(t),backupText);assert.equal(duplicate.kind,'identical');await f.evaluate(t=>j.restoreBackup(t,'restore-verified'),duplicate.token);assert.equal((await f.evaluate(()=>j.listEntries())).length,2);await assert.rejects(()=>f.evaluate(()=>j.prepareSale(sale(b))),/cannot be reused/);
const corrupt=JSON.parse(backupText);corrupt.payload.entries[0].event.cart.total=1;await assert.rejects(()=>f.evaluate(t=>j.previewRestore(t),JSON.stringify(corrupt)),/mismatch/);const corruptHash=JSON.parse(backupText);corruptHash.checksum='0'.repeat(64);await assert.rejects(()=>f.evaluate(t=>j.previewRestore(t),JSON.stringify(corruptHash)),/checksum/);assert.equal(await f.evaluate(()=>j.exportBackup()),backupText);
await p.evaluate(()=>j.prepareSale(sale(d)));const pendingBackup=await p.evaluate(()=>j.exportBackup());await assert.rejects(()=>f.evaluate(t=>j.previewRestore(t),pendingBackup),/Pending cash/);
const recoveryContext=await b.newContext(),g=await recoveryContext.newPage();await g.goto(origin);await setup(g);const recoveryPreview=await g.evaluate(t=>j.previewRestore(t),pendingBackup);assert.equal(recoveryPreview.pending,true);await g.evaluate(t=>j.restoreBackup(t,'restore-verified'),recoveryPreview.token);assert.equal((await g.evaluate(()=>j.recover())).pending.id,'55555555-5555-4555-8555-555555555555');await g.evaluate(()=>j.confirmCash(d,'cash-exchange-verified'));assert.equal((await g.evaluate(()=>j.listEntries())).length,3);await recoveryContext.close();
await p.evaluate(()=>j.confirmCash(d,'cash-exchange-verified'));const extended=await p.evaluate(()=>j.exportBackup());const ext=await f.evaluate(t=>j.previewRestore(t),extended);assert.equal(ext.kind,'extension');assert.equal(ext.addedEntries,1);await f.evaluate(t=>j.restoreBackup(t,'restore-verified'),ext.token);assert.equal(await f.evaluate(()=>j.exportBackup()),extended);await assert.rejects(()=>f.evaluate(t=>j.previewRestore(t),backupText),/older/);
const stale=await f.evaluate(t=>j.previewRestore(t),extended);await f.evaluate(()=>j.prepareSale(sale('77777777-7777-4777-8777-777777777777')));await assert.rejects(()=>f.evaluate(t=>j.restoreBackup(t,'restore-verified'),stale.token),/changed after preview/);assert.equal((await f.evaluate(()=>j.recover())).requiresCashReconciliation,true);await fresh.close();
console.log('PASS '+name+' backup integrity, empty restore, duplicates, no rollback, pending recovery, prefix extension and concurrent change protection');
const password='テスト用-long-passphrase-2026';const encrypted=await p.evaluate(password=>j.exportBackup({password}),password),encrypted2=await p.evaluate(password=>j.exportBackup({password}),password);assert.notEqual(encrypted,encrypted2);assert.doesNotMatch(encrypted,/商品A|11111111-1111/);assert.equal(JSON.parse(encrypted).iterations,600000);
const protectedContext=await b.newContext(),h=await protectedContext.newPage();await h.goto(origin);await setup(h);await assert.rejects(()=>h.evaluate(t=>j.previewRestore(t),encrypted),/Password required/);await assert.rejects(()=>h.evaluate(t=>j.previewRestore(t,{password:'wrong-long-password'}),encrypted),/Incorrect password/);const modified=JSON.parse(encrypted);modified.ciphertext=(modified.ciphertext[0]==='A'?'B':'A')+modified.ciphertext.slice(1);await assert.rejects(()=>h.evaluate(({text,password})=>j.previewRestore(text,{password}),{text:JSON.stringify(modified),password}),/damaged encrypted backup/);const badParams={...JSON.parse(encrypted),iterations:999999999};await assert.rejects(()=>h.evaluate(({text,password})=>j.previewRestore(text,{password}),{text:JSON.stringify(badParams),password}),/Unsupported encrypted backup parameters/);assert.equal((await h.evaluate(()=>j.listEntries())).length,0);const protectedPreview=await h.evaluate(({text,password})=>j.previewRestore(text,{password}),{text:encrypted,password});await h.evaluate(token=>j.restoreBackup(token,'restore-verified'),protectedPreview.token);assert.equal(await h.evaluate(()=>j.exportBackup()),extended);await assert.rejects(()=>p.evaluate(()=>j.exportBackup({password:'short'})),/12–128/);await protectedContext.close();
console.log('PASS '+name+' optional AES-GCM backup, random salt/IV, wrong password, tampering, bounded KDF and identical restored journal');
const master=await p.evaluate(async()=>{const {openCatalog}=await import('/pos-dev/catalog.mjs');globalThis.cat=await openCatalog({registerId:reg,name:'ogb-pos-development-catalog-test'});const category={id:'88888888-8888-4888-8888-888888888888',name:'食品',active:true},product={id:'99999999-9999-4999-8999-999999999999',sku:'001',name:'コーヒー',categoryId:category.id,unitPrice:400,rate:10,barcode:'4901234567894',active:true};globalThis.initialCatalog={categories:[category],products:[product]};return cat.save(0,initialCatalog)});assert.equal(master.revision,1);assert.equal(master.products[0].barcode,'4901234567894');await q.evaluate(async()=>{const {openCatalog}=await import('/pos-dev/catalog.mjs');globalThis.cat=await openCatalog({registerId:reg,name:'ogb-pos-development-catalog-test'})});assert.deepEqual(await q.evaluate(()=>cat.read()),master);await assert.rejects(()=>q.evaluate(v=>cat.save(0,v),{categories:master.categories,products:master.products}),/changed/);
const snapshotLine=await p.evaluate(async()=>{const {catalogLine}=await import('/pos-dev/catalog.mjs');return catalogLine(await cat.read(),initialCatalog.products[0].id)});assert.equal(snapshotLine.unitPrice,400);const updated=await p.evaluate(async()=>{const v=await cat.read();return cat.save(v.revision,{categories:v.categories,products:[{...v.products[0],unitPrice:450}]})});assert.equal(updated.products[0].unitPrice,450);assert.equal(snapshotLine.unitPrice,400);await assert.rejects(()=>p.evaluate(async()=>{const v=await cat.read();return cat.save(v.revision,{categories:v.categories,products:[]})}),/cannot be deleted/);await assert.rejects(()=>p.evaluate(async()=>{const v=await cat.read();return cat.save(v.revision,{categories:v.categories,products:[{...v.products[0],barcode:'4901234567890'}]})}),/check digit/);await assert.rejects(()=>p.evaluate(async()=>{const v=await cat.read();return cat.save(v.revision,{categories:v.categories,products:[...v.products,{...v.products[0],id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'}]})}),/Duplicate/);
const found=await p.evaluate(async()=>{const {searchCatalog}=await import('/pos-dev/catalog.mjs');return searchCatalog(await cat.read(),{query:'００１'})});assert.equal(found.length,1);await p.evaluate(async()=>{const v=await cat.read();return cat.save(v.revision,{categories:v.categories,products:[{...v.products[0],active:false}]})});assert.equal(await q.evaluate(async()=>{const {searchCatalog}=await import('/pos-dev/catalog.mjs');return searchCatalog(await cat.read()).length}),0);await assert.rejects(()=>q.evaluate(async()=>{const {catalogLine}=await import('/pos-dev/catalog.mjs');const v=await cat.read();return catalogLine(v,v.products[0].id)}),/not available/);await p.evaluate(()=>cat.close());await q.evaluate(()=>cat.close());console.log('PASS '+name+' catalog revision conflicts, price snapshot, unique SKU/JAN, invalid JAN, deactivation and search');
const integrated=await p.evaluate(()=>j.saveCatalog(0,initialCatalog));assert.equal(integrated.products.length,1);const full=await p.evaluate(()=>j.exportFullBackup());const fullContext=await b.newContext(),k=await fullContext.newPage();await k.goto(origin);await setup(k);const fullPlan=await k.evaluate(t=>j.previewFullRestore(t),full);assert.equal(fullPlan.products,1);assert.equal(fullPlan.journal.addedEntries,3);assert.equal(fullPlan.catalog,'empty');await k.evaluate(t=>j.restoreFullBackup(t,'restore-full-verified'),fullPlan.token);assert.equal(await k.evaluate(()=>j.exportFullBackup()),full);const repeat=await k.evaluate(t=>j.previewFullRestore(t),full);assert.equal(repeat.catalog,'identical');assert.equal(repeat.journal.kind,'identical');await k.evaluate(t=>j.restoreFullBackup(t,'restore-full-verified'),repeat.token);
const fullProtected=await p.evaluate(password=>j.exportFullBackup({password}),password);const protectedPlan=await k.evaluate(({text,password})=>j.previewFullRestore(text,{password}),{text:fullProtected,password});assert.equal(protectedPlan.catalog,'identical');await k.evaluate(t=>j.restoreFullBackup(t,'restore-full-verified'),protectedPlan.token);const oldPreview=await k.evaluate(t=>j.previewFullRestore(t),full);await k.evaluate(async()=>{const c=await j.readCatalog();return j.saveCatalog(c.revision,{categories:c.categories,products:[{...c.products[0],unitPrice:600}]})});await assert.rejects(()=>k.evaluate(t=>j.restoreFullBackup(t,'restore-full-verified'),oldPreview.token),/changed after preview/);await assert.rejects(()=>k.evaluate(t=>j.previewFullRestore(t),full),/catalog differs/);assert.equal((await k.evaluate(()=>j.readCatalog())).products[0].unitPrice,600);assert.equal((await k.evaluate(()=>j.listEntries())).length,3);await fullContext.close();
console.log('PASS '+name+' integrated full backup, encrypted full restore, catalog conflict and atomic journal preservation');
const uiContext=await b.newContext({viewport:{width:1100,height:800}}),u=await uiContext.newPage();await u.goto(origin+'/pos-dev/practice.html');await u.locator('#checkout').waitFor({state:'visible'});await u.locator('#master summary').click();await u.locator('#sample').click();await u.locator('[data-sku="D001"]').waitFor();await u.locator('#barcodeInput').fill('4901234567895');await u.locator('#barcodeInput').press('Enter');assert.match(await u.locator('#barcodeStatus').innerText(),/チェックデジット/);assert.equal(await u.locator('#total').innerText(),'0円');await u.locator('#barcodeInput').fill('4006381333931');await u.locator('#barcodeAdd').click();assert.match(await u.locator('#barcodeStatus').innerText(),/未登録/);assert.equal(await u.locator('#total').innerText(),'0円');await u.locator('#barcodeInput').fill('４９０１２３４５６７８９４');await u.locator('#barcodeInput').press('Enter');assert.equal(await u.locator('#total').innerText(),'400円');assert.equal(await u.locator('#barcodeInput').inputValue(),'');assert.equal(await u.evaluate(()=>document.activeElement.id),'barcodeInput');await u.locator('#barcodeInput').press('Enter');assert.equal(await u.locator('#total').innerText(),'400円');await u.locator('#barcodeInput').fill('4901234567894');await u.locator('#barcodeInput').press('Enter');assert.equal(await u.locator('#total').innerText(),'800円');await u.locator('[aria-label="コーヒー −"]').click();await u.locator('#barcodeInput').fill('12345670');await u.locator('#barcodeAdd').click();assert.equal(await u.locator('#total').innerText(),'940円');console.log('PASS '+name+' exact JAN/EAN scanning, invalid and unknown rejection, repeated scans, input focus and mixed rates');await u.locator('[data-cart-edit="0"] summary').click();await u.locator('[data-quantity="0"]').fill('2');await u.locator('[data-apply-quantity="0"]').click();assert.equal(await u.locator('#total').innerText(),'1,340円');await u.locator('[data-cart-edit="0"] summary').click();await u.locator('[data-quantity="0"]').fill('1');await u.locator('[data-apply-quantity="0"]').click();await u.locator('[data-cart-edit="0"] summary').click();await u.locator('[data-discount-percent="0"]').fill('10');await u.locator('[data-apply-percent="0"]').click();assert.equal(await u.locator('#total').innerText(),'900円');await u.locator('#basketDiscountPanel summary').click();await u.locator('#basketDiscountType').selectOption('yen');await u.locator('#basketDiscountValue').fill('100');u.once('dialog',d=>d.accept());await u.locator('#basketDiscountApply').click();assert.equal(await u.locator('#total').innerText(),'800円');assert.equal(await u.locator('#discountTotal').innerText(),'140円');u.once('dialog',d=>d.accept());await u.locator('#basketDiscountReset').click();assert.equal(await u.locator('#total').innerText(),'940円');await u.locator('#basketDiscountPanel summary').click();console.log('PASS '+name+' quantity input, line percent, basket discount and reset UI');await u.locator('#received').fill('1000');assert.equal(await u.locator('#change').innerText(),'60円');await u.locator('#prepare').click();await u.locator('#pending').waitFor({state:'visible'});assert.match(await u.locator('#pendingSummary').innerText(),/940円/);await u.reload();await u.locator('#pending').waitFor({state:'visible'});await u.locator('#confirmCash').click();await u.locator('#checkout').waitFor({state:'visible'});assert.match(await u.locator('#historyRows').innerText(),/940円/);assert.equal(await u.locator('#total').innerText(),'0円');await u.locator('#search').fill('Ｄ００１');assert.equal(await u.locator('#tiles button').count(),1);await u.locator('#search').fill('');await u.locator('#master summary').click();await u.locator('[data-edit-sku="D001"]').click();assert.equal(await u.locator('#sku').inputValue(),'D001');await u.locator('#price').fill('500');u.once('dialog',d=>d.accept());await u.locator('#saveProduct').click();await u.waitForFunction(()=>document.querySelector('[data-sku="D001"]').textContent.includes('500円'));await u.locator('[data-sku="D001"]').click();await u.locator('[data-cart-edit="0"] summary').click();await u.locator('[data-discount="0"]').fill('50');await u.locator('[data-apply-discount="0"]').click();assert.equal(await u.locator('#total').innerText(),'450円');await u.locator('#exactCash').click();await u.locator('#prepare').click();await u.locator('#pending').waitFor({state:'visible'});await u.locator('#confirmCash').click();await u.locator('#checkout').waitFor({state:'visible'});await u.locator('#historyNumber').fill('1');await u.locator('#historySearch').click();await u.waitForFunction(()=>document.querySelector('#historyInfo').textContent==='1件表示');await u.locator('[data-sequence="1"]').click();await u.locator('#transactionDetail').waitFor({state:'visible'});assert.match(await u.locator('#transactionLines').innerText(),/940円/);await u.locator('#returnReason').selectOption('customer-return');u.once('dialog',d=>d.accept());await u.locator('#startReturn').click();await u.locator('#pending').waitFor({state:'visible'});assert.match(await u.locator('#pendingSummary').innerText(),/940円/);await u.reload();await u.locator('#pending').waitFor({state:'visible'});await u.locator('#confirmCash').click();await u.locator('#checkout').waitFor({state:'visible'});await u.locator('[data-sequence="1"]').click();await u.waitForFunction(()=>document.querySelector('#transactionLines').textContent.includes('全額取消済み'));assert.equal(await u.locator('#startReturn').isDisabled(),true);await u.locator('#historyKind').selectOption('reversal');await u.locator('#historyNumber').fill('');await u.locator('#historySearch').click();await u.waitForFunction(()=>document.querySelector('#historyInfo').textContent==='1件表示');assert.match(await u.locator('#historyRows').innerText(),/全額取消 940円/);await u.locator('#master summary').click();u.once('dialog',d=>d.accept());await u.locator('[data-toggle-sku="D001"]').click();await u.waitForFunction(()=>!document.querySelector('[data-sku="D001"]'));await u.locator('#barcodeInput').fill('4901234567894');await u.locator('#barcodeInput').press('Enter');assert.match(await u.locator('#barcodeStatus').innerText(),/販売停止/);assert.equal(await u.locator('#total').innerText(),'0円');await u.locator('#historyReset').click();await u.locator('[data-sequence="2"]').click();await u.locator('#receiptPreview').click();await u.locator('#receipt').waitFor({state:'visible'});assert.match(await u.locator('#receiptLines').innerText(),/450円/);assert.match(await u.locator('#receipt').innerText(),/練習用・無効/);await u.locator('#receiptSwitch').click();assert.equal(await u.locator('#receiptTitle').innerText(),'練習領収書');await u.locator('#receiptClose').click();await u.locator('#cashPanel summary').click();await u.locator('#openingCash').fill('10000');u.once('dialog',d=>d.accept());await u.locator('#openDay').click();await u.waitForFunction(()=>document.querySelector('#cashTotals').textContent.includes('10,450円'));await u.locator('#movementKind').selectOption('out');await u.locator('#movementAmount').fill('100');await u.locator('#movementReason').fill('練習出金');await u.locator('#prepareMovement').click();await u.locator('#movementPending').waitFor({state:'visible'});await u.reload();await u.locator('#cashPanel summary').click();await u.locator('#movementPending').waitFor({state:'visible'});await u.locator('#confirmMovement').click();await u.waitForFunction(()=>document.querySelector('#cashTotals').textContent.includes('10,350円'));await u.locator('#actualCash').fill('10300');u.once('dialog',d=>d.accept());await u.locator('#closeDay').click();await u.waitForFunction(()=>document.querySelector('#cashDayStatus').textContent.includes('締め済み'));assert.match(await u.locator('#cashTotals').innerText(),/過不足 -50円/);await u.locator('#backupPanel').waitFor({state:'visible'});assert.equal(await u.locator('#periodSave').isDisabled(),true);const periodBackupDownload=u.waitForEvent('download');await u.locator('#saveBackup').click();const periodBackup=await fs.readFile(await (await periodBackupDownload).path());await u.locator('#verifyFile').setInputFiles({name:'full.json',mimeType:'application/json',buffer:periodBackup});await u.locator('#verifyBackup').click();await u.waitForFunction(()=>document.querySelector('#verifyStatus').textContent.includes('完全一致を確認'));await u.locator('#backupAdvanced > summary').click();const sealedDownload=u.waitForEvent('download');await u.locator('#periodSave').click();const sealedFile=await sealedDownload;await u.locator('#periodFiles').setInputFiles({name:sealedFile.suggestedFilename(),mimeType:'application/json',buffer:await fs.readFile(await sealedFile.path())});await u.locator('#periodTransition').click();await u.waitForFunction(()=>document.querySelector('#periodStatus').textContent.includes('切替条件の照合完了'));assert.match(await u.locator('#periodStatus').innerText(),/次の取引番号 4/);u.once('dialog',d=>d.accept());await u.locator('#periodRecord').click();await u.waitForFunction(()=>document.querySelector('#periodHeadStatus').textContent.includes('確定期間境界：1期間'));await u.reload();await u.locator('#checkout').waitFor({state:'visible'});await u.locator('#cashPanel summary').click();assert.match(await u.locator('#periodHeadStatus').textContent(),/次の取引番号 4/);assert.match(await u.locator('#cashDayStatus').innerText(),/締め済み/);console.log('PASS '+name+' closed period UI, verified backup gate and non-destructive transition preview');await u.locator('[data-sku="F001"]').click();await u.locator('#exactCash').click();await u.locator('#prepare').click();await u.waitForFunction(()=>document.querySelector('#status').textContent.includes('already closed'));assert.equal(await u.locator('#pending').isVisible(),false);u.once('dialog',d=>d.accept());await u.locator('#clearCart').click();await u.locator('#transferPanel summary').click();for(const id of ['transferImportSection','transferExportSection','transferLabFiles','transferReportFiles','transferTaxFiles','transferLedgerFiles'])assert.equal(await u.locator('#'+id).isVisible(),true);assert.equal(await u.locator('#transferPanel [data-export]').count(),9);for(const button of await u.locator('#transferPanel [data-export]').all())assert.equal(await button.isDisabled(),true);await u.locator('#previewTransfer').click();await u.waitForFunction(()=>document.querySelector('#transferStatus').textContent.includes('差引 450円'));assert.equal(await u.locator('#transferLabFiles [data-export="packet"]').isEnabled(),true);const originalTransferFrom=await u.locator('#transferFrom').inputValue();await u.locator('#transferFrom').fill('2000-01-01');await u.waitForFunction(()=>[...document.querySelectorAll('#transferPanel [data-export]')].every(b=>b.disabled));await u.locator('#transferFrom').fill(originalTransferFrom);await u.locator('#previewTransfer').click();await u.waitForFunction(()=>document.querySelector('#transferStatus').textContent.includes('差引 450円'));console.log('PASS '+name+' destination-specific transfer groups and date change invalidation');const dl=u.waitForEvent('download');await u.locator('[data-export="ledger"]').click();const downloaded=await dl;assert.match(await fs.readFile(await downloaded.path(),'utf8'),/"現金","450","OGB POS 練習/);await u.locator('#productCsv').setInputFiles({name:'products.csv',mimeType:'text/csv',buffer:Buffer.from('SKU,商品名,仕入単価,販売価格,出品先,出品状況\nP001,練習商品,100,300,店舗,出品中')});await u.locator('#importTax').selectOption('10');await u.locator('#importPriceConfirmed').check();await u.locator('#importActive').check();await u.locator('#previewProducts').click();await u.waitForFunction(()=>document.querySelector('#productImportStatus').textContent.includes('1商品'));u.once('dialog',d=>d.accept());await u.locator('#applyProducts').click();await u.locator('[data-sku="P001"]').waitFor();await u.locator('#previewTransfer').click();await u.waitForFunction(()=>document.querySelector('#transferStatus').textContent.includes('差引 450円'));const jsonDownload=u.waitForEvent('download');await u.locator('[data-export="packet"]').click();const packet=await fs.readFile(await (await jsonDownload).path(),'utf8');const receiverPage=await uiContext.newPage();await receiverPage.goto(origin+'/receiver-test');await receiverPage.locator('#posPracticeReceive summary').click();await receiverPage.locator('#posReceiveFile').setInputFiles({name:'closed.json',mimeType:'application/json',buffer:Buffer.from(packet)});await receiverPage.locator('#posReceivePreview').click();await receiverPage.waitForFunction(()=>document.querySelector('#posReceiveStatus').textContent.includes('新規 1日'));receiverPage.once('dialog',d=>d.accept());await receiverPage.locator('#posReceiveApply').click();await receiverPage.waitForFunction(()=>document.querySelector('#posReceiveSummary').textContent.includes('純売上 450円'));await receiverPage.locator('#posReceivePreview').click();await receiverPage.waitForFunction(()=>document.querySelector('#posReceiveStatus').textContent.includes('同一記録 1日'));receiverPage.once('dialog',d=>d.accept());await receiverPage.locator('#posReceiveApply').click();await receiverPage.waitForFunction(()=>document.querySelector('#posReceiveStatus').textContent.includes('追加 0日'));assert.equal(await receiverPage.locator('#posReceiveRows tr').count(),1);await receiverPage.reload();await receiverPage.locator('#posPracticeReceive summary').click();await receiverPage.waitForFunction(()=>document.querySelector('#posReceiveSummary').textContent.includes('純売上 450円'));assert.equal(await receiverPage.evaluate(()=>localStorage.getItem('ogb-daily-sales-ledger-v1')),null);
await receiverPage.evaluate(async packet=>{const m=await import('/tools/assets/pos-practice-receiver.mjs'),v=await m.decode(packet),old=v.days[0],newDate=old.date==="2026-12-31"?"2027-01-01":new Date(Date.parse(old.date+"T00:00:00Z")+86400000).toISOString().slice(0,10),sale=old.transactions.find(t=>t.kind==="sale"&&!old.transactions.some(x=>x.originalId===t.id)),amount=sale.amount,rev={id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",sequence:999,kind:"reversal",originalId:sale.id,amount},d={date:newDate,opening:1000,cashIn:0,cashOut:0,actual:1000-amount,expected:1000-amount,difference:0,sales:0,refunds:amount,net:-amount,transactions:[rev]},p={...v,days:[d]},merged=m.merge(v,p);if(merged.added!==1||merged.value.days[1].net!==-amount)throw Error("negative sales failed");let refused=false;try{m.merge(v,{...v,days:[{...old,actual:old.actual+1,difference:old.difference+1}]})}catch{refused=true}if(!refused)throw Error("conflicting day accepted");const bad=JSON.parse(packet);bad.payload.days[0].net++;let rejected=false;try{await m.decode(JSON.stringify(bad))}catch{rejected=true}if(!rejected)throw Error("tampering accepted")},packet);const stockDownload=u.waitForEvent('download');await u.locator('[data-export="stockPacket"]').click();const stockPacket=await fs.readFile(await (await stockDownload).path(),'utf8');const stockPage=await uiContext.newPage();await stockPage.goto(origin+'/inventory-test');await stockPage.locator('#posStockPractice summary').click();await stockPage.locator('#posStockFile').setInputFiles({name:'stock.json',mimeType:'application/json',buffer:Buffer.from(stockPacket)});await stockPage.locator('#posStockPreview').click();await stockPage.waitForFunction(()=>document.querySelector('#posStockStatus').textContent.includes('新規 1日'));stockPage.once('dialog',d=>d.accept());await stockPage.locator('#posStockApply').click();await stockPage.waitForFunction(()=>document.querySelector('#posStockRows').textContent.includes('D001'));const stockDate=JSON.parse(stockPacket).payload.days[0].date;await stockPage.locator('#posStockSku').fill('D001');await stockPage.locator('#posStockDate').fill(stockDate);await stockPage.locator('#posStockQty').fill('10');stockPage.once('dialog',d=>d.accept());await stockPage.locator('#posStockOpening').click();await stockPage.waitForFunction(()=>[...document.querySelectorAll('#posStockRows tr')].some(r=>r.cells[0].textContent==='D001'&&r.cells[6].textContent==='8'));const returnRow=stockPage.locator('#posStockReturns p').filter({hasText:'D001'});stockPage.once('dialog',d=>d.accept());await returnRow.getByRole('button',{name:'再入庫',exact:true}).click();await stockPage.waitForFunction(()=>[...document.querySelectorAll('#posStockRows tr')].some(r=>r.cells[0].textContent==='D001'&&r.cells[6].textContent==='9'));await stockPage.locator('#posStockPreview').click();await stockPage.waitForFunction(()=>document.querySelector('#posStockStatus').textContent.includes('重複 1日'));stockPage.once('dialog',d=>d.accept());await stockPage.locator('#posStockApply').click();await stockPage.waitForFunction(()=>document.querySelector('#posStockStatus').textContent.includes('追加 0日'));assert.equal(await stockPage.evaluate(()=>localStorage.getItem('ogb-csv-grid-draft-v1:/tools/inventory-movement/')),null);await stockPage.reload();await stockPage.locator('#posStockPractice summary').click();await stockPage.waitForFunction(()=>[...document.querySelectorAll('#posStockRows tr')].some(r=>r.cells[0].textContent==='D001'&&r.cells[6].textContent==='9'));console.log('PASS '+name+' inventory packet, opening stock, explicit return decision, duplicate import and isolated persistence');
await uiContext.close();console.log('PASS '+name+' closed-day JSON receipt, duplicate import, isolated storage, negative net and conflict rejection');

const cashDate='2026-12-02';await p.evaluate(date=>j.openDay(date,10000,'opening-cash-verified'),cashDate);const beforeCash=await p.evaluate(()=>j.readCash());assert.equal(beforeCash.totals.expected,10216);const movement=await p.evaluate(date=>({id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',date,kind:'out',amount:100,reason:'test',createdAt:new Date().toISOString()}),cashDate);await p.evaluate(m=>j.prepareCashMovement(m),movement);await assert.rejects(()=>q.evaluate(()=>j.prepareSale(sale('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'))),/Cash movement pending/);await assert.rejects(()=>q.evaluate(({date,totals})=>j.closeDay(date,10116,totals,'closing-cash-verified'),{date:cashDate,totals:beforeCash.totals}),/Cash movement pending/);await p.evaluate(key=>j.confirmCashMovement(key,'cash-movement-verified'),movement.id);const afterCash=await p.evaluate(()=>j.readCash());assert.equal(afterCash.totals.expected,10116);await assert.rejects(()=>q.evaluate(({date,totals})=>j.closeDay(date,10100,totals,'closing-cash-verified'),{date:cashDate,totals:beforeCash.totals}),/changed/);await p.evaluate(({date,totals})=>j.closeDay(date,10100,totals,'closing-cash-verified'),{date:cashDate,totals:afterCash.totals});assert.equal((await p.evaluate(()=>j.readCash())).book.days[0].close.difference,-16);const cashBackup=await p.evaluate(()=>j.exportFullBackup());const cashContext=await b.newContext(),cashPage=await cashContext.newPage();await cashPage.goto(origin);await setup(cashPage);const cashPlan=await cashPage.evaluate(t=>j.previewFullRestore(t),cashBackup);assert.equal(cashPlan.cashbook,'empty');await cashPage.evaluate(t=>j.restoreFullBackup(t,'restore-full-verified'),cashPlan.token);assert.equal(await cashPage.evaluate(()=>j.exportFullBackup()),cashBackup);await assert.rejects(()=>cashPage.evaluate(()=>j.prepareSale(sale('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'))),/already closed/);await cashContext.close();console.log('PASS '+name+' cash close full backup, pending interlock, stale close totals and immutable closed day');
const report=await p.evaluate(async date=>{const {buildTransfer}=await import('/pos-dev/transfer.mjs');return buildTransfer(await j.readFull(),date,date)},cashDate);const fiscal=await p.evaluate(async()=>{const {fiscalReport}=await import('/pos-dev/transfer.mjs'),{makeCashSale,makeCashReversal}=await import('/pos-dev/core.mjs'),{emptyCatalog}=await import('/pos-dev/catalog.mjs'),{emptyCashBook}=await import('/pos-dev/cashbook.mjs');const registerId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',sale=makeCashSale({id:crypto.randomUUID(),registerId,businessDate:'2026-03-31',createdAt:'2026-03-31T03:00:00.000Z',lines:[{sku:'A',name:'商品',unitPrice:100,quantity:1,rate:10,discount:0}],received:100}),rev=makeCashReversal({id:crypto.randomUUID(),registerId,businessDate:'2026-04-01',createdAt:'2026-04-01T03:00:00.000Z',reason:'customer-return'},sale),v={version:2,journal:{version:1,registerId,nextSequence:3,pending:null,entries:[{sequence:1,event:sale},{sequence:2,event:rev}],abandoned:[]},catalog:emptyCatalog(registerId),cashbook:emptyCashBook(registerId)};return {prev:fiscalReport(v,2025,4),next:fiscalReport(v,2026,4)}});assert.equal(fiscal.prev.total.net,100);assert.equal(fiscal.next.total.net,-100);assert.equal(fiscal.next.total.refundCount,1);assert.equal(fiscal.next.total.unmanagedDays,1);console.log('PASS '+name+' cross-fiscal-year refund and unmanaged-day warning');assert.equal(report.net,216);assert.equal(report.ledger[1][2],216);assert.equal(report.stock.filter(r=>r[2]==='返品・再入庫要確認').length,1);assert.equal(report.items.filter(r=>r[5]===-2).length,1);await assert.rejects(()=>p.evaluate(async()=>{const {planProductImport,parseProductCsv}=await import('/pos-dev/transfer.mjs');const c=await j.readCatalog(),rows=parseProductCsv('SKU,商品名,仕入単価,販売価格,出品先,出品状況\n001,重複,0,100,店舗,出品中');return planProductImport(c,rows,{categoryId:c.categories[0].id,rate:10,active:true,priceConfirmed:true})}),/重複/);console.log('PASS '+name+' closed-period transfer, signed refund detail, inventory review and duplicate SKU refusal');
const offlineContext=await b.newContext({viewport:{width:1100,height:800}}),off=await offlineContext.newPage();await off.goto(origin+'/pos-dev/practice.html');await off.locator('#checkout').waitFor({state:'visible'});await off.locator('#master summary').click();await off.locator('#sample').click();await off.locator('[data-sku="D001"]').waitFor();await off.locator('#offlinePanel summary').click();await off.locator('#offlineInstall').click();await off.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('オフライン準備完了'),{},{timeout:30000});assert.equal(await off.locator('#networkNotice').isHidden(),true);for(const id of ['offlinePrepareTitle','offlineConnectionTitle','offlineRepairTitle','offlineDeviceTitle'])assert.equal(await off.locator('#'+id).isVisible(),true);await offlineContext.setOffline(true);await off.reload();await off.locator('#checkout').waitFor({state:'visible'});await off.locator('#networkNotice').waitFor({state:'visible'});assert.match(await off.locator('#networkNotice').innerText(),/再読み込み・データ復元をしない/);await off.locator('[data-sku="D001"]').click();await off.locator('#exactCash').click();await off.locator('#prepare').click();await off.locator('#pending').waitFor({state:'visible'});await off.reload();await off.locator('#pending').waitFor({state:'visible'});assert.equal(await off.locator('#networkNotice').isVisible(),true);assert.equal(await off.locator('#checkout').isHidden(),true);await off.locator('#confirmCash').click();await off.locator('#checkout').waitFor({state:'visible'});assert.match(await off.locator('#historyRows').innerText(),/400円/);await offlineContext.setOffline(false);await off.reload();await off.locator('#checkout').waitFor({state:'visible'});assert.equal(await off.locator('#networkNotice').isHidden(),true);assert.match(await off.locator('#historyRows').innerText(),/400円/);console.log('PASS '+name+' offline notice, pending transaction protection and reconnect without duplicate sale');await off.locator('#offlinePanel summary').click();await off.locator('#offlineCheck').click();await off.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('準備完了'));await off.evaluate(async()=>{const name=(await caches.keys()).find(n=>n.startsWith('ogb-pos-practice-static-'));const c=await caches.open(name);await c.delete(new URL('core.mjs',location.href).href)});await off.locator('#offlineCheck').click();await off.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('キャッシュ不足'));await off.locator('#offlineRepair').click();await off.waitForFunction(()=>document.querySelector('#offlineStatus').textContent.includes('準備完了'));await off.locator('#backupPanel > summary').click();const download=off.waitForEvent('download');await off.locator('#saveBackup').click();const saved=await fs.readFile(await (await download).path(),'utf8');await off.locator('#backupAdvanced > summary').click();await off.locator('#archiveCreate').click();await off.waitForFunction(()=>document.querySelector('#archiveStatus').textContent.includes('2ファイル作成'));const archiveInputs=[];for(const b of await off.locator('#archiveDownloads button').all()){const dl=off.waitForEvent('download');await b.click();const f=await dl;archiveInputs.push({name:f.suggestedFilename(),mimeType:'application/json',buffer:await fs.readFile(await f.path())})}await off.locator('#archiveFiles').setInputFiles(archiveInputs.slice(1));await off.locator('#archiveVerify').click();await off.waitForFunction(()=>document.querySelector('#archiveStatus').textContent.includes('検証できません'));assert.equal(await off.locator('#archiveJoin').isDisabled(),true);await off.locator('#archiveFiles').setInputFiles(archiveInputs.reverse());await off.locator('#archiveVerify').click();await off.waitForFunction(()=>document.querySelector('#archiveStatus').textContent.includes('現在の全記録と一致'));const joined=off.waitForEvent('download');await off.locator('#archiveJoin').click();assert.equal(await fs.readFile(await (await joined).path(),'utf8'),saved);console.log('PASS '+name+' split archive UI, missing index rejection, arbitrary file order and verified join');await off.locator('#verifyFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(saved)});await off.locator('#verifyBackup').click();await off.waitForFunction(()=>document.querySelector('#verifyStatus').textContent.includes('完全一致を確認'));await off.locator('#fiscalPanel summary').click();await off.locator('#fiscalCurrent').click();await off.waitForFunction(()=>document.querySelector('#fiscalStatus').textContent.includes('400円'));const beforeFiscal=await off.locator('#fiscalRows').innerText();await off.locator('#fiscalFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(saved)});await off.locator('#fiscalArchive').click();await off.waitForFunction(()=>document.querySelector('#fiscalStatus').textContent.includes('過去バックアップ'));assert.equal(await off.locator('#fiscalRows').innerText(),beforeFiscal);const fcsv=off.waitForEvent('download');await off.locator('#fiscalExport').click();assert.match(await fs.readFile(await (await fcsv).path(),'utf8'),/年度計/);assert.match(await off.locator('#historyRows').innerText(),/400円/);console.log('PASS '+name+' saved-backup verification, fiscal report, read-only archive and CSV');await off.locator('#restoreFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(saved)});await off.locator('#previewBackup').click();await off.waitForFunction(()=>document.querySelector('#backupStatus').textContent.includes('追加取引 0件'));off.once('dialog',d=>d.accept());await off.locator('#applyBackup').click();await off.waitForFunction(()=>document.querySelector('#backupStatus').textContent.includes('復元完了'));await off.close();const erase=await offlineContext.newPage();await erase.goto(origin);await erase.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase('ogb-pos-development-practice-v1');r.onsuccess=resolve;r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('blocked'))}));await erase.goto(origin+'/pos-dev/practice.html');await erase.waitForFunction(()=>document.querySelector('#status').textContent.includes('database missing'));assert.equal(await erase.locator('#checkout').isVisible(),false);await erase.locator('#backupPanel > summary').click();await erase.locator('#restoreFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(saved)});await erase.locator('#previewBackup').click();await erase.waitForFunction(()=>document.querySelector('#backupStatus').textContent.includes('消失復旧用'));erase.once('dialog',d=>d.accept());await erase.locator('#applyBackup').click();await erase.locator('#checkout').waitFor({state:'visible'});assert.match(await erase.locator('#historyRows').innerText(),/400円/);await offlineContext.close();console.log('PASS '+name+' offline cache integrity and repair, backup UI, missing DB lock and explicit recovery');
const fault=await p.evaluate(async()=>{const {openJournal}=await import('/pos-dev/journal.mjs'),name='ogb-pos-development-fault-test',j=await openJournal({registerId:reg,name}),input=sale(a);await j.prepareSale(input);const db=await new Promise((resolve,reject)=>{const req=indexedDB.open(name,5);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});await new Promise((resolve,reject)=>{const tx=db.transaction('events','readwrite'),s=tx.objectStore('events');s.add({sequence:1,event:{id:b}});tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});let rejected=false;try{await j.confirmCash(a,'cash-exchange-verified')}catch{rejected=true}const state=await j.recover();await new Promise((resolve,reject)=>{const tx=db.transaction('events','readwrite');tx.objectStore('events').delete(b);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});db.close();const committed=await j.confirmCash(a,'cash-exchange-verified');j.close();return {rejected,pending:state.pending?.id,sequence:committed.entry.sequence}});assert.equal(fault.rejected,true);assert.equal(fault.pending,'11111111-1111-4111-8111-111111111111');assert.equal(fault.sequence,1);console.log('PASS '+name+' failed atomic commit preserves pending and retry sequence');
const capResult=await p.evaluate(async()=>{const {openJournal}=await import('/pos-dev/journal.mjs'),name='ogb-pos-development-capacity-small',registerId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',db=await openJournal({registerId,name,byteBudget:12000});const initial=await db.readCapacity();let count=0,refused=false;for(let i=0;i<100;i++){const input={id:crypto.randomUUID(),registerId,businessDate:'2026-12-01',createdAt:'2026-12-01T03:00:00.000Z',lines:[{sku:'A',name:'商品'.repeat(90),unitPrice:100,quantity:1,rate:10,discount:0}],received:100};try{await db.prepareSale(input)}catch(e){if(!e.message.includes('byte capacity reached'))throw e;refused=true;break}if(i===0)await db.abandon(input.id,'no-cash-moved');else{await db.confirmCash(input.id,'cash-exchange-verified');count++}}const end=await db.readCapacity(),audit=await db.auditJournal(),pending=(await db.recover()).pending;const data=await db.exportFullBackup();db.close();const reopen=await openJournal({registerId,name,byteBudget:12000,allowCreate:false});const reopened=await reopen.readCapacity();reopen.close();const restored=await openJournal({registerId,name:name+'-restored',byteBudget:12000});const preview=await restored.previewFullRestore(data);await restored.restoreFullBackup(preview.token,'restore-full-verified');const restoredCap=await restored.readCapacity();await restored.auditJournal();restored.close();return {initial,end,audit,count,refused,pending,reopened,restoredCap}});assert.equal(capResult.refused,true);assert.equal(capResult.pending,null);assert.ok(capResult.count>0);assert.equal(capResult.end.entries,capResult.count);assert.equal(capResult.end.abandoned,1);assert.ok(capResult.end.bytes<=capResult.end.byteLimit);assert.deepEqual(capResult.end,capResult.reopened);assert.deepEqual(capResult.end,capResult.restoredCap);console.log('PASS '+name+' byte budget refusal before cash, atomic capacity metadata, abandoned accounting and restore');
const archiveResult=await p.evaluate(async()=>{const {encodePartitioned,decodePartitioned,decodeFull}=await import('/pos-dev/full-backup.mjs'),source=await j.readFull(),packed=await encodePartitioned(source,{maxRows:1}),texts=packed.files.map(f=>f.text),reordered=texts.slice().reverse(),same=JSON.stringify(await decodePartitioned(reordered))===JSON.stringify(source);let rejected=0;const foreign=await encodePartitioned(source,{maxRows:1});const tampered=JSON.parse(texts[1]);tampered.rows[0].event.createdAt='2026-01-01T00:00:00.000Z';for(const invalid of [texts.slice(1),texts.slice(0,-1),[...texts,texts[1]],[texts[0],foreign.files[1].text,...texts.slice(2)],[texts[0],JSON.stringify(tampered),...texts.slice(2)]]){try{await decodePartitioned(invalid)}catch{rejected++}}const password='partition-test-123',encrypted=await encodePartitioned(source,{password,maxRows:1});const encryptedSame=JSON.stringify(await decodePartitioned(encrypted.files.map(f=>f.text),password))===JSON.stringify(source);let wrong=false;try{await decodePartitioned(encrypted.files.map(f=>f.text),'incorrect-password')}catch{wrong=true}return {same,rejected,encryptedSame,wrong,parts:texts.length,refunds:source.journal.entries.filter(x=>x.event.kind==='reversal').length}});assert.equal(archiveResult.same,true);assert.equal(archiveResult.rejected,5);assert.equal(archiveResult.encryptedSame,true);assert.equal(archiveResult.wrong,true);assert.ok(archiveResult.parts>2);assert.ok(archiveResult.refunds>0);console.log('PASS '+name+' partition integrity, cross-part reversal, missing/duplicate/mixed/tampered files, password protection');const periodResult=await p.evaluate(async()=>{const {openJournal}=await import('/pos-dev/journal.mjs'),{sealFromFull,readSealedPeriods,appendSealedPeriod,previewPeriodTransition}=await import('/pos-dev/full-backup.mjs');const registerId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',db=await openJournal({registerId,name:'ogb-pos-development-period-test'}),date1='2026-12-31',date2='2027-01-01',firstId=crypto.randomUUID();await db.openDay(date1,1000,'opening-cash-verified');await db.prepareSale({id:firstId,registerId,businessDate:date1,createdAt:'2026-12-31T03:00:00.000Z',lines:[{sku:'A',name:'商品',unitPrice:100,quantity:1,rate:10,discount:0}],received:100});await db.confirmCash(firstId,'cash-exchange-verified');let refusedOpen=false;try{await sealFromFull([],await db.readFull())}catch{refusedOpen=true}let state=await db.readCash();await db.closeDay(date1,state.totals.expected,state.totals,'closing-cash-verified');const first=await sealFromFull([],await db.readFull()),firstPreview=await db.previewPeriodBoundary([first.text]);let invalidConfirm=false;try{await db.recordPeriodBoundary(firstPreview.token,'wrong')}catch{invalidConfirm=true}const firstHead=await db.recordPeriodBoundary(firstPreview.token,'period-boundary-verified');const peer=await openJournal({registerId,name:'ogb-pos-development-period-test',allowCreate:false});const peerHead=await peer.readPeriodHead();const stale=await peer.previewPeriodBoundary([first.text]);await db.openDay(date2,1000,'opening-cash-verified');let staleRejected=false;try{await peer.recordPeriodBoundary(stale.token,'period-boundary-verified')}catch{staleRejected=true}peer.close();const returnId=crypto.randomUUID();await db.prepareReversal({id:returnId,registerId,businessDate:date2,createdAt:'2027-01-01T03:00:00.000Z',reason:'customer-return'},firstId);await db.confirmCash(returnId,'cash-exchange-verified');state=await db.readCash();await db.closeDay(date2,state.totals.expected,state.totals,'closing-cash-verified');const current=await db.readFull(),second=await sealFromFull([first.text],current),summary=await readSealedPeriods([second.text,first.text]);const secondPreview=await db.previewPeriodBoundary([first.text,second.text]),secondHead=await db.recordPeriodBoundary(secondPreview.token,"period-boundary-verified");let rollbackRejected=false;try{await db.previewPeriodBoundary([first.text])}catch{rollbackRejected=true}const head={registerId,number:2,nextSequence:3,lastHash:second.checksum},preview=await previewPeriodTransition([second.text,first.text],current,{expected:head});let rejected=0;try{await readSealedPeriods([first.text],undefined,head)}catch{rejected++}try{await previewPeriodTransition([first.text],current)}catch{rejected++}for(const texts of [[second.text],[first.text,first.text]]){try{await readSealedPeriods(texts)}catch{rejected++}}const invalid={...second.payload,previousHash:'0'.repeat(64)};try{await appendSealedPeriod([first.text],invalid)}catch{rejected++}const bad={...current,journal:{...current.journal,entries:current.journal.entries.map((row,i)=>i?row:{...row,event:{...row.event,createdAt:'2026-12-31T02:00:00.000Z'}})}};try{await sealFromFull([first.text],bad)}catch{rejected++}const duplicate={...second.payload,number:3,previousHash:second.checksum,startDate:'2027-01-02',endDate:'2027-01-02',firstSequence:3,nextSequence:4,entries:[{sequence:3,event:{...second.payload.entries[0].event,id:crypto.randomUUID(),businessDate:'2027-01-02',createdAt:'2027-01-02T03:00:00.000Z'}}]};try{await appendSealedPeriod([first.text,second.text],duplicate)}catch{rejected++}const unchanged=JSON.stringify(current)===JSON.stringify(await db.readFull());db.close();return {refusedOpen,summary,preview,rejected,unchanged,invalidConfirm,staleRejected,rollbackRejected,firstHead,peerHead,secondHead}});assert.equal(periodResult.refusedOpen,true);assert.equal(periodResult.invalidConfirm,true);assert.equal(periodResult.staleRejected,true);assert.equal(periodResult.rollbackRejected,true);assert.deepEqual(periodResult.firstHead,periodResult.peerHead);assert.equal(periodResult.secondHead.number,2);assert.equal(periodResult.secondHead.nextSequence,3);assert.equal(periodResult.summary.periods.length,2);assert.equal(periodResult.summary.nextSequence,3);assert.equal(periodResult.summary.reversals,1);assert.equal(periodResult.rejected,7);assert.equal(periodResult.preview.nextSequence,3);assert.equal(periodResult.preview.firstAllowedDate,"2027-01-02");assert.equal(periodResult.unchanged,true);console.log('PASS '+name+' sealed period chain, cross-year refund, cumulative prefix verification, missing/duplicate/mixed history refusal and no live mutation');const rolling=await p.evaluate(async()=>{const {openJournal}=await import('/pos-dev/journal.mjs'),{sealFromFull}=await import('/pos-dev/full-backup.mjs'),registerId='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',name='ogb-pos-development-rollover-test',opts={registerId,name,experimentalRollover:true,entryBudget:3},db=await openJournal(opts),legacy=await openJournal({registerId,name,allowCreate:false}),date1='2026-12-31',date2='2027-01-01',lines=[{sku:'A',name:'商品',unitPrice:100,quantity:1,rate:10,discount:0}];const ids=[];await db.openDay(date1,1000,'opening-cash-verified');for(let i=0;i<3;i++){const id=crypto.randomUUID();ids.push(id);await db.prepareSale({id,registerId,businessDate:date1,createdAt:'2026-12-31T03:00:00.000Z',lines,received:100});await db.confirmCash(id,'cash-exchange-verified')}let capRefused=false;try{await db.prepareSale({id:crypto.randomUUID(),registerId,businessDate:date1,createdAt:'2026-12-31T03:00:00.000Z',lines,received:100})}catch(e){capRefused=e.message.includes('capacity reached')}let state=await db.readCash();await db.closeDay(date1,state.totals.expected,state.totals,'closing-cash-verified');const old=await db.readFull(),sealed=await sealFromFull([],old),preview=await db.previewPeriodBoundary([sealed.text]);let wrong=false;try{await db.activateNextPeriod(preview.token,'wrong')}catch{wrong=true}const switched=await db.activateNextPeriod(preview.token,'experimental-rollover-verified');let legacyRefused=false;try{await legacy.readCash()}catch(e){legacyRefused=e.message.includes('legacy access stopped')}legacy.close();let noDay=false;try{await db.prepareSale({id:crypto.randomUUID(),registerId,businessDate:date2,createdAt:'2027-01-01T03:00:00.000Z',lines,received:100})}catch(e){noDay=e.message.includes('Open new period')}const empty=await db.readCapacity();await db.openDay(date2,1000,'opening-cash-verified');const refundId=crypto.randomUUID();await db.prepareReversal({id:refundId,registerId,businessDate:date2,createdAt:'2027-01-01T03:00:00.000Z',reason:'customer-return'},ids[0]);const refund=await db.confirmCash(refundId,'cash-exchange-verified');let duplicate=false;try{await db.prepareReversal({id:crypto.randomUUID(),registerId,businessDate:date2,createdAt:'2027-01-01T03:00:00.000Z',reason:'customer-return'},ids[0])}catch(e){duplicate=e.message.includes('already reversed')}const id=crypto.randomUUID();await db.prepareSale({id,registerId,businessDate:date2,createdAt:'2027-01-01T03:00:00.000Z',lines,received:100});const sale=await db.confirmCash(id,'cash-exchange-verified');state=await db.readCash();await db.closeDay(date2,state.totals.expected,state.totals,'closing-cash-verified');const active=await db.readActiveSnapshot(),archive=await db.readRolloverArchive(),history=await db.listEntries();const unchanged=JSON.stringify(history.slice(0,3))===JSON.stringify(old.journal.entries)&&JSON.stringify(archive.cashbook)===JSON.stringify(old.cashbook);let fullRefused=false;try{await db.exportFullBackup()}catch(e){fullRefused=e.message.includes('Cumulative backup disabled')}const rollingText=await db.exportRollingBackup([sealed.text],{password:'rolling-backup-123'}),restored=await openJournal({...opts,name:name+'-restored'});let missing=false,badPassword=false,wrongConfirm=false,occupied=false;try{await restored.previewRollingRestore([],rollingText,{password:'rolling-backup-123'})}catch{missing=true}try{await restored.previewRollingRestore([sealed.text],rollingText,{password:'incorrect-password'})}catch{badPassword=true}const restorePlan=await restored.previewRollingRestore([sealed.text],rollingText,{password:'rolling-backup-123'});try{await restored.restoreRollingBackup(restorePlan.token,'wrong')}catch{wrongConfirm=true}await restored.restoreRollingBackup(restorePlan.token,'rolling-restore-verified');const restoredActive=await restored.readActiveSnapshot(),restoredHistory=await restored.listEntries(),restoredArchive=await restored.readRolloverArchive();try{await restored.previewRollingRestore([sealed.text],rollingText,{password:'rolling-backup-123'})}catch{occupied=true}const restoredMatches=JSON.stringify(restoredActive)===JSON.stringify(active)&&JSON.stringify(restoredHistory)===JSON.stringify(history)&&JSON.stringify(restoredArchive)===JSON.stringify(archive);await restored.openDay('2027-01-02',1000,'opening-cash-verified');const pendingId=crypto.randomUUID();await restored.prepareSale({id:pendingId,registerId,businessDate:'2027-01-02',createdAt:'2027-01-02T03:00:00.000Z',lines,received:100});const pendingText=await restored.exportRollingBackup([sealed.text]),pendingDb=await openJournal({...opts,name:name+'-pending'}),pendingPlan=await pendingDb.previewRollingRestore([sealed.text],pendingText);await pendingDb.restoreRollingBackup(pendingPlan.token,'rolling-restore-verified');const pendingRecovered=(await pendingDb.recover()).pending?.id===pendingId,confirmed=await pendingDb.confirmCash(pendingId,'cash-exchange-verified'),confirmedAgain=await pendingDb.confirmCash(pendingId,'cash-exchange-verified');pendingDb.close();restored.close();db.close();const reopened=await openJournal({...opts,allowCreate:false}),after=await reopened.readActiveSnapshot(),cap=await reopened.readCapacity();const second=await reopened.sealCurrentPeriod([sealed.text]),files=[sealed.text,second.text],secondPreview=await reopened.previewPeriodBoundary(files);let oldChainRejected=false;try{await reopened.previewPeriodBoundary([sealed.text])}catch{oldChainRejected=true}const again=await reopened.previewPeriodBoundary(files),secondSwitch=await reopened.activateNextPeriod(again.token,"experimental-rollover-verified");let replayRejected=false;try{await reopened.activateNextPeriod(again.token,"experimental-rollover-verified")}catch{replayRejected=true}await reopened.openDay("2027-01-02",1000,"opening-cash-verified");const thirdRefund=crypto.randomUUID();await reopened.prepareReversal({id:thirdRefund,registerId,businessDate:"2027-01-02",createdAt:"2027-01-02T03:00:00.000Z",reason:"customer-return"},ids[1]);const third=await reopened.confirmCash(thirdRefund,"cash-exchange-verified");state=await reopened.readCash();await reopened.closeDay("2027-01-02",state.totals.expected,state.totals,"closing-cash-verified");const thirdFile=await reopened.sealCurrentPeriod(files),all=[...files,thirdFile.text],thirdPreview=await reopened.previewPeriodBoundary(all),thirdSwitch=await reopened.activateNextPeriod(thirdPreview.token,"experimental-rollover-verified"),multiText=await reopened.exportRollingBackup(all),multiDb=await openJournal({...opts,name:name+"-multi"}),multiPlan=await multiDb.previewRollingRestore(all.slice().reverse(),multiText);await multiDb.restoreRollingBackup(multiPlan.token,"rolling-restore-verified");const multiMatches=JSON.stringify(await multiDb.readActiveSnapshot())===JSON.stringify(await reopened.readActiveSnapshot())&&JSON.stringify(await multiDb.listEntries())===JSON.stringify(await reopened.listEntries())&&JSON.stringify(await multiDb.readRolloverArchive())===JSON.stringify(await reopened.readRolloverArchive());multiDb.close();reopened.close();return {oldChainRejected,replayRejected,secondSwitch:secondSwitch.number,thirdSwitch:thirdSwitch.number,thirdRefund:third.entry.sequence,multiMatches,capRefused,wrong,switched,legacyRefused,noDay,empty,refund:refund.entry.sequence,sale:sale.entry.sequence,duplicate,unchanged,fullRefused,active,after,cap,missing,badPassword,wrongConfirm,occupied,restoredMatches,pendingRecovered,pendingSequence:confirmed.entry.sequence,pendingIdempotent:JSON.stringify(confirmed)===JSON.stringify(confirmedAgain)}});assert.equal(rolling.capRefused,true);assert.equal(rolling.wrong,true);assert.equal(rolling.switched.nextSequence,4);assert.equal(rolling.legacyRefused,true);assert.equal(rolling.noDay,true);assert.equal(rolling.empty.entries,0);assert.equal(rolling.refund,4);assert.equal(rolling.sale,5);assert.equal(rolling.duplicate,true);assert.equal(rolling.unchanged,true);assert.equal(rolling.fullRefused,true);assert.deepEqual(rolling.active,rolling.after);assert.equal(rolling.cap.entries,2);assert.equal(rolling.active.cashbook.days[0].close.totals.refunds,100);for(const key of ['missing','badPassword','wrongConfirm','occupied','restoredMatches','pendingRecovered','pendingIdempotent'])assert.equal(rolling[key],true,key);assert.equal(rolling.pendingSequence,6);assert.equal(rolling.oldChainRejected,true);assert.equal(rolling.replayRejected,true);assert.equal(rolling.secondSwitch,2);assert.equal(rolling.thirdSwitch,3);assert.equal(rolling.thirdRefund,6);assert.equal(rolling.multiMatches,true);console.log("PASS "+name+" repeated live rollover, old-chain refusal, replay refusal, cross-period refund and multi-period restore");console.log('PASS '+name+' rolling encrypted backup, exact history restoration, empty-target gate and pending cash recovery');console.log('PASS '+name+' isolated experimental atomic active-window rollover, global sequence, cross-period refund and retained archived history');await p.evaluate(()=>j.close());await assert.rejects(()=>p.evaluate(()=>j.confirmCash(a,'cash-exchange-verified')));await q.evaluate(()=>j.close());await context.close();
console.log('PASS '+name+' durable pending, reload, concurrent prepare/commit, conflicting IDs, abandoned ID, atomic reversal, sequence and register binding');

{const rollingUiContext=await b.newContext({acceptDownloads:true}),rollingUi=await rollingUiContext.newPage();rollingUi.on("dialog",d=>d.accept());await rollingUi.goto(origin+"/pos-dev/practice.html#rolling");await rollingUi.locator("#checkout").waitFor({state:"visible"});await rollingUi.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",db=await openJournal({registerId,name:"ogb-pos-development-rollover-practice-v1",experimentalRollover:true}),date="2026-12-31";await db.openDay(date,1000,"opening-cash-verified");const id=crypto.randomUUID();await db.prepareSale({id,registerId,businessDate:date,createdAt:date+"T03:00:00.000Z",lines:[{sku:"A",name:"商品",unitPrice:100,quantity:1,rate:10,discount:0}],received:100});await db.confirmCash(id,"cash-exchange-verified");const state=await db.readCash();await db.closeDay(date,state.totals.expected,state.totals,"closing-cash-verified");db.close()});await rollingUi.reload();await rollingUi.locator("#rollingPanel summary").click();const dl1=rollingUi.waitForEvent("download");await rollingUi.locator("#rollingSeal").click();const sealedFile=await dl1,firstBytes=await fs.readFile(await sealedFile.path());await rollingUi.locator("#rollingCheck").waitFor({state:"visible"});await rollingUi.waitForFunction(()=>!document.getElementById("rollingCheck").disabled);await rollingUi.locator("#rollingFiles").setInputFiles({name:"period.json",mimeType:"application/json",buffer:firstBytes});await rollingUi.locator("#rollingCheck").click();await rollingUi.locator("#rollingActivate").click();await rollingUi.waitForFunction(()=>document.getElementById("rollingHead").textContent.includes("現行期間 2"));await rollingUi.locator("#backupPanel").waitFor({state:"hidden"});await rollingUi.locator("#rollingSave").waitFor({state:"visible"});await rollingUi.locator("#rollingAudit").click();await rollingUi.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("全記録の整合性確認完了：1取引"));await rollingUi.locator("#fiscalPanel summary").click();await rollingUi.locator("#fiscalYear").fill("2026");await rollingUi.locator("#fiscalMonth").selectOption("1");await rollingUi.locator("#fiscalCurrent").click();await rollingUi.waitForFunction(()=>document.getElementById("fiscalStatus").textContent.includes("差引売上 100円"));await rollingUi.locator("#transferPanel summary").click();await rollingUi.locator("#transferFrom").fill("2026-12-31");await rollingUi.locator("#transferTo").fill("2026-12-31");await rollingUi.locator("#previewTransfer").click();await rollingUi.waitForFunction(()=>document.getElementById("transferStatus").textContent.includes("差引 100円"));const dl2=rollingUi.waitForEvent("download");await rollingUi.locator("#rollingSave").click();const activeFile=await dl2,activeBytes=await fs.readFile(await activeFile.path());await rollingUi.locator("#rollingActiveFile").setInputFiles({name:"active.json",mimeType:"application/json",buffer:activeBytes});await rollingUi.locator("#rollingVerify").click();await rollingUi.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("全記録の一致"));await rollingUi.locator("#rollingRestoreCheck").click();await rollingUi.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("処理を中止"));await rollingUi.waitForFunction(()=>document.getElementById("rollingRestoreApply").disabled);await rollingUi.reload();await rollingUi.waitForFunction(()=>document.getElementById("rollingHead").textContent.includes("現行期間 2"));const regular=await rollingUiContext.newPage();await regular.goto(origin+"/pos-dev/practice.html");await regular.locator("#checkout").waitFor({state:"visible"});assert.equal(await regular.locator("#rollingPanel").isHidden(),true);assert.equal(await regular.locator("#historyInfo").textContent(),"0件表示");await rollingUiContext.close();const restoreContext=await b.newContext(),restoreUi=await restoreContext.newPage();restoreUi.on("dialog",d=>d.accept());await restoreUi.goto(origin+"/pos-dev/practice.html#rolling");await restoreUi.locator("#checkout").waitFor({state:"visible"});await restoreUi.locator("#rollingPanel summary").click();await restoreUi.locator("#rollingFiles").setInputFiles({name:"period.json",mimeType:"application/json",buffer:firstBytes});await restoreUi.locator("#rollingActiveFile").setInputFiles({name:"active.json",mimeType:"application/json",buffer:activeBytes});await restoreUi.locator("#rollingRestoreCheck").click();await restoreUi.locator("#rollingRestoreApply").click();await restoreUi.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("全期間の復元が完了"));assert.match(await restoreUi.locator("#historyInfo").textContent(),/1件表示/);await restoreContext.close();const initContext=await b.newContext(),initUi=await initContext.newPage();await initUi.goto(origin+"/pos-dev/practice.html#rolling");await initUi.locator("#checkout").waitFor({state:"visible"});assert.equal(await initUi.evaluate(()=>localStorage.getItem("ogb-pos-practice-rolling-marker-v1")),"rolling-initial");const initialText=await initUi.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",db=await openJournal({registerId,name:"ogb-pos-development-rollover-practice-v1",experimentalRollover:true});const text=await db.exportFullBackup();db.close();return text});await initUi.goto(origin);await initUi.evaluate(()=>new Promise((resolve,reject)=>{const req=indexedDB.deleteDatabase("ogb-pos-development-rollover-practice-v1");req.onsuccess=()=>resolve(true);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("Deletion blocked"))}));await initUi.goto(origin+"/pos-dev/practice.html#rolling");await initUi.waitForFunction(()=>localStorage.getItem("ogb-pos-practice-rolling-marker-v1")==="rolling-initial-restore-required");await initUi.locator("#backupPanel").waitFor({state:"visible"});await initUi.locator("#backupPanel > summary").click();await initUi.locator("#restoreFile").setInputFiles({name:"initial.json",mimeType:"application/json",buffer:Buffer.from(initialText)});initUi.on("dialog",d=>d.accept());await initUi.locator("#previewBackup").click();await initUi.locator("#applyBackup").click();await initUi.locator("#checkout").waitFor({state:"visible"});assert.equal(await initUi.evaluate(()=>localStorage.getItem("ogb-pos-practice-rolling-marker-v1")),"rolling-initial");await initContext.close();console.log("PASS "+name+" isolated rolling practice UI, saved-file readback, occupied refusal, reload, initial recovery, audit and new terminal restore");}

{const partialContext=await b.newContext(),partialPage=await partialContext.newPage();await partialPage.goto(origin);const result=await partialPage.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),{buildTransfer,fiscalReport}=await import("/pos-dev/transfer.mjs"),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name="ogb-pos-development-partial-integration",date="2026-12-03",opts={registerId,name,experimentalPartialReturn:true},db=await openJournal(opts),other=await openJournal(opts),id=crypto.randomUUID(),now=new Date().toISOString(),lines=[{sku:"P",name:"商品",unitPrice:108,quantity:3,rate:8,discount:5},{sku:"Q",name:"商品2",unitPrice:110,quantity:2,rate:10,discount:1}];const check=(b,m)=>{if(!b)throw Error(m)},reject=async(fn)=>{let denied=false;try{await fn()}catch{denied=true}check(denied,"Expected rejection")};await db.openDay(date,1000,"opening-cash-verified");await db.prepareSale({id,registerId,businessDate:date,createdAt:now,lines,received:1000});await db.confirmCash(id,"cash-exchange-verified");const sale=(await db.getEntry(id)).event;const req=(selection)=>({id:crypto.randomUUID(),registerId,businessDate:date,createdAt:new Date().toISOString(),reason:"customer-return",selection});const a=req([{lineIndex:0,quantity:1}]),b=req([{lineIndex:0,quantity:3}]);await db.preparePartialReversal(a,id);await reject(()=>other.preparePartialReversal(b,id));await db.confirmCash(a.id,"cash-exchange-verified");const retry=await db.preparePartialReversal(a,id);check(retry.status==="committed"&&retry.entry.sequence===2,"Idempotent retry");await reject(()=>other.preparePartialReversal(b,id));await reject(()=>db.prepareReversal({id:crypto.randomUUID(),registerId,businessDate:date,createdAt:new Date().toISOString(),reason:"customer-return"},id));const discarded=req([{lineIndex:0,quantity:2}]);await db.preparePartialReversal(discarded,id);await db.abandon(discarded.id,"no-cash-moved");const next=req([{lineIndex:0,quantity:2},{lineIndex:1,quantity:1}]);await db.preparePartialReversal(next,id);db.close();const reopened=await openJournal(opts);check((await reopened.recover()).pending.id===next.id,"Pending reload");await reopened.confirmCash(next.id,"cash-exchange-verified");const last=req([{lineIndex:1,quantity:1}]);await reopened.preparePartialReversal(last,id);await reopened.confirmCash(last.id,"cash-exchange-verified");await reject(()=>other.preparePartialReversal(req([{lineIndex:1,quantity:1}]),id));const detail=await reopened.getTransactionDetail(id);check(detail.returns.length===3&&detail.balance.fullyReturned&&detail.balance.refunded===sale.cart.total,"Return balance");const state=await reopened.readCash();check(state.totals.netSales===0&&state.totals.refunds===sale.cart.total,"Cash total");await reopened.closeDay(date,state.totals.expected,state.totals,"closing-cash-verified");const snapshot=await reopened.readFull(),report=fiscalReport(snapshot,2026,1),transfer=buildTransfer(snapshot,date,date);check(report.total.net===0&&transfer.net===0&&transfer.packet.version===2&&transfer.stockPacket.version===2&&transfer.items.slice(1).reduce((n,r)=>n+r[5],0)===0,"Reporting and blocked old receiver");const text=await reopened.exportFullBackup(),fresh=await openJournal({...opts,name:"ogb-pos-development-partial-restored"}),plan=await fresh.previewFullRestore(text);await fresh.restoreFullBackup(plan.token,"restore-full-verified");check(JSON.stringify(await fresh.readFull())===JSON.stringify(snapshot),"Full restoration");const legacy=await openJournal({registerId,name:"ogb-pos-development-partial-block-test-legacy".replace("-partial-","-ordinary-")});await reject(()=>legacy.previewFullRestore(text));await reject(()=>legacy.preparePartialReversal(req([{lineIndex:0,quantity:1}]),id));legacy.close();fresh.close();reopened.close();other.close();return {refund:state.totals.refunds,entries:snapshot.journal.entries.length,abandoned:snapshot.journal.abandoned.length}});assert.deepEqual(result,{refund:538,entries:4,abandoned:1});console.log("PASS "+name+" isolated partial journal, duplicate/overreturn refusal, abandoned prefix, pending reload, daily close, reporting and full restore");
const migration=await partialPage.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),{makeCashSale,makeCashReversal}=await import("/pos-dev/core.mjs"),{emptyCatalog}=await import("/pos-dev/catalog.mjs"),{emptyCashBook}=await import("/pos-dev/cashbook.mjs");
 const registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name="ogb-pos-development-v4-migration-test",date="2026-12-01",createdAt=date+"T01:00:00.000Z",lines=[{sku:"LEGACY",name:"旧商品",unitPrice:100,quantity:2,rate:10,discount:0}];
 const sale=makeCashSale({id:crypto.randomUUID(),registerId,businessDate:date,createdAt,lines,received:200}),refund=makeCashReversal({id:crypto.randomUUID(),registerId,businessDate:date,createdAt:date+"T02:00:00.000Z",reason:"customer-return"},sale),entries=[{sequence:1,event:sale},{sequence:2,event:refund}];
 await new Promise((resolve,reject)=>{const r=indexedDB.open(name,4);r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore("state").add({version:1,registerId,nextSequence:3,pending:null},"register");const e=db.createObjectStore("events",{keyPath:"event.id"});e.createIndex("sequence","sequence",{unique:true});e.createIndex("original","event.originalId",{unique:true});e.createIndex("businessDate","event.businessDate");for(const row of entries)e.add(row);db.createObjectStore("abandoned",{keyPath:"id"});db.createObjectStore("catalog").add(emptyCatalog(registerId),"master");db.createObjectStore("cashbook").add(emptyCashBook(registerId),"book")};r.onerror=()=>reject(r.error);r.onsuccess=()=>{r.result.close();resolve(true)}});
 const db=await openJournal({name,registerId}),snapshot=await db.readFull(),detail=await db.getTransactionDetail(sale.id);
 if(JSON.stringify(snapshot.journal.entries)!==JSON.stringify(entries)||detail.reversal.sequence!==2)throw Error("Legacy records changed during migration");
 let denied=false;try{await db.prepareReversal({id:crypto.randomUUID(),registerId,businessDate:date,createdAt:date+"T03:00:00.000Z",reason:"customer-return"},sale.id)}catch{denied=true}if(!denied)throw Error("Legacy duplicate refund accepted");
 const next=crypto.randomUUID();await db.prepareSale({id:next,registerId,businessDate:date,createdAt:date+"T04:00:00.000Z",lines,received:200});const result=await db.confirmCash(next,"cash-exchange-verified");db.close();
 const index=await new Promise((resolve,reject)=>{const r=indexedDB.open(name,5);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction("events"),unique=tx.objectStore("events").index("original").unique;tx.oncomplete=()=>{db.close();resolve(unique)}}});
 return {next:result.entry.sequence,unique:index};
});assert.deepEqual(migration,{next:3,unique:false});console.log("PASS "+name+" v4 unique-index migration preserves old sale/refund and sequence");
const cross=await partialPage.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),{sealFromFull,readSealedPeriods}=await import("/pos-dev/full-backup.mjs"),{fiscalReport,buildTransfer}=await import("/pos-dev/transfer.mjs");
 const registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",opts={registerId,name:"ogb-pos-development-rollover-partial-cross",experimentalPartialReturn:true,experimentalRollover:true},db=await openJournal(opts),id=crypto.randomUUID(),d1="2026-12-31",d2="2027-01-01",d3="2028-01-01",lines=[{sku:"P",name:"値引き品",unitPrice:100,quantity:3,rate:10,discount:1}];
 const check=(v,m)=>{if(!v)throw Error(m)},reject=async fn=>{let ok=false;try{await fn()}catch{ok=true}check(ok,"Expected rejection")};
 const input=(date,quantity)=>({id:crypto.randomUUID(),registerId,businessDate:date,createdAt:date+"T04:00:00.000Z",reason:"customer-return",selection:[{lineIndex:0,quantity}]});
 const close=async (journal,date)=>{const s=await journal.readCash();await journal.closeDay(date,s.totals.expected,s.totals,"closing-cash-verified")};
 await db.openDay(d1,1000,"opening-cash-verified");await db.prepareSale({id,registerId,businessDate:d1,createdAt:d1+"T03:00:00.000Z",lines,received:299});await db.confirmCash(id,"cash-exchange-verified");
 const first=input(d1,1);await db.preparePartialReversal(first,id);await db.confirmCash(first.id,"cash-exchange-verified");await close(db,d1);
 const sealed=await sealFromFull([],await db.readFull()),files=[sealed.text],boundary=await db.previewPeriodBoundary(files);await db.activateNextPeriod(boundary.token,"experimental-rollover-verified");
 await db.openDay(d2,1000,"opening-cash-verified");await reject(()=>db.preparePartialReversal(input(d2,3),id));const second=input(d2,1);await db.preparePartialReversal(second,id);await db.confirmCash(second.id,"cash-exchange-verified");await close(db,d2);
 const secondSeal=await db.sealCurrentPeriod(files);files.push(secondSeal.text);const nextBoundary=await db.previewPeriodBoundary(files);await db.activateNextPeriod(nextBoundary.token,"experimental-rollover-verified");const chain=await readSealedPeriods(files);check(chain.reversals===2&&chain.nextSequence===4,"Sealed partial count");
 await db.openDay(d3,1000,"opening-cash-verified");const third=input(d3,1);await db.preparePartialReversal(third,id);
 const active=await db.exportRollingBackup(files),fresh=await openJournal({...opts,name:"ogb-pos-development-rollover-partial-cross-restored"}),plan=await fresh.previewRollingRestore(files,active);await fresh.restoreRollingBackup(plan.token,"rolling-restore-verified");check((await fresh.recover()).pending.id===third.id,"Pending partial restore");await fresh.confirmCash(third.id,"cash-exchange-verified");await close(fresh,d3);
 const detail=await fresh.getTransactionDetail(id);check(detail.balance.fullyReturned&&detail.balance.refunded===299&&detail.returns.length===3,"Cross-period balance");await reject(()=>fresh.preparePartialReversal(input(d3,1),id));
 const snapshot=await fresh.readReportingSnapshot(),year1=fiscalReport(snapshot,2026,1),year2=fiscalReport(snapshot,2027,1),year3=fiscalReport(snapshot,2028,1),transfer=buildTransfer(snapshot,d3,d3);check(year1.total.net===200&&year2.total.net===-100&&year3.total.net===-100,"Fiscal reconciliation");check(transfer.net===-100&&transfer.items[1][5]===-1&&transfer.packet.version===2&&transfer.stockPacket.version===2&&transfer.stockPacket.days[0].events[0].items[0].quantity===1,"Cross-period transfer");
 const ordinary=await openJournal({registerId,name:"ogb-pos-development-rollover-ordinary-cross-test",experimentalRollover:true});await reject(()=>ordinary.previewRollingRestore(files,active));ordinary.close();
 const audit=await fresh.auditJournal();db.close();fresh.close();return {entries:audit.entries,closedDays:audit.closedDays,refund:detail.balance.refunded};
});assert.deepEqual(cross,{entries:4,closedDays:3,refund:299});console.log("PASS "+name+" cross-period partial returns, two sealed periods, pending restore, fiscal and inventory CSV reconciliation");
const linked=await partialPage.evaluate(async()=>{
const {openJournal}=await import("/pos-dev/journal.mjs"),{buildTransfer,packetText}=await import("/pos-dev/transfer.mjs"),receiver=await import("/tools/assets/pos-practice-receiver.mjs"),inventory=await import("/tools/assets/pos-practice-inventory.mjs");
const registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",db=await openJournal({registerId,name:"ogb-pos-development-rollover-partial-cross-restored",experimentalPartialReturn:true,experimentalRollover:true}),snapshot=await db.readReportingSnapshot();db.close();
const check=(v,m)=>{if(!v)throw Error(m)},reject=async f=>{let denied=false;try{await f()}catch{denied=true}check(denied,"Expected rejection")};
const dates=["2026-12-31","2027-01-01","2028-01-01"],plans=dates.map(date=>buildTransfer(snapshot,date,date)),all=buildTransfer(snapshot,dates[0],dates[2]);
const sales=await receiver.openReceiver({name:"ogb-pos-practice-receiver-partial-test"}),stock=await inventory.openInventory("ogb-pos-practice-inventory-partial-test");
const importSales=async p=>{const x=await sales.prepare(await packetText(p));return sales.apply(x.token,"practice-import-verified")},importStock=async p=>{const x=await stock.preview(await packetText(p));return stock.apply(x.token,"practice-stock-verified")};
await stock.opening({sku:"P",date:dates[0],quantity:10},"practice-opening-verified");
const late=plans[2],original=all.packet.days[0].transactions.find(e=>e.kind==="sale"),lateEvent=late.stockPacket.days[0].events[0];
await importSales(late.packet);await importStock(late.stockPacket);check(receiver.monthly(await sales.read(),"2028-01").overlapUnverified===1,"Missing original warning");check(!inventory.summarize(await stock.read()).returns[0].canRestock,"Missing original inventory gate");await reject(()=>stock.returnDecision({id:lateEvent.id,sku:"P",restock:true},"practice-return-verified"));
const first=plans[0];
const emptyLegacy=receiver.empty(),emptyStock=inventory.empty();check(receiver.merge(emptyLegacy,late.packet).value.version===2&&inventory.merge(emptyStock,late.stockPacket).value.packet.version===2,"v1 storage upgrade");
await importSales(first.packet);await importStock(first.stockPacket);await importSales(plans[1].packet);await importStock(plans[1].stockPacket);
check((await importSales(all.packet)).duplicates===3&&(await importStock(all.stockPacket)).duplicates===3,"Duplicate day import");
const s=await sales.read(),v=await stock.read(),summary=inventory.summarize(v);check(s.version===2&&v.packet.version===2&&receiver.monthly(s,"2028-01").overlapUnverified===0,"Original linked");check(summary.returns.length===3&&summary.returns.every(x=>x.canRestock),"All partial returns linked");
for(const x of summary.returns)await stock.returnDecision({id:x.id,sku:x.sku,restock:x.date!==dates[1]},"practice-return-verified");
const after=inventory.summarize(await stock.read()).rows[0];check(after.sold===3&&after.restocked===2&&after.current===9&&after.pending===0,"Stock movement and decision");
const badSales=JSON.parse(JSON.stringify(all.packet));badSales.days[2].transactions[0].amount+=1;badSales.days[2].refunds+=1;badSales.days[2].net-=1;badSales.days[2].expected-=1;badSales.days[2].actual-=1;await reject(()=>Promise.resolve(receiver.validate(badSales)));
const badStock=JSON.parse(JSON.stringify(all.stockPacket));badStock.days[2].events[0].items[0].quantity=2;await reject(()=>Promise.resolve(inventory.merge(inventory.empty(),badStock)));
const mixedSales=JSON.parse(JSON.stringify(all.packet));mixedSales.days[2].transactions[0].kind="reversal";await reject(()=>Promise.resolve(receiver.validate(mixedSales)));const mixedStock=JSON.parse(JSON.stringify(all.stockPacket));mixedStock.days[2].events[0].kind="reversal";await reject(()=>Promise.resolve(inventory.merge(inventory.empty(),mixedStock)));
await reject(async()=>receiver.decode(await packetText({...all.packet,version:1})));await reject(async()=>inventory.decode(await packetText({...all.stockPacket,version:1})));
sales.close();stock.close();const s2=await receiver.openReceiver({name:"ogb-pos-practice-receiver-partial-test"}),v2=await inventory.openInventory("ogb-pos-practice-inventory-partial-test");check(JSON.stringify(await s2.read())===JSON.stringify(s)&&inventory.summarize(await v2.read()).rows[0].current===9,"Persistent import");s2.close();v2.close();return {stock:after.current,returns:summary.returns.length};
});assert.deepEqual(linked,{stock:9,returns:3});console.log("PASS "+name+" v2 partial receipt/inventory imports, late original, cumulative overreturn rejection, v1 storage upgrade, duplicate import and explicit restock");await partialContext.close();
const partialUiContext=await b.newContext(),pu=await partialUiContext.newPage();pu.on("dialog",x=>x.accept());await pu.goto(origin+"/pos-dev/practice.html#partial");await pu.locator("#checkout").waitFor({state:"visible"});
await pu.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",db=await openJournal({registerId,name:"ogb-pos-development-rollover-partial-practice-v1",experimentalRollover:true,experimentalPartialReturn:true}),date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()),id=crypto.randomUUID();await db.openDay(date,1000,"opening-cash-verified");await db.prepareSale({id,registerId,businessDate:date,createdAt:new Date().toISOString(),lines:[{sku:"P",name:"練習品",unitPrice:100,quantity:3,rate:10,discount:1},{sku:"Q",name:"別商品",unitPrice:108,quantity:1,rate:8,discount:0}],received:407});await db.confirmCash(id,"cash-exchange-verified");db.close()});
await pu.reload();await pu.locator('[data-sequence="1"]').click();await pu.locator("#partialReturnPanel").waitFor({state:"visible"});await pu.locator("#returnReason").selectOption("customer-return");await pu.locator('[data-return-line="0"]').fill("4");assert.equal(await pu.locator("#startPartialReturn").isDisabled(),true);await pu.locator('[data-return-line="0"]').fill("1");await pu.waitForFunction(()=>document.getElementById("partialQuote").textContent.includes("99円"));await pu.locator("#startPartialReturn").click();await pu.waitForFunction(()=>document.getElementById("pendingSummary").textContent.includes("99円"));await pu.reload();await pu.locator("#pending").waitFor({state:"visible"});await pu.locator("#confirmCash").click();await pu.locator('[data-sequence="2"]').click();await pu.locator("#receiptPreview").click();await pu.waitForFunction(()=>document.getElementById("receiptTitle").textContent==="練習返品明細");assert.match(await pu.locator("#receiptLines").textContent(),/返金額 99円/);await pu.locator("#receiptClose").click();await pu.locator('[data-sequence="1"]').click();await pu.waitForFunction(()=>document.getElementById("transactionLines").textContent.includes("残り 2点"));assert.equal(await pu.locator("#startReturn").isHidden(),true);
await pu.locator("#returnReason").selectOption("customer-return");await pu.locator("#partialAll").click();await pu.waitForFunction(()=>document.getElementById("partialQuote").textContent.includes("308円"));await pu.locator("#startPartialReturn").click();await pu.locator("#pending").waitFor({state:"visible"});await pu.locator("#abandonCash").click();await pu.locator('[data-sequence="1"]').click();await pu.locator("#returnReason").selectOption("customer-return");await pu.locator("#partialAll").click();await pu.locator("#startPartialReturn").click();await pu.locator("#pending").waitFor({state:"visible"});await pu.locator("#confirmCash").click();await pu.locator('[data-sequence="1"]').click();await pu.waitForFunction(()=>document.getElementById("transactionLines").textContent.includes("全数量返品済み"));assert.equal(await pu.locator("#partialReturnPanel").isHidden(),true);await pu.locator("#historyKind").selectOption("partial-reversal");await pu.locator("#historySearch").click();await pu.waitForFunction(()=>document.getElementById("historyInfo").textContent.includes("2件表示"));
const ordinaryUi=await partialUiContext.newPage();await ordinaryUi.goto(origin+"/pos-dev/practice.html#rolling");await ordinaryUi.locator("#checkout").waitFor({state:"visible"});assert.equal(await ordinaryUi.locator("#historyInfo").textContent(),"0件表示");await partialUiContext.close();console.log("PASS "+name+" partial return UI, quantity bounds, quote, pending reload, return receipt, cancellation, remaining return and independent practice storage");
const taxCtx=await b.newContext(),taxPage=await taxCtx.newPage();await taxPage.goto(origin);
const taxResult=await taxPage.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),{makeTaxCashPartialReversal,makeTaxCashRemainingReversal}=await import("/pos-dev/core.mjs"),{sealFromFull}=await import("/pos-dev/full-backup.mjs"),{fiscalReport,buildTransfer}=await import("/pos-dev/transfer.mjs");
 const reg="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",opts={registerId:reg,name:"ogb-pos-development-rollover-tax-integration",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true},a=await openJournal(opts),other=await openJournal(opts),id=crypto.randomUUID(),d1="2026-12-31",d2="2027-01-01",lines=[{sku:"S",name:"標準",unitPrice:100,quantity:3,taxCategory:"standard",discount:1},{sku:"R",name:"軽減",unitPrice:100,quantity:1,taxCategory:"reduced",discount:0},{sku:"E",name:"非課税",unitPrice:50,quantity:1,taxCategory:"exempt",discount:0},{sku:"N",name:"不課税",unitPrice:50,quantity:1,taxCategory:"out-of-scope",discount:0}];
 const check=(ok,m)=>{if(!ok)throw Error(m)},reject=async f=>{let denied=false;try{await f()}catch{denied=true}check(denied,"Expected rejection")},close=async(db,date)=>{const x=await db.readCash();await db.closeDay(date,x.totals.expected,x.totals,"closing-cash-verified")},request=(date,selection)=>({id:crypto.randomUUID(),registerId:reg,businessDate:date,createdAt:date+"T04:00:00.000Z",reason:"customer-return",selection});
 await reject(()=>openJournal({...opts,experimentalTax:false}));await a.openDay(d1,1000,"opening-cash-verified");
 const input={id,registerId:reg,businessDate:d1,createdAt:d1+"T03:00:00.000Z",priceBasis:"tax-exclusive",lines,received:1000};
 await a.prepareTaxSale(input);await a.confirmCash(id,"cash-exchange-verified");const sale=(await a.getEntry(id)).event;check(sale.version===2&&sale.cart.total===536&&sale.cart.tax===37,"Tax sale totals");
 const first=request(d1,[{lineIndex:0,quantity:1}]),quote=makeTaxCashPartialReversal(first,sale),stale=request(d1,[{lineIndex:0,quantity:1}]),oldQuote=makeTaxCashPartialReversal(stale,sale);
 await a.preparePartialReversal(first,id,quote);await reject(()=>other.preparePartialReversal(stale,id,oldQuote));await a.confirmCash(first.id,"cash-exchange-verified");await reject(()=>other.preparePartialReversal(stale,id,oldQuote));
 const again=await a.preparePartialReversal(first,id,quote);check(again.status==="committed"&&again.entry.sequence===2,"Retry");await reject(()=>a.prepareReversal({id:crypto.randomUUID(),registerId:reg,businessDate:d1,createdAt:d1+"T05:00:00.000Z",reason:"customer-return"},id));
 const aborted=request(d1,[{lineIndex:0,quantity:1}]);await a.preparePartialReversal(aborted,id);await a.abandon(aborted.id,"no-cash-moved");await close(a,d1);
 const before=await a.readFull(),file=await a.exportFullBackup({password:"tax-test-password"}),plain=await a.exportFullBackup();
 const full=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-full-restored"}),plan=await full.previewFullRestore(file,{password:"tax-test-password"});await full.restoreFullBackup(plan.token,"restore-full-verified");check(JSON.stringify(await full.readFull())===JSON.stringify(before),"Full restore");full.close();
 const partial=await openJournal({registerId:reg,name:"ogb-pos-development-partial-tax-refusal",experimentalPartialReturn:true});await reject(()=>partial.previewFullRestore(plain));await reject(()=>partial.prepareTaxSale(input));partial.close();
 const sealed=await sealFromFull([],before),files=[sealed.text],boundary=await a.previewPeriodBoundary(files);await a.activateNextPeriod(boundary.token,"experimental-rollover-verified");await a.openDay(d2,1000,"opening-cash-verified");
 const detail=await a.getTransactionDetail(id),{selection,...remainingInput}=request(d2,[]),last=makeTaxCashRemainingReversal(remainingInput,sale,detail.returns.map(r=>r.event));await a.preparePartialReversal({...remainingInput,selection:last.selection},id,last);const active=await a.exportRollingBackup(files);a.close();other.close();
 const restored=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-restored"}),rp=await restored.previewRollingRestore(files,active);await restored.restoreRollingBackup(rp.token,"rolling-restore-verified");check((await restored.recover()).pending.id===last.id,"Pending tax return restored");await restored.confirmCash(last.id,"cash-exchange-verified");await close(restored,d2);
 const end=await restored.getTransactionDetail(id);check(end.balance.fullyReturned&&end.balance.refunded===536&&end.balance.refundedTax===37,"Full tax return reconciliation");
 const snapshot=await restored.readReportingSnapshot(),y1=fiscalReport(snapshot,2026,1),y2=fiscalReport(snapshot,2027,1);check(y1.total.net+y2.total.net===0,"Fiscal net");const transfer=buildTransfer(snapshot,d1,d2);check(transfer.net===0&&transfer.items===null&&transfer.taxItems.length===10&&transfer.packet.version===2,"Expanded transfer format");const total=transfer.taxDaily.filter(r=>r[0]==="期間計");check(total.length===4&&total.every(r=>r[8]===0&&r[9]===0&&r[10]===0),"All tax categories reconcile");check(total.reduce((n,r)=>n+r[3],0)===37&&total.reduce((n,r)=>n+r[6],0)===37,"Tax sums");check(y1.taxCsv.filter(r=>r[0]==="年度計").reduce((n,r)=>n+r[9],0)+y2.taxCsv.filter(r=>r[0]==="年度計").reduce((n,r)=>n+r[9],0)===0,"Annual tax reconciliation");const audit=await restored.auditJournal();check(audit.entries===3&&audit.abandoned===1,"Audit");
 const legacy=await openJournal({registerId:reg,name:"ogb-pos-development-rollover-partial-tax-refusal",experimentalPartialReturn:true,experimentalRollover:true});await reject(()=>legacy.previewRollingRestore(files,active));legacy.close();restored.close();return {entries:audit.entries,tax:end.balance.refundedTax,refund:end.balance.refunded};
});assert.deepEqual(taxResult,{entries:3,tax:37,refund:536});const linkedTax=await taxPage.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),{buildTransfer,packetText}=await import("/pos-dev/transfer.mjs"),receiver=await import("/tools/assets/pos-practice-receiver.mjs"),inventory=await import("/tools/assets/pos-practice-inventory.mjs");
 const reg="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",db=await openJournal({registerId:reg,name:"ogb-pos-development-rollover-tax-restored",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true});
 const snapshot=await db.readReportingSnapshot();db.close();const from="2026-12-31",to="2027-01-01",a=buildTransfer(snapshot,from,from),b=buildTransfer(snapshot,to,to);
 const r=await receiver.openReceiver({name:"ogb-pos-practice-receiver-tax-test"}),i=await inventory.openInventory("ogb-pos-practice-inventory-tax-test"),check=(ok,m)=>{if(!ok)throw Error(m)};
 for(const sku of ["S","R","E","N"])await i.opening({sku,date:from,quantity:10},"practice-opening-verified");
 for(const x of [b,a]){const p=await r.prepare(await packetText(x.packet));await r.apply(p.token,"practice-import-verified");const q=await i.preview(await packetText(x.stockPacket));await i.apply(q.token,"practice-stock-verified")}
 const s=await r.read(),v=inventory.summarize(await i.read());check(s.days.reduce((n,d)=>n+d.net,0)===0&&v.returns.every(x=>x.canRestock),"Expanded amount/quantity receivers");
 for(const ret of v.returns)await i.returnDecision({id:ret.id,sku:ret.sku,restock:true},"practice-return-verified");
 const after=inventory.summarize(await i.read());check(after.rows.every(x=>x.current===10),"Exact inventory return");r.close();i.close();return {days:s.days.length,skus:after.rows.length};
});assert.deepEqual(linkedTax,{days:2,skus:4});const catResult=await taxPage.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),{catalogLine,taxCatalogLine,findBarcodeProduct,searchCatalog}=await import("/pos-dev/catalog.mjs");
 const reg="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",opts={registerId:reg,name:"ogb-pos-development-rollover-tax-catalog-test",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true},db=await openJournal(opts),other=await openJournal(opts),cat={id:crypto.randomUUID(),name:"試験商品",active:true},a={id:crypto.randomUUID(),sku:"A",name:"旧標準",categoryId:cat.id,unitPrice:110,rate:10,barcode:"4901234567894",active:true},b={...a,id:crypto.randomUUID(),sku:"B",name:"旧軽減",unitPrice:108,rate:8,barcode:"12345670"},check=(ok,m)=>{if(!ok)throw Error(m)},reject=async f=>{let denied=false;try{await f()}catch{denied=true}check(denied,"Expected rejection")};
 const old=await db.saveCatalog(0,{categories:[cat],products:[a,b]});await reject(()=>db.migrateTaxCatalog(old.revision,"tax-exclusive","tax-catalog-migration-verified"));await reject(()=>db.migrateTaxCatalog(old.revision,"tax-inclusive","invalid"));const next=await db.migrateTaxCatalog(old.revision,"tax-inclusive","tax-catalog-migration-verified");check(next.version===2&&next.products[0].unitPrice===110&&next.products[1].taxCategory==="reduced"&&next.products[0].id===a.id,"Preserve original values");
 await reject(()=>other.saveCatalog(old.revision,{categories:[cat],products:[a,b]}));await reject(()=>db.migrateTaxCatalog(next.revision,"tax-exclusive","tax-catalog-migration-verified"));await reject(()=>Promise.resolve(catalogLine(next,a.id)));
 const extra=[{...next.products[0],id:crypto.randomUUID(),sku:"E",name:"非課税",taxCategory:"exempt",unitPrice:50,barcode:""},{...next.products[1],id:crypto.randomUUID(),sku:"N",name:"不課税",taxCategory:"out-of-scope",unitPrice:50,barcode:""}],saved=await db.saveCatalog(next.revision,{categories:[cat],products:[...next.products,...extra]});check(findBarcodeProduct(saved,a.barcode).id===a.id&&searchCatalog(saved,{query:"非課税"}).length===1,"Lookup");check(taxCatalogLine(saved,a.id,2).taxCategory==="standard","Tax line");
 const snap=await db.exportFullBackup(),fresh=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-catalog-restored"}),preview=await fresh.previewFullRestore(snap);await fresh.restoreFullBackup(preview.token,"restore-full-verified");check(JSON.stringify(await fresh.readCatalog())===JSON.stringify(saved),"Catalog-only backup");
 const legacy=await openJournal({registerId:reg,name:"ogb-pos-development-ordinary-tax-catalog-test"});await reject(()=>legacy.previewFullRestore(snap));legacy.close();
 const exclusive=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-exclusive-catalog-test"}),ex=await exclusive.migrateTaxCatalog(0,"tax-exclusive","tax-catalog-migration-verified");check(ex.priceBasis==="tax-exclusive","Empty exclusive catalog");await exclusive.saveCatalog(ex.revision,{categories:[cat],products:[{...extra[0],taxCategory:"standard",unitPrice:100}]});exclusive.close();fresh.close();other.close();db.close();return {products:saved.products.length,revision:saved.revision};
});assert.deepEqual(catResult,{products:4,revision:3});console.log("PASS "+name+" tax catalog explicit migration, price and SKU preservation, version gates, concurrent edits, JAN lookup and catalog-only restore");await taxCtx.close();
const fiscalContext=await b.newContext({acceptDownloads:true}),fp=await fiscalContext.newPage();await fp.goto(origin+"/pos-dev/practice.html");await fp.locator("#checkout").waitFor({state:"visible"});await fp.locator("#fiscalPanel summary").click();await fp.locator("#fiscalYear").fill("2026");await fp.locator("#fiscalMonth").selectOption("1");await fp.locator("#fiscalCurrent").click();await fp.waitForFunction(()=>document.getElementById("fiscalTaxRows").textContent.includes("非課税"));const fd=fp.waitForEvent("download");await fp.locator("#fiscalTaxExport").click();const download=await fd,contents=await fs.readFile(await download.path(),"utf8");assert.match(contents,/年度計/);assert.match(contents,/不課税/);assert.match(download.suggestedFilename(),/fiscal-tax-/);await fiscalContext.close();console.log("PASS "+name+" fiscal tax summary and CSV export UI");
for(const basis of ["tax-inclusive","tax-exclusive"]){
 const context=await b.newContext(),page=await context.newPage();page.on("dialog",x=>x.accept());await page.goto(origin+"/pos-dev/practice.html#tax");
 await page.locator("#taxSetupPanel").waitFor({state:"visible"});assert.equal(await page.locator("#checkout").isHidden(),true);await page.locator("#taxPriceBasis").selectOption(basis);await page.locator("#taxSetupApply").click();await page.locator("#checkout").waitFor({state:"visible"});
 await page.locator("#master summary").click();await page.locator("#sample").click();await page.locator('[data-sku="D001"]').waitFor({state:"visible"});
 for(const [sku,product,taxCategory] of [["E001","非課税試験品","exempt"],["N001","不課税試験品","out-of-scope"]]){await page.locator("#sku").fill(sku);await page.locator("#productName").fill(product);await page.locator("#price").fill("100");await page.locator("#taxCategory").selectOption(taxCategory);await page.locator("#saveProduct").click();await page.locator('[data-sku="'+sku+'"]').waitFor({state:"visible"})}
 await page.locator("#cashPanel summary").click();await page.locator("#openingCash").fill("1000");await page.locator("#openDay").click();await page.waitForFunction(()=>document.getElementById("cashDayStatus").textContent.includes("営業中"));
 for(let k=0;k<2;k++){await page.locator("#barcodeInput").fill("4901234567894");await page.locator("#barcodeInput").press("Enter")}for(const sku of ["F001","E001","N001"])await page.locator('[data-sku="'+sku+'"]').click();
 const exclusive=basis==="tax-exclusive";assert.equal(await page.locator("#total").textContent(),exclusive?"1,663円":"1,540円");
 await page.locator('[data-cart-edit="0"] summary').click();await page.locator('[data-discount-percent="0"]').fill("10");await page.locator('[data-apply-percent="0"]').click();assert.equal(await page.locator("#total").textContent(),exclusive?"1,575円":"1,460円");assert.match(await page.locator("#cartTaxRows").textContent(),/非課税/);assert.match(await page.locator("#cartTaxRows").textContent(),/不課税/);
 await page.locator("#exactCash").click();await page.locator("#prepare").click();await page.locator("#pending").waitFor({state:"visible"});await page.reload();await page.locator("#pending").waitFor({state:"visible"});await page.locator("#confirmCash").click();await page.locator('[data-sequence="1"]').click();await page.locator("#receiptPreview").click();await page.locator("#receipt").waitFor({state:"visible"});assert.match(await page.locator("#receiptLines").textContent(),/非課税/);assert.match(await page.locator("#receiptLines").textContent(),/不課税/);await page.locator("#receiptClose").click();
 await page.locator("#returnReason").selectOption("customer-return");await page.locator('[data-return-line="0"]').fill("1");await page.waitForFunction(amount=>document.getElementById("partialQuote").textContent.includes(amount),exclusive?"396円":"360円");await page.locator("#startPartialReturn").click();await page.locator("#pending").waitFor({state:"visible"});await page.locator("#confirmCash").click();await page.locator('[data-sequence="1"]').click();await page.locator("#returnReason").selectOption("customer-return");await page.locator("#partialAll").click();await page.locator("#startPartialReturn").click();await page.locator("#pending").waitFor({state:"visible"});await page.locator("#confirmCash").click();await page.locator('[data-sequence="1"]').click();await page.waitForFunction(()=>document.getElementById("transactionLines").textContent.includes("全数量返品済み"));
 if(!await page.locator("#cashPanel").evaluate(x=>x.open))await page.locator("#cashPanel summary").click();await page.waitForFunction(()=>{const x=document.getElementById("cashPanel");return x.open&&!x.hidden&&!document.getElementById("actualCash").disabled});assert.match(await page.locator("#cashTotals").textContent(),/理論現金：1,000円/);await page.locator("#actualCash").fill("1000");await page.locator("#closeDay").click();await page.waitForFunction(()=>document.getElementById("cashDayStatus").textContent.includes("締め済み"));await context.close();console.log("PASS "+name+" tax UI "+basis+" setup, four categories, barcode, discount, checkout recovery, receipt, partial and remaining refund, daily close");
}
const issuerContext=await b.newContext(),ip=await issuerContext.newPage();await ip.goto(origin);
const issuerResult=await ip.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),{makeHistoricalInvoicePracticeDraft}=await import("/pos-dev/core.mjs"),reg="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",opts={registerId:reg,name:"ogb-pos-development-rollover-tax-issuer-test",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true},db=await openJournal(opts),other=await openJournal(opts),check=(x,m)=>{if(!x)throw Error(m)},reject=async f=>{let denied=false;try{await f()}catch{denied=true}check(denied,"Expected rejection")};
 const cat=await db.migrateTaxCatalog(0,"tax-inclusive","tax-catalog-migration-verified"),first={effectiveFrom:"2026-12-01",issuer:{name:"旧練習商店",registrationNumber:"T1234567890123",simplifiedEligible:true}},second={effectiveFrom:"2027-01-01",issuer:{name:"新練習商店",registrationNumber:"T9876543210123",simplifiedEligible:true}};
 const v=await db.saveIssuerProfile(cat.revision,first,"issuer-profile-verified");await reject(()=>other.saveIssuerProfile(cat.revision,second,"issuer-profile-verified"));const date="2026-12-02",id=crypto.randomUUID();await db.openDay(date,1000,"opening-cash-verified");const sale={id,registerId:reg,businessDate:date,createdAt:date+"T01:00:00.000Z",priceBasis:"tax-inclusive",lines:[{sku:"A",name:"商品",unitPrice:110,quantity:1,taxCategory:"standard",discount:0}],received:110};
 await db.prepareTaxSale(sale);await reject(()=>db.saveIssuerProfile(v.revision,second,"issuer-profile-verified"));await db.confirmCash(id,"cash-exchange-verified");await reject(()=>db.saveIssuerProfile(v.revision,{...second,effectiveFrom:date},"issuer-profile-verified"));
 const v2=await db.saveIssuerProfile(v.revision,second,"issuer-profile-verified"),profile=makeHistoricalInvoicePracticeDraft((await db.getEntry(id)).event,v2.issuerHistory,{mode:"simplified",recipient:""});check(profile.issuerName==="旧練習商店"&&profile.issuerEffectiveFrom===first.effectiveFrom,"Historical profile");
 const file=await db.exportFullBackup(),fresh=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-issuer-restored"}),plan=await fresh.previewFullRestore(file);await fresh.restoreFullBackup(plan.token,"restore-full-verified");check(JSON.stringify(await fresh.readCatalog())===JSON.stringify(v2),"Issuer history restored");
 const old=await openJournal({registerId:reg,name:"ogb-pos-development-partial-issuer-refusal",experimentalPartialReturn:true});await reject(()=>old.previewFullRestore(file));old.close();fresh.close();other.close();db.close();return {profiles:v2.issuerHistory.length,revision:v2.revision};
});assert.deepEqual(issuerResult,{profiles:2,revision:3});await issuerContext.close();console.log("PASS "+name+" issuer history persistence, revision conflicts, no retroactive change, historical draft and full restoration");
const invoiceCtx=await b.newContext({acceptDownloads:true}),ipage=await invoiceCtx.newPage();ipage.on("dialog",x=>x.accept());await ipage.goto(origin+"/pos-dev/practice.html#tax");
await ipage.locator("#taxSetupPanel").waitFor({state:"visible"});await ipage.locator("#taxSetupApply").click();await ipage.locator("#checkout").waitFor({state:"visible"});await ipage.locator("#issuerPanel summary").click();assert.match(await ipage.locator("#issuerCurrentInfo").innerText(),/未登録/);assert.equal(await ipage.locator("#issuerSave").isDisabled(),true);await ipage.locator("#issuerName").fill("旧練習商店");await ipage.locator("#issuerNumber").fill("T123");assert.equal(await ipage.locator("#issuerSave").isDisabled(),true);await ipage.locator("#issuerNumber").fill("T1234567890123");await ipage.locator("#issuerSimplified").check();await ipage.locator("#issuerSave").click();await ipage.waitForFunction(()=>document.getElementById("issuerHistoryRows").textContent.includes("旧練習商店")&&!document.getElementById("refresh").disabled);assert.match(await ipage.locator("#issuerCurrentInfo").innerText(),/旧練習商店/);assert.equal(await ipage.locator('[data-issuer-state="current"]').count(),1);await ipage.locator("#issuerName").fill("同日変更不可");assert.equal(await ipage.locator("#issuerSave").isDisabled(),true);const issuerToday=await ipage.locator("#issuerDate").inputValue(),issuerNext=new Date(Date.parse(issuerToday+"T00:00:00Z")+86400000).toISOString().slice(0,10);await ipage.locator("#issuerDate").fill(issuerNext);await ipage.locator("#issuerName").fill("新練習商店");await ipage.locator("#issuerNumber").fill("T9876543210987");await ipage.locator("#issuerSimplified").check();await ipage.locator("#issuerSave").click();await ipage.waitForFunction(()=>document.getElementById("issuerFutureInfo").textContent.includes("1件")&&!document.getElementById("refresh").disabled);assert.match(await ipage.locator("#issuerCurrentInfo").innerText(),/旧練習商店/);assert.equal(await ipage.locator('[data-issuer-state="future"]').count(),1);assert.match(await ipage.locator('[data-issuer-state="future"]').innerText(),/T9876543210987/);assert.match(await ipage.locator('[data-issuer-state="future"]').innerText(),/簡易対象確認済/);
await ipage.locator("#master summary").click();await ipage.locator("#sample").click();await ipage.locator('[data-sku="D001"]').waitFor({state:"visible"});await ipage.locator("#cashPanel summary").click();await ipage.locator("#openingCash").fill("1000");await ipage.locator("#openDay").click();await ipage.waitForFunction(()=>document.getElementById("cashDayStatus").textContent.includes("営業中"));
await ipage.locator('[data-sku="D001"]').click();await ipage.locator('[data-sku="F001"]').click();await ipage.locator("#exactCash").click();await ipage.locator("#prepare").click();await ipage.locator("#pending").waitFor({state:"visible"});await ipage.locator("#confirmCash").click();await ipage.locator('[data-sequence="1"]').click();await ipage.locator("#receiptPreview").click();
await ipage.locator("#invoiceMode").selectOption("standard");await ipage.locator("#invoicePreview").click();await ipage.waitForFunction(()=>document.getElementById("invoiceStatus").textContent.includes("確認できません"));await ipage.locator("#invoiceRecipient").fill("練習購入者");await ipage.locator("#invoicePreview").click();await ipage.waitForFunction(()=>document.getElementById("receiptTitle").textContent==="適格請求書・練習確認");assert.match(await ipage.locator("#receiptLines").textContent(),/旧練習商店/);assert.match(await ipage.locator("#receiptLines").textContent(),/練習購入者/);assert.match(await ipage.locator("#receiptLines").textContent(),/軽減税率対象/);assert.equal(await ipage.locator("#receiptPrint").isDisabled(),true);assert.equal(await ipage.locator("#receipt").getAttribute("data-printable"),"false");await ipage.emulateMedia({media:"print"});assert.equal(await ipage.locator("#receipt").isHidden(),true);await ipage.emulateMedia({media:"screen"});assert.equal(await ipage.locator("#receipt").isVisible(),true);
const saveDoc=ipage.waitForEvent("download");await ipage.locator("#documentSave").click();const savedDoc=await saveDoc,docBytes=await fs.readFile(await savedDoc.path());assert.match(savedDoc.suggestedFilename(),/OGB-POS-PRACTICE-DOCUMENT-1-/);const decodedDoc=JSON.parse(docBytes.toString());assert.equal(decodedDoc.payload.document.recipient,"練習購入者");await ipage.locator("#documentKeep").click();await ipage.waitForFunction(()=>document.getElementById("invoiceStatus").textContent.includes("台帳に保存しました"));await ipage.locator("#documentKeep").click();await ipage.waitForFunction(()=>document.getElementById("invoiceStatus").textContent.includes("保存済み"));
await ipage.locator("#invoiceMode").selectOption("simplified");await ipage.locator("#invoiceRecipient").fill("");await ipage.locator("#invoicePreview").click();await ipage.waitForFunction(()=>document.getElementById("receiptTitle").textContent==="適格簡易請求書・練習確認");await ipage.locator("#invoiceBack").click();assert.equal(await ipage.locator("#receiptPrint").isDisabled(),false);await ipage.locator("#receiptClose").click();
await ipage.locator("#returnReason").selectOption("customer-return");await ipage.locator('[data-return-line="0"]').fill("1");await ipage.locator("#startPartialReturn").click();await ipage.locator("#pending").waitFor({state:"visible"});await ipage.locator("#confirmCash").click();await ipage.locator('[data-sequence="2"]').click();await ipage.locator("#receiptPreview").click();await ipage.locator("#invoiceReview").click();await ipage.waitForFunction(()=>document.getElementById("receiptTitle").textContent==="返還請求書・練習税額確認");assert.match(await ipage.locator("#receiptLines").textContent(),/返金額 400円/);assert.equal(await ipage.locator("#receiptPrint").isDisabled(),true);await ipage.locator("#documentFile").setInputFiles({name:"wrong.json",mimeType:"application/json",buffer:docBytes});await ipage.locator("#documentLoad").click();await ipage.waitForFunction(()=>document.getElementById("invoiceStatus").textContent.includes("読み込めません"));const saveRet=ipage.waitForEvent("download");await ipage.locator("#documentSave").click();const retFile=await saveRet,retBytes=await fs.readFile(await retFile.path());await ipage.locator("#receiptClose").click();
await ipage.reload();await ipage.locator("#checkout").waitFor({state:"visible"});await ipage.locator("#issuerPanel summary").click();assert.match(await ipage.locator("#issuerHistoryRows").textContent(),/旧練習商店/);assert.match(await ipage.locator("#issuerHistoryRows").textContent(),/新練習商店/);assert.match(await ipage.locator("#issuerCurrentInfo").innerText(),/旧練習商店/);await ipage.locator('[data-sequence="1"]').click();await ipage.locator("#receiptPreview").click();await ipage.locator("#documentFile").setInputFiles({name:"saved.json",mimeType:"application/json",buffer:docBytes});await ipage.locator("#documentLoad").click();await ipage.waitForFunction(()=>document.getElementById("invoiceStatus").textContent.includes("元取引と照合しました"));assert.match(await ipage.locator("#receiptLines").textContent(),/練習購入者/);assert.match(await ipage.locator("#receiptLines").textContent(),new RegExp(decodedDoc.payload.id));await ipage.locator("#receiptClose").click();await ipage.locator('[data-sequence="2"]').click();await ipage.locator("#receiptPreview").click();await ipage.locator("#documentFile").setInputFiles({name:"return.json",mimeType:"application/json",buffer:retBytes});await ipage.locator("#documentLoad").click();await ipage.waitForFunction(()=>document.getElementById("invoiceStatus").textContent.includes("元取引と照合しました"));assert.match(await ipage.locator("#receiptLines").textContent(),/返金額 400円/);await ipage.locator("#documentKeep").click();await ipage.waitForFunction(()=>document.getElementById("invoiceStatus").textContent.includes("台帳に保存しました"));await ipage.locator("#receiptClose").click();await ipage.locator("#documentArchivePanel summary").click();await ipage.locator("#documentArchiveList").click();await ipage.waitForFunction(()=>document.getElementById("documentArchiveStatus").textContent.includes("保存済み 2件"));
const archiveResult=await ipage.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),reg="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",opts={registerId:reg,name:"ogb-pos-development-rollover-tax-practice-v1",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true},db=await openJournal(opts),records=await db.readDocumentArchive(),password="test-document-archive-password",file=await db.exportDocumentArchive({password}),full=await db.exportFullBackup(),fresh=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-document-restored"}),reject=async f=>{let denied=false;try{await f()}catch{denied=true}if(!denied)throw Error("Expected rejection")};
 await reject(()=>fresh.previewDocumentArchive(file,{password}));const plan=await fresh.previewFullRestore(full);await fresh.restoreFullBackup(plan.token,"restore-full-verified");await reject(()=>fresh.previewDocumentArchive(file,{password:"wrong-test-password"}));const preview=await fresh.previewDocumentArchive(file,{password});if(preview.added!==2)throw Error("Archive restore count");await fresh.restoreDocumentArchive(preview.token,"practice-document-archive-verified");const restored=await fresh.readDocumentArchive();if(JSON.stringify(restored)!==JSON.stringify(records))throw Error("Archive content changed");const again=await fresh.previewDocumentArchive(file,{password});if(again.duplicates!==2||again.added!==0)throw Error("Duplicate merge");await fresh.restoreDocumentArchive(again.token,"practice-document-archive-verified");const first=restored.records[0];await reject(()=>fresh.saveDocumentRecord({...first,document:{...first.document,total:0}},"practice-document-verified"));const conflict={...first,createdAt:new Date(Date.parse(first.createdAt)+1000).toISOString()};await reject(()=>fresh.saveDocumentRecord(conflict,"practice-document-verified"));fresh.close();const combined=await db.exportCombinedPracticeBackup({password}),target=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-combined-restored"});await reject(()=>target.previewCombinedPracticeRestore(combined,{password:"incorrect-password"}));const previewCombined=await target.previewCombinedPracticeRestore(combined,{password});if(previewCombined.transactions!==2||previewCombined.added!==2)throw Error("Combined preview counts");if((await target.readFull()).journal.entries.length||(await target.readDocumentArchive()).records.length)throw Error("Preview wrote data");await target.restoreCombinedPracticeBackup(previewCombined.token,"practice-combined-restore-verified");if(JSON.stringify(await target.readFull())!==JSON.stringify(await db.readFull())||JSON.stringify(await target.readDocumentArchive())!==JSON.stringify(records))throw Error("Combined restore mismatch");const duplicate=await target.previewCombinedPracticeRestore(combined,{password});if(duplicate.added!==0||duplicate.duplicates!==2)throw Error("Combined duplicate counts");await target.restoreCombinedPracticeBackup(duplicate.token,"practice-combined-restore-verified");const stale=await target.previewCombinedPracticeRestore(combined,{password});await target.saveDocumentRecord({...first,id:crypto.randomUUID()},"practice-document-verified");await reject(()=>target.restoreCombinedPracticeBackup(stale.token,"practice-combined-restore-verified"));target.close();
 const {sealFromFull}=await import("/pos-dev/full-backup.mjs"),{makePracticeDocumentRecord,makeTaxCashRemainingReversal}=await import("/pos-dev/core.mjs"),{inspectRollingCombinedPracticeBackup}=await import("/pos-dev/journal.mjs");
 const source=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-combined-chain"}),seed=await source.previewCombinedPracticeRestore(combined,{password});await source.restoreCombinedPracticeBackup(seed.token,"practice-combined-restore-verified");
 const cash=await source.readCash(),d1=cash.book.days.at(-1).date,d2=new Date(Date.parse(d1+"T00:00:00Z")+86400000).toISOString().slice(0,10),d3=new Date(Date.parse(d2+"T00:00:00Z")+86400000).toISOString().slice(0,10);
 await source.closeDay(d1,cash.totals.expected,cash.totals,"closing-cash-verified");
 const firstPeriod=await sealFromFull([],await source.readFull(),{password}),periods=[firstPeriod.text];const cut=await source.previewPeriodBoundary(periods,{password});await source.activateNextPeriod(cut.token,"experimental-rollover-verified");
 await source.openDay(d2,1000,"opening-cash-verified");const saleId=crypto.randomUUID();await source.prepareTaxSale({id:saleId,registerId:reg,businessDate:d2,createdAt:d2+"T03:00:00.000Z",priceBasis:"tax-inclusive",lines:[{sku:"X",name:"新期間商品",unitPrice:110,quantity:1,taxCategory:"standard",discount:0}],received:110});await source.confirmCash(saleId,"cash-exchange-verified");
 const saleRow=await source.getEntry(saleId),catalog=await source.readCatalog(),newDoc=makePracticeDocumentRecord({id:crypto.randomUUID(),createdAt:d2+"T04:00:00.000Z",mode:"simplified",recipient:""},saleRow,{issuerHistory:catalog.issuerHistory});if(newDoc.document.issuerName!=="新練習商店"||newDoc.document.registrationNumber!=="T9876543210987"||newDoc.document.issuerEffectiveFrom!==d2)throw Error("Future issuer profile not applied on next business day");await source.saveDocumentRecord(newDoc,"practice-document-verified");
 const secondCash=await source.readCash();await source.closeDay(d2,secondCash.totals.expected,secondCash.totals,"closing-cash-verified");const secondPeriod=await source.sealCurrentPeriod(periods,{password});periods.push(secondPeriod.text);const secondCut=await source.previewPeriodBoundary(periods,{password});await source.activateNextPeriod(secondCut.token,"experimental-rollover-verified");await source.openDay(d3,1000,"opening-cash-verified");
 const saleInfo=await source.getTransactionDetail(first.transactionId),request={id:crypto.randomUUID(),registerId:reg,businessDate:d3,createdAt:d3+"T03:00:00.000Z",reason:"customer-return"},quote=makeTaxCashRemainingReversal(request,saleInfo.entry.event,saleInfo.returns.map(r=>r.event));await source.preparePartialReversal({...request,selection:quote.selection},saleInfo.entry.event.id,quote);
 const optsBackup={periodPassword:password,password},chainFile=await source.exportRollingCombinedPracticeBackup(periods,optsBackup),expected=await source.readReportingSnapshot(),expectedDocs=await source.readDocumentArchive();const counts=await inspectRollingCombinedPracticeBackup(periods,chainFile,reg,optsBackup);if(counts.archivedEntries!==3||counts.activeEntries!==0||counts.documents!==3||counts.pendingId!==request.id)throw Error("Rolling combined counts");
 await reject(()=>inspectRollingCombinedPracticeBackup(periods.slice(0,1),chainFile,reg,optsBackup));await reject(()=>inspectRollingCombinedPracticeBackup(periods,chainFile,reg,{...optsBackup,password:"incorrect-password"}));await reject(()=>source.exportCombinedPracticeBackup({password}));await reject(()=>source.exportRollingCombinedPracticeBackup(periods.slice(1),optsBackup));
 const chainTarget=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-combined-chain-restored"}),cp=await chainTarget.previewRollingCombinedPracticeRestore(periods,chainFile,optsBackup);
 if((await chainTarget.readFull()).journal.entries.length|| (await chainTarget.readDocumentArchive()).records.length)throw Error("Combined rolling preview wrote data");
 await chainTarget.restoreRollingCombinedPracticeBackup(cp.token,"practice-rolling-combined-restore-verified");
 if(JSON.stringify(await chainTarget.readReportingSnapshot())!==JSON.stringify(expected)||JSON.stringify(await chainTarget.readDocumentArchive())!==JSON.stringify(expectedDocs))throw Error("Rolling combined restore mismatch");
 await reject(()=>chainTarget.previewRollingCombinedPracticeRestore(periods,chainFile,optsBackup));await chainTarget.confirmCash(request.id,"cash-exchange-verified");const complete=await chainTarget.getTransactionDetail(first.transactionId);if(!complete.balance.fullyReturned||complete.balance.refunded!==940)throw Error("Cross-period pending refund mismatch");
 // Sealed-period document snapshots are read-only and follow the transaction sequence.
 const periodOpts={periodPassword:password,password},periodList=await chainTarget.listDocumentPeriods(periods.slice().reverse(),periodOpts);
 if(JSON.stringify(periodList.map(p=>[p.number,p.sealed,p.count]))!==JSON.stringify([[1,true,2],[2,true,1],[3,false,0]]))throw Error("Document period grouping mismatch");
 const baselineDocs=await chainTarget.readDocumentArchive(),baselineJournal=await chainTarget.readReportingSnapshot(),periodOne=await chainTarget.exportDocumentPeriod(periods,1,periodOpts),periodTwo=await chainTarget.exportDocumentPeriod(periods,2,periodOpts);
 if(!(await chainTarget.verifyDocumentPeriod(periods,1,periodOne.text,periodOpts)).identical||!(await chainTarget.verifyDocumentPeriod(periods,2,periodTwo.text,periodOpts)).identical)throw Error("Document period exact verification");
 await reject(()=>chainTarget.listDocumentPeriods(periods.slice(1),periodOpts));await reject(()=>chainTarget.listDocumentPeriods([...periods,periods[0]],periodOpts));await reject(()=>chainTarget.listDocumentPeriods(periods,{periodPassword:"wrong-period-password"}));await reject(()=>chainTarget.verifyDocumentPeriod(periods,1,periodTwo.text,periodOpts));await reject(()=>chainTarget.verifyDocumentPeriod(periods,1,periodOne.text,{...periodOpts,password:"wrong-document-password"}));await reject(()=>chainTarget.verifyDocumentPeriod(periods,1,"broken",periodOpts));await reject(()=>chainTarget.exportDocumentPeriod(periods,3,periodOpts));await reject(()=>db.listDocumentPeriods(periods,periodOpts));
 if(JSON.stringify(await chainTarget.readDocumentArchive())!==JSON.stringify(baselineDocs)||JSON.stringify(await chainTarget.readReportingSnapshot())!==JSON.stringify(baselineJournal))throw Error("Document period export changed ledger");
 const unverified=await chainTarget.listDocumentPeriodReceipts(periods,periodOpts);
 if(JSON.stringify(unverified.map(x=>x.status))!==JSON.stringify(["unverified","unverified","active"]))throw Error("Initial document receipt status");
 const {encodePracticeArchive:legacyPeriodEncode}=await import("/pos-dev/core.mjs");
 const legacyPeriod=await legacyPeriodEncode({version:1,registerId:reg,records:baselineDocs.records.filter(x=>x.sequence<periodList[0].nextSequence)},reg);
 if((await chainTarget.verifyDocumentPeriod(periods,1,legacyPeriod,{periodPassword:password})).scopeBound!==false)throw Error("Legacy period verification classification");
 await reject(()=>chainTarget.previewDocumentPeriodReceipt(periods,1,legacyPeriod,{periodPassword:password}));
 const scopedPlain=await chainTarget.exportDocumentPeriod(periods,1,{periodPassword:password});
 const scopedValue=JSON.parse(scopedPlain.text);if(scopedValue.payload.scope.number!==1||scopedValue.payload.scope.periodChecksum!==periodList[0].periodChecksum)throw Error("Period scope not embedded");
 scopedValue.payload.scope.number=2;
 await reject(()=>chainTarget.verifyDocumentPeriod(periods,1,JSON.stringify(scopedValue),{periodPassword:password}));
 const periodVolumes=await chainTarget.exportDocumentPeriodVolumes(periods,1,{...periodOpts,maxRows:1}),periodVolumeTexts=periodVolumes.files.map(f=>f.text);
 if(periodVolumes.volumes!==2||!(await chainTarget.verifyDocumentPeriodVolumes(periods,1,periodVolumes.controlText,periodVolumeTexts.slice().reverse(),periodOpts)).scopeBound)throw Error("Period volume exact scope verification");
 await reject(()=>chainTarget.verifyDocumentPeriodVolumes(periods,2,periodVolumes.controlText,periodVolumeTexts,periodOpts));
 await reject(()=>chainTarget.verifyDocumentPeriodVolumes(periods,1,periodVolumes.controlText,periodVolumeTexts.slice(1),periodOpts));
 await reject(()=>chainTarget.verifyDocumentPeriodVolumes(periods,1,periodVolumes.controlText,periodVolumeTexts,{...periodOpts,password:"wrong-password"}));
 const receiptOne=await chainTarget.previewDocumentPeriodVolumeReceipt(periods,1,periodVolumes.controlText,periodVolumeTexts.slice().reverse(),periodOpts);
 if((await chainTarget.listDocumentPeriodReceipts(periods,periodOpts))[0].receipt!==null)throw Error("Receipt preview wrote data");
 await reject(()=>chainTarget.recordDocumentPeriodReceipt(receiptOne.token,"wrong-confirmation"));
 await chainTarget.recordDocumentPeriodReceipt(receiptOne.token,"practice-document-period-receipt-verified");await reject(()=>chainTarget.recordDocumentPeriodReceipt(receiptOne.token,"practice-document-period-receipt-verified"));
 const receiptTwo=await chainTarget.previewDocumentPeriodReceipt(periods,2,periodTwo.text,periodOpts);
 await chainTarget.recordDocumentPeriodReceipt(receiptTwo.token,"practice-document-period-receipt-verified");
 const receiptReader=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-combined-chain-restored"});
 const verifiedReceipts=await receiptReader.listDocumentPeriodReceipts(periods,periodOpts);
 if(JSON.stringify(verifiedReceipts.map(x=>x.status))!==JSON.stringify(["verified-at-check","verified-at-check","active"])||verifiedReceipts[0].receipt.fileChecksum!==receiptOne.fileChecksum)throw Error("Persistent document period receipts");
 const staleReceipt=await chainTarget.previewDocumentPeriodReceipt(periods,1,periodOne.text,periodOpts);
 const lateCopy={...first,id:crypto.randomUUID(),createdAt:d3+"T05:00:00.000Z"};await chainTarget.saveDocumentRecord(lateCopy,"practice-document-verified");
 const returnRow=await chainTarget.getEntry(request.id),returnInfo=await chainTarget.getTransactionDetail(request.id),returnDoc=makePracticeDocumentRecord({id:crypto.randomUUID(),createdAt:d3+"T06:00:00.000Z",mode:"return-review",recipient:""},returnRow,{original:complete.entry.event,priorReturns:complete.returns.filter(r=>r.sequence<returnRow.sequence).map(r=>r.event)});
 await chainTarget.saveDocumentRecord(returnDoc,"practice-document-verified");
 const afterPeriods=await chainTarget.listDocumentPeriods(periods,periodOpts);if(JSON.stringify(afterPeriods.map(p=>p.count))!==JSON.stringify([3,1,1]))throw Error("Late historical copy or cross-period refund grouped incorrectly");
 await reject(()=>chainTarget.verifyDocumentPeriod(periods,1,periodOne.text,periodOpts));if(!(await chainTarget.verifyDocumentPeriod(periods,2,periodTwo.text,periodOpts)).identical)throw Error("Unchanged period verification failed");
 await reject(()=>chainTarget.recordDocumentPeriodReceipt(staleReceipt.token,"practice-document-period-receipt-verified"));
 const changed=await receiptReader.listDocumentPeriodReceipts(periods,periodOpts);if(JSON.stringify(changed.map(x=>x.status))!==JSON.stringify(["stale","verified-at-check","active"]))throw Error("Historical receipt not invalidated");
 await reject(()=>chainTarget.previewDocumentPeriodReceipt(periods,1,periodOne.text,periodOpts));await reject(()=>chainTarget.previewDocumentPeriodReceipt(periods,1,periodTwo.text,periodOpts));await reject(()=>chainTarget.previewDocumentPeriodReceipt(periods,1,periodOne.text,{...periodOpts,password:"wrong-password"}));
 receiptReader.close();
 const newer=await chainTarget.exportDocumentPeriod(periods,1,periodOpts);if(newer.count!==3||!(await chainTarget.verifyDocumentPeriod(periods,1,newer.text,periodOpts)).identical)throw Error("Updated historical period export");
 const refreshed=await chainTarget.previewDocumentPeriodReceipt(periods,1,newer.text,periodOpts);await chainTarget.recordDocumentPeriodReceipt(refreshed.token,"practice-document-period-receipt-verified");
 if((await chainTarget.listDocumentPeriodReceipts(periods,periodOpts))[0].status!=="verified-at-check")throw Error("Receipt refresh failed");
 console.log("PASS "+name+" document period receipt persistence, explicit confirmation, stale preview refusal and independent period invalidation");
 console.log("PASS "+name+" read-only document period grouping, sealed chain checks, encrypted scope verification, late historical copies and cross-period return documents");
 const allBeforeMove=await chainTarget.readDocumentArchive(),moneyBeforeMove=await chainTarget.readReportingSnapshot();
 const layoutBefore=await chainTarget.readDocumentStorageLayout();if(layoutBefore.historical!==0||layoutBefore.total!==5)throw Error("Initial document layout");
 const move=await chainTarget.previewDocumentPeriodReceipt(periods,1,newer.text,periodOpts);
 await reject(()=>chainTarget.relocateDocumentPeriod(move.token,"practice-document-period-receipt-verified"));
 const moved=await chainTarget.relocateDocumentPeriod(move.token,"practice-document-period-relocation-verified");if(moved.moved!==3)throw Error("Historical move count");
 await reject(()=>chainTarget.relocateDocumentPeriod(move.token,"practice-document-period-relocation-verified"));
 const layoutAfter=await chainTarget.readDocumentStorageLayout();if(layoutAfter.version!==5||layoutAfter.historical!==3||layoutAfter.unfiled!==2||layoutAfter.bytes!==layoutBefore.bytes)throw Error("Split document layout");
 const capBefore=layoutBefore.capacity,capAfter=layoutAfter.capacity;
 const perPeriodStorage=await chainTarget.listDocumentPeriodStorage(periods,periodOpts);
 if(JSON.stringify(perPeriodStorage.map(x=>[x.number,x.historical.count,x.unfiled.count,x.allRelocated]))!==JSON.stringify([[1,3,0,true],[2,0,1,false],[3,0,1,false]]))throw Error("Per-period storage layout");
 if(perPeriodStorage[0].historical.recordBytes!==capAfter.historical.recordBytes)throw Error("Per-period storage bytes");
 if(capBefore.historical.count!==0||capAfter.historical.count!==3||capAfter.unfiled.count!==2||capAfter.aggregate.count!==5||capAfter.aggregate.archiveBytes!==layoutAfter.bytes||capAfter.historical.recordBytes+capAfter.unfiled.recordBytes!==capAfter.aggregate.recordBytes||capAfter.aggregate.recordBytes!==capBefore.aggregate.recordBytes||!capAfter.aggregateLimitEnforced||capAfter.unfiled.remainingRecords!==9998)throw Error("Independent document capacity accounting");
 if(capAfter.historical.recordBytes!==allBeforeMove.records.filter(x=>x.sequence<periodList[0].nextSequence).reduce((n,x)=>n+new TextEncoder().encode(JSON.stringify(x)).length,0))throw Error("Historical document bytes mismatch");
 if(JSON.stringify(await chainTarget.readDocumentArchive())!==JSON.stringify(allBeforeMove)||JSON.stringify(await chainTarget.readReportingSnapshot())!==JSON.stringify(moneyBeforeMove))throw Error("Relocation changed records");
 const fastCap=await chainTarget.readDocumentCapacitySummary();if(!fastCap.available||fastCap.version!==5||JSON.stringify(fastCap.historical)!==JSON.stringify(capAfter.historical)||JSON.stringify(fastCap.unfiled)!==JSON.stringify(capAfter.unfiled))throw Error("Persistent area capacity differs from audited capacity");
 const rawAreaDb=await new Promise((resolve,reject)=>{const req=indexedDB.open("ogb-pos-development-rollover-tax-combined-chain-restored",5);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 const readAreaHeader=()=>new Promise((resolve,reject)=>{const tx=rawAreaDb.transaction("state"),req=tx.objectStore("state").get("practice-document-archive-v1");tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error)});
 const writeAreaHeader=value=>new Promise((resolve,reject)=>{const tx=rawAreaDb.transaction("state","readwrite");tx.objectStore("state").put(value,"practice-document-archive-v1");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
 const savedAreaHeader=await readAreaHeader();if(savedAreaHeader.archivedRecordBytes!==capAfter.historical.recordBytes)throw Error("Area bytes not persisted");
 await writeAreaHeader({...savedAreaHeader,archivedRecordBytes:savedAreaHeader.archivedRecordBytes+1});
 await reject(()=>chainTarget.readDocumentStorageLayout());
 await writeAreaHeader({...savedAreaHeader,archivedRecordBytes:-1});
 await reject(()=>chainTarget.readDocumentCapacitySummary());
 const {archivedRecordBytes,...v4AreaHeader}=savedAreaHeader;await writeAreaHeader({...v4AreaHeader,version:4});
 if((await chainTarget.readDocumentCapacitySummary()).available!==false||(await chainTarget.readDocumentStorageLayout()).version!==4)throw Error("Legacy v4 capacity gate");
 const migrateArea=await chainTarget.previewDocumentPeriodReceipt(periods,1,newer.text,periodOpts);
 if((await chainTarget.relocateDocumentPeriod(migrateArea.token,"practice-document-period-relocation-verified")).moved!==0||(await chainTarget.readDocumentCapacitySummary()).version!==5)throw Error("V4 to v5 area migration");
 rawAreaDb.close();
 const found=await chainTarget.getDocumentRecord(first.id);if(JSON.stringify(found)!==JSON.stringify(first))throw Error("Historical direct read");
 const allSearch=await chainTarget.searchDocumentArchive({pageSize:50});if(allSearch.total!==5||allSearch.records.length!==5)throw Error("Split search");
 const existing=await chainTarget.saveDocumentRecord(first,"practice-document-verified");if(existing.duplicates!==1)throw Error("Historical duplicate accepted");
 const sameMove=await chainTarget.previewDocumentPeriodReceipt(periods,1,newer.text,periodOpts);if((await chainTarget.relocateDocumentPeriod(sameMove.token,"practice-document-period-relocation-verified")).moved!==0)throw Error("Repeat move not idempotent");
 const lateAgain={...first,id:crypto.randomUUID(),createdAt:d3+"T07:00:00.000Z"};await chainTarget.saveDocumentRecord(lateAgain,"practice-document-verified");
 if((await chainTarget.readDocumentStorageLayout()).unfiled!==3||(await chainTarget.listDocumentPeriodReceipts(periods,periodOpts))[0].status!=="stale")throw Error("Late copy storage or receipt");
 const afterLateCap=await chainTarget.readDocumentCapacitySummary();if(afterLateCap.historical.recordBytes!==fastCap.historical.recordBytes||afterLateCap.unfiled.recordBytes!==fastCap.unfiled.recordBytes+new TextEncoder().encode(JSON.stringify(lateAgain)).length)throw Error("Late copy area capacity update");
 const latestFile=await chainTarget.exportDocumentPeriodVolumes(periods,1,{...periodOpts,maxRows:2}),lateMove=await chainTarget.previewDocumentPeriodVolumeReceipt(periods,1,latestFile.controlText,latestFile.files.map(x=>x.text),periodOpts);
 if((await chainTarget.relocateDocumentPeriod(lateMove.token,"practice-document-period-relocation-verified")).moved!==1)throw Error("Late copy relocation");
 const afterLateMoveCap=await chainTarget.readDocumentCapacitySummary();if(afterLateMoveCap.aggregate.recordBytes!==afterLateCap.aggregate.recordBytes||afterLateMoveCap.unfiled.recordBytes!==fastCap.unfiled.recordBytes||afterLateMoveCap.historical.recordBytes!==fastCap.historical.recordBytes+new TextEncoder().encode(JSON.stringify(lateAgain)).length)throw Error("Relocation capacity update");
 const beforeRestore=await chainTarget.readDocumentArchive(),backupSplit=await chainTarget.exportDocumentArchive({password}),addPlan=await chainTarget.previewDocumentArchive(backupSplit,{password});if(addPlan.duplicates!==6||addPlan.added!==0)throw Error("Split backup duplicate preview");await chainTarget.restoreDocumentArchive(addPlan.token,"practice-document-archive-verified");
 const splitCombined=await chainTarget.exportRollingCombinedPracticeBackup(periods,periodOpts),splitRestored=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-document-split-restore"});
 const splitPlan=await splitRestored.previewRollingCombinedPracticeRestore(periods,splitCombined,periodOpts);await splitRestored.restoreRollingCombinedPracticeBackup(splitPlan.token,"practice-rolling-combined-restore-verified");
 if(JSON.stringify(await splitRestored.readDocumentArchive())!==JSON.stringify(beforeRestore))throw Error("Split combined restore lost documents");
 const volumes=await chainTarget.exportDocumentArchiveVolumes({password,maxRows:2}),volumeFiles=volumes.files.map(f=>f.text);
 if(volumes.count!==6||volumes.volumes!==3||volumeFiles.length!==4)throw Error("Journal volume export count");
 const volumeCheck=await chainTarget.verifyDocumentArchiveVolumes(volumeFiles.slice().reverse(),{password});
 if(!volumeCheck.identical||volumeCheck.count!==6)throw Error("Journal volume exact verification");
 for(const invalid of [volumeFiles.slice(1),volumeFiles.slice(0,-1),[...volumeFiles,volumeFiles[1]]])await reject(()=>chainTarget.previewDocumentArchiveVolumes(invalid,{password}));
 await reject(()=>chainTarget.previewDocumentArchiveVolumes(volumeFiles,{password:"wrong-password"}));
 const wrongSet=await chainTarget.exportDocumentArchiveVolumes({password,maxRows:2});await reject(()=>chainTarget.previewDocumentArchiveVolumes([volumeFiles[0],wrongSet.files[1].text,...volumeFiles.slice(2)],{password}));
 const volumeTarget=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-document-volume-restore"});
 await reject(()=>volumeTarget.previewDocumentArchiveVolumes(volumeFiles,{password}));
 const journalOnly=await chainTarget.exportRollingBackup(periods,periodOpts),journalPlan=await volumeTarget.previewRollingRestore(periods,journalOnly,periodOpts);
 await volumeTarget.restoreRollingBackup(journalPlan.token,"rolling-restore-verified");
 const volumePlan=await volumeTarget.previewDocumentArchiveVolumes(volumeFiles.slice().reverse(),{password});
 if(volumePlan.added!==6||volumePlan.duplicates!==0||volumePlan.volumes!==3||(await volumeTarget.readDocumentArchive()).records.length!==0)throw Error("Volume preview count or mutation");
 await reject(()=>volumeTarget.restoreDocumentArchive(volumePlan.token,"wrong"));
 await volumeTarget.restoreDocumentArchive(volumePlan.token,"practice-document-archive-verified");
 if(JSON.stringify(await volumeTarget.readDocumentArchive())!==JSON.stringify(beforeRestore))throw Error("Volume restore differs");
 const volumeDuplicate=await volumeTarget.previewDocumentArchiveVolumes(volumeFiles,{password});
 if(volumeDuplicate.added!==0||volumeDuplicate.duplicates!==6)throw Error("Volume duplicate preview");
 const peerCopy={...first,id:crypto.randomUUID(),createdAt:d3+"T08:00:00.000Z"};await volumeTarget.saveDocumentRecord(peerCopy,"practice-document-verified");
 await reject(()=>volumeTarget.restoreDocumentArchive(volumeDuplicate.token,"practice-document-archive-verified"));
 await reject(()=>volumeTarget.verifyDocumentArchiveVolumes(volumeFiles,{password}));
 const separated=await chainTarget.exportRollingSeparatedPracticeBackup(periods,{...periodOpts,maxRows:2}),separatedFiles=separated.files.map(f=>f.text);
 if(separated.documents!==6||separated.historical!==4||separated.unfiled!==2||separatedFiles.length!==4)throw Error("Separated backup counts");
 const exactSeparated=await chainTarget.verifyRollingSeparatedPracticeBackup(periods.slice().reverse(),separated.controlText,separated.activeText,separatedFiles.slice().reverse(),periodOpts);
 if(!exactSeparated.identical||exactSeparated.historical!==4)throw Error("Separated backup verification");
 const separatedTarget=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-separated-restore"});
 const verifySeparated=(control=separated.controlText,active=separated.activeText,files=separatedFiles,options=periodOpts,chain=periods)=>separatedTarget.previewRollingSeparatedPracticeRestore(chain,control,active,files,options);
 await reject(()=>verifySeparated(separated.controlText,separated.activeText,separatedFiles.slice(1)));
 await reject(()=>verifySeparated(separated.controlText,separated.activeText,separatedFiles,{...periodOpts,password:"wrong-password"}));
 await reject(()=>verifySeparated(separated.controlText,journalOnly));
 await reject(()=>verifySeparated("{}",separated.activeText));
 await reject(()=>verifySeparated(separated.controlText,separated.activeText,volumeFiles));
 await reject(()=>verifySeparated(separated.controlText,separated.activeText,separatedFiles,periodOpts,periods.slice(1)));
 const sp=await verifySeparated(separated.controlText,separated.activeText,separatedFiles.slice().reverse());
 if(sp.documents!==6||sp.historical!==4||sp.unfiled!==2||(await separatedTarget.readDocumentArchive()).records.length!==0||(await separatedTarget.readSnapshot()).entries.length!==0)throw Error("Separated preview mutation or counts");
 await reject(()=>separatedTarget.restoreRollingSeparatedPracticeBackup(sp.token,"wrong"));
 await separatedTarget.restoreRollingSeparatedPracticeBackup(sp.token,"practice-rolling-separated-restore-verified");
 await reject(()=>separatedTarget.restoreRollingSeparatedPracticeBackup(sp.token,"practice-rolling-separated-restore-verified"));
 await reject(()=>verifySeparated());
 if(JSON.stringify(await separatedTarget.readDocumentArchive())!==JSON.stringify(beforeRestore)||JSON.stringify(await separatedTarget.readReportingSnapshot())!==JSON.stringify(await chainTarget.readReportingSnapshot())||JSON.stringify(await separatedTarget.readDocumentStorageLayout())!==JSON.stringify(await chainTarget.readDocumentStorageLayout()))throw Error("Separated restore differs");
 const reread=await separatedTarget.verifyRollingSeparatedPracticeBackup(periods,separated.controlText,separated.activeText,separatedFiles,periodOpts);
 if(!reread.identical||(await separatedTarget.listDocumentPeriodReceipts(periods,periodOpts)).some(x=>x.receipt!==null))throw Error("Separated recovery receipt or identity mismatch");
 // Cross the legacy aggregate ceiling with verified historical rows present.
 const {encodePracticeArchive}=await import("/pos-dev/core.mjs");
 const addedCopies=Array.from({length:9995},()=>({...returnDoc,id:crypto.randomUUID()}));
 const bulkText=await encodePracticeArchive({version:1,registerId:reg,records:addedCopies},reg);
 const bulk=await separatedTarget.previewDocumentArchive(bulkText);if(bulk.added!==9995||bulk.total!==10001)throw Error("Expanded archive preview");
 await separatedTarget.restoreDocumentArchive(bulk.token,"practice-document-archive-verified");
 const expandedCap=await separatedTarget.readDocumentCapacitySummary();
 if(expandedCap.version!==6||expandedCap.aggregateLimitEnforced||expandedCap.aggregate.count!==10001||expandedCap.historical.count!==4||expandedCap.unfiled.count!==9997||expandedCap.unfiled.remainingRecords!==3)throw Error("Independent document area limit");
 const expandedSearch=await separatedTarget.searchDocumentArchive({page:999,pageSize:50});
 if(expandedSearch.total!==10001||expandedSearch.records.length!==1||expandedSearch.records[0].id!==beforeRestore.records[0].id)throw Error("Expanded archive search");
 const extraCopies=Array.from({length:4},()=>({...returnDoc,id:crypto.randomUUID()}));
 const overflowText=await encodePracticeArchive({version:1,registerId:reg,records:extraCopies},reg);
 await reject(()=>separatedTarget.previewDocumentArchive(overflowText));
 if((await separatedTarget.readDocumentCapacitySummary()).aggregate.count!==10001)throw Error("Over-capacity preview changed data");
 await reject(()=>separatedTarget.exportDocumentArchive());await reject(()=>separatedTarget.exportRollingCombinedPracticeBackup(periods,periodOpts));
 const expandedBackup=await separatedTarget.exportRollingSeparatedPracticeBackup(periods,{periodPassword:password}),expandedTexts=expandedBackup.files.map(f=>f.text);
 if(expandedBackup.documents!==10001||expandedBackup.historical!==4||expandedTexts.length!==3)throw Error("Expanded backup volume count");
 const expandedTarget=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-expanded-restore"});
 const ep=await expandedTarget.previewRollingSeparatedPracticeRestore(periods,expandedBackup.controlText,expandedBackup.activeText,expandedTexts.slice().reverse(),{periodPassword:password});
 await expandedTarget.restoreRollingSeparatedPracticeBackup(ep.token,"practice-rolling-separated-restore-verified");
 if(JSON.stringify(await expandedTarget.readDocumentCapacitySummary())!==JSON.stringify(expandedCap)||JSON.stringify(await expandedTarget.readDocumentArchive())!==JSON.stringify(await separatedTarget.readDocumentArchive()))throw Error("Expanded restore differs");
 const physicalBefore=await chainTarget.readDocumentArchive(),physicalPlan=await chainTarget.previewDocumentPeriodStorageMigration(periods,periodOpts);
 if(physicalPlan.historical!==4||physicalPlan.periods!==1||physicalPlan.alreadyPartitioned!==0)throw Error("Physical period migration preview");
 await reject(()=>chainTarget.migrateDocumentPeriodStorage(physicalPlan.token,"wrong"));
 const physicalResult=await chainTarget.migrateDocumentPeriodStorage(physicalPlan.token,"practice-document-period-storage-migration-verified");
 if(physicalResult.moved!==4||physicalResult.version!==7||JSON.stringify(await chainTarget.readDocumentArchive())!==JSON.stringify(physicalBefore))throw Error("Physical period migration");
 await reject(()=>chainTarget.migrateDocumentPeriodStorage(physicalPlan.token,"practice-document-period-storage-migration-verified"));
 const physicalAgain=await chainTarget.previewDocumentPeriodStorageMigration(periods,periodOpts);
 if((await chainTarget.migrateDocumentPeriodStorage(physicalAgain.token,"practice-document-period-storage-migration-verified")).moved!==0)throw Error("Physical migration idempotence");
 const p2=await chainTarget.exportDocumentPeriod(periods,2,periodOpts),p2plan=await chainTarget.previewDocumentPeriodReceipt(periods,2,p2.text,periodOpts);
 if((await chainTarget.relocateDocumentPeriod(p2plan.token,"practice-document-period-relocation-verified")).moved!==1)throw Error("Second physical period relocation");
 const physicalStorage=await chainTarget.listDocumentPeriodStorage(periods,periodOpts);
 if(JSON.stringify(physicalStorage.map(x=>[x.number,x.historical.count,x.physicallyPartitioned]))!==JSON.stringify([[1,4,4],[2,1,1],[3,0,0]]))throw Error("Physical period counts");
 const physicalPeer=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-combined-chain-restored",allowCreate:false});
 if((await physicalPeer.readDocumentCapacitySummary()).version!==7||JSON.stringify(await physicalPeer.getDocumentRecord(first.id))!==JSON.stringify(first)||(await physicalPeer.searchDocumentArchive({pageSize:50})).total!==6)throw Error("Physical period restart or search");
 const dupPhysical=await physicalPeer.saveDocumentRecord(first,"practice-document-verified");if(dupPhysical.duplicates!==1)throw Error("Physical duplicate");
 physicalPeer.close();
 const physicalRaw=await new Promise((resolve,reject)=>{const req=indexedDB.open("ogb-pos-development-rollover-tax-combined-chain-restored",5);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 const physicalKeys=await new Promise((resolve,reject)=>{const tx=physicalRaw.transaction("state"),req=tx.objectStore("state").getAllKeys(IDBKeyRange.bound(["practice-document-period-row-v7",0],["practice-document-period-row-v7",Number.MAX_SAFE_INTEGER,"\uffff"]));tx.oncomplete=()=>resolve(req.result);tx.onabort=()=>reject(tx.error)});
 physicalRaw.close();if(physicalKeys.filter(x=>x[1]===1).length!==4||physicalKeys.filter(x=>x[1]===2).length!==1)throw Error("Physical period key separation");
 const physicalBackup=await chainTarget.exportRollingSeparatedPracticeBackup(periods,periodOpts);
 const physicalTexts=physicalBackup.files.map(x=>x.text);
 if(!physicalBackup.periodPartitioned||!(await chainTarget.verifyRollingSeparatedPracticeBackup(periods,physicalBackup.controlText,physicalBackup.activeText,physicalTexts,periodOpts)).identical)throw Error("Physical partition backup content");
 const physicalRestore=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-physical-restore"});
 await reject(()=>physicalRestore.previewRollingSeparatedPracticeRestore(periods,physicalBackup.controlText,physicalBackup.activeText,physicalTexts.slice(1),periodOpts));
 await reject(()=>physicalRestore.previewRollingSeparatedPracticeRestore(periods,physicalBackup.controlText,physicalBackup.activeText,physicalTexts,{...periodOpts,password:"wrong-password"}));
 const plainPhysical=await chainTarget.exportRollingSeparatedPracticeBackup(periods,{periodPassword:password,maxRows:2});
 const control=JSON.parse(plainPhysical.controlText);
 if(control.version!==2||typeof control.payload.periodPlacementChecksum!=="string")throw Error("Physical control version");
 control.payload.periodPlacementChecksum="0".repeat(64);
 control.checksum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(control.payload)))),b=>b.toString(16).padStart(2,"0")).join("");
 await reject(()=>physicalRestore.previewRollingSeparatedPracticeRestore(periods,JSON.stringify(control),plainPhysical.activeText,plainPhysical.files.map(x=>x.text),{periodPassword:password}));
 const physicalPreview=await physicalRestore.previewRollingSeparatedPracticeRestore(periods.slice().reverse(),physicalBackup.controlText,physicalBackup.activeText,physicalTexts.slice().reverse(),periodOpts);
 if(!physicalPreview.periodPartitioned||physicalPreview.historical!==5||physicalPreview.unfiled!==1||(await physicalRestore.readDocumentArchive()).records.length!==0)throw Error("Physical restore preview");
 await reject(()=>physicalRestore.restoreRollingSeparatedPracticeBackup(physicalPreview.token,"wrong"));
 await physicalRestore.restoreRollingSeparatedPracticeBackup(physicalPreview.token,"practice-rolling-separated-restore-verified");
 const physicalRestoredStorage=await physicalRestore.listDocumentPeriodStorage(periods,periodOpts);
 if(JSON.stringify(physicalRestoredStorage)!==JSON.stringify(physicalStorage)||JSON.stringify(await physicalRestore.readDocumentArchive())!==JSON.stringify(await chainTarget.readDocumentArchive())||JSON.stringify(await physicalRestore.readDocumentCapacitySummary())!==JSON.stringify(await chainTarget.readDocumentCapacitySummary())||JSON.stringify(await physicalRestore.readReportingSnapshot())!==JSON.stringify(await chainTarget.readReportingSnapshot()))throw Error("Physical restore mismatch");
 if(!(await physicalRestore.verifyRollingSeparatedPracticeBackup(periods,physicalBackup.controlText,physicalBackup.activeText,physicalTexts,periodOpts)).periodPartitioned)throw Error("Restored physical backup verification");
 // Fill the first sealed area independently of the second, then fill normal storage.
 const longHistoricalCopies=Array.from({length:9996},()=>({...first,id:crypto.randomUUID()}));
 const longHistoryText=await encodePracticeArchive({version:1,registerId:reg,records:longHistoricalCopies},reg);
 const longHistoryPlan=await physicalRestore.previewDocumentArchive(longHistoryText);if(longHistoryPlan.added!==9996)throw Error("Long history preview count");
 await physicalRestore.restoreDocumentArchive(longHistoryPlan.token,"practice-document-archive-verified");
 const historySet=await physicalRestore.exportDocumentPeriodVolumes(periods,1,{periodPassword:password});
 const historyMove=await physicalRestore.previewDocumentPeriodVolumeReceipt(periods,1,historySet.controlText,historySet.files.map(x=>x.text),{periodPassword:password});
 if((await physicalRestore.relocateDocumentPeriod(historyMove.token,"practice-document-period-relocation-verified")).moved!==9996)throw Error("Independent historical period relocation");
 const longHistoryCap=await physicalRestore.readDocumentCapacitySummary();
 if(longHistoryCap.version!==8||longHistoryCap.historical.count!==10001||longHistoryCap.unfiled.count!==1)throw Error("Independent historical period capacity");
 const extraActiveCopies=Array.from({length:9999},()=>({...returnDoc,id:crypto.randomUUID()}));
 const longActiveText=await encodePracticeArchive({version:1,registerId:reg,records:extraActiveCopies},reg),longActivePlan=await physicalRestore.previewDocumentArchive(longActiveText);
 if(longActivePlan.total!==20001)throw Error("Long aggregate preview count");
 await physicalRestore.restoreDocumentArchive(longActivePlan.token,"practice-document-archive-verified");
 const longCap=await physicalRestore.readDocumentCapacitySummary(),longStorage=await physicalRestore.listDocumentPeriodStorage(periods,periodOpts);
 if(longCap.version!==8||longCap.aggregate.count!==20001||longCap.unfiled.remainingRecords!==0||JSON.stringify(longStorage.map(x=>[x.number,x.historical.count,x.unfiled.count]))!==JSON.stringify([[1,10000,0],[2,1,0],[3,0,10000]]))throw Error("Long independent period capacity mismatch");
 await reject(()=>physicalRestore.saveDocumentRecord({...returnDoc,id:crypto.randomUUID()},"practice-document-verified"));
 const longSearch=await physicalRestore.searchDocumentArchive({page:999,pageSize:50});
 if(longSearch.total!==20001||longSearch.records.length!==1||longSearch.records[0].id!==first.id)throw Error("Long archive search mismatch");
 const longBackup=await physicalRestore.exportRollingSeparatedPracticeBackup(periods,{periodPassword:password});
 if(longBackup.documents!==20001||!longBackup.periodPartitioned||longBackup.files.length!==4)throw Error("Long backup partition count");
 const longTarget=await openJournal({...opts,name:"ogb-pos-development-rollover-tax-long-period-restore"});
 const lp=await longTarget.previewRollingSeparatedPracticeRestore(periods,longBackup.controlText,longBackup.activeText,longBackup.files.map(x=>x.text).reverse(),{periodPassword:password});
 await longTarget.restoreRollingSeparatedPracticeBackup(lp.token,"practice-rolling-separated-restore-verified");
 if(JSON.stringify(await longTarget.readDocumentCapacitySummary())!==JSON.stringify(longCap)||JSON.stringify(await longTarget.listDocumentPeriodStorage(periods,periodOpts))!==JSON.stringify(longStorage)||JSON.stringify(await longTarget.readDocumentArchive())!==JSON.stringify(await physicalRestore.readDocumentArchive()))throw Error("Long period restore mismatch");
 longTarget.close();physicalRestore.close();
 expandedTarget.close();separatedTarget.close();volumeTarget.close();splitRestored.close();chainTarget.close();source.close();
 const legacy=await openJournal({registerId:reg,name:"ogb-pos-development-ordinary-combined-refusal"});await reject(()=>legacy.previewCombinedPracticeRestore(combined,{password}));legacy.close();db.close();return records.records.length;
});assert.equal(archiveResult,2);console.log("PASS "+name+" document period grouping, persistent receipt verification, atomic historical row relocation, search, duplicate prevention, combined recovery, encrypted multi-volume journal restore, persistent area capacity, v4 migration, atomic separated-layout recovery 10001 actual stored documents with independent limits, period-bound backup, multi-volume period verification and physical period key migration and physical period backup recovery and 20001 actual documents across independent periods");

 // Exercise the document partition UI, restoring the original transaction ledger first.
 await ipage.locator("#documentArchivePartsPassword").fill("document-parts-ui-password");await ipage.locator("#documentArchivePartsRepeat").fill("wrong-password-repeat");await ipage.locator("#documentArchivePartsCreate").click();await ipage.waitForFunction(()=>document.getElementById("documentArchivePartsSaveStatus").textContent.includes("一致しません"));assert.equal(await ipage.locator("#documentArchivePartsPassword").inputValue(),"");
 await ipage.locator("#documentArchivePartsPassword").fill("document-parts-ui-password");await ipage.locator("#documentArchivePartsRepeat").fill("document-parts-ui-password");await ipage.locator("#documentArchivePartsCreate").click();await ipage.waitForFunction(()=>document.getElementById("documentArchivePartsSaveStatus").textContent.includes("2件 ／ 2ファイル作成"));assert.equal(await ipage.locator("#documentArchivePartsPassword").inputValue(),"");assert.equal(await ipage.locator("#documentArchivePartsRepeat").inputValue(),"");
 const docParts=[];for(let i=0;i<2;i++){const waiting=ipage.waitForEvent("download");await ipage.locator("#documentArchivePartsDownloads button").nth(i).click();const downloaded=await waiting,buffer=await fs.readFile(await downloaded.path());assert.match(downloaded.suggestedFilename(),/OGB-POS-DOC-/);assert.match(buffer.toString(),/ogb-pos-development-encrypted/);docParts.push({name:downloaded.suggestedFilename(),mimeType:"application/json",buffer})}
 const docFull=await ipage.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-rollover-tax-practice-v1",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true});try{return await db.exportFullBackup()}finally{db.close()}});
 const docCtx=await b.newContext(),dp=await docCtx.newPage();dp.on("dialog",x=>x.accept());await dp.goto(origin+"/pos-dev/practice.html#tax");await dp.locator("#taxSetupPanel").waitFor({state:"visible"});await dp.locator("#backupPanel > summary").click();await dp.locator("#restoreFile").setInputFiles({name:"transactions.json",mimeType:"application/json",buffer:Buffer.from(docFull)});await dp.locator("#previewBackup").click();await dp.locator("#applyBackup").click();await dp.locator("#checkout").waitFor({state:"visible"});await dp.locator("#documentArchivePanel summary").click();
 const docInput=dp.locator("#documentArchivePartsFiles"),docPw=dp.locator("#documentArchivePartsReadPassword"),docCheck=dp.locator("#documentArchivePartsPreview"),docApply=dp.locator("#documentArchivePartsApply");
 async function docPartCheck(files,password,expected){await docInput.setInputFiles(files);await docPw.fill(password);await docCheck.click();await dp.waitForFunction(expected=>document.getElementById("documentArchivePartsStatus").textContent.includes(expected),expected);assert.equal(await docPw.inputValue(),"")}
 await docPartCheck(docParts.slice(1),"document-parts-ui-password","照合できません");assert.equal(await docApply.isDisabled(),true);
 await docPartCheck(docParts,"wrong-document-password","照合できません");assert.equal(await docApply.isDisabled(),true);
 await docPartCheck([docParts[0],docParts[1],docParts[1]],"document-parts-ui-password","照合できません");assert.equal(await docApply.isDisabled(),true);
 await docPartCheck([docParts[0],{...docParts[1],buffer:Buffer.from("broken")}],"document-parts-ui-password","照合できません");assert.equal(await docApply.isDisabled(),true);
 await docPartCheck(docParts.slice().reverse(),"document-parts-ui-password","追加 2件");await dp.locator("#documentArchiveList").click();await dp.waitForFunction(()=>document.getElementById("documentArchiveStatus").textContent.includes("保存済み 0件"));await docInput.setInputFiles(docParts);assert.equal(await docApply.isDisabled(),true);
 await docPartCheck(docParts,"document-parts-ui-password","追加 2件");await docPw.fill("changed-password");assert.equal(await docApply.isDisabled(),true);
 await docPartCheck(docParts,"document-parts-ui-password","追加 2件");await docApply.click();await dp.waitForFunction(()=>document.getElementById("documentArchivePartsStatus").textContent.includes("追加復元完了"));await dp.waitForFunction(()=>document.getElementById("documentArchiveStatus").textContent.includes("保存済み 2件"));
 await docPartCheck(docParts,"document-parts-ui-password","現在の全帳票とID・内容が一致");await docApply.click();await dp.waitForFunction(()=>document.getElementById("documentArchivePartsStatus").textContent.includes("追加復元完了：追加 0件 ／ 重複 2件"));assert.match(await dp.locator("#documentAreaCapacityRows").textContent(),/通常帳票：2件/);
 await dp.locator("#documentArchivePartsPassword").fill("document-volumes-ui-password");await dp.locator("#documentArchivePartsRepeat").fill("document-volumes-ui-password");await dp.locator("#documentArchiveVolumesCreate").click();
 await dp.waitForFunction(()=>document.getElementById("documentArchivePartsSaveStatus").textContent.includes("2件 ／ 2ファイル作成"));
 const docVolumes=[];for(let i=0;i<2;i++){const waiting=dp.waitForEvent("download");await dp.locator("#documentArchivePartsDownloads button").nth(i).click();const downloaded=await waiting;docVolumes.push({name:downloaded.suggestedFilename(),mimeType:"application/json",buffer:await fs.readFile(await downloaded.path())})}
 await docInput.setInputFiles(docVolumes.slice(1));await docPw.fill("document-volumes-ui-password");await dp.locator("#documentArchiveVolumesPreview").click();await dp.waitForFunction(()=>document.getElementById("documentArchivePartsStatus").textContent.includes("照合できません"));assert.equal(await docApply.isDisabled(),true);
 await docInput.setInputFiles(docVolumes.slice().reverse());await docPw.fill("document-volumes-ui-password");await dp.locator("#documentArchiveVolumesPreview").click();await dp.waitForFunction(()=>document.getElementById("documentArchivePartsStatus").textContent.includes("現在の全帳票とID・内容が一致"));assert.equal(await docPw.inputValue(),"");await docApply.click();await dp.waitForFunction(()=>document.getElementById("documentArchivePartsStatus").textContent.includes("追加復元完了：追加 0件 ／ 重複 2件"));
 await docCtx.close();console.log("PASS "+name+" document partition and volume UI encrypted individual downloads, missing duplicate corrupted and wrong-password refusal, read-only preview, invalidation, additive and duplicate restore, capacity display");
await ipage.locator("#backupPanel > summary").click();await ipage.locator("#combinedPassword").fill("combined-ui-test-password");await ipage.locator("#combinedRepeat").fill("combined-ui-test-password");const cd=ipage.waitForEvent("download");await ipage.locator("#combinedSave").click();const cf=await cd,cb=await fs.readFile(await cf.path());assert.match(cf.suggestedFilename(),/PRACTICE-COMBINED/);assert.match(cb.toString(),/ogb-pos-development-encrypted/);
const restoreContext=await b.newContext(),rp=await restoreContext.newPage();rp.on("dialog",x=>x.accept());await rp.goto(origin+"/pos-dev/practice.html#tax");await rp.locator("#taxSetupPanel").waitFor({state:"visible"});await rp.locator("#backupPanel > summary").click();await rp.locator("#combinedFile").setInputFiles({name:"combined.json",mimeType:"application/json",buffer:cb});await rp.locator("#combinedRestorePassword").fill("wrong-ui-test-password");await rp.locator("#combinedCheck").click();await rp.waitForFunction(()=>document.getElementById("combinedStatus").textContent.includes("中止"));assert.equal(await rp.locator("#combinedApply").isDisabled(),true);
await rp.locator("#combinedRestorePassword").fill("combined-ui-test-password");await rp.locator("#combinedCheck").click();await rp.waitForFunction(()=>document.getElementById("combinedStatus").textContent.includes("帳票 2件"));assert.equal(await rp.locator("#checkout").isHidden(),true);await rp.locator("#combinedApply").click();await rp.waitForFunction(()=>document.getElementById("combinedStatus").textContent.includes("復元が完了"));await rp.locator("#checkout").waitFor({state:"visible"});await rp.locator("#documentArchivePanel summary").click();await rp.locator("#documentArchiveList").click();await rp.waitForFunction(()=>document.getElementById("documentArchiveStatus").textContent.includes("保存済み 2件"));assert.match(await rp.locator("#historyRows").textContent(),/400円/);
await rp.goto(origin);await rp.evaluate(async()=>{await new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase("ogb-pos-development-rollover-tax-practice-v1");r.onsuccess=resolve;r.onerror=reject;r.onblocked=()=>reject(Error("Delete blocked"))})});await rp.goto(origin+"/pos-dev/practice.html#tax");await rp.waitForFunction(()=>localStorage.getItem("ogb-pos-practice-tax-marker-v1")==="rolling-initial-restore-required");await rp.locator("#backupPanel > summary").click();await rp.locator("#combinedFile").setInputFiles({name:"combined.json",mimeType:"application/json",buffer:cb});await rp.locator("#combinedRestorePassword").fill("combined-ui-test-password");await rp.locator("#combinedCheck").click();await rp.waitForFunction(()=>document.getElementById("combinedStatus").textContent.includes("消失復旧用"));assert.equal(await rp.locator("#checkout").isHidden(),true);await rp.locator("#combinedApply").click();await rp.waitForFunction(()=>document.getElementById("combinedStatus").textContent.includes("復元が完了"));await rp.locator("#checkout").waitFor({state:"visible"});await rp.locator("#documentArchivePanel summary").click();await rp.locator("#documentArchiveList").click();await rp.waitForFunction(()=>document.getElementById("documentArchiveStatus").textContent.includes("保存済み 2件"));// Use the restored tax register to verify the full long-term operation path.
await rp.evaluate(async()=>{const {openJournal}=await import("/pos-dev/journal.mjs"),db=await openJournal({registerId:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name:"ogb-pos-development-rollover-tax-practice-v1",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true}),cash=await db.readCash();await db.closeDay(cash.book.days.at(-1).date,cash.totals.expected,cash.totals,"closing-cash-verified");db.close()});
await rp.reload();await rp.locator("#checkout").waitFor({state:"visible"});await rp.locator("#rollingPanel summary").click();
const pd=rp.waitForEvent("download");await rp.locator("#rollingSeal").click();const periodFile=await pd,periodBytes=await fs.readFile(await periodFile.path());
await rp.locator("#rollingFiles").setInputFiles({name:"period.json",mimeType:"application/json",buffer:periodBytes});await rp.locator("#rollingCheck").click();await rp.locator("#rollingActivate").click();await rp.waitForFunction(()=>document.getElementById("rollingHead").textContent.includes("現行期間 2"));
await rp.locator("#backupPanel").waitFor({state:"hidden"});
if(!await rp.locator("#documentArchivePanel").evaluate(e=>e.open))await rp.locator("#documentArchivePanel summary").click();
await rp.locator("#documentPeriodStorageCheck").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodStorageStatus").textContent.includes("照合完了"));assert.match(await rp.locator("#documentPeriodStorageRows").textContent(),/第1確定期間/);
await rp.locator("#documentPeriodPassword").fill("period-ui-password");await rp.locator("#documentPeriodRepeat").fill("period-ui-password");await rp.locator("#documentPeriodCreate").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodSaveStatus").textContent.includes("3ファイル作成"));
const uiPeriodFiles=[];for(let i=0;i<3;i++){const waiting=rp.waitForEvent("download");await rp.locator("#documentPeriodDownloads button").nth(i).click();const dl=await waiting;uiPeriodFiles.push({name:dl.suggestedFilename(),mimeType:"application/json",buffer:await fs.readFile(await dl.path())})}
await rp.locator("#documentPeriodControl").setInputFiles(uiPeriodFiles[0]);await rp.locator("#documentPeriodFiles").setInputFiles(uiPeriodFiles.slice(2));await rp.locator("#documentPeriodReadPassword").fill("period-ui-password");await rp.locator("#documentPeriodVerify").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodActionStatus").textContent.includes("照合できません"));assert.equal(await rp.locator("#documentPeriodRelocate").isDisabled(),true);
await rp.locator("#documentPeriodFiles").setInputFiles(uiPeriodFiles.slice(1).reverse());await rp.locator("#documentPeriodReadPassword").fill("period-ui-password");await rp.locator("#documentPeriodVerify").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodActionStatus").textContent.includes("照合完了"));await rp.locator("#documentPeriodNumber").fill("2");assert.equal(await rp.locator("#documentPeriodRelocate").isDisabled(),true);await rp.locator("#documentPeriodNumber").fill("1");await rp.locator("#documentPeriodReadPassword").fill("period-ui-password");await rp.locator("#documentPeriodVerify").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodActionStatus").textContent.includes("照合完了"));await rp.locator("#documentPeriodRelocate").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodActionStatus").textContent.includes("分離保管完了"));assert.match(await rp.locator("#documentAreaCapacityRows").textContent(),/過去帳票（合計）：2件/);
await rp.locator("#documentPeriodMigrationCheck").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodMigrationStatus").textContent.includes("移行対象確認"));await rp.locator("#documentPeriodMigrationApply").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodMigrationStatus").textContent.includes("移行完了：2件"));await rp.locator("#documentPeriodStorageCheck").click();await rp.waitForFunction(()=>document.getElementById("documentPeriodStorageStatus").textContent.includes("照合完了"));assert.match(await rp.locator("#documentPeriodStorageRows").textContent(),/期間別保管 2件/);
console.log("PASS "+name+" period document UI encrypted download, missing file refusal, selection invalidation, confirmed relocation and physical migration");
await rp.locator("#rollingActivePassword").fill("rolling-combined-ui-password");await rp.locator("#rollingActiveRepeat").fill("rolling-combined-ui-password");const rd=rp.waitForEvent("download");await rp.locator("#rollingCombinedSave").click();const rollingCombinedFile=await rd,rollingCombinedBytes=await fs.readFile(await rollingCombinedFile.path());assert.match(rollingCombinedFile.suggestedFilename(),/ROLLING-COMBINED/);
await rp.locator("#rollingActiveFile").setInputFiles({name:"combined-active.json",mimeType:"application/json",buffer:rollingCombinedBytes});await rp.locator("#rollingActivePassword").fill("rolling-combined-ui-password");await rp.locator("#rollingCombinedVerify").click();await rp.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("取引・帳票の完全一致"));
await rp.locator("#rollingActivePassword").fill("rolling-combined-ui-password");await rp.locator("#rollingCombinedCheck").click();await rp.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("処理を中止"));assert.equal(await rp.locator("#rollingCombinedApply").isDisabled(),true);
await rp.locator("#rollingActivePassword").fill("separated-ui-password");await rp.locator("#rollingActiveRepeat").fill("separated-ui-password");await rp.locator("#rollingSeparatedSave").click();await rp.waitForFunction(()=>document.getElementById("rollingSeparatedSaveStatus").textContent.includes("4ファイル作成"));
const separatedUiFiles=[];for(let i=0;i<4;i++){const waiting=rp.waitForEvent("download");await rp.locator("#rollingSeparatedDownloads button").nth(i).click();const dl=await waiting;separatedUiFiles.push({name:dl.suggestedFilename(),mimeType:"application/json",buffer:await fs.readFile(await dl.path())})}
async function separatedUiInputs(page,files=separatedUiFiles.slice(2).reverse(),password="separated-ui-password"){await page.locator("#rollingFiles").setInputFiles({name:"period.json",mimeType:"application/json",buffer:periodBytes});await page.locator("#rollingSeparatedControl").setInputFiles(separatedUiFiles[0]);await page.locator("#rollingSeparatedActive").setInputFiles(separatedUiFiles[1]);await page.locator("#rollingSeparatedFiles").setInputFiles(files);await page.locator("#rollingActivePassword").fill(password)}
await separatedUiInputs(rp);await rp.locator("#rollingSeparatedVerify").click();await rp.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("完全一致を確認"));
const separatedUiContext=await b.newContext(),sui=await separatedUiContext.newPage();sui.on("dialog",x=>x.accept());await sui.goto(origin+"/pos-dev/practice.html#tax");await sui.locator("#taxSetupPanel").waitFor({state:"visible"});await sui.locator("#rollingPanel summary").click();
await separatedUiInputs(sui,separatedUiFiles.slice(3));await sui.locator("#rollingSeparatedCheck").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("処理を中止"));assert.equal(await sui.locator("#rollingSeparatedApply").isDisabled(),true);
await separatedUiInputs(sui,undefined,"wrong-password");await sui.locator("#rollingSeparatedCheck").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("処理を中止"));assert.equal(await sui.locator("#rollingSeparatedApply").isDisabled(),true);
await separatedUiInputs(sui);await sui.locator("#rollingSeparatedCheck").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("まだ台帳を変更していません"));await sui.locator("#rollingSeparatedFiles").setInputFiles(separatedUiFiles.slice(2));assert.equal(await sui.locator("#rollingSeparatedApply").isDisabled(),true);
await separatedUiInputs(sui);await sui.locator("#rollingSeparatedCheck").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("帳票 2件"));await sui.locator("#rollingSeparatedApply").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("復元が完了"));assert.equal(await sui.evaluate(()=>localStorage.getItem("ogb-pos-practice-tax-marker-v1")),"initialized");
await sui.goto(origin);await sui.evaluate(()=>new Promise((resolve,reject)=>{const q=indexedDB.deleteDatabase("ogb-pos-development-rollover-tax-practice-v1");q.onsuccess=resolve;q.onerror=reject;q.onblocked=()=>reject(Error("Delete blocked"))}));await sui.goto(origin+"/pos-dev/practice.html#tax");await sui.waitForFunction(()=>localStorage.getItem("ogb-pos-practice-tax-marker-v1")==="restore-required");await sui.locator("#rollingPanel summary").click();
await separatedUiInputs(sui);await sui.locator("#rollingSeparatedCheck").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("消失復旧用"));assert.equal(await sui.locator("#checkout").isHidden(),true);await sui.locator("#rollingSeparatedApply").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("復元が完了"));await sui.locator("#checkout").waitFor({state:"visible"});await separatedUiInputs(sui);await sui.locator("#rollingSeparatedVerify").click();await sui.waitForFunction(()=>document.getElementById("rollingSeparatedStatus").textContent.includes("期間別配置あり"));await separatedUiContext.close();console.log("PASS "+name+" separated rolling UI encrypted downloads, missing and wrong-password refusal, invalidation, empty and missing database recovery");
const longContext=await b.newContext(),lp=await longContext.newPage();lp.on("dialog",x=>x.accept());await lp.goto(origin+"/pos-dev/practice.html#tax");await lp.locator("#taxSetupPanel").waitFor({state:"visible"});await lp.locator("#rollingPanel summary").click();
async function longFiles(page){await page.locator("#rollingFiles").setInputFiles({name:"period.json",mimeType:"application/json",buffer:periodBytes});await page.locator("#rollingActiveFile").setInputFiles({name:"combined-active.json",mimeType:"application/json",buffer:rollingCombinedBytes});await page.locator("#rollingActivePassword").fill("rolling-combined-ui-password")}
await longFiles(lp);await lp.locator("#rollingRestoreCheck").click();await lp.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("処理を中止"));assert.equal(await lp.locator("#rollingRestoreApply").isDisabled(),true);await lp.locator("#rollingActivePassword").fill("rolling-combined-ui-password");await lp.locator("#rollingCombinedCheck").click();await lp.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("帳票 2件"));assert.equal(await lp.locator("#rollingRestoreApply").isDisabled(),true);await lp.locator("#rollingCombinedApply").click();await lp.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("取引・帳票の復元が完了"));assert.equal(await lp.evaluate(()=>localStorage.getItem("ogb-pos-practice-tax-marker-v1")),"initialized");await lp.locator("#documentArchivePanel summary").click();await lp.locator("#documentArchiveList").click();await lp.waitForFunction(()=>document.getElementById("documentArchiveStatus").textContent.includes("保存済み 2件"));
await lp.goto(origin);await lp.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.deleteDatabase("ogb-pos-development-rollover-tax-practice-v1");r.onsuccess=resolve;r.onerror=reject;r.onblocked=()=>reject(Error("Delete blocked"))}));await lp.goto(origin+"/pos-dev/practice.html#tax");await lp.waitForFunction(()=>localStorage.getItem("ogb-pos-practice-tax-marker-v1")==="restore-required");await lp.locator("#rollingPanel summary").click();await longFiles(lp);await lp.locator("#rollingCombinedCheck").click();await lp.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("消失復旧用"));assert.equal(await lp.locator("#checkout").isHidden(),true);await lp.locator("#rollingCombinedApply").click();await lp.waitForFunction(()=>document.getElementById("rollingStatus").textContent.includes("取引・帳票の復元が完了"));await lp.locator("#checkout").waitFor({state:"visible"});await lp.locator("#documentArchivePanel summary").click();await lp.locator("#documentArchiveList").click();await lp.waitForFunction(()=>document.getElementById("documentArchiveStatus").textContent.includes("保存済み 2件"));// Load more than the former 2,000-copy ceiling, without changing the transaction ledger.
const large=await lp.evaluate(async()=>{
 const {openJournal}=await import("/pos-dev/journal.mjs"),{encodePracticeArchive,PRACTICE_ARCHIVE_LIMITS}=await import("/pos-dev/core.mjs"),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",db=await openJournal({registerId,name:"ogb-pos-development-rollover-tax-practice-v1",experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true}),a=await db.readDocumentArchive(),before=await db.readReportingSnapshot(),first=a.records.find(r=>r.mode==="standard");
 const records=Array.from({length:2100},()=>({...first,id:crypto.randomUUID()})),text=await encodePracticeArchive({version:1,registerId,records},registerId),start=performance.now(),plan=await db.previewDocumentArchive(text);await db.restoreDocumentArchive(plan.token,"practice-document-archive-verified");const importMs=performance.now()-start;
 const p=await db.searchDocumentArchive({query:"練習購入者",page:2,pageSize:50}),last=await db.searchDocumentArchive({query:"練習購入者",page:999,pageSize:50});if(p.total!==2102||p.matches!==2101||p.records.length!==50||last.page!==43||last.records.length!==1)throw Error("Large archive pagination mismatch");
 if(JSON.stringify(await db.readReportingSnapshot())!==JSON.stringify(before))throw Error("Documents changed transaction journal");
 const saved=await db.getDocumentRecord(p.records[0].id);if(saved.id!==p.records[0].id)throw Error("Document read mismatch");
 // Confirm a v1 on-device array upgrades without loss; a stale client sees a v2
 // header rather than an empty archive. Use a separate disposable register.
 const legacyName="ogb-pos-development-rollover-tax-doc-array-migration",source=await openJournal({registerId,name:legacyName,experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true});
 const full=await db.readReportingSnapshot(),{encodeFull}=await import("/pos-dev/full-backup.mjs"),oldFile=await encodeFull(full.archived),seed=await source.previewFullRestore(oldFile);await source.restoreFullBackup(seed.token,"restore-full-verified");source.close();
 const rawDb=await new Promise((resolve,reject)=>{const req=indexedDB.open(legacyName,5);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 await new Promise((resolve,reject)=>{const tx=rawDb.transaction("state","readwrite");tx.objectStore("state").put({version:1,registerId,records:a.records},"practice-document-archive-v1");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});rawDb.close();
 const migrated=await openJournal({registerId,name:legacyName,experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true}),other=await openJournal({registerId,name:legacyName,experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true});
 if(JSON.stringify(await migrated.readDocumentArchive())!==JSON.stringify(a))throw Error("Legacy array read mismatch");
 const one={...first,id:crypto.randomUUID()},two={...first,id:crypto.randomUUID()};await Promise.all([migrated.saveDocumentRecord(one,"practice-document-verified"),other.saveDocumentRecord(two,"practice-document-verified")]);
 const now=await migrated.readDocumentArchive();if(now.records.length!==4||JSON.stringify(now.records.slice(0,2))!==JSON.stringify(a.records)||!now.records.some(r=>r.id===one.id)||!now.records.some(r=>r.id===two.id))throw Error("Atomic migration or concurrent append failed");
 const repeat=await migrated.saveDocumentRecord(one,"practice-document-verified");if(repeat.duplicates!==1||repeat.added!==0)throw Error("Row duplicate mismatch");migrated.close();other.close();
 const inspect=await new Promise((resolve,reject)=>{const req=indexedDB.open(legacyName,5);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});const stored=await new Promise((resolve,reject)=>{const tx=inspect.transaction("state","readonly"),store=tx.objectStore("state"),req=store.get("practice-document-archive-v1"),count=store.count(IDBKeyRange.bound(["practice-document-row-v2",""],["practice-document-row-v2","\uffff"]));tx.oncomplete=()=>resolve({header:req.result,rows:count.result});tx.onabort=()=>reject(tx.error)});inspect.close();if(stored.header.version!==3||stored.header.count!==4||stored.rows!==4)throw Error("Row storage mismatch");
 // Downgrade only the synthetic test DB to a genuine v2 layout to test upgrade.
 const raw2=await new Promise((resolve,reject)=>{const req=indexedDB.open(legacyName,5);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 await new Promise((resolve,reject)=>{const tx=raw2.transaction("state","readwrite"),store=tx.objectStore("state");store.delete(IDBKeyRange.bound(["practice-document-index-v3",1],["practice-document-index-v3",10000]));store.put({...stored.header,version:2},"practice-document-archive-v1");tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});raw2.close();
 const upgrade=await openJournal({registerId,name:legacyName,experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true});if(JSON.stringify(await upgrade.readDocumentArchive())!==JSON.stringify(now))throw Error("Version 2 archive compatibility");
 await upgrade.saveDocumentRecord(one,"practice-document-verified");const page=await upgrade.searchDocumentArchive({query:"練習購入者",pageSize:1});if(page.total!==4||page.matches!==3||page.records.length!==1)throw Error("Version 2 index migration mismatch");upgrade.close();
 const raw3=await new Promise((resolve,reject)=>{const req=indexedDB.open(legacyName,5);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
 await new Promise((resolve,reject)=>{const tx=raw3.transaction("state","readwrite"),store=tx.objectStore("state"),req=store.get(["practice-document-index-v3",1]);req.onsuccess=()=>store.put({...req.result,recipient:"改変"},["practice-document-index-v3",1]);tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});raw3.close();
 const corrupted=await openJournal({registerId,name:legacyName,experimentalRollover:true,experimentalPartialReturn:true,experimentalTax:true});let refused=0;for(const action of [()=>corrupted.readDocumentArchive(),()=>corrupted.getDocumentRecord(a.records[0].id),()=>corrupted.searchDocumentArchive({query:"改変"})]){try{await action()}catch{refused++}}corrupted.close();if(refused!==3)throw Error("Corrupted index was accepted");
 const searchStart=performance.now();const indexed=await db.searchDocumentArchive({query:"練習購入者",page:2,pageSize:50});const searchMs=performance.now()-searchStart;if(indexed.records.length!==50)throw Error("Indexed search page mismatch");
 const partPassword="partition-document-test-123",parts=await db.exportDocumentArchiveParts({password:partPassword,maxRows:1000}),partTexts=parts.files.map(f=>f.text);
 let partRefused=0;for(const action of [()=>db.previewDocumentArchiveParts(partTexts.slice(1),{password:partPassword}),()=>db.previewDocumentArchiveParts(partTexts,{password:"wrong-password-123"})]){try{await action()}catch{partRefused++}}
 if(partRefused!==2)throw Error("Invalid partition accepted");const partPlan=await db.previewDocumentArchiveParts(partTexts.slice().reverse(),{password:partPassword});if(partPlan.added!==0||partPlan.duplicates!==2102)throw Error("Partition duplicate count");await db.restoreDocumentArchive(partPlan.token,"practice-document-archive-verified");
 const next={...first,id:crypto.randomUUID()},startSave=performance.now();await db.saveDocumentRecord(next,"practice-document-verified");const appendMs=performance.now()-startSave;if((await db.getDocumentRecord(next.id)).id!==next.id)throw Error("Independent append missing");db.close();return {count:p.total,bytes:p.bytes,importMs,appendMs,searchMs,limit:PRACTICE_ARCHIVE_LIMITS.records,migrationRows:stored.rows,indexCorruptionRefused:refused,partitionFiles:parts.files.length};
});assert.equal(large.count,2102);assert.equal(large.migrationRows,4);assert.equal(large.indexCorruptionRefused,3);assert.equal(large.partitionFiles,4);console.log("PASS "+name+" legacy document array and v2 migration, concurrent row append, compact search index and corruption refusal");console.log("POS_DOCUMENT_ARCHIVE "+name+" "+JSON.stringify(large));
await lp.locator("#documentArchiveSearch").fill("練習購入者");await lp.locator("#documentArchiveList").click();await lp.waitForFunction(()=>document.getElementById("documentArchivePage").textContent.includes("1 / 43"));await lp.locator("#documentArchiveNext").click();await lp.waitForFunction(()=>document.getElementById("documentArchivePage").textContent.includes("2 / 43"));assert.equal(await lp.locator("#documentArchiveRows .history-row").count(),50);await lp.locator("#documentArchivePrev").click();await lp.waitForFunction(()=>document.getElementById("documentArchivePage").textContent.includes("1 / 43"));await longContext.close();
await restoreContext.close();console.log("PASS "+name+" combined backup UI encrypted save, read-only preview, new and missing database restore");console.log("PASS "+name+" rolling combined UI save, exact verification, wrong format and occupied refusal, new and lost device recovery");await invoiceCtx.close();console.log("PASS "+name+" portable practice document save and reload, wrong transaction refusal, unchanged copy ID and return review restore");console.log("PASS "+name+" practice document archive persistence, idempotency, encrypted batch restore, missing transaction and conflict refusal");console.log("PASS "+name+" combined practice backup, atomic restore, old formats, stale preview and ordinary journal refusal");console.log("PASS "+name+" rolling combined backup through two boundaries, encrypted chain, archived documents, pending refund restore and missing file refusal");console.log("PASS "+name+" issuer settings UI, standard/simplified draft, recipient gate, return tax review, print refusal and reload");}
}finally{await b.close()}}}finally{server.close()}
