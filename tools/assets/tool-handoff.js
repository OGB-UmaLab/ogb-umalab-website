(()=>{"use strict";
const key="ogb-tool-handoff-v1",ttl=15*60*1000,limit=1000000,byId=id=>document.getElementById(id);
const labels={"restaurant-menu-abc":"飲食店のメニュー販売構成・ABC分析","restaurant-sales-target":"飲食店の売上目標・必要客数シミュレーション","restaurant-hourly-performance":"飲食店の時間帯別売上・人員配置分析","restaurant-reservation-ledger":"飲食店の予約台帳・席稼働率管理","restaurant-expiry-waste":"飲食店の食材賞味期限・廃棄ロス管理","restaurant-supplier-compare":"飲食店の仕入先別価格・仕入コスト比較","restaurant-price-simulator":"メニュー販売価格改定・利益シミュレーション","restaurant-price-history":"食材仕入価格推移・原価変動分析","client-project-ledger":"取引先台帳・案件進捗管理","inventory-turnover":"商品別販売履歴・在庫回転分析","bank-statement-reconcile":"銀行・カード明細照合","restaurant-monthly-close":"飲食店の月次締め・経営確認","restaurant-shift-planner":"飲食店のシフト・人件費・FL比率管理","restaurant-daily-report":"飲食店の営業日報・売上分析","restaurant-stock-planner":"食材在庫・廃棄ロス・発注計画","restaurant-recipe-book":"食材台帳・全メニュー原価管理","restaurant-menu-profit":"飲食店のメニュー別売上・採算比較","side-tax-preparation":"副業の確定申告準備・最終集計","salary-slip-summary":"複数勤務先の源泉徴収票集計","side-job-ledger":"副業年間収支台帳","shop-monthly-profit":"店舗月次収支・利益管理","returns-refunds":"返品・返金管理","pricing-simulator":"販売価格・利益率の逆算","shipping-cost-report":"配送コスト集計","marketplace-profit-compare":"メルカリ・ヤフオク利益比較","product-listing-prep":"商品登録・出品準備","product-ledger":"商品台帳","inventory-movement":"入出庫・現在庫集計","invoice-maker":"見積書・請求書作成","receivables-report":"売掛金管理","daily-sales-ledger":"日次売上台帳","sales-summary":"月次売上集計","annual-income-summary":"年間所得集計","income-tax-simulator":"所得税計算","resident-tax-simulator":"住民税計算","annual-expense-merge":"年間経費集計","expense-category-report":"経費科目別集計","product-margin-report":"商品別利益集計","channel-profit-report":"販売チャネル別利益集計","side-income-summary":"副業・給与所得集計","order-line-aggregate":"注文別集計","order-payment-reconcile":"受注・決済照合","packing-checklist":"発送準備チェックリスト","inventory-reorder":"在庫・発注点チェック","purchase-receiving":"仕入発注・入荷照合","stocktake-reconcile":"棚卸差異・在庫評価","supplier-payment-reconcile":"仕入先支払照合","shop-sales-performance":"日別売上分析","staff-cost-planner":"人件費計画","recipe-cost-calculator":"レシピ原価計算","project-profit-report":"案件別採算集計","business-expense-allocation":"家事按分","depreciation-calculator":"減価償却費計算","consumption-tax-simulator":"消費税概算","csv-merge":"CSV一括結合","csv-analyzer":"CSV自動分析","list-cleaner":"リスト整理","basic-statistics":"基本統計量"};
function node(tag,text){const e=document.createElement(tag);if(text)e.textContent=text;return e}
function button(id,text){const e=node("button",text);e.type="button";e.id=id;return e}
function get(){const raw=sessionStorage.getItem(key);if(!raw)return null;let x;try{x=JSON.parse(raw)}catch{sessionStorage.removeItem(key);return null}if(!x||x.v!==1||typeof x.csv!=="string"||!x.csv||x.csv.length>limit||typeof x.created!=="number"||!Number.isFinite(x.created)||Date.now()-x.created>ttl||x.created>Date.now()+60000){sessionStorage.removeItem(key);return null}return x}
function sendPayload(source,dest,label,payload){
 if(!known(source)||!known(dest)||source===dest)throw Error("引継ぎ先を確認してください。");
 if(typeof payload.csv!=="string"||!payload.csv||payload.csv.length>limit)throw Error("引継ぎデータが大きすぎます。CSV保存をご利用ください。");
 if(!confirm("同じタブで"+label+"へ移動します。現在の入力を残す必要がある場合は先に保存してください。進みますか？"))return false;
 sessionStorage.setItem(key,JSON.stringify({v:1,created:Date.now(),source,dest,csv:payload.csv,day:payload.day}));location.assign("../"+dest+"/");return true;
}
let activeConfig=null;
function init(cfg,getPayload,receivePayload){activeConfig=cfg;const guard=byId(cfg.guard||"export");
 const out=byId("handoffOut"),incoming=byId("handoffIn");
 if(out){const status=node("p");status.id="handoffOutStatus";status.setAttribute("role","status");out.append(node("p","次のツールへ直接引き継ぐ（CSV保存・再読み込み不要）"));const controls=[];for(const [dest,label] of cfg.out){const b=button("handoff-"+dest,label+"へ進む");controls.push(b);out.append(b);b.addEventListener("click",()=>{try{if(guard.disabled)throw Error("先に有効な明細・計算結果を用意してください。");sendPayload(cfg.slug,dest,label,getPayload(dest))}catch(e){status.textContent="引継ぎできませんでした。"+e.message}})}out.append(status);const update=()=>controls.forEach(b=>b.disabled=guard.disabled);new MutationObserver(update).observe(guard,{attributes:true,attributeFilter:["disabled"]});update()}
 if(incoming){let data;try{data=get()}catch{return}if(!data||data.dest!==cfg.slug||!Object.prototype.hasOwnProperty.call(cfg.inbound,data.source))return;incoming.hidden=false;const status=node("p",(labels[data.source]||"前のツール")+"から引継ぎデータがあります。読み込んで内容を確認してください。"+(window.OGBCsvDraft?"保存済みの入力がある場合は読み込み時に復元してから追加します。":window.OGBTaxDraft?"保存済みの金額・設定は読込時に復元します。対象項目と適用条件を確認してください。":window.OGBRowDraft?"保存済み書類は読み込み時に復元します。編集中の書類がある場合は先に確認してください。":cfg.slug==="annual-expense-merge"?"保存済みの経費資料を復元して新しい資料を追加します。":window.OGBLedgerDraft&&cfg.slug==="packing-checklist"?"保存済みの進捗は読込時に復元してから追加します。":window.OGBEditableGrid?"保存済みの表入力は読込時に復元し、登録済みSKUを維持します。":cfg.slug==="profit-break-even"?"保存済みの計算条件を保持し、引継ぎ項目だけ反映します。":["csv-analyzer","list-cleaner","basic-statistics","correlation"].includes(cfg.slug)?"引継ぎ後に対象列や入力内容を確認してください。":"保存済みの入力を利用する場合は先に復元してください。")+""),accept=button("handoffAccept","引継ぎデータを読み込む"),discard=button("handoffDiscard","引継ぎを取り消す");status.id="handoffInStatus";status.setAttribute("role","status");incoming.append(status,accept,discard);accept.addEventListener("click",()=>{try{const latest=get();if(!latest||latest.dest!==cfg.slug||latest.source!==data.source||latest.created!==data.created||latest.csv!==data.csv)throw Error("引継ぎデータの有効期限が切れたか、変更されました。");if(window.OGBTaxDraft)window.OGBTaxDraft.prepareHandoff();if(receivePayload){if(window.OGBRowDraft)window.OGBRowDraft.prepareHandoff();if(window.OGBLedgerDraft&&cfg.slug==="packing-checklist")window.OGBLedgerDraft.prepareHandoff();if(window.OGBCsvDraft)window.OGBCsvDraft.prepareHandoff();if(receivePayload(latest)===false)return;sessionStorage.removeItem(key);incoming.hidden=true;return}const input=byId(cfg.inbound[data.source]),dt=new DataTransfer();dt.items.add(new File([latest.csv],"tool-handoff.csv",{type:"text/csv"}));if(!input)throw Error("取込先がありません。");if(cfg.slug==="cash-register-close"&&latest.day){const day=byId("date");if(/^\d{4}-\d{2}-\d{2}$/.test(latest.day)){day.value=latest.day;day.dispatchEvent(new Event("input",{bubbles:true}))}}input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));sessionStorage.removeItem(key);incoming.hidden=true}catch(e){status.textContent=e.message}});discard.addEventListener("click",()=>{try{const latest=get();if(latest&&latest.dest===cfg.slug&&latest.created===data.created)sessionStorage.removeItem(key);incoming.hidden=true}catch(e){status.textContent=e.message}})}
}

const catalog={"restaurant-menu-abc":"飲食店のメニュー販売構成・ABC分析","restaurant-sales-target":"飲食店の売上目標・必要客数シミュレーション","restaurant-hourly-performance":"飲食店の時間帯別売上・人員配置分析","restaurant-reservation-ledger":"飲食店の予約台帳・席稼働率管理","restaurant-expiry-waste":"飲食店の食材賞味期限・廃棄ロス管理","restaurant-supplier-compare":"飲食店の仕入先別価格・仕入コスト比較","restaurant-price-simulator":"メニュー販売価格改定・利益シミュレーション","restaurant-price-history":"食材仕入価格推移・原価変動分析","tax-document-checklist":"確定申告資料・準備状況管理","client-project-ledger":"取引先台帳・案件進捗管理","inventory-turnover":"商品別販売履歴・在庫回転分析","bank-statement-reconcile":"銀行・カード明細と取引記録の照合","restaurant-monthly-close":"飲食店の月次締め・経営確認","restaurant-shift-planner":"飲食店のシフト・人件費・FL比率管理","restaurant-daily-report":"飲食店の営業日報・売上分析","restaurant-stock-planner":"食材在庫・廃棄ロス・発注計画","restaurant-recipe-book":"食材台帳・全メニュー原価管理","restaurant-menu-profit":"飲食店のメニュー別売上・採算比較","side-tax-preparation":"副業の確定申告準備・最終集計","salary-slip-summary":"複数勤務先の源泉徴収票集計","side-job-ledger":"副業年間収支台帳","shop-monthly-profit":"店舗月次収支・利益管理","pdf-split-rename":"PDF分割・一括命名","image-batch":"画像一括変換・圧縮","list-cleaner":"リスト整理","csv-merge":"CSV結合","csv-analyzer":"CSV分析","basic-statistics":"基本統計","correlation":"相関係数","product-listing-prep":"商品名・SKU・出品準備","product-ledger":"商品台帳・出品状況管理","inventory-movement":"入出庫・現在庫集計","inventory-reorder":"在庫・発注点チェック","stocktake-reconcile":"棚卸差異・在庫評価","purchase-receiving":"仕入発注・入荷照合","supplier-payment-reconcile":"仕入請求・支払照合","inventory-aging":"滞留在庫・在庫年齢分析","marketplace-profit-compare":"メルカリ・ヤフオク利益比較","pricing-simulator":"販売価格・利益率の逆算","profit-break-even":"販売利益・損益分岐点","order-line-aggregate":"注文明細集計","order-payment-reconcile":"注文・決済照合","packing-checklist":"発送・梱包チェック","returns-refunds":"返品・返金管理","shipping-cost-report":"配送方法別送料・配送コスト集計","product-margin-report":"商品別粗利益・利益率集計","channel-profit-report":"販売チャネル別利益集計","daily-sales-ledger":"日次売上台帳","cash-register-close":"レジ締め・現金照合","sales-summary":"月次売上集計","shop-sales-performance":"日別売上・客数・曜日分析","recipe-cost-calculator":"メニュー・レシピ原価計算","staff-cost-planner":"勤務時間・人件費予算集計","invoice-maker":"見積書・請求書作成","receivables-report":"請求・売掛金・入金管理","cash-flow-planner":"月別資金繰り計画","project-profit-report":"案件別採算・作業時間集計","expense-category-report":"経費科目別支出集計","annual-income-summary":"年間売上・経費・所得集計","annual-expense-merge":"年間経費CSV統合","income-tax-simulator":"所得税・復興特別所得税","resident-tax-simulator":"住民税・森林環境税","business-expense-allocation":"家事按分・事業経費計算","depreciation-calculator":"減価償却費計算・定額法","side-income-summary":"副業・雑所得・一時所得集計","tax-filing-check":"確定申告の必要性確認","tax-reserve-planner":"納税資金管理","consumption-tax-simulator":"消費税概算・課税方式比較","withholding-tax-calculator":"報酬の源泉徴収税額計算"};
const workflows=[{"id":"restaurant-menu-abc","name":"メニュー販売構成・価格改善","business":["restaurant"],"steps":["restaurant-recipe-book","restaurant-menu-profit","restaurant-menu-abc","restaurant-price-simulator"]},{"id":"restaurant-target","name":"月次収支から売上・客数目標を計画","business":["restaurant"],"steps":["shop-monthly-profit","restaurant-sales-target","restaurant-daily-report"]},{"id":"restaurant-hourly","name":"時間帯別の売上・勤務配置分析","business":["restaurant"],"steps":["restaurant-reservation-ledger","restaurant-shift-planner","restaurant-hourly-performance"]},{"id":"restaurant-reservations","name":"予約・来店・営業実績管理","business":["restaurant"],"steps":["restaurant-reservation-ledger","restaurant-daily-report","shop-sales-performance"]},{"id":"restaurant-waste","name":"食材期限・廃棄・発注管理","business":["restaurant"],"steps":["restaurant-recipe-book","restaurant-expiry-waste","restaurant-stock-planner"]},{"id":"restaurant-supplier","name":"仕入先・価格条件の比較","business":["restaurant"],"steps":["restaurant-recipe-book","restaurant-supplier-compare","restaurant-price-history","restaurant-price-simulator","restaurant-menu-profit"]},{"id":"restaurant-price","name":"食材価格の推移・メニュー原価確認","business":["restaurant"],"steps":["restaurant-recipe-book","restaurant-price-history","restaurant-price-simulator","restaurant-menu-profit"]},{"id":"tax-document-prep","name":"申告資料の収集・集計・準備","business":["side-job","freelance"],"steps":["tax-document-checklist","side-job-ledger","salary-slip-summary","side-tax-preparation","tax-filing-check","income-tax-simulator","resident-tax-simulator","tax-reserve-planner"]},{"id":"client-project","name":"取引先・案件・採算・請求管理","business":["freelance","small-shop"],"steps":["client-project-ledger","project-profit-report","invoice-maker","receivables-report","cash-flow-planner"]},{"id":"inventory-performance","name":"商品別販売・在庫の分析","business":["online-selling","small-shop"],"steps":["inventory-movement","inventory-turnover","inventory-aging","inventory-reorder"]},{"id":"statement-check","name":"銀行・カード明細と取引記録の確認","business":["online-selling","small-shop","freelance","side-job","restaurant"],"steps":["bank-statement-reconcile","expense-category-report","cash-flow-planner"]},{"id":"restaurant-menu","name":"飲食店のメニュー原価・採算","business":["restaurant"],"steps":["restaurant-recipe-book","restaurant-menu-profit","profit-break-even"]},{"id":"restaurant-close","name":"飲食店の日次営業・閉店","business":["restaurant"],"steps":["restaurant-daily-report","cash-register-close","shop-sales-performance","sales-summary"]},{"id":"restaurant-stock","name":"食材の仕入・在庫・棚卸","business":["restaurant"],"steps":["restaurant-recipe-book","restaurant-stock-planner","purchase-receiving","stocktake-reconcile","supplier-payment-reconcile"]},{"id":"restaurant-month","name":"飲食店の月次経営・資金管理","business":["restaurant"],"steps":["restaurant-monthly-close","shop-monthly-profit","cash-flow-planner","annual-income-summary"]},{"id":"restaurant-staff","name":"飲食店のシフト・人件費管理","business":["restaurant"],"steps":["restaurant-daily-report","restaurant-shift-planner","shop-monthly-profit"]},{"id":"products","name":"商品登録・出品・価格設定","business":["online-selling"],"steps":["product-listing-prep","product-ledger","image-batch","marketplace-profit-compare","pricing-simulator"]},{"id":"stock","name":"仕入・在庫・棚卸","business":["online-selling","small-shop"],"steps":["product-ledger","inventory-movement","inventory-reorder","purchase-receiving","stocktake-reconcile","inventory-aging","supplier-payment-reconcile","cash-flow-planner"]},{"id":"orders","name":"受注・決済・発送・返品","business":["online-selling"],"steps":["order-line-aggregate","order-payment-reconcile","packing-checklist","returns-refunds","shipping-cost-report"]},{"id":"profit","name":"販売利益・経費管理","business":["online-selling","small-shop"],"steps":["product-margin-report","channel-profit-report","profit-break-even","expense-category-report","annual-income-summary"]},{"id":"daily","name":"店舗の売上・人件費管理","business":["small-shop"],"steps":["daily-sales-ledger","cash-register-close","sales-summary","shop-sales-performance","staff-cost-planner","recipe-cost-calculator","profit-break-even","expense-category-report","shop-monthly-profit","cash-flow-planner"]},{"id":"invoice","name":"請求・入金・資金繰り","business":["freelance","small-shop"],"steps":["invoice-maker","withholding-tax-calculator","receivables-report","cash-flow-planner","project-profit-report","pdf-split-rename"]},{"id":"expense","name":"年間経費・事業所得・納税準備","business":["online-selling","small-shop","freelance"],"steps":["expense-category-report","business-expense-allocation","depreciation-calculator","annual-expense-merge","annual-income-summary","income-tax-simulator","resident-tax-simulator","consumption-tax-simulator","tax-reserve-planner"]},{"id":"side","name":"副業・申告要否の確認","business":["freelance","side-job"],"steps":["project-profit-report","side-income-summary","tax-filing-check","income-tax-simulator","resident-tax-simulator","tax-reserve-planner"]},{"id":"side-annual","name":"給与と副業の年間集計・確定申告準備","business":["side-job"],"steps":["side-job-ledger","salary-slip-summary","side-tax-preparation","tax-filing-check","income-tax-simulator","resident-tax-simulator","tax-reserve-planner"]},{"id":"data","name":"CSV・リスト・統計分析","business":[],"steps":["csv-merge","csv-analyzer","list-cleaner","basic-statistics","correlation"]},{"id":"files","name":"画像・PDFファイル整理","business":[],"steps":["image-batch","pdf-split-rename"]}];
const businessNames={"restaurant":"飲食店・カフェ","online-selling":"ネット物販","small-shop":"小規模店舗","freelance":"個人事業主・フリーランス","side-job":"会社員・副業者"};
const navKey="ogb-tool-navigation-v1";
const known=s=>typeof s==="string"&&Object.prototype.hasOwnProperty.call(catalog,s);
const cleanList=(a,n)=>Array.isArray(a)?[...new Set(a.filter(known))].slice(0,n):[];
function sanitizeNav(x){return {version:1,favorites:cleanList(x?.favorites,48),historyEnabled:x?.historyEnabled===true,recent:x?.historyEnabled===true?cleanList(x.recent,8):[]}}
function pageContext(path){const m=path.match(/(?:^|\/)tools\/(?:(business)\/([a-z-]+)\/?|([a-z-]+)\/?)?(?:index\.html)?$/);if(!m)return null;if(m[1])return Object.hasOwn(businessNames,m[2])?{business:m[2],base:"../../"}:null;if(m[3])return known(m[3])?{slug:m[3],base:"../"}:null;return {directory:true,base:"./"}}

