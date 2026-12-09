// Practice only: no external payment, no live sales, no real cash, no production storage.
import {openJournal,inspectCombinedPracticeBackup,inspectRollingCombinedPracticeBackup,inspectRollingSeparatedPracticeBackup} from "./journal.mjs";
import {decodeFull,encodeFull,encodePartitioned,decodePartitioned,ARCHIVE_LIMITS,readSealedPeriods,sealFromFull,previewPeriodTransition,decodeActivePeriod,PERIOD_LIMITS} from "./full-backup.mjs";
import {BACKUP_LIMITS} from "./backup.mjs";
import {calculateCart,applyLinePercent,applyBasketDiscount,makeCashPartialReversal,calculateTaxCart,applyTaxLinePercent,applyTaxBasketDiscount,makeTaxCashPartialReversal,makeHistoricalInvoicePracticeDraft,reviewReturnInvoiceAmounts,makePracticeDocumentRecord,encodePracticeDocument,decodePracticeDocument,PRACTICE_DOCUMENT_MAX,PRACTICE_ARCHIVE_LIMITS,PRACTICE_PART_LIMITS,PRACTICE_VOLUME_LIMITS,LIMITS} from "./core.mjs";
import {findBarcodeProduct,catalogLine,taxCatalogLine,searchCatalog} from "./catalog.mjs";
import {parseProductCsv,planProductImport,buildTransfer,csvText,packetText,fiscalReport} from "./transfer.mjs";
const $=id=>document.getElementById(id),reg="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",nf=new Intl.NumberFormat("ja-JP"),yen=n=>nf.format(n)+"円";
const taxMode=location.hash==="#tax",partialMode=location.hash==="#partial"||taxMode,rollingMode=location.hash==="#rolling"||partialMode;let rollingHead=null;
$("taxModeLabel").hidden=!taxMode;$("taxModeLink").hidden=taxMode;$("partialModeLabel").hidden=!partialMode||taxMode;$("partialModeLink").hidden=partialMode;$("partialFilter").hidden=!partialMode;$("partialFilter").disabled=!partialMode;$("rollingModeLabel").hidden=!rollingMode;$("rollingPanel").hidden=!rollingMode;if(rollingMode){$("rollingModeLink").textContent="通常の練習レジを別画面で開く";$("rollingModeLink").href="./practice.html"}
let cashState=null,receiptEntry=null,receiptMode="receipt",invoiceDraft=null,returnReview=null,documentCopy=null,documentArchivePlan=null,documentArchivePartsPlan=null,documentPage=1,documentPages=1,productPlan=null,transferPlan=null,transferRevision=0;
let completedSale=null;
let j,master,cart=[],pending=null,busy=false,category=null,attempt=null,ready=false,editProduct=null,historyRows=[],historyCursor=null,historyFilter={},selectedEntry=null,selectedReversal=null,selectedBalance=null,selectedReturns=[],partialSelection=new Map();
const el=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x};
function status(t){$("status").textContent=t}
function button(t,fn){const b=el("button",t);b.type="button";b.onclick=fn;return b}
function integer(s){if(!/^\d{1,10}$/.test(s))throw Error("金額は0以上の整数で入力してください。");const n=Number(s);if(!Number.isSafeInteger(n)||n>LIMITS.total)throw Error("金額上限を超えています。");return n}
function day(){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
const taxLabels={standard:"標準10%",reduced:"軽減8%",exempt:"非課税","out-of-scope":"不課税"},basisLabel=b=>b==="tax-exclusive"?"税抜":"税込";
function expandedCatalog(){return taxMode&&[2,3].includes(master?.version)}
function taxSetupRequired(){return taxMode&&!expandedCatalog()}
function taxCategoryLabel(l){return l.taxCategory?taxLabels[l.taxCategory]:"税"+l.rate+"%"}
function priceCaption(l){return yen(l.unitPrice)+(expandedCatalog()?"（"+basisLabel(master.priceBasis)+"）":"")+" ／ "+taxCategoryLabel(l)}
function currentCart(lines){return expandedCatalog()?calculateTaxCart(lines,master.priceBasis):calculateCart(lines)}
function linePercent(lines,i,n){return expandedCatalog()?applyTaxLinePercent(lines,master.priceBasis,i,n):applyLinePercent(lines,i,n)}
function basketDiscount(lines,kind,n){return expandedCatalog()?applyTaxBasketDiscount(lines,master.priceBasis,kind,n):applyBasketDiscount(lines,kind,n)}
function sum(){return cart.length?currentCart(cart):null}
function saleDayOpen(){const last=cashState?.book.days.at(-1);return !!last&&!last.close}
function taxUi(){const expanded=expandedCatalog(),need=taxSetupRequired();$("taxSetupPanel").hidden=!taxMode;$("taxSetupFields").hidden=!need;$("taxBasisStatus").textContent=need?"会計開始前に価格基準を設定してください。":expanded?"価格基準："+basisLabel(master.priceBasis)+"（固定）":"";
$("taxPriceBasis").disabled=busy||!!pending||!!cashState?.book.pending||!!cart.length||!need;$("taxSetupApply").disabled=$("taxPriceBasis").disabled;const exclusive=$("taxPriceBasis").querySelector('option[value="tax-exclusive"]');exclusive.disabled=!!master?.products.length;if(exclusive.disabled&&$("taxPriceBasis").value==="tax-exclusive")$("taxPriceBasis").value="tax-inclusive";
$("legacyRateLabel").hidden=expanded;$("taxCategoryLabel").hidden=!expanded;$("priceBasisLabel").textContent=expanded?basisLabel(master.priceBasis)+"価格（円）":"税込価格（円）";$("discountBasis").textContent=expanded?"値引き合計（"+basisLabel(master.priceBasis)+"基準）":"値引き合計";$("taxBasketHelp").textContent=expanded?"登録価格の"+basisLabel(master.priceBasis)+"基準で明細に追加値引きを配分し、税額・支払総額を再計算します。割合は整数%で入力してください。":"明細値引き後の合計に追加で適用し、各明細へ円単位で配分します。割合は整数%で入力してください。";$("taxCheckoutHelp").hidden=!expanded;$("taxCheckoutHelp").textContent=expanded&&!saleDayOpen()?"日次締め・現金管理から営業を開始してください。":"価格表示："+(expanded?basisLabel(master.priceBasis):"税込")+" ／ お支払いは税込相当額";
}
$("taxSetupApply").onclick=guard(async()=>{if(!taxSetupRequired()||cart.length||pending||cashState?.book.pending)throw Error("価格基準の初期設定が必要です");const basis=$("taxPriceBasis").value;if(!confirm("価格基準を"+basisLabel(basis)+"に設定しますか？設定後の切替はできません。既存商品価格は変更しません。"))return;await j.migrateTaxCatalog(master.revision,basis,"tax-catalog-migration-verified");resetEdit();await refresh(false);status("価格基準を設定しました。")});
function guard(fn){return async e=>{e?.preventDefault();if(busy||!ready)return;busy=true;draw();try{await fn()}catch(err){status("操作を完了できません："+err.message);try{await refresh(false)}catch{ready=false;status("保存状態を確認できません。操作を停止しました。再読み込みしてください。")}}finally{busy=false;draw()}}}
function replaceCart(next){if(next.length)currentCart(next);cart=next;attempt=null;drawCart();drawMasterRows();drawDetail()}
function addProduct(id){if(!ready||busy||pending||cashState?.book.pending||taxSetupRequired()||taxMode&&!saleDayOpen())throw Error("現在は商品を追加できません");const line=expandedCatalog()?taxCatalogLine(master,id):catalogLine(master,id),i=cart.findIndex(x=>x.sku===line.sku&&x.unitPrice===line.unitPrice&&x.rate===line.rate&&x.taxCategory===line.taxCategory&&x.name===line.name&&x.discount===0),next=cart.map(x=>({...x}));if(i>=0)next[i].quantity++;else next.push(line);replaceCart(next);return line}
function scanBarcode(){const input=$("barcodeInput"),out=$("barcodeStatus");if(!ready||busy||pending||cashState?.book.pending)return;if(!input.value.trim())return;try{const product=findBarcodeProduct(master,input.value);const line=addProduct(product.id);input.value="";out.textContent=line.name+" を1点追加しました";out.dataset.state="ok"}catch(e){out.textContent=e.message;out.dataset.state="error";input.select()}input.focus()}
function drawTiles(){if(!master)return;const cat=$("categories"),tiles=$("tiles");cat.replaceChildren();tiles.replaceChildren();if(category!==null&&!master.categories.some(c=>c.id===category&&c.active))category=null;for(const [id,name] of [[null,"すべて"],...master.categories.filter(c=>c.active).map(c=>[c.id,c.name])]){const b=button(name,()=>{category=id;drawTiles()});b.setAttribute("aria-pressed",String(id===category));b.disabled=busy||!!pending;cat.append(b)}
const items=searchCatalog(master,{query:$("search").value,categoryId:category});for(const p of items){const b=button("",()=>{if(busy||pending)return;try{addProduct(p.id)}catch(e){status(e.message)}});b.append(el("strong",p.name),el("small",priceCaption(p)));b.dataset.sku=p.sku;b.disabled=busy||!!pending||taxSetupRequired()||taxMode&&!saleDayOpen();tiles.append(b)}$("emptyTiles").textContent=items.length?"":"該当する商品がありません。"}
function drawCart(){if(typeof window.ogbPracticeBackupControls==="function")window.ogbPracticeBackupControls();const target=$("cart"),c=sum();target.replaceChildren();for(const [i,l] of cart.entries()){const row=el("div");row.className="cart-row";row.dataset.cartRow=String(i);row.append(el("strong",l.name+" × "+l.quantity+(expandedCatalog()?" ／ "+taxCategoryLabel(l):"")),el("span",yen(c.lines[i].gross)+(expandedCatalog()?"（税込相当）":"")));const actions=el("div");actions.className="actions cart-quick";for(const [t,d] of [["−",-1],["＋",1],["削除",null]]){const b=button(t,()=>{if(busy||pending)return;try{const next=cart.map(x=>({...x}));if(d===null||next[i].quantity+d===0)next.splice(i,1);else next[i].quantity+=d;if(next.length)currentCart(next);const retain=d!==null&&next.length===cart.length;cart=next;attempt=null;drawCart();drawMasterRows();drawDetail();if(retain)target.querySelector('[data-cart-row="'+i+'"] [data-cart-adjust="'+d+'"]')?.focus({preventScroll:true});else target.focus({preventScroll:true})}catch(e){status(e.message)}});b.disabled=busy||!!pending;b.dataset.cartAdjust=String(d);b.setAttribute("aria-label",l.name+" "+t);actions.append(b)}const details=el("details"),summary=el("summary",l.name+" の数量入力・値引き"),advanced=el("div");details.className="cart-advanced";details.dataset.cartEdit=String(i);advanced.className="actions cart-edit-fields";details.append(summary,advanced);const label=el("label","明細値引き（円・数量分の合計）"),input=el("input");input.inputMode="numeric";input.maxLength=10;input.value=String(l.discount);input.dataset.discount=String(i);input.disabled=busy||!!pending;label.append(input);const apply=button("値引き適用",()=>{if(busy||pending)return;try{const next=cart.map(x=>({...x}));next[i].discount=integer(input.value);currentCart(next);cart=next;attempt=null;drawCart()}catch(e){status("値引き額を確認してください："+e.message)}});apply.disabled=busy||!!pending;input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat){e.preventDefault();if(!apply.disabled){apply.click();if(!details.isConnected)target.querySelector('[data-cart-edit="'+i+'"] summary')?.focus({preventScroll:true})}}});apply.dataset.applyDiscount=String(i);advanced.append(label,apply);const percentLabel=el("label","明細値引き率（%・上書き）"),percentInput=el("input");percentInput.inputMode="numeric";percentInput.maxLength=3;percentInput.placeholder="0〜100";percentInput.dataset.discountPercent=String(i);percentInput.disabled=busy||!!pending;percentLabel.append(percentInput);const percentApply=button("割合値引き適用",()=>{if(busy||pending)return;try{replaceCart(linePercent(cart,i,integer(percentInput.value)))}catch(e){status("値引き率を確認してください："+e.message)}});percentApply.dataset.applyPercent=String(i);percentApply.disabled=busy||!!pending;percentInput.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat){e.preventDefault();if(!percentApply.disabled){percentApply.click();if(!details.isConnected)target.querySelector('[data-cart-edit="'+i+'"] summary')?.focus({preventScroll:true})}}});const qtyLabel=el("label","数量を直接入力"),qtyInput=el("input");qtyInput.inputMode="numeric";qtyInput.maxLength=4;qtyInput.value=String(l.quantity);qtyInput.dataset.quantity=String(i);qtyInput.disabled=busy||!!pending;qtyLabel.append(qtyInput);const qtyApply=button("数量変更",()=>{if(busy||pending)return;try{const n=integer(qtyInput.value);if(n<1||n>LIMITS.quantity)throw Error("数量は1〜9999です");const next=cart.map(x=>({...x}));next[i].quantity=n;replaceCart(next)}catch(e){status("数量を確認してください："+e.message)}});qtyApply.dataset.applyQuantity=String(i);qtyApply.disabled=busy||!!pending;qtyInput.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat){e.preventDefault();if(!qtyApply.disabled){qtyApply.click();if(!details.isConnected)target.querySelector('[data-cart-edit="'+i+'"] summary')?.focus({preventScroll:true})}}});advanced.append(percentLabel,percentApply,qtyLabel,qtyApply);row.append(actions,details);target.append(row)}
for(const id of ["basketDiscountType","basketDiscountValue","basketDiscountApply","basketDiscountReset"])$(id).disabled=busy||!!pending||!c;$("discountTotal").textContent=yen(c?.lines.reduce((n,l)=>n+l.discount,0)??0);$("total").textContent=yen(c?.total??0);$("tax").textContent=yen(c?.tax??0);const taxRows=$("cartTaxRows");taxRows.replaceChildren();if(expandedCatalog()&&c)for(const g of c.groups)taxRows.append(el("p",taxCategoryLabel(g)+" "+yen(g.gross)+"（税 "+yen(g.tax)+"）"));let received=null;try{received=integer($("received").value)}catch{}$("change").textContent=c&&received!==null&&received>=c.total?yen(received-c.total):"—";$("prepare").disabled=busy||!!pending||!!cashState?.book.pending||!ready||taxSetupRequired()||taxMode&&!saleDayOpen()||!c||received===null||received<c.total;$("exactCash").disabled=busy||!!pending||!c;$("clearCart").disabled=busy||!!pending||!cart.length;$("received").disabled=busy||!!pending;drawPaymentStatus(c,received);drawCompletedSale();drawProductImportControls();drawSetupGuide();drawCashActions();issuerFormState();if(typeof window.ogbFiscalControls==="function")window.ogbFiscalControls()}
function paymentInputAllowed(){return ready&&!busy&&!pending&&!cashState?.book.pending&&!taxSetupRequired()&&(!taxMode||saleDayOpen())&&cart.length>0}
function drawPaymentStatus(c,received){const allowed=paymentInputAllowed(),input=$("received"),out=$("paymentStatus"),raw=input.value;
 for(const b of document.querySelectorAll("[data-cash-amount]"))b.disabled=!allowed;
 $("clearReceived").disabled=!allowed||!raw;
 let message="",state="neutral";
 if(!c)message="商品を選択してください。";
 else if(!raw)message="お預かり金額を入力してください。";
 else if(received===null){message="金額は0以上の整数で入力してください。";state="error"}
 else if(received<c.total){message="不足金額 "+yen(c.total-received);state="error"}
 else if(!$("prepare").disabled){message="金額を確認して会計へ進んでください。";state="ready"}
 if(out.textContent!==message)out.textContent=message;out.dataset.state=state;
 input.setAttribute("aria-invalid",String(!!c&&!!raw&&(received===null||received<c.total)));
}
function drawCompletedSale(){
 if(!ready||pending||cashState?.book.pending||cart.length||taxSetupRequired())completedSale=null;
 const box=$("completedSale"),entry=completedSale;box.hidden=!entry;
 $("completedSaleReceipt").disabled=!entry||busy||!!receiptEntry;
 $("nextCustomer").disabled=!entry||busy||!!receiptEntry||$("barcodeInput").disabled;
 if(!entry){for(const id of ["completedSaleNumber","completedSaleTotal","completedSaleReceived","completedSaleChange"])$(id).textContent="";return}
 const event=entry.event,values={completedSaleNumber:"保存済み取引 #"+entry.sequence,completedSaleTotal:yen(event.cart.total),completedSaleReceived:yen(event.payment.received),completedSaleChange:yen(event.payment.change)};
 for(const [id,value] of Object.entries(values))if($(id).textContent!==value)$(id).textContent=value;
}
function drawSetupGuide(){
 const root=$("setupGuide");
 if(!ready||!master||!cashState||pending||cashState.book.pending||cart.length){root.hidden=true;return}
 const needTax=taxSetupRequired(),cats=master.categories.filter(c=>c.active),products=master.products.filter(p=>p.active&&cats.some(c=>c.id===p.categoryId)),last=cashState.book.days.at(-1),open=!!last&&!last.close;
 root.hidden=!needTax&&cats.length>0&&products.length>0&&open;
 $("setupGuideMode").textContent=taxMode?"新税区分試験モード":partialMode?"部分返品試験モード":rollingMode?"長期運用試験モード":"通常の練習モード";
 $("setupTaxRow").hidden=!taxMode;$("setupTaxState").textContent=needTax?"未設定":"設定済み";
 $("setupCategoryState").textContent=cats.length?"使用中 "+cats.length+"件":"未登録";
 $("setupProductState").textContent=products.length?"販売可能 "+products.length+"件":"販売可能な商品なし";
 $("setupDayState").textContent=open?last.date+" 営業中":last?last.date+" 締め済み":"未登録";
 $("setupTaxGo").disabled=busy||!needTax;
 $("setupCategoryGo").disabled=busy||needTax;
 $("setupProductGo").disabled=busy||needTax||!cats.length;
 $("setupDayGo").disabled=busy||needTax||open;
 $("setupGuideNote").textContent=needTax?"先に価格基準を設定してください。":taxMode?"営業開始と商品登録が必要です。":"開始現金を登録すると日次締めを利用できます。通常の練習会計は営業開始未登録でも利用できます（既存の試験仕様）。";
}
function jumpSetup(panel,field){
 if(busy||!ready||pending||cashState?.book.pending||cart.length||!practiceJumpAllowed(panel))return;
 const root=$(panel),target=$(field);
 if(root.tagName==="DETAILS")root.open=true;
 if(!target.disabled&&!target.closest("[hidden]")){target.focus();target.scrollIntoView({block:"nearest"})}
}
$("setupTaxGo").onclick=()=>jumpSetup("taxSetupPanel","taxPriceBasis");
$("setupCategoryGo").onclick=()=>jumpSetup("master","categoryName");
$("setupProductGo").onclick=()=>jumpSetup("master","sku");
$("setupDayGo").onclick=()=>jumpSetup("cashPanel","openingCash");
function draw(){drawDocumentArchive();drawIssuerSettings();if(typeof window.ogbPracticeBackupControls==="function")window.ogbPracticeBackupControls();if(typeof window.ogbFiscalControls==="function")window.ogbFiscalControls();if(!ready){for(const id of ["checkout","master","history","pending","cashPanel","receipt","transferPanel"])$(id).hidden=true;$("refresh").disabled=true;drawCompletedSale();drawSetupGuide();return}$("refresh").disabled=busy;taxUi();$("checkout").hidden=!!pending||!!cashState?.book.pending||taxSetupRequired();$("master").hidden=!!pending||taxSetupRequired();$("history").hidden=!!pending;$("pending").hidden=!pending;if(pending){$("pendingSummary").textContent=pending.kind==="sale"?"合計 "+yen(pending.cart.total)+" ／ お預かり "+yen(pending.payment.received)+" ／ お釣り "+yen(pending.payment.change):(pending.kind==="partial-reversal"?"部分返品返金 ":"取消返金 ")+yen(pending.refund);$("pendingReturnLines").replaceChildren();if(pending.kind==="partial-reversal")for(const l of pending.lines)$("pendingReturnLines").append(el("p",l.name+" × "+l.quantity+"　"+yen(l.gross)));$("confirmCash").disabled=busy;$("abandonCash").disabled=busy}
$("search").disabled=busy||!!pending;for(const id of ["barcodeInput","barcodeAdd"])$(id).disabled=busy||!!pending||!!cashState?.book.pending||taxSetupRequired()||taxMode&&!saleDayOpen();for(const x of $("master").querySelectorAll("input,select,button"))x.disabled=busy||!!pending;$("sample").disabled=busy||!!pending||master.products.length!==0||master.categories.length!==0;drawTiles();drawCart();drawMasterRows();drawHistory();drawDetail();drawCash();drawReceipt();drawTransfer();drawSetupGuide();$("fiscalPanel").hidden=false}
function drawMaster(){const s=$("productCategory"),old=s.value;s.replaceChildren();for(const c of master.categories.filter(c=>c.active)){const o=el("option",c.name);o.value=c.id;s.append(o)}if([...s.options].some(o=>o.value===old))s.value=old;const f=$("masterCategoryFilter"),previous=f.value,all=el("option","すべて");all.value="";f.replaceChildren(all);for(const c of master.categories){const o=el("option",c.name+(c.active?"":"（停止）"));o.value=c.id;f.append(o)}if([...f.options].some(o=>o.value===previous))f.value=previous;$("masterCategoryInfo").textContent="登録 "+master.categories.length+"件 ／ 使用中 "+master.categories.filter(c=>c.active).length+"件"}
function resetEdit(){editProduct=null;$("sku").readOnly=false;for(const id of ["sku","productName","price","jan"])$(id).value="";$("saveProduct").textContent="商品追加";$("cancelProductEdit").hidden=true;$("productFormHeading").textContent="新規商品登録";$("masterEditInfo").textContent=""}
function drawMasterRows(){if(!master)return;const rows=$("masterRows");rows.replaceChildren();const filter=$("masterCategoryFilter").value,active=$("masterActiveFilter").value;const items=searchCatalog(master,{query:$("masterSearch").value,categoryId:filter||null,includeInactive:true}).filter(p=>!active||p.active===(active==="active"));$("masterResultInfo").textContent=items.length+"件表示 ／ 全 "+master.products.length+"件";for(const p of items){const row=el("div");row.className="master-row";row.dataset.masterState=p.active?"active":"inactive";const info=el("span");info.append(el("strong",p.name),el("small",p.sku+" ／ "+(master.categories.find(c=>c.id===p.categoryId)?.name??"")+" ／ "+priceCaption(p)+" ／ "+(p.active?"販売中":"販売停止")));row.append(info);const b=button("編集",()=>{if(busy||pending||cart.length)return;editProduct={id:p.id,revision:master.revision};$("sku").value=p.sku;$("sku").readOnly=true;$("productName").value=p.name;$("price").value=String(p.unitPrice);if(expandedCatalog())$("taxCategory").value=p.taxCategory;else $("rate").value=String(p.rate);$("jan").value=p.barcode;$("productCategory").value=p.categoryId;$("saveProduct").textContent="変更を保存";$("cancelProductEdit").hidden=false;$("productFormHeading").textContent="商品情報の編集";$("masterEditInfo").textContent="編集中： "+p.sku+" ／ "+p.name+"（商品コードは変更できません）";$("productName").focus()});b.dataset.editSku=p.sku;b.disabled=busy||!!pending||!!cart.length;const toggle=button(p.active?"販売停止":"販売再開",guard(async()=>{if(!confirm(p.name+" を"+(p.active?"販売停止":"販売再開")+"しますか？"))return;await saveMaster(master.categories,master.products.map(x=>x.id===p.id?{...x,active:!x.active}:x));resetEdit();status("販売状態を変更しました。")}));toggle.dataset.toggleSku=p.sku;toggle.disabled=busy||!!pending||!!cart.length;row.append(b,toggle);rows.append(row)}}
function drawHistory(){const rows=$("historyRows");rows.replaceChildren();for(const row of historyRows){const ev=row.event,p=el("div");p.className="history-row";if(selectedEntry?.event.id===ev.id)p.classList.add("history-selected");p.append(el("span","#"+row.sequence+"　"+ev.businessDate+"　"+(ev.kind==="sale"?"現金売上 "+yen(ev.cart.total):(ev.kind==="partial-reversal"?"部分返品 ":"全額取消 ")+yen(ev.refund))));const b=button("明細",guard(async()=>{const info=await j.getTransactionDetail(ev.id);setDetail(info);$("returnReason").value="";drawDetail();$("transactionDetailHeading").focus({preventScroll:true});$("transactionDetailHeading").scrollIntoView({block:"nearest"})}));b.dataset.sequence=String(row.sequence);b.setAttribute("aria-label","取引 #"+row.sequence+" の明細");if(selectedEntry?.event.id===ev.id)b.setAttribute("aria-current","true");b.disabled=busy||!!pending;p.append(b);rows.append(p)}$("historyMore").hidden=historyCursor===null;$("historyMore").disabled=busy||!!pending;for(const id of ["historyDate","historyNumber","historyKind","historySearch","historyToday","historyReset"])$(id).disabled=busy||!!pending;$("historyInfo").textContent=historyRows.length+"件表示"+(historyCursor===null?"":"（続きあり）")}
function setDetail(info){selectedEntry=info.entry;selectedReversal=info.reversal;selectedBalance=info.balance??null;selectedReturns=info.returns??[];partialSelection=new Map()}
function returnAvailabilityMessage(e){if(e.kind!=="sale")return "返品・取消の記録です。元の販売取引を選択してください。";if(selectedReversal||selectedBalance?.fullyReturned)return "返金済みです。重複して返金することはできません。";if(cart.length)return "会計中の明細を完了してから返品してください。";if(cashState?.book.pending)return "未確定の現金処理を先に確認してください。";if(cashState?.book.days.at(-1)?.close)return "営業が締め済みです。営業開始後に返品してください。";if(partialMode&&!cashState?.book.days.length)return "営業を開始してから返品してください。";if(!ready||busy||pending)return "処理中です。保存状態を確認してください。";if(partialMode&&(selectedReturns.length||e.version===2))return "返品する商品・数量と理由を指定してください。";return "返品・取消理由を選択し、返金額を確認してください。";}
function returnBlocked(){return busy||!ready||!!pending||!!cashState?.book.pending||!!cart.length||!!cashState?.book.days.at(-1)?.close||partialMode&&!cashState?.book.days.length}
function partialProposal(){if(!selectedEntry||selectedEntry.event.kind!=="sale"||!selectedBalance||selectedBalance.fullyReturned)throw Error("返品対象を確認してください");const selection=[];for(const l of selectedBalance.lines){const raw=partialSelection.get(l.lineIndex)??"0";if(!/^\d{1,4}$/.test(raw)||Number(raw)>l.remainingQuantity)throw Error("返品数量は残り数量以内で入力してください");const quantity=Number(raw);if(quantity)selection.push({lineIndex:l.lineIndex,quantity})}if(!selection.length)throw Error("返品する数量を選択してください");const input={id:crypto.randomUUID(),registerId:reg,businessDate:cashState.book.days.at(-1).date,createdAt:new Date().toISOString(),reason:$("returnReason").value||"customer-return",selection};return {input,event:(selectedEntry.event.version===2?makeTaxCashPartialReversal:makeCashPartialReversal)(input,selectedEntry.event,selectedReturns.map(r=>r.event))}}
function updatePartialPreview(){const out=$("partialQuote"),apply=$("startPartialReturn");apply.disabled=true;out.textContent="返品する数量を選択してください";if(!selectedBalance||selectedBalance.fullyReturned)return;try{if(!cashState?.book.days.at(-1)||cashState.book.days.at(-1).close){out.textContent="営業を開始してから返品してください";return}const q=partialProposal();out.textContent="今回の返金額 "+yen(q.event.refund)+" ／ 残り返金可能額 "+yen(selectedBalance.remainingRefund-q.event.refund);apply.disabled=returnBlocked()||!$("returnReason").value}catch(e){out.textContent=e.message}}
function drawPartial(){const panel=$("partialReturnPanel"),rows=$("partialReturnRows");panel.hidden=!partialMode||selectedEntry?.event.kind!=="sale"||!selectedBalance||selectedBalance.fullyReturned;rows.replaceChildren();if(panel.hidden)return;for(const l of selectedBalance.lines){const row=el("div");row.className="partial-line";const label=el("label",l.name+"（"+l.sku+"）"),q=el("input");q.type="number";q.min="0";q.max=String(l.remainingQuantity);q.step="1";q.inputMode="numeric";q.value=partialSelection.get(l.lineIndex)??"0";q.dataset.returnLine=String(l.lineIndex);q.disabled=returnBlocked()||!l.remainingQuantity;q.oninput=()=>{partialSelection.set(l.lineIndex,q.value);updatePartialPreview()};label.append(q);row.append(el("p","購入 "+l.originalQuantity+"点 ／ 返品済み "+l.returnedQuantity+"点 ／ 残り "+l.remainingQuantity+"点"),label);rows.append(row)}$("partialAll").disabled=returnBlocked();$("partialClear").disabled=returnBlocked();updatePartialPreview()}
function drawDetail(){const box=$("transactionDetail"),rows=$("transactionLines");box.hidden=!selectedEntry||!!pending;if(box.hidden){$("selectedTransactionSummary").textContent="";$("returnAvailability").textContent="";return}rows.replaceChildren();const e=selectedEntry.event;$("selectedTransactionSummary").textContent="選択中：取引 #"+selectedEntry.sequence+" ／ "+(e.kind==="sale"?"販売 "+yen(e.cart.total):"返金 "+yen(e.refund));$("returnAvailability").textContent=returnAvailabilityMessage(e);rows.append(el("p","取引番号 #"+selectedEntry.sequence+"　"+e.businessDate));if(e.kind==="sale"){for(const l of e.cart.lines)rows.append(el("p",l.name+" × "+l.quantity+"　"+yen(l.gross)+"（値引き "+yen(l.discount)+"）"));rows.append(el("p","合計 "+yen(e.cart.total)+"　消費税 "+yen(e.cart.tax)+"　お預かり "+yen(e.payment.received)+"　お釣り "+yen(e.payment.change)));if(selectedReversal)rows.append(el("p","全額取消済み　取引番号 #"+selectedReversal.sequence));else if(selectedBalance){rows.append(el("p","累積返金 "+yen(selectedBalance.refunded)+" ／ 残り返金可能額 "+yen(selectedBalance.remainingRefund)));for(const l of selectedBalance.lines)rows.append(el("p",l.name+"　返品済み "+l.returnedQuantity+"点／残り "+l.remainingQuantity+"点"));if(selectedBalance.fullyReturned)rows.append(el("p","全数量返品済み"));for(const r of selectedReturns)rows.append(el("p","返品取引 #"+r.sequence+"　"+r.event.businessDate+"　"+yen(r.event.refund)))}}else{rows.append(el("p",(e.kind==="partial-reversal"?"部分返品返金 ":"全額取消返金 ")+yen(e.refund)+"　元取引ID "+e.originalId));if(e.kind==="partial-reversal")for(const l of e.lines)rows.append(el("p",l.name+" × "+l.quantity+"　"+yen(l.gross)))}const sale=e.kind==="sale",closed=!!selectedReversal||!!selectedBalance?.fullyReturned;$("receiptPreview").disabled=busy||!(sale||partialMode&&e.kind==="partial-reversal");$("receiptPreview").textContent=e.kind==="partial-reversal"?"練習返品明細":"練習レシート・領収書";$("returnReason").disabled=returnBlocked()||!sale||closed;$("startReturn").disabled=returnBlocked()||!sale||closed||!!selectedReturns.length||!$("returnReason").value;$("startReturn").hidden=partialMode&&(!!selectedReturns.length||sale&&e.version===2);drawPartial()}
$("partialAll").onclick=()=>{if(returnBlocked()||!selectedBalance)return;partialSelection=new Map(selectedBalance.lines.map(l=>[l.lineIndex,String(l.remainingQuantity)]));drawPartial()};
$("partialClear").onclick=()=>{if(returnBlocked())return;partialSelection=new Map();drawPartial()};
$("startPartialReturn").onclick=guard(async()=>{if(!partialMode||!selectedEntry||cart.length||pending||cashState?.book.pending||!$("returnReason").value)throw Error("返品対象を確認してください");const q=partialProposal(),originalId=selectedEntry.event.id;if(!confirm("取引 #"+selectedEntry.sequence+" の "+q.event.lines.reduce((n,l)=>n+l.quantity,0)+"点を返品し、"+yen(q.event.refund)+" を返金しますか？ 元取引は残ります。"))return;await j.preparePartialReversal(q.input,originalId,q.event);await refresh(false);status("部分返品の未確定記録を保存しました。現金移動の有無を確認してください。")});
async function loadHistory(append=false){const x=await j.searchEntries({...historyFilter,before:append?historyCursor:null,limit:100});historyRows=append?[...historyRows,...x.entries]:x.entries;historyCursor=x.nextBefore;drawHistory()}
async function refresh(show=true){completedSale=null;combinedUiPlan=null;receiptEntry=null;invoiceDraft=null;returnReview=null;documentCopy=null;invalidateDocumentArchivePlans();invalidateTransfer();if(typeof window.ogbInvalidateVerification==="function")window.ogbInvalidateVerification();if(typeof window.ogbInvalidateFiscal==="function")window.ogbInvalidateFiscal();const recovered=await j.recover();pending=recovered.pending;const head=await j.readPeriodHead();rollingHead=rollingMode?head:null;if(rollingMode){$("rollingHead").textContent=head?"確定済み "+head.number+"期間／現行期間 "+(head.number+1)+"／開始可能日 "+head.firstAllowedDate:"現行期間 1（まだ切替なし）";if(typeof window.ogbRollingInvalidate==="function")window.ogbRollingInvalidate()}$("periodHeadStatus").textContent=head?"確定期間境界："+head.number+"期間／次の取引番号 "+head.nextSequence+"／開始可能日 "+head.firstAllowedDate:"確定期間境界：未記録";const cap=await j.readCapacity(),fraction=Math.max(cap.bytes/cap.byteLimit,cap.entries/cap.entryLimit);$("capacityAlert").hidden=fraction<.75;$("capacityAlert").textContent=fraction>=.9?"台帳容量が上限に近づいています。営業終了時にバックアップを確認してください。":"台帳容量の75%以上を使用しています。";$("capacityStatus").textContent="台帳容量 約"+(cap.bytes/1048576).toFixed(2)+" / "+(cap.byteLimit/1048576).toFixed(0)+" MiB、取引 "+nf.format(cap.entries)+" / "+nf.format(cap.entryLimit)+"件"+(fraction>=.9?"　警告：上限に近づいています。バックアップを確認してください。":fraction>=.75?"　注意：上限の75%以上です。":"");if(rollingMode)$("rollingCapacity").textContent="現行期間の取引 "+nf.format(cap.entries)+" / "+nf.format(cap.entryLimit)+"件 ／ 約"+(cap.bytes/1048576).toFixed(2)+" / "+(cap.byteLimit/1048576).toFixed(0)+" MiB";cashState=await j.readCash();master=await j.readCatalog();drawMaster();if(selectedEntry){const x=await j.getTransactionDetail(selectedEntry.event.id);setDetail(x)}await loadHistory();if(show)status(pending?"未確定の会計があります。練習上の現金移動を確認してください。":"練習モード・会計可能");draw()}
async function saveMaster(categories,products){if(cart.length)throw Error("会計明細を空にしてから商品を登録してください。");master=await j.saveCatalog(master.revision,{categories,products});await refresh(false)}
$("refresh").onclick=guard(()=>refresh());
$("barcodeAdd").onclick=scanBarcode;$("barcodeInput").onkeydown=e=>{if(e.key!=="Enter"||e.isComposing)return;e.preventDefault();if(!e.repeat)scanBarcode()};$("barcodeInput").oninput=()=>{$("barcodeStatus").textContent="";delete $("barcodeStatus").dataset.state};
$("search").oninput=drawTiles;$("masterSearch").oninput=drawMasterRows;$("masterCategoryFilter").onchange=drawMasterRows;$("masterActiveFilter").onchange=drawMasterRows;$("masterFilterReset").onclick=()=>{if(!ready||busy||pending)return;$("masterSearch").value="";$("masterCategoryFilter").value="";$("masterActiveFilter").value="";drawMasterRows();$("masterSearch").focus()};$("cancelProductEdit").onclick=resetEdit;$("received").oninput=()=>{attempt=null;drawCart()};
$("basketDiscountApply").onclick=()=>{if(busy||pending||!cart.length)return;try{const next=basketDiscount(cart,$("basketDiscountType").value,integer($("basketDiscountValue").value)),before=sum().total,after=currentCart(next).total;if(before===after){status("追加値引きは0円です。");return}if(!confirm("現在の合計 "+yen(before)+" から "+yen(before-after)+" を追加値引きし、"+yen(after)+" にしますか？"))return;$("basketDiscountValue").value="";replaceCart(next);status("会計全体の追加値引きを適用しました。")}catch(e){status("追加値引きを確認してください："+e.message)}};
$("basketDiscountReset").onclick=()=>{if(busy||pending||!cart.length||!confirm("明細・会計全体の値引きをすべて解除しますか？"))return;replaceCart(cart.map(l=>({...l,discount:0})));$("basketDiscountValue").value=""};
$("exactCash").onclick=()=>{if(!busy&&!pending&&cart.length){$("received").value=String(sum().total);attempt=null;drawCart()}};
function setReceivedShortcut(value){if(!paymentInputAllowed())return;$("received").value=value;attempt=null;drawCart();$("received").focus({preventScroll:true})}
for(const b of document.querySelectorAll("[data-cash-amount]"))b.onclick=()=>setReceivedShortcut(b.dataset.cashAmount);
$("clearReceived").onclick=()=>setReceivedShortcut("");
$("received").addEventListener("keydown",e=>{if(e.key!=="Enter"||e.isComposing||e.repeat)return;e.preventDefault();if(!$("prepare").disabled){$("prepare").focus();$("prepare").scrollIntoView({block:"nearest"})}});
$("clearCart").onclick=()=>{if(!busy&&!pending&&confirm("練習中の明細をクリアしますか？")){cart=[];attempt=null;$("barcodeInput").value="";$("barcodeStatus").textContent="";delete $("barcodeStatus").dataset.state;$("basketDiscountValue").value="";$("received").value="";drawCart();drawMasterRows();drawDetail()}};
$("prepare").onclick=guard(async()=>{const c=sum(),received=integer($("received").value);if(taxSetupRequired()||taxMode&&!saleDayOpen()||!c||received<c.total)throw Error("営業開始とお預かり金額を確認してください。");if(!attempt)attempt={id:crypto.randomUUID(),registerId:reg,businessDate:cashState?.book.days.at(-1)?.date??day(),createdAt:new Date().toISOString(),lines:cart.map(x=>({...x})),received,...(expandedCatalog()?{priceBasis:master.priceBasis}:{})};const x=expandedCatalog()?await j.prepareTaxSale(attempt):await j.prepareSale(attempt);if(x.status==="committed"){cart=[];attempt=null;$("barcodeInput").value="";$("barcodeStatus").textContent="";delete $("barcodeStatus").dataset.state;$("basketDiscountValue").value="";$("received").value="";await refresh(false);status("登録済みの練習会計を確認しました。");return}pending=x.event;await refresh(false);status("未確定会計を保存しました。練習上の現金授受を確認してください。")});
$("confirmCash").onclick=guard(async()=>{if(!pending)throw Error("未確定会計がありません。");const x=await j.confirmCash(pending.id,"cash-exchange-verified");cart=[];attempt=null;$("barcodeInput").value="";$("barcodeStatus").textContent="";delete $("barcodeStatus").dataset.state;$("basketDiscountValue").value="";$("received").value="";await refresh(false);if(x.status==="committed"&&x.entry.event.kind==="sale"&&!pending){const saved=await j.getTransactionDetail(x.entry.event.id);if(saved.entry.event.id!==x.entry.event.id||saved.entry.sequence!==x.entry.sequence||saved.entry.event.kind!=="sale")throw Error("確定取引の再確認に失敗しました");completedSale=saved.entry}status("練習会計を確定しました。取引番号 #"+x.entry.sequence)});
$("abandonCash").onclick=guard(async()=>{if(!pending||!confirm("現金移動がなかったことを確認し、練習会計を中止しますか？"))return;await j.abandon(pending.id,"no-cash-moved");cart=[];attempt=null;$("barcodeInput").value="";$("barcodeStatus").textContent="";delete $("barcodeStatus").dataset.state;$("basketDiscountValue").value="";$("received").value="";await refresh(false);status("練習会計を中止しました。")});
$("categoryForm").onsubmit=guard(async()=>{await saveMaster([...master.categories,{id:crypto.randomUUID(),name:$("categoryName").value.trim(),active:true}],master.products);$("categoryName").value="";status("カテゴリーを登録しました。")});
$("productForm").onsubmit=guard(async()=>{const old=editProduct?master.products.find(x=>x.id===editProduct.id):null;if(editProduct&&(!old||editProduct.revision!==master.revision))throw Error("商品台帳が変更されました。編集を中止して読み直してください。");const p={id:old?.id??crypto.randomUUID(),sku:old?.sku??$("sku").value.trim(),name:$("productName").value.trim(),categoryId:$("productCategory").value,unitPrice:integer($("price").value),...(expandedCatalog()?{taxCategory:$("taxCategory").value}:{rate:Number($("rate").value)}),barcode:$("jan").value.trim(),active:old?.active??true};if(old&&!confirm("商品情報を変更しますか？過去の会計金額は変更されません。"))return;await saveMaster(master.categories,old?master.products.map(x=>x.id===old.id?p:x):[...master.products,p]);resetEdit();status(old?"商品情報を更新しました。":"商品を登録しました。")});
$("historySearch").onclick=guard(async()=>{const raw=$("historyNumber").value.trim();if(raw&&!/^[1-9]\d{0,15}$/.test(raw))throw Error("取引番号を確認してください。");const number=raw?Number(raw):null;if(number!==null&&!Number.isSafeInteger(number))throw Error("取引番号が上限を超えています。");historyFilter={date:$("historyDate").value||null,sequence:number,kind:$("historyKind").value||null};selectedEntry=null;await loadHistory()});
$("historyReset").onclick=guard(async()=>{historyFilter={};$("historyDate").value="";$("historyNumber").value="";$("historyKind").value="";selectedEntry=null;await loadHistory()});
$("historyToday").onclick=guard(async()=>{$("historyDate").value=day();$("historyNumber").value="";$("historyKind").value="";historyFilter={date:$("historyDate").value,sequence:null,kind:null};selectedEntry=null;await loadHistory()});
$("historyNumber").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat){e.preventDefault();if(!$("historySearch").disabled)$("historySearch").click()}});
$("historyMore").onclick=guard(()=>loadHistory(true));$("closeDetail").onclick=()=>{const sequence=selectedEntry?.sequence;selectedEntry=null;drawHistory();drawDetail();const button=sequence?$("historyRows").querySelector('[data-sequence="'+sequence+'"]'):null;if(button&&!button.disabled){button.focus({preventScroll:true});button.scrollIntoView({block:"nearest"})}};$("returnReason").onchange=drawDetail;
$("startReturn").onclick=guard(async()=>{if(!selectedEntry||selectedEntry.event.kind!=="sale"||selectedEntry.event.version===2||selectedReversal||selectedReturns.length||cart.length||pending||cashState?.book.pending||cashState?.book.days.at(-1)?.close||partialMode&&!cashState?.book.days.length)throw Error("返金対象を確認してください。");const reason=$("returnReason").value;if(!["entry-error","customer-return"].includes(reason))throw Error("理由を選択してください。");const orig=selectedEntry.event;if(!confirm("取引 #"+selectedEntry.sequence+" を全額返金 "+yen(orig.cart.total)+" しますか？ 元取引は残ります。"))return;const input={id:crypto.randomUUID(),registerId:reg,businessDate:cashState?.book.days.at(-1)?.date??day(),createdAt:new Date().toISOString(),reason};await j.prepareReversal(input,orig.id);await refresh(false);status("全額返金の未確定記録を保存しました。練習上の返金を確認してください。")});
function drawReceipt(){drawCompletedSale();const root=$("receipt");root.hidden=!receiptEntry||!!pending||!!cashState?.book.pending;if(root.hidden){root.dataset.printable="false";$("receiptPrintStatus").textContent="";return}const e=receiptEntry.event,lines=$("receiptLines");lines.replaceChildren();drawInvoiceControls(e);$("receiptSwitch").hidden=e.kind==="partial-reversal"||!!invoiceDraft||!!returnReview;if(invoiceDraft){drawInvoiceDraft(lines,invoiceDraft);drawCopyInfo(lines);return}if(returnReview){drawReturnReview(lines,returnReview);drawCopyInfo(lines);return}if(e.kind==="partial-reversal"){$("receiptTitle").textContent="練習返品明細";lines.append(el("p","OGB POS 練習専用"),el("p",e.businessDate+"　返品取引 #"+receiptEntry.sequence),el("p","元取引ID "+e.originalId));for(const l of e.lines)lines.append(el("p",l.name+" × "+l.quantity+"　"+yen(l.gross)));if(e.groups)for(const g of e.groups)lines.append(el("p",taxCategoryLabel(g)+"返金 "+yen(g.gross)+"（税 "+yen(g.tax)+"）"));lines.append(el("h3","返金額 "+yen(e.refund)),el("p","内部集計用税額 "+yen(e.tax)));return}$("receiptTitle").textContent=receiptMode==="receipt"?"練習レシート":"練習領収書";$("receiptSwitch").textContent=receiptMode==="receipt"?"領収書表示に切替":"レシート表示に切替";lines.append(el("p","OGB POS 練習専用"),el("p",e.businessDate+"　取引 #"+receiptEntry.sequence));for(const l of e.cart.lines)lines.append(el("p",l.name+" × "+l.quantity+"　"+yen(l.gross)+"　"+taxCategoryLabel(l)+(l.discount?"（値引き "+yen(l.discount)+"）":"")));if(e.cart.groups)lines.append(el("p","登録価格基準："+basisLabel(e.cart.priceBasis)));for(const t of e.cart.groups??e.cart.rates)lines.append(el("p",taxCategoryLabel(t)+"対象 "+yen(t.gross)+"（税 "+yen(t.tax)+"）"));lines.append(el("h3","合計 "+yen(e.cart.total)),el("p","現金預かり "+yen(e.payment.received)+"　釣銭 "+yen(e.payment.change)));if(receiptEntry.reversal)lines.append(el("p","全額取消済み（取引 #"+receiptEntry.reversal.sequence+"）"));else if(receiptEntry.balance&&receiptEntry.balance.refunded>=0&&receiptEntry.balance.lines.some(l=>l.returnedQuantity>0))lines.append(el("p","返品済み数量あり／累積返金 "+yen(receiptEntry.balance.refunded)))}
function openSelectedPracticeReceipt(){if(!selectedEntry||!(selectedEntry.event.kind==="sale"||partialMode&&selectedEntry.event.kind==="partial-reversal"))throw Error("対象取引を選択してください。");receiptEntry={...selectedEntry,reversal:selectedReversal,balance:selectedBalance};receiptMode="receipt";invoiceDraft=null;returnReview=null;documentCopy=null;$("documentFile").value="";$("invoiceRecipient").value="";$("invoiceMode").value="receipt";$("invoiceStatus").textContent="";$("receiptPrintStatus").textContent="";drawReceipt();$("receipt").scrollIntoView({block:"nearest"})}
$("receiptPreview").onclick=guard(async()=>{openSelectedPracticeReceipt()});
$("completedSaleReceipt").onclick=guard(async()=>{if(!completedSale||pending||cashState?.book.pending||cart.length||receiptEntry)throw Error("完了済みの販売取引を確認してください");const id=completedSale.event.id,sequence=completedSale.sequence,info=await j.getTransactionDetail(id);if(info.entry.event.id!==id||info.entry.sequence!==sequence||info.entry.event.kind!=="sale")throw Error("対象取引を再確認してください");setDetail(info);drawDetail();openSelectedPracticeReceipt()});
$("nextCustomer").onclick=()=>{if(!completedSale||busy||pending||cashState?.book.pending||cart.length||receiptEntry||$("barcodeInput").disabled)return;completedSale=null;drawCompletedSale();$("barcodeInput").focus();$("barcodeInput").scrollIntoView({block:"nearest"})};
$("receiptPaper").onchange=()=>{const value=$("receiptPaper").value;$("receiptPaperBody").dataset.paper=["a4","80","58"].includes(value)?value:"a4";$("receiptPrintStatus").textContent=""};
$("receiptSwitch").onclick=()=>{receiptMode=receiptMode==="receipt"?"receipt-alt":"receipt";$("receiptPrintStatus").textContent="";drawReceipt()};
$("receiptPrint").onclick=()=>{if(!ready||busy||pending||cashState?.book.pending||!receiptEntry||$("receipt").hidden||invoiceDraft||returnReview||$("receipt").dataset.printable!=="true")return;try{$("receiptPrintStatus").textContent="印刷画面を開く要求を行いました。印刷・交付の完了は確認できません。";window.print()}catch(e){$("receiptPrintStatus").textContent="印刷画面を開けませんでした："+e.message}};
$("receiptClose").onclick=()=>{receiptEntry=null;invoiceDraft=null;returnReview=null;documentCopy=null;drawReceipt()};
function issuerFormState(){
 const panel=$("issuerPanel"),save=$("issuerSave");if(panel.hidden||!master){save.disabled=true;return}
 const blocked=busy||!ready||!!pending||!!cashState?.book.pending||!!cart.length;
 for(const input of $("issuerForm").querySelectorAll("input,button"))input.disabled=blocked;
 const history=master.issuerHistory??[],date=$("issuerDate").value,last=history.at(-1)?.effectiveFrom,dayDate=cashState?.book.days.at(-1)?.date,name=$("issuerName").value.trim(),number=$("issuerNumber").value.trim();
 let message=blocked?"会計・現金処理を完了してから設定してください。":!date?"適用開始日を入力してください。":last&&date<=last?"適用開始日は最新の登録履歴より後の日付にしてください。":dayDate&&date<=dayDate?"登録済みの営業日より後の日付にしてください。":!name?"発行者名を入力してください。":number&&!/^T[0-9]{13}$/.test(number)?"登録番号はTと13桁の数字で入力してください。":"入力内容を確認し、履歴を追加してください。";
 save.disabled=blocked||!date||!!(last&&date<=last)||!!(dayDate&&date<=dayDate)||!name||!!(number&&!/^T[0-9]{13}$/.test(number));$("issuerInputStatus").textContent=message;
}
for(const id of ["issuerDate","issuerName","issuerNumber","issuerSimplified"])$(id).addEventListener("input",issuerFormState);
function drawIssuerSettings(){
 const panel=$("issuerPanel");panel.hidden=!ready||!taxMode||!expandedCatalog()||!!pending;if(panel.hidden)return;
 const history=master.issuerHistory??[],rows=$("issuerHistoryRows");rows.replaceChildren();const reference=saleDayOpen()?cashState.book.days.at(-1).date:day(),current=history.filter(x=>x.effectiveFrom<=reference).at(-1),future=history.filter(x=>x.effectiveFrom>reference);$("issuerReferenceDate").textContent="基準日："+reference+(saleDayOpen()?"（営業日）":"（現在の日付）");$("issuerCurrentInfo").textContent=current?current.issuer.name+" ／ "+(current.issuer.registrationNumber||"登録番号なし")+" ／ "+current.effectiveFrom+" から適用":"基準日に適用される発行者情報は未登録です。";$("issuerFutureInfo").textContent=future.length?"将来適用の設定 "+future.length+"件（次回 "+future[0].effectiveFrom+"）":"将来適用の設定なし";
 for(const x of history){const item=el("div");item.className="issuer-history";item.dataset.issuerState=x===current?"current":x.effectiveFrom>reference?"future":"past";item.append(el("strong",x.effectiveFrom+" から ／ "+(x===current?"適用中":x.effectiveFrom>reference?"将来適用":"過去の履歴")),el("p",x.issuer.name+" ／ "+(x.issuer.registrationNumber||"登録番号なし")+" ／ "+(x.issuer.simplifiedEligible?"簡易対象確認済（自己申告）":"簡易対象未確認")));rows.append(item)}
 if(!history.length)rows.append(el("p","発行者情報が登録されていません。営業開始前に登録してください。"));
 $("issuerDate").value||=day();issuerFormState();
}
$("issuerForm").onsubmit=guard(async()=>{
 if(!taxMode||!expandedCatalog()||cart.length||pending||cashState?.book.pending)throw Error("会計明細を空にしてから設定してください");
 const profile={effectiveFrom:$("issuerDate").value,issuer:{name:$("issuerName").value.trim(),registrationNumber:$("issuerNumber").value.trim(),simplifiedEligible:$("issuerSimplified").checked}};
 if(!confirm(profile.effectiveFrom+" からの発行者情報を追加しますか？過去の履歴は変更できません。登録番号の実在確認は行いません。"))return;
 await j.saveIssuerProfile(master.revision,profile,"issuer-profile-verified");$("issuerName").value="";$("issuerNumber").value="";$("issuerSimplified").checked=false;$("issuerDate").value="";await refresh(false);status("発行者情報の履歴を追加しました。")
});
function drawInvoiceControls(e){
 const visible=taxMode&&e.kind==="sale",review=taxMode&&e.kind==="partial-reversal";
 $("invoiceControls").hidden=!visible&&!review;$("invoiceSaleFields").hidden=!visible;$("invoiceReview").hidden=!review;$("invoiceBack").hidden=!invoiceDraft&&!returnReview;
 $("invoiceMode").disabled=busy;$("invoiceRecipient").disabled=busy;$("invoicePreview").disabled=busy;$("invoiceReview").disabled=busy;$("invoiceBack").disabled=busy;const printable=!invoiceDraft&&!returnReview;$("receipt").dataset.printable=String(printable);$("receiptPrint").disabled=busy||!printable;$("receiptPaper").disabled=busy||!printable;$("receiptLayoutControls").hidden=!printable;if(!printable)$("receiptPrintStatus").textContent="正式帳票の確認画面は印刷できません。";else if($("receiptPrintStatus").textContent==="正式帳票の確認画面は印刷できません。")$("receiptPrintStatus").textContent="";$("documentSave").disabled=busy||!invoiceDraft&&!returnReview;$("documentKeep").disabled=$("documentSave").disabled;$("documentFile").disabled=busy;$("documentLoad").disabled=busy||!$("documentFile").files.length;
}
function drawInvoiceDraft(lines,draft){
 $("receiptTitle").textContent={receipt:"練習領収書・確認",standard:"適格請求書・練習確認",simplified:"適格簡易請求書・練習確認"}[draft.mode];
 lines.append(el("strong","練習用・発行不可"),el("p","登録番号の実在・有効性は未確認です。"),el("p",draft.issuerName),el("p","発行者情報の適用開始日："+draft.issuerEffectiveFrom),el("p","取引日："+draft.businessDate+" ／ 取引 #"+receiptEntry.sequence));
 if(draft.registrationNumber)lines.append(el("p","登録番号（未確認）："+draft.registrationNumber));if(draft.recipient)lines.append(el("p","宛名："+draft.recipient));
 for(const l of draft.lines)lines.append(el("p",l.name+(l.reduced?" ※":"")+" × "+l.quantity+"　"+yen(l.gross)+"　"+taxCategoryLabel(l)));
 if(draft.lines.some(l=>l.reduced))lines.append(el("p","※ 軽減税率対象"));
 for(const g of [...draft.taxable,...draft.nonTaxable])lines.append(el("p",taxCategoryLabel(g)+"対象 "+yen(g.gross)+"（税額 "+yen(g.tax)+"）"));
 lines.append(el("h3","合計 "+yen(draft.total)),el("p","消費税額 "+yen(draft.tax)),el("p","現金預かり "+yen(draft.payment.received)+" ／ 釣銭 "+yen(draft.payment.change)));
 if(receiptEntry.reversal||receiptEntry.balance?.lines.some(l=>l.returnedQuantity>0))lines.append(el("p","返品記録あり。上記は元販売時点の金額です。"));
}
function drawReturnReview(lines,review){
 $("receiptTitle").textContent="返還請求書・練習税額確認";
 lines.append(el("strong","練習用・発行不可"),el("p","元取引日："+review.originalDate+" ／ 返品日："+review.returnDate),el("p","返品取引 #"+receiptEntry.sequence));
 for(const g of review.groups)lines.append(el("p",taxCategoryLabel(g)+"返金 "+yen(g.gross)+" ／ 内部配分税額 "+yen(g.internalTax)+" ／ 帳票試算税額 "+yen(g.documentTax)+" ／ 差額 "+yen(g.difference)));
 lines.append(el("h3","返金額 "+yen(review.refund)),el("p","内部配分税額 "+yen(review.internalTax)+" ／ 帳票試算税額 "+yen(review.documentTax)),el("p",review.requiresRoundingReview?"税額差異があります。正式帳票の発行前に確認が必要です。":"税額差異はありません。"),el("p","課税対象返金額 "+yen(review.taxableGross)+"。交付義務の判定は行いません。"));
}
function clearInvoicePreview(){invoiceDraft=null;returnReview=null;documentCopy=null;$("invoiceStatus").textContent="";drawReceipt()}
$("invoiceMode").onchange=clearInvoicePreview;$("invoiceRecipient").oninput=clearInvoicePreview;$("invoiceBack").onclick=clearInvoicePreview;
$("invoicePreview").onclick=guard(async()=>{
 invoiceDraft=null;returnReview=null;documentCopy=null;$("invoiceStatus").textContent="";
 try{if(!taxMode||receiptEntry?.event.kind!=="sale")throw Error("販売取引を選択してください");const id=receiptEntry.event.id,info=await j.getTransactionDetail(id),catalog=await j.readCatalog();receiptEntry={...info.entry,reversal:info.reversal,balance:info.balance};invoiceDraft=makeHistoricalInvoicePracticeDraft(info.entry.event,catalog.issuerHistory??[],{mode:$("invoiceMode").value,recipient:$("invoiceRecipient").value.trim()});$("invoiceStatus").textContent="記載事項を確認しました。正式発行はできません。"}catch(e){$("invoiceStatus").textContent="確認できません："+e.message}drawReceipt()
});
$("invoiceReview").onclick=guard(async()=>{
 invoiceDraft=null;returnReview=null;documentCopy=null;$("invoiceStatus").textContent="";
 try{if(!taxMode||receiptEntry?.event.kind!=="partial-reversal")throw Error("返品取引を選択してください");const entry=await j.getEntry(receiptEntry.event.id),original=await j.getTransactionDetail(entry.event.originalId),prior=original.returns.filter(r=>r.sequence<entry.sequence).map(r=>r.event);returnReview=reviewReturnInvoiceAmounts(original.entry.event,prior,entry.event);$("invoiceStatus").textContent="返品時の税額を照合しました。正式発行はできません。"}catch(e){$("invoiceStatus").textContent="確認できません："+e.message}drawReceipt()
});
function drawCopyInfo(lines){if(documentCopy)lines.append(el("p","保存用写しID："+documentCopy.id),el("p","写し作成日時："+documentCopy.createdAt),el("p","元取引照合済み（正式発行記録ではありません）"))}
async function currentDocumentContext(){
 if(!taxMode||!receiptEntry||pending||cashState?.book.pending)throw Error("対象取引を選択してください");
 const info=await j.getTransactionDetail(receiptEntry.event.id),entry=info.entry;
 let context;
 if(entry.event.kind==="sale"){const catalog=await j.readCatalog();context={issuerHistory:catalog.issuerHistory??[]}}
 else{const original=await j.getTransactionDetail(entry.event.originalId);context={original:original.entry.event,priorReturns:original.returns.filter(r=>r.sequence<entry.sequence).map(r=>r.event)}}
 return {entry,context,info};
}
function showDocumentCopy(record,info){
 documentCopy=record;receiptEntry={...info.entry,reversal:info.reversal,balance:info.balance};invoiceDraft=record.mode==="return-review"?null:record.document;returnReview=record.mode==="return-review"?record.document:null;
 if(invoiceDraft){$("invoiceMode").value=record.mode;$("invoiceRecipient").value=record.recipient}drawReceipt()
}
$("documentFile").onchange=()=>{if(receiptEntry)drawReceipt()};
$("documentSave").onclick=guard(async()=>{
 try{
 const preview=invoiceDraft??returnReview;if(!preview)throw Error("先に記載事項を確認してください");
 const {entry,context,info}=await currentDocumentContext(),record=documentCopy??makePracticeDocumentRecord({id:crypto.randomUUID(),createdAt:new Date().toISOString(),mode:invoiceDraft?invoiceDraft.mode:"return-review",recipient:invoiceDraft?invoiceDraft.recipient:""},entry,context);
 if(JSON.stringify(record.document)!==JSON.stringify(preview))throw Error("帳票内容が変わりました。再確認してください");
 const content=await encodePracticeDocument(record,entry,context),url=URL.createObjectURL(new Blob([content],{type:"application/json"})),a=el("a");a.href=url;a.download="OGB-POS-PRACTICE-DOCUMENT-"+record.sequence+"-"+record.id+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);showDocumentCopy(record,info);$("invoiceStatus").textContent="練習用写しの保存ファイルを作成しました。正式な発行記録ではありません。"
 }catch(e){$("invoiceStatus").textContent="保存できません："+e.message}
});
$("documentLoad").onclick=guard(async()=>{
 try{const file=$("documentFile").files[0];if(!file||file.size>PRACTICE_DOCUMENT_MAX)throw Error("512KiB以内の練習用写しを選択してください");
 const {entry,context,info}=await currentDocumentContext(),record=await decodePracticeDocument(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()),entry,context);showDocumentCopy(record,info);$("invoiceStatus").textContent="保存した写しを元取引と照合しました。正式発行はできません。"
 }catch(e){$("invoiceStatus").textContent="読み込めません："+e.message}
});
let documentLegacyExportBlocked=false,periodUiPlan=null,periodMigrationUiPlan=null;
function drawDocumentArchive(){
 const panel=$("documentArchivePanel");panel.hidden=!ready||!taxMode||!!pending;if(panel.hidden)return;
 const blocked=busy||!!pending||!!cashState?.book.pending;
 for(const x of panel.querySelectorAll("input,button"))x.disabled=blocked;
 $("documentArchiveExport").disabled=blocked||documentLegacyExportBlocked;$("documentArchivePartsCreate").disabled=blocked||documentLegacyExportBlocked;
 $("documentPeriodStoragePanel").hidden=!rollingMode||!rollingHead;
 $("documentPeriodNumber").max=String(rollingHead?.number??1);
 $("documentPeriodRecord").disabled=blocked||!periodUiPlan;$("documentPeriodRelocate").disabled=blocked||!periodUiPlan;$("documentPeriodMigrationApply").disabled=blocked||!periodMigrationUiPlan;
 $("documentArchiveApply").disabled=blocked||!documentArchivePlan;$("documentArchivePartsApply").disabled=blocked||!documentArchivePartsPlan;$("documentArchivePrev").disabled=blocked||documentPage<=1;$("documentArchiveNext").disabled=blocked||documentPage>=documentPages;
}
function invalidateDocumentArchivePlans(){documentArchivePlan=null;documentArchivePartsPlan=null;invalidateDocumentPeriodStorage();$("documentArchivePartsStatus").textContent=""}
function documentArchiveNotice(text){$("documentArchiveStatus").textContent=text}
function drawDocumentAreaCapacity(cap){
 const out=$("documentAreaCapacityRows");out.replaceChildren();
 if(!cap.available){out.append(el("p","領域別容量は全件監査が必要です。"));return}
 for(const [label,area] of [["通常帳票",cap.unfiled],["過去帳票（合計）",cap.historical]]){
  const ratio=Math.max(area.count/area.limits.records,area.archiveBytes/area.limits.bytes);
  out.append(el("p",label+"："+nf.format(area.count)+"件 ／ "+(area.archiveBytes/1048576).toFixed(2)+" MiB"+(label==="通常帳票"?" ／ 残り "+nf.format(Math.max(0,area.remainingRecords))+"件"+(ratio>=.9?"（上限に近づいています）":""):"")))
 }
 out.append(el("p",cap.historicalPerPeriodLimits?"確定期間ごと最大 "+nf.format(cap.historicalPerPeriodLimits.records)+"件・"+(cap.historicalPerPeriodLimits.bytes/1048576)+" MiB。全体上限も適用。":cap.aggregateLimitEnforced?"現在は旧全体上限を適用しています。":"通常領域と過去領域の上限を個別に管理しています。"));
}
function invalidatePeriodUiPlans(){
 periodUiPlan=null;periodMigrationUiPlan=null;
 $("documentPeriodActionStatus").textContent="";$("documentPeriodMigrationStatus").textContent="";
}
function invalidateDocumentPeriodStorage(){
 $("documentPeriodStorageRows").replaceChildren();$("documentPeriodStorageStatus").textContent="";
 invalidatePeriodUiPlans()
}
for(const [field,event] of [["rollingFiles","change"],["rollingPeriodPassword","input"]])$(field).addEventListener(event,()=>{invalidateDocumentPeriodStorage();drawDocumentArchive()});
for(const [field,event] of [["documentPeriodNumber","input"],["documentPeriodControl","change"],["documentPeriodFiles","change"],["documentPeriodReadPassword","input"],["documentPeriodPassword","input"],["documentPeriodRepeat","input"]])$(field).addEventListener(event,()=>{invalidatePeriodUiPlans();drawDocumentArchive()});
$("documentPeriodStorageCheck").onclick=guard(async()=>{
 invalidateDocumentPeriodStorage();
 const notice=$("documentPeriodStorageStatus");
 try{
  const periods=await rollingInputs(),rows=await j.listDocumentPeriodStorage(periods,{periodPassword:$("rollingPeriodPassword").value||undefined}),out=$("documentPeriodStorageRows");
  for(const row of rows)out.append(el("p",(row.sealed?"第"+row.number+"確定期間":"第"+row.number+"現行期間")+"　"+row.startDate+(row.endDate?" ～ "+row.endDate:"")+" ／ 合計 "+nf.format(row.count)+"件 ／ 過去領域 "+nf.format(row.historical.count)+"件 ／ 通常領域 "+nf.format(row.unfiled.count)+"件 ／ 期間別保管 "+nf.format(row.physicallyPartitioned)+"件 ／ "+(row.bytes/1048576).toFixed(2)+" MiB"));
  notice.textContent="照合完了：確認時点の "+rows.length+"期間。台帳は変更していません。"
 }catch(e){notice.textContent="照合できません。すべての確定期間ファイルとパスワードを確認してください："+e.message}
});
function selectedPeriodNumber(){
 const n=Number($("documentPeriodNumber").value);
 if(!rollingHead||!Number.isSafeInteger(n)||n<1||n>rollingHead.number)throw Error("確定済みの期間番号を指定してください");
 return n
}
function periodUiOptions(password){return {periodPassword:$("rollingPeriodPassword").value||undefined,password}}
function clearPeriodPasswords(){
 $("documentPeriodPassword").value="";$("documentPeriodRepeat").value="";$("documentPeriodReadPassword").value="";
}
async function readPeriodDocumentFiles(){
 const control=$("documentPeriodControl").files[0],files=Array.from($("documentPeriodFiles").files),max=4*Math.ceil((PRACTICE_ARCHIVE_LIMITS.bytes+2064)/3)+1024;
 if(!control||control.size>16384||!files.length||files.length>PRACTICE_VOLUME_LIMITS.volumes+1||files.some(f=>f.size>max)||files.reduce((n,f)=>n+f.size,0)>4*Math.ceil(PRACTICE_VOLUME_LIMITS.inputBytes/3)+(PRACTICE_VOLUME_LIMITS.volumes+1)*2048)throw Error("管理ファイル・索引・全帳票ファイルを確認してください");
 const read=async f=>new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()),texts=[];
 for(const f of files)texts.push(await read(f));
 return {control:await read(control),texts}
}
$("documentPeriodCreate").onclick=guard(async()=>{
 invalidatePeriodUiPlans();const notice=$("documentPeriodSaveStatus"),list=$("documentPeriodDownloads");list.replaceChildren();notice.textContent="";
 try{
  const number=selectedPeriodNumber(),password=$("documentPeriodPassword").value||undefined;
  if((password||"")!==$("documentPeriodRepeat").value)throw Error("パスワードが一致しません");
  if(!password&&!confirm("暗号化なしで対象期間の帳票を保存しますか？"))return;
  const output=await j.exportDocumentPeriodVolumes(await rollingInputs(),number,periodUiOptions(password)),prefix="OGB-POS-PRACTICE-PERIOD-"+String(number).padStart(3,"0")+"-",files=[{name:prefix+"CONTROL.json",text:output.controlText},...output.files.map(f=>({name:prefix+f.name,text:f.text}))];
  let requested=0;
  for(const [i,f] of files.entries()){
   const label=i===0?"管理ファイル":i===1?"索引ファイル":"帳票ファイル "+(i-1);
   const b=button(label+"を保存",()=>{downloadText(f.name,f.text);if(!b.dataset.requested){b.dataset.requested="true";requested++}notice.textContent="第"+number+"期間：保存操作 "+requested+" / "+files.length+"。実際の保存先を確認してください。";b.textContent=label+"：保存操作済み（再保存可能）"});
   list.append(b)
  }
  notice.textContent="第"+number+"期間 "+output.count+"件 ／ "+files.length+"ファイル作成。すべて保存後、再選択して照合してください。"
 }catch(e){notice.textContent="作成できません："+e.message}
 finally{clearPeriodPasswords()}
});
$("documentPeriodVerify").onclick=guard(async()=>{
 invalidatePeriodUiPlans();const notice=$("documentPeriodActionStatus");
 try{
  const number=selectedPeriodNumber(),files=await readPeriodDocumentFiles(),plan=await j.previewDocumentPeriodVolumeReceipt(await rollingInputs(),number,files.control,files.texts,periodUiOptions($("documentPeriodReadPassword").value||undefined));
  periodUiPlan=plan;notice.textContent="照合完了：第"+number+"期間 "+plan.count+"件。台帳はまだ変更していません。"
 }catch(e){notice.textContent="照合できません："+e.message}
 finally{clearPeriodPasswords()}
});
function applyPeriodUi(relocate){return guard(async()=>{
 const plan=periodUiPlan;if(!plan||!confirm("第"+plan.number+"期間の"+plan.count+"件について"+(relocate?"分離保管しますか？":"照合結果を記録しますか？")+"帳票は削除しません。"))return;
 invalidatePeriodUiPlans();let result;
 try{
  result=await (relocate?j.relocateDocumentPeriod(plan.token,"practice-document-period-relocation-verified"):j.recordDocumentPeriodReceipt(plan.token,"practice-document-period-receipt-verified"))
 }catch(e){$("documentPeriodActionStatus").textContent="処理を中止しました。再照合してください："+e.message;return}
 await documentListArchive();
 $("documentPeriodActionStatus").textContent=relocate?"分離保管完了：第"+plan.number+"期間 "+result.moved+"件を移動。帳票は削除していません。":"照合結果を記録しました：第"+plan.number+"期間 "+result.count+"件。";
})}
$("documentPeriodRecord").onclick=applyPeriodUi(false);
$("documentPeriodRelocate").onclick=applyPeriodUi(true);
$("documentPeriodMigrationCheck").onclick=guard(async()=>{
 invalidatePeriodUiPlans();
 try{
  const plan=await j.previewDocumentPeriodStorageMigration(await rollingInputs(),periodUiOptions()),notice=$("documentPeriodMigrationStatus");
  periodMigrationUiPlan=plan;notice.textContent="移行対象確認：過去帳票 "+plan.historical+"件 ／ "+plan.periods+"期間 ／ 移行済み "+plan.alreadyPartitioned+"件。台帳はまだ変更していません。"
 }catch(e){$("documentPeriodMigrationStatus").textContent="確認できません："+e.message}
});
$("documentPeriodMigrationApply").onclick=guard(async()=>{
 const plan=periodMigrationUiPlan;if(!plan||!confirm("過去帳票 "+plan.historical+"件の保存領域を期間別に整理しますか？ 帳票は削除しません。"))return;
 invalidatePeriodUiPlans();
 let result;try{result=await j.migrateDocumentPeriodStorage(plan.token,"practice-document-period-storage-migration-verified")}
 catch(e){$("documentPeriodMigrationStatus").textContent="移行できません。再確認してください："+e.message;return}
 await documentListArchive();$("documentPeriodMigrationStatus").textContent="移行完了："+result.moved+"件。帳票は削除していません。"
});
async function documentListArchive(){
 const result=await j.searchDocumentArchive({query:$("documentArchiveSearch").value,page:documentPage,pageSize:50}),rows=$("documentArchiveRows");rows.replaceChildren();documentPage=result.page;documentPages=result.pages;
 for(const r of result.records){const row=el("div");row.className="history-row";row.append(el("span","#"+r.sequence+" "+r.businessDate+" ／ "+r.mode+" ／ "+(r.recipient||"宛名なし")+" ／ "+r.createdAt));row.append(button("写しを表示",guard(async()=>{const copy=await j.getDocumentRecord(r.id),info=await j.getTransactionDetail(copy.transactionId);showDocumentCopy(copy,info);$("invoiceStatus").textContent="台帳保存済みの練習用写しです。";$("receipt").scrollIntoView({block:"nearest"})})));rows.append(row)}
 $("documentArchivePage").textContent=result.page+" / "+result.pages+"ページ";
 const ratio=Math.max(result.total/result.limits.records,result.bytes/result.limits.bytes);
 $("documentArchiveCapacity").textContent="容量 "+nf.format(result.total)+" / "+nf.format(result.limits.records)+"件 ／ "+(result.bytes/1048576).toFixed(2)+" / "+(result.limits.bytes/1048576)+" MiB"+(ratio>=.9?"　警告：上限に近づいています。":ratio>=.75?"　注意：75%以上使用":"");
 documentLegacyExportBlocked=result.total>PRACTICE_ARCHIVE_LIMITS.records||result.bytes>PRACTICE_ARCHIVE_LIMITS.bytes;
 $("documentArchiveFormatNotice").textContent=documentLegacyExportBlocked?"旧形式の容量を超えています。複数保管形式を利用してください。":"旧形式・複数保管形式を利用できます。";
 drawDocumentAreaCapacity(await j.readDocumentCapacitySummary());invalidateDocumentPeriodStorage();
 documentArchiveNotice("保存済み "+result.total+"件 ／ 検索 "+result.matches+"件");drawDocumentArchive()
}
$("documentKeep").onclick=guard(async()=>{
 try{const preview=invoiceDraft??returnReview;if(!preview)throw Error("先に記載事項を確認してください");const {entry,context,info}=await currentDocumentContext(),record=documentCopy??makePracticeDocumentRecord({id:crypto.randomUUID(),createdAt:new Date().toISOString(),mode:invoiceDraft?invoiceDraft.mode:"return-review",recipient:invoiceDraft?invoiceDraft.recipient:""},entry,context);
 if(JSON.stringify(record.document)!==JSON.stringify(preview))throw Error("帳票内容が変わりました。再確認してください");if(!confirm("この練習用写しを台帳に保存しますか？ 正式発行記録ではありません。"))return;
 const result=await j.saveDocumentRecord(record,"practice-document-verified");showDocumentCopy(result.record,info);$("invoiceStatus").textContent=result.added?"練習用写しを台帳に保存しました。":"同じ写しは保存済みです。";await documentListArchive()
 }catch(e){$("invoiceStatus").textContent="保存できません："+e.message}
});
$("documentArchiveList").onclick=guard(async()=>{documentPage=1;await documentListArchive()});$("documentArchivePrev").onclick=guard(async()=>{documentPage=Math.max(1,documentPage-1);await documentListArchive()});$("documentArchiveNext").onclick=guard(async()=>{documentPage++;await documentListArchive()});
$("documentArchiveFile").onchange=()=>{invalidateDocumentArchivePlans();drawDocumentArchive()};
$("documentArchivePassword").oninput=()=>{invalidateDocumentArchivePlans();drawDocumentArchive()};
$("documentArchiveExport").onclick=guard(async()=>{const password=$("documentArchivePassword").value||undefined;if(!password&&!confirm("暗号化なしで練習用帳票一括バックアップを保存しますか？"))return;const content=await j.exportDocumentArchive({password}),url=URL.createObjectURL(new Blob([content],{type:"application/json"})),a=el("a");a.href=url;a.download="OGB-POS-PRACTICE-DOCUMENT-ARCHIVE-"+day()+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);$("documentArchivePassword").value="";invalidateDocumentArchivePlans();documentArchiveNotice("一括バックアップファイルを作成しました。取引台帳バックアップも別途保管してください。")});
$("documentArchivePreview").onclick=guard(async()=>{invalidateDocumentArchivePlans();const file=$("documentArchiveFile").files[0];if(!file||file.size>4*Math.ceil((PRACTICE_ARCHIVE_LIMITS.bytes+1024+16)/3)+1024)throw Error("帳票バックアップファイルを選択してください");const password=$("documentArchivePassword").value||undefined;documentArchivePlan=await j.previewDocumentArchive(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()),{password});$("documentArchivePassword").value="";documentArchiveNotice("追加 "+documentArchivePlan.added+"件 ／ 重複 "+documentArchivePlan.duplicates+"件 ／ 合計 "+documentArchivePlan.total+"件")});
$("documentArchiveApply").onclick=guard(async()=>{if(!documentArchivePlan||!confirm("確認した練習用写しを追加しますか？既存記録は上書きしません。"))return;const plan=documentArchivePlan;invalidateDocumentArchivePlans();await j.restoreDocumentArchive(plan.token,"practice-document-archive-verified");$("documentArchiveFile").value="";await documentListArchive()});

function documentArchivePartsNotice(text){$("documentArchivePartsStatus").textContent=text}
for(const [id,event] of [["documentArchivePartsFiles","change"],["documentArchivePartsReadPassword","input"]]){
 $(id).addEventListener(event,()=>{invalidateDocumentArchivePlans();drawDocumentArchive()})
}
function createDocumentParts(useVolumes){return guard(async()=>{
 const list=$("documentArchivePartsDownloads"),notice=$("documentArchivePartsSaveStatus");list.replaceChildren();notice.textContent="";invalidateDocumentArchivePlans();
 const password=$("documentArchivePartsPassword").value||undefined;
 try{
  if((password||"")!==$("documentArchivePartsRepeat").value)throw Error("パスワードが一致しません");
  if(!password&&!confirm("暗号化なしで帳票分割バックアップを作成しますか？"))return;
  notice.textContent="分割ファイルを作成中です。";
  const output=await (useVolumes?j.exportDocumentArchiveVolumes({password}):j.exportDocumentArchiveParts({password}));let requested=0;
  for(const [i,f] of output.files.entries()){
   const label=(i===0?"索引":"分割 "+i)+"（"+f.name+"）",b=button(label+"を保存",()=>{
    downloadText(f.name,f.text);
    if(!b.dataset.requested){b.dataset.requested="true";requested++}
    b.textContent=label+"：保存操作済み（再保存可能）";
    notice.textContent=output.count+"件 ／ "+output.files.length+"ファイル ／ 保存操作 "+requested+" / "+output.files.length+"。実際の保存先を確認してください。";
   });list.append(b)
  }
  notice.textContent=output.count+"件 ／ "+output.files.length+"ファイル作成。索引と全分割ファイルを保存してください。作成時点の内容です。";
 }catch(e){list.replaceChildren();notice.textContent="作成できません："+e.message}
 finally{$("documentArchivePartsPassword").value="";$("documentArchivePartsRepeat").value=""}
});
}
$("documentArchivePartsCreate").onclick=createDocumentParts(false);
$("documentArchiveVolumesCreate").onclick=createDocumentParts(true);
function previewDocumentParts(useVolumes){return guard(async()=>{
 invalidateDocumentArchivePlans();documentArchivePartsNotice("照合中です。");
 try{
  const files=Array.from($("documentArchivePartsFiles").files),countLimit=useVolumes?PRACTICE_VOLUME_LIMITS.volumes+1:PRACTICE_PART_LIMITS.files,max=4*Math.ceil(((useVolumes?PRACTICE_ARCHIVE_LIMITS.bytes+2048:PRACTICE_PART_LIMITS.bytes)+16)/3)+1024,totalLimit=useVolumes?4*Math.ceil(PRACTICE_VOLUME_LIMITS.inputBytes/3)+countLimit*2048:64*1024*1024;
  if(!files.length||files.length>countLimit)throw Error("索引と全分割ファイルを選択してください（最大"+countLimit+"ファイル）");
  if(files.some(f=>f.size>max)||files.reduce((n,f)=>n+f.size,0)>totalLimit)throw Error("選択したファイルの容量が上限を超えています");
  const password=$("documentArchivePartsReadPassword").value||undefined,texts=[];
  for(const f of files)texts.push(new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()));
  const p=await (useVolumes?j.previewDocumentArchiveVolumes(texts,{password}):j.previewDocumentArchiveParts(texts,{password}));documentArchivePartsPlan=p;
  documentArchivePartsNotice("照合完了："+files.length+"ファイル ／ 追加 "+p.added+"件 ／ 重複 "+p.duplicates+"件 ／ 合計 "+p.total+"件"+(p.added===0&&p.duplicates===p.total?" ／ 現在の全帳票とID・内容が一致":"")+"。台帳はまだ変更していません。")
 }catch(e){documentArchivePartsNotice("照合できません。索引・全分割ファイル・パスワードを確認してください。欠落、混在、破損、元取引の不一致も考えられます。詳細："+e.message)}
 finally{$("documentArchivePartsReadPassword").value=""}
});
}
$("documentArchivePartsPreview").onclick=previewDocumentParts(false);
$("documentArchiveVolumesPreview").onclick=previewDocumentParts(true);
$("documentArchivePartsApply").onclick=guard(async()=>{
 const plan=documentArchivePartsPlan;if(!plan||!confirm("確認した練習用帳票を追加復元しますか？既存の記録は上書きしません。"))return;
 invalidateDocumentArchivePlans();
 try{
  const result=await j.restoreDocumentArchive(plan.token,"practice-document-archive-verified");
  $("documentArchivePartsFiles").value="";documentArchivePartsNotice("追加復元完了：追加 "+result.added+"件 ／ 重複 "+result.duplicates+"件 ／ 合計 "+result.total+"件");documentPage=1;await documentListArchive()
 }catch(e){documentArchivePartsNotice("処理を完了できません。保存状態を確認し、再照合してください："+e.message)}
 finally{$("documentArchivePartsReadPassword").value=""}
});
function drawCashActions(){
 const d=cashState?.book.days.at(-1),p=cashState?.book.pending,open=!!d&&!d.close,blocked=!ready||busy||!!pending||!!p||!!cart.length;
 for(const id of ["cashDate","openingCash","openDay"])$(id).disabled=blocked||open;
 for(const id of ["movementKind","movementAmount","movementReason","prepareMovement","actualCash","closeDay"])$(id).disabled=blocked||!open;
 const guide=$("movementGuide"),estimate=$("movementEstimate");
 estimate.hidden=true;$("movementBefore").textContent="";$("movementAfter").textContent="";
 let message="";
 if(!ready||pending||p||busy)message="";
 else if(!open)message="営業開始後に入出金できます。";
 else if(cart.length)message="会計中の明細を完了してから入出金してください。";
 else{
  const raw=$("movementAmount").value,reason=$("movementReason").value.trim(),kind=$("movementKind").value;let n=null;
  try{n=integer(raw);if(n===0)n=null}catch{}
  const validReason=!!reason&&reason.length<=120&&!/[\u0000-\u001f\u007f-\u009f]/u.test(reason);
  const t=cashState.totals,after=n===null||!t?null:t.expected+(kind==="in"?n:-n);
  if(n!==null&&t&&Number.isSafeInteger(after)&&["in","out"].includes(kind)){estimate.hidden=false;$("movementBefore").textContent=yen(t.expected);$("movementAfter").textContent=yen(after)}
  if(!raw)message="入出金の金額を入力してください。";
  else if(n===null)message="1円以上の有効な金額を入力してください。";
  else if(!validReason)message="入出金の理由を入力してください。";
  else if(estimate.hidden)message="理論現金の見込み額を確認できません。";
  else message="金額・理由を確認し、現金入出金へ進んでください。";
  $("prepareMovement").disabled=n===null||!validReason||estimate.hidden;
 }
 if(guide.textContent!==message)guide.textContent=message;
 drawClosingEstimate();
}
function drawClosingEstimate(){
 const d=cashState?.book.days.at(-1),t=cashState?.totals,blocked=!ready||busy||!!pending||!!cashState?.book.pending||!!cart.length||!d||!!d.close;
 const input=$("actualCash"),box=$("closingEstimate"),guide=$("closingGuide");let actual=null;try{actual=integer(input.value)}catch{}
 const difference=actual===null||!t?null:actual-t.expected,valid=Number.isSafeInteger(difference);
 box.hidden=blocked||!valid;
 $("closeDay").disabled=blocked||!valid;
 for(const [id,value] of [["closingExpected",t?.expected],["closingActual",actual],["closingDifference",difference]])$(id).textContent=box.hidden?"":(id==="closingDifference"&&value>0?"+":"")+yen(value);
 $("closingDifferenceNote").textContent=box.hidden?"":difference===0?"一致しています。":difference>0?"現金が理論額より多い状態です。":"現金が理論額より少ない状態です。";
 if(box.hidden)delete box.dataset.balance;else box.dataset.balance=difference===0?"match":"difference";
 const message=!ready||busy||pending||cashState?.book.pending?"":cart.length?"会計中の明細を完了してから締めてください。":!d?"営業開始後に日次締めを行えます。":d.close?"この営業日は締め済みです。":!input.value?"現金を数えて実査金額を入力してください。":!valid?"有効な実査金額を入力してください。":"金額を確認して日次締めへ進んでください。";
 if(guide.textContent!==message)guide.textContent=message;
 input.setAttribute("aria-invalid",String(!blocked&&!!input.value&&!valid));
 $("closingSavedSummary").textContent=d?.close?d.date+" 締め済み／実査 "+yen(d.close.actual)+"／過不足 "+yen(d.close.difference):"";
}
$("actualCash").addEventListener("input",drawClosingEstimate);
for(const id of ["movementKind","movementAmount","movementReason"]){$(id).addEventListener("input",drawCashActions);$(id).addEventListener("change",drawCashActions)}
function drawCash(){const root=$("cashPanel");root.hidden=!!pending;if(!cashState||root.hidden)return;const b=cashState.book,d=b.days.at(-1),p=b.pending,t=cashState.totals,open=!!d&&!d.close;$("cashDate").value=open?d.date:$("cashDate").value||day();$("cashDayStatus").textContent=!d?(rollingHead?"新期間の営業を開始してください":"営業開始未登録（従来の練習会計は可能）"):d.date+(d.close?" 締め済み":" 営業中");drawCashActions();$("movementPending").hidden=!p;$("confirmMovement").disabled=busy;$("abandonMovement").disabled=busy;if(p)$("movementSummary").textContent=(p.kind==="in"?"入金 ":"出金 ")+yen(p.amount)+"　"+p.reason;const out=$("cashTotals");out.replaceChildren();if(d&&t){for(const [k,v] of [["開始現金",d.opening],["現金売上",t.sales],["返金",t.refunds],["入金",t.cashIn],["出金",t.cashOut],["差引売上",t.netSales],["理論現金",t.expected]]){const line=el("p",k+"："+yen(v));if(k==="理論現金")line.className="cash-expected";out.append(line)}if(d.close)out.append(el("p","実査 "+yen(d.close.actual)+" ／ 過不足 "+yen(d.close.difference)))}$("closeBackupFlow").hidden=!d?.close;const history=$("cashCloseHistory");history.replaceChildren();for(const x of b.days.filter(x=>x.close).slice(-30).reverse())history.append(el("p",x.date+"　締め済み　実査 "+yen(x.close.actual)+"　過不足 "+yen(x.close.difference)))}
$("openDay").onclick=guard(async()=>{if(cart.length)throw Error("明細を空にしてください。");const date=$("cashDate").value,n=integer($("openingCash").value);if(date>day())throw Error("未来日は開けません。");if(!confirm(date+" の開始現金 "+yen(n)+" を確認しましたか？"))return;await j.openDay(date,n,"opening-cash-verified");await refresh(false);status("営業を開始しました。")});
$("prepareMovement").onclick=guard(async()=>{if(cart.length)throw Error("明細を空にしてください。");const d=cashState.book.days.at(-1);await j.prepareCashMovement({id:crypto.randomUUID(),date:d.date,kind:$("movementKind").value,amount:integer($("movementAmount").value),reason:$("movementReason").value.trim(),createdAt:new Date().toISOString()});await refresh(false);status("未確定の入出金を保存しました。現金移動を確認してください。")});
$("confirmMovement").onclick=guard(async()=>{await j.confirmCashMovement(cashState.book.pending.id,"cash-movement-verified");$("movementAmount").value="";$("movementReason").value="";await refresh(false);status("現金入出金を確定しました。")});
$("abandonMovement").onclick=guard(async()=>{if(!confirm("現金移動がなかったことを確認しましたか？"))return;await j.confirmCashMovement(cashState.book.pending.id,"no-cash-moved");$("movementAmount").value="";$("movementReason").value="";await refresh(false);status("現金入出金を中止しました。")});
$("closeDay").onclick=guard(async()=>{if(cart.length)throw Error("明細を空にしてください。");const d=cashState.book.days.at(-1),actual=integer($("actualCash").value),t=cashState.totals;if(!confirm("理論現金 "+yen(t.expected)+"／実査 "+yen(actual)+"／過不足 "+yen(actual-t.expected)+" で営業日を締めますか？ 締め後は同日に会計できません。"))return;await j.closeDay(d.date,actual,t,"closing-cash-verified");$("actualCash").value="";await refresh(false);status("日次締めを確定しました。営業終了時のバックアップを保存してください。");if(rollingMode&&rollingHead)$("rollingPanel").open=true;else $("backupPanel").open=true});
function clearProductImportPreview(){productPlan=null;$("productImportPreview").hidden=true;for(const id of ["productImportFile","productImportSummary","productImportRows","productImportBlock"])$(id).textContent="";$("applyProducts").disabled=true}
function invalidateTransfer(){clearProductImportPreview();transferPlan=null;transferRevision++;$("productImportStatus").textContent="";$("transferStatus").textContent=""}
function drawProductImportControls(){const blocked=busy||!ready||!master||!!pending||!!cashState?.book.pending||taxSetupRequired()||expandedCatalog()&&master.priceBasis==="tax-exclusive";$("applyProducts").disabled=blocked||!productPlan||!!cart.length;$("productImportBlock").textContent=productPlan&&cart.length?"会計明細を完了または取り消してから追加してください。":""}
function drawTransfer(){const root=$("transferPanel");root.hidden=!!pending||!!cashState?.book.pending;if(root.hidden||!master)return;const sel=$("importCategory"),old=sel.value;sel.replaceChildren();for(const c of master.categories.filter(c=>c.active)){const o=el("option",c.name);o.value=c.id;sel.append(o)}if([...sel.options].some(o=>o.value===old))sel.value=old;for(const id of ["productCsv","importCategory","importTax","importPriceConfirmed","importActive","previewProducts","transferFrom","transferTo","previewTransfer"])$(id).disabled=busy;const d=cashState?.book.days.at(-1)?.date??day();$("transferFrom").value||=d;$("transferTo").value||=d;const blockedImport=taxSetupRequired()||expandedCatalog()&&master.priceBasis==="tax-exclusive";for(const id of ["productCsv","importCategory","importTax","importPriceConfirmed","importActive","previewProducts"])$(id).disabled=busy||blockedImport;$("taxImportNotice").hidden=!blockedImport;drawProductImportControls();for(const b of root.querySelectorAll("[data-export]"))b.disabled=busy||!transferPlan||!transferPlan[b.dataset.export]}
for(const id of ["productCsv","importCategory","importTax","importPriceConfirmed","importActive","transferFrom","transferTo"])$(id).onchange=()=>{invalidateTransfer();drawTransfer()};
$("previewProducts").onclick=guard(async()=>{clearProductImportPreview();if(taxSetupRequired()||expandedCatalog()&&master.priceBasis==="tax-exclusive")throw Error("税込価格CSVは税込台帳にだけ取り込めます");const file=$("productCsv").files[0];if(!file||file.size>2000000)throw Error("2MB以内の商品台帳CSVを選択してください。");const rows=parseProductCsv(new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer()));const plan=planProductImport(master,rows,{categoryId:$("importCategory").value,rate:Number($("importTax").value),active:$("importActive").checked,priceConfirmed:$("importPriceConfirmed").checked});productPlan=plan;const additions=plan.next.products.slice(-plan.added),activeCount=additions.filter(p=>p.active).length;$("productImportStatus").textContent=plan.added+"商品を新規追加予定（上書きなし）。";$("productImportFile").textContent="確認したファイル："+file.name;$("productImportSummary").textContent="新規 "+plan.added+"件 ／ 販売中 "+activeCount+"件 ／ 販売停止 "+(plan.added-activeCount)+"件 ／ 登録後 "+plan.next.products.length+"件";const list=$("productImportRows");for(const p of additions){const row=el("div");row.className="product-import-row";row.append(el("strong",p.sku+" ／ "+p.name),el("span",yen(p.unitPrice)+"（税込） ／ "+taxCategoryLabel(p)),el("span",(plan.next.categories.find(c=>c.id===p.categoryId)?.name??"")+" ／ "+(p.active?"販売中":"販売停止")));list.append(row)}$("productImportPreview").hidden=false;drawProductImportControls()});
$("applyProducts").onclick=guard(async()=>{if(!productPlan||cart.length||pending||cashState?.book.pending||taxSetupRequired()||expandedCatalog()&&master.priceBasis==="tax-exclusive")throw Error("商品を再確認し会計明細を空にしてください。");const p=productPlan;if(!confirm(p.added+"商品を練習台帳に追加しますか？ 既存商品は上書きしません。"))return;await j.saveCatalog(p.revision,{categories:p.next.categories,products:p.next.products});$("productCsv").value="";await refresh(false);status("商品台帳を追加しました。")});
$("previewTransfer").onclick=guard(async()=>{transferPlan=null;const plan=buildTransfer(await j.readReportingSnapshot(),$("transferFrom").value,$("transferTo").value);transferPlan=plan;$("transferStatus").textContent=plan.days+"営業日／売上 "+yen(plan.sales)+"／返金 "+yen(plan.refunds)+"／差引 "+yen(plan.net)+(plan.ledgerCompatible?"":"／日次売上台帳形式は出力不可")});
for(const b of $("transferPanel").querySelectorAll("[data-export]"))b.onclick=guard(async()=>{const key=b.dataset.export;if(!transferPlan?.[key])throw Error("先に集計してください。");const fresh=buildTransfer(await j.readReportingSnapshot(),$("transferFrom").value,$("transferTo").value);if(JSON.stringify(fresh)!==JSON.stringify(transferPlan))throw Error("集計内容が変わりました。再確認してください。");const isPacket=key==="packet"||key==="stockPacket",content=isPacket?await packetText(fresh[key]):csvText(fresh[key]);const url=URL.createObjectURL(new Blob([content],{type:isPacket?"application/json":"text/csv;charset=utf-8"})),a=el("a");a.href=url;a.download="OGB-POS-PRACTICE-"+key+"-"+$("transferFrom").value+"-"+$("transferTo").value+(isPacket?".json":".csv");document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});
$("sample").onclick=guard(async()=>{if(master.categories.length||master.products.length)throw Error("商品が登録されています。");const cats=["飲料","食品"].map(name=>({id:crypto.randomUUID(),name,active:true})),items=[["D001","コーヒー",400,10,0],["D002","紅茶",450,10,0],["F001","持ち帰りサンドイッチ",540,8,1],["F002","持ち帰りクッキー",216,8,1]].map(([sku,name,unitPrice,rate,i])=>({id:crypto.randomUUID(),sku,name,unitPrice,...(expandedCatalog()?{taxCategory:rate===10?"standard":"reduced"}:{rate}),categoryId:cats[i].id,barcode:sku==="D001"?"4901234567894":sku==="F001"?"12345670":"",active:true}));await saveMaster(cats,items);status("練習商品を登録しました。")});
const dbName=taxMode?"ogb-pos-development-rollover-tax-practice-v1":partialMode?"ogb-pos-development-rollover-partial-practice-v1":rollingMode?"ogb-pos-development-rollover-practice-v1":"ogb-pos-development-practice-v1",markerKey=taxMode?"ogb-pos-practice-tax-marker-v1":partialMode?"ogb-pos-practice-partial-marker-v1":rollingMode?"ogb-pos-practice-rolling-marker-v1":"ogb-pos-practice-register-marker-v1";const journalOptions={registerId:reg,name:dbName,experimentalRollover:rollingMode,experimentalPartialReturn:partialMode,experimentalTax:taxMode};let recoveryMode=false,initialRecovery=false,backupPlan=null,combinedUiPlan=null,backupBusy=false;
function marker(){const v=localStorage.getItem(markerKey),allowed=rollingMode?["initialized","restore-required","rolling-initial","rolling-initial-restore-required"]:["initialized","restore-required"];if(v!==null&&!allowed.includes(v))throw Error("端末識別情報が不正です");return v}
function markInitialized(){localStorage.setItem(markerKey,rollingMode&&!rollingHead?"rolling-initial":"initialized")}
function markRecovery(){localStorage.setItem(markerKey,initialRecovery?"rolling-initial-restore-required":"restore-required")}
try{const m=marker();if(m==="restore-required"||m==="rolling-initial-restore-required"){recoveryMode=true;initialRecovery=m==="rolling-initial-restore-required";throw Error("バックアップ復元が必要です")}try{j=await openJournal({...journalOptions,allowCreate:m===null})}catch(e){if(e.message==="Existing register database missing"){initialRecovery=rollingMode&&m==="rolling-initial";markRecovery();recoveryMode=true}throw e}await refresh(false);markInitialized();ready=true;draw();status(pending?"未確定の練習会計があります。":"練習モード・会計可能")}catch(e){status("起動できません。操作を停止しました："+e.message)}
function backupMessage(t){$("backupStatus").textContent=t}
function backupControls(){const blocked=backupBusy||busy||!!cart.length;combinedUiControls(blocked);$("backupPanel").hidden=!!rollingHead||rollingMode&&recoveryMode&&!initialRecovery;if(typeof window.ogbRollingControls==="function")window.ogbRollingControls();if(typeof window.ogbPeriodControls==="function")window.ogbPeriodControls();if(typeof window.ogbArchiveControls==="function")window.ogbArchiveControls();$("verifyBackup").disabled=blocked||!ready;$("verifyFile").disabled=blocked;$("verifyPassword").disabled=blocked;$("backupEncrypted").disabled=blocked||!ready;for(const id of ["backupPassword","backupRepeat"])$(id).disabled=blocked||!ready||!$("backupEncrypted").checked;$("saveBackup").disabled=blocked||!ready;$("auditStorage").disabled=blocked||!ready;$("previewBackup").disabled=blocked||(!ready&&!recoveryMode);$("applyBackup").disabled=blocked||!backupPlan;$("restoreFile").disabled=blocked;$("restorePassword").disabled=blocked}
function backupInvalidate(){backupPlan=null;backupMessage("");backupControls()}
function backupAction(fn){return async()=>{if(backupBusy||busy||cart.length)return;backupBusy=true;busy=true;draw();backupControls();try{await fn()}catch(e){backupPlan=null;backupMessage("処理を中止しました："+e.message)}finally{backupBusy=false;busy=false;draw();backupControls()}}}
$("backupEncrypted").onchange=()=>{if(!$("backupEncrypted").checked){$("backupPassword").value="";$("backupRepeat").value=""}backupControls()};
$("restoreFile").onchange=backupInvalidate;$("restorePassword").oninput=backupInvalidate;
$("saveBackup").onclick=backupAction(async()=>{const encrypted=$("backupEncrypted").checked,password=encrypted?$("backupPassword").value:undefined;if(encrypted&&password!==$("backupRepeat").value)throw Error("パスワードが一致しません");try{const text=await j.exportFullBackup({password}),url=URL.createObjectURL(new Blob([text],{type:"application/json"})),a=el("a");a.href=url;a.download="OGB-POS-PRACTICE-backup-"+day()+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);backupMessage("保存ファイルを作成しました（約"+(new Blob([text]).size/1048576).toFixed(2)+"MB）。ダウンロード先を確認してください。")}finally{$("backupPassword").value="";$("backupRepeat").value=""}});
$("previewBackup").onclick=backupAction(async()=>{backupPlan=null;const f=$("restoreFile").files[0],password=$("restorePassword").value||undefined;if(!f||f.size>4*Math.ceil((BACKUP_LIMITS.bytes+16)/3)+1024)throw Error("バックアップファイルを選択してください");const text=new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer());if(recoveryMode){const payload=await decodeFull(text,password);if(payload.journal.registerId!==reg)throw Error("異なるレジのデータです");backupPlan={text,password,recovery:true};backupMessage("消失復旧用："+payload.journal.entries.length+"取引／"+payload.catalog.products.length+"商品。元の端末のファイルか確認してください。");return}const p=await j.previewFullRestore(text,{password});backupPlan={token:p.token};backupMessage("追加取引 "+p.journal.addedEntries+"件／商品 "+p.products+"件／現金台帳 "+(p.cashbook==="identical"?"一致":"復元")+(p.pendingId?"／未確定取引あり":""))});
function combinedUiControls(blocked){
 const visible=taxMode&&!rollingHead&&(!recoveryMode||initialRecovery);
 $("combinedPanel").hidden=!visible;
 $("combinedSave").disabled=blocked||!ready||!visible;
 $("combinedCheck").disabled=blocked||!visible||(!ready&&!recoveryMode);
 $("combinedApply").disabled=blocked||!visible||!combinedUiPlan;
 for(const key of ["combinedPassword","combinedRepeat","combinedFile","combinedRestorePassword"])$(key).disabled=blocked||!visible;
}
function combinedNotice(v){$("combinedStatus").textContent=v}
function combinedAction(fn){return backupAction(async()=>{try{await fn()}catch(e){combinedUiPlan=null;combinedNotice("処理を中止しました："+e.message)}finally{for(const k of ["combinedPassword","combinedRepeat","combinedRestorePassword"])$(k).value=""}})}
function invalidateCombined(){combinedUiPlan=null;combinedNotice("");backupControls()}
$("combinedFile").onchange=invalidateCombined;$("combinedRestorePassword").oninput=invalidateCombined;
$("combinedSave").onclick=combinedAction(async()=>{
 if(!taxMode||!ready||rollingHead)throw Error("初回期間の税区分試験台帳のみ対応");
 const password=$("combinedPassword").value||undefined;
 if((password??"")!==$("combinedRepeat").value)throw Error("パスワードが一致しません");
 if(!password&&!confirm("暗号化なしで取引と帳票を保存しますか？"))return;
 const data=await j.exportCombinedPracticeBackup({password});downloadText("OGB-POS-PRACTICE-COMBINED-"+day()+".json",data);combinedNotice("統合ファイルを作成しました。端末外に保存してください。")
});
$("combinedCheck").onclick=combinedAction(async()=>{
 combinedUiPlan=null;if(!taxMode||rollingHead||recoveryMode&&!initialRecovery)throw Error("初回期間のみ対応");
 const f=$("combinedFile").files[0],password=$("combinedRestorePassword").value||undefined;
 if(!f||f.size>4*Math.ceil((BACKUP_LIMITS.bytes+16)/3)+1024)throw Error("統合バックアップを選択してください");
 const text=new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer());
 if(recoveryMode){const v=await inspectCombinedPracticeBackup(text,reg,{password});combinedUiPlan={recovery:true,text,password};combinedNotice("消失復旧用：取引 "+v.transactions+"件／帳票 "+v.documents+"件／商品 "+v.products+"件"+(v.pendingId||v.cashPendingId?"／未確定操作あり":""));return}
 const v=await j.previewCombinedPracticeRestore(text,{password});combinedUiPlan={token:v.token};combinedNotice("取引 "+v.transactions+"件／帳票 "+v.documents+"件（追加 "+v.added+"件・重複 "+v.duplicates+"件）"+(v.pendingId?"／未確定会計あり":""))
});
$("combinedApply").onclick=combinedAction(async()=>{
 const plan=combinedUiPlan;if(!plan||!confirm("確認した取引と帳票をまとめて復元しますか？ 異なる既存記録は上書きしません。"))return;
 combinedUiPlan=null;if(plan.recovery){if(!initialRecovery)throw Error("期間切替後の復元には使用できません");markRecovery();j?.close();j=await openJournal({...journalOptions,allowCreate:true});const check=await j.previewCombinedPracticeRestore(plan.text,{password:plan.password});await j.restoreCombinedPracticeBackup(check.token,"practice-combined-restore-verified")}else await j.restoreCombinedPracticeBackup(plan.token,"practice-combined-restore-verified");
 selectedEntry=null;selectedReversal=null;await refresh(false);markInitialized();recoveryMode=false;initialRecovery=false;ready=true;$("combinedFile").value="";combinedNotice("取引と帳票の復元が完了しました。未確定の現金操作があれば確認してください。");status("統合バックアップを復元しました。");draw()
});
$("applyBackup").onclick=backupAction(async()=>{const p=backupPlan;if(!p||!confirm("確認した練習データを復元しますか？ 既存の異なる記録は上書きしません。"))return;backupPlan=null;try{if(p.recovery){if(rollingMode&&!initialRecovery)throw Error("全期間の復元を使用してください");markRecovery();j?.close();j=await openJournal({...journalOptions,allowCreate:true});const preview=await j.previewFullRestore(p.text,{password:p.password});await j.restoreFullBackup(preview.token,"restore-full-verified");await j.auditJournal();await refresh(false);markInitialized();recoveryMode=false;initialRecovery=false;ready=true;draw()}else{await j.restoreFullBackup(p.token,"restore-full-verified");await refresh(false)}backupMessage("復元完了。未確定の現金移動があれば確認してください。");$("restoreFile").value="";status("復元データを確認しました。")}finally{$("restorePassword").value=""}});
$("auditStorage").onclick=backupAction(async()=>{const x=await j.auditJournal();backupMessage("整合性確認完了："+x.entries+"取引／中止 "+x.abandoned+"件／締め "+x.closedDays+"日")});
async function storageStatus(request=false){try{const s=navigator.storage;if(!s?.persisted){$("storageStatus").textContent="保存保護の状態を取得できません";return}const protectedStorage=request&&s.persist?await s.persist():await s.persisted(),estimate=s.estimate?await s.estimate():null;$("storageStatus").textContent=(protectedStorage?"永続ストレージ許可済み（消去・故障への保証ではありません）":"永続ストレージ未許可：バックアップを保存してください")+(estimate?.usage!==undefined?"／オリジン使用量 約"+Math.ceil(estimate.usage/1048576)+"MB":"")}catch(e){$("storageStatus").textContent="保存保護を確認できません："+e.message}}
$("persistStorage").onclick=()=>storageStatus(true);storageStatus();window.ogbPracticeBackupControls=backupControls;backupControls();
let verifiedFull=null;function invalidateVerification(){verifiedFull=null;if(typeof window.ogbInvalidatePeriod==="function")window.ogbInvalidatePeriod();$("verifyStatus").textContent="";$("closeBackupState").textContent="現在の全記録との一致は未確認です。保存後に確認してください。"}
window.ogbInvalidateVerification=invalidateVerification;invalidateVerification();
let archivePlan=null,archiveOutput=null;
function archiveControls(){const blocked=backupBusy||busy||!!cart.length;$("archiveCreate").disabled=blocked||!ready;$("archiveVerify").disabled=blocked;$("archiveJoin").disabled=blocked||!archivePlan;for(const id of ["archiveFiles","archivePassword"])$(id).disabled=blocked;for(const b of $("archiveDownloads").querySelectorAll("button"))b.disabled=blocked}
window.ogbArchiveControls=archiveControls;
function archiveMessage(s){$("archiveStatus").textContent=s}
function clearArchivePlan(){archivePlan=null;archiveMessage("");invalidateVerification();archiveControls()}
$("archiveFiles").onchange=clearArchivePlan;
function downloadText(name,text){const url=URL.createObjectURL(new Blob([text],{type:"application/json"})),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$("archiveCreate").onclick=backupAction(async()=>{archiveOutput=null;$("archiveDownloads").replaceChildren();archiveMessage("分割ファイルを作成中");try{const password=$("backupEncrypted").checked?$("backupPassword").value:undefined;if(password!==undefined&&password!==$("backupRepeat").value)throw Error("パスワードが一致しません");archiveOutput=await encodePartitioned(await j.readFull(),{password});const list=$("archiveDownloads");for(const [i,f] of archiveOutput.files.entries()){const b=button((i===0?"索引":"分割 "+i)+"を保存（"+(new Blob([f.text]).size/1048576).toFixed(2)+" MiB）",()=>{downloadText(f.name,f.text);b.textContent="保存操作済み："+(i===0?"索引":"分割 "+i)+"（保存先を確認）"});list.append(b)}archiveMessage(archiveOutput.entries+"取引／"+archiveOutput.files.length+"ファイル作成。全ファイルを同じ場所に保存してください。作成時点の内容です。")}catch(e){archiveMessage("分割作成できません："+e.message);throw e}finally{$("backupPassword").value="";$("backupRepeat").value=""}});
$("archiveVerify").onclick=backupAction(async()=>{archivePlan=null;invalidateVerification();archiveMessage("検証中");try{const files=Array.from($("archiveFiles").files),password=$("archivePassword").value||undefined;if(!files.length||files.length>ARCHIVE_LIMITS.files||files.reduce((n,f)=>n+f.size,0)>ARCHIVE_LIMITS.inputBytes)throw Error("全ファイルの件数・容量を確認してください");const texts=[];for(const f of files)texts.push(new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()));const v=await decodePartitioned(texts,password);if(v.journal.registerId!==reg)throw Error("異なるレジのデータです");const same=ready&&JSON.stringify(v)===JSON.stringify(await j.readFull());archivePlan={v,passwordProtected:password!==undefined};archiveMessage("全ファイルの整合性確認完了："+v.journal.entries.length+"取引／"+files.length+"ファイル"+(same?"／現在の全記録と一致（確認時点）":"／現在の台帳への書込みなし"));if(same)$("closeBackupState").textContent="分割バックアップと現在の全記録が一致（確認時点）"}catch(e){archiveMessage("検証できません："+e.message);throw e}finally{$("archivePassword").value=""}});
$("archiveJoin").onclick=backupAction(async()=>{if(!archivePlan)return;try{const password=archivePlan.passwordProtected?$("archivePassword").value:undefined;if(archivePlan.passwordProtected&&!password)throw Error("同じパスワードを再入力してください");if(archivePlan.passwordProtected){const files=Array.from($("archiveFiles").files);const texts=[];for(const f of files)texts.push(new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()));const checked=await decodePartitioned(texts,password);if(JSON.stringify(checked)!==JSON.stringify(archivePlan.v))throw Error("ファイルが変更されました")}const text=await encodeFull(archivePlan.v,password);downloadText("OGB-POS-PRACTICE-joined-"+day()+".json",text);archiveMessage("通常バックアップを作成しました。現行台帳は変更していません。")}catch(e){archiveMessage("結合できません："+e.message);throw e}finally{$("archivePassword").value=""}});
archiveControls();
$("verifyFile").onchange=invalidateVerification;$("verifyPassword").oninput=invalidateVerification;
$("closeBackupGo").onclick=()=>{if(rollingMode&&rollingHead){$("rollingPanel").open=true;$("rollingSave").focus();return}$("backupPanel").open=true;$("saveBackup").focus()};
async function readBackupFile(id,password){const f=$(id).files[0];if(!f||f.size>4*Math.ceil((BACKUP_LIMITS.bytes+16)/3)+1024)throw Error("バックアップファイルを選択してください");return decodeFull(new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()),password||undefined)}
$("verifyBackup").onclick=backupAction(async()=>{invalidateVerification();try{const saved=await readBackupFile("verifyFile",$("verifyPassword").value),current=await j.readFull();if(JSON.stringify(saved)!==JSON.stringify(current))throw Error("保存ファイルと現在の全記録が一致しません。新しいバックアップを保存してください。");const text="完全一致を確認： "+current.journal.entries.length+"取引／"+current.catalog.products.length+"商品。確認時点の内容です。";verifiedFull=saved;$("verifyStatus").textContent=text;$("closeBackupState").textContent=text}catch(e){$("verifyStatus").textContent=e.message;throw e}finally{$("verifyPassword").value=""}});
let periodToken=null;function periodControls(){const blocked=rollingMode||busy||backupBusy||!!cart.length;$("periodRecord").disabled=blocked||!ready||!periodToken;$("periodSave").disabled=blocked||!ready||!verifiedFull;$("periodTransition").disabled=blocked||!ready||!verifiedFull;$("periodVerify").disabled=blocked;$("periodFiles").disabled=blocked;$("periodPassword").disabled=blocked}
window.ogbPeriodControls=periodControls;window.ogbInvalidatePeriod=()=>{periodToken=null;periodControls()};
$("periodFiles").onchange=()=>{periodToken=null;$("periodStatus").textContent="";periodControls()};$("periodPassword").oninput=()=>{periodToken=null;$("periodStatus").textContent="";periodControls()};
async function periodInputs(){const files=Array.from($("periodFiles").files);if(files.length>PERIOD_LIMITS.files||files.reduce((n,f)=>n+f.size,0)>PERIOD_LIMITS.inputBytes)throw Error("期間ファイルの件数・容量を確認してください");const texts=[];for(const f of files)texts.push(new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()));return texts}
$("periodVerify").onclick=backupAction(async()=>{try{const texts=await periodInputs();if(!texts.length)throw Error("期間ファイルを選択してください");const result=await readSealedPeriods(texts,$("periodPassword").value||undefined);if(result.registerId!==reg)throw Error("異なるレジの期間ファイルです");$("periodStatus").textContent=result.periods.length+"期間の連続性を確認／"+(result.nextSequence-1)+"取引／次の取引番号 "+result.nextSequence+"（現行台帳への書込みなし）"}catch(e){$("periodStatus").textContent="確認できません："+e.message;throw e}finally{$("periodPassword").value=""}});
$("periodTransition").onclick=backupAction(async()=>{try{if(!verifiedFull)throw Error("通常バックアップの完全一致を確認してください");const snapshot=await j.readFull();if(JSON.stringify(snapshot)!==JSON.stringify(verifiedFull)){invalidateVerification();throw Error("台帳が更新されました。再度バックアップを確認してください")}periodToken=null;const p=await j.previewPeriodBoundary(await periodInputs(),{password:$("periodPassword").value||undefined});if(JSON.stringify(await j.readFull())!==JSON.stringify(snapshot))throw Error("照合中に台帳が更新されました。再確認してください");periodToken=p.token;$("periodStatus").textContent="切替条件の照合完了："+p.number+"期間／"+p.entries+"取引／次の取引番号 "+p.nextSequence+"／次期間開始可能日 "+p.firstAllowedDate+"。台帳切替は未実行です。"}catch(e){$("periodStatus").textContent="切替条件を満たしていません："+e.message;throw e}finally{$("periodPassword").value=""}});
$("periodRecord").onclick=backupAction(async()=>{try{if(!periodToken||!confirm("確認済み期間の境界を記録しますか？ 取引は削除されず、書込台帳は切り替わりません。"))return;const token=periodToken;periodToken=null;const h=await j.recordPeriodBoundary(token,"period-boundary-verified");await refresh(false);$("periodStatus").textContent="期間境界を記録しました："+h.number+"期間。次の取引番号 "+h.nextSequence+"。台帳は変更していません。"}catch(e){$("periodStatus").textContent="記録できません："+e.message;throw e}});
$("periodSave").onclick=backupAction(async()=>{try{if(!verifiedFull)throw Error("通常バックアップの完全一致を確認してください");const snapshot=await j.readFull();if(JSON.stringify(snapshot)!==JSON.stringify(verifiedFull)){invalidateVerification();throw Error("台帳が更新されました。再度バックアップを確認してください")}const texts=await periodInputs(),password=$("periodPassword").value||undefined,p=await sealFromFull(texts,snapshot,{password});downloadText("OGB-POS-PRACTICE-period-"+String(p.payload.number).padStart(3,"0")+"-"+p.payload.endDate+".json",p.text);$("periodStatus").textContent="期間ファイルを作成："+p.payload.startDate+" ～ "+p.payload.endDate+"／"+p.payload.entries.length+"取引。保存先を確認してください。台帳は変更していません。"}catch(e){$("periodStatus").textContent="期間保存できません："+e.message;throw e}finally{$("periodPassword").value=""}});periodControls();
let rollingToken=null,rollingRestorePlan=null,rollingSeparatedPlan=null;
function rollingMessage(s){$("rollingStatus").textContent=s}
function rollingInvalidate(){rollingToken=null;rollingRestorePlan=null;rollingSeparatedPlan=null;$("rollingSeparatedStatus").textContent="";rollingControls()}
function rollingControls(){if(!rollingMode)return;const blocked=busy||backupBusy||!!cart.length,closed=!!cashState?.book.days.at(-1)?.close&&!pending&&!cashState?.book.pending;
 for(const id of ["rollingFiles","rollingPeriodPassword","rollingActiveFile","rollingActivePassword","rollingActiveRepeat"])$(id).disabled=blocked;
 $("rollingSeal").disabled=blocked||!ready||!closed;$("rollingCheck").disabled=blocked||!ready||!closed;$("rollingActivate").disabled=blocked||!rollingToken;
 $("rollingSave").disabled=blocked||!ready||!rollingHead;$("rollingVerify").disabled=blocked||!ready||!rollingHead;
 $("rollingRestoreCheck").disabled=blocked||(!ready&&!recoveryMode);$("rollingAudit").disabled=blocked||!ready;$("rollingRestoreApply").disabled=blocked||!rollingRestorePlan||!!rollingRestorePlan.combined;
 $("rollingCombinedPanel").hidden=!taxMode;
 $("rollingCombinedSave").disabled=blocked||!taxMode||!ready||!rollingHead;
 $("rollingCombinedVerify").disabled=blocked||!taxMode||!ready||!rollingHead;
 $("rollingCombinedCheck").disabled=blocked||!taxMode||(!ready&&!recoveryMode);
 $("rollingCombinedApply").disabled=blocked||!taxMode||!rollingRestorePlan?.combined;
 for(const id of ["rollingSeparatedControl","rollingSeparatedActive","rollingSeparatedFiles"])$(id).disabled=blocked||!taxMode;
 for(const id of ["rollingSeparatedSave","rollingSeparatedVerify"])$(id).disabled=blocked||!taxMode||!ready||!rollingHead;
 $("rollingSeparatedCheck").disabled=blocked||!taxMode||(!ready&&!recoveryMode);
 $("rollingSeparatedApply").disabled=blocked||!taxMode||!rollingSeparatedPlan;
}
window.ogbRollingControls=rollingControls;window.ogbRollingInvalidate=rollingInvalidate;
for(const id of ["rollingFiles","rollingPeriodPassword","rollingActiveFile","rollingActivePassword","rollingActiveRepeat","rollingSeparatedControl","rollingSeparatedActive","rollingSeparatedFiles"])$(id).onchange=$(id).oninput=()=>{rollingInvalidate();rollingMessage("")};
async function rollingInputs(){const files=Array.from($("rollingFiles").files);if(files.length>PERIOD_LIMITS.files||files.reduce((n,f)=>n+f.size,0)>PERIOD_LIMITS.inputBytes)throw Error("期間ファイルの件数・容量を確認してください");const texts=[];for(const f of files)texts.push(new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()));return texts}
function rollingPasswords(){return {periodPassword:$("rollingPeriodPassword").value||undefined,password:$("rollingActivePassword").value||undefined}}
async function rollingActiveText(){const f=$("rollingActiveFile").files[0];if(!f||f.size>4*Math.ceil((BACKUP_LIMITS.bytes+16)/3)+1024)throw Error("現行期間ファイルを選択してください");return new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer())}
function rollingAction(fn){return backupAction(async()=>{if(!rollingMode)return;try{await fn()}catch(e){rollingInvalidate();rollingMessage("処理を中止しました："+e.message)}finally{$("rollingPeriodPassword").value="";$("rollingActivePassword").value="";$("rollingActiveRepeat").value=""}})}
$("rollingAudit").onclick=rollingAction(async()=>{rollingInvalidate();const x=await j.auditJournal();rollingMessage("全記録の整合性確認完了："+nf.format(x.entries)+"取引／中止 "+nf.format(x.abandoned)+"件／締め "+nf.format(x.closedDays)+"日")});
$("rollingSeal").onclick=rollingAction(async()=>{rollingInvalidate();const texts=await rollingInputs(),password=rollingPasswords().periodPassword;const p=rollingHead?await j.sealCurrentPeriod(texts,{password}):await sealFromFull(texts,await j.readFull(),{password});if(!rollingHead&&p.payload.number!==1)throw Error("初回は過去の期間ファイルを選択しないでください");downloadText("OGB-POS-ROLLING-period-"+String(p.payload.number).padStart(3,"0")+"-"+p.payload.endDate+".json",p.text);rollingMessage("第"+p.payload.number+"期間のファイルを作成しました。保存先を確認し、全期間ファイルを選び直してください。台帳は変更していません。")});
$("rollingCheck").onclick=rollingAction(async()=>{rollingInvalidate();const texts=await rollingInputs(),p=await j.previewPeriodBoundary(texts,{password:rollingPasswords().periodPassword});if(p.number!==(rollingHead?.number??0)+1)throw Error("次の1期間だけを追加してください");rollingToken=p.token;rollingMessage("照合完了：第"+p.number+"期間／次の取引番号 "+p.nextSequence+"／開始可能日 "+p.firstAllowedDate+"。まだ切り替えていません。")});
$("rollingActivate").onclick=rollingAction(async()=>{const token=rollingToken;if(!token||!confirm("照合済み期間を確定して次の営業期間に切り替えますか？ 過去取引は保持されます。"))return;rollingToken=null;localStorage.setItem(markerKey,"initialized");const r=await j.activateNextPeriod(token,"experimental-rollover-verified");$("cashDate").value=r.firstAllowedDate;await refresh(false);rollingMessage("第"+r.number+"期間を確定しました。新期間の営業開始日 "+r.firstAllowedDate+"／次の取引番号 "+r.nextSequence+"。現行期間ファイルも保存してください。")});
$("rollingSave").onclick=rollingAction(async()=>{rollingInvalidate();const opts=rollingPasswords();if((opts.password??"")!==$("rollingActiveRepeat").value)throw Error("パスワードが一致しません");const text=await j.exportRollingBackup(await rollingInputs(),opts);downloadText("OGB-POS-ROLLING-active-"+String(rollingHead.number+1).padStart(3,"0")+"-"+day()+".json",text);rollingMessage("現行期間ファイルを作成しました。全確定期間ファイルと一緒に外部へ保存してください。")});
$("rollingVerify").onclick=rollingAction(async()=>{rollingInvalidate();const opts=rollingPasswords(),texts=await rollingInputs(),saved=await decodeActivePeriod(texts,await rollingActiveText(),opts),current=await decodeActivePeriod(texts,await j.exportRollingBackup(texts,{periodPassword:opts.periodPassword}),{periodPassword:opts.periodPassword});if(JSON.stringify(saved)!==JSON.stringify(current))throw Error("保存ファイルが現在の全記録と一致しません");rollingMessage("全記録の一致を確認（確認時点）：確定 "+saved.archived.journal.entries.length+"件／現行 "+saved.active.journal.entries.length+"件");$("closeBackupState").textContent="全期間バックアップと現在の全記録が一致（確認時点）"});
$("rollingRestoreCheck").onclick=rollingAction(async()=>{rollingInvalidate();const opts=rollingPasswords(),texts=await rollingInputs(),text=await rollingActiveText();if(recoveryMode){const p=await decodeActivePeriod(texts,text,opts);if(p.active.journal.registerId!==reg)throw Error("異なるレジのデータです");rollingRestorePlan={texts,text,opts,recovery:true};rollingMessage("復旧確認：確定 "+p.archived.journal.entries.length+"件／現行 "+p.active.journal.entries.length+"件／次の取引番号 "+p.active.journal.nextSequence+(p.active.journal.pending||p.active.cashbook.pending?"／未確定操作あり":""));return}const p=await j.previewRollingRestore(texts,text,opts);rollingRestorePlan={token:p.token};rollingMessage("復元確認：確定 "+p.archivedEntries+"件／現行 "+p.activeEntries+"件／次の取引番号 "+p.nextSequence+(p.pendingId||p.cashPendingId?"／未確定操作あり":""))});
$("rollingRestoreApply").onclick=rollingAction(async()=>{const plan=rollingRestorePlan;if(!plan||plan.combined||!confirm("確認済みの全期間ファイルを復元しますか？ 既存記録の上書きはしません。"))return;rollingRestorePlan=null;if(plan.recovery){initialRecovery=false;markRecovery();j?.close();j=await openJournal({...journalOptions,allowCreate:true});const p=await j.previewRollingRestore(plan.texts,plan.text,plan.opts);await j.restoreRollingBackup(p.token,"rolling-restore-verified")}else await j.restoreRollingBackup(plan.token,"rolling-restore-verified");selectedEntry=null;selectedReversal=null;await refresh(false);markInitialized();recoveryMode=false;initialRecovery=false;ready=true;draw();rollingMessage("全期間の復元が完了しました。未確定の現金操作があれば確認してください。");status("長期運用試験データを復元しました。")});
$("rollingCombinedSave").onclick=rollingAction(async()=>{
 rollingInvalidate();if(!taxMode||!ready||!rollingHead)throw Error("期間切替後の税区分試験台帳のみ対応");
 const opts=rollingPasswords();if((opts.password??"")!==$("rollingActiveRepeat").value)throw Error("パスワードが一致しません");
 if(!opts.password&&!confirm("暗号化なしで現行期間と全帳票を保存しますか？"))return;
 const text=await j.exportRollingCombinedPracticeBackup(await rollingInputs(),opts);
 downloadText("OGB-POS-ROLLING-COMBINED-"+String(rollingHead.number+1).padStart(3,"0")+"-"+day()+".json",text);
 rollingMessage("帳票込み現行ファイルを作成しました。全確定期間ファイルと一緒に端末外へ保存してください。")
});
$("rollingCombinedVerify").onclick=rollingAction(async()=>{
 rollingInvalidate();const opts=rollingPasswords(),texts=await rollingInputs(),text=await rollingActiveText();
 const v=await j.verifyRollingCombinedPracticeBackup(texts,text,opts);rollingMessage("取引・帳票の完全一致を確認（確認時点）：確定 "+v.archivedEntries+"件／現行 "+v.activeEntries+"件／帳票 "+v.documents+"件");
 $("closeBackupState").textContent="全期間の取引・帳票が保存ファイルと一致（確認時点）"
});
$("rollingCombinedCheck").onclick=rollingAction(async()=>{
 rollingInvalidate();if(!taxMode)throw Error("税区分試験台帳のみ対応");
 const opts=rollingPasswords(),texts=await rollingInputs(),text=await rollingActiveText();
 const v=recoveryMode?await inspectRollingCombinedPracticeBackup(texts,text,reg,opts):await j.previewRollingCombinedPracticeRestore(texts,text,opts);
 rollingRestorePlan=recoveryMode?{combined:true,recovery:true,texts,text,opts}:{combined:true,token:v.token};
 rollingMessage((recoveryMode?"消失復旧用：":"統合復元確認：")+"確定 "+v.archivedEntries+"件／現行 "+v.activeEntries+"件／帳票 "+v.documents+"件／次の取引番号 "+v.nextSequence+(v.pendingId||v.cashPendingId?"／未確定操作あり":""))
});
$("rollingCombinedApply").onclick=rollingAction(async()=>{
 const plan=rollingRestorePlan;if(!taxMode||!plan?.combined||!confirm("確認した全期間の取引と帳票を復元しますか？ 既存記録は上書きしません。"))return;
 rollingRestorePlan=null;
 // Mark the device before writing even on a newly created empty register.
 // If restore fails, force recovery rather than starting an empty till.
 initialRecovery=false;markRecovery();recoveryMode=true;ready=false;draw();
 if(plan.recovery){j?.close();j=await openJournal({...journalOptions,allowCreate:true});const v=await j.previewRollingCombinedPracticeRestore(plan.texts,plan.text,plan.opts);await j.restoreRollingCombinedPracticeBackup(v.token,"practice-rolling-combined-restore-verified")}
 else await j.restoreRollingCombinedPracticeBackup(plan.token,"practice-rolling-combined-restore-verified");
 selectedEntry=null;selectedReversal=null;await refresh(false);markInitialized();recoveryMode=false;initialRecovery=false;ready=true;draw();
 rollingMessage("全期間の取引・帳票の復元が完了しました。未確定の現金操作を確認してください。");status("長期統合バックアップを復元しました。")
});
function separatedNotice(text){$("rollingSeparatedStatus").textContent=text}
function separatedAction(fn){return backupAction(async()=>{
 if(!rollingMode||!taxMode)return;
 try{await fn()}catch(e){rollingInvalidate();separatedNotice("処理を中止しました："+e.message)}
 finally{$("rollingPeriodPassword").value="";$("rollingActivePassword").value="";$("rollingActiveRepeat").value=""}
})}
async function readSeparatedInputs(){
 const control=$("rollingSeparatedControl").files[0],active=$("rollingSeparatedActive").files[0],files=Array.from($("rollingSeparatedFiles").files),limit=PRACTICE_VOLUME_LIMITS.volumes+1,max=4*Math.ceil((PRACTICE_ARCHIVE_LIMITS.bytes+2064)/3)+1024;
 if(!control||control.size>4*Math.ceil((2*1024*1024+16)/3)+1024||!active||active.size>4*Math.ceil((BACKUP_LIMITS.bytes+16)/3)+1024||!files.length||files.length>limit||files.some(f=>f.size>max)||files.reduce((n,f)=>n+f.size,0)>4*Math.ceil(PRACTICE_VOLUME_LIMITS.inputBytes/3)+limit*2048)throw Error("管理ファイル・現行取引ファイル・索引と全帳票ファイルを確認してください");
 const read=async f=>new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer()),texts=[];
 for(const f of files)texts.push(await read(f));
 return {periods:await rollingInputs(),control:await read(control),active:await read(active),texts,opts:rollingPasswords()}
}
function separatedDescription(v){return "確定 "+nf.format(v.archivedEntries)+"取引／現行 "+nf.format(v.activeEntries)+"取引／帳票 "+nf.format(v.documents)+"件（過去 "+nf.format(v.historical)+"件、通常 "+nf.format(v.unfiled)+"件）"+(v.periodPartitioned?"／期間別配置あり":"")+(v.pendingId||v.cashPendingId?"／未確定操作あり":"")}
$("rollingSeparatedSave").onclick=separatedAction(async()=>{
 rollingInvalidate();const list=$("rollingSeparatedDownloads"),notice=$("rollingSeparatedSaveStatus");list.replaceChildren();notice.textContent="";
 try{
  if(!ready||!rollingHead)throw Error("期間切替後の税区分試験台帳のみ対応");
  const opts=rollingPasswords();if((opts.password??"")!==$("rollingActiveRepeat").value)throw Error("パスワードが一致しません");
  if(!opts.password&&!confirm("暗号化なしで全期間分離バックアップを作成しますか？"))return;
  const data=await j.exportRollingSeparatedPracticeBackup(await rollingInputs(),opts),prefix="OGB-POS-ROLLING-SET-"+crypto.randomUUID()+"-",files=[{name:prefix+"CONTROL.json",text:data.controlText},{name:prefix+"ACTIVE.json",text:data.activeText},...data.files.map(f=>({name:prefix+f.name,text:f.text}))];
  let requested=0;
  for(const [i,f] of files.entries()){
   const label=i===0?"管理ファイル":i===1?"現行取引ファイル":i===2?"帳票索引":"帳票ファイル "+(i-2);
   const b=button(label+"を保存",()=>{downloadText(f.name,f.text);if(!b.dataset.requested){b.dataset.requested="true";requested++}b.textContent=label+"：保存操作済み（再保存可能）";notice.textContent="保存操作 "+requested+" / "+files.length+"。実際の保存先を確認してください。"});list.append(b)
  }
  notice.textContent="帳票 "+nf.format(data.documents)+"件 ／ "+files.length+"ファイル作成。全確定期間ファイルと合わせて端末外に保管してください。"
 }catch(e){notice.textContent="作成できません："+e.message;list.replaceChildren()}
});
$("rollingSeparatedVerify").onclick=separatedAction(async()=>{
 rollingInvalidate();const x=await readSeparatedInputs(),v=await j.verifyRollingSeparatedPracticeBackup(x.periods,x.control,x.active,x.texts,x.opts);
 separatedNotice("完全一致を確認（確認時点）："+separatedDescription(v));$("closeBackupState").textContent="全期間の取引・帳票・保存配置が一致（確認時点）"
});
$("rollingSeparatedCheck").onclick=separatedAction(async()=>{
 rollingInvalidate();const x=await readSeparatedInputs(),v=recoveryMode?await inspectRollingSeparatedPracticeBackup(x.periods,x.control,x.active,x.texts,reg,x.opts):await j.previewRollingSeparatedPracticeRestore(x.periods,x.control,x.active,x.texts,x.opts);
 rollingSeparatedPlan=recoveryMode?{recovery:true,...x}:{token:v.token};
 separatedNotice((recoveryMode?"消失復旧用：":"分離復元確認：")+separatedDescription(v)+"／次の取引番号 "+v.nextSequence+"。まだ台帳を変更していません。")
});
$("rollingSeparatedApply").onclick=separatedAction(async()=>{
 const plan=rollingSeparatedPlan;if(!plan||!confirm("確認した取引・帳票・期間別保存配置を復元しますか？ 既存記録は上書きしません。"))return;
 rollingSeparatedPlan=null;initialRecovery=false;markRecovery();recoveryMode=true;ready=false;draw();
 if(plan.recovery){j?.close();j=await openJournal({...journalOptions,allowCreate:true});const v=await j.previewRollingSeparatedPracticeRestore(plan.periods,plan.control,plan.active,plan.texts,plan.opts);await j.restoreRollingSeparatedPracticeBackup(v.token,"practice-rolling-separated-restore-verified")}
 else await j.restoreRollingSeparatedPracticeBackup(plan.token,"practice-rolling-separated-restore-verified");
 selectedEntry=null;selectedReversal=null;await refresh(false);markInitialized();recoveryMode=false;initialRecovery=false;ready=true;draw();
 separatedNotice("全期間の取引・帳票・保存配置の復元が完了しました。未確定の現金操作を確認してください。");status("分離バックアップを復元しました。")
});
rollingControls();
let fiscalPlan=null,fiscalBusy=false;function fiscalControls(){const blocked=busy||fiscalBusy||!!cart.length;$("fiscalCurrent").disabled=blocked||!ready;$("fiscalArchive").disabled=blocked;$("fiscalExport").disabled=blocked||!fiscalPlan;$("fiscalTaxExport").disabled=blocked||!fiscalPlan;for(const id of ["fiscalViewMonth","fiscalProductSort","fiscalProductSearch"])$(id).disabled=blocked||!fiscalPlan;for(const id of ["fiscalYear","fiscalMonth","fiscalFile","fiscalPassword"])$(id).disabled=blocked}
function invalidateFiscal(){fiscalPlan=null;$("fiscalOverview").hidden=true;for(const id of ["fiscalKpis","fiscalViewMonth","fiscalMonthSummary","fiscalDayRows","fiscalProductSummary","fiscalProductRows"])$(id).replaceChildren();$("fiscalRows").replaceChildren();$("fiscalTaxRows").replaceChildren();$("fiscalStatus").textContent="";fiscalControls()}
window.ogbFiscalControls=fiscalControls;window.ogbInvalidateFiscal=invalidateFiscal;
const fiscalKey="ogb-pos-practice-fiscal-start-month-v1";$("fiscalMonth").value=/^(?:[1-9]|1[0-2])$/.test(localStorage.getItem(fiscalKey)||"")?localStorage.getItem(fiscalKey):"1";$("fiscalYear").value=String(Number(day().slice(0,4))-(Number(day().slice(5,7))<Number($("fiscalMonth").value)?1:0));
for(const id of ["fiscalYear","fiscalMonth","fiscalFile","fiscalPassword"])$(id).onchange=()=>{if(id==="fiscalMonth")localStorage.setItem(fiscalKey,$(id).value);invalidateFiscal()};
function fiscalAction(fn){return async()=>{if(busy||fiscalBusy||cart.length)return;fiscalBusy=true;busy=true;draw();try{await fn()}catch(e){invalidateFiscal();$("fiscalStatus").textContent="集計できません："+e.message}finally{fiscalBusy=false;busy=false;draw();fiscalControls()}}}
function drawFiscalMonth(){if(!fiscalPlan)return;const report=fiscalPlan.report,month=report.months.find(m=>m.month===$("fiscalViewMonth").value);if(!month)return;$("fiscalMonthSummary").textContent=month.month+" ／ 差引売上 "+yen(month.net)+" ／ 販売取引 "+month.salesCount+"件 ／ 返品取引 "+month.refundCount+"件";const rows=report.daily.filter(d=>d.date.startsWith(month.month+"-")),out=$("fiscalDayRows");out.replaceChildren();if(!rows.length){out.append(el("p","この月に営業・確定取引の記録はありません。"));return}const table=el("table"),head=el("thead"),hr=el("tr"),body=el("tbody");for(const h of ["営業日","販売","返金","差引売上","販売件数","返品件数","締め状態","現金過不足"]){const th=el("th",h);th.scope="col";hr.append(th)}head.append(hr);for(const d of rows){const tr=el("tr");tr.dataset.fiscalDate=d.date;for(const value of [d.date,yen(d.sales),yen(d.refunds),yen(d.net),String(d.salesCount),String(d.refundCount),d.state==="closed"?"締め済み":d.state==="open"?"未締め":"営業未登録",d.difference===null?"—":yen(d.difference)])tr.append(el("td",value));body.append(tr)}table.append(head,body);out.append(table)}
function drawFiscalProducts(){if(!fiscalPlan)return;const data=fiscalPlan.report.products.find(m=>m.month===$("fiscalViewMonth").value);if(!data)return;const q=$("fiscalProductSearch").value.normalize("NFKC").toLocaleLowerCase("ja"),sort=$("fiscalProductSort").value;const rows=data.rows.filter(p=>[p.sku,...p.names].some(v=>v.normalize("NFKC").toLocaleLowerCase("ja").includes(q))).sort((a,b)=>(sort==="sku"?0:b[sort]-a[sort])||(a.sku<b.sku?-1:a.sku>b.sku?1:0));$("fiscalProductSummary").textContent=data.month+" ／ "+rows.length+"商品表示（全 "+data.rows.length+"商品）";const out=$("fiscalProductRows");out.replaceChildren();if(!rows.length){out.append(el("p",q?"検索条件に該当する商品はありません。":"この月に確定した商品取引はありません。"));return}const table=el("table"),head=el("thead"),hr=el("tr"),body=el("tbody");for(const h of ["商品コード","取引時の商品名","販売数量","返品数量","差引数量","販売額","返金額","差引売上"]){const th=el("th",h);th.scope="col";hr.append(th)}head.append(hr);for(const p of rows){const tr=el("tr");tr.dataset.fiscalSku=p.sku;for(const v of [p.sku,p.names.join(" ／ "),nf.format(p.sold),nf.format(p.returned),nf.format(p.quantity),yen(p.sales),yen(p.refunds),yen(p.net)])tr.append(el("td",v));body.append(tr)}table.append(head,body);out.append(table)}
$("fiscalViewMonth").onchange=()=>{drawFiscalMonth();drawFiscalProducts()};$("fiscalProductSort").onchange=drawFiscalProducts;$("fiscalProductSearch").oninput=drawFiscalProducts;
function showFiscal(data,source){const report=fiscalReport(data,Number($("fiscalYear").value),Number($("fiscalMonth").value));fiscalPlan={report,source};const t=report.total;$("fiscalStatus").textContent=source+"／"+report.start+"～"+report.end+"　差引売上 "+yen(t.net)+"（販売 "+yen(t.sales)+"／返金 "+yen(t.refunds)+"）"+(t.unclosedDays||t.unmanagedDays||report.pending?"　注意：未締め "+t.unclosedDays+"日／締め未登録取引 "+t.unmanagedDays+"日"+(report.pending?"／未確定操作あり":""):"");const table=el("table"),head=el("thead"),hr=el("tr"),body=el("tbody");for(const h of report.csv[0])hr.append(el("th",h));head.append(hr);for(const values of report.csv.slice(1)){const tr=el("tr");for(const x of values)tr.append(el("td",typeof x==="number"?nf.format(x):x));body.append(tr)}table.append(head,body);$("fiscalRows").replaceChildren(table);const taxTable=el("table"),taxHead=el("thead"),taxHr=el("tr"),taxBody=el("tbody");for(const label of report.taxCsv[0])taxHr.append(el("th",label));taxHead.append(taxHr);for(const values of report.taxCsv.filter(r=>r[0]==="年度計")){const row=el("tr");for(const x of values)row.append(el("td",typeof x==="number"?nf.format(x):x));taxBody.append(row)}taxTable.append(taxHead,taxBody);$("fiscalTaxRows").replaceChildren(el("h3","年度計・税区分別（内部集計）"),taxTable);const cards=$("fiscalKpis");cards.replaceChildren();for(const [label,value] of [["販売額",yen(t.sales)],["返金額",yen(t.refunds)],["差引売上",yen(t.net)],["販売取引数",t.salesCount+"件"],["返品取引数",t.refundCount+"件"],["締め済み日数",t.closedDays+"日"]]){const card=el("div");card.append(el("span",label),el("strong",value));cards.append(card)}const select=$("fiscalViewMonth");select.replaceChildren();for(const m of report.months){const option=el("option",m.month);option.value=m.month;select.append(option)}const thisMonth=day().slice(0,7);select.value=report.months.some(m=>m.month===thisMonth)?thisMonth:report.months[0].month;$("fiscalProductSearch").value="";$("fiscalProductSort").value="net";drawFiscalMonth();drawFiscalProducts();$("fiscalOverview").hidden=false}
$("fiscalCurrent").onclick=fiscalAction(async()=>{showFiscal(await j.readReportingSnapshot(),"現在の台帳")});
$("fiscalArchive").onclick=fiscalAction(async()=>{try{const v=await readBackupFile("fiscalFile",$("fiscalPassword").value);if(v.journal.registerId!==reg)throw Error("異なるレジのバックアップです");showFiscal(v,"過去バックアップ（読取専用）")}finally{$("fiscalPassword").value=""}});
function exportFiscal(tax){return fiscalAction(async()=>{if(!fiscalPlan)throw Error("先に集計してください");const {report,source}=fiscalPlan;if(source==="現在の台帳"){const latest=fiscalReport(await j.readReportingSnapshot(),Number($("fiscalYear").value),Number($("fiscalMonth").value));if(JSON.stringify(latest)!==JSON.stringify(report))throw Error("台帳が更新されました。再集計してください")}const url=URL.createObjectURL(new Blob([csvText(tax?report.taxCsv:report.csv)],{type:"text/csv;charset=utf-8"})),a=el("a");a.href=url;a.download="OGB-POS-PRACTICE-fiscal-"+(tax?"tax-":"")+report.start+"-"+report.end+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)})}$("fiscalExport").onclick=exportFiscal(false);$("fiscalTaxExport").onclick=exportFiscal(true);fiscalControls();

const offlineStatus=t=>$("offlineStatus").textContent=t;
function networkStatus(){const online=navigator.onLine;$("networkStatus").textContent=online?"端末の接続状態：オンライン表示（通信成功の保証ではありません）":"端末の接続状態：オフライン";$("networkNotice").hidden=online}
window.addEventListener("online",networkStatus);window.addEventListener("offline",networkStatus);networkStatus();
async function checkOffline(){if(!("serviceWorker" in navigator)||!isSecureContext){offlineStatus("この環境はオフライン準備に対応していません");return false}const worker=navigator.serviceWorker.controller;if(!worker){offlineStatus("未制御：オンラインで準備し、必要に応じて全ての練習画面を閉じて開き直してください");return false}const result=await new Promise((resolve,reject)=>{const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();reject(Error("準備状態の確認ができません"))},5000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data)};worker.postMessage("ogb-pos-offline-check",[channel.port2])});offlineStatus(result.ready?"オフライン準備完了（"+result.count+"ファイル）":"キャッシュ不足：オンラインで再準備してください");return !!result.ready}
$("offlineCheck").onclick=async()=>{try{await checkOffline()}catch(e){offlineStatus(e.message)}};
$("offlineRepair").onclick=async()=>{if(busy||cart.length||pending||cashState?.book.pending){offlineStatus("会計を完了してから修復してください");return}try{const worker=navigator.serviceWorker?.controller;if(!worker)throw Error("先にオフライン準備を実施してください");await new Promise((resolve,reject)=>{const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();reject(Error("修復確認の時間切れ"))},30000);ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();e.data.ok?resolve():reject(Error(e.data.error||"修復失敗"))};worker.postMessage("ogb-pos-offline-repair",[ch.port2])});await checkOffline()}catch(e){offlineStatus("修復できません："+e.message)}};
$("offlineInstall").onclick=async()=>{if(!ready||busy||pending||cashState?.book.pending||cart.length){offlineStatus("会計・現金移動・編集中の明細を完了してから準備してください");return}if(!("serviceWorker" in navigator)||!isSecureContext){offlineStatus("この環境はオフライン準備に対応していません");return}$("offlineInstall").disabled=true;try{offlineStatus("準備中");await navigator.serviceWorker.register("./practice-sw.js",{scope:"./",updateViaCache:"none"});await checkOffline()}catch(e){offlineStatus("準備失敗："+e.message)}finally{$("offlineInstall").disabled=false}};
if("serviceWorker" in navigator){navigator.serviceWorker.addEventListener("controllerchange",()=>{checkOffline().catch(e=>offlineStatus(e.message))});checkOffline().catch(e=>offlineStatus(e.message))}

 
// Phase 2: navigation only. The journal and existing visibility/disabled gates remain authoritative.
const practiceNav=$("practiceNav"),practiceNavButtons=[...practiceNav.querySelectorAll("[data-pos-jump]")];
function practiceJumpAllowed(id){
 const target=$(id);if(!target||target.closest("[hidden]"))return false;
 if(! $("pending").hidden)return id==="pending";
 if(! $("movementPending").hidden&&!$("cashPanel").hidden)return id==="movementPending"||id==="cashPanel";
 if(! $("taxSetupFields").hidden&&!$("taxSetupPanel").hidden)return id==="taxSetupPanel"||id==="backupPanel"||id==="rollingPanel"||id==="offlinePanel";
 if(!ready)return ["backupPanel","rollingPanel","offlinePanel"].includes(id);
 return true;
}
function syncPracticeNav(){
 const p=!$("pending").hidden,m=!$("movementPending").hidden&&!$("cashPanel").hidden,t=!$("taxSetupFields").hidden&&!$("taxSetupPanel").hidden;
 const notice=$("practiceNavNotice"),message=p?"未確定会計があります。確認を先に行ってください。":m?"未確定の現金処理があります。確認を先に行ってください。":t?"価格基準を設定してください。":"";
 if(notice.textContent!==message)notice.textContent=message;notice.hidden=!message;
 for(const btn of practiceNavButtons){const id=btn.dataset.posJump,allowed=practiceJumpAllowed(id);btn.disabled=!allowed;if(["pending","movementPending","taxSetupPanel","rollingPanel","issuerPanel"].includes(id))btn.hidden=!allowed;}
}
for(const btn of practiceNavButtons)btn.addEventListener("click",()=>{
 const id=btn.dataset.posJump;if(!practiceJumpAllowed(id))return;
 const target=$(id);for(let e=target.parentElement;e;e=e.parentElement)if(e.tagName==="DETAILS")e.open=true;
 if(target.tagName==="DETAILS")target.open=true;
 const preferred=btn.dataset.posFocus?$(btn.dataset.posFocus):null;
 const focus=preferred&&!preferred.disabled&&!preferred.closest("[hidden]")?preferred:target.querySelector(":scope > summary,:scope > h2,:scope > h3")||target;
 if(!focus.matches("button,input,select,textarea,summary,a[href]")&&!focus.hasAttribute("tabindex"))focus.tabIndex=-1;
 focus.focus({preventScroll:true});focus.scrollIntoView({block:"nearest"});
});
const practiceNavObserver=new MutationObserver(syncPracticeNav);
for(const id of new Set([...practiceNavButtons.map(x=>x.dataset.posJump),"taxSetupFields","cashPanel"]))practiceNavObserver.observe($(id),{attributes:true,attributeFilter:["hidden"]});
practiceNav.hidden=false;syncPracticeNav();

// Phase 2 step 21: return to the menu without closing panels or changing input.
for(const id of ["master","issuerPanel","cashPanel","history","fiscalPanel","backupPanel","rollingPanel","transferPanel","offlinePanel"]){
 const panel=$(id),row=el("div"),button=el("button","業務メニューに戻る");
 row.className="practice-nav-return";button.type="button";button.dataset.posReturn=id;
 button.addEventListener("click",()=>{
  syncPracticeNav();
  const usable=b=>!b.disabled&&!b.hidden&&!b.closest("[hidden]");
  const next=practiceNavButtons.find(b=>b.dataset.posJump===id&&usable(b))||practiceNavButtons.find(usable);
  if(!next)return;
  next.focus({preventScroll:true});next.scrollIntoView({block:"nearest"});
 });
 row.append(button);panel.append(row);
}

// Phase 2 step 24: display preference only, independent of the practice journal.
$("textSizeToggle").addEventListener("click",()=>{
 const button=$("textSizeToggle"),large=button.getAttribute("aria-pressed")!=="true";
 document.documentElement.dataset.posText=large?"large":"standard";
 button.setAttribute("aria-pressed",String(large));
});
