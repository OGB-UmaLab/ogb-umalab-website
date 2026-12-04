// Isolated synthetic issuance UI. No real issuance or print action.
import {openJournal} from "./journal.mjs";
import {issuerAtDate} from "./core.mjs";
const $=id=>document.getElementById(id),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name="ogb-pos-development-tax-issuance-ui-v1",marker="ogb-pos-issuance-ui-v1",opts={registerId,name,experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true},nf=new Intl.NumberFormat("ja-JP"),yen=n=>nf.format(n)+"円";
const names={receipt:"通常領収書",standard:"適格請求書",simplified:"適格簡易請求書",return:"適格返還請求書",current:"現行",superseded:"訂正済み",cancelled:"取消済み","not-requested":"未出力",pending:"未確認",unknown:"結果不明",delivered:"確認済み",issue:"発行",correct:"訂正",output:"出力要求",cancel:"取消"};
let db=null,busy=false,selectedTx=null,selectedDoc=null,plan=null,page=1,pages=1,txAfter=0,txNext=false;
const el=(tag,content)=>{const x=document.createElement(tag);if(content!==undefined)x.textContent=content;return x};
function button(label,fn){const b=el("button",label);b.type="button";b.onclick=task(fn);return b}
function notice(s){$("issueStatus").textContent=s}
function sync(){ $("issueWorkspace").disabled=busy||!db;$("issueInitialize").disabled=busy;$("issueTxPrev").disabled=txAfter===0;$("issueTxNext").disabled=!txNext;$("issuePrev").disabled=page<=1;$("issueNext").disabled=page>=pages;$("issueCommit").disabled=!plan;$("issueActionPreview").disabled=!selectedDoc||selectedDoc.selected.status!=="current";$("issueRefund").disabled=selectedTx?.event.kind!=="sale"}
function discard(){plan=null;$("issueReview").hidden=true;$("issueReviewBody").replaceChildren();sync()}
function task(fn){return async()=>{if(busy)return;busy=true;sync();try{await fn()}catch(e){discard();notice("処理を中止しました："+e.message)}finally{busy=false;sync()}}}
const day=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const now=()=>new Date().toISOString(),req=(type,extra)=>({requestId:crypto.randomUUID(),type,at:now(),...extra});
async function configure(){
 let c=await db.readCatalog();if(c.version===1)c=await db.migrateTaxCatalog(c.revision,"tax-inclusive","tax-catalog-migration-verified");
 if(!c.issuerHistory?.length)await db.saveIssuerProfile(c.revision,{effectiveFrom:"2020-01-01",issuer:{name:"架空のOGB練習商店",registrationNumber:"T0000000000000",simplifiedEligible:true}},"issuer-profile-verified")
}
async function start(){
 try{db=await openJournal({...opts,allowCreate:false});localStorage.setItem(marker,"initialized");await refresh();notice("試験専用台帳を確認しました。")}
 catch(e){db?.close();db=null;if(e.message==="Existing register database missing"&&localStorage.getItem(marker)===null){$("issueSetup").hidden=false;notice("新規の試験専用台帳を作成できます。")}else{notice("試験台帳を確認できません。新規作成は停止しました。 "+e.message)}}
}
$("issueInitialize").onclick=task(async()=>{if(db||localStorage.getItem(marker)!==null)throw Error("初期化済み、または復旧が必要です");if(!confirm("架空取引専用の新規台帳を作成しますか？"))return;localStorage.setItem(marker,"initializing");db=await openJournal(opts);await configure();localStorage.setItem(marker,"initialized");$("issueSetup").hidden=true;await refresh();notice("試験台帳を作成しました。")});
async function refresh(){
 const state=await db.recover(),cash=await db.readCash(),last=cash.book.days.at(-1);
 $("issueCashStatus").textContent=last?last.date+" ／ "+(last.close?"締め済み":"営業中")+" ／ 試験現金 "+yen(cash.totals.expected):"試験営業日未開始";
 $("issuePending").hidden=!state.pending;$("issuePendingInfo").textContent=state.pending?"未確定の試験取引："+state.pending.id:"";
 await transactions();await search(page);
 if(selectedDoc){try{await detail(selectedDoc.selected.documentId)}catch{selectedDoc=null;$("issueDetail").hidden=true}}
}
async function transactions(){
 const rows=await db.listEntries({after:txAfter,limit:21});txNext=rows.length>20;
 const box=$("issueTransactions");box.replaceChildren();
 for(const row of rows.slice(0,20)){const e=row.event,line=el("div");line.className="history-row";line.append(el("span","取引 "+row.sequence+" ／ "+e.businessDate+" ／ "+(e.kind==="sale"?"売上 "+yen(e.cart.total):"返品 "+yen(e.refund))),button("取引を選択",async()=>{discard();selectedTx=await db.getEntry(e.id);$("issueSelectedTx").textContent="選択中：取引 "+selectedTx.sequence+" ／ "+(e.kind==="sale"?"売上":"返品");$("issueMode").value=e.kind==="sale"?"receipt":"return";$("issueRounding").checked=false;sync()}));box.append(line)}
 if(!rows.length)box.append(el("p","確定済み取引はありません。"));
}
$("issueTxPrev").onclick=task(async()=>{txAfter=Math.max(0,txAfter-20);await transactions()});$("issueTxNext").onclick=task(async()=>{txAfter+=20;await transactions()});
$("issueRefresh").onclick=task(async()=>{discard();await refresh();notice("保存状態を再確認しました。")});
async function ensureDay(){
 const state=await db.recover();if(state.pending)throw Error("先に試験現金処理を確認してください");
 const cash=await db.readCash(),last=cash.book.days.at(-1),date=day();
 if(last&&!last.close&&last.date!==date)throw Error("前の試験営業日を締めてください");
 if(!last||last.close)await db.openDay(date,1000,"opening-cash-verified");
 return date
}
$("issueSample").onclick=task(async()=>{discard();if(!confirm("架空の110円売上を準備しますか？"))return;const businessDate=await ensureDay();await db.prepareTaxSale({id:crypto.randomUUID(),registerId,businessDate,createdAt:now(),priceBasis:"tax-inclusive",lines:[{sku:"SIM-001",name:"架空商品",unitPrice:110,quantity:1,taxCategory:"standard",discount:0}],received:110});await refresh();notice("架空売上を準備しました。試験現金処理を確認してください。")});
$("issueRefund").onclick=task(async()=>{discard();const e=selectedTx?.event;if(!e||e.kind!=="sale"||e.cart.lines.length!==1||e.cart.lines[0].sku!=="SIM-001"||e.cart.lines[0].quantity!==1)throw Error("架空の単品売上だけが対象です");if(!confirm("選択売上の試験返品を準備しますか？"))return;const businessDate=await ensureDay();await db.preparePartialReversal({id:crypto.randomUUID(),registerId,businessDate,createdAt:now(),reason:"customer-return",selection:[{lineIndex:0,quantity:1}]},e.id);await refresh();notice("架空返品を準備しました。試験現金処理を確認してください。")});
$("issueCashConfirm").onclick=task(async()=>{discard();const state=await db.recover();if(!state.pending||!confirm("試験上の現金処理を確定しますか？"))return;await db.confirmCash(state.pending.id,"cash-exchange-verified");await refresh();notice("試験取引を確定しました。")});
$("issueCashAbandon").onclick=task(async()=>{discard();const state=await db.recover();if(!state.pending||!confirm("試験現金移動なしとして中止しますか？"))return;await db.abandon(state.pending.id,"no-cash-moved");await refresh();notice("未確定試験取引を中止しました。")});
$("issueCloseDay").onclick=task(async()=>{discard();const c=await db.readCash(),last=c.book.days.at(-1);if(!last||last.close||!confirm("試験営業日を締めますか？"))return;await db.closeDay(last.date,c.totals.expected,c.totals,"closing-cash-verified");await refresh();notice("試験営業日を締めました。")});
async function evidence(command,entry,mode){
 if(mode==="receipt")return {};
 if(!$("issueEvidence").checked)throw Error("架空登録情報による試験を確認してください");
 const profile=issuerAtDate((await db.readCatalog()).issuerHistory,entry.event.businessDate);
 if(profile.issuer.registrationNumber!=="T0000000000000")throw Error("画面では固定の架空登録番号のみ使用できます");
 return {registrationEvidence:{environment:"issuance-simulation",status:"registered",registrationNumber:profile.issuer.registrationNumber,validFrom:profile.effectiveFrom,validThrough:null,checkedAt:command.at,reference:"固定架空登録情報・実在確認なし"}}
}
function renderDocument(box,d){
 const draft=d.draft;box.append(el("p","練習用・発行不可 ／ "+names[d.mode]+" ／ "+d.documentNumber),el("p","取引日："+d.businessDate+"　発行日："+d.issueDate),el("p","発行者："+draft.issuerName+"　宛名："+(d.recipient||"無記名")),el("p",(d.mode==="return"?"返還額："+yen(draft.refund):"税込合計："+yen(draft.total))+" ／ 税額 "+yen(d.mode==="return"?draft.documentTax:draft.tax)));
 if(d.mode==="return")box.append(el("p","元取引日："+draft.originalDate+" ／ 内部配分税額 "+yen(draft.internalTax)+" ／ 帳票税額 "+yen(draft.documentTax)));
 for(const l of draft.lines)box.append(el("p",l.name+" × "+l.quantity+" ／ "+yen(l.gross)+(l.reduced?"（軽減対象）":"")));
}
async function preview(command,options={}){
 discard();const p=await db.previewIssuanceCommand(command,options);plan=p;const box=$("issueReviewBody");if(p.event.document)renderDocument(box,p.event.document);else box.append(el("p","対象帳票："+selectedDoc.selected.documentNumber+" ／ 操作："+names[command.type]));$("issueReview").hidden=false;notice("確定前の内容を確認してください。");sync()
}
$("issuePreview").onclick=task(async()=>{if(!selectedTx)throw Error("確定済み取引を選択してください");const mode=$("issueMode").value,command=req("issue",{transactionId:selectedTx.event.id,mode,recipient:$("issueRecipient").value,...(mode==="return"?{roundingConfirmation:$("issueRounding").checked?"simulated-return-rounding-reviewed":null}:{})});await preview(command,await evidence(command,selectedTx,mode))});
function filters(){const f={page,pageSize:20};for(const [id,k] of [["issueQuery","query"],["issueTxFrom","transactionFrom"],["issueTxTo","transactionTo"],["issueFrom","issueFrom"],["issueTo","issueTo"],["issueFilterMode","mode"],["issueFilterStatus","status"],["issueFilterDelivery","delivery"]])if($(id).value)f[k]=$(id).value;for(const [id,k] of [["issueMin","minAmount"],["issueMax","maxAmount"]])if($(id).value){if(!/^\d+$/.test($(id).value))throw Error("金額は整数で指定してください");f[k]=Number($(id).value)}return f}
async function search(nextPage=1){page=nextPage;const result=await db.searchIssuanceDocuments(filters());page=result.page;pages=result.pages;const rows=$("issueRows");rows.replaceChildren();$("issueSearchInfo").textContent=result.matches+"件 ／ "+page+" / "+pages+"ページ";
 for(const row of result.rows){const line=el("div");line.className="history-row";line.append(el("span",row.documentNumber+" ／ "+names[row.mode]+" ／ "+(row.recipient||"無記名")+" ／ "+yen(row.amount)+" ／ "+names[row.status]+" ／ "+names[row.delivery]),button("履歴を表示",async()=>{discard();await detail(row.documentId)}));rows.append(line)}
}
$("issueSearch").onclick=task(async()=>{discard();await search(1)});$("issuePrev").onclick=task(async()=>{discard();await search(page-1)});$("issueNext").onclick=task(async()=>{discard();await search(page+1)});
async function detail(id){selectedDoc=await db.getIssuanceDocumentHistory(id);const box=$("issueHistory");box.replaceChildren(el("p","選択："+selectedDoc.selected.documentNumber));for(const row of selectedDoc.chain){const section=el("section");section.append(el("strong",names[row.status]));renderDocument(section,row.document);for(const o of row.outputs)section.append(el("p","出力要求："+o.requestId+" ／ "+names[o.resolution??"pending"]));box.append(section)}for(const e of selectedDoc.events)box.append(el("p",e.command.at+" ／ "+names[e.command.type]+(e.command.reason?" ／ "+e.command.reason:"")));$("issueDetail").hidden=false;sync()}
$("issueActionPreview").onclick=task(async()=>{if(!selectedDoc||selectedDoc.selected.status!=="current")throw Error("現行帳票を選択してください");const type=$("issueAction").value,documentId=selectedDoc.selected.documentId;let command,options={};if(type==="correct"){command=req(type,{documentId,recipient:$("issueCorrectRecipient").value,reason:$("issueReason").value});options=await evidence(command,await db.getEntry(selectedDoc.selected.transactionId),selectedDoc.selected.mode)}else if(type==="cancel")command=req(type,{documentId,reason:$("issueReason").value});else if(type==="output")command=req(type,{documentId,medium:"paper-simulation"});else{const row=selectedDoc.chain.find(r=>r.document.documentId===documentId),pending=row.outputs.find(o=>o.resolution===null);if(!pending)throw Error("未確認の出力要求がありません");command=req(type,{documentId,outputRequestId:pending.requestId,confirmation:type==="delivered"?"simulated-delivery-confirmed":"simulated-delivery-unknown"})}await preview(command,options)});
$("issueCommit").onclick=task(async()=>{if(!plan||!confirm("練習用の発行記録を確定しますか？"))return;const p=plan;discard();const result=await db.commitIssuanceCommand(p.token,"issuance-simulation-commit-verified");await refresh();if(result.event.document)await detail(result.event.document.documentId);notice("試験確定完了。実際の発行・印刷は行っていません。")});
$("issueDiscard").onclick=()=>{discard();notice("確定前確認を取り消しました。")};
for(const id of ["issueMode","issueRecipient","issueEvidence","issueRounding","issueAction","issueCorrectRecipient","issueReason","issueQuery","issueTxFrom","issueTxTo","issueFrom","issueTo","issueMin","issueMax","issueFilterMode","issueFilterStatus","issueFilterDelivery"])$(id).addEventListener("input",discard);
await task(start)();