const draftRegistry={"restaurant-menu-abc":{"key":"ogb-restaurant-menu-abc-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-sales-target":{"key":"ogb-restaurant-sales-target-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-hourly-performance":{"key":"ogb-restaurant-hourly-performance-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-reservation-ledger":{"key":"ogb-restaurant-reservation-ledger-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-expiry-waste":{"key":"ogb-restaurant-expiry-waste-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-supplier-compare":{"key":"ogb-restaurant-supplier-compare-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-price-simulator":{"key":"ogb-restaurant-price-simulator-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-price-history":{"key":"ogb-restaurant-price-history-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"tax-document-checklist":{"key":"ogb-tax-document-checklist-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"client-project-ledger":{"key":"ogb-client-project-ledger-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"restaurant-monthly-close":{"key":"ogb-restaurant-monthly-close-v1","kind":"restaurantClose","restore":"restore","remove":"removeSaved"},"restaurant-shift-planner":{"key":"ogb-restaurant-shifts-v1","kind":"restaurantShift","restore":"restore","remove":"removeSaved"},"restaurant-daily-report":{"key":"ogb-restaurant-daily-v1","kind":"restaurantDaily","restore":"restore","remove":"removeSaved"},"restaurant-stock-planner":{"key":"ogb-restaurant-stock-v1","kind":"restaurantStock","restore":"restore","remove":"removeSaved"},"restaurant-recipe-book":{"key":"ogb-restaurant-recipe-book-v1","kind":"recipeBook","restore":"restore","remove":"removeSaved"},"side-tax-preparation":{"key":"ogb-tax-form-draft-2026-v1:/tools/side-tax-preparation/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"side-job-ledger":{"key":"ogb-side-job-ledger-v1","kind":"ledger","restore":"restore","remove":"removeSaved"},"shop-monthly-profit":{"key":"ogb-csv-grid-draft-v1:/tools/shop-monthly-profit/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"inventory-movement":{"key":"ogb-csv-grid-draft-v1:/tools/inventory-movement/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"receivables-report":{"key":"ogb-csv-grid-draft-v1:/tools/receivables-report/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"cash-flow-planner":{"key":"ogb-csv-grid-draft-v1:/tools/cash-flow-planner/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"shop-sales-performance":{"key":"ogb-csv-grid-draft-v1:/tools/shop-sales-performance/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"recipe-cost-calculator":{"key":"ogb-csv-grid-draft-v1:/tools/recipe-cost-calculator/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"staff-cost-planner":{"key":"ogb-csv-grid-draft-v1:/tools/staff-cost-planner/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"project-profit-report":{"key":"ogb-csv-grid-draft-v1:/tools/project-profit-report/","kind":"csv","restore":"csvDraftRestore","remove":"csvDraftDelete"},"stocktake-reconcile":{"key":"ogb-grid-draft-v1:/tools/stocktake-reconcile/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"purchase-receiving":{"key":"ogb-grid-draft-v1:/tools/purchase-receiving/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"supplier-payment-reconcile":{"key":"ogb-grid-draft-v1:/tools/supplier-payment-reconcile/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"inventory-aging":{"key":"ogb-grid-draft-v1:/tools/inventory-aging/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"shipping-cost-report":{"key":"ogb-grid-draft-v1:/tools/shipping-cost-report/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"product-margin-report":{"key":"ogb-grid-draft-v1:/tools/product-margin-report/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"channel-profit-report":{"key":"ogb-grid-draft-v1:/tools/channel-profit-report/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"expense-category-report":{"key":"ogb-grid-draft-v1:/tools/expense-category-report/","kind":"grid","restore":"ogbGridRestore","remove":"ogbGridDelete"},"annual-income-summary":{"key":"ogb-tax-form-draft-2026-v1:/tools/annual-income-summary/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"income-tax-simulator":{"key":"ogb-tax-form-draft-2026-v1:/tools/income-tax-simulator/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"resident-tax-simulator":{"key":"ogb-tax-form-draft-2026-v1:/tools/resident-tax-simulator/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"depreciation-calculator":{"key":"ogb-tax-form-draft-2026-v1:/tools/depreciation-calculator/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"side-income-summary":{"key":"ogb-tax-form-draft-2026-v1:/tools/side-income-summary/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"tax-filing-check":{"key":"ogb-tax-form-draft-2026-v1:/tools/tax-filing-check/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"tax-reserve-planner":{"key":"ogb-tax-form-draft-2026-v1:/tools/tax-reserve-planner/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"consumption-tax-simulator":{"key":"ogb-tax-form-draft-2026-v1:/tools/consumption-tax-simulator/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"withholding-tax-calculator":{"key":"ogb-tax-form-draft-2026-v1:/tools/withholding-tax-calculator/","kind":"tax","restore":"taxDraftRestore","remove":"taxDraftDelete"},"invoice-maker":{"key":"ogb-row-draft-v1:invoice-maker","kind":"row","restore":"rowDraftRestore","remove":"rowDraftDelete"},"business-expense-allocation":{"key":"ogb-row-draft-v1:business-expense-allocation","kind":"row","restore":"rowDraftRestore","remove":"rowDraftDelete"},"daily-sales-ledger":{"key":"ogb-daily-sales-ledger-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"packing-checklist":{"key":"ogb-packing-checklist-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"returns-refunds":{"key":"ogb-returns-refunds-v1","kind":"ledger","restore":"draftRestore","remove":"draftDelete"},"product-ledger":{"key":"ogb-product-ledger-v1","kind":"product","restore":"rows","remove":"clear"},"profit-break-even":{"key":"ogb-profit-break-even-v1","kind":"profit","restore":"profitDraftRestore","remove":"profitDraftDelete"},"annual-expense-merge":{"key":"ogb-annual-expense-merge-2026-v1","kind":"expense","restore":"expenseDraftRestore","remove":"expenseDraftDelete"},"pricing-simulator":{"key":"ogb-form-draft-v1:pricing-simulator","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"inventory-reorder":{"key":"ogb-form-draft-v1:inventory-reorder","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"marketplace-profit-compare":{"key":"ogb-form-draft-v1:marketplace-profit-compare","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"cash-register-close":{"key":"ogb-form-draft-v1:cash-register-close","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"product-listing-prep":{"key":"ogb-form-draft-v1:product-listing-prep","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"list-cleaner":{"key":"ogb-form-draft-v1:list-cleaner","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"basic-statistics":{"key":"ogb-form-draft-v1:basic-statistics","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"correlation":{"key":"ogb-form-draft-v1:correlation","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete"},"csv-merge":{"key":"ogb-form-draft-v1:csv-merge","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete","settingsOnly":true},"csv-analyzer":{"key":"ogb-form-draft-v1:csv-analyzer","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete","settingsOnly":true},"order-line-aggregate":{"key":"ogb-form-draft-v1:order-line-aggregate","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete","settingsOnly":true},"order-payment-reconcile":{"key":"ogb-form-draft-v1:order-payment-reconcile","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete","settingsOnly":true},"pdf-split-rename":{"key":"ogb-form-draft-v1:pdf-split-rename","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete","settingsOnly":true},"image-batch":{"key":"ogb-form-draft-v1:image-batch","kind":"form","restore":"formDraftRestore","remove":"formDraftDelete","settingsOnly":true},"restaurant-menu-profit":{"key":"ogb-restaurant-menu-v1","kind":"restaurantMenu","restore":"restore","remove":"removeSaved"}};
const draftKinds={csv:"表入力・計算条件",grid:"表入力",tax:"税務計算条件",row:"明細・入力条件",ledger:"台帳・進捗",product:"商品台帳（自動保存）",profit:"計算条件",expense:"年間経費資料",form:"入力・計算条件",restaurantClose:"月次締め・確認資料",restaurantShift:"勤務・人件費",restaurantDaily:"営業日報",restaurantStock:"食材在庫・発注計画",recipeBook:"食材台帳・レシピ",restaurantMenu:"メニュー別採算"};
function draftMeta(raw,kind){
 if(raw===null)return null;
 try{
  if(typeof raw!=="string"||raw.length>6000000)throw Error("size");
  const x=JSON.parse(raw),obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v),array=Array.isArray;
  let valid=false,count=null;
  if(kind==="product"){valid=array(x)&&x.every(r=>array(r)&&r.length===6);if(valid&&x.length===0)return null;if(valid)count=x.length}
  else if(kind==="grid"){valid=obj(x)&&array(x.fields)&&array(x.data)&&x.data.every(r=>array(r)&&r.length===x.fields.length);if(valid)count=x.data.filter(r=>r.some(v=>v!=="")).length}
  else if(kind==="csv"){valid=obj(x)&&x.version===1&&array(x.labels)&&typeof x.data==="string"&&obj(x.settings)}
  else if(kind==="tax"){valid=obj(x)&&x.version===1&&x.year===2026&&obj(x.fields)}
  else if(kind==="row"){valid=obj(x)&&x.version===1&&obj(x.fields)&&array(x.rows);if(valid)count=x.rows.length}
  else if(kind==="ledger"){valid=obj(x)&&x.version===1&&array(x.items);if(valid)count=x.items.length}
  else if(kind==="profit"){valid=obj(x)&&x.version===1&&obj(x.fields)}
  else if(kind==="form"){valid=obj(x)&&x.version===1&&typeof x.tool==="string"&&obj(x.fields)}
  else if(kind==="restaurantClose"){valid=obj(x)&&x.version===1&&obj(x.values)&&obj(x.refs);if(valid)count=1}
  else if(kind==="restaurantShift"){valid=obj(x)&&x.version===1&&array(x.items)&&obj(x.monthly);if(valid)count=x.items.length}
  else if(kind==="restaurantDaily"){valid=obj(x)&&x.version===1&&array(x.reports);if(valid)count=x.reports.length}
  else if(kind==="restaurantStock"){valid=obj(x)&&x.version===1&&obj(x.stocks)&&obj(x.plans)&&(x.book===null||obj(x.book));if(valid)count=Object.keys(x.stocks).length}
  else if(kind==="recipeBook"){valid=obj(x)&&x.version===1&&array(x.ingredients)&&array(x.recipes);if(valid)count=x.recipes.length}
  else if(kind==="restaurantMenu"){valid=obj(x)&&x.version===1&&Number.isFinite(x.saved)&&x.saved<=Date.now()&&typeof x.period==="string"&&x.period.length<=80&&["plan","actual"].includes(x.mode)&&array(x.rows)&&x.rows.length<=200&&x.rows.every(r=>obj(r)&&typeof r.menu==="string"&&r.menu.length<=100&&["price","direct","qty"].every(k=>typeof r[k]==="string"&&r[k].length<=9&&/^\d*$/.test(r[k])));if(valid)count=x.rows.filter(r=>[r.menu,r.price,r.direct,r.qty].some(v=>v!=="")).length}
  else if(kind==="expense"){valid=obj(x)&&x.version===1&&x.year===2026&&array(x.sources);if(valid)count=x.sources.length}
  if(!valid)throw Error("format");
  const time=typeof x.savedAt==="string"&&Number.isFinite(Date.parse(x.savedAt))?Date.parse(x.savedAt):kind==="restaurantMenu"?x.saved:null;
  return {state:"saved",time,count};
 }catch{return {state:"check",time:null,count:null}}
}
function inspectDrafts(storage){const result=[];for(const [slug,info] of Object.entries(draftRegistry)){const m=draftMeta(storage.getItem(info.key),info.kind);if(m)result.push({slug,...m})}return result.sort((a,b)=>(b.time??-1)-(a.time??-1)||catalog[a.slug].localeCompare(catalog[b.slug],"ja"))}



const profileKey="ogb-business-profile-v1",profileKinds={"personal":"個人事業主","corporate":"法人","side":"会社員・副業"},profileIndustries={"restaurant":"飲食店・カフェ","online-selling":"ネット物販","small-shop":"小規模店舗","freelance":"フリーランス","side-job":"副業","other":"その他"};
function profileDate(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<"1901-01-01"||s>"9998-12-31")throw Error("日付を確認してください。");const d=new Date(s+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw Error("存在する日付を入力してください。");return s}
function profileMonth(y,m){return String(y).padStart(4,"0")+"-"+String(m).padStart(2,"0")}
function profileMonthEnd(y,m){return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)}
function cleanProfile(v){
 if(!v||v.version!==1||!Object.hasOwn(profileKinds,v.kind)||!Object.hasOwn(profileIndustries,v.industry)||typeof v.name!=="string"||v.name.length>100||/[\x00-\x1f\x7f]/.test(v.name)||v.name!==v.name.trim()||!["included","excluded"].includes(v.tax)||!Number.isInteger(v.closing)||v.closing<1||v.closing>12||typeof v.firstStart!=="string"||typeof v.reference!=="string")throw Error("事業者設定の形式を確認してください。");
 if(v.kind!=="corporate"&&(v.closing!==12||v.firstStart))throw Error("個人・副業は暦年集計です。");
 if(v.firstStart)profileDate(v.firstStart);if(v.reference)profileDate(v.reference);
 return {version:1,kind:v.kind,name:v.name,industry:v.industry,tax:v.tax,closing:v.closing,firstStart:v.firstStart,reference:v.reference}
}
function fiscalPeriod(profile,day){
 const p=cleanProfile(profile),d=profileDate(day),y=Number(d.slice(0,4)),m=Number(d.slice(5,7)),close=p.closing,ey=y+(m>close?1:0),sm=close%12+1,sy=ey-(close===12?0:1);
 let start=profileMonth(sy,sm)+"-01",end=profileMonthEnd(ey,close),first=false;
 if(p.firstStart){if(d<p.firstStart)throw Error("設立日より前のため事業年度がありません。");if(p.firstStart>=start&&p.firstStart<=end){start=p.firstStart;first=true}}
 return {start,end,first,startMonth:sm,closing:close,regular:start.endsWith("-01")&&start.slice(0,7)===profileMonth(sy,sm)}
}
function readProfile(storage){const raw=storage.getItem(profileKey);return raw===null?null:cleanProfile(JSON.parse(raw))}


const closeKey="ogb-fiscal-close-v1",closeChecks={sales:"売上・経費の記帳確認",stock:"期末棚卸・在庫の照合",receivable:"売掛金・未入金の確認",payable:"買掛金・未払いの確認",cash:"現金・預金の実残高確認",receipts:"領収書・請求書の確認",backup:"年度保管ファイルを端末外にも保存"};
function nextDay(day){const d=new Date(profileDate(day)+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+1);return profileDate(d.toISOString().slice(0,10))}
function closeAmount(v){if(typeof v!=="string"||v!==""&&(!/^(0|[1-9]\d{0,15})$/.test(v)||!Number.isSafeInteger(Number(v))))throw Error("残高は0以上の整数で入力してください。");return v}
function cleanClose(v){if(!v||v.version!==1||!Array.isArray(v.records)||v.records.length>30)throw Error("年度締めデータの形式を確認してください。");const ids=new Set();return {version:1,records:v.records.map(x=>{if(!x||profileDate(x.start)>profileDate(x.end)||!Array.isArray(x.done)||x.done.some(k=>!Object.hasOwn(closeChecks,k))||new Set(x.done).size!==x.done.length||typeof x.note!=="string"||x.note.length>500||typeof x.at!=="string"||!Number.isFinite(Date.parse(x.at)))throw Error("年度締めの記録を確認してください。");const id=x.start+"/"+x.end;if(ids.has(id))throw Error("年度締めの期間が重複しています。");ids.add(id);return {start:x.start,end:x.end,done:x.done.slice(),cash:closeAmount(x.cash),stock:closeAmount(x.stock),receivable:closeAmount(x.receivable),payable:closeAmount(x.payable),note:x.note,at:x.at}})}}
function readClose(storage){const raw=storage.getItem(closeKey);return raw===null?{version:1,records:[]}:cleanClose(JSON.parse(raw))}
function currentFiscal(){const p=readProfile(localStorage);if(!p)throw Error("事業者基本設定を先に登録してください。");return fiscalPeriod(p,p.reference||localWorkDay())}
function openingCash(storage,start){const found=readClose(storage).records.filter(x=>nextDay(x.end)===start&&x.done.includes("cash")&&x.cash!=="");if(found.length!==1)throw Error(found.length?"該当する期末残高が複数あります。年度締めを確認してください。":"前年度の確認済み現預金残高がありません。");return found[0]}
function exportCarryover(slug,guard,build){const target=byId(guard);if(!target)return;const box=node("div"),btn=button("ogbCarryoverExport","翌期繰越用CSVを保存"),status=node("p");box.style.cssText="margin:12px 0;padding:10px;border:1px solid #d8e4e9;border-radius:6px";status.id="ogbCarryoverExportStatus";status.setAttribute("role","status");box.append(node("p","年度締め：期末時点の確定明細を翌期用の別ファイルにします。元の明細は消去・変更しません。新しい作業用データにのみ読み込んでください。"),btn,status);target.after(box);const sync=()=>btn.disabled=target.disabled;new MutationObserver(sync).observe(target,{attributes:true,attributeFilter:["disabled"]});sync();btn.onclick=()=>{try{if(target.disabled)throw Error("先に正しい明細を集計してください。");const year=currentFiscal(),start=nextDay(year.end),rows=build(year,start);if(!Array.isArray(rows)||rows.length<2)throw Error("繰越対象の明細はありません。");if(!confirm(year.end+" 時点の確定残高であることを確認しましたか？ 翌期開始日 "+start+" 用に "+(rows.length-1)+"件をCSV保存します。実際の明細と二重登録しないようにしてください。"))return;const csv=rows.map(row=>row.map(x=>{let s=String(x);if(/^[=+@]/.test(s.trimStart())||/^-/.test(s.trimStart())&&!/^-?\d+$/.test(s.trimStart()))throw Error("CSVに安全に出力できない識別情報があります。元の資料を確認してください。");return '"'+s.replace(/"/g,'""')+'"'}).join(",")).join("\r\n"),blob=new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download=slug+"-carryover-"+start+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent="繰越用CSVを保存しました。元データは変更していません。"}catch(e){status.textContent=e.message}}}


const safetyKey="ogb-backup-safety-v1",safetyHash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,"0")).join("");
function safetyRead(){const raw=localStorage.getItem(safetyKey);if(raw===null)return {version:1,last:null,full:null};const x=JSON.parse(raw);if(!x||x.version!==1)throw Error("バックアップ履歴を確認できません。");for(const a of [x.last,x.full])if(a!==null&&(!a||typeof a.at!=="string"||!Number.isFinite(Date.parse(a.at))||typeof a.scope!=="string"||!["all",...Object.keys(backupScopes)].includes(a.scope)||typeof a.secure!=="boolean"||typeof a.complete!=="boolean"||typeof a.hash!=="string"||!/^[a-f0-9]{64}$/.test(a.hash)))throw Error("バックアップ履歴の形式を確認してください。");return {version:1,last:x.last,full:x.full}}
async function safetyFingerprint(data,receiptSignature){const value=JSON.parse(data.text);delete value.createdAt;return safetyHash(JSON.stringify([value,receiptSignature]))}
function safetyComplete(d){return !d.skipped.length&&!d.workspaceSkipped&&!d.settingsSkipped.length}

const backupLimit=12000000;
const backupScopes={"restaurant":{"label":"飲食店・カフェ","slugs":["restaurant-reservation-ledger","restaurant-shift-planner","restaurant-expiry-waste","restaurant-stock-planner","restaurant-daily-report","shop-sales-performance","restaurant-recipe-book","restaurant-monthly-close","cash-register-close","recipe-cost-calculator","bank-statement-reconcile","restaurant-price-history","restaurant-price-simulator","restaurant-menu-profit","product-ledger","restaurant-menu-abc","profit-break-even","daily-sales-ledger","sales-summary","restaurant-supplier-compare","inventory-movement","inventory-reorder","purchase-receiving","stocktake-reconcile","supplier-payment-reconcile","restaurant-hourly-performance","staff-cost-planner","shop-monthly-profit","restaurant-sales-target","expense-category-report","cash-flow-planner","annual-income-summary","invoice-maker","receivables-report","annual-expense-merge","tax-document-checklist"]},"online-selling":{"label":"ネット物販","slugs":["product-ledger","pricing-simulator","image-batch","inventory-movement","purchase-receiving","order-line-aggregate","order-payment-reconcile","packing-checklist","product-margin-report","bank-statement-reconcile","product-listing-prep","inventory-reorder","shipping-cost-report","marketplace-profit-compare","returns-refunds","channel-profit-report","annual-income-summary","income-tax-simulator","tax-reserve-planner","supplier-payment-reconcile","stocktake-reconcile","inventory-aging","inventory-turnover","profit-break-even","expense-category-report","receivables-report","cash-flow-planner","invoice-maker","annual-expense-merge","tax-document-checklist"]},"small-shop":{"label":"小規模店舗","slugs":["daily-sales-ledger","cash-register-close","shop-monthly-profit","cash-flow-planner","recipe-cost-calculator","inventory-movement","sales-summary","expense-category-report","bank-statement-reconcile","inventory-turnover","client-project-ledger","staff-cost-planner","shop-sales-performance","profit-break-even","csv-analyzer","csv-merge","inventory-reorder","image-batch","stocktake-reconcile","purchase-receiving","supplier-payment-reconcile","product-margin-report","inventory-aging","channel-profit-report","shipping-cost-report","invoice-maker","receivables-report","annual-income-summary","product-ledger","annual-expense-merge","tax-document-checklist"]},"freelance":{"label":"フリーランス","slugs":["tax-document-checklist","client-project-ledger","invoice-maker","project-profit-report","receivables-report","expense-category-report","cash-flow-planner","annual-income-summary","annual-expense-merge","tax-reserve-planner","bank-statement-reconcile","business-expense-allocation","income-tax-simulator","side-income-summary","tax-filing-check","withholding-tax-calculator","depreciation-calculator","resident-tax-simulator","consumption-tax-simulator"]},"side-job":{"label":"副業","slugs":["bank-statement-reconcile","tax-document-checklist","salary-slip-summary","side-tax-preparation","side-job-ledger","side-income-summary","tax-filing-check","income-tax-simulator","resident-tax-simulator","tax-reserve-planner","annual-income-summary","project-profit-report","expense-category-report","business-expense-allocation","depreciation-calculator","invoice-maker","receivables-report","withholding-tax-calculator","annual-expense-merge"]}};
const scopedSettings={restaurant:["business-profile","fiscal-close","restaurant-sales-source","pos-import","product-import","menu-import"],"online-selling":["business-profile","fiscal-close","product-import"],"small-shop":["business-profile","fiscal-close","pos-import","product-import","menu-import"],freelance:["business-profile","fiscal-close"],"side-job":["business-profile","fiscal-close"]};
function backupScope(id){if(id==="all")return null;if(!Object.hasOwn(backupScopes,id))throw Error("保存する業種を確認してください。");return new Set(backupScopes[id].slugs)}


const backupSettings={"fiscal-close":{key:closeKey,label:"年度締め・期末残高（全業種共通）"},"business-profile":{key:profileKey,label:"事業者基本設定・決算月"},"restaurant-sales-source":{key:"ogb-restaurant-dashboard-sales-v1",label:"飲食店ダッシュボードの売上参照元"},navigation:{key:navKey,label:"お気に入り・利用履歴設定"},"pos-import":{key:"ogb-pos-import-profiles-v1",label:"レジ・Excel売上の列対応",n:4,required:3},"product-import":{key:"ogb-master-import-profile-product-v1",label:"商品台帳の列対応",n:5,required:2},"menu-import":{key:"ogb-master-import-profile-menu-v1",label:"メニュー台帳の列対応",n:4,required:1}};
function settingIdentity(id,x){return JSON.stringify([id==="pos-import"?x.source:"",x.h])}
function cleanBackupSetting(id,v){
 if(!Object.hasOwn(backupSettings,id))throw Error("未対応の移行設定です。");
 if(id==="business-profile")return cleanProfile(v);
 if(id==="fiscal-close")return cleanClose(v);
 if(id==="restaurant-sales-source"){if(!v||v.version!==1||!["auto","daily","pos"].includes(v.source))throw Error("売上参照元設定を確認してください。");return {version:1,source:v.source}}
 if(id==="navigation"){if(!v||v.version!==1||!Array.isArray(v.favorites)||v.favorites.length>48||v.favorites.some(s=>!known(s))||new Set(v.favorites).size!==v.favorites.length||typeof v.historyEnabled!=="boolean")throw Error("お気に入り設定の形式を確認してください。");return {version:1,favorites:v.favorites.slice(),historyEnabled:v.historyEnabled}}
 const c=backupSettings[id],seen=new Set();if(!Array.isArray(v)||v.length>20)throw Error("列対応設定の形式を確認してください。");
 return v.map(x=>{if(!x||!Array.isArray(x.h)||x.h.length<2||x.h.length>200||x.h.some(h=>typeof h!=="string"||!h||h.length>200||/[\r\n\t]/.test(h))||!Array.isArray(x.idx)||x.idx.length!==c.n||x.idx.some((n,i)=>!Number.isInteger(n)||n<(i<c.required?0:-1)||n>=x.h.length)||new Set(x.idx.filter(n=>n>=0)).size!==x.idx.filter(n=>n>=0).length)throw Error("列対応の見出し・番号を確認してください。");const a={h:x.h.slice(),idx:x.idx.slice()};if(id==="pos-import"){if(!["air","smaregi","custom"].includes(x.source)||!["税込","税抜"].includes(x.tax)||!["客数","取引数"].includes(x.count))throw Error("売上取り込み設定を確認してください。");Object.assign(a,{source:x.source,tax:x.tax,count:x.count})}const k=settingIdentity(id,a);if(seen.has(k))throw Error("列対応設定が重複しています。");seen.add(k);return a})
}
function settingRaw(id,raw){if(raw===null)return null;if(typeof raw!=="string"||raw.length>2000000)throw Error("設定容量を確認してください。");return cleanBackupSetting(id,JSON.parse(raw))}
function settingHasData(id,v){return v!==null&&(["business-profile","restaurant-sales-source"].includes(id)?true:id==="navigation"?v.favorites.length>0||v.historyEnabled:id==="fiscal-close"?v.records.length>0:v.length>0)}
function planSetting(storage,id,value){const raw=storage.getItem(backupSettings[id].key),incoming=cleanBackupSetting(id,value),current=settingRaw(id,raw);
 if(["business-profile","restaurant-sales-source"].includes(id))return {raw,next:incoming,added:raw===null?1:0,skipped:raw===null?0:1,full:0,write:raw===null};
 if(id==="fiscal-close"){const old=current||{version:1,records:[]},ids=new Set(old.records.map(x=>x.start+"/"+x.end)),missing=incoming.records.filter(x=>!ids.has(x.start+"/"+x.end)),add=missing.slice(0,30-old.records.length);return {raw,next:{version:1,records:[...old.records,...add]},added:add.length,skipped:incoming.records.length-missing.length,full:missing.length-add.length,write:add.length>0}}
 if(id==="navigation"){const old=current||{version:1,favorites:[],historyEnabled:incoming.historyEnabled},missing=incoming.favorites.filter(s=>!old.favorites.includes(s)),add=missing.slice(0,48-old.favorites.length),next={version:1,favorites:[...old.favorites,...add],historyEnabled:old.historyEnabled,recent:raw===null?[]:sanitizeNav(JSON.parse(raw)).recent};return {raw,next,added:add.length,skipped:incoming.favorites.length-missing.length,full:missing.length-add.length,write:raw===null||add.length>0}}
 const old=current||[],ids=new Set(old.map(x=>settingIdentity(id,x))),missing=incoming.filter(x=>!ids.has(settingIdentity(id,x))),add=missing.slice(0,20-old.length);return {raw,next:[...old,...add],added:add.length,skipped:incoming.length-missing.length,full:missing.length-add.length,write:add.length>0}
}
function restoreSettings(storage,selected){return selected.map(x=>{try{const p=planSetting(storage,x.id,x.value);if(p.raw!==x.raw)throw Error("確認後に設定が変更されました。");if(p.write)storage.setItem(backupSettings[x.id].key,JSON.stringify(p.next));return {id:x.id,applied:p.write,added:p.added,skipped:p.skipped,full:p.full,failed:false}}catch{return {id:x.id,applied:false,added:0,skipped:0,full:0,failed:true}}})}

function validBackupRaw(slug,raw){
 if(!Object.hasOwn(draftRegistry,slug)||typeof raw!=="string")return false;
 const info=draftRegistry[slug],meta=draftMeta(raw,info.kind);
 if(!meta||meta.state!=="saved")return false;
 try{const x=JSON.parse(raw);return !["row","form"].includes(info.kind)||x.tool===slug}catch{return false}
}
function makeBackup(storage,scope="all",selected=null,includeWork=true,includeSettings=true){
 const allowed=backupScope(scope);
 const entries=[],skipped=[],settings=[],settingsSkipped=[];let workspace=null,workspaceSkipped=false;
 for(const [slug,info] of Object.entries(draftRegistry)){if(allowed&&!allowed.has(slug))continue;const raw=storage.getItem(info.key);if(raw===null||draftMeta(raw,info.kind)===null)continue;if(!validBackupRaw(slug,raw)){skipped.push(slug);continue}if(!selected||selected.includes(slug))entries.push({slug,raw})}
 if(includeWork)try{const saved=cleanWorkspace(parseWorkspace(storage.getItem(workKey)));if(allowed){saved.sets=saved.sets.filter(s=>s.steps.length&&s.steps.every(t=>allowed.has(t)));if(!saved.sets.some(s=>s.id===saved.active))saved.active=saved.sets[0]?.id||""}if(saved.sets.length)workspace=saved}catch{workspaceSkipped=true}
 if(includeSettings)for(const [id,c] of Object.entries(backupSettings)){if(allowed&&!scopedSettings[scope].includes(id))continue;try{const v=settingRaw(id,storage.getItem(c.key));if(settingHasData(id,v))settings.push({id,value:v})}catch{settingsSkipped.push(id)}}
 const data={format:"ogb-data-lab-backup",version:3,createdAt:new Date().toISOString(),entries,workspace,settings,...(allowed?{scope}:{})};
 const text=JSON.stringify(data);if(new TextEncoder().encode(text).length>backupLimit)throw Error("バックアップの容量が上限を超えています。各ツールのCSV・編集用ファイルをご利用ください。");
 return {text,entries,skipped,workspace,workspaceSkipped,settings,settingsSkipped};
}
function parseBackup(text,allowEmpty=false){
 if(typeof text!=="string"||new TextEncoder().encode(text).length>backupLimit)throw Error("バックアップファイルの容量が上限を超えています。");
 const data=JSON.parse(text.replace(/^\uFEFF/,""));
 if(!data||data.format!=="ogb-data-lab-backup"||![1,2,3].includes(data.version)||!Array.isArray(data.entries)||data.entries.length>Object.keys(draftRegistry).length)throw Error("Data Labのバックアップ形式と一致しません。");
 const seen=new Set(),entries=[];
 for(const e of data.entries){if(!e||typeof e.slug!=="string"||seen.has(e.slug)||!validBackupRaw(e.slug,e.raw))throw Error("未対応のツール、重複、または保存形式に問題があります。元の端末で確認してください。");seen.add(e.slug);entries.push({slug:e.slug,raw:e.raw,meta:draftMeta(e.raw,draftRegistry[e.slug].kind)})}
 let workspace=null;
 if(data.version>=2&&data.workspace!==null&&data.workspace!==undefined)workspace=cleanWorkspace(parseWorkspace(JSON.stringify(data.workspace)));
 const settings=[];if(data.version===3){if(!Array.isArray(data.settings)||data.settings.length>Object.keys(backupSettings).length)throw Error("移行設定の形式を確認してください。");const used=new Set();for(const s of data.settings){if(!s||typeof s.id!=="string"||used.has(s.id)||!Object.hasOwn(backupSettings,s.id))throw Error("移行設定が重複・未対応です。");used.add(s.id);const value=cleanBackupSetting(s.id,s.value);if(settingHasData(s.id,value))settings.push({id:s.id,value})}}
 if(!allowEmpty&&!entries.length&&!workspace?.sets.length&&!settings.length)throw Error("復元できるデータがありません。");
 if(data.scope!==undefined){const allowed=backupScope(data.scope);if(!allowed||entries.some(e=>!allowed.has(e.slug))||workspace?.sets.some(s=>!s.steps.length||s.steps.some(t=>!allowed.has(t)))||settings.some(s=>!scopedSettings[data.scope].includes(s.id)))throw Error("業種別の保存範囲と内容が一致しません。")}
 return {entries,workspace,settings,scope:data.scope||"all"};
}
function restoreMissing(storage,entries){
 const applied=[],skipped=[],failed=[];
 for(const e of entries){try{if(!validBackupRaw(e.slug,e.raw))throw Error("format");const key=draftRegistry[e.slug].key;if(storage.getItem(key)!==null){skipped.push(e.slug);continue}storage.setItem(key,e.raw);applied.push(e.slug)}catch{failed.push(e.slug)}}
 return {applied,skipped,failed};
}


const workKey="ogb-workspace-v1",workLimit=20;
const businessPresets=[{"id":"restaurant-pos-close","business":"restaurant","name":"毎日のPOS売上取り込み・閉店","description":"POSやExcelの日別売上を取り込み、必要に応じてレジ締めを確認します。日報との重複記録は避けてください。","steps":["shop-sales-performance","cash-register-close"]},{"id":"restaurant-menu-abc","business":"restaurant","name":"売れ筋・利益貢献メニューの分析","description":"採算データを引き継ぎ、販売構成を分析して価格改定を検討します。","steps":["restaurant-recipe-book","restaurant-menu-profit","restaurant-menu-abc","restaurant-price-simulator"]},{"id":"restaurant-target","business":"restaurant","name":"目標利益と必要客数の計画","description":"月次の費用・座席・客単価をもとに営業目標を逆算します。","steps":["shop-monthly-profit","restaurant-sales-target","restaurant-daily-report"]},{"id":"restaurant-hourly","business":"restaurant","name":"混雑・売上と人員配置の確認","description":"来店人数と勤務時間を引き継ぎ、時間帯別売上と人件費を比較します。","steps":["restaurant-reservation-ledger","restaurant-shift-planner","restaurant-hourly-performance"]},{"id":"restaurant-reservations","business":"restaurant","name":"予約と席稼働・売上分析","description":"予約予定と来店実績を確認し、営業日報へ参考客数を連携します。","steps":["restaurant-reservation-ledger","restaurant-daily-report","shop-sales-performance"]},{"id":"restaurant-waste","business":"restaurant","name":"食材期限・廃棄ロス削減","description":"ロット別の残量と廃棄を確認して発注計画を見直します。","steps":["restaurant-recipe-book","restaurant-expiry-waste","restaurant-stock-planner"]},{"id":"restaurant-supplier","business":"restaurant","name":"仕入先の見直し・原価削減","description":"食材の仕入条件を比較し、採用後の実際の価格を記録します。","steps":["restaurant-recipe-book","restaurant-supplier-compare","restaurant-price-history","restaurant-price-simulator","restaurant-menu-profit"]},{"id":"restaurant-price","business":"restaurant","name":"食材の値上がり・原価変動確認","description":"仕入価格履歴から全メニューの原価変動を確認します。","steps":["restaurant-recipe-book","restaurant-price-history","restaurant-price-simulator","restaurant-menu-profit"]},{"id":"restaurant-menu","business":"restaurant","name":"メニュー原価・採算比較","description":"レシピ原価から販売数別の採算を比較します。","steps":["restaurant-recipe-book","restaurant-menu-profit","profit-break-even"]},{"id":"restaurant-close","business":"restaurant","name":"毎日の売上・閉店","description":"営業日報を記録し、現金を確認します。","steps":["restaurant-daily-report","cash-register-close"]},{"id":"restaurant-stock","business":"restaurant","name":"食材仕入・在庫・棚卸","description":"食材・備品の在庫と仕入を管理します。","steps":["restaurant-recipe-book","restaurant-stock-planner","purchase-receiving","stocktake-reconcile","supplier-payment-reconcile"]},{"id":"restaurant-month","business":"restaurant","name":"月次利益・資金繰り","description":"月次売上、人件費、経費を集計し、利益と資金繰りを確認します。","steps":["restaurant-monthly-close","shop-monthly-profit","cash-flow-planner"]},{"id":"restaurant-staff","business":"restaurant","name":"シフト・人件費の月次管理","description":"営業日報と勤務実績を確認し、月次収支に反映します。","steps":["restaurant-daily-report","restaurant-shift-planner","shop-monthly-profit"]},{"id":"shop-monthly-profit","business":"small-shop","name":"月次収支・資金繰り確認","description":"売上、人件費、経費から月次収支を確認し、資金繰りを計画します。","steps":["daily-sales-ledger","sales-summary","staff-cost-planner","expense-category-report","shop-monthly-profit","cash-flow-planner"]},{"id":"shop-close","business":"small-shop","name":"毎日の売上・レジ締め","description":"日々の売上を記録し、営業終了時に現金を照合します。","steps":["daily-sales-ledger","cash-register-close"]},{"id":"shop-monthly","business":"small-shop","name":"月次売上・人件費の確認","description":"月次集計と店舗の売上分析から人件費を確認します。","steps":["daily-sales-ledger","sales-summary","shop-sales-performance","staff-cost-planner"]},{"id":"shop-cost","business":"small-shop","name":"メニュー原価・採算確認","description":"食材原価から販売価格と採算を確認します。","steps":["recipe-cost-calculator","profit-break-even"]},{"id":"shop-stock","business":"small-shop","name":"仕入・在庫・棚卸","description":"入出庫から発注点、仕入照合、棚卸を管理します。","steps":["product-ledger","inventory-movement","inventory-reorder","purchase-receiving","stocktake-reconcile","supplier-payment-reconcile"]},{"id":"seller-listing","business":"online-selling","name":"新商品の登録・出品準備","description":"商品名・SKU、台帳、画像、価格設定を整えます。","steps":["product-listing-prep","product-ledger","image-batch","marketplace-profit-compare","pricing-simulator"]},{"id":"seller-dispatch","business":"online-selling","name":"毎日の受注・決済・発送","description":"注文明細を集計し、決済と発送準備を確認します。","steps":["order-line-aggregate","order-payment-reconcile","packing-checklist"]},{"id":"seller-after","business":"online-selling","name":"返品・送料・販売利益の確認","description":"返品や配送コストを整理し、販売利益を確認します。","steps":["returns-refunds","shipping-cost-report","product-margin-report","channel-profit-report"]},{"id":"seller-stock","business":"online-selling","name":"仕入・在庫・発注管理","description":"商品台帳から入出庫、発注、入荷、棚卸を確認します。入荷照合後は直接引継ぎで入出庫に戻り、更新した在庫から滞留在庫を確認できます。","steps":["product-ledger","inventory-movement","inventory-reorder","purchase-receiving","stocktake-reconcile","inventory-aging","supplier-payment-reconcile"]},{"id":"free-invoice","business":"freelance","name":"請求書・入金・資金繰り","description":"案件別採算から請求明細を引き継ぎ、請求書・入金状況・資金予定を確認します。案件集計が不要なら工程を外せます。","steps":["project-profit-report","invoice-maker","receivables-report","cash-flow-planner"]},{"id":"free-project","business":"freelance","name":"案件ごとの採算確認","description":"案件の報酬・経費・作業時間を確認します。源泉徴収は必要な場合のみ確認します。","steps":["project-profit-report","withholding-tax-calculator"]},{"id":"free-tax","business":"freelance","name":"事業所得・年間経費・納税準備","description":"経費資料を整理し、年間所得と概算税額を確認します。","steps":["expense-category-report","business-expense-allocation","depreciation-calculator","annual-expense-merge","annual-income-summary","income-tax-simulator","resident-tax-simulator","tax-reserve-planner"]},{"id":"free-side","business":"freelance","name":"給与所得者の副業・申告準備","description":"副業を業務に係る雑所得として扱う場合の確認用です。事業所得とは区別します。","steps":["project-profit-report","side-income-summary","tax-filing-check"]},{"id":"side-record","business":"side-job","name":"副業の報酬・経費を整理","description":"案件単位の報酬と直接経費を確認します。雑所得・事業所得の区分は事前に確認します。","steps":["project-profit-report","expense-category-report"]},{"id":"side-misc-tax","business":"side-job","name":"雑所得の年間集計・申告準備","description":"給与所得と副業の雑所得を整理し、申告要否・税額を確認します。不要な工程は削除できます。","steps":["side-income-summary","tax-filing-check","income-tax-simulator","resident-tax-simulator","tax-reserve-planner"]},{"id":"side-business-tax","business":"side-job","name":"事業所得に該当する副業の申告準備","description":"事業の年間所得と給与の源泉徴収票を確定申告準備で合算し、税額・納税資金を確認します。","steps":["annual-expense-merge","annual-income-summary","salary-slip-summary","side-tax-preparation","income-tax-simulator","resident-tax-simulator","tax-reserve-planner"]},{"id":"side-annual","business":"side-job","name":"給与・副業の年間集計と申告準備","description":"副業台帳と源泉徴収票を整理し、申告条件と税額の目安を確認します。給与のみの場合など、不要な工程は外してください。","steps":["side-job-ledger","salary-slip-summary","side-tax-preparation","tax-filing-check","income-tax-simulator","resident-tax-simulator","tax-reserve-planner"]}];

const cycleNames={manual:"任意・繰り返しなし",daily:"日次",weekly:"週次（月曜始まり）",monthly:"月次",yearly:"年間（暦年）"},cycleHistoryLimit=24;
function localWorkDay(date=new Date()){return [String(date.getFullYear()).padStart(4,"0"),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-")}
function workDate(day){if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error("対象日が不正です。");const d=new Date(day+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==day)throw Error("対象日が不正です。");return d}
function cycleStart(kind,day){
 if(kind==="manual")return "";
 const d=workDate(day);
 if(kind==="weekly")d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
 else if(kind==="monthly")d.setUTCDate(1);
 else if(kind==="yearly")d.setUTCMonth(0,1);
 else if(kind!=="daily")throw Error("未対応の業務周期です。");
 return d.toISOString().slice(0,10)
}
function cycleLabel(kind,start){
 if(kind==="manual")return "任意の作業";
 if(kind==="daily")return start;
 if(kind==="monthly")return start.slice(0,7);
 if(kind==="yearly")return start.slice(0,4)+"年";
 const d=workDate(start);d.setUTCDate(d.getUTCDate()+6);return start+" ～ "+d.toISOString().slice(0,10);
}

const priorityNames={high:"高",normal:"通常",low:"低"},deadlineNames={overdue:"期限超過",today:"本日期限",soon:"7日以内",later:"8日以降",undated:"期限未設定",complete:"全工程完了",empty:"工程未登録"};
function validateWorkPlan(s){
 if(s.priority!==undefined&&!Object.hasOwn(priorityNames,s.priority))throw Error("優先度の保存形式を確認してください。");
 if(s.deadline!==undefined)workDate(s.deadline);
 for(const h of s.history||[])if(h.deadline!==undefined)workDate(h.deadline);
}
function setWorkPlan(s,priority,deadline){
 if(!Object.hasOwn(priorityNames,priority))throw Error("優先度を選択してください。");
 if(deadline)workDate(deadline);
 if(priority==="normal")delete s.priority;else s.priority=priority;
 if(deadline)s.deadline=deadline;else delete s.deadline;
}
function deadlineInfo(s,day=localWorkDay()){
 const priority=s.priority||"normal",deadline=s.deadline||"",remaining=deadline?(workDate(deadline)-workDate(day))/86400000:null;
 const state=!s.steps.length?"empty":s.done.length===s.steps.length?"complete":remaining===null?"undated":remaining<0?"overdue":remaining===0?"today":remaining<=7?"soon":"later";
 return {state,priority,deadline,remaining,label:deadlineNames[state]};
}
function orderedWork(sets,day=localWorkDay()){
 const order=["overdue","today","soon","later","undated","complete","empty"],priority=["high","normal","low"];
 return sets.map((set,i)=>({set,i,...deadlineInfo(set,day)})).sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||(a.deadline&&b.deadline?a.deadline.localeCompare(b.deadline):0)||priority.indexOf(a.priority)-priority.indexOf(b.priority)||a.i-b.i);
}

function checkCycle(s){
 if(s.cycle!==undefined){const x=s.cycle;if(!x||!Object.hasOwn(cycleNames,x.kind)||x.kind==="manual"||cycleStart(x.kind,x.start)!==x.start)throw Error("業務周期の保存形式を確認してください。")}
 if(s.history!==undefined){if(!Array.isArray(s.history)||s.history.length>cycleHistoryLimit)throw Error("業務履歴の保存形式を確認してください。");
 for(const h of s.history){if(!h||!Object.hasOwn(cycleNames,h.kind)||h.kind==="manual"||cycleStart(h.kind,h.start)!==h.start||!Number.isInteger(h.total)||h.total<0||h.total>48||!Number.isInteger(h.done)||h.done<0||h.done>h.total||typeof h.closedOn!=="string"||workDate(h.closedOn).toISOString().slice(0,10)!==h.closedOn||h.closedOn<h.start)throw Error("業務履歴の保存形式を確認してください。")}}
}
function cycleInfo(s,day=localWorkDay()){
 const kind=s.cycle?.kind||"manual",start=s.cycle?.start||"",current=cycleStart(kind,day);
 return {kind,start,current,label:cycleLabel(kind,start),currentLabel:cycleLabel(kind,current),older:!!start&&start<current,future:!!start&&start>current};
}
function configureCycle(s,kind,day){
 if(!Object.hasOwn(cycleNames,kind))throw Error("業務周期を選択してください。");
 if((s.cycle?.kind||"manual")===kind)return false;
 if(kind==="manual")delete s.cycle;
 else s.cycle={kind,start:cycleStart(kind,day)};
 return true;
}
function advanceCycle(s,day,allowPrune=false){
 const info=cycleInfo(s,day);if(!info.older)throw Error("現在の周期より後の対象期間になってから切り替えてください。");
 const history=s.history||[];if(history.length>=cycleHistoryLimit&&!allowPrune)throw Error("履歴の保存上限に達しています。");
 const record={kind:info.kind,start:info.start,total:s.steps.length,done:s.done.length,closedOn:day};if(s.deadline)record.deadline=s.deadline;delete s.deadline;
 s.history=[record,...history].slice(0,cycleHistoryLimit);s.cycle={kind:info.kind,start:info.current};s.done=[];return record;
}
function copyWorkSet(s){
 const x={id:s.id,name:s.name,steps:[...s.steps],done:[...s.done]};
 if(s.cycle)x.cycle={kind:s.cycle.kind,start:s.cycle.start};
 if(s.history)x.history=s.history.map(h=>({kind:h.kind,start:h.start,total:h.total,done:h.done,closedOn:h.closedOn,...(h.deadline?{deadline:h.deadline}:{})}));
 if(s.priority)x.priority=s.priority;if(s.deadline)x.deadline=s.deadline;
 return x;
}

function parseWorkspace(raw){
 if(raw===null)return {version:1,active:"",sets:[]};
 if(typeof raw!=="string"||raw.length>100000)throw Error("業務セットの保存形式を確認してください。");
 const x=JSON.parse(raw);if(!x||x.version!==1||!Array.isArray(x.sets)||x.sets.length>workLimit||typeof x.active!=="string")throw Error("業務セットの保存形式を確認してください。");
 const seen=new Set();
 for(const s of x.sets){
  if(!s||typeof s.id!=="string"||!/^w-[a-z0-9-]{1,70}$/.test(s.id)||seen.has(s.id)||typeof s.name!=="string"||!s.name.trim()||s.name.length>60||!Array.isArray(s.steps)||s.steps.length>48||s.steps.some(t=>!known(t))||new Set(s.steps).size!==s.steps.length||!Array.isArray(s.done)||new Set(s.done).size!==s.done.length||s.done.some(t=>!s.steps.includes(t)))throw Error("業務セットの保存内容を確認してください。");
  checkCycle(s);validateWorkPlan(s);seen.add(s.id);
 }
 if(x.active&&!seen.has(x.active))throw Error("選択中の業務セットが存在しません。");
 return x;
}
function workspaceNext(s){return s?.steps.find(t=>!s.done.includes(t))||""}
function workspaceMove(s,slug,delta){const i=s.steps.indexOf(slug),j=i+delta;if(i<0||![-1,1].includes(delta)||j<0||j>=s.steps.length)return false;[s.steps[i],s.steps[j]]=[s.steps[j],s.steps[i]];return true}


function cleanWorkspace(x){return {version:1,active:x.active,sets:x.sets.map(copyWorkSet)}}
function mergeWorkspace(current,incoming,selected){
 const next=cleanWorkspace(current),applied=[],skipped=[],full=[];
 for(const s of incoming.sets){if(!selected.includes(s.id))continue;if(next.sets.some(t=>t.id===s.id)){skipped.push(s.id);continue}if(next.sets.length>=workLimit){full.push(s.id);continue}next.sets.push(copyWorkSet(s));applied.push(s.id)}
 if(!current.sets.length&&applied.length)next.active=applied.includes(incoming.active)?incoming.active:applied[0];
 return {next,applied,skipped,full};
}
function restoreWorkspace(storage,incoming,selected){
 if(!incoming||!selected.length)return {applied:[],skipped:[],full:[],failed:[]};
 try{
 const raw=storage.getItem(workKey),current=parseWorkspace(raw),valid=cleanWorkspace(parseWorkspace(JSON.stringify(incoming))),result=mergeWorkspace(current,valid,selected);
 if(result.applied.length){if(storage.getItem(workKey)!==raw)throw Error("changed");const next=JSON.stringify(result.next);parseWorkspace(next);storage.setItem(workKey,next)}
 return {applied:result.applied,skipped:result.skipped,full:result.full,failed:[]};
 }catch{return {applied:[],skipped:[],full:[],failed:[...selected]}}
}
function workDraftInfo(slug,storage){
 const info=draftRegistry[slug];if(!info)return {state:"unsupported",label:"元CSVから集計"};
 try{const meta=draftMeta(storage.getItem(info.key),info.kind);if(!meta)return {state:"missing",label:"保存なし"};if(meta.state==="check")return {state:"check",label:"保存形式の確認が必要"};return {state:"saved",label:info.settingsOnly?"設定保存済み":"保存済み",time:meta.time,restore:info.restore}}catch{return {state:"check",label:"保存状況不明"}}
}
function workspaceSummary(set,storage){const details=set.steps.map(slug=>({slug,done:set.done.includes(slug),...workDraftInfo(slug,storage)}));return {total:details.length,done:set.done.length,saved:details.filter(d=>d.state==="saved").length,check:details.filter(d=>d.state==="check").length,next:workspaceNext(set),details}}


function buildBusinessSets(current,ids,stamp){
 const next=cleanWorkspace(current),added=[],existing=[],full=[];
 for(const id of [...new Set(ids)]){
  const p=businessPresets.find(t=>t.id===id);if(!p)throw Error("未対応の業務テンプレートです。");
  // Only exact, unmodified sets are considered already registered; renamed or reordered sets remain independent.
  const same=next.sets.find(s=>s.name===p.name&&JSON.stringify(s.steps)===JSON.stringify(p.steps));
  if(same){existing.push(same.id);continue}
  if(next.sets.length>=workLimit){full.push(id);continue}
  const base="w-"+stamp.toString(36)+"-"+p.id;let setId=base;
  for(let n=1;next.sets.some(s=>s.id===setId);n++)setId=base+"-"+n;
  next.sets.push({id:setId,name:p.name,steps:[...p.steps],done:[]});added.push(setId);
 }
 if(!next.active&&next.sets.length)next.active=added[0]||existing[0]||next.sets[0].id;
 return {next,added,existing,full};
}


const restaurantSetupOptions=[
 {id:"menu",label:"食材・メニューの原価と販売価格を管理する",preset:"restaurant-menu",cycle:"manual",default:true},
 {id:"stock",label:"仕入・在庫・棚卸を管理する",preset:"restaurant-stock",cycle:"weekly",default:false},
 {id:"waste",label:"食材の期限・廃棄を管理する",preset:"restaurant-waste",cycle:"daily",default:false},
 {id:"staff",label:"スタッフの勤務・人件費を管理する",preset:"restaurant-staff",cycle:"monthly",default:false},
 {id:"reservation",label:"予約・来店・席稼働を管理する",preset:"restaurant-reservations",cycle:"daily",default:false}
];
function restaurantSetupChoices(sales,optional){
 if(!["manual","pos"].includes(sales)||!Array.isArray(optional)||new Set(optional).size!==optional.length||optional.some(x=>!restaurantSetupOptions.some(o=>o.id===x)))throw Error("店舗の利用条件を確認してください。");
 const selected=[{preset:sales==="pos"?"restaurant-pos-close":"restaurant-close",cycle:"daily"},{preset:"restaurant-month",cycle:"monthly"},...restaurantSetupOptions.filter(x=>optional.includes(x.id)).map(x=>({preset:x.preset,cycle:x.cycle}))];
 // Avoid recommending redundant daily-report entry for POS users. The optional reservation and staffing workflows still use a daily report as a reference, not a requirement to re-enter sales.
 return selected;
}
function planRestaurantSetup(current,sales,optional,stamp,day){
 const selected=restaurantSetupChoices(sales,optional),result=buildBusinessSets(current,selected.map(x=>x.preset),stamp);
 for(const id of result.added){const s=result.next.sets.find(x=>x.id===id),match=selected.find(x=>businessPresets.find(p=>p.id===x.preset).name===s.name);if(match&&match.cycle!=="manual")configureCycle(s,match.cycle,day)}
 return {...result,selected}
}

function revealToolTarget(target,focus=false){if(!target)return false;for(let el=target.parentElement;el;el=el.parentElement)if(el.tagName==="DETAILS")el.open=true;target.scrollIntoView({block:"center"});if(focus&&!target.disabled&&typeof target.focus==="function")target.focus({preventScroll:true});return true}
function savedControlId(info){if(!info)return null;return {csv:"csvDraftSave",grid:"ogbGridAuto",tax:"taxDraftSave",row:"rowDraftSave",ledger:"draftSave",product:"rows",profit:"profitDraftSave",form:"formDraftSave",expense:"expenseDraftSave"}[info.kind]||null}
function renderNavigation(){
 const ctx=pageContext(location.pathname),main=document.querySelector("main");if(!ctx||!main||document.getElementById("ogbToolNavigation"))return;
 let available=true,state;function readState(){try{return sanitizeNav(JSON.parse(localStorage.getItem(navKey)||"null"))}catch(e){available=false;return sanitizeNav(null)}}
 state=readState();const saveState=next=>{if(!available)return false;try{localStorage.setItem(navKey,JSON.stringify(next));state=next;return true}catch(e){available=false;return false}};
 if(ctx.slug&&state.historyEnabled)saveState({...state,recent:[ctx.slug,...state.recent.filter(s=>s!==ctx.slug)].slice(0,8)});
 const panel=node("section");panel.id="ogbToolNavigation";panel.setAttribute("aria-label","Data Lab ツールナビ");panel.style.cssText="border:1px solid #d8e4e9;border-radius:10px;padding:12px 16px;margin:16px 0;background:#fff;color:#18313a;font:inherit;overflow-wrap:anywhere";
 const header=node("div");header.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px";const title=node("strong","Data Lab ツールナビ");header.append(title);
 const link=(slug,label)=>{const a=node("a",label||catalog[slug]);a.href=ctx.base+slug+"/";a.style.cssText="color:#075e78;text-decoration:underline";return a};
 const navLink=(href,label)=>{const a=node("a",label);a.href=ctx.base+href;a.style.cssText="color:#075e78;text-decoration:underline";return a};
 const b=(id,label)=>{const a=button(id,label);a.style.cssText="margin:0;padding:6px 10px;border:1px solid #9aadb4;border-radius:6px;background:#f5f8fa;color:#18313a;font:inherit;cursor:pointer";return a};
 const message=node("p");message.id="ogbNavStatus";message.setAttribute("role","status");message.style.cssText="margin:6px 0;font-size:.9em";const fav=b("ogbFavorite","☆ お気に入りに追加");if(ctx.slug)header.append(fav);if(!ctx.directory)header.append(navLink("#tool-directory","全ツール検索"),navLink("#ogbSavedData","保存済みデータ"),navLink("#backup-entry","一括バックアップ・端末移行"),navLink("#workspace-entry","マイ業務セット"),navLink("#business-profile-entry","事業者設定・決算月"),navLink("#fiscal-year-archive-entry","年度別保存・新年度の準備"),navLink("#fiscal-close-entry","年度締め・繰越"));panel.append(header);


 const profilePanel=node("section");profilePanel.id="business-profile-entry";profilePanel.style.cssText="border:1px solid #d8e4e9;border-radius:10px;padding:12px 16px;margin:16px 0;background:#fff;color:#18313a;font:inherit;overflow-wrap:anywhere";
 const profileDetails=node("details"),profileSummary=node("summary","事業者基本設定・決算月");profileSummary.style.cssText="cursor:pointer;font-weight:650";profileDetails.append(profileSummary);
 const profileStatus=node("p"),profilePeriod=node("p"),profileCurrent=node("p");profileStatus.id="ogbBusinessProfileStatus";profileStatus.setAttribute("role","status");profilePeriod.id="ogbBusinessPeriod";profilePeriod.setAttribute("aria-live","polite");profileCurrent.id="ogbBusinessProfileCurrent";
 const field=(id,title,el)=>{el.id=id;el.style.cssText="display:block;width:100%;max-width:380px;box-sizing:border-box;font:inherit;padding:6px";const label=node("label",title);label.htmlFor=id;label.style.cssText="display:block;margin:8px 0";label.append(el);profileDetails.append(label);return el};
 const sel=(id,title,options)=>{const el=node("select");for(const [v,label] of options){const o=node("option",label);o.value=v;el.append(o)}return field(id,title,el)};
 const defaultProfile=()=>({version:1,kind:"personal",name:"",industry:"other",tax:"included",closing:12,firstStart:"",reference:""});
 const kind=sel("ogbBusinessKind","事業形態",Object.entries(profileKinds)),profileName=field("ogbBusinessName","事業者名・屋号（任意）",node("input")),industry=sel("ogbBusinessIndustry","業種",Object.entries(profileIndustries)),closing=sel("ogbBusinessClosing","決算月",Array.from({length:12},(_,i)=>[String(i+1),(i+1)+"月"])),firstStart=field("ogbBusinessFirstStart","設立日（法人・任意、初年度の確認用）",node("input")),tax=sel("ogbBusinessTax","金額管理の基準", [["included","税込"],["excluded","税抜"]]),reference=field("ogbBusinessReference","確認する事業年度の基準日（空欄は今日）",node("input"));
 profileName.maxLength=100;firstStart.type=reference.type="date";firstStart.min=reference.min="1901-01-01";firstStart.max=reference.max="9998-12-31";
 let profileBaseline=null,profileReadable=true;
 const profileSave=b("ogbBusinessProfileSave","設定を保存"),profileReload=b("ogbBusinessProfileReload","保存済み設定を読み直す");
 function profileInput(){return cleanProfile({version:1,kind:kind.value,name:profileName.value.trim(),industry:industry.value,tax:tax.value,closing:Number(closing.value),firstStart:firstStart.value,reference:reference.value})}
 function profilePreview(){const corporate=kind.value==="corporate";closing.disabled=firstStart.disabled=!corporate;if(!corporate){closing.value="12";firstStart.value=""}try{const p=profileInput(),period=fiscalPeriod(p,p.reference||localWorkDay());profilePeriod.textContent="確認期間："+period.start+" ～ "+period.end+(period.first?"（設立初年度）":"");profileSave.disabled=!profileReadable}catch(e){profilePeriod.textContent=e.message;profileSave.disabled=true}}
 function loadProfile(){try{profileBaseline=localStorage.getItem(profileKey);const p=readProfile(localStorage)||defaultProfile();kind.value=p.kind;profileName.value=p.name;industry.value=p.industry;closing.value=String(p.closing);firstStart.value=p.firstStart;tax.value=p.tax;reference.value=p.reference;profileReadable=true;profileCurrent.textContent=profileBaseline===null?"事業者設定は未登録です。":"保存済み： "+profileKinds[p.kind]+(p.name?" ／ "+p.name:"")+" ／ 決算 "+p.closing+"月";profilePreview()}catch(e){profileReadable=false;profileSave.disabled=true;profileCurrent.textContent="保存済み設定を確認できません。既存データは変更しません。"+e.message}}
 for(const el of [kind,profileName,industry,closing,firstStart,tax,reference])el.addEventListener("input",profilePreview);
 profileSave.onclick=()=>{try{const p=profileInput();fiscalPeriod(p,p.reference||localWorkDay());if(localStorage.getItem(profileKey)!==profileBaseline)throw Error("別画面で設定が更新されました。読み直してください。");if(profileBaseline!==null&&!confirm("事業者設定を変更します。保存済み業務データの削除・金額変更は行いません。よろしいですか？"))return;localStorage.setItem(profileKey,JSON.stringify(p));loadProfile();profileStatus.textContent="事業者設定を保存しました。関連ツールで必要に応じて適用してください。";document.dispatchEvent(new Event("ogb:business-profile-changed"))}catch(e){profileStatus.textContent=e.message}};
 profileReload.onclick=()=>{loadProfile();profileStatus.textContent="保存状況を確認しました。"};
 profileDetails.append(profilePeriod,node("p","決算月の変更は今後の管理・集計の基準設定です。過去の取引や保存済みの金額を変更しません。過去に決算月を変更した場合の実際の期間は元資料で確認してください。個人向け確定申告ツールの対象年・税計算は変更しません。初年度の期間は確認用で、月次収支・資金繰りの12か月設定には自動適用しません。"),profileSave,profileReload,profileStatus);
 profilePanel.append(profileCurrent,profileDetails);if(ctx.directory){loadProfile();window.addEventListener("storage",e=>{if(e.key===profileKey||e.key===null)profileStatus.textContent="別画面の設定が更新された可能性があります。読み直してください。"});const openProfile=()=>{if(location.hash==="#business-profile-entry"){profileDetails.open=true;requestAnimationFrame(()=>profilePanel.scrollIntoView({block:"start"}))}};window.addEventListener("hashchange",openProfile);openProfile()}
 // Explicitly apply the shared period to management tools; never change saved input on page load.
 if(["shop-monthly-profit","cash-flow-planner"].includes(ctx.slug)){
  const target=byId(ctx.slug==="shop-monthly-profit"?"fiscalStart":"start");
  if(target){const box=node("div"),info=node("p"),apply=b("ogbApplyFiscalPeriod","事業者設定の期間を適用"),settingsLink=navLink("#business-profile-entry","事業者基本設定を開く");box.style.cssText="margin:10px 0;padding:8px;border:1px solid #d8e4e9;border-radius:6px";info.id="ogbFiscalPeriodInfo";info.setAttribute("role","status");box.append(info,apply,settingsLink);(target.closest("label")||target).after(box);
   function refreshFiscal(){try{const p=readProfile(localStorage);if(!p){info.textContent="事業者設定は未登録です。現在の入力はそのまま利用できます。";apply.disabled=true;return}const period=fiscalPeriod(p,p.reference||localWorkDay());info.textContent="事業者設定："+period.start+" ～ "+period.end+" ／ "+(p.tax==="included"?"税込":"税抜")+"（入力金額は自動換算しません）"+(!period.regular?"。設立初年度の短い期間は12か月集計に直接適用できません。":"");apply.disabled=!period.regular}catch(e){info.textContent=e.message;apply.disabled=true}}
   apply.onclick=()=>{try{const p=readProfile(localStorage);if(!p)throw Error("事業者設定を先に登録してください。");const period=fiscalPeriod(p,p.reference||localWorkDay());if(!period.regular)throw Error("設立初年度の短い期間は適用できません。");const value=ctx.slug==="shop-monthly-profit"?String(period.startMonth):period.start.slice(0,7);if(target.value!==value&&!confirm("集計・計画の期間設定を "+value+" に変更します。入力済みの明細・金額は変更しません。よろしいですか？"))return;const auto=byId("csvDraftAuto");if(auto?.checked){auto.checked=false;auto.dispatchEvent(new Event("change",{bubbles:true}))}target.value=value;target.dispatchEvent(new Event("input",{bubbles:true}));target.dispatchEvent(new Event("change",{bubbles:true}));info.textContent="期間設定を反映しました。明細と集計結果を確認し、必要に応じて保存してください。"}catch(e){info.textContent=e.message}};
   refreshFiscal();window.addEventListener("storage",e=>{if(e.key===profileKey||e.key===null)refreshFiscal()})
  }
 }

 const workPanel=node("section");workPanel.id="ogbWorkspace";workPanel.setAttribute("aria-label","マイ業務セット");workPanel.style.cssText="border:1px solid #d8e4e9;border-radius:10px;padding:12px 16px;margin:16px 0;background:#fff;color:#18313a;font:inherit;overflow-wrap:anywhere";
 const workTitle=node("h2","マイ業務セット・進捗管理");workTitle.style.cssText="font-size:1.15em;margin:0 0 6px";
 const workStatus=node("p");workStatus.id="ogbWorkStatus";workStatus.setAttribute("role","status");
 const workBody=node("div");workBody.id="ogbWorkBody";workPanel.append(workTitle,node("p","よく使うツールを作業順に登録できます。完了は自分でチェックしてください。ツールを開いたり計算しただけでは完了になりません。業務セットはこのブラウザに保存され、入力データとは独立しています。"),workBody,workStatus);
 let workRaw,workState=null;
 const workInput=(id,value="",placeholder="")=>{const x=node("input");x.id=id;x.type="text";x.maxLength=60;x.value=value;x.placeholder=placeholder;x.style.cssText="width:100%;max-width:420px;box-sizing:border-box;padding:6px;font:inherit";return x};
 const workSelect=(id,options,value)=>{const x=node("select");x.id=id;x.style.cssText="max-width:100%;padding:6px;font:inherit";for(const [v,label] of options){const o=node("option",label);o.value=v;x.append(o)}if(value!==undefined)x.value=value;return x};
 const workLabel=(text,input)=>{const label=node("label",text);label.htmlFor=input.id;label.style.cssText="display:block;margin:6px 0";label.append(input);return label};
 const workActions=(...children)=>{const row=node("div");row.style.cssText="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0";row.append(...children);return row};
 const getActive=()=>workState?.sets.find(s=>s.id===workState.active);
 function reloadWork(force=false){
  try{const latest=localStorage.getItem(workKey);if(!force&&latest===workRaw&&workState)return;workRaw=latest;workState=parseWorkspace(latest);drawWork();drawWorkCurrent();drawBusinessStart();drawQuickResume()}
  catch(e){workState=null;workBody.replaceChildren(node("p","業務セットを読み込めません。保存済みデータを保護するため変更しません。"));workStatus.textContent=e.message;drawWorkCurrent();drawBusinessStart();drawQuickResume()}
 }
 function changeWork(fn,success){
  try{
   const latest=localStorage.getItem(workKey);if(latest!==workRaw)throw Error("別画面で業務セットが更新されました。最新の状態を確認し、もう一度操作してください。");
   const next=parseWorkspace(latest);fn(next);const raw=JSON.stringify(next);parseWorkspace(raw);localStorage.setItem(workKey,raw);workRaw=raw;workState=next;workStatus.textContent=success;drawWork();drawWorkCurrent();drawBusinessStart();drawQuickResume();return true;
  }catch(e){workStatus.textContent=e.message;if(ctx.slug||ctx.business)message.textContent=e.message;reloadWork();return false}
 }
 let workFilter="all";
 function drawWork(){
  if(!ctx.directory||!workState)return;workBody.replaceChildren();
  const active=getActive(),choose=workSelect("ogbWorkSelect",[["","業務セットを選択"],...workState.sets.map(s=>[s.id,s.name])],workState.active);
  choose.addEventListener("change",()=>changeWork(x=>{x.active=choose.value},"使用する業務セットを変更しました。"));
  workBody.append(workLabel("使用中の業務セット",choose));

  const day=localWorkDay(),ordered=orderedWork(workState.sets,day),summary=node("p");summary.id="ogbWorkDeadlineSummary";
  const countState=k=>ordered.filter(x=>x.state===k).length;
  summary.textContent="期限超過 "+countState("overdue")+" 件 ／ 本日期限 "+countState("today")+" 件 ／ 7日以内 "+countState("soon")+" 件 ／ 全工程完了 "+countState("complete")+" 件";
  const filter=workSelect("ogbWorkDeadlineFilter",[["all","すべての業務"],["pending","未完了の業務"],["urgent","期限超過・本日期限"],["soon","7日以内（明日以降）"],["undated","期限未設定"],["complete","全工程完了"]],workFilter);
  filter.onchange=()=>{workFilter=filter.value;drawWork()};
  if(workState.sets.length)workBody.append(node("strong","期限・優先順位"),summary,workLabel("表示する業務",filter),node("p","未完了の業務は期限の近い順に表示し、同じ期限では優先度の高い順に表示します。期限は利用者が設定する作業期限で、法定期限を自動計算するものではありません。"));

  const dashboard=node("div");dashboard.id="ogbWorkDashboard";dashboard.style.cssText="margin:10px 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:8px";
  for(const entry of ordered){if(workFilter!=="all"&&!(workFilter==="pending"&&!['complete','empty'].includes(entry.state)||workFilter==="urgent"&&['overdue','today'].includes(entry.state)||workFilter===entry.state))continue;const set=entry.set,data=workspaceSummary(set,localStorage),tile=node("div");tile.style.cssText="border:1px solid #d8e4e9;border-radius:8px;padding:10px;min-width:0";tile.dataset.workSet=set.id;
   const title=node("strong",set.name+(set.id===workState.active?"（使用中）":"")),meter=node("progress");meter.max=Math.max(1,data.total);meter.value=data.done;meter.setAttribute("aria-label",set.name+"の進捗");meter.style.width="100%";
   const info=node("p","完了 "+data.done+" / "+data.total+" 工程 ／ 保存済み "+data.saved+" 種類"+(data.check?" ／ 保存確認 "+data.check+" 種類":""));info.style.cssText="margin:4px 0;font-size:.9em";
   const select=b("ogbWorkActivate-"+set.id,set.id===workState.active?"使用中":"この業務を選択");select.disabled=set.id===workState.active;select.onclick=()=>changeWork(x=>{x.active=set.id},"使用する業務セットを変更しました。");
   const nextText=node("p",data.next?"次："+catalog[data.next]:data.total?"全工程完了":"工程未登録");nextText.style.cssText="margin:4px 0;font-size:.9em";
   const ci=cycleInfo(set),cycleText=node("p",ci.kind==="manual"?"任意の作業":cycleNames[ci.kind]+" ／ "+ci.label+(ci.older?"（新しい対象期間あり）":ci.future?"（現在日より先の期間）":""));cycleText.style.cssText="margin:4px 0;font-size:.9em;color:"+(ci.older||ci.future?"#9a3412":"#435963");
   const deadlineText=node("p",entry.label+" ／ "+(entry.deadline?"期限 "+entry.deadline+" ／ ":"")+"優先度："+priorityNames[entry.priority]);deadlineText.dataset.workDeadline=set.id;deadlineText.style.cssText="margin:4px 0;font-size:.9em;color:"+(['overdue','today'].includes(entry.state)?"#9a3412":"#435963");
   tile.append(title,cycleText,deadlineText,meter,info,nextText,select);dashboard.append(tile);
  }
  if(workState.sets.length&&!dashboard.children.length)dashboard.append(node("p","該当する業務はありません。"));
  if(workState.sets.length)workBody.append(dashboard,node("p","保存状況はツール共通です。業務セットごとに別の台帳が作られるわけではありません。保存済みでも、当該業務の工程が完了したとは限りません。"));
  const create=node("details");create.id="ogbWorkCreatePanel";create.open=!workState.sets.length;
  create.append(node("summary","業務セットを新規作成"));
  const template=workSelect("ogbWorkTemplate",[["","空のセットから作成"],...workflows.map(w=>[w.id,w.name])],"");
  const newName=workInput("ogbWorkName","","例：毎日の店舗業務");
  template.addEventListener("change",()=>{const w=workflows.find(w=>w.id===template.value);if(w)newName.value=w.name});
  const createButton=b("ogbWorkCreate","セットを作成");createButton.disabled=workState.sets.length>=workLimit;
  createButton.onclick=()=>{const name=newName.value.trim(),w=workflows.find(w=>w.id===template.value);if(!name){workStatus.textContent="業務セット名を入力してください。";return}changeWork(x=>{if(x.sets.length>=workLimit)throw Error("業務セットは20件までです。");let id="w-"+Date.now().toString(36);for(let n=1;x.sets.some(s=>s.id===id);n++)id="w-"+Date.now().toString(36)+"-"+n;x.sets.push({id,name,steps:w?[...w.steps]:[],done:[]});x.active=id},"業務セットを作成しました。")};
  create.append(workLabel("業務テンプレート",template),workLabel("セット名",newName),createButton,node("p","登録できる業務セットは20件までです。テンプレートは作成後に自由に編集できます。"));workBody.append(create);
  if(!active){workBody.append(node("p","業務セットを作成するか選択してください。"));return}
  const box=node("div");box.style.cssText="margin-top:14px;border-top:1px solid #d8e4e9;padding-top:10px";
  const name=workInput("ogbWorkRename",active.name),rename=b("ogbWorkRenameApply","名前を変更");
  const apply=(fn,msg)=>changeWork(x=>{const s=x.sets.find(t=>t.id===active.id);if(!s)throw Error("業務セットが変更されています。");fn(s,x)},msg);
  rename.onclick=()=>{const v=name.value.trim();if(!v){workStatus.textContent="セット名を入力してください。";return}apply(s=>s.name=v,"名前を変更しました。")};
  box.append(workActions(workLabel("セット名",name),rename));

  const ci=cycleInfo(active),cyclePanel=node("div");cyclePanel.id="ogbWorkCycle";cyclePanel.style.cssText="border:1px solid #d8e4e9;border-radius:8px;padding:10px;margin:10px 0";
  const cycleSelect=workSelect("ogbWorkCycleKind",Object.entries(cycleNames),ci.kind),cycleApply=b("ogbWorkCycleApply","業務周期を設定");
  cycleApply.onclick=()=>{const kind=cycleSelect.value;if(kind===ci.kind)return;
   if(active.done.length&&!confirm("現在の完了チェックを保持したまま、"+cycleNames[kind]+"に変更します。対象期間が正しいか確認してください。過去の履歴は残ります。"))return;
   apply(s=>configureCycle(s,kind,localWorkDay()),"業務周期を設定しました。")};
  cyclePanel.append(node("strong","繰り返し業務の対象期間"),workActions(workLabel("業務周期",cycleSelect),cycleApply));
  const period=node("p",ci.kind==="manual"?"対象期間は設定されていません。":"作業対象："+ci.label+" ／ 現在："+ci.currentLabel);period.id="ogbWorkPeriod";cyclePanel.append(period);
  if(ci.kind!=="manual"){
   const advance=b("ogbWorkAdvance","現在の対象期間へ切り替える");advance.disabled=!ci.older;
   if(ci.older)cyclePanel.append(node("p","新しい対象期間になっています。切り替えるまでは前の対象期間の完了チェックを保持します。必要ならこの画面で前の期間のチェックを修正できます。"));
   else if(ci.future)cyclePanel.append(node("p","保存された対象期間は現在日より先です。端末の日付を確認してください。"));
   advance.onclick=()=>{const day=localWorkDay(),now=cycleInfo(active,day);if(!now.older){workStatus.textContent="対象期間を確認してください。";return}
    const prune=(active.history||[]).length>=cycleHistoryLimit;
    if(!confirm(now.label+" の進捗 "+active.done.length+" / "+active.steps.length+" を履歴に残し、"+now.currentLabel+" の作業を開始します。完了チェックを初期化します。" +(active.deadline?"前の期限も履歴に残し、新しい期限は未設定にします。":"")+"ツールの入力・台帳は変更しません。"+(prune?" 履歴上限のため最も古い1件を削除します。":"")))return;
    apply(s=>advanceCycle(s,day,prune),"前の対象期間を履歴に保存し、新しい期間を開始しました。")};
   cyclePanel.append(advance,node("p","期間切替は手動です。途中の未完了工程も含めて記録します。週は月曜始まり、年間は暦年です。端末の日付で判定し、飛ばした期間は自動記録しません。"));
  }
  const histories=active.history||[];
  if(histories.length){const details=node("details");details.id="ogbWorkCycleHistory";details.append(node("summary","過去の業務進捗（"+histories.length+"件）"));
   for(const h of histories){const line=node("p",cycleNames[h.kind]+" "+cycleLabel(h.kind,h.start)+" ／ 完了 "+h.done+" / "+h.total+" 工程 ／ 切替日 "+h.closedOn+(h.deadline?" ／ 当時の期限 "+h.deadline:""));line.style.cssText="border-top:1px solid #e1e9ec;margin:4px 0;padding:5px 0";details.append(line)}
   details.append(node("p","履歴は最大24件の進捗件数・対象期間・設定期限の記録です。過去の入力・台帳・工程別のチェック内容は保存しません。"));cyclePanel.append(details)}
  box.append(cyclePanel);

  const plan=node("div");plan.id="ogbWorkPlan";plan.style.cssText="border:1px solid #d8e4e9;border-radius:8px;padding:10px;margin:10px 0";
  const due=node("input");due.id="ogbWorkDeadline";due.type="date";due.value=active.deadline||"";due.style.cssText="max-width:100%;padding:6px;font:inherit";
  const priority=workSelect("ogbWorkPriority",Object.entries(priorityNames),active.priority||"normal"),planApply=b("ogbWorkPlanApply","期限・優先度を保存"),planClear=b("ogbWorkDeadlineClear","期限を解除");
  const di=deadlineInfo(active),status=node("p",di.label+(di.deadline?" ／ "+di.deadline:"")+" ／ 優先度："+priorityNames[di.priority]);status.id="ogbWorkPlanStatus";
  planApply.onclick=()=>{if(due.validity&&!due.validity.valid){workStatus.textContent="有効な日付を指定してください。";return}apply(s=>setWorkPlan(s,priority.value,due.value),"期限・優先度を保存しました。")};
  planClear.disabled=!active.deadline;planClear.onclick=()=>{if(confirm("この業務の期限を解除しますか？ 完了チェックは変更しません。"))apply(s=>setWorkPlan(s,s.priority||"normal",""),"期限を解除しました。")};
  plan.append(node("strong","業務の期限・優先度"),workActions(workLabel("作業期限（任意）",due),workLabel("優先度",priority)),workActions(planApply,planClear),status,node("p","期限は現在の業務に対する手動設定です。繰り返し業務の期間を切り替えると前の期限を履歴に残し、新しい期限は未設定になります。優先度は保持します。"));box.append(plan);


  const progress=node("p","完了 "+active.done.length+" / "+active.steps.length+" 工程");progress.id="ogbWorkProgress";
  const meter=node("progress");meter.max=Math.max(1,active.steps.length);meter.value=active.done.length;meter.setAttribute("aria-label","業務進捗");meter.style.cssText="width:100%;max-width:420px";box.append(progress,meter);
  const next=workspaceNext(active);if(next){const a=link(next,"次の未完了工程を開く： "+catalog[next]);a.id="ogbWorkNext";box.append(workActions(a))}else if(active.steps.length)box.append(node("p","すべての工程を完了しました。次回の作業では進捗をリセットできます。"));
  const steps=node("div");steps.id="ogbWorkSteps";const detailBySlug=new Map(workspaceSummary(active,localStorage).details.map(d=>[d.slug,d]));
  active.steps.forEach((slug,i)=>{
   const row=node("div");row.style.cssText="border-top:1px solid #e1e9ec;padding:8px 0;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center";
   const check=node("input");check.type="checkbox";check.id="ogbWorkDone-"+slug;check.checked=active.done.includes(slug);check.style.width="auto";check.setAttribute("aria-label",catalog[slug]+"を完了にする");check.onchange=()=>apply(s=>{s.done=check.checked?[...new Set([...s.done,slug])]:s.done.filter(t=>t!==slug)},"進捗を更新しました。");
   const a=link(slug,(i+1)+". "+catalog[slug]);a.style.flex="1 1 180px";
   const up=b("ogbWorkUp-"+slug,"↑"),down=b("ogbWorkDown-"+slug,"↓"),remove=b("ogbWorkRemove-"+slug,"外す");up.disabled=i===0;down.disabled=i===active.steps.length-1;up.setAttribute("aria-label",catalog[slug]+"を上へ");down.setAttribute("aria-label",catalog[slug]+"を下へ");remove.setAttribute("aria-label",catalog[slug]+"をセットから外す");
   up.onclick=()=>apply(s=>workspaceMove(s,slug,-1),"工程の順番を変更しました。");down.onclick=()=>apply(s=>workspaceMove(s,slug,1),"工程の順番を変更しました。");
   remove.onclick=()=>{if(!confirm(catalog[slug]+"をこの業務セットから外しますか？ ツールの保存済みデータは残ります。"))return;apply(s=>{s.steps=s.steps.filter(t=>t!==slug);s.done=s.done.filter(t=>t!==slug)},"工程を外しました。")};
   const info=detailBySlug.get(slug),meta=node("span",info.label);meta.dataset.workDraft=slug;meta.style.cssText="font-size:.85em;color:"+(info.state==="check"?"#9a3412":"#435963");
   row.append(check,a,meta);if(info.state==="saved"){const resume=link(slug,"復元・管理へ");resume.href=ctx.base+slug+"/#"+info.restore;resume.dataset.workRestore=slug;row.append(resume)}row.append(up,down,remove);steps.append(row);
  });box.append(steps);
  const add=workSelect("ogbWorkAddTool",[["","追加するツールを選択"],...Object.entries(catalog).filter(([s])=>!active.steps.includes(s)).map(([s,n])=>[s,n])],"");
  const addButton=b("ogbWorkAdd","工程を追加");addButton.disabled=active.steps.length===48;
  addButton.onclick=()=>{if(!known(add.value)){workStatus.textContent="追加するツールを選択してください。";return}apply(s=>{if(!s.steps.includes(add.value))s.steps.push(add.value)},"工程を追加しました。")};
  const reset=b("ogbWorkReset","次回用に進捗をリセット"),del=b("ogbWorkDelete","業務セットを削除"),copy=b("ogbWorkDuplicate","このセットを複製");copy.disabled=workState.sets.length>=workLimit;reset.disabled=!active.done.length||ci.kind!=="manual";if(ci.kind!=="manual")reset.title="繰り返し業務では対象期間の切替を使用してください。";
  reset.onclick=()=>{if(confirm("完了チェックだけを解除しますか？ 保存済みデータ・工程は残ります。"))apply(s=>s.done=[],"完了チェックをリセットしました。")};
  del.onclick=()=>{if(confirm(active.name+"を削除しますか？ 各ツールの保存済みデータは残ります。"))apply((s,x)=>{x.sets=x.sets.filter(t=>t.id!==s.id);x.active=x.sets[0]?.id||""},"業務セットを削除しました。")};
  copy.onclick=()=>{if(!confirm("工程・順番・周期・優先度を複製します。新しいセットの進捗は未完了、期限は未設定になります。"))return;apply((s,x)=>{if(x.sets.length>=workLimit)throw Error("業務セットは20件までです。");const base="w-"+Date.now().toString(36);let id=base;for(let n=1;x.sets.some(t=>t.id===id);n++)id=base+"-"+n;const duplicate={id,name:s.name.slice(0,55)+"（複製）",steps:[...s.steps],done:[]};if(s.cycle)duplicate.cycle={kind:s.cycle.kind,start:cycleStart(s.cycle.kind,localWorkDay())};if(s.priority)duplicate.priority=s.priority;x.sets.push(duplicate);x.active=id},"業務セットを複製しました。")};
  box.append(workActions(workLabel("追加する工程",add),addButton),workActions(reset,copy,del),node("p","工程リンクは画面移動のみです。データの直接引継ぎには各ツールの引継ぎボタンを使ってください。作業の完了前に必要なデータを保存してください。"));workBody.append(box);
 }
 let workHandoffObserver=null;
 function drawWorkCurrent(){
  workHandoffObserver?.disconnect();workHandoffObserver=null;
  const old=document.getElementById("ogbCurrentWork");if(old)old.remove();if(!ctx.slug)return;
  const s=getActive();if(!s||!s.steps.includes(ctx.slug))return;
  const row=node("div");row.id="ogbCurrentWork";row.style.cssText="border-top:1px solid #d8e4e9;margin:8px 0;padding-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center";
  const ci=cycleInfo(s),label=node("span",s.name+" ／ "+(ci.kind==="manual"?"":ci.label+" ／ ")+(s.steps.indexOf(ctx.slug)+1)+"番目の工程 ／ 完了 "+s.done.length+" / "+s.steps.length);
  const done=s.done.includes(ctx.slug),mark=b("ogbWorkMark",done?"未完了に戻す":"この工程を完了にする");mark.setAttribute("aria-pressed",String(done));
  mark.onclick=()=>{if(!done&&!confirm("必要な入力・結果を保存しましたか？ この工程の完了チェックを付けます。"))return;if(changeWork(x=>{const t=x.sets.find(t=>t.id===s.id);if(!t||x.active!==s.id||!t.steps.includes(ctx.slug))throw Error("業務セットが変更されました。");t.done=done?t.done.filter(t=>t!==ctx.slug):[...new Set([...t.done,ctx.slug])]},"進捗を更新しました。"))message.textContent="業務の進捗を更新しました。"};
  row.append(label,mark);const di=deadlineInfo(s);if(di.deadline||s.priority)row.append(node("span",di.label+(di.deadline?" ／ 期限 "+di.deadline:"")+" ／ 優先度："+priorityNames[di.priority]));if(ci.older||ci.future){row.append(node("span",ci.older?"新しい対象期間があります。切替前の期間を表示しています。":"対象期間が現在日より先です。"));mark.disabled=true}
  const next=workspaceNext(s);if(next&&next!==ctx.slug&&!ci.older&&!ci.future)row.append(link(next,"次の未完了工程へ（画面移動）"));
  const following=s.steps[s.steps.indexOf(ctx.slug)+1],target=following&&activeConfig?.slug===ctx.slug&&(activeConfig.out||[]).some(([dest])=>dest===following)?byId("handoff-"+following):null;
  if(following&&!ci.older&&!ci.future&&!s.done.includes(following)){
   if(target){const direct=b("ogbWorkHandoff","次工程へデータを引き継ぐ："+catalog[following]),note=node("span");note.style.fontSize=".85em";note.id="ogbWorkHandoffNote";
    const update=()=>{direct.disabled=target.disabled;note.textContent=target.disabled?"先に有効な計算結果・明細を用意してください。":"データを渡して移動します。完了チェックは自動で付きません。"};update();workHandoffObserver=new MutationObserver(update);workHandoffObserver.observe(target,{attributes:true,attributeFilter:["disabled"]});
    direct.onclick=()=>{const current=getActive();if(localStorage.getItem(workKey)!==workRaw||!current||current.id!==s.id||current.steps[current.steps.indexOf(ctx.slug)+1]!==following){reloadWork(true);message.textContent="業務セットが更新されました。確認して再操作してください。";return}if(target.disabled)return;revealToolTarget(target,true);target.click()};row.append(direct,note)
   }else{const manual=link(following,"次工程を開く（画面移動）："+catalog[following]);manual.id="ogbWorkManualNext";row.append(manual,node("span","必要な資料・入力値は別途確認してください。"))}
  }
  row.append(navLink("#workspace-entry","業務セットへ戻る"));panel.append(row);
 }


 const quickResume=node("section");quickResume.id="ogbQuickResume";quickResume.style.cssText="border:1px solid #d8e4e9;border-radius:10px;padding:12px 16px;margin:12px 0;background:#fff;color:#18313a;font:inherit";
 function drawQuickResume(){
  quickResume.replaceChildren();if(!ctx.directory)return;const title=node("h2","前回の作業を再開");title.style.cssText="font-size:1.15em;margin:0 0 6px";quickResume.append(title);
  const active=getActive();
  if(active){const data=workspaceSummary(active,localStorage),ci=cycleInfo(active);quickResume.append(node("strong",active.name),node("p","完了 "+data.done+" / "+data.total+" 工程 ／ 保存済み "+data.saved+" 種類"));if(ci.kind!=="manual")quickResume.append(node("p",cycleNames[ci.kind]+" ／ "+ci.label));
   if(ci.older||ci.future){quickResume.append(node("p",ci.older?"新しい対象期間があります："+ci.currentLabel+"。前回の進捗を保持しています。業務ダッシュボードで切り替えてください。":"対象期間が現在日より先です。端末の日付を確認してください。"));const a=navLink("#ogbWorkCycle","対象期間を確認・切替");a.id="ogbQuickCycle";quickResume.append(a)}else if(data.next){const next=link(data.next,"次の未完了工程を開く："+catalog[data.next]);next.id="ogbQuickNext";const draft=data.details.find(d=>d.slug===data.next);const actions=workActions(next);if(draft?.state==="saved"){const restore=link(data.next,"保存内容を確認・復元");restore.href=ctx.base+data.next+"/#"+draft.restore;actions.append(restore)}quickResume.append(actions)}
   else quickResume.append(node("p",data.total?(ci.kind==="manual"?"全工程完了。業務セットで次回用の進捗をリセットできます。":"この対象期間は全工程完了です。"):"工程未登録。業務セットで工程を追加してください。"));
   quickResume.append(navLink("#workspace-entry","業務ダッシュボードを開く"));
  }else{quickResume.append(node("p","使用中の業務セットはありません。業種別ページで仕事を選ぶか、マイ業務セットを作成してください。"));const row=workActions(...Object.entries(businessNames).map(([s,n])=>navLink("business/"+s+"/#business-start-entry",n)),navLink("#workspace-entry","自由に作成"));quickResume.append(row)}

  if(workState?.sets.length){
   const urgent=orderedWork(workState.sets).filter(x=>["overdue","today","soon"].includes(x.state));
   if(urgent.length){const area=node("div");area.id="ogbQuickUrgent";area.style.cssText="border-top:1px solid #d8e4e9;margin-top:12px;padding-top:8px";
    area.append(node("strong","期限の近い未完了業務（"+urgent.length+"件）"));
    for(const item of urgent.slice(0,3)){const row=workActions(node("span",item.label+" ／ "+item.deadline+" ／ "+item.set.name)),open=b("ogbQuickUrgent-"+item.set.id,"業務を確認");open.onclick=()=>{if(changeWork(x=>{x.active=item.set.id},"使用する業務セットを変更しました。")){workFilter="all";drawWork();document.getElementById("ogbWorkPlan")?.scrollIntoView({block:"center"})}};row.append(open);area.append(row)}
    area.append(navLink("#workspace-entry","すべての業務・期限を確認"));quickResume.append(area);
   }
  }

 }
 const businessStart=node("section");businessStart.id="ogbBusinessStart";businessStart.style.cssText="border:1px solid #d8e4e9;border-radius:10px;padding:12px 16px;margin:12px 0;background:#fff;color:#18313a;font:inherit;overflow-wrap:anywhere";
 const businessStatus=node("p");businessStatus.id="ogbBusinessStatus";businessStatus.setAttribute("role","status");
 const businessSelection=new Set();
 function drawBusinessStart(){
  if(!ctx.business)return;businessStart.replaceChildren();const title=node("h2","よく行う仕事を登録して始める");title.style.cssText="font-size:1.2em;margin:0 0 8px";businessStart.append(title,node("p","必要な仕事だけを選んで、マイ業務セットに登録できます。登録後に工程・名前・順番を変更できます。入力や計算結果は自動共有されません。"));
  if(!workState){businessStart.append(node("p","業務セットを確認できません。保存データを保護するため登録を停止しています。"),businessStatus);return}
  const groups=businessPresets.filter(p=>p.business===ctx.business),grid=node("div");grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:8px";
  const add=b("ogbBusinessCreate","選択した仕事を登録"),count=node("p");count.id="ogbBusinessCount";const remaining=workLimit-workState.sets.length;
  function update(){count.textContent="選択 "+businessSelection.size+" 件 ／ 残り登録可能 "+remaining+" 件";add.disabled=!businessSelection.size||businessSelection.size>remaining;if(businessSelection.size>remaining)count.textContent+="（上限を超えています）"}
  for(const p of groups){const same=workState.sets.find(s=>s.name===p.name&&JSON.stringify(s.steps)===JSON.stringify(p.steps)),tile=node("div");tile.style.cssText="border:1px solid #d8e4e9;border-radius:8px;padding:10px";
   const check=node("input");check.type="checkbox";check.id="ogbBusinessChoice-"+p.id;check.style.width="auto";check.disabled=!!same;check.checked=!!same||businessSelection.has(p.id);if(same)businessSelection.delete(p.id);
   const label=workLabel(p.name,check);label.style.cssText="font-weight:650;display:flex;gap:8px;align-items:center;flex-direction:row-reverse;justify-content:flex-end";
   check.onchange=()=>{if(check.checked)businessSelection.add(p.id);else businessSelection.delete(p.id);update()};
   const detail=node("details");detail.append(node("summary",p.steps.length+"工程の内容を見る"));const ol=node("ol");for(const slug of p.steps){const li=node("li");li.append(link(slug));ol.append(li)}detail.append(ol);
   tile.append(label,node("p",p.description),detail);if(same){tile.append(node("p","登録済み：完了 "+same.done.length+" / "+same.steps.length+" 工程"));const use=b("ogbBusinessUse-"+p.id,"この業務を開く");use.onclick=()=>{if(changeWork(x=>{x.active=same.id},"業務セットを選択しました。"))location.assign(ctx.base+"#workspace-entry")};tile.append(use)}grid.append(tile);
  }
  add.onclick=()=>{const ids=[...businessSelection];if(!ids.length||ids.length>remaining)return;let result;
   if(changeWork(x=>{result=buildBusinessSets(x,ids,Date.now());if(result.full.length)throw Error("業務セットの登録上限を超えています。");x.sets=result.next.sets;x.active=result.next.active},"業務セットを登録しました。")){businessSelection.clear();drawBusinessStart();businessStatus.textContent="新規 "+result.added.length+" 件を登録しました。既存 "+result.existing.length+" 件は変更していません。";if(result.added.length)businessStatus.append(document.createTextNode(" "),navLink("#workspace-entry","ダッシュボードで確認する"))}
   else businessStatus.textContent=message.textContent||"登録できませんでした。";
  };
  businessStart.append(grid,count,workActions(add,navLink("#workspace-entry","マイ業務ダッシュボードへ")),businessStatus);update();
 }


 function mountRestaurantSetup(){
  const host=document.getElementById("restaurantSetupControls");if(ctx.business!=="restaurant"||!host)return;
  const mode=workSelect("restaurantSetupMode",[["new","これから開業・新しく管理を始める"],["existing","既存店舗・他社サービスから移行する"]],"new");
  const sales=workSelect("restaurantSetupSales",[["manual","手入力の日報で売上を管理"],["pos","POS・Excelの売上データを取り込む"]],"manual");
  const opts=node("div");opts.className="setup-options";const checks=restaurantSetupOptions.map(o=>{const c=node("input");c.type="checkbox";c.id="restaurantSetup-"+o.id;c.checked=o.default;c.style.width="auto";const l=workLabel(o.label,c);l.style.cssText="display:flex;align-items:flex-start;gap:8px;flex-direction:row-reverse;justify-content:flex-end";opts.append(l);return {o,c}});
  const guide=node("div");guide.id="restaurantSetupGuide";const plan=node("div");plan.id="restaurantSetupPlan";const status=node("p");status.id="restaurantSetupStatus";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const add=b("restaurantSetupCreate","この内容で業務セットを登録"),refresh=b("restaurantSetupRefresh","登録状況を更新");const go=navLink("#workspace-entry","登録した業務セットを開く");go.id="restaurantSetupGo";
  host.append(workLabel("1．利用を始める状況",mode),workLabel("2．売上の管理方法",sales),node("h3","3．店舗に必要な追加業務"),opts,node("h3","4．最初に行う作業"),guide,node("h3","5．登録される日常業務"),plan,workActions(add,refresh,go),status);
  const selected=()=>checks.filter(x=>x.c.checked).map(x=>x.o.id);
  let previewRaw=null;
  function showGuide(){
   guide.replaceChildren();
   const tasks=[],a=(slug,label,hash="")=>{const n=link(slug,label);if(hash)n.href+=hash;return n};
   if(mode.value==="existing"){
    const backup=navLink("#backup-entry","Data Labのバックアップを復元");tasks.push([backup,"以前にData Labを利用していた場合は、先に復元してください。"]);
    if(sales.value==="pos")tasks.push([a("shop-sales-performance","既存の売上CSV・Excelを取り込む","#posImport"),"Airレジ・スマレジ・Excelの日別集計表を使い、列対応を確認・記憶します。"]);
    if(selected().includes("menu"))tasks.push([a("restaurant-menu-profit","商品・メニュー情報を取り込む","#masterImport"),"既存の名称・価格を移行し、原価・販売数が不明なら空欄のまま確認します。"]);
   }
   if(selected().includes("menu"))tasks.push([a("restaurant-recipe-book","食材・レシピの原価台帳を用意する"),"仕入価格・単位・使用量を登録して保存。移行済みのデータをむやみに重複入力しないでください。"]);
   if(sales.value==="manual")tasks.push([a("restaurant-daily-report","営業日報を準備する"),"営業区分ごとの売上・客数を登録し、端末内に保存します。"]);
   else if(mode.value==="new")tasks.push([a("shop-sales-performance","売上の取り込み画面を確認する","#posImport"),"利用予定のPOS・Excelの形式を確認し、営業開始後に取り込みます。"]);
   if(selected().includes("reservation"))tasks.push([a("restaurant-reservation-ledger","予約台帳の営業条件を登録する"),"営業日・営業時間・座席数を設定します。"]);
   if(selected().includes("staff"))tasks.push([a("restaurant-shift-planner","勤務予定を登録する"),"勤務時間・休憩・単価を入力。勤務予定と実績を区別します。"]);
   if(selected().includes("stock"))tasks.push([a("restaurant-stock-planner","在庫・発注の準備をする"),"食材台帳を読み込み、棚卸や販売計画を入力します。"]);
   if(selected().includes("waste"))tasks.push([a("restaurant-expiry-waste","入荷ロット・期限を登録する"),"期限と使用・廃棄の記録を管理します。"]);
   tasks.push([a("restaurant-sales-target","売上目標を試算する（任意）"),"固定費・変動費率などが分かる場合に必要売上を確認します。"]);
   tasks.push([a("shop-monthly-profit","月次収支の管理を始める"),"売上・実際の原価・人件費・その他経費を同じ対象月・税込／税抜基準で整理します。"]);
   const list=node("ol");for(const [l,t] of tasks){const li=node("li");li.append(l,node("p",t));list.append(li)}guide.append(list);
   if(sales.value==="pos")guide.append(node("p","POSを売上の原本にする場合、日報への同じ売上の再入力は不要です。売上分析画面で集計して保存し、経営ダッシュボードの参照元を「POS・Excel等の日別売上分析」に設定してください。"));
  }
  function drawSetup(){
   showGuide();plan.replaceChildren();add.disabled=true;previewRaw=null;
   try{const raw=localStorage.getItem(workKey),current=parseWorkspace(raw),r=planRestaurantSetup(current,sales.value,selected(),Date.now(),localWorkDay());previewRaw=raw;const list=node("ul");for(const x of r.selected){const p=businessPresets.find(v=>v.id===x.preset),exists=current.sets.some(s=>s.name===p.name&&JSON.stringify(s.steps)===JSON.stringify(p.steps));const li=node("li");li.append(node("strong",p.name),document.createTextNode(" ／ "+cycleNames[x.cycle]+" ／ "+(exists?"登録済み（既存設定を維持）":"新規登録")));const names=node("p",p.steps.map(s=>catalog[s]).join(" → "));names.className="muted";li.append(names);list.append(li)}
    plan.append(list,node("p","新規 "+r.added.length+" 件 ／ 登録済み "+r.existing.length+" 件 ／ 残り登録枠 "+(workLimit-current.sets.length)+" 件"));if(r.full.length)plan.append(node("p","登録枠が不足しています。追加業務の選択を減らしてください。既存セットは削除しません。"));add.disabled=!r.added.length||!!r.full.length;
   }catch(e){plan.append(node("p","業務セットを確認できません。既存データを保護するため登録を停止します。"+e.message))}
  }
  for(const e of [mode,sales,...checks.map(x=>x.c)])e.onchange=()=>{status.textContent="";drawSetup()};
  refresh.onclick=()=>{reloadWork(true);drawSetup();status.textContent="最新の登録状況を確認しました。"};
  add.onclick=()=>{try{const raw=localStorage.getItem(workKey);if(raw!==previewRaw){drawSetup();throw Error("別画面で登録状況が変更されました。内容を再確認してください。")}const ids=selected(),s=sales.value,day=localWorkDay(),r=planRestaurantSetup(parseWorkspace(raw),s,ids,Date.now(),day);if(!r.added.length||r.full.length){drawSetup();return}if(!confirm("新規 "+r.added.length+" 件の業務セットを登録します。既存の台帳・業務セット・進捗は変更しません。"))return;reloadWork(true);let result;if(changeWork(x=>{if(localStorage.getItem(workKey)!==raw)throw Error("登録状況が変わりました。再確認してください。");result=planRestaurantSetup(x,s,ids,Date.now(),day);if(result.full.length)throw Error("登録上限です。");x.sets=result.next.sets;x.active=result.next.active},"店舗の業務セットを登録しました。")){drawSetup();status.textContent="新規 "+result.added.length+" 件を登録しました。既存 "+result.existing.length+" 件は変更していません。";}else{drawSetup();status.textContent="登録できませんでした。登録状況を確認してください。"}}catch(e){status.textContent=e.message}};
  window.addEventListener("storage",e=>{if(e.key===workKey||e.key===null)drawSetup()});window.addEventListener("pageshow",drawSetup);drawSetup();
 }

 const savedPanel=node("section");savedPanel.id="ogbSavedData";savedPanel.setAttribute("aria-label","保存済みデータ・作業再開");savedPanel.style.cssText="border:1px solid #d8e4e9;border-radius:10px;padding:12px 16px;margin:16px 0;background:#fff;color:#18313a;font:inherit;overflow-wrap:anywhere";
 const savedTitle=node("h2","保存済みデータ・作業再開");savedTitle.style.cssText="font-size:1.15em;margin:0 0 6px";savedPanel.append(savedTitle,node("p","このブラウザに保存されている入力を確認できます。自動復元は行いません。復元・削除は各ツールで操作してください。"));
 const summarySaved=node("p");summarySaved.id="ogbSavedSummary";summarySaved.setAttribute("role","status");
 const reloadSaved=b("ogbSavedRefresh","保存状況を更新"),filterLabel=node("label","保存済みツールを検索"),filter=document.createElement("input");filter.type="search";filter.id="ogbSavedFilter";filter.placeholder="例：台帳、経費、所得税";filter.style.cssText="width:100%;max-width:440px;box-sizing:border-box;padding:6px 8px;font:inherit";filterLabel.append(filter);
 const savedList=node("div");savedList.id="ogbSavedList";savedPanel.append(summarySaved,reloadSaved,filterLabel,savedList,node("p","保存は同じブラウザ内に限られます。ブラウザのデータ削除・端末変更に備え、各ツールのCSV・編集用ファイル等も保管してください。保存日時を持たない旧形式は日時不明と表示します。"));

 const backup=node("details"),backupTitle=node("summary","バックアップ・別端末への移行");backup.id="ogbBackupPanel";backupTitle.style.cssText="cursor:pointer;font-weight:650;margin:10px 0";backup.append(backupTitle,node("p","保存済みの入力・設定を1ファイルにまとめます。領収書保管庫に登録済みの画像・PDF原本と科目学習も含められます。保管庫に登録していない元ファイル、未保存の入力、閲覧履歴そのものは含みません。お気に入り・利用履歴の有効／無効設定、売上・商品・メニューの列対応設定、飲食店の売上参照元も対象です。業務セット名・工程・進捗・業務周期・期間別の進捗履歴・期限・優先度もバックアップ対象です。通常保存はパスワード不要です。必要な場合はパスワードで中身を保護できます。個人情報や取引情報を含むため、安全な場所に保管してください。"));
 const exportBackup=b("ogbBackupExport","通常保存（パスワード不要）"),fileLabel=node("label","バックアップを読み込む"),backupFile=document.createElement("input");backupFile.id="ogbBackupFile";backupFile.type="file";backupFile.accept=".json,.ogbtbe,.ogbbiz,.ogbbize,application/json,application/octet-stream";backupFile.style.cssText="max-width:100%;display:block";fileLabel.append(backupFile);
 const previewBackup=node("div");previewBackup.id="ogbBackupPreview";const backupStatus=node("p");backupStatus.id="ogbBackupStatus";backupStatus.setAttribute("role","status");
 const applyBackup=b("ogbBackupApply","選択した未登録データを復元"),cancelBackup=b("ogbBackupCancel","読み込みを取り消す");applyBackup.disabled=cancelBackup.disabled=true;

 const scopeLabel=node("label","保存する業種・用途 "),scopeSelect=node("select"),scopePreview=node("div"),scopeNote=node("p"),workCheck=node("input"),settingsCheck=node("input");scopeSelect.id="ogbBackupScope";scopeSelect.style.cssText="font:inherit;max-width:100%;margin:6px 0";scopeLabel.htmlFor=scopeSelect.id;
 for(const [value,label] of [["all","すべての保存データ"],...Object.entries(backupScopes).map(([k,v])=>[k,v.label])]){const o=node("option",label);o.value=value;scopeSelect.append(o)}scopeLabel.append(scopeSelect);scopePreview.id="ogbBackupScopePreview";scopeNote.id="ogbBackupScopeNote";const backupWorkLabel=node("label"," 業務セット・進捗も保存"),backupSettingsLabel=node("label"," 関連する取り込み設定・事業者設定も保存");workCheck.type=settingsCheck.type="checkbox";workCheck.id="ogbBackupIncludeWork";settingsCheck.id="ogbBackupIncludeSettings";workCheck.checked=settingsCheck.checked=true;backupWorkLabel.prepend(workCheck);backupSettingsLabel.prepend(settingsCheck);
 const scopeOptions=node("details");scopeOptions.id="ogbBackupScopeOptions";scopeOptions.append(node("summary","保存する項目を確認・変更"),scopePreview,backupWorkLabel,node("div"),backupSettingsLabel);scopeOptions.hidden=true;
 const receiptApi=ctx.directory?globalThis.OGBBusinessReceiptBackup:null,receiptCheck=node("input"),receiptLabel=node("label"," 領収書画像・PDF原本・科目学習も保存"),receiptNote=node("p",receiptApi?"領収書保管庫・科目学習は業種間で共用です。チェックを入れると保管庫全体を保存します。別業種の原本を含めたくない場合はチェックを外してください。原本を含むパスワード付きバックアップは50MBまでです。":"領収書画像・PDF原本・科目学習は、経費管理の一括バックアップで別途保存してください。");receiptCheck.type="checkbox";receiptCheck.id="ogbBackupIncludeReceipts";receiptCheck.checked=!!receiptApi;receiptLabel.prepend(receiptCheck);receiptLabel.hidden=!receiptApi;receiptLabel.style.display=receiptApi?"block":"none";const receiptLink=node("a","経費管理の一括バックアップを開く");receiptLink.href=ctx.base+"expense-category-report/#expenseWorkspacePanel";receiptNote.append(document.createTextNode(" "),receiptLink);
 const passwordOptions=node("details"),pw=node("input"),pwConfirm=node("input"),secureExport=b("ogbBackupSecureExport","パスワード付きで保存"),retry=b("ogbBackupPasswordRetry","選んだファイルを読み込む"),cancelPw=b("ogbBackupPasswordCancel","ファイル選択を取り消す");passwordOptions.id="ogbBackupPasswordOptions";const pwLabel=node("label","パスワード（12〜128文字）"),pwConfirmLabel=node("label","保存時の再入力");for(const [el,id,label] of [[pw,"ogbBackupPassword",pwLabel],[pwConfirm,"ogbBackupPasswordConfirm",pwConfirmLabel]]){el.id=id;el.type="password";el.maxLength=128;el.autocomplete="new-password";el.style.cssText="display:block;max-width:100%;width:240px";label.append(el)}retry.disabled=cancelPw.disabled=true;passwordOptions.append(node("summary","パスワード付き保存・復元（任意）"),node("p","他の人にファイルの中身を見られないようにできます。パスワードを忘れると復元できません。安全な場所に控えてください。"),pwLabel,pwConfirmLabel,secureExport,retry,cancelPw);passwordOptions.hidden=!globalThis.OGBToolDataBackup;
 const drop=node("div","ここにバックアップファイルを1つドラッグ＆ドロップしても読み込めます。");drop.id="ogbBackupDrop";drop.style.cssText="padding:12px;margin:8px 0;border:2px dashed #9aadb4;border-radius:6px";
 backup.append(scopeLabel,scopeNote,scopeOptions,receiptLabel,receiptNote,exportBackup,passwordOptions,fileLabel,drop,previewBackup,applyBackup,cancelBackup,backupStatus);savedPanel.append(backup);

 const safetyPanel=node("div"),safetyTitle=node("strong","バックアップ状況"),safetyStatus=node("p"),safetyRefresh=b("ogbBackupSafetyRefresh","保存状況を確認する");safetyPanel.style.cssText="margin:10px 0;padding:10px;border:1px solid #d8e4e9;border-radius:6px";safetyStatus.id="ogbBackupSafetyStatus";safetyStatus.setAttribute("role","status");safetyPanel.append(safetyTitle,safetyStatus,safetyRefresh);if(ctx.directory)backup.before(safetyPanel);
 let safetyRevision=0;
 async function refreshSafety(){if(!ctx.directory)return;const rev=++safetyRevision;try{const log=safetyRead(),d=makeBackup(localStorage,"all"),signature=receiptApi?await receiptApi.signature():null,hash=await safetyFingerprint(d,signature);if(rev!==safetyRevision)return;const has=d.entries.length||d.workspace?.sets.length||d.settings.length||signature?.count||signature?.learning;const last=log.last?"最終ファイル作成："+new Date(log.last.at).toLocaleString("ja-JP")+"（"+(log.last.scope==="all"?"全体":backupScopes[log.last.scope].label)+"、"+(log.last.secure?"パスワード付き":"通常保存")+"）。":"ファイル作成履歴はありません。";const full=log.full?" 最終全体保存："+new Date(log.full.at).toLocaleString("ja-JP")+"。":"";let advice=!has?"現在、対応する保存データはありません。":!safetyComplete(d)||!receiptApi?"確認できないデータがあります。全体保存の対象を確認してください。":!log.full?"全体バックアップを作成してください。":log.full.hash!==hash?"全体バックアップ後に保存データが変更されています。再保存してください。":Date.now()-Date.parse(log.full.at)>=7*86400000?"最終全体保存から7日以上経過しました。端末外のファイルを確認してください。":"最終全体保存時と現在の保存内容は一致しています。";safetyStatus.textContent=last+full+" "+advice+" ファイルが実際に端末へ保存されたかは、ご自身で確認してください。"}catch(e){if(rev===safetyRevision)safetyStatus.textContent="バックアップ状況を確認できません。"+e.message}}
 async function recordSafety(data,receipt,scope,secure,included){if(!ctx.directory)return;try{const signature=included?receipt?.signature||{hash:await safetyHash(JSON.stringify([[],[]])),count:0,learning:0}:null,entry={at:new Date().toISOString(),scope,secure,complete:scope==="all"&&included&&safetyComplete(data),hash:await safetyFingerprint(data,signature)},log=safetyRead();localStorage.setItem(safetyKey,JSON.stringify({version:1,last:entry,full:entry.complete?entry:log.full}));await refreshSafety()}catch(e){safetyStatus.textContent="ファイルは作成しましたが、作成履歴を記録できませんでした。"+e.message}}
 safetyRefresh.onclick=refreshSafety;window.addEventListener("storage",refreshSafety);window.addEventListener("focus",refreshSafety);document.addEventListener("ogb:draft-changed",refreshSafety);document.addEventListener("ogb:business-profile-changed",refreshSafety);backup.addEventListener("toggle",refreshSafety);refreshSafety();

 function updateScope(reset=false){try{const id=scopeSelect.value,allowed=backupScope(id);scopeOptions.hidden=!allowed;if(!allowed){scopeNote.textContent="このブラウザに保存済みのすべての対応ツール・業務セット・設定が対象です。";return}const old=new Map([...scopePreview.querySelectorAll("input[data-scope-slug]")].map(c=>[c.dataset.scopeSlug,c.checked]));scopePreview.replaceChildren();let found=0,invalid=0;for(const slug of allowed){const info=draftRegistry[slug];if(!info)continue;const raw=localStorage.getItem(info.key),meta=draftMeta(raw,info.kind);if(!meta)continue;const row=node("label"),c=node("input");c.type="checkbox";c.dataset.scopeSlug=slug;c.disabled=!validBackupRaw(slug,raw);c.checked=!c.disabled&&(reset||!old.has(slug)||old.get(slug));row.style.cssText="display:block;margin:5px 0";row.append(c,document.createTextNode(" "+catalog[slug]+(c.disabled?" ／ 形式の確認が必要":" ／ 保存済み"+(meta.count===null?"":" "+meta.count+"件"))));scopePreview.append(row);if(c.disabled)invalid++;else found++}if(!found&&!invalid)scopePreview.append(node("p","対象の保存済み入力はありません。各ツールで先に保存してください。"));scopeNote.textContent=backupScopes[id].label+"：保存済み "+found+"種類"+(invalid?"、形式確認 "+invalid+"種類":"")+"。複数の業種で共用するツールは入力全体が対象です。不要な項目は選択を解除してください。業種内の工程だけで構成された業務セットと関連設定を含められます。";}catch(e){scopeNote.textContent="保存状況を確認できません："+e.message}}
 scopeSelect.onchange=()=>{workCheck.checked=settingsCheck.checked=true;updateScope(true)};backup.addEventListener("toggle",()=>{if(backup.open)updateScope()});window.addEventListener("storage",()=>updateScope());document.addEventListener("ogb:draft-changed",()=>updateScope());
 if(ctx.directory){const requested=new URLSearchParams(location.search).get("backup");if(requested&&Object.hasOwn(backupScopes,requested))scopeSelect.value=requested}updateScope(true);

 let backupVersion=0,pendingBackup=[],pendingWork=[],pendingSettings=[],pendingReceipt=null,incomingWork=null,protectedPending=null,backupBusy=false;
 function backupControls(){exportBackup.disabled=secureExport.disabled=backupFile.disabled=scopeSelect.disabled=pw.disabled=pwConfirm.disabled=receiptCheck.disabled=backupBusy;retry.disabled=cancelPw.disabled=backupBusy||!protectedPending}function clearPassword(){pw.value=pwConfirm.value=""}
 function clearBackup(){backupVersion++;pendingBackup=[];pendingWork=[];pendingSettings=[];pendingReceipt=null;incomingWork=null;protectedPending=null;backupFile.value="";clearPassword();previewBackup.replaceChildren();applyBackup.disabled=cancelBackup.disabled=true;backupControls()}
 async function outputBackup(secure){if(backupBusy)return;let password=pw.value;if(secure&&(password.length<12||password.length>128||password!==pwConfirm.value)){backupStatus.textContent="同じパスワードを12〜128文字で2回入力してください。";return}backupBusy=true;backupControls();try{
  const scope=scopeSelect.value,selected=scope==="all"?null:[...scopePreview.querySelectorAll("input[data-scope-slug]:checked:not(:disabled)")].map(c=>c.dataset.scopeSlug);const data=makeBackup(localStorage,scope,selected,scope==="all"||workCheck.checked,scope==="all"||settingsCheck.checked);
  const included=!!receiptApi&&receiptCheck.checked,receipt=included?await receiptApi.capture(data.text):null;
  if(!data.entries.length&&!data.workspace?.sets.length&&!data.settings.length&&!receipt){backupStatus.textContent="バックアップできる保存データがありません。"+(data.skipped.length?" 形式確認が必要："+data.skipped.map(s=>catalog[s]).join("、"):"")+(data.workspaceSkipped?" 業務セットの形式確認が必要です。":"")+(data.settingsSkipped.length?" 移行設定の形式確認が必要です。":"");return}
  if(!secure&&scope==="all"&&!confirm(data.entries.length+"種類の保存データと業務セット "+(data.workspace?.sets.length||0)+"件、移行設定 "+data.settings.length+"種類"+(receipt?"、領収書原本 "+receipt.count+"件・科目学習 "+receipt.learning+"件":"")+"を、パスワードなしで保存します。安全な場所に保管してください。"))return;
  let blob=receipt?receipt.blob:new Blob([data.text],{type:"application/json;charset=utf-8"});if(secure)blob=receipt?await receiptApi.encrypt(blob,password):await OGBToolDataBackup.protectFile(blob,password);const url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download="OGB-Data-Lab-backup-"+(scope==="all"?"":scope+"-")+new Date().toISOString().slice(0,10)+(receipt?(secure?".ogbbize":".ogbbiz"):(secure?".ogbtbe":".json"));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  await recordSafety(data,receipt,scope,secure,included);
  backupStatus.textContent=data.entries.length+"種類のバックアップを作成しました。 業務セット "+(data.workspace?.sets.length||0)+"件。"+(data.skipped.length?" 形式確認のため対象外："+data.skipped.map(s=>catalog[s]).join("、"):"")+(data.workspaceSkipped?" 業務セットは形式確認のため対象外。":"")+" 移行設定 "+data.settings.length+"種類。"+(data.settingsSkipped.length?" 形式確認のため対象外："+data.settingsSkipped.map(s=>backupSettings[s].label).join("、")+"。":"")+(receipt?" 領収書原本 "+receipt.count+"件・科目学習 "+receipt.learning+"件も保存しました。":" 領収書・科目学習は含まれていません。");
 }catch(e){backupStatus.textContent="バックアップできませんでした。"+e.message}finally{password="";clearPassword();backupBusy=false;backupControls()}}
 exportBackup.onclick=()=>outputBackup(false);secureExport.onclick=()=>outputBackup(true);
 function previewEntries(data,receipt=null){
  const {entries,workspace,settings}=data;incomingWork=workspace;pendingReceipt=null;previewBackup.replaceChildren();pendingBackup=[];pendingWork=[];pendingSettings=[];const list=node("div");list.style.cssText="margin:8px 0";
  for(const entry of entries){const exists=localStorage.getItem(draftRegistry[entry.slug].key)!==null,row=node("label"),check=document.createElement("input");check.type="checkbox";check.checked=!exists;check.disabled=exists;check.style.width="auto";check.dataset.backupSlug=entry.slug;
   row.style.cssText="display:block;margin:6px 0";row.append(check,document.createTextNode(" "+catalog[entry.slug]+" ／ "+(exists?"保存済みのためスキップ":"復元可能")+(entry.meta.count===null?"":" ／ "+entry.meta.count+(draftRegistry[entry.slug].kind==="expense"?"資料":"件"))));
   list.append(row);pendingBackup.push({entry,check});
  }
  if(workspace?.sets.length){list.append(node("h3","業務セット・進捗"));let current=null;try{current=parseWorkspace(localStorage.getItem(workKey))}catch{}
   if(!current)list.append(node("p","現在の業務セットの保存形式を確認できないため、業務セットは復元できません。"));
   for(const set of workspace.sets){const exists=current?.sets.some(t=>t.id===set.id),full=current&&current.sets.length>=workLimit,row=node("label"),check=node("input");check.type="checkbox";check.disabled=!current||!!exists||!!full;check.checked=!check.disabled;check.style.width="auto";check.dataset.backupWork=set.id;
    row.style.cssText="display:block;margin:6px 0";row.append(check,document.createTextNode(" "+set.name+" ／ 完了 "+set.done.length+" / "+set.steps.length+(set.cycle?" ／ "+cycleLabel(set.cycle.kind,set.cycle.start):"")+(set.deadline?" ／ 期限 "+set.deadline:"")+(set.priority?" ／ 優先度 "+priorityNames[set.priority]:"")+" ／ "+(!current?"保存形式確認":exists?"登録済みのためスキップ":full?"登録上限":"復元可能")));list.append(row);pendingWork.push({set,check});
   }
   list.append(node("p","業務セットは既存IDを上書きせず、20件の上限まで追加します。既存セットの選択・進捗は維持されます。"));
  }
  if(settings.length){list.append(node("h3","取り込み設定・お気に入り"));for(const s of settings){const row=node("label"),check=node("input");check.type="checkbox";check.style.width="auto";check.dataset.backupSetting=s.id;let plan=null;try{plan=planSetting(localStorage,s.id,s.value)}catch{}check.disabled=!plan||!plan.write;check.checked=!check.disabled;row.style.cssText="display:block;margin:6px 0";row.append(check,document.createTextNode(" "+backupSettings[s.id].label+" ／ "+(!plan?"既存設定の形式確認が必要":plan.write?"復元可能・追加 "+plan.added+"件":"追加対象なし")+(plan?" ／ 既存 "+plan.skipped+"件 ／ 上限超過 "+plan.full+"件":"")));list.append(row);pendingSettings.push({...s,raw:plan?.raw,check})}list.append(node("p","同じ見出しの列対応は上書きしません。既存端末の利用履歴設定は維持します。閲覧履歴そのものは移行しません。"))}
  if(receipt){const row=node("label"),check=node("input");check.type="checkbox";check.id="ogbBackupRestoreReceipts";check.disabled=!receipt.ap.add&&!receipt.lp.add;check.checked=!check.disabled;row.style.cssText="display:block;margin:6px 0";row.append(check,document.createTextNode(" 領収書保管庫・科目学習 ／ 原本追加 "+receipt.ap.add+"件・既存 "+receipt.ap.same+"件、学習追加 "+receipt.lp.add+"件"));list.append(node("h3","領収書保管庫・科目学習（全業種共用）"),row);pendingReceipt={receipt,check}}
  const all=[...pendingBackup,...pendingWork,...pendingSettings,...(pendingReceipt?[pendingReceipt]:[])];
  const update=()=>{applyBackup.disabled=!all.some(x=>x.check.checked&&!x.check.disabled)};
  const selectAll=b("ogbBackupSelectAll","復元可能な項目をすべて選択"),selectNone=b("ogbBackupSelectNone","選択を解除");selectAll.onclick=()=>{all.forEach(x=>{if(!x.check.disabled)x.check.checked=true});update()};selectNone.onclick=()=>{all.forEach(x=>x.check.checked=false);update()};list.prepend(selectAll,selectNone);
  list.addEventListener("change",update);previewBackup.append(node("p","保存範囲："+(data.scope==="all"?"すべて":backupScopes[data.scope].label)+"。復元前の確認：既存データは上書きしません。復元する未登録のツール・業務セット・設定を選択してください。各ツールで復元・内容確認が必要です。"),list);cancelBackup.disabled=false;update();
 }
 async function readBackup(file){if(!file||backupBusy)return;const password=pw.value;clearBackup();const version=backupVersion;backupBusy=true;backupControls();backupStatus.textContent="ファイルを確認しています。";try{if(file.size>(receiptApi?receiptApi.maxFile:backupLimit+52))throw Error("バックアップファイルの容量上限を超えています。");let source=file;const receiptProtected=receiptApi&&await receiptApi.encrypted(file);if(receiptProtected||globalThis.OGBToolDataBackup&&await OGBToolDataBackup.isProtectedFile(file)){protectedPending=file;passwordOptions.open=true;if(!password){backupStatus.textContent="パスワード付きファイルです。パスワードを入力して「選んだファイルを読み込む」を押してください。";return}source=receiptProtected?await receiptApi.decrypt(file,password):await OGBToolDataBackup.unprotectFile(file,password);protectedPending=null}const bundled=receiptApi&&await receiptApi.isBundle(source)?await receiptApi.preview(source,parseBackup):null;if(version!==backupVersion)return;if(!bundled&&source.size>backupLimit)throw Error("通常バックアップの容量上限を超えています。");const data=bundled?bundled.data:parseBackup(await source.text());previewEntries(data,bundled?.receipt);backupStatus.textContent=data.entries.length+"種類の保存データと業務セット "+(data.workspace?.sets.length||0)+"件、移行設定 "+data.settings.length+"種類"+(bundled?"、領収書原本 "+bundled.receipt.ap.items.length+"件・科目学習 "+bundled.receipt.learning.length+"件":"")+"を確認しました。まだ復元していません。"}catch(e){if(version!==backupVersion)return;backupStatus.textContent="読み込めませんでした。"+e.message}finally{clearPassword();backupBusy=false;backupControls()}}
 backupFile.addEventListener("change",()=>{const file=backupFile.files[0];backupFile.value="";readBackup(file)});retry.onclick=()=>readBackup(protectedPending);cancelPw.onclick=()=>{clearBackup();backupStatus.textContent="ファイル選択を取り消しました。"};drop.addEventListener("dragover",e=>e.preventDefault());drop.addEventListener("drop",e=>{e.preventDefault();if(e.dataTransfer.files.length!==1){backupStatus.textContent="ファイルを1つ選んでください。";return}readBackup(e.dataTransfer.files[0])});

 cancelBackup.onclick=()=>{clearBackup();backupStatus.textContent="読み込みを取り消しました。保存データは変更していません。"};
 applyBackup.onclick=async()=>{if(backupBusy)return;const entries=pendingBackup.filter(x=>x.check.checked&&!x.check.disabled).map(x=>x.entry),selected=pendingWork.filter(x=>x.check.checked&&!x.check.disabled).map(x=>x.set.id),settings=pendingSettings.filter(x=>x.check.checked&&!x.check.disabled),receipt=pendingReceipt?.check.checked&&!pendingReceipt.check.disabled?pendingReceipt.receipt:null;if(!entries.length&&!selected.length&&!settings.length&&!receipt)return;if(!confirm(entries.length+"種類の未登録データと業務セット "+selected.length+"件、移行設定 "+settings.length+"種類"+(receipt?"、領収書原本 "+receipt.ap.add+"件・科目学習 "+receipt.lp.add+"件":"")+"を復元します。すでに保存されたデータは上書きしません。"))return;
  let receiptResult=null;if(receipt){backupBusy=true;backupControls();applyBackup.disabled=cancelBackup.disabled=true;previewBackup.inert=true;backupStatus.textContent="領収書の復元を確認しています。";try{receiptResult=await receiptApi.restore(receipt)}catch(e){clearBackup();backupStatus.textContent="領収書・科目学習の復元を中止しました。"+e.message+(e.archived?" 原本 "+e.archived.add+"件は追加済みです。":" 原本の追加は完了していません。")+" その他の業務データは復元していません。再度読み込んで確認してください。";return}finally{previewBackup.inert=false;backupBusy=false;backupControls()}}
  const result=restoreMissing(localStorage,entries),workResult=restoreWorkspace(localStorage,incomingWork,selected),settingResult=restoreSettings(localStorage,settings);clearBackup();state=readState();draw();reloadWork(true);refreshSaved();drawQuickResume();if(ctx.directory){loadProfile();document.dispatchEvent(new Event("ogb:business-profile-changed"))}
  backupStatus.textContent="復元 "+result.applied.length+"種類、既存データのためスキップ "+result.skipped.length+"種類、保存失敗 "+result.failed.length+"種類。"+(result.failed.length?" 保存できなかったツール："+result.failed.map(s=>catalog[s]).join("、")+"。空き容量・保存設定を確認してください。":"")+" 業務セット：復元 "+workResult.applied.length+"件、既存スキップ "+workResult.skipped.length+"件、上限スキップ "+workResult.full.length+"件、失敗 "+workResult.failed.length+"件。 移行設定：復元 "+settingResult.filter(x=>x.applied).length+"種類、追加 "+settingResult.reduce((n,x)=>n+x.added,0)+"件、既存スキップ "+settingResult.reduce((n,x)=>n+x.skipped,0)+"件、上限スキップ "+settingResult.reduce((n,x)=>n+x.full,0)+"件、失敗 "+settingResult.filter(x=>x.failed).length+"種類。"+(settingResult.some(x=>x.failed)?" 確認が必要："+settingResult.filter(x=>x.failed).map(x=>backupSettings[x.id].label).join("、")+"。":"")+(receiptResult?" 領収書原本：復元 "+receiptResult.archive.add+"件、既存 "+receiptResult.archive.same+"件。科目学習：追加 "+receiptResult.learning+"件。":"")+" 各ツールを開いて内容を確認してください。";
 };

 let savedRows=[];
 function displaySaved(){
  savedList.replaceChildren();const q=filter.value.normalize("NFKC").toLowerCase().trim();const matches=savedRows.filter(x=>!q||(catalog[x.slug]+" "+(draftRegistry[x.slug].settingsOnly?"読み込み・変換設定":draftKinds[draftRegistry[x.slug].kind])).normalize("NFKC").toLowerCase().includes(q));
  if(!matches.length){savedList.append(node("p",savedRows.length?"検索条件に一致する保存データがありません。":"保存済みデータはありません。各ツールで必要な入力を保存してください。"));return}
  for(const item of matches){const info=draftRegistry[item.slug],row=node("div");row.style.cssText="border-top:1px solid #d8e4e9;padding:10px 0;display:flex;flex-wrap:wrap;align-items:center;gap:5px 14px";
   const name=node("strong",catalog[item.slug]),meta=node("span",(info.settingsOnly?"読み込み・変換設定":draftKinds[info.kind])+" ／ "+(item.state==="check"?"形式の確認が必要":item.time===null?"保存日時不明":"保存："+new Date(item.time).toLocaleString("ja-JP"))+(item.count===null?"":" ／ "+item.count+(info.kind==="expense"?"資料":"件")));meta.style.cssText="font-size:.9em";
   const open=link(item.slug,item.state==="check"?"ツールで確認":info.kind==="product"?"台帳を開く":"復元・管理へ");open.href=ctx.base+item.slug+"/#"+info.restore;open.dataset.savedSlug=item.slug;
   row.append(name,meta,open);savedList.append(row);
  }
 }
 function refreshSaved(){
  try{savedRows=inspectDrafts(localStorage);summarySaved.textContent="保存データ："+savedRows.length+"種類（保存対応 "+Object.keys(draftRegistry).length+"種類）";displaySaved()}catch(e){savedRows=[];summarySaved.textContent="このブラウザの保存領域を確認できません。";savedList.replaceChildren()}
 }
 reloadSaved.onclick=()=>{refreshSaved();drawWork();drawQuickResume()};filter.addEventListener("input",displaySaved);
 function drawCurrentDraft(){
  const old=document.getElementById("ogbCurrentDraft");if(old)old.remove();const info=draftRegistry[ctx.slug];refreshTopDraft();if(!info)return;
  const current=node("div");current.id="ogbCurrentDraft";current.style.cssText="margin:8px 0;display:flex;align-items:center;gap:8px;flex-wrap:wrap";let meta;
  try{meta=draftMeta(localStorage.getItem(info.key),info.kind)}catch{current.append(node("span","保存領域を確認できません。"));header.after(current);return}
  if(!meta){current.append(node("span","このツールの保存済みデータはありません。"));header.after(current);return}
  current.append(node("span",meta.state==="check"?"保存データの形式を確認してください。":"保存済みデータがあります。"));
  const resume=b("ogbResumeSaved",info.kind==="product"?"保存済み台帳へ":"保存内容を復元");
  resume.onclick=()=>{const target=document.getElementById(info.restore);if(!target){message.textContent="このツールの保存・復元欄を確認してください。";return}revealToolTarget(target,true);if(info.kind==="product"){message.textContent="商品台帳はページを開くと保存内容を読み込みます。";return}if(target.disabled){message.textContent="保存内容を復元できません。保存・復元欄を確認してください。";return}target.click();};
  const manage=b("ogbManageSaved","保存・削除欄へ");manage.onclick=()=>{const target=document.getElementById(info.remove)||document.getElementById(info.restore);if(target)revealToolTarget(target,true);else message.textContent="このツールの保存・復元欄を確認してください。"};
  current.append(resume,manage);header.after(current);
 }

 const detail=node("details"),summary=node("summary",ctx.slug?"関連ツール・お気に入り・最近使ったツール":"お気に入り・最近使ったツール");summary.style.cssText="cursor:pointer;font-weight:650;margin:8px 0";detail.append(summary);
 const body=node("div");detail.append(body);panel.append(detail,message);
 const list=(label,values)=>{const group=node("div");group.style.cssText="margin:8px 0";group.append(node("strong",label));const links=node("ul");links.style.cssText="display:flex;flex-wrap:wrap;gap:4px 18px;list-style:none;padding:0;margin:5px 0";for(const s of values){const li=node("li");if(s===ctx.slug){li.append(node("span",catalog[s]+"（現在）"));li.setAttribute("aria-current","page")}else li.append(link(s));links.append(li)}if(!values.length)group.append(node("p","まだありません。"));else group.append(links);body.append(group)};
 function draw(){body.replaceChildren();const isFav=ctx.slug&&state.favorites.includes(ctx.slug);fav.textContent=isFav?"★ お気に入りから外す":"☆ お気に入りに追加";fav.setAttribute("aria-pressed",String(!!isFav));fav.disabled=!available;
 if(ctx.slug){const config=activeConfig&&activeConfig.slug===ctx.slug?activeConfig:null,ins=Object.keys(config?.inbound||{}).filter(known),outs=(config?.out||[]).map(x=>x[0]).filter(known);
 if(ins.length)list("このツールに直接引き継げる元ツール（移動リンク）",ins);
 if(outs.length)list("結果を直接引き継げるツール（移動リンク）",outs);
 if(ins.length||outs.length)body.append(node("p","データを渡す場合は、元ツールで計算後に「次のツールへ直接引き継ぐ」を使ってください。この案内のリンクは画面移動のみです。"));
 else body.append(node("p","このツールからの直接データ転送はありません。関連ツールは必要に応じて開いてください。"));
 const related=workflows.filter(w=>w.steps.includes(ctx.slug)),relatedSlugs=[...new Set(related.flatMap(w=>w.steps))].filter(s=>s!==ctx.slug&&!ins.includes(s)&&!outs.includes(s)).slice(0,8);
 if(relatedSlugs.length)list("同じ業務で使うツール（移動のみ）",relatedSlugs);
 const row=node("div");row.style.cssText="display:flex;gap:6px 14px;flex-wrap:wrap;margin:8px 0";for(const slug of [...new Set(related.flatMap(w=>w.business))])row.append(navLink("business/"+slug+"/",businessNames[slug]+"の業務一覧"));if(row.children.length)body.append(row);
 }
 list("お気に入り",state.favorites);
 if(state.historyEnabled)list("最近使ったツール",state.recent);
 const actions=node("div");actions.style.cssText="display:flex;gap:8px;flex-wrap:wrap";const toggle=b("ogbHistoryToggle",state.historyEnabled?"利用履歴を停止・削除":"利用履歴を有効にする"),clear=b("ogbHistoryClear","利用履歴を消去"),reset=b("ogbFavoritesClear","お気に入りをすべて外す");toggle.disabled=!available;clear.disabled=!available||!state.recent.length;reset.disabled=!available||!state.favorites.length;
 toggle.onclick=()=>{const old=readState();const next={...old,historyEnabled:!old.historyEnabled,recent:!old.historyEnabled&&ctx.slug?[ctx.slug]:[]};if(saveState(next)){message.textContent=next.historyEnabled?"利用履歴を有効にしました。":"利用履歴を停止し、履歴を消去しました。";draw()}else message.textContent="端末内保存を利用できません。"};
 clear.onclick=()=>{const old=readState();if(saveState({...old,recent:[]})){message.textContent="利用履歴を消去しました。";draw()}};
 reset.onclick=()=>{if(!confirm("お気に入りをすべて外しますか？"))return;const old=readState();if(saveState({...old,favorites:[]})){message.textContent="お気に入りをすべて外しました。";draw()}};
 actions.append(toggle,clear,reset);body.append(actions,node("p","このブラウザにツール名だけを保存します。入力値・計算結果・ファイルは履歴に含めません。履歴は初期状態では無効です。"));if(!available)message.textContent="端末内保存を利用できません。関連ツールの案内は利用できます。";
 }
 fav.onclick=()=>{const old=readState(),exists=old.favorites.includes(ctx.slug);if(saveState({...old,favorites:exists?old.favorites.filter(s=>s!==ctx.slug):[ctx.slug,...old.favorites]})){message.textContent=exists?"お気に入りから外しました。":"お気に入りに追加しました。";draw()}else message.textContent="端末内保存を利用できません。"};
 detail.open=!!ctx.directory;draw();
 const topNav=node("nav");topNav.id="ogbToolQuickNav";topNav.className="screenOnly";topNav.setAttribute("aria-label","ツール共通のショートカット");topNav.style.cssText="display:flex;gap:6px 12px;flex-wrap:wrap;align-items:center;margin:8px 0 14px;padding:7px 0;border-bottom:1px solid #d8e4e9;font-size:.9em";
 const topSave=b("ogbQuickSave","保存・復元欄へ"),topRestore=b("ogbQuickRestore","保存済み入力を確認"),topTransfer=b("ogbQuickTransfer","引継ぎデータを確認"),topWork=b("ogbQuickWork","使用中の業務・進捗"),topMore=navLink("#ogbToolNavigation","関連ツール・お気に入り");
 topMore.href="#ogbToolNavigation";topMore.onclick=e=>{e.preventDefault();detail.open=true;revealToolTarget(panel)};topNav.append(navLink("#tool-directory","全ツール検索"),topSave,topRestore,topTransfer,topWork,topMore);
 const quickInfo=draftRegistry[ctx.slug];
 const directSave=b("ogbQuickSaveNow","今の入力を保存"),directRestore=b("ogbQuickRestoreNow","保存内容を復元");topSave.after(directSave);topRestore.after(directRestore);directSave.hidden=directRestore.hidden=true;
 const manualSaveId=quickInfo?.kind==="ledger"&&ctx.slug==="side-job-ledger"?"save":quickInfo&&["restaurantClose","restaurantShift","restaurantDaily","restaurantStock","recipeBook","restaurantMenu"].includes(quickInfo.kind)?"save":quickInfo&&["csv","tax","row","ledger","profit","form","expense"].includes(quickInfo.kind)?savedControlId(quickInfo):null;
 function actOnDraft(id){const target=document.getElementById(id);if(!target||target.tagName!=="BUTTON"||target.disabled)return;revealToolTarget(target,true);target.click();queueMicrotask(refreshTopDraft)}
 directSave.onclick=()=>actOnDraft(manualSaveId);directRestore.onclick=()=>actOnDraft(quickInfo?.restore);
 topSave.hidden=!quickInfo;topSave.textContent=quickInfo?.kind==="product"?"登録商品一覧へ":"保存・復元欄へ";
 topSave.onclick=()=>{const target=document.getElementById(savedControlId(quickInfo))||document.getElementById(quickInfo?.restore);if(!revealToolTarget(target,true))message.textContent="保存・復元欄を確認してください。"};
 topRestore.onclick=()=>{const target=document.getElementById(quickInfo?.restore);if(!revealToolTarget(target,true))message.textContent="保存・復元欄を確認してください。"};
 topTransfer.onclick=()=>revealToolTarget(document.getElementById("handoffAccept"),true);topWork.onclick=()=>revealToolTarget(document.getElementById("ogbWorkMark"),true);
 function refreshTopDraft(){if(!ctx.slug)return;let meta=null;try{if(quickInfo)meta=draftMeta(localStorage.getItem(quickInfo.key),quickInfo.kind)}catch{}const saveTarget=document.getElementById(manualSaveId),restoreTarget=document.getElementById(quickInfo?.restore);directSave.hidden=!(saveTarget?.tagName==="BUTTON");directSave.disabled=!!saveTarget?.disabled;directRestore.hidden=meta?.state!=="saved"||restoreTarget?.tagName!=="BUTTON";directRestore.disabled=!!restoreTarget?.disabled;topRestore.hidden=!meta;topRestore.textContent=meta?.state==="check"?"保存データの形式を確認":quickInfo?.kind==="product"?"保存済み台帳を確認":"保存済み入力を確認";topTransfer.hidden=!document.getElementById("handoffAccept")||document.getElementById("handoffIn")?.hidden===true;topWork.hidden=!document.getElementById("ogbCurrentWork")}
 if(ctx.slug){const commonStyle=node("style");commonStyle.id="ogbCommonNavStyle";commonStyle.textContent="@media screen and (max-width:650px){#ogbToolQuickNav button,#ogbToolQuickNav a{min-height:44px;display:inline-flex;align-items:center;box-sizing:border-box}#ogbToolQuickNav [hidden]{display:none!important}}#ogbToolQuickNav a:focus-visible,#ogbToolQuickNav button:focus-visible{outline:3px solid #d28a00;outline-offset:2px}@media print{#ogbToolQuickNav,#ogbToolNavigation,#ogbCommonSkip{display:none!important}}";document.head.append(commonStyle);if(!main.id)main.id="main";if(!document.querySelector('a[href="#main"]')){const skip=node("a","本文へ移動");skip.href="#main";skip.id="ogbCommonSkip";skip.style.cssText="position:absolute;left:8px;top:8px;z-index:10000;background:white;color:#075e78;padding:8px;transform:translateY(-200%);";skip.addEventListener("focus",()=>skip.style.transform="translateY(0)");skip.addEventListener("blur",()=>skip.style.transform="translateY(-200%)");document.body.prepend(skip)}const title=main.querySelector("h1")||main.querySelector("h2");if(title)title.after(topNav);else main.prepend(topNav);const transfer=document.getElementById("handoffIn");if(transfer)new MutationObserver(refreshTopDraft).observe(transfer,{attributes:true,attributeFilter:["hidden"],childList:true});refreshTopDraft()}
 const heading=main.querySelector("h1")||main.querySelector("h2");if(ctx.directory){const quickEntry=document.getElementById("quick-resume-entry");if(quickEntry)quickEntry.append(quickResume);else main.prepend(quickResume);const target=document.getElementById("tool-directory");if(target){const entry=document.getElementById("saved-work-entry"),workEntry=document.getElementById("workspace-entry");if(entry)entry.append(savedPanel),entry.before(panel);else target.before(panel,savedPanel);if(workEntry)workEntry.append(workPanel);else target.before(workPanel);panel.after(profilePanel);}else main.prepend(panel,profilePanel,savedPanel,workPanel);refreshSaved()}else if(document.getElementById("tool-navigation-entry"))document.getElementById("tool-navigation-entry").append(panel);else if(ctx.slug)main.append(panel);else if(heading)heading.after(panel);else main.prepend(panel);
 if(ctx.business){const entry=document.getElementById("business-start-entry");if(entry){entry.append(businessStart);if(location.hash==="#business-start-entry")for(let el=entry.parentElement;el;el=el.parentElement)if(el.tagName==="DETAILS")el.open=true}else panel.after(businessStart)}
 if(ctx.directory||ctx.slug||ctx.business)reloadWork(true);mountRestaurantSetup();if(ctx.slug){refreshTopDraft();new MutationObserver(refreshTopDraft).observe(panel,{childList:true});}

 if(ctx.directory&&globalThis.OGBFiscalArchive){
  const api=OGBFiscalArchive,yearPanel=node("section");yearPanel.id="fiscal-year-archive-entry";yearPanel.style.cssText=profilePanel.style.cssText;
  const title=node("h2","年度別保存・新年度の準備");title.style.cssText="font-size:1.15em;margin:0 0 8px";
  const info=node("p"),status=node("p"),records=node("div"),save=b("ogbFiscalArchiveSave","現在の保存データを年度別に保管"),reload=b("ogbFiscalArchiveRefresh","保管一覧を更新"),next=b("ogbFiscalNextYear","次の事業年度へ切り替え");info.id="ogbFiscalArchivePeriod";status.id="ogbFiscalArchiveStatus";status.setAttribute("role","status");records.id="ogbFiscalArchiveList";let busy=false,items=[],generation=0;
  function period(){const profile=readProfile(localStorage);if(!profile)throw Error("先に事業者基本設定を保存してください。");return {profile,year:fiscalPeriod(profile,profile.reference||localWorkDay())}}
  const fmt=x=>x.start+" ～ "+x.end,downloadName=x=>"OGB-年度保管-"+x.end+"-"+x.id.slice(0,8)+"."+x.ext;
  function controls(){save.disabled=next.disabled=reload.disabled=busy;for(const e of records.querySelectorAll("button"))e.disabled=busy;try{const {year}=period();info.textContent="現在の管理期間："+fmt(year);next.disabled=busy||!items.some(x=>x.start===year.start&&x.end===year.end)}catch(e){info.textContent=e.message;save.disabled=next.disabled=true}}
  async function refresh(){const g=++generation;try{const list=await api.list();if(g!==generation)return;items=list;records.replaceChildren();if(!items.length)records.append(node("p","保管済みの年度ファイルはありません。"));for(const item of items){const row=node("div"),caption=node("strong",fmt(item)),meta=node("p",new Date(item.at).toLocaleString("ja-JP")+" ／ ツール "+item.tools+"種類・領収書 "+item.receipts+"件・科目学習 "+item.learning+"件 ／ "+(item.bytes/1024/1024).toFixed(2)+" MB"),dl=b("ogbFiscalDownload-"+item.id,"ファイルを保存"),restore=b("ogbFiscalRestore-"+item.id,"復元内容を確認"),remove=b("ogbFiscalRemove-"+item.id,"保管一覧から削除");row.style.cssText="border-top:1px solid #d8e4e9;padding:10px 0;overflow-wrap:anywhere";row.dataset.fiscalArchive=item.id;row.append(caption,meta,dl,restore,remove);records.append(row);
    dl.onclick=()=>run(async()=>{const {blob}=await api.get(item.id),url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download=downloadName(item);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent="ファイルのダウンロードを開始しました。保存先を確認してください。"});
    restore.onclick=()=>run(async()=>{const {blob}=await api.get(item.id);backup.open=true;await readBackup(blob);backup.scrollIntoView({block:"start"});status.textContent="一括バックアップの復元確認画面を開きました。既存データは上書きしません。"});
    remove.onclick=()=>run(async()=>{if(!confirm(fmt(item)+" のこの保管コピーを削除しますか？ 必要なファイルを端末に保存済みか確認してください。現在の業務データには影響しません。"))return;await api.remove(item.id,item.hash);await refresh();status.textContent="選択した保管コピーのみ削除しました。"});
   }}catch(e){if(g!==generation)return;items=[];records.replaceChildren(node("p","年度保存を読み込めません。"+e.message));status.textContent=e.message}finally{controls()}}
  async function run(fn){if(busy)return;busy=true;controls();try{await fn()}catch(e){status.textContent=e.message}finally{busy=false;controls()}}
  function completeSnapshot(){const d=makeBackup(localStorage,"all");if(d.skipped.length||d.workspaceSkipped||d.settingsSkipped.length)throw Error("形式を確認できない保存データがあります。一括バックアップ画面で確認してから年度保存してください。");return d}
  const comparable=d=>{const x=JSON.parse(d.text);delete x.createdAt;return JSON.stringify(x)};
  save.onclick=()=>run(async()=>{const {year}=period();if(!confirm(fmt(year)+" の年度保管コピーを作成します。日付で絞り込まず、このブラウザの保存済み業務データと共有領収書保管庫全体をコピーします。未保存入力は先に保存してください。元データは変更しません。"))return;status.textContent="保存データ・領収書を確認しています。";const d=completeSnapshot(),receipt=await receiptApi.capture(d.text);if(comparable(d)!==comparable(completeSnapshot()))throw Error("保存中に業務データが更新されました。再試行してください。");if(!d.entries.length&&!d.workspace?.sets.length&&!receipt)throw Error("業務データがありません。先に各ツールで保存してください。");const blob=receipt?receipt.blob:new Blob([d.text],{type:"application/json"});await api.save(year,blob,{tools:d.entries.length,receipts:receipt?.count||0,learning:receipt?.learning||0,ext:receipt?"ogbbiz":"json"});await refresh();status.textContent="年度保管コピーを追加しました。現在の業務データは変更していません。端末外にもファイルを保存してください。"});
  next.onclick=()=>run(async()=>{const {profile,year}=period(),matching=items.find(x=>x.start===year.start&&x.end===year.end);if(!matching)throw Error("先に現在の年度の保管コピーを作成してください。");const raw=localStorage.getItem(profileKey);await api.get(matching.id);const d=new Date(year.end+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+1);const reference=d.toISOString().slice(0,10),p=cleanProfile({...profile,reference}),nextYear=fiscalPeriod(p,reference);if(!confirm("管理対象期間を "+fmt(nextYear)+" に変更します。保存済みの台帳・在庫・経費・残高は消去も繰越計算もしません。必要なツールで対象期間を確認してください。"))return;if(localStorage.getItem(profileKey)!==raw)throw Error("事業者設定が更新されました。再確認してください。");localStorage.setItem(profileKey,JSON.stringify(p));loadProfile();document.dispatchEvent(new Event("ogb:business-profile-changed"));status.textContent="管理対象期間を "+fmt(nextYear)+" に変更しました。前年度の保管コピーと現在の業務データは維持されています。"});
  reload.onclick=()=>run(refresh);yearPanel.append(title,node("p","年度名付きで、その時点の保存済みデータ全体を保管します。年度内の取引だけを自動抽出する機能ではありません。保管コピーはこのブラウザ内に保存され、通常の一括バックアップには含まれません。必要な年度ファイルを個別にダウンロードしてください。"),info,save,next,reload,node("p","保管コピーは暗号化されません。パスワード付きファイルは一括バックアップ画面で作成してください。次年度への切り替えは管理期間のみ変更し、既存の台帳や取引を消去しません。"),records,status);profilePanel.after(yearPanel);document.addEventListener("ogb:business-profile-changed",controls);window.addEventListener("storage",e=>{if(e.key===profileKey||e.key===null)controls()});refresh();
 }


 if(ctx.directory){
  const closePanel=node("section");closePanel.id="fiscal-close-entry";closePanel.style.cssText=profilePanel.style.cssText;const closeTitle=node("h2","年度締め・翌期繰越");closeTitle.style.cssText="font-size:1.15em;margin:0 0 8px";
  const closePeriod=node("select"),closeStatus=node("p"),closeSummary=node("p"),closeForm=node("div"),closeSave=b("ogbCloseSave","年度締めを保存"),closeReload=b("ogbCloseReload","保存内容を読み直す");closePeriod.id="ogbClosePeriod";closeStatus.id="ogbCloseStatus";closeStatus.setAttribute("role","status");closeSummary.id="ogbCloseSummary";
  const wrap=(caption,el)=>{const l=node("label",caption);l.htmlFor=el.id;l.style.cssText="display:block;margin:8px 0";l.append(el);return l};closePeriod.style.cssText="display:block;max-width:100%;font:inherit;padding:6px";const checks=Object.entries(closeChecks).map(([id,label])=>{const el=node("input");el.type="checkbox";el.id="ogbClose-"+id;el.style.cssText="width:auto;margin:0 8px 0 0";const l=node("label");l.style.cssText="display:block;margin:8px 0";l.append(el,document.createTextNode(label));closeForm.append(l);return [id,el]});
  const amounts=[["cash","確認済み現金・預金残高（円）"],["stock","棚卸資産評価額（円）"],["receivable","未入金の売掛金残高（円）"],["payable","未払いの買掛金残高（円）"]].map(([id,label])=>{const e=node("input");e.id="ogbCloseAmount-"+id;e.inputMode="numeric";e.maxLength=16;e.style.cssText="display:block;width:100%;max-width:300px;font:inherit;padding:6px;box-sizing:border-box";closeForm.append(wrap(label,e));return [id,e]});
  const memo=node("textarea");memo.id="ogbCloseNote";memo.maxLength=500;memo.rows=3;memo.style.cssText="display:block;width:100%;max-width:600px;box-sizing:border-box";closeForm.append(wrap("確認事項・未完了事項（任意）",memo));let baseline=null,periods=[],active=null,dirty=false;
  const id=x=>x.start+"/"+x.end,fmt=x=>x.start+" ～ "+x.end;
  function summary(){const n=checks.filter(([,e])=>e.checked).length;closeSummary.textContent=n+" / "+checks.length+"項目確認済み"+(dirty?" ／ 未保存の変更あり":"");}
  function show(){active=periods.find(x=>id(x)===closePeriod.value)||null;const old=readClose(localStorage).records.find(x=>active&&id(x)===id(active));for(const [k,e] of checks)e.checked=old?.done.includes(k)||false;for(const [k,e] of amounts)e.value=old?.[k]||"";memo.value=old?.note||"";dirty=false;closeSave.disabled=!active;closeForm.hidden=!active;summary()}
  function refresh(){try{baseline=localStorage.getItem(closeKey);const list=readClose(localStorage).records,prev=closePeriod.value;let current=null;try{current=currentFiscal()}catch{}periods=[...list];if(current&&!periods.some(x=>id(x)===id(current)))periods.push(current);periods.sort((a,b)=>b.end.localeCompare(a.end));closePeriod.replaceChildren();for(const p of periods){const o=node("option",fmt(p)+(current&&id(p)===id(current)?"（現在の管理期間）":""));o.value=id(p);closePeriod.append(o)}if(periods.some(p=>id(p)===prev))closePeriod.value=prev;else if(current)closePeriod.value=id(current);closePeriod.disabled=!periods.length;show();closeStatus.textContent=periods.length?"未入力の残高は空欄のままにしてください。":"先に事業者基本設定を保存してください。"}catch(e){closeSave.disabled=true;closeForm.hidden=true;closeStatus.textContent=e.message}}
  closeForm.addEventListener("input",()=>{dirty=true;summary()});closePeriod.onchange=()=>{if(dirty&&!confirm("未保存の変更を破棄して年度を変更しますか？")){closePeriod.value=id(active);return}refresh()};closeReload.onclick=()=>{if(!dirty||confirm("未保存の変更を破棄しますか？"))refresh()};
  closeSave.onclick=()=>{try{if(!active)throw Error("事業年度を選択してください。");if(localStorage.getItem(closeKey)!==baseline)throw Error("別画面で年度締めが更新されました。読み直してください。");const old=readClose(localStorage),values=Object.fromEntries(amounts.map(([k,e])=>[k,closeAmount(e.value.trim())])),record={start:active.start,end:active.end,done:checks.filter(([,e])=>e.checked).map(([k])=>k),...values,note:memo.value,at:new Date().toISOString()};if(record.done.includes("cash")&&record.cash==="")throw Error("現預金確認済みにする場合は実残高を入力してください。");const next=cleanClose({version:1,records:[...old.records.filter(x=>id(x)!==id(record)),record]});localStorage.setItem(closeKey,JSON.stringify(next));refresh();closeStatus.textContent="年度締め・期末残高を保存しました。元の台帳は変更していません。"}catch(e){closeStatus.textContent=e.message}};
  closePanel.append(closeTitle,node("p","年度締めの進捗と実際に照合した残高を記録します。自動で締め処理や会計仕訳は行いません。過去の年度も保持します。残高・チェック内容は業種別バックアップにも共通設定として含まれます。"),wrap("対象事業年度",closePeriod),closeForm,closeSummary,closeSave,closeReload,closeStatus);
  const links=node("p");links.append(navLink("inventory-movement/","在庫繰越CSV"),document.createTextNode(" ／ "),navLink("receivables-report/","売掛金繰越CSV"),document.createTextNode(" ／ "),navLink("supplier-payment-reconcile/","買掛金繰越CSV"),document.createTextNode(" ／ "),navLink("cash-flow-planner/","現預金の繰越"));closePanel.append(links);
  (byId("fiscal-year-archive-entry")||profilePanel).after(closePanel);refresh();document.addEventListener("ogb:business-profile-changed",()=>{if(!dirty)refresh();else closeStatus.textContent="事業年度が変更されました。保存または読み直してください。"});window.addEventListener("storage",e=>{if(e.key===closeKey||e.key===profileKey||e.key===null){if(!dirty)refresh();else closeStatus.textContent="別画面で設定が変更されました。読み直してください。"}})
 }
 if(ctx.slug==="cash-flow-planner"){
  const opening=byId("opening"),start=byId("start");if(opening&&start){const box=node("div"),btn=b("ogbApplyOpeningCash","確認済み期末現預金を期首残高に反映"),msg=node("p");msg.id="ogbOpeningCashStatus";msg.setAttribute("role","status");box.style.cssText="margin:8px 0";box.append(btn,msg);(opening.closest("label")||opening).after(box);
   btn.onclick=()=>{try{const year=currentFiscal();if(!year.start.endsWith("-01")||start.value!==year.start.slice(0,7))throw Error("事業年度の開始月と資金繰りの開始月を一致させてください。");const record=openingCash(localStorage,year.start);if(!confirm(record.end+" の確認済み現預金 "+Number(record.cash).toLocaleString("ja-JP")+"円を期首残高に反映しますか？ 入出金予定は変更しません。"))return;const auto=byId("csvDraftAuto");if(auto?.checked){auto.checked=false;auto.dispatchEvent(new Event("change",{bubbles:true}))}opening.value=record.cash;opening.dispatchEvent(new Event("input",{bubbles:true}));msg.textContent="確認済み残高を入力欄に反映しました。計画を確認してから保存してください。"}catch(e){msg.textContent=e.message}}
  }
 }

 if(ctx.slug){drawCurrentDraft();document.addEventListener("ogb:draft-changed",()=>{drawCurrentDraft();refreshTopDraft()});document.addEventListener("click",e=>{const info=draftRegistry[ctx.slug];if(!info)return;const id=e.target?.id;if(id===info.restore||id===info.remove||["csvDraftSave","taxDraftSave","rowDraftSave","draftSave","profitDraftSave","formDraftSave","expenseDraftSave","save","clear"].includes(id))queueMicrotask(()=>{drawCurrentDraft();refreshTopDraft()})});document.addEventListener("change",e=>{if(e.target?.id==="csvDraftAuto"||e.target?.id==="ogbGridAuto")queueMicrotask(drawCurrentDraft)});}
 window.addEventListener("storage",e=>{if(e.key===workKey||e.key===null)reloadWork();if(e.key===navKey||e.key===null){state=readState();draw()}if(e.key===null||Object.values(draftRegistry).some(x=>x.key===e.key)){if(ctx.directory){refreshSaved();drawWork();drawQuickResume()}if(ctx.slug)drawCurrentDraft()}});
 window.addEventListener("pageshow",()=>{if(ctx.directory||ctx.slug||ctx.business)reloadWork();if(ctx.directory){refreshSaved();drawWork();drawQuickResume()}if(ctx.slug)drawCurrentDraft()});
 window.addEventListener("focus",()=>{if(ctx.directory||ctx.slug||ctx.business)reloadWork();if(ctx.directory){refreshSaved();drawQuickResume()}if(ctx.slug)drawCurrentDraft()});
 if(ctx.slug)window.addEventListener("hashchange",()=>{const hash=location.hash.slice(1),info=draftRegistry[ctx.slug];if(info&&[info.restore,info.remove,savedControlId(info)].includes(hash))revealToolTarget(document.getElementById(hash),false)});
 if(ctx.directory){const openBackup=()=>{if(["#ogbBackupPanel","#backup-entry"].includes(location.hash)){backup.open=true;requestAnimationFrame(()=>revealToolTarget(backup,false))}};window.addEventListener("hashchange",openBackup);openBackup()}
 const fragment=location.hash.slice(1);if((fragment==="ogbSavedData"||fragment==="workspace-entry"||fragment==="quick-resume-entry")&&ctx.directory||fragment==="business-start-entry"&&ctx.business||ctx.slug&&draftRegistry[ctx.slug]?.restore===fragment)requestAnimationFrame(()=>revealToolTarget(document.getElementById(fragment),false));
}
if(typeof document!=="undefined"){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",renderNavigation,{once:true});else queueMicrotask(renderNavigation)}


function chooseHandoff(data,groups){
 const panel=byId("handoffIn"),accept=byId("handoffAccept");
 let box=byId("ogbHandoffChoice");
 if(!box){box=node("div");box.id="ogbHandoffChoice";box.style.cssText="margin:8px 0;padding:8px;border:1px solid #d8e4e9;border-radius:6px";
  box.append(node("p","反映する内容を選んでください。まだ入力は変更していません。"));
  for(const group of groups){const select=node("select");select.id=group.id;select.style.cssText="display:block;max-width:100%;margin:4px 0";const blank=node("option","選択してください");blank.value="";select.append(blank);for(const [value,label] of group.options){const option=node("option",label);option.value=value;select.append(option)}const label=node("label",group.label);label.htmlFor=select.id;label.append(select);box.append(label)}
  accept.before(box);accept.textContent="選択した内容を反映";return null;
 }
 const selections=groups.map(g=>byId(g.id)?.value);
 if(selections.some((v,i)=>!groups[i].options.some(o=>o[0]===v)))throw Error("反映する内容を選択してください。");
 return selections;
}

function readProductCatalog(raw){if(raw===null)return [];if(typeof raw!=="string"||raw.length>2000000)throw Error("商品台帳を確認できません。");const list=JSON.parse(raw),seen=new Set(),states=["準備中","出品中","販売終了","出品停止"];if(!Array.isArray(list)||list.length>1000)throw Error("商品台帳の形式が不正です。");for(const r of list){if(!Array.isArray(r)||r.length!==6||r.some(v=>typeof v!=="string"||/[\r\n\t]/.test(v)||v!==v.trim())||!r[0]||!r[1]||r[0].length>100||r[1].length>500||r[4].length>100||/^[=+@-]/.test(r[0])||seen.has(r[0])||!states.includes(r[5])||![r[2],r[3]].every(v=>v===""||/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))))throw Error("商品台帳の形式が不正です。");seen.add(r[0])}return list}
function mountProductPicker(id,config,apply){const root=byId(id);if(!root)return;const label=node("label","登録済みの商品を選ぶ"),select=node("select"),status=node("p"),buttonEl=button(id+"Apply",config.action);select.id=id+"Choice";label.htmlFor=select.id;status.id=id+"Status";status.setAttribute("role","status");root.className="product-picker";root.append(label,select,buttonEl,status);let snapshot=null,list=[];function refresh(){const old=select.value;select.replaceChildren();const blank=node("option","商品を選択してください");blank.value="";select.append(blank);try{snapshot=localStorage.getItem("ogb-product-ledger-v1");list=readProductCatalog(snapshot).filter(config.accept||(()=>true));for(const r of list){const option=node("option",r[1]+" ／ "+r[0]+(r[2]===""?"":" ／ 原価 "+Number(r[2]).toLocaleString("ja-JP")+"円"));option.value=r[0];select.append(option)}select.value=list.some(r=>r[0]===old)?old:"";root.hidden=!list.length;status.textContent="商品台帳から読み取った情報です。元の台帳は変更しません。"}catch(e){list=[];root.hidden=false;status.textContent=e.message}buttonEl.disabled=!select.value}select.onchange=()=>{buttonEl.disabled=!select.value};buttonEl.onclick=()=>{try{if(localStorage.getItem("ogb-product-ledger-v1")!==snapshot){refresh();throw Error("商品台帳が更新されました。商品を確認して選び直してください。")}const r=list.find(r=>r[0]===select.value);if(!r)throw Error("商品を選んでください。");const message=apply(r);if(message!==false)status.textContent=message||"商品情報を反映しました。"}catch(e){status.textContent=e.message}};window.addEventListener("storage",e=>{if(e.key==="ogb-product-ledger-v1"||e.key===null)refresh()});refresh()}
function readSalarySlip(data){const lines=data.csv.trimEnd().split(/\r?\n/);if(lines.length!==2||lines[0]!=="対象年,給与収入,給与所得,源泉徴収税額,未調整給与収入,勤務先数,主たる給与年末調整,源泉徴収対象")throw Error("源泉徴収票集計の形式を確認してください。");const r=lines[1].split(",");if(r.length!==8||r[0]!=="2026"||r.slice(1,6).some(v=>!/^\d{1,9}$/.test(v))||!["yes","no"].includes(r[6])||!["yes","no"].includes(r[7]))throw Error("年度・集計値を確認してください。");const [gross,income,withheld,unadjusted,count]=r.slice(1,6).map(Number);if(gross<=0||gross>100000000||income>gross||withheld>gross||unadjusted>gross||count<1||count>30||(r[6]==="no"&&unadjusted!==gross)||(r[6]==="yes"&&(unadjusted>=gross||(count===1&&unadjusted!==0)||(count>1&&unadjusted===0))))throw Error("給与の集計値に矛盾があります。");return {gross,income,withheld,unadjusted,count,adjusted:r[6],subject:r[7]}}
window.OGBToolHandoff={init,chooseHandoff,sendPayload,mountProductPicker,readSalarySlip,fiscalPeriod,readProfile,exportCarryover};
})();