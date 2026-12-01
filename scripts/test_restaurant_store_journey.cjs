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

// Fresh store, real UI entry. No sample buttons or direct injection of source records.
async function journey(browser,origin,engine){
 const context=await browser.newContext({viewport:{width:1180,height:820},hasTouch:true,acceptDownloads:true});
 const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
 const go=async slug=>p.goto(origin+'/tools/'+slug+'/',{waitUntil:'domcontentloaded'});
 const click=id=>p.locator('#'+id).click();
 const fill=(id,v)=>p.locator('#'+id).fill(String(v));
 const choose=(id,v)=>p.locator('#'+id).selectOption(v);
 const check=id=>p.locator('#'+id).check();
 const value=id=>p.locator('#'+id).inputValue();
 const text=async(id,v)=>assert.ok((await p.locator('#'+id).textContent()).includes(v),engine+' '+id+' expected '+v+' actual '+await p.locator('#'+id).textContent());
 const saved=key=>p.evaluate(k=>localStorage.getItem(k),key);
 const log=s=>console.log('PASS '+engine+' restaurant journey: '+s);
 try{
  await go('business/restaurant');await p.locator('#restaurantSetupPanel summary').click();
  await p.locator('#restaurantSetupPlan').waitFor();assert.equal(await saved('ogb-workspace-v1'),null);
  await check('restaurantSetup-staff');await check('restaurantSetup-reservation');await click('restaurantSetupCreate');
  const workspace=JSON.parse(await saved('ogb-workspace-v1'));assert.ok(workspace.sets.some(s=>s.steps.includes('restaurant-daily-report')));assert.ok(workspace.sets.some(s=>s.steps.includes('restaurant-monthly-close')));assert.ok(await p.locator('#restaurantSetupCreate').isDisabled());log('initial workflow setup');
  await p.locator('#restaurant-daily-quick a[href="/tools/restaurant-daily-report/"]').count().then(n=>assert.equal(n,1));
  await go('restaurant-recipe-book');
  await fill('ingredientName','検証用食材');await choose('ingredientUnit','kg');await fill('ingredientAmount','1');await fill('ingredientPrice','1000');await fill('ingredientYield','100');await click('ingredientApply');
  const ingredient=await p.locator('.lineIngredient option').nth(1).getAttribute('value');
  await fill('recipeName','検証ランチ');await fill('portions','1');await fill('recipePrice','1000');await p.locator('.lineIngredient').selectOption(ingredient);await p.locator('.lineAmount').fill('100');await click('recipeApply');await text('rows','100円');await click('restaurantQuickSave');
  const recipeRaw=await saved('ogb-restaurant-recipe-book-v1');assert.equal(JSON.parse(recipeRaw).recipes.length,1);log('ingredient and recipe master');
  await go('restaurant-expiry-waste');await click('loadBook');assert.equal(await value('food'),ingredient);
  await fill('lotName','11月入荷');await fill('received','2026-11-01');await choose('kind','店舗管理期限');await fill('expiry','2026-12-10');await choose('unit','kg');await fill('amount','5');await fill('cost','5000');await click('addLot');
  await fill('from','2026-11-01');await fill('asof','2026-11-30');await fill('moveDate','2026-11-02');
  await p.locator('#rows tr').filter({hasText:'11月入荷'}).getByRole('button',{name:'使用入力'}).click();await fill('moveAmount','2.5');await click('addMove');
  await p.locator('#rows tr').filter({hasText:'11月入荷'}).getByRole('button',{name:'廃棄入力'}).click();await fill('moveAmount','0.5');await choose('reason','破損');await click('addMove');
  await text('moveContext','2kg');await text('kpis','500円');await click('restaurantQuickSave');const lots=await saved('ogb-restaurant-expiry-waste-v1');assert.equal(JSON.parse(lots).movements.length,2);log('receive 5 kg, use 2.5 kg, waste 0.5 kg, balance 2 kg');
  await go('restaurant-stock-planner');await click('loadBook');await p.locator('#lotImport summary').click();await fill('lotFrom','2026-11-01');await fill('lotTo','2026-11-30');await click('lotPreview');assert.ok(await p.locator('#lotApply').isDisabled());await click('lotSelectAll');await click('lotApply');
  const stock=p.locator('[data-ingredient="'+ingredient+'"]');for(const [k,v] of Object.entries({opening:'0',received:'5000',used:'2500',waste:'500'}))assert.equal(await stock.locator('[data-field="'+k+'"]').inputValue(),v,k);
  await stock.locator('[data-field="physical"]').fill('2000');await stock.locator('[data-field="incoming"]').fill('0');await stock.locator('[data-field="buffer"]').fill('0');await p.locator('#plans input').first().fill('30');await fill('period','12月営業計画');await click('calculate');await text('rows','発注候補');await text('rows','1,000');await click('restaurantQuickSave');assert.equal(await saved('ogb-restaurant-expiry-waste-v1'),lots);log('lot to stock, 30 meals need 3 kg, order 1 kg');

  await go('restaurant-menu-profit');await fill('period','2026-11-01 ～ 2026-11-30');await choose('mode','actual');await p.locator('.menu').first().fill('検証ランチ');await p.locator('.price').first().fill('1000');await p.locator('.direct').first().fill('100');await p.locator('.qty').first().fill('25');await click('calculate');await click('save');
  const menuActual=await saved('ogb-restaurant-menu-v1'),stockBefore=await saved('ogb-restaurant-stock-v1');
  await go('restaurant-stock-planner');await click('restaurantQuickRestore');await p.locator('#actualUsageAnalysis summary').click();await fill('usageFrom','2026-11-01');await fill('usageTo','2026-11-30');await click('usagePreview');
  assert.ok(await p.locator('#usageCalculate').isDisabled());await check('usageConfirm');await click('usageCalculate');const useRow=p.locator('#usageRows tr').first();assert.deepEqual(await useRow.locator('td').allTextContents(),['検証用食材（g）','2,500','2,500','500','0','500','500円','理論より多い']);await text('usageKpis','500円');
  const varianceDownload=p.waitForEvent('download');await click('usageExport');assert.equal((await varianceDownload).suggestedFilename(),'restaurant-actual-usage-variance.csv');
  assert.equal(await saved('ogb-restaurant-menu-v1'),menuActual);assert.equal(await saved('ogb-restaurant-expiry-waste-v1'),lots);assert.equal(await saved('ogb-restaurant-stock-v1'),stockBefore);
  await fill('usageTo','2026-11-29');assert.ok(await p.locator('#usageExport').isDisabled());assert.equal(await p.locator('#usageRows tr').count(),0);log('actual sales vs recorded food usage, 500 g and 500 yen variance, read-only');

  await go('restaurant-price-history');await click('loadBook');if(!await p.locator('#priceLotRead').isVisible())await p.locator('details').filter({has:p.locator('#priceLotRead')}).locator('summary').click();await fill('priceLotFrom','2026-11-01');await fill('priceLotTo','2026-11-30');await click('priceLotRead');await choose('priceLotChoice','0');await click('priceLotApply');assert.equal(await value('amount'),'5');assert.equal(await value('price'),'5000');await click('add');await click('restaurantQuickSave');assert.equal(JSON.parse(await saved('ogb-restaurant-price-history-v1')).items.length,1);assert.equal(await saved('ogb-restaurant-recipe-book-v1'),recipeRaw);log('purchase price history from actual lot');
  await go('restaurant-reservation-ledger');await fill('day','2026-11-02');await fill('capacity','20');await fill('opening','11:00');await fill('closing','15:00');await click('saveDay');
  await fill('ref','TEST-1');await fill('start','12:00');await fill('end','13:00');await fill('party','10');await click('add');
  await p.locator('#rows tr').filter({hasText:'TEST-1'}).getByRole('button',{name:'来店実績を入力'}).click();await fill('actualStart','12:00');await fill('actualEnd','13:00');await fill('actualParty','10');await click('add');await click('restaurantQuickSave');
  await click('handoff-restaurant-daily-report');await p.waitForURL('**/tools/restaurant-daily-report/');await click('handoffAccept');await text('reservationReference','10人');assert.equal(await value('customers0'),'0');
  async function daily(date,cash,card,customers){await fill('date',date);await check('active0');await fill('cash0',cash);await fill('card0',card);await fill('customers0',customers);await click('apply');}
  await daily('2026-11-01','12000','8000','20');await daily('2026-11-02','20000','10000','30');await daily('2026-12-01','9900','0','9');await click('restaurantQuickSave');
  const dailyRaw=await saved('ogb-restaurant-daily-v1');assert.equal(JSON.parse(dailyRaw).reports.length,3);await choose('month','2026-11');await text('kpis','50,000円');await text('kpis','50人');
  await choose('closeDate','2026-11-02');await click('handoff-cash-register-close');await p.waitForURL('**/tools/cash-register-close/');await click('handoffAccept');await click('salesApply');assert.equal(await value('sales'),'20000');assert.equal(await value('date'),'2026-11-02');log('reservation, daily sales and register reference');
  await go('restaurant-shift-planner');
  for(const day of ['2026-11-01','2026-11-02']){await fill('date',day);await fill('staff','STAFF-A');await choose('kind','actual');await fill('start','10:00');await fill('end','15:00');await fill('break','0');await fill('rate','1200');await fill('extra','0');await click('apply');}
  await text('kpis','12,000円');await click('restaurantQuickSave');const shifts=await saved('ogb-restaurant-shifts-v1');
  await go('expense-category-report');await p.locator('#importFile').setInputFiles({name:'expenses.csv',mimeType:'text/csv',buffer:Buffer.from('経費科目,支出日,支出金額\n地代家賃,2026-11-01,4000\n水道光熱費,2026-11-02,1000\n地代家賃,2026-12-01,9999')});
  await p.waitForFunction(()=>document.querySelector('#entryRows')?.textContent!==null&&document.querySelector('#data')?.value.includes('9999'));await click('calculate');await check('ogbGridAuto');assert.ok(await saved('ogb-grid-draft-v1:/tools/expense-category-report/'));log('labor and imported expenses');
  await go('restaurant-monthly-close');await fill('month','2026-11');await click('loadSales');await click('loadLabor');await click('loadPurchases');await click('applyPurchaseReference');await click('loadExpenses');
  await p.locator('[data-expense-category="地代家賃"]').check();await p.locator('[data-expense-category="水道光熱費"]').check();await click('applySavedExpenses');
  for(const [id,v] of [['sales','50000'],['labor','12000'],['purchases','5000'],['expense','5000']])assert.equal(await value(id),v,id);
  await fill('opening','0');await fill('closing','2000');await click('calculate');assert.ok(await p.locator('#export').isDisabled());
  for(const id of ['salesOK','laborOK','expenseOK','costOK','scopeOK'])await check(id);await click('calculate');await text('rows','3,000円');await text('kpis','30,000円');await text('kpis','60.00%');await text('kpis','30.00%');await click('restaurantQuickSave');
  const closing=await saved('ogb-restaurant-monthly-close-v1');await click('handoff-shop-monthly-profit');await p.waitForURL('**/tools/shop-monthly-profit/');await click('handoffAccept');assert.match(await value('data'),/2026-11,50000,3000,12000,5000/);await click('calculate');await text('result','30,000円');await click('csvDraftSave');
  await click('handoff-annual-income-summary');await p.waitForURL('**/tools/annual-income-summary/');await click('handoffAccept');for(const id of ['monthlyProfitSales','monthlyProfitGoods','monthlyProfitExpenses','confirmPeriod'])await check(id);await click('apply');for(const [id,v] of [['sales','50000'],['goods','3000'],['expenses','17000']])assert.equal(await value(id),v);await click('calculate');await text('result','30,000円');log('monthly close and annual income, profit 30,000 yen / FL 30%');
  await go('business/restaurant');await fill('restaurantDashDate','2026-11-02');await click('restaurantDashRefresh');const dash=await p.locator('#restaurantDashCards').textContent();for(const v of ['30,000円','50,000円','10人','6,000円','500円'])assert.ok(dash.includes(v),'dashboard '+v+' '+dash);assert.equal(await saved('ogb-restaurant-daily-v1'),dailyRaw);assert.equal(await saved('ogb-restaurant-expiry-waste-v1'),lots);assert.equal(await saved('ogb-restaurant-shifts-v1'),shifts);assert.equal(await saved('ogb-restaurant-monthly-close-v1'),closing);log('dashboard reads one consistent store without changing source records');
  const originalMonthly=await saved('ogb-csv-grid-draft-v1:/tools/shop-monthly-profit/'),originalPref=await saved('ogb-restaurant-dashboard-sales-v1');
  const cmpDaily={version:1,reports:[{date:'2026-11-02',target:'20000',sessions:[{type:'ランチ',cash:'30000',card:'0',qr:'0',other:'0',customers:'10'}]},{date:'2026-10-26',target:'0',sessions:[{type:'ランチ',cash:'20000',card:'0',qr:'0',other:'0',customers:'8'}]},{date:'2026-10-02',target:'0',sessions:[{type:'ランチ',cash:'25000',card:'0',qr:'0',other:'0',customers:'10'}]}]},cmpKey='ogb-csv-grid-draft-v1:/tools/shop-monthly-profit/',cmpLabels=['対象月','売上','売上原価','人件費','その他経費'],cmpMonthly={version:1,labels:cmpLabels,settings:{monthlyBudget:'対象月,売上予算,経費予算\n2026-11,100000,65000'},data:cmpLabels.join(',')+'\n2026-10,90000,20000,30000,10000\n2026-11,100000,30000,20000,10000'};
  await p.evaluate(({d,k,m})=>{localStorage.setItem('ogb-restaurant-daily-v1',JSON.stringify(d));localStorage.setItem(k,JSON.stringify(m))},{d:cmpDaily,k:cmpKey,m:cmpMonthly});await p.locator('#restaurantDashSalesSource').selectOption('daily');await click('restaurantDashRefresh');
  for(const [id,expected] of [['daily','+10,000円'],['customer','3,000円'],['matched','+5,000円'],['target','150.0%'],['fl','50.0%'],['profit','+10,000円'],['budget','予算残 +5,000円']])assert.ok((await p.locator('#restaurantCompare-'+id).textContent()).includes(expected),'comparison '+id);
  await click('restaurantDashNext');assert.equal(await p.locator('#restaurantDashDate').inputValue(),'2026-11-03');assert.match(await p.locator('#restaurantCompare-daily').innerText(),/比較データなし/);await click('restaurantDashPrev');assert.equal(await p.locator('#restaurantDashDate').inputValue(),'2026-11-02');
  await p.evaluate(({k,m})=>{m.data=m.data.replace('100000,30000,20000,10000','100000,,20000,10000');localStorage.setItem(k,JSON.stringify(m))},{k:cmpKey,m:cmpMonthly});await click('restaurantDashRefresh');assert.match(await p.locator('#restaurantCompare-fl').innerText(),/月次入力未完了/);assert.equal(await saved('ogb-restaurant-daily-v1'),JSON.stringify(cmpDaily));log('competitor-informed restaurant comparisons, zero-free missing input and previous/next day controls');
  await p.evaluate(({dailyRaw,originalMonthly,originalPref})=>{localStorage.setItem('ogb-restaurant-daily-v1',dailyRaw);localStorage.setItem('ogb-csv-grid-draft-v1:/tools/shop-monthly-profit/',originalMonthly);if(originalPref===null)localStorage.removeItem('ogb-restaurant-dashboard-sales-v1');else localStorage.setItem('ogb-restaurant-dashboard-sales-v1',originalPref)},{dailyRaw,originalMonthly,originalPref});

  // Export a real backup and restore it in a new browser context, not by injecting localStorage.
  await p.goto(origin+'/tools/#backup-entry',{waitUntil:'domcontentloaded'});
  await p.locator('#ogbBackupPanel').waitFor();if(!await p.locator('#ogbBackupPanel').evaluate(e=>e.open))await p.locator('#ogbBackupPanel summary').click();
  const pending=p.waitForEvent('download');await click('ogbBackupExport');const download=await pending;const buf=await fs.readFile(await download.path());const backup=JSON.parse(buf.toString('utf8'));
  const expected=['restaurant-recipe-book','restaurant-expiry-waste','restaurant-stock-planner','restaurant-price-history','restaurant-reservation-ledger','restaurant-daily-report','restaurant-shift-planner','restaurant-monthly-close','shop-monthly-profit','expense-category-report'];
  for(const slug of expected)assert.ok(backup.entries.some(e=>e.slug===slug),'backup missing '+slug);
  const fresh=await browser.newContext({viewport:{width:1024,height:768},hasTouch:true});try{
   const q=await fresh.newPage();q.on('dialog',d=>d.accept());await q.goto(origin+'/tools/#backup-entry',{waitUntil:'domcontentloaded'});await q.locator('#ogbBackupPanel').waitFor();if(!await q.locator('#ogbBackupPanel').evaluate(e=>e.open))await q.locator('#ogbBackupPanel summary').click();
   await q.locator('#ogbBackupFile').setInputFiles({name:'store.json',mimeType:'application/json',buffer:buf});await q.locator('#ogbBackupApply').waitFor({state:'visible'});assert.equal(await q.evaluate(()=>localStorage.getItem('ogb-restaurant-daily-v1')),null);await q.locator('#ogbBackupSelectAll').click();await q.locator('#ogbBackupApply').click();await q.waitForFunction(()=>localStorage.getItem('ogb-restaurant-daily-v1')!==null);
   for(const [key,raw] of [['ogb-restaurant-daily-v1',dailyRaw],['ogb-restaurant-expiry-waste-v1',lots],['ogb-restaurant-shifts-v1',shifts],['ogb-restaurant-monthly-close-v1',closing]])assert.equal(await q.evaluate(k=>localStorage.getItem(k),key),raw,key);
   await q.goto(origin+'/tools/restaurant-monthly-close/',{waitUntil:'domcontentloaded'});await q.locator('#restaurantQuickRestore').click();assert.equal(await q.locator('#sales').inputValue(),'50000');assert.equal(await q.locator('#scopeOK').isChecked(),false);for(const id of ['salesOK','laborOK','expenseOK','costOK','scopeOK'])await q.locator('#'+id).check();await q.locator('#calculate').click();assert.match(await q.locator('#kpis').textContent(),/30,000円/);
  }finally{await fresh.close();}
  log('actual backup export, new context restore, recompute same monthly profit');assert.deepEqual(errors,[]);
 }finally{await context.close();}
}
(async()=>{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});const origin='http://127.0.0.1:'+server.address().port;
for(const [engine,launcher] of [['Chromium',chromium],['WebKit',webkit]]){const browser=await launcher.launch({headless:true});try{await journey(browser,origin,engine)}finally{await browser.close()}}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
