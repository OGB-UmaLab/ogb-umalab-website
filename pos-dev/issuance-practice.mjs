// Isolated synthetic issuance UI. Only explicitly marked practice printing.
import {openJournal} from "./journal.mjs";
import {issuerAtDate} from "./core.mjs";
import {decodeIssuanceBackup,issuanceBackupSummary,decodeIssuancePeriodBackup,ISSUANCE_BACKUP_FILE_BYTES,validateIssuancePeriodTransport,packIssuancePeriods,unpackIssuancePeriods,isIssuancePackage} from "./issuance-backup.mjs";
import {buildTransfer,packetText} from "./transfer.mjs";
import {issuancePrintPaper,layoutVerifiedIssuanceHistory,renderIssuancePrintModel,defaultIssuancePrintPreferences,validateIssuancePrintPreferences,updateIssuancePrintPreferences} from "./issuance-print.mjs";
const $=id=>document.getElementById(id),registerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",name="ogb-pos-development-tax-issuance-ui-v1",marker="ogb-pos-issuance-ui-v1",opts={registerId,name,experimentalTax:true,experimentalPartialReturn:true,experimentalIssuance:true},nf=new Intl.NumberFormat("ja-JP"),yen=n=>nf.format(n)+"円";
const printPreferenceKey="ogb-pos-issuance-print-settings-v1",backupCheckKey="ogb-pos-issuance-last-backup-check-v1",backupCountsKey="ogb-pos-issuance-last-backup-counts-v1",backupPendingKey="ogb-pos-issuance-backup-record-pending-v1";
let closedDay=false,currentCounts=null,currentFingerprint=null,backupContentFailed=false,backupRecordFailed=false,recoveryItems=null,backupFileAwaitingVerification=false,backupVerifyFailure=null;
let backupRecordRevision=0,backupRecordExternalChange=false,backupRecordRecovery=null;
let registerReloadRequired=false;
const validFingerprint=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
// Treat the timestamp and metadata as one logical record. Do not present
// a partially written, malformed or future timestamp as a trusted history.
function parseBackupRecord(snapshot){
 const invalid={last:null,counts:null,interrupted:false,invalid:true};
 try{
  const [at,raw,pending]=JSON.parse(snapshot);
  if(pending!==null||(at===null)!==(raw===null))return {...invalid,interrupted:true,invalid:false};
  if(at===null)return {last:null,counts:null,interrupted:false,invalid:false};
  if(typeof at!=="string"||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at||Date.parse(at)>Date.now())return invalid;
  const counts=JSON.parse(raw);
  if(counts?.at!==at||!Number.isSafeInteger(counts.transactions)||counts.transactions<0||!Number.isSafeInteger(counts.issuanceEvents)||counts.issuanceEvents<0)return invalid;
  // Older records may legitimately lack a fingerprint; they are historical only.
  if(Object.hasOwn(counts,"fingerprint")&&!validFingerprint(counts.fingerprint))return invalid;
  return {last:at,counts,interrupted:false,invalid:false}
 }catch{return invalid}
}
function readBackupRecord(){
 try{return parseBackupRecord(backupRecordSnapshot())}
 catch{return {last:null,counts:null,interrupted:false,invalid:true}}
}
function renderBackupReminder(){
 const {last,counts,interrupted,invalid}=readBackupRecord();
 $("issueBackupLastCheck").textContent=interrupted||invalid?"保存ファイルの照合日時は確認できません。":last?"最後の保存ファイル照合："+new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",dateStyle:"medium",timeStyle:"short"}).format(new Date(last))+"（照合時点の記録）":"保存ファイルの照合日時は記録されていません。";
 const countChanged=!!(counts&&currentCounts&&(counts.transactions!==currentCounts.transactions||counts.issuanceEvents!==currentCounts.issuanceEvents));
 const contentChanged=!!(validFingerprint(counts?.fingerprint)&&validFingerprint(currentFingerprint)&&counts.fingerprint!==currentFingerprint);
 const contradictory=!!(countChanged&&validFingerprint(currentFingerprint)&&counts?.fingerprint===currentFingerprint);
 const storagePending=migrationLayoutRecheckRequired;
 const changed=!storagePending&&!contradictory&&!invalid&&!interrupted&&!backupRecordExternalChange&&(countChanged||contentChanged);
 const uncertain=storagePending||contradictory||invalid||interrupted||backupRecordExternalChange||backupContentFailed||backupRecordFailed||!!(last&&!validFingerprint(counts?.fingerprint));
 const matched=!changed&&!uncertain&&!!last&&validFingerprint(counts?.fingerprint)&&counts.fingerprint===currentFingerprint;
 // Never leave a previous success notice beside an unconfirmed status.
 // Keep failure details and restore completion notices intact.
 if(!matched&&$("issueBackupStatus").textContent.startsWith("完全一致を確認"))backupNotice("");
 const recoveryNote=backupRecordRecovery==="preserved"&&!invalid&&!interrupted&&!backupRecordExternalChange?" 変更前の照合記録が保持されていることを確認しました。":backupRecordRecovery==="unconfirmed"?" 変更前の照合記録を保持できたか確認できません。":"";
 const status=$("issueBackupCheckState");
 status.textContent=storagePending?"保管状態が未確認です。先に保管状況を更新してください。":backupRecordFailed?"照合記録を端末に保存できませんでした。保存ファイルは再照合できます。"+recoveryNote:interrupted?"照合記録の保存が途中で中断された可能性があります。保存ファイルを再照合してください。":invalid?"照合記録に異常があります。現在の内容は未確認です。保存ファイルを再照合してください。":contradictory?"照合記録の件数と内容が矛盾しています。保存ファイルを再照合してください。":backupRecordExternalChange?"別画面で照合記録が変更されました。再読込して確認してください。":backupContentFailed?"保存対象の内容を確認できませんでした。再読込または保存ファイルの照合を行ってください。":changed?"前回照合時から保存対象が変更されています。":!last?"保存ファイルを照合していません。":!validFingerprint(counts?.fingerprint)?"以前の照合記録のため現在の内容は未確認です。保存ファイルを再照合してください。":!validFingerprint(currentFingerprint)?"現在の内容は未確認です。必要に応じて再読込してください。":"直近の内容確認では前回の照合記録と一致しました。";
 $("issueBackupChanges").hidden=!changed||locked;
 $("issueBackupReminder").hidden=(!closedDay&&!changed&&!uncertain&&!backupFileAwaitingVerification&&!backupVerifyFailure)||locked;
 $("issueBackupWorkflow").textContent=storagePending?"先に保管状態を再確認してください。保存・照合は再確認後に行えます。":backupRecordFailed?"保存ファイルの内容は一致しましたが、照合記録の保存を完了できませんでした。"+recoveryNote+" 保存したファイルを再照合してください。":interrupted?"照合記録が未完了です。復元や取引の再実行は不要です。保存したファイルを再照合してください。":backupRecordExternalChange?"別画面で照合記録が変更されたため、現在の一致状態は未確認です。再読込して確認してください。":backupVerifyFailure?("今回の照合は未完了です。"+backupVerifyFailure+" 前回の照合記録は更新していません。"):backupFileAwaitingVerification?"保存操作済み・保存ファイルの照合待ち。実際に保存されたファイルを選んで確認してください。":changed?"新しいバックアップが必要です。":uncertain?"保存状態の再確認が必要です。":matched?"直近の内容確認は照合記録と一致しています。保存先のファイルが残っていることも確認してください。":!last?"バックアップの保存と照合が必要です。":"現在の内容が前回の保存ファイルと一致するか再確認してください。";
 $("issueBackupReminderText").textContent=changed?(countChanged?"前回のバックアップ照合後に取引・帳票履歴の件数が変わりました。新しいバックアップを保存してください。":"前回のバックアップ照合後に保存対象の内容が変わりました。新しいバックアップを保存してください。"):uncertain?"バックアップの確認状況を確かめてください。"+status.textContent:"営業終了後はバックアップを端末外に保存してください。保存したファイルの照合まで行うと、内容を確認できます。";
}
const registerLifecycleLockName="ogb-pos-issuance-register-lifecycle-v1";
async function withRegisterLifecycleLock(fn){
 if(!navigator.locks?.request)throw Error("安全な台帳初期設定・復元・期間別保管移行に対応していないブラウザです。対応ブラウザで操作してください。");
 return navigator.locks.request(registerLifecycleLockName,{mode:"exclusive",ifAvailable:true},lock=>{
  if(!lock)throw Error("別画面で台帳の初期設定・復元を実行中、または期間別保管へ移行中です。処理完了後に再読込してください。");
  return fn()
 })
}
const backupRecordLockName="ogb-pos-issuance-backup-record-v1";
async function withBackupRecordLock(fn){
 // Never wait indefinitely for a suspended tab, and never silently fall
 // back to an unprotected two-key write on an unsupported browser.
 if(!navigator.locks?.request)throw Error("照合記録の安全な保存を利用できません。この環境では照合記録を更新せず、対応ブラウザで再照合してください。");
 return navigator.locks.request(backupRecordLockName,{mode:"exclusive",ifAvailable:true},lock=>{
  if(!lock)throw Error("別画面で照合記録を保存中です。今回の照合記録は更新せず、再照合してください。");
  return fn()
 })
}
function rememberBackupCheck(summary){
 backupVerifyFailure=null;backupFileAwaitingVerification=false;
 currentFingerprint=validFingerprint(summary.fingerprint)?summary.fingerprint:null;
 currentCounts={transactions:summary.transactions,issuanceEvents:summary.issuanceEvents};
 backupContentFailed=false;backupRecordFailed=false;backupRecordExternalChange=false;backupRecordRecovery=null;
 // Mark the update before either legacy key is written. A process that
 // stops before the final removal leaves an incomplete record on restart.
 // All cooperating writers already hold the shared exclusive lock.
 let previous=null,previousAt=null,previousPending=null,previousSnapshot=null,attempted=null,at=null,token=null;
 const restoreKey=(key,value)=>{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)};
 try{
  previousSnapshot=backupRecordSnapshot();
  [previousAt,previous,previousPending]=JSON.parse(previousSnapshot);
  at=new Date().toISOString();token=crypto.randomUUID();
  attempted=JSON.stringify({at,transactions:summary.transactions,issuanceEvents:summary.issuanceEvents,fingerprint:summary.fingerprint});
  localStorage.setItem(backupPendingKey,token);
  // Do not touch either legacy key until the interruption guard is readable.
  if(localStorage.getItem(backupPendingKey)!==token)throw Error("Backup record pending marker not saved");
  localStorage.setItem(backupCountsKey,attempted);
  localStorage.setItem(backupCheckKey,at);
  if(localStorage.getItem(backupPendingKey)!==token||localStorage.getItem(backupCountsKey)!==attempted||localStorage.getItem(backupCheckKey)!==at)throw Error("Backup record changed while saving");
  localStorage.removeItem(backupPendingKey);
  // Successful return from removeItem is not the final commit check.
  // Never claim success with a remaining marker or a changed record.
  if(backupRecordSnapshot()!==JSON.stringify([at,attempted,null]))throw Error("Backup record commit not confirmed");
 }catch{
  if(token!==null)try{
   // A failed call may have changed storage before throwing; conversely
   // a call that returned may have been ignored. Inspect actual values,
   // and restore only our own attempted values under our pending token.
   const storedCounts=localStorage.getItem(backupCountsKey),storedAt=localStorage.getItem(backupCheckKey);
   if(localStorage.getItem(backupPendingKey)===token&&[previous,attempted].includes(storedCounts)&&[previousAt,at].includes(storedAt)){
    if(storedCounts!==previous)restoreKey(backupCountsKey,previous);
    if(storedAt!==previousAt)restoreKey(backupCheckKey,previousAt);
    if(backupRecordSnapshot()===JSON.stringify([previousAt,previous,token]))restoreKey(backupPendingKey,previousPending)
   }
  }catch{/* Leave the pending marker if rollback cannot be completed. */}
  // Distinguish confirmed preservation of a valid old record from an
  // unresolved rollback. Do not infer preservation from a caught error.
  backupRecordRecovery="unconfirmed";
  try{
   const old=parseBackupRecord(previousSnapshot);
   if(old.last&&validFingerprint(old.counts?.fingerprint)&&backupRecordSnapshot()===previousSnapshot)backupRecordRecovery="preserved"
  }catch{/* The recovery outcome remains unconfirmed. */}
  backupRecordFailed=true;currentFingerprint=null;backupFileAwaitingVerification=true;
 }
 renderBackupReminder();
 return !backupRecordFailed
}
function backupRecordSnapshot(){
 return JSON.stringify([localStorage.getItem(backupCheckKey),localStorage.getItem(backupCountsKey),localStorage.getItem(backupPendingKey)])
}
function invalidateExternalBackupRecord(){
 backupRecordRevision++;backupRecordExternalChange=true;currentFingerprint=null;
 if(backupRecordRecovery==="preserved")backupRecordRecovery="unconfirmed";
 if($("issueBackupStatus").textContent.startsWith("完全一致を確認"))backupNotice("別画面で照合記録が変更されました。再読込して確認してください。");
 renderBackupReminder()
}
async function checkBackupContent(){
 const active=db,revision=backupRecordRevision,layoutRevision=migrationNoticeRevision;
 backupContentFailed=false;currentFingerprint=null;
 if(migrationLayoutRecheckRequired){renderBackupReminder();return}
 // Bind the asynchronous fingerprint check to the exact metadata pair read
 // before it started. An intervening storage event or changed pair invalidates it.
 try{
  const snapshot=backupRecordSnapshot(),record=parseBackupRecord(snapshot);
  if(!active||record.interrupted||record.invalid||!validFingerprint(record.counts?.fingerprint)){renderBackupReminder();return}
  const {fingerprint,transactions,issuanceEvents}=await active.readIssuanceBackupFingerprint({includeCounts:true});
  if(!validFingerprint(fingerprint)||!Number.isSafeInteger(transactions)||transactions<0||!Number.isSafeInteger(issuanceEvents)||issuanceEvents<0)throw Error("Invalid verified fingerprint");
  // Startup intentionally remains UI-locked until its read-only checks finish.
  // A closed/replaced connection is still rejected.
  if(db!==active||migrationLayoutRecheckRequired||layoutRevision!==migrationNoticeRevision)return;
  if(revision!==backupRecordRevision||snapshot!==backupRecordSnapshot()){invalidateExternalBackupRecord();return}
  currentCounts={transactions,issuanceEvents};currentFingerprint=fingerprint;backupRecordExternalChange=false
 }catch{if(db===active){currentFingerprint=null;backupContentFailed=true}}
 renderBackupReminder()
}
let printPreferences=defaultIssuancePrintPreferences();
const names={receipt:"通常領収書",standard:"適格請求書",simplified:"適格簡易請求書",return:"適格返還請求書",current:"現行",superseded:"訂正済み",cancelled:"取消済み","not-requested":"未出力",pending:"未確認",unknown:"結果不明",delivered:"確認済み",issue:"発行",correct:"訂正",output:"出力要求",cancel:"取消"};
let db=null,busy=false,locked=true,restorePlan=null,migrationPlan=null,storageInfo=null,selectedTx=null,selectedDoc=null,plan=null,page=1,pages=1,txAfter=0,txNext=false,printModel=null,transferPlan=null;
let migrationNoticeRevision=0,migrationLayoutRecheckRequired=false,migrationChannel=null;
let searchDirty=false,appliedSearchFilters={page:1,pageSize:20},txSearchScope=null;
let transactionIssuance=null,refundEligibility=null,displayedPendingId=null,displayedPendingEvent=null,displayedClosing=null,cashUiRecovery=null,cashRecoveryResult=null;
const searchFieldIds=["issueQuery","issueTxFrom","issueTxTo","issueFrom","issueTo","issueMin","issueMax","issueFilterMode","issueFilterStatus","issueFilterDelivery"];
const el=(tag,content)=>{const x=document.createElement(tag);if(content!==undefined)x.textContent=content;return x};
function button(label,fn){const b=el("button",label);b.type="button";b.onclick=task(fn);return b}
function notice(s){$("issueStatus").textContent=s}
function cashBlocksIssuance(){return !recoveryItems||!!(recoveryItems.transaction||recoveryItems.cash)}
function requireIssuanceCashReady(){
 if(cashBlocksIssuance())throw Error("現金処理の状態を確認してください。未確定の処理がある間は帳票操作を確定できません")
}
function sync(){ const blocked=busy||!db||locked||!!cashUiRecovery;
 $("issueCashRecoveryResult").hidden=!cashRecoveryResult||locked;$("issueCashRecoveryResultText").textContent=cashRecoveryResult??"";$("issueCashRecoveryDismiss").disabled=busy||locked||!cashRecoveryResult;
 $("issueCashSavedRecovery").hidden=!cashUiRecovery;$("issueCashSavedMessage").textContent=cashUiRecovery?.message??"";$("issueCashRecover").disabled=busy||!db||locked||!cashUiRecovery;
 $("issueCashGate").hidden=!db||locked||!cashBlocksIssuance();
 $("issueCashGate").textContent=recoveryItems?"未確定の現金処理があるため、帳票の発行・訂正・出力・交付確認・取消は停止しています。取引・帳票の閲覧はできます。":"現金処理の状態が未確認です。再読込してから帳票操作を行ってください。";
renderRecoveryItems();renderOutputResolution(blocked);renderDocumentSelection();renderAllowedActions(blocked);renderTransactionSelection(blocked);$("issueWorkspace").disabled=blocked;$("issueInitialize").disabled=busy||!!restorePlan||!!cashUiRecovery||registerReloadRequired;
 for(const id of ["issueRefresh","issueSearch","issueDiscard"])$(id).disabled=blocked;
 $("issueSample").disabled=blocked||cashBlocksIssuance();
 renderClosingControls(blocked);
 for(const id of ["issueCashConfirm","issueCashAbandon"])$(id).disabled=blocked||!displayedPendingId||!displayedPendingEvent;
 $("issueResetSearch").disabled=blocked||(!searchDirty&&!txSearchScope&&!searchFieldIds.some(id=>$(id).value!==""));
 $("issueTxSearchScope").hidden=!txSearchScope;$("issueTxSearchLabel").textContent=txSearchScope?"取引 "+txSearchScope.sequence+" の帳票のみ表示":"";$("issueClearTxSearch").disabled=blocked||!txSearchScope;
 $("issueStorageControls").disabled=blocked;$("issueTransferControls").disabled=blocked;$("issueTransferSales").disabled=blocked||!transferPlan;$("issueTransferStock").disabled=blocked||!transferPlan;
 $("issueCommitPrint").disabled=blocked||cashBlocksIssuance()||!plan?.event?.document;
 const linked=!blocked&&selectedDoc&&!$("issueDetail").hidden;
 $("issueDocumentTransaction").disabled=!linked;
 $("issueOriginalTransaction").hidden=!(selectedDoc?.selected.mode==="return"&&selectedDoc?.selected.originalTransactionId);
 $("issueOriginalTransaction").disabled=!linked||$("issueOriginalTransaction").hidden;
 $("issueRecoverCommit").disabled=blocked||!commitRecovery;
 $("issueBackupControls").disabled=blocked;$("issueRestoreControls").disabled=busy||!!cashUiRecovery||registerReloadRequired||migrationLayoutRecheckRequired;
 $("issueBackupJump").disabled=blocked;$("issueBackupQuickSave").disabled=blocked||migrationLayoutRecheckRequired;
 $("issueBackupSave").disabled=blocked||migrationLayoutRecheckRequired;$("issuePeriodSave").disabled=blocked||migrationLayoutRecheckRequired;$("issueBackupQuickVerify").disabled=blocked;
 for(const link of [$("issueBackupRetry"),$("issueBackupQuickRetry"),...$("issuePeriodDownloads").querySelectorAll("a")]){link.setAttribute("aria-disabled",String(blocked));link.tabIndex=blocked?-1:0}
 renderBackupReminder();
 $("issueBackupVerify").disabled=!db||locked||migrationLayoutRecheckRequired;$("issueRestoreApply").disabled=!restorePlan||registerReloadRequired||migrationLayoutRecheckRequired;
 $("issueMigrationCheck").disabled=blocked||migrationLayoutRecheckRequired||storageInfo?.storageMode!=="single-ledger"||!storageInfo?.usedEvents;$("issueMigrationApply").disabled=blocked||migrationLayoutRecheckRequired||!migrationPlan||storageInfo?.storageMode!=="single-ledger";
 $("issuePrintReset").disabled=blocked;$("issuePrintPreview").disabled=blocked||!selectedDoc;$("issuePrintClear").disabled=blocked||$("issuePrintPreviewBody").hidden;
 $("issuePrintExecute").disabled=blocked||cashBlocksIssuance()||!printModel||printModel.status!=="current"||!!selectedDoc?.chain.find(r=>r.document.documentId===printModel?.documentId)?.outputs.some(o=>o.resolution===null);
 $("issueRecoveryNotice").textContent=registerReloadRequired?"台帳の状態を再確認するため、先に画面を再読込してください。再読込するまで復元・業務復帰の操作はできません。":migrationLayoutRecheckRequired?"保管方式が変更された可能性があります。保管状況を更新してから復元内容を確認してください。":locked?(db?"既存台帳が見つかりました。保存ファイルを選び、復元内容を確認してください。一致する場合は取引・帳票を再復元せず業務に復帰できます。":"台帳を開けていません。保存ファイルがある場合は復元内容を確認してください。既存記録の上書きはできません。"):"現在の台帳に対する完全一致確認が可能です。復元は空の初期台帳に限ります。";$("issueTxPrev").disabled=blocked||txAfter===0;$("issueTxNext").disabled=blocked||!txNext;$("issuePrev").disabled=blocked||searchDirty||page<=1;$("issueNext").disabled=blocked||searchDirty||page>=pages;$("issueCommit").disabled=blocked||cashBlocksIssuance()||!plan;$("issueActionPreview").disabled=blocked||!allowedDocumentActions().includes($("issueAction").value);renderRefundEligibility(blocked)}
function clearPrintSheet(){document.body.classList.remove("issue-print-authorized");$("issuePrintSheet").replaceChildren()}
function clearPrint(){printModel=null;clearPrintSheet();const box=$("issuePrintPreviewBody");box.hidden=true;box.replaceChildren();$("issuePrintStatus").textContent=""}
function clearTransfer(){transferPlan=null;$("issueTransferStatus").textContent=""}
let commitRecovery=null;
function clearCommitResult(){commitRecovery=null;$("issueCommitResult").hidden=true;$("issueCommitResultBody").replaceChildren();$("issueRecoverCommit").hidden=true}
const migrationRecheckNotice="別画面から保管方式の変更通知を受けました。保管状態を再確認してください。";
let migrationReadFailed=false;
const migrationReadFailureNotice="保管状態を確認できませんでした。保管状況を更新して再確認してください。";
function clearMigrationStatus(){$("issueMigrationStatus").textContent=migrationLayoutRecheckRequired?(migrationReadFailed?migrationReadFailureNotice:migrationRecheckNotice):""}
function discard(){clearCommitResult();clearTransfer();migrationPlan=null;clearMigrationStatus();plan=null;$("issueReview").hidden=true;$("issueReviewBody").replaceChildren();$("issueCommit").textContent="確認した内容を試験確定";clearPrint();sync()}
function task(fn,allowCashRecovery=false){return async()=>{if(busy||cashUiRecovery&&!allowCashRecovery)return;busy=true;sync();try{await fn()}catch(e){discard();notice("処理を中止しました："+e.message)}finally{busy=false;sync()}}}
function cashSavedDisplayFailure(message,target){
 cashRecoveryResult=null;cashUiRecovery={message:message+" 記録は保存済みですが、画面の更新を完了できませんでした。再実行せず保存状態を再確認してください。",originalMessage:message,target};
 clearPendingDisplay();clearClosingDisplay();recoveryItems=null;transactionIssuance=null;refundEligibility=null;
 $("issueCashStatus").textContent="保存状態の再確認が必要です。";
 resetTransactionSelection();invalidateSearch("保存状態を再確認してください。");$("issueTransactions").replaceChildren();notice(cashUiRecovery.message);sync()
}
async function finishSavedCashOperation(active,message,target,checkBackup=false){
 cashRecoveryResult=null;
 try{
  if(db!==active||locked)throw Error("台帳の状態が変更されました");
  await refresh();if(db!==active||locked)throw Error("台帳の状態が変更されました");
  if(checkBackup)await checkBackupContent();
  notice(message)
 }catch{cashSavedDisplayFailure(message,target)}
}
async function verifySavedCashTarget(active,target){
 if(target.kind==="close"){
  const c=await active.readCash(),day=c.book.days.find(d=>d.date===target.date);
  if(!day?.close||JSON.stringify(day)!==JSON.stringify(target.day))throw Error("保存済みの締め記録を確認できません");
  return target.date+" の締め済み記録を確認しました。理論現金："+yen(day.close.totals.expected)+" ／ 実査現金："+yen(day.close.actual)+" ／ 過不足："+signedCash(day.close.difference)+"。"
 }
 const status=await active.readIssuanceCashOperation(target.id);
 if(!status.event||JSON.stringify(status.event)!==JSON.stringify(target.event))throw Error("保存済みの取引を確認できません");
 if(target.kind==="confirm"&&(status.status!=="committed"||status.sequence!==target.sequence)||target.kind==="abandon"&&status.status!=="abandoned"||target.kind==="prepare"&&!["pending","committed","abandoned"].includes(status.status))throw Error("保存済み取引の状態が一致しません");
 const e=status.event;
 return "対象取引："+(status.status==="committed"?"取引 "+status.sequence+"（確定済み）":status.status==="abandoned"?"中止済み":"現金処理未確定")+"。"+e.businessDate+" ／ "+(e.kind==="sale"?"売上 "+yen(e.cart.total):"返品 "+yen(e.refund))+"。"
}
$("issueCashRecover").onclick=task(async()=>{
 if(!cashUiRecovery||!db||locked)return;
 const active=db,saved=cashUiRecovery;
 try{
  clearSearchFields();appliedSearchFilters={page:1,pageSize:20};page=1;pages=1;searchDirty=false;
  await refresh();if(db!==active||locked)throw Error("台帳の状態が変更されました");
  await checkBackupContent();
  const result=await verifySavedCashTarget(active,saved.target);
  if(db!==active||locked||cashUiRecovery!==saved)throw Error("台帳の状態が変更されました");
  cashUiRecovery=null;cashRecoveryResult=result+"現金処理・締め処理は再実行していません。帳票一覧は全件表示に戻しました。";notice("保存状態を再確認しました。"+cashRecoveryResult)
 }catch{
  cashSavedDisplayFailure(saved.originalMessage,saved.target);
  notice("記録は保存済みです。再確認できませんでした。再実行せず、保存状態を再確認してください。")
 }
},true);
$("issueCashRecoveryDismiss").onclick=()=>{cashRecoveryResult=null;sync()};
const day=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const now=()=>new Date().toISOString(),req=(type,extra)=>({requestId:crypto.randomUUID(),type,at:now(),...extra});
async function configure(){
 let c=await db.readCatalog();if(c.version===1)c=await db.migrateTaxCatalog(c.revision,"tax-inclusive","tax-catalog-migration-verified");
 if(!c.issuerHistory?.length)await db.saveIssuerProfile(c.revision,{effectiveFrom:"2020-01-01",issuer:{name:"架空のOGB練習商店",registrationNumber:"T0000000000000",simplifiedEligible:true}},"issuer-profile-verified")
}
async function start(){
 const saved=localStorage.getItem(marker);
 try{
  db=await openJournal({...opts,allowCreate:false});
  if(saved!=="initialized"||localStorage.getItem(marker)!=="initialized"){
   locked=true;notice("初期設定・復元の中断、または台帳状態記録の消失を検出しました。保存ファイルで復旧してください。");return
  }
  const active=db;
  await refresh();await checkBackupContent();
  if(registerReloadRequired||db!==active||localStorage.getItem(marker)!=="initialized")throw Error("台帳の状態が変わりました。再読込してください。");
  locked=false;sync();notice("試験専用台帳を確認しました。")
 }catch(e){
  db?.close();db=null;locked=true;$("issueSetup").hidden=true;discard();sync();
  if(e.message==="Existing register database missing"&&saved===null){$("issueSetup").hidden=false;notice("新規の試験専用台帳を作成、または保存ファイルから復元できます。")}
  else{notice("試験台帳を確認できません。新規作成は停止しました。 "+e.message);sync();if(e.message==="Existing register database missing")try{await withRegisterLifecycleLock(()=>{if(!registerReloadRequired&&localStorage.getItem(marker)===saved)localStorage.setItem(marker,"restore-required")})}catch{/* Another lifecycle operation owns the state. Do not change it. */}}
 }
}
$("issueInitialize").onclick=task(()=>withRegisterLifecycleLock(async()=>{
 const ensureNew=()=>{if(registerReloadRequired||db||restorePlan||localStorage.getItem(marker)!==null)throw Error("初期化済み、または復旧が必要です。再読込してください。")};
 ensureNew();
 if(!confirm("架空取引専用の新規台帳を作成しますか？"))return;
 // A stale setup screen may outlive the creation of a database elsewhere.
 // Check again without allowing creation or modifying an existing register.
 let existing;
 try{existing=await openJournal({...opts,allowCreate:false})}
 catch(e){if(e.message!=="Existing register database missing")throw e}
 if(existing){existing.close();registerReloadRequired=true;$("issueSetup").hidden=true;throw Error("既存台帳が見つかりました。新規作成を停止しました。再読込してください。")}
 ensureNew();
 localStorage.setItem(marker,"initializing");
 if(localStorage.getItem(marker)!=="initializing")throw Error("初期設定の状態記録を保存できません。新規作成を停止しました。");
 $("issueSetup").hidden=true;
 let active;
 const ensureInitializing=()=>{if(registerReloadRequired||db!==active||localStorage.getItem(marker)!=="initializing")throw Error("台帳の状態が変わりました。初期設定を繰り返さず再読込してください。")};
 try{
  active=await openJournal(opts);
  if(registerReloadRequired||localStorage.getItem(marker)!=="initializing")throw Error("台帳の状態が変わりました。再読込してください。");
  db=active;ensureInitializing();await configure();ensureInitializing();await refresh();ensureInitializing();
  localStorage.setItem(marker,"initialized");
  if(localStorage.getItem(marker)!=="initialized")throw Error("台帳状態の記録を保存できません。再読込してください。");
  locked=false;notice("試験台帳を作成しました。")
 }catch(e){
  locked=true;registerReloadRequired=true;active?.close();if(db===active)db=null;
  throw e
 }
}));
function clearPendingDisplay(){
 displayedPendingId=null;displayedPendingEvent=null;
 $("issuePending").hidden=true;$("issuePendingInfo").textContent="";$("issuePendingSummary").replaceChildren();
 $("issueCashConfirm").textContent="試験現金処理を確認"
}
function pendingCashSummary(e){
 return e.kind==="sale"?"売上 "+yen(e.cart.total)+" ／ 現金預かり "+yen(e.payment.received)+" ／ 釣銭 "+yen(e.payment.change):"返品 ／ 返金額 "+yen(e.refund)
}
async function renderPendingDisplay(active,event){
 clearPendingDisplay();if(!event)return;
 const content=[el("p","営業日："+event.businessDate),el("strong",pendingCashSummary(event))];
 if(event.kind==="sale"){for(const l of event.cart.lines)content.push(transactionLine(l))}
 else{
  const original=await active.getEntry(event.originalId);
  if(db!==active||!original||original.event.kind!=="sale"||original.event.id!==event.originalId)throw Error("未確定返品の元売上を確認できません");
  content.push(el("p","元売上：取引 "+original.sequence+" ／ "+original.event.businessDate));
  for(const l of event.kind==="partial-reversal"?event.lines:original.event.cart.lines)content.push(transactionLine(l))
 }
 if(db!==active)throw Error("台帳の状態が変更されました");
 content.push(el("p",event.kind==="sale"?"預かった現金と釣銭の受け渡しを確認してください。":"返金した現金を確認してください。"),el("p","現金の移動がなかった場合に限り、中止してください。"));
 $("issuePendingSummary").replaceChildren(...content);
 $("issuePendingInfo").textContent="未確定の試験取引："+event.id;
 $("issueCashConfirm").textContent=event.kind==="sale"?"現金受け渡しを確認して確定（試験）":"返金を確認して確定（試験）";
 displayedPendingEvent=structuredClone(event);displayedPendingId=event.id;$("issuePending").hidden=false
}
function signedCash(n){return (n>0?"+":"")+yen(n)}
function closingActual(){
 const v=$("issueClosingActual").value.trim().replace(/[０-９]/g,c=>String(c.charCodeAt(0)-0xff10)).replace(/，/g,",");
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(v))return null;
 const n=Number(v.replace(/,/g,""));
 if(!Number.isSafeInteger(n)||n<0||n>1000000000)return null;
 return n
}
function clearClosingDisplay(){
 displayedClosing=null;$("issueClosingActual").value="";$("issueClosingTotals").textContent="";$("issueClosingSaved").textContent="";$("issueClosingSaved").hidden=true;$("issueClosingPanel").hidden=true
}
function renderClosingControls(blocked){
 const ready=!!displayedClosing&&!cashBlocksIssuance()&&!locked,actual=closingActual();
 const diff=ready&&actual!==null?actual-displayedClosing.totals.expected:null,valid=diff!==null&&Number.isSafeInteger(diff);
 $("issueClosingPanel").hidden=!displayedClosing;
 $("issueClosingActual").disabled=blocked||!ready;
 $("issueCloseDay").disabled=blocked||!ready||!valid;
 $("issueClosingDifference").textContent=!ready?"現金処理の確認が必要です。":actual===null?($("issueClosingActual").value.trim()?"0～10億円の整数を入力してください。":"数えた試験現金額を入力してください。"):!valid?"過不足額を確認できません。":"過不足："+signedCash(diff)+(diff===0?"（一致）":diff>0?"（現金過剰）":"（現金不足）");
 $("issueClosingActual").setAttribute("aria-invalid",String(!!$("issueClosingActual").value.trim()&&!valid))
}
$("issueClosingActual").addEventListener("input",()=>sync());
function renderClosingSnapshot(last,totals){
 if(last?.close){
  $("issueClosingSaved").textContent="締め記録：理論現金 "+yen(last.close.totals.expected)+" ／ 実査現金 "+yen(last.close.actual)+" ／ 過不足 "+signedCash(last.close.difference);
  $("issueClosingSaved").hidden=false
 }
 if(displayedClosing)$("issueClosingTotals").textContent=last.date+" ／ 開始現金 "+yen(last.opening)+" ／ 売上 "+yen(totals.sales)+" ／ 返金 "+yen(totals.refunds)+" ／ 入金 "+yen(totals.cashIn)+" ／ 出金 "+yen(totals.cashOut)+" ／ 理論現金 "+yen(totals.expected)
}
async function refresh(){
 const storageRevision=migrationNoticeRevision;
 clearTransactionDetail();transactionIssuance=null;refundEligibility=null;clearPendingDisplay();clearClosingDisplay();recoveryItems=null;renderRecoveryItems();
 clearBackupDownload();clearPeriodDownloads();
 // A successful file comparison belongs to the operation that produced it.
 // On any new journal read retire its transient success notice, even if the
 // new read fails; the validated historical record remains available.
 if($("issueBackupStatus").textContent.startsWith("完全一致を確認"))backupNotice("");
 $("issueBackupQuickStatus").textContent="";currentFingerprint=null;
 const source=db,state=await source.recover(),cash=await source.readCash(),last=cash.book.days.at(-1);if(db!==source)return;
 closedDay=!!last?.close;
 displayedClosing=!state.pending&&!cash.book.pending&&last&&!last.close&&cash.totals?{date:last.date,totals:structuredClone(cash.totals),day:structuredClone(last)}:null;
 $("issueCashStatus").textContent=last?last.date+" ／ "+(last.close?"締め済み":"営業中")+" ／ 試験現金 "+yen(cash.totals.expected):"試験営業日未開始";
 renderClosingSnapshot(last,cash.totals);
 await renderPendingDisplay(source,state.pending);
 const ids=await transactions(true),active=db;
 if(!ids||!active)return;
 const overview=await active.readIssuanceDashboard({...appliedSearchFilters,page},selectedDoc?.selected.documentId??null,ids);if(db!==active)return;
 renderTransactionStatuses(ids,overview.transactionStatuses);
 currentCounts={transactions:state.nextSequence-1,issuanceEvents:overview.storage.usedEvents};
 recoveryItems={transaction:!!state.pending,cash:!!cash.book.pending,outputs:overview.storage.unresolvedOutputs};renderRecoveryItems();
 if(!searchDirty)renderSearch(overview.search);renderStorageSummary(overview.storage,storageRevision);renderBackupReminder();
 if(selectedDoc){if(overview.detail)renderDetail(overview.detail);else closeDocumentSelection()}
 if(selectedTx&&!locked){const status=overview.transactionStatuses.find(row=>row.transactionId===selectedTx.event.id);if(status)transactionIssuance=status;else await checkTransactionIssuance();await checkRefundEligibility();sync()}
}
function isTestRefundSale(e){
 return e?.kind==="sale"&&e.cart.lines.length===1&&e.cart.lines[0].sku==="SIM-001"&&e.cart.lines[0].quantity===1
}
function renderRefundEligibility(blocked){
 const eligible=refundEligibility?.entry===selectedTx&&!!selectedTx&&!!refundEligibility;
 $("issueRefund").disabled=blocked||!eligible||!refundEligibility?.allowed||cashBlocksIssuance();
 $("issueRefundStatus").textContent=!selectedTx?"売上取引を選択してください。":!isTestRefundSale(selectedTx.event)?"この取引は試験返品の対象ではありません。":!eligible?"返品可能数量を確認できていません。":refundEligibility.allowed?(cashBlocksIssuance()?"未確定の現金処理を先に確認してください。":"返品可能：1点 ／ "+yen(refundEligibility.remaining)):"返品可能な数量がありません。"
}
async function checkRefundEligibility(){
 refundEligibility=null;sync();
 const active=db,entry=selectedTx;
 if(!active||locked||!isTestRefundSale(entry?.event))return;
 const detail=await active.getTransactionDetail(entry.event.id);
 if(db!==active||locked||selectedTx!==entry||detail.entry?.event.id!==entry.event.id||detail.entry.sequence!==entry.sequence)throw Error("返品対象の取引を確認できません");
 const b=detail.balance;
 if(!b||b.originalId!==entry.event.id||!Array.isArray(b.lines)||b.lines.length!==1||b.lines[0].remainingQuantity<0||b.lines[0].remainingQuantity>1||!Number.isSafeInteger(b.remainingRefund)||b.remainingRefund<0)throw Error("返品可能数量を確認できません");
 refundEligibility={entry,allowed:!b.fullyReturned&&b.lines[0].remainingQuantity===1,remaining:b.remainingRefund};sync()
}
function allowedTransactionModes(){
 if(!selectedTx)return [];
 return selectedTx.event.kind==="sale"?["receipt","standard","simplified"]:["return"]
}
async function checkTransactionIssuance(){
 transactionIssuance=null;sync();
 const active=db,entry=selectedTx;
 if(!active||locked||!entry)return;
 const result=await active.searchIssuanceDocuments({transactionId:entry.event.id,page:1,pageSize:1});
 if(db!==active||locked||selectedTx!==entry)throw Error("取引の選択状態が変わりました。再選択してください");
 const latest=result.rows[0]??null;
 if((result.matches>0)!==!!latest||latest&&latest.transactionId!==entry.event.id)throw Error("発行履歴を確認できません");
 transactionIssuance={transactionId:entry.event.id,latest,count:result.matches};renderTransactionStatus(transactionIssuance);sync()
}
function renderTransactionSelection(blocked){
 const allowed=allowedTransactionModes(),mode=$("issueMode"),verified=transactionIssuance?.transactionId===selectedTx?.event.id&&!!selectedTx&&!!transactionIssuance,latest=verified?transactionIssuance.latest:null;
 const canIssue=verified&&!latest&&!cashBlocksIssuance();
 $("issueTxIssuanceStatus").textContent=!selectedTx?"取引を選択してください。":!verified?"帳票発行履歴を確認できていません。":latest?"発行履歴あり："+latest.documentNumber+" ／ "+names[latest.status]+" ／ "+transactionIssuance.count+"件。新規発行はできません。":cashBlocksIssuance()?"未発行の取引です。現金処理を確認するまで発行できません。":"未発行の取引です。";
 $("issueExistingDocument").hidden=!latest;
 $("issueExistingDocument").disabled=blocked||!latest;
 $("issueTransactionDocuments").hidden=!latest;$("issueTransactionDocuments").disabled=blocked||!latest;
 for(const option of mode.options)option.disabled=!allowed.includes(option.value);
 if(selectedTx&&!allowed.includes(mode.value))mode.value=allowed[0];
 mode.disabled=blocked||!canIssue;
 $("issueRecipient").disabled=blocked||!canIssue;
 $("issueRounding").disabled=blocked||mode.value!=="return"||!canIssue;
 $("issuePreview").disabled=blocked||!canIssue||!allowed.includes(mode.value);
 $("issueClearTx").disabled=blocked||!selectedTx;
 $("issueTxDetailOpen").disabled=blocked||!selectedTx;$("issueTxDetailClose").disabled=blocked||$("issueTxDetail").hidden;
 for(const row of $("issueTransactions").querySelectorAll("[data-transaction-id]")){
  const current=!locked&&row.dataset.transactionId===selectedTx?.event.id;
  row.classList.toggle("issue-selected-row",current);
  const control=row.querySelector("button");if(current)control.setAttribute("aria-current","true");else control.removeAttribute("aria-current")
 }
}
function resetTransactionSelection(){
 clearTransactionDetail();selectedTx=null;transactionIssuance=null;refundEligibility=null;$("issueSelectedTx").textContent="取引未選択";
 $("issueRecipient").value="";$("issueEvidence").checked=false;$("issueRounding").checked=false;$("issueMode").value="receipt";
 discard()
}
async function selectTransaction(id){
 resetTransactionSelection();const active=db,entry=await active.getEntry(id);
 if(db!==active||locked||!entry||entry.event.id!==id)throw Error("取引を確認できません。再読込してください");
 selectedTx=entry;const e=entry.event;
 $("issueSelectedTx").textContent="選択中：取引 "+entry.sequence+" ／ "+e.businessDate+" ／ "+(e.kind==="sale"?"売上 "+yen(e.cart.total):"返品 "+yen(e.refund));
 $("issueMode").value=e.kind==="sale"?"receipt":"return";await checkTransactionIssuance();await checkRefundEligibility()
}
function clearTransactionDetail(){
 $("issueTxDetail").hidden=true;$("issueTxDetailBody").replaceChildren()
}
function transactionLine(l){
 const category=({standard:"標準税率",reduced:"軽減税率",exempt:"非課税","out-of-scope":"対象外"})[l.taxCategory]??(l.rate===8?"軽減税率":l.rate===10?"標準税率":"税区分は元記録参照");
 return el("p",l.name+" × "+l.quantity+" ／ "+yen(l.gross)+" ／ "+category+(Number.isSafeInteger(l.discount)&&l.discount>0?" ／ 値引き "+yen(l.discount):""))
}
$("issueTxDetailOpen").onclick=task(async()=>{
 clearTransactionDetail();const active=db,selected=selectedTx;
 if(!active||locked||!selected)return;
 const data=await active.getTransactionDetail(selected.event.id),entry=data.entry,e=entry?.event;
 if(db!==active||locked||selectedTx!==selected||e?.id!==selected.event.id||entry.sequence!==selected.sequence)throw Error("選択した取引を確認できません");
 const content=[el("p","取引 "+entry.sequence+" ／ "+e.businessDate+" ／ "+(e.kind==="sale"?"売上":"返品"))];
 if(e.kind==="sale"){
  for(const l of e.cart.lines)content.push(transactionLine(l));
  content.push(el("p","税込合計 "+yen(e.cart.total)+" ／ 内部集計税額 "+yen(e.cart.tax)),el("p","現金預かり "+yen(e.payment.received)+" ／ 釣銭 "+yen(e.payment.change)));
  if(!data.balance||!Array.isArray(data.returns))throw Error("返品履歴を確認できません");
  content.push(el("p","累積返金 "+yen(data.balance.refunded)+" ／ 残り返金可能額 "+yen(data.balance.remainingRefund)));
  if(data.balance.fullyReturned)content.push(el("p","全数量返品済み"));
  for(const l of data.balance.lines)content.push(el("p",l.name+" ／ 返品済み "+l.returnedQuantity+"点 ／ 残り "+l.remainingQuantity+"点"));
  for(const row of data.returns)content.push(el("p","返品取引 "+row.sequence+" ／ "+row.event.businessDate+" ／ "+yen(row.event.refund)))
 }else{
  const original=await active.getEntry(e.originalId);
  if(db!==active||locked||selectedTx!==selected||original?.event.id!==e.originalId||original.event.kind!=="sale"||original.sequence>=entry.sequence)throw Error("元売上を確認できません");
  content.push(el("p","元売上：取引 "+original.sequence+" ／ "+original.event.businessDate));
  for(const l of e.kind==="partial-reversal"?e.lines:original.event.cart.lines)content.push(transactionLine(l));
  content.push(el("p","返金額 "+yen(e.refund)));
  if(Number.isSafeInteger(e.tax))content.push(el("p","内部集計税額 "+yen(e.tax)))
 }
 $("issueTxDetailBody").replaceChildren(...content);$("issueTxDetail").hidden=false;
 notice("確定済み取引の明細を表示しました。記録は変更していません。")
});
$("issueTxDetailClose").onclick=task(async()=>{clearTransactionDetail();notice("取引明細を閉じました。")});
function renderTransactionStatus(status){
 for(const row of $("issueTransactions").querySelectorAll("[data-transaction-id]")){
  if(row.dataset.transactionId!==status.transactionId)continue;
  row.querySelector(".issue-tx-status").textContent=status.latest?" ／ "+(status.latest.status==="cancelled"?"帳票取消済み":"発行済み")+"（"+status.count+"件）":" ／ 未発行";
 }
}
function renderTransactionStatuses(ids,statuses){
 if(!Array.isArray(statuses)||statuses.length!==ids.length||statuses.some((row,i)=>row.transactionId!==ids[i]||(row.count>0)!==!!row.latest||row.latest&&row.latest.transactionId!==row.transactionId))throw Error("取引別の発行状況を確認できません");
 for(const status of statuses)renderTransactionStatus(status)
}
async function transactions(deferIssuance=false){
 const active=db,rows=await active.listEntries({after:txAfter,limit:21});if(db!==active)return;txNext=rows.length>20;
 const box=$("issueTransactions");box.replaceChildren();
 for(const row of rows.slice(0,20)){
  const e=row.event,line=el("div");line.className="history-row";line.dataset.transactionId=e.id;
  const label=el("span","取引 "+row.sequence+" ／ "+e.businessDate+" ／ "+(e.kind==="sale"?"売上 "+yen(e.cart.total):"返品 "+yen(e.refund)));
  const status=el("span"," ／ 発行状況確認中");status.className="issue-tx-status";label.append(status);
  line.append(label,button("取引を選択",()=>selectTransaction(e.id)));box.append(line)
 }
 if(!rows.length)box.append(el("p","確定済み取引はありません。"));
 renderTransactionSelection(busy||!db||locked);
 const ids=rows.slice(0,20).map(row=>row.event.id);
 if(!deferIssuance&&ids.length){
  const result=await active.readIssuanceDashboard({page:1,pageSize:1},null,ids);
  if(db!==active||locked)throw Error("台帳の状態が変更されました");
  renderTransactionStatuses(ids,result.transactionStatuses)
 }
 return ids
}
function clearSearchFields(){
 txSearchScope=null;for(const id of searchFieldIds)$(id).value=""
}
$("issueTransactionDocuments").onclick=task(async()=>{
 if(!selectedTx||locked||!db)return;
 await checkTransactionIssuance();
 if(!transactionIssuance?.latest)throw Error("発行済み帳票が見つかりません");
 const entry=selectedTx;
 clearSearchFields();txSearchScope={id:entry.event.id,sequence:entry.sequence};
 await search(1);
 $("issueSearchHeading").focus();$("issueSearchPanel").scrollIntoView({block:"start"});
 notice("選択取引の全帳票を表示しました。発行・印刷は行っていません。")
});
$("issueClearTxSearch").onclick=task(async()=>{txSearchScope=null;await search(1);notice("取引の絞り込みを解除しました。")});
$("issueExistingDocument").onclick=task(async()=>{
 if(!selectedTx||locked||!db)return;
 await checkTransactionIssuance();const target=transactionIssuance?.latest;
 if(!target)throw Error("発行済み帳票が見つかりません");
 const id=selectedTx.event.id,active=db;
 clearSearchFields();
 $("issueQuery").value=target.documentNumber;
 await search(1);if(db!==active||locked)throw Error("台帳の状態が変更されました");
 await detail(target.documentId);
 if(selectedDoc.selected.transactionId!==id){closeDocumentSelection();throw Error("取引と帳票が一致しません")}
 $("issueDetailHeading").focus();$("issueDetail").scrollIntoView({block:"start"});
 notice("選択取引の発行履歴を表示しました。新規発行・印刷は行っていません。")
});
$("issueClearTx").onclick=task(async()=>{resetTransactionSelection();notice("取引の選択を解除しました。")});
$("issueTxPrev").onclick=task(async()=>{resetTransactionSelection();txAfter=Math.max(0,txAfter-20);await transactions()});
$("issueTxNext").onclick=task(async()=>{resetTransactionSelection();txAfter+=20;await transactions()});
$("issueRefresh").onclick=task(async()=>{discard();await refresh();await checkBackupContent();notice(migrationLayoutRecheckRequired?migrationRecheckNotice:"保存状態を再確認しました。")});
async function ensureDay(){
 const state=await db.recover();if(state.pending)throw Error("先に試験現金処理を確認してください");
 const cash=await db.readCash(),last=cash.book.days.at(-1),date=day();
 if(last&&!last.close&&last.date!==date)throw Error("前の試験営業日を締めてください");
 if(!last||last.close)await db.openDay(date,1000,"opening-cash-verified");
 return date
}
$("issueSample").onclick=task(async()=>{requireIssuanceCashReady();discard();if(!confirm("架空の110円売上を準備しますか？"))return;const businessDate=await ensureDay();const active=db,id=crypto.randomUUID(),result=await active.prepareTaxSale({id,registerId,businessDate,createdAt:now(),priceBasis:"tax-inclusive",lines:[{sku:"SIM-001",name:"架空商品",unitPrice:110,quantity:1,taxCategory:"standard",discount:0}],received:110});await finishSavedCashOperation(active,"架空売上を準備しました。試験現金処理を確認してください。",{kind:"prepare",id,event:result.event??result.entry?.event})});
$("issueRefund").onclick=task(async()=>{
 discard();const active=db,entry=selectedTx;
 if(!active||locked||!isTestRefundSale(entry?.event))throw Error("架空の単品売上だけが対象です");
 await checkRefundEligibility();
 if(db!==active||locked||selectedTx!==entry||!refundEligibility?.allowed)throw Error("返品可能な数量がありません");
 if(cashBlocksIssuance())throw Error("未確定の現金処理を先に確認してください");
 if(!confirm("取引 "+entry.sequence+" の1点（"+yen(refundEligibility.remaining)+"）の試験返品を準備しますか？"))return;
 const businessDate=await ensureDay();
 if(db!==active||locked||selectedTx!==entry)throw Error("返品対象が変更されました");
 const id=crypto.randomUUID(),result=await active.preparePartialReversal({id,registerId,businessDate,createdAt:now(),reason:"customer-return",selection:[{lineIndex:0,quantity:1}]},entry.event.id);
 await finishSavedCashOperation(active,"架空返品を準備しました。試験現金処理を確認してください。",{kind:"prepare",id,event:result.event??result.entry?.event})
});
async function resolveDisplayedPending(abandon=false){
 const active=db,id=displayedPendingId,shown=displayedPendingEvent;
 if(!active||locked||!id||!shown)return;
 discard();
 const state=await active.recover();
 if(db!==active||locked)throw Error("台帳の状態が変更されました");
 if(state.pending?.id!==id||JSON.stringify(state.pending)!==JSON.stringify(shown)){
  await refresh();notice("別の操作により未確定取引が変更されました。表示内容を再確認してください。確定・中止は行っていません。");return
 }
 if(!confirm((abandon?"試験現金移動なしとして中止しますか？":"試験上の現金処理を確定しますか？")+"\n"+shown.businessDate+" ／ "+pendingCashSummary(shown)+"\n対象取引："+id))return;
 if(db!==active||locked||displayedPendingId!==id||displayedPendingEvent!==shown)throw Error("対象取引が変更されました");
 let result;
 try{
  result=abandon?await active.abandon(id,"no-cash-moved"):await active.confirmCash(id,"cash-exchange-verified")
 }catch(e){
  await refresh();throw e
 }
 await finishSavedCashOperation(active,abandon?"未確定試験取引を中止しました。":"試験取引を確定しました。",{kind:abandon?"abandon":"confirm",id,event:state.pending,sequence:result.entry?.sequence})
}
$("issueCashConfirm").onclick=task(()=>resolveDisplayedPending());
$("issueCashAbandon").onclick=task(()=>resolveDisplayedPending(true));
$("issueCloseDay").onclick=task(async()=>{
 const active=db,shown=displayedClosing,actual=closingActual();
 if(!active||locked||!shown||cashBlocksIssuance()||actual===null||!Number.isSafeInteger(actual-shown.totals.expected))return;
 discard();
 const state=await active.recover(),c=await active.readCash(),last=c.book.days.at(-1);
 if(db!==active||locked)throw Error("台帳の状態が変更されました");
 if(state.pending||c.book.pending||!last||last.close||last.date!==shown.date||JSON.stringify(last)!==JSON.stringify(shown.day)||JSON.stringify(c.totals)!==JSON.stringify(shown.totals)){
  await refresh();notice("営業日または現金集計が変更されました。表示内容を再確認してください。締め処理は行っていません。");return
 }
 if(!confirm(shown.date+" の試験営業日を締めますか？\n理論現金："+yen(shown.totals.expected)+" ／ 実査現金："+yen(actual)+" ／ 過不足："+signedCash(actual-shown.totals.expected)))return;
 if(db!==active||locked||displayedClosing!==shown||closingActual()!==actual)throw Error("締め対象が変更されました");
 let result;
 try{result=await active.closeDay(shown.date,actual,shown.totals,"closing-cash-verified")}
 catch(e){await refresh();throw e}
 await finishSavedCashOperation(active,"試験営業日を締めました。",{kind:"close",date:shown.date,day:result.days.find(d=>d.date===shown.date)},true)
});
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
const reviewActions={issue:"新規発行",correct:"宛名訂正",output:"出力要求の記録",delivered:"交付済みの記録",unknown:"交付結果不明の記録",cancel:"未出力帳票の取消"};
function renderReview(event,target){
 const c=event.command,box=$("issueReviewBody"),action=reviewActions[c.type];
 if(!action)throw Error("確認対象の操作が不明です");
 box.append(el("h3","確認する操作："+action));
 if(c.type!=="issue"){
  if(!target||target.documentId!==c.documentId)throw Error("確認対象の帳票が一致しません");
  box.append(el("p","対象帳票："+target.documentNumber+" ／ "+names[target.mode]),el("p","対象宛名："+(target.recipient||"無記名")+" ／ 金額："+yen(target.amount)+" ／ 取引日："+target.transactionDate));
 }
 if(c.type==="issue")box.append(el("p","新しい発行番号は確定時に記録されます。"));
 if(c.type==="correct")box.append(el("p","訂正前の宛名："+(target.recipient||"無記名")),el("p","訂正後の宛名："+(event.document.recipient||"無記名")),el("p","訂正理由："+c.reason),el("p","元の帳票と訂正履歴は保持されます。"));
 if(c.type==="cancel")box.append(el("p","取消理由："+c.reason),el("p","帳票を取消済みにします。元取引・発行番号・履歴は削除しません。"));
 if(c.type==="output")box.append(el("p","出力要求のみを記録します。実際の印刷は行いません。"));
 if(c.type==="delivered")box.append(el("p","交付済みとして記録します。実際に交付したことを確認してください。"));
 if(c.type==="unknown")box.append(el("p","交付結果不明として記録します。自動で再印刷・再交付は行いません。"));
 if(event.document)renderDocument(box,event.document);
}
async function preview(command,options={}){
 requireIssuanceCashReady();discard();const active=db,target=selectedDoc?.selected,p=await active.previewIssuanceCommand(command,options);
 if(db!==active||locked)throw Error("台帳の状態が変更されました。再読込してください");
 renderReview(p.event,target);plan=p;
 $("issueCommit").textContent=reviewActions[p.event.command.type]+"を試験確定";
 $("issueReview").hidden=false;notice("確定前の内容を確認してください。");sync()
}
$("issuePreview").onclick=task(async()=>{if(!selectedTx)throw Error("確定済み取引を選択してください");await checkTransactionIssuance();if(!transactionIssuance||transactionIssuance.latest)throw Error("発行履歴のある取引は新規発行できません。保存済み帳票を確認してください");const mode=$("issueMode").value;if(!allowedTransactionModes().includes(mode))throw Error("取引に対応する帳票種類を選択してください");const command=req("issue",{transactionId:selectedTx.event.id,mode,recipient:$("issueRecipient").value,...(mode==="return"?{roundingConfirmation:$("issueRounding").checked?"simulated-return-rounding-reviewed":null}:{})});await preview(command,await evidence(command,selectedTx,mode))});
function searchAmount(value,label){
 const normalized=value.trim().replace(/[０-９]/g,c=>String(c.charCodeAt(0)-0xff10)).replace(/，/g,",");
 if(!normalized)return undefined;
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(normalized))throw Error(label+"は0以上の整数で指定してください。");
 const digits=normalized.replace(/,/g,"");
 if(digits.length>15||!Number.isSafeInteger(Number(digits)))throw Error(label+"は15桁以内で指定してください。");
 return Number(digits)
}
function filters(nextPage=1){
 const f={page:nextPage,pageSize:20};if(txSearchScope)f.transactionId=txSearchScope.id;
 for(const [id,k] of [["issueQuery","query"],["issueTxFrom","transactionFrom"],["issueTxTo","transactionTo"],["issueFrom","issueFrom"],["issueTo","issueTo"],["issueFilterMode","mode"],["issueFilterStatus","status"],["issueFilterDelivery","delivery"]])if($(id).value)f[k]=$(id).value;
 for(const [id,k,label] of [["issueMin","minAmount","金額下限"],["issueMax","maxAmount","金額上限"]]){
  const amount=searchAmount($(id).value,label);if(amount!==undefined)f[k]=amount
 }
 for(const [a,b,message] of [["transactionFrom","transactionTo","取引日の開始日は終了日以前にしてください。"],["issueFrom","issueTo","発行日の開始日は終了日以前にしてください。"],["minAmount","maxAmount","金額下限は金額上限以下にしてください。"]])if(f[a]!==undefined&&f[b]!==undefined&&f[a]>f[b])throw Error(message);
 return f
}
function renderDocumentSelection(){
 const id=!locked&&!$("issueDetail").hidden?selectedDoc?.selected.documentId:null;
 for(const row of $("issueRows").querySelectorAll("[data-document-id]")){
  const selected=row.dataset.documentId===id;row.classList.toggle("issue-selected-row",selected);
  const control=row.querySelector("button");if(selected)control.setAttribute("aria-current","true");else control.removeAttribute("aria-current")
 }
}
function closeDocumentSelection(){
 selectedDoc=null;$("issueDetail").hidden=true;$("issueHistory").replaceChildren();$("issueSelectedSummary").textContent="";
 $("issueAction").value="correct";$("issueCorrectRecipient").value="";$("issueReason").value="";
 discard()
}
function invalidateSearch(message="検索条件が変更されました。検索ボタンを押してください。"){
 searchDirty=true;page=1;pages=1;
 $("issueRows").replaceChildren();$("issueSearchInfo").textContent=message;
 $("issueAllDocuments").hidden=$("issueFilterDelivery").value!=="pending";
 closeDocumentSelection()
}
async function search(nextPage=1){
 invalidateSearch("帳票を検索しています。");
 try{
  const requested=filters(nextPage),active=db,result=await active.searchIssuanceDocuments(requested);
  if(db!==active||locked)throw Error("台帳の状態が変更されました。再読込してください");
  appliedSearchFilters=requested;searchDirty=false;renderSearch(result)
 }catch(e){
  const messages={"Reversed search range":"開始日・下限は終了日・上限以下にしてください。","Invalid search date":"日付を正しく指定してください。","Invalid search amount":"金額は有効な整数で指定してください。","Invalid search text":"検索文字を確認してください。"};
  invalidateSearch("検索できませんでした。"+(messages[e.message]??e.message));throw Error(messages[e.message]??e.message)
 }
}
function renderSearch(result){page=result.page;pages=result.pages;$("issueAllDocuments").hidden=$("issueFilterDelivery").value!=="pending";const rows=$("issueRows");rows.replaceChildren();$("issueSearchInfo").textContent=result.matches+"件 ／ "+page+" / "+pages+"ページ"+(result.matches===0?(result.total===0?"。保存済みの帳票はまだありません。":"。条件に一致する帳票がありません。検索条件を見直すか、すべて解除してください。"):"");
 for(const row of result.rows){const line=el("div");line.className="history-row";line.dataset.documentId=row.documentId;const open=button("履歴を表示",async()=>{await detail(row.documentId);$("issueDetailHeading").focus();$("issueDetail").scrollIntoView({block:"start"})});open.setAttribute("aria-label",row.documentNumber+"の履歴を表示");line.append(el("span",row.documentNumber+" ／ "+names[row.mode]+" ／ "+(row.recipient||"無記名")+" ／ "+yen(row.amount)+" ／ "+names[row.status]+" ／ "+names[row.delivery]),open);rows.append(line)}
 renderDocumentSelection()
}
function renderRecoveryItems(){
 const items=recoveryItems,visible=!!(db&&!locked&&items&&(items.transaction||items.cash||items.outputs));
 $("issueFollowupPanel").hidden=!visible;
 $("issueFollowupCash").hidden=!items?.transaction;
 $("issueFollowupCashMovement").hidden=!items?.cash;
 $("issueFollowupOutputs").hidden=!items?.outputs;
 $("issueFollowupCashJump").disabled=busy||!visible||!items?.transaction;
 $("issueFollowupOutputJump").disabled=busy||!visible||!items?.outputs;
 $("issueFollowupOutputCount").textContent=items?.outputs?"交付結果が未確認の帳票出力："+nf.format(items.outputs)+"件。実際の結果を確認してください。":"";
}
$("issueFollowupCashJump").onclick=()=>{
 if(busy||locked||!recoveryItems?.transaction)return;
 $("issuePending").scrollIntoView({block:"start"});$("issueCashConfirm").focus()
};
$("issueFollowupOutputJump").onclick=task(async()=>{
 if(!db||locked||!recoveryItems?.outputs)return;
 closeDocumentSelection();
 clearSearchFields();
 $("issueFilterDelivery").value="pending";await search(1);
 $("issueSearchPanel").scrollIntoView({block:"start"});$("issueSearch").focus();
 notice("交付結果が未確認の帳票を表示しました。履歴から結果を確認してください。")
});
$("issueAllDocuments").onclick=task(async()=>{$("issueFilterDelivery").value="";await search(1);notice("帳票の交付状態による絞り込みを解除しました。")});
$("issueResetSearch").onclick=task(async()=>{clearSearchFields();await search(1);notice("検索条件をすべて解除しました。")});
$("issueSearch").onclick=task(()=>search(1));$("issuePrev").onclick=task(()=>search(page-1));$("issueNext").onclick=task(()=>search(page+1));
function allowedDocumentActions(){
 if(!selectedDoc||selectedDoc.selected.status!=="current"||$("issueDetail").hidden||locked||cashBlocksIssuance())return [];
 const row=selectedDoc.chain.find(r=>r.document.documentId===selectedDoc.selected.documentId);
 if(!row)return [];
 if(row.outputs.some(o=>o.resolution===null))return ["delivered","unknown"];
 return row.outputs.length?["correct","output"]:["correct","output","cancel"]
}
function renderAllowedActions(blocked){
 const allowed=allowedDocumentActions(),select=$("issueAction");
 for(const option of select.options)option.disabled=option.value!==""&&!allowed.includes(option.value);
 if(!allowed.includes(select.value))select.value=allowed.includes("correct")?"correct":"";
 select.disabled=blocked||!allowed.length;
 $("issueCorrectRecipient").disabled=blocked||select.value!=="correct"||!allowed.includes("correct");
 $("issueReason").disabled=blocked||!["correct","cancel"].includes(select.value)||!allowed.includes(select.value);
 $("issueActionHint").textContent=!selectedDoc?"":cashBlocksIssuance()?"現金処理の確認が終わるまで帳票操作はできません。履歴・印刷プレビューは確認できます。":!allowed.length?"この帳票は履歴・印刷プレビューのみ確認できます。":allowed.includes("delivered")?"交付結果を確認するまで訂正・再出力・取消はできません。":allowed.includes("cancel")?"出力履歴がない現行帳票です。":"出力履歴のある帳票は通常の取消ができません。訂正・出力は確認画面で確定してください。";
}
function selectedPendingOutput(){
 if(!selectedDoc||selectedDoc.selected.status!=="current")return null;
 return selectedDoc.chain.find(r=>r.document.documentId===selectedDoc.selected.documentId)?.outputs.find(o=>o.resolution===null)??null
}
function renderOutputResolution(blocked){
 const pending=selectedPendingOutput(),visible=!!(db&&!locked&&pending&&!$("issueDetail").hidden);
 $("issueOutputResolution").hidden=!visible;
 $("issueOutputDelivered").disabled=blocked||cashBlocksIssuance()||!visible;
 $("issueOutputUnknown").disabled=blocked||cashBlocksIssuance()||!visible;
}
async function previewOutputResolution(type){
 const pending=selectedPendingOutput();
 if(!db||locked||!pending)throw Error("未確認の出力要求がありません");
 const documentId=selectedDoc.selected.documentId;
 // These shortcuts use the same preview and explicit confirmation as the
 // existing action selector. They never commit or print automatically.
 $("issueAction").value=type;
 await preview(req(type,{documentId,outputRequestId:pending.requestId,confirmation:type==="delivered"?"simulated-delivery-confirmed":"simulated-delivery-unknown"}));
 $("issueReview").scrollIntoView({block:"start"})
}
$("issueOutputDelivered").onclick=task(()=>previewOutputResolution("delivered"));
$("issueOutputUnknown").onclick=task(()=>previewOutputResolution("unknown"));
async function openLinkedTransaction(original=false){
 if(!db||locked||!selectedDoc||$("issueDetail").hidden)return;
 const active=db,docId=selectedDoc.selected.documentId;
 const history=await active.getIssuanceDocumentHistory(docId),d=history.selected;
 if(db!==active||locked||d.documentId!==docId)throw Error("帳票の状態を確認できません");
 if(original&&(d.mode!=="return"||!d.originalTransactionId))throw Error("元売上を確認できません");
 const id=original?d.originalTransactionId:d.transactionId;
 const entry=await active.getEntry(id);
 if(db!==active||locked||!entry||entry.event.id!==id||!Number.isSafeInteger(entry.sequence)||entry.sequence<1)throw Error("対応する取引を確認できません");
 const e=entry.event,kind=original||d.mode!=="return"?"sale":"return";
 if((kind==="sale"?e.kind!=="sale":e.kind==="sale")||e.businessDate!==(original?d.originalTransactionDate:d.transactionDate))throw Error("帳票と取引の内容が一致しません");
 if(!original&&(entry.sequence!==d.transactionSequence||(e.kind==="sale"?e.cart.total:e.refund)!==d.amount))throw Error("帳票と取引番号・金額が一致しません");
 closeDocumentSelection();resetTransactionSelection();
 txAfter=Math.floor((entry.sequence-1)/20)*20;
 const ids=await transactions();
 if(db!==active||locked||!ids?.includes(id))throw Error("取引一覧を確認できません");
 await selectTransaction(id);
 if(db!==active||locked||selectedTx?.event.id!==id||selectedTx.sequence!==entry.sequence)throw Error("取引の選択状態が変わりました");
 const row=[...$("issueTransactions").querySelectorAll("[data-transaction-id]")].find(r=>r.dataset.transactionId===id);
 if(!row)throw Error("取引一覧の表示を確認できません");
 $("issueTransactionHeading").focus();row.scrollIntoView({block:"center"});
 notice((original?"元売上":"帳票に対応する取引")+"を表示しました。発行・返品・印刷は行っていません。")
}
$("issueDocumentTransaction").onclick=task(()=>openLinkedTransaction());
$("issueOriginalTransaction").onclick=task(()=>openLinkedTransaction(true));
async function detail(id){closeDocumentSelection();const active=db,value=await active.getIssuanceDocumentHistory(id);if(db!==active||locked)throw Error("台帳の状態が変更されました。再読込してください");renderDetail(value)}
$("issueCloseDetail").onclick=task(async()=>{closeDocumentSelection();$("issueSearchHeading").focus();$("issueSearchPanel").scrollIntoView({block:"start"});notice("帳票一覧に戻りました。")});
function renderDetail(value){clearPrint();selectedDoc=value;const d=value.selected;$("issueSelectedSummary").textContent="操作対象："+d.documentNumber+" ／ "+names[d.mode]+" ／ "+(d.recipient||"無記名")+" ／ "+yen(d.amount)+" ／ 取引 "+d.transactionSequence+" ／ 取引日 "+d.transactionDate+" ／ "+names[d.status]+" ／ "+names[d.delivery];const box=$("issueHistory");box.replaceChildren(el("p","選択："+selectedDoc.selected.documentNumber));for(const row of selectedDoc.chain){const section=el("section");section.append(el("strong",names[row.status]));renderDocument(section,row.document);for(const o of row.outputs)section.append(el("p","出力要求："+o.requestId+" ／ "+names[o.resolution??"pending"]));box.append(section)}for(const e of selectedDoc.events)box.append(el("p",e.command.at+" ／ "+names[e.command.type]+(e.command.reason?" ／ "+e.command.reason:"")));$("issueDetail").hidden=false;sync()}
$("issueActionPreview").onclick=task(async()=>{if(!selectedDoc||selectedDoc.selected.status!=="current")throw Error("現行帳票を選択してください");const type=$("issueAction").value,documentId=selectedDoc.selected.documentId;if(!allowedDocumentActions().includes(type))throw Error("現在の帳票では選択した操作を実行できません");let command,options={};if(type==="correct"){command=req(type,{documentId,recipient:$("issueCorrectRecipient").value,reason:$("issueReason").value});options=await evidence(command,await db.getEntry(selectedDoc.selected.transactionId),selectedDoc.selected.mode)}else if(type==="cancel")command=req(type,{documentId,reason:$("issueReason").value});else if(type==="output")command=req(type,{documentId,medium:"paper-simulation"});else{const row=selectedDoc.chain.find(r=>r.document.documentId===documentId),pending=row.outputs.find(o=>o.resolution===null);if(!pending)throw Error("未確認の出力要求がありません");command=req(type,{documentId,outputRequestId:pending.requestId,confirmation:type==="delivered"?"simulated-delivery-confirmed":"simulated-delivery-unknown"})}await preview(command,options)});
function displayCommitResult(result,target,displayError="",printFailure=null){
 const e=result.event,c=e.command,d=e.document,number=d?.documentNumber??target?.documentNumber??"履歴で確認してください";
 const text=reviewActions[c.type]+"："+number;
 const descriptions={issue:"新しい帳票を記録しました。",correct:"訂正後の帳票と元の履歴を保持しています。",output:"出力要求を記録しました。交付結果は未確認です。",delivered:"交付済みの確認結果を記録しました。",unknown:"交付結果不明を記録しました。自動再出力は行いません。",cancel:"取消を記録しました。元取引・番号・履歴は保持しています。"};
 const box=$("issueCommitResultBody");box.replaceChildren(el("p",text),el("p",descriptions[c.type]),el("p",printFailure?(printFailure.attempted?"印刷操作中に異常が発生しました。実際の印刷・交付結果は自動判定できません。":"印刷操作の開始前に異常が発生しました。印刷は開始していません。"):"実際の発行・印刷は行っていません。"));
 commitRecovery=displayError?{result,target,printFailure}:null;
 $("issueRecoverCommit").hidden=!commitRecovery;
 if(displayError)box.append(el("p",printFailure?"出力要求は保存済みです。再印刷せず、保存済み履歴から実際の交付結果を確認してください。":"記録は保存済みですが、画面の更新を完了できませんでした。再度確定せず、保存済み履歴を確認してください。"));
 $("issueCommitResult").hidden=false;
 notice(printFailure?"出力要求は保存済みです。印刷・交付結果を確認してください。":"試験確定完了。"+text+"。"+(displayError?"記録は保存済みです。再読込して履歴を確認してください。":"実際の発行・印刷は行っていません。"));
}
async function commitReview(showPrint){
 if(!db||locked||!plan||showPrint&&!plan.event.document)return;
 requireIssuanceCashReady();
 if(showPrint)currentPrintLayout();
 if(!confirm("練習用："+reviewActions[plan.event.command.type]+"を確定しますか？"))return;
 const p=plan,active=db,target=selectedDoc?.selected;discard();
 const result=await active.commitIssuanceCommand(p.token,"issuance-simulation-commit-verified");
 // The transaction has committed. Later UI errors must not be described as a failed commit.
 try{
  if(locked||db!==active)throw Error("台帳の状態が変更されました");
  await refresh();if(locked||db!==active)throw Error("台帳の状態が変更されました");
  if(result.event.document)await detail(result.event.document.documentId);
  if(showPrint&&result.event.document){await showPrintPreview();$("issuePrintPanel").scrollIntoView({block:"start"});}
 }catch(e){
  invalidateSearch("帳票一覧を更新できませんでした。再読込または検索を行ってください。");
  resetTransactionSelection();
  displayCommitResult(result,target,e.message||"画面更新エラー");return
 }
 displayCommitResult(result,target)
}
$("issueRecoverCommit").onclick=task(async()=>{
 if(!commitRecovery||locked||!db)return;
 const saved=commitRecovery,active=db,e=saved.result.event,id=e.document?.documentId??saved.target?.documentId;
 try{
  if(!id)throw Error("保存済み帳票を特定できません");
  await refresh();if(db!==active||locked)throw Error("台帳の状態が変更されました");
  const history=await active.getIssuanceDocumentHistory(id);
  if(history.selected.documentId!==id||!history.events.some(item=>item.command.requestId===e.command.requestId&&item.command.type===e.command.type))throw Error("保存済み操作の履歴が一致しません");
  if(db!==active||locked)throw Error("台帳の状態が変更されました");
  clearSearchFields();
  $("issueQuery").value=history.selected.documentNumber;
  await search(1);if(db!==active||locked)throw Error("台帳の状態が変更されました");
  await detail(id);if(!selectedDoc.events.some(item=>item.command.requestId===e.command.requestId&&item.command.type===e.command.type))throw Error("保存済み操作の履歴が一致しません");
  $("issueDetailHeading").focus();$("issueDetail").scrollIntoView({block:"start"});
  notice("保存済みの操作履歴を確認しました。再確定・再印刷は行っていません。")
 }catch(error){
  invalidateSearch("保存済み履歴を表示できませんでした。再読込して確認してください。");
  displayCommitResult(saved.result,saved.target,error.message||"履歴確認エラー",saved.printFailure)
 }
});
$("issueCloseCommitResult").onclick=()=>{clearCommitResult();sync()};
$("issueCommit").onclick=task(()=>commitReview(false));$("issueCommitPrint").onclick=task(()=>commitReview(true));
$("issueDiscard").onclick=()=>{discard();notice("確定前確認を取り消しました。")};
for(const id of ["issueMode","issueRecipient","issueEvidence","issueRounding","issueAction","issueCorrectRecipient","issueReason"])$(id).addEventListener("input",discard);
for(const id of searchFieldIds)$(id).addEventListener("input",()=>invalidateSearch());
for(const id of ["issueQuery","issueMin","issueMax"])$(id).addEventListener("keydown",event=>{
 if(event.key!=="Enter"||event.isComposing||event.keyCode===229||event.repeat)return;
 event.preventDefault();if(!busy&&!locked&&db)$("issueSearch").click()
});
// Preview is read-only and rebuilt from the current persisted, verified history.
function preferenceNotice(s){$("issuePrintPreferenceStatus").textContent=s}
function applyPrintPreferences(){
 const p=printPreferences.paper,range=p==="58"?[40,54]:p==="80"?[48,76]:[150,190];
 $("issuePaper").value=p;$("issuePrintWidth").min=String(range[0]);$("issuePrintWidth").max=String(range[1]);$("issuePrintWidth").value=String(printPreferences.widths[p])
}
function loadPrintPreferences(){
 try{const raw=localStorage.getItem(printPreferenceKey);printPreferences=raw===null?defaultIssuancePrintPreferences():validateIssuancePrintPreferences(JSON.parse(raw));preferenceNotice(raw===null?"初期印字設定を使用しています。":"この端末の前回印字設定を読み込みました。")}
 catch{printPreferences=defaultIssuancePrintPreferences();preferenceNotice("保存済み印字設定を読み込めないため、初期値を使用します。")}
 applyPrintPreferences()
}
function savePrintPreferences(next){
 printPreferences=validateIssuancePrintPreferences(next);
 try{localStorage.setItem(printPreferenceKey,JSON.stringify(printPreferences));preferenceNotice("この端末に印字設定を保存しました。")}
 catch{preferenceNotice("端末への設定保存に失敗しました。この画面でのみ有効です。")}
}
function rememberPrintWidth(){
 const raw=$("issuePrintWidth").value;if(!/^\d+$/.test(raw))throw Error("印字幅は整数で指定してください");
 savePrintPreferences(updateIssuancePrintPreferences(printPreferences,$("issuePaper").value,Number(raw)))
}
function paperChanged(){
 if(busy||locked||!db)return;
 discard();savePrintPreferences(updateIssuancePrintPreferences(printPreferences,$("issuePaper").value));applyPrintPreferences()
}
$("issuePaper").addEventListener("change",paperChanged);$("issuePrintWidth").addEventListener("input",discard);
$("issuePrintWidth").addEventListener("change",()=>{if(busy||locked||!db)return;try{rememberPrintWidth()}catch{preferenceNotice("無効な印字幅は保存しません。有効な範囲を入力してください。")}});
$("issuePrintReset").onclick=task(async()=>{if(!db||locked)return;if(!confirm("用紙とすべての印字幅を初期設定に戻しますか？"))return;discard();savePrintPreferences(defaultIssuancePrintPreferences());applyPrintPreferences()});
$("issuePrintClear").onclick=()=>{clearPrint();sync()};
function currentPrintLayout(){
 const paper=$("issuePaper").value,raw=$("issuePrintWidth").value;if(!/^\d+$/.test(raw))throw Error("印字幅は整数で指定してください");return issuancePrintPaper(paper,Number(raw))
}
async function showPrintPreview(){
 if(!db||locked||!selectedDoc)throw Error("保存済み帳票を選択してください");
 discard();const active=db,id=selectedDoc.selected.documentId,{paper,contentWidth}=currentPrintLayout();
 const history=await active.getIssuanceDocumentHistory(id),model=layoutVerifiedIssuanceHistory(history,id,{paper,contentWidth});
 if(locked||db!==active)throw Error("台帳の状態が変わりました");
 savePrintPreferences(updateIssuancePrintPreferences(printPreferences,paper,contentWidth));
 selectedDoc=history;const box=$("issuePrintPreviewBody");renderIssuancePrintModel(box,model);printModel=model;box.hidden=false;
 $("issuePrintStatus").textContent="練習用プレビュー："+model.layout.contentWidth+"mm ／ "+model.statusLabel+"。印刷・交付は行っていません。";
}
$("issuePrintPreview").onclick=task(showPrintPreview);
// Printing records an output request before opening the browser dialog.
// Cancellation, afterprint and successful return from print never imply delivery.
window.addEventListener("afterprint",clearPrintSheet);
$("issuePrintExecute").onclick=task(async()=>{
 if(!db||locked||!printModel||printModel.status!=="current")throw Error("現行帳票のプレビューを確認してください");
 requireIssuanceCashReady();
 const model=structuredClone(printModel),active=db,id=model.documentId,target=selectedDoc?.selected;
 if(!confirm("練習用・発行不可の帳票を印刷しますか？ 出力要求を先に保存し、交付は別に確認します。"))return;
 const history=await active.getIssuanceDocumentHistory(id),latest=layoutVerifiedIssuanceHistory(history,id,{paper:model.layout.paper,contentWidth:model.layout.contentWidth});
 if(JSON.stringify(latest)!==JSON.stringify(model)||latest.status!=="current")throw Error("帳票の状態が変更されました。再プレビューしてください");
 const command=req("output",{documentId:id,medium:"paper-simulation"}),p=await active.previewIssuanceCommand(command);
 if(locked||db!==active)throw Error("台帳の状態が変わりました");
 const result=await active.commitIssuanceCommand(p.token,"issuance-simulation-commit-verified");
 if(result.event.command.requestId!==command.requestId||result.duplicate)throw Error("新規出力要求の保存を確認できません");
 // The output request is durable; neither printer errors nor UI errors undo it.
 let attempted=false;
 try{
  discard();await refresh();
  if(locked||db!==active)throw Error("台帳の状態が変更されました");
  const current=await active.getIssuanceDocumentHistory(id),row=current.chain.find(r=>r.document.documentId===id);
  if(row?.status!=="current"||!row.outputs.some(o=>o.requestId===command.requestId&&o.resolution===null))throw Error("出力要求の状態が変わりました");
  const verified=layoutVerifiedIssuanceHistory(current,id,{paper:model.layout.paper,contentWidth:model.layout.contentWidth});
  if(JSON.stringify(verified)!==JSON.stringify(model)||locked||db!==active)throw Error("帳票の状態が変わりました");
  renderIssuancePrintModel($("issuePrintSheet"),verified);document.body.classList.add("issue-print-authorized");
  attempted=true;window.print();
  $("issuePrintStatus").textContent="出力要求を保存しました。印刷結果は自動判定しません。交付確認または結果不明を記録してください。";
  notice("練習印刷の操作を終了しました。交付結果は未確認です。");
 }catch(error){
  invalidateSearch("印刷操作を完了できませんでした。保存済み帳票・履歴から交付結果を確認してください。");
  displayCommitResult(result,target,error.message||"印刷操作エラー",{attempted});
 }finally{clearPrintSheet()}
});
function invalidateStorageDisplay(){
 migrationNoticeRevision++;migrationLayoutRecheckRequired=true;migrationReadFailed=true;
 discardRestore();currentFingerprint=null;
 clearBackupDownload();clearPeriodDownloads();renderBackupReminder();
 $("issueStorageLayout").textContent="保管方式の再確認が必要です";
 $("issueStorageStatus").textContent=migrationReadFailureNotice;
 for(const id of ["issueStorageAreas","issueStoragePartitions","issueStorageMonths","issueStorageTransactionMonths"])$(id).replaceChildren();
 sync()
}
async function showStorageSummary(){
 if(!db)return;const active=db,revision=migrationNoticeRevision;
 let s;
 try{s=await active.readIssuanceStorage()}
 catch{
  if(db!==active||locked||revision!==migrationNoticeRevision)return;
  invalidateStorageDisplay();notice(migrationReadFailureNotice);return
 }
 if(db!==active||locked||revision!==migrationNoticeRevision)return;
 const wasPending=migrationLayoutRecheckRequired;
 if(recoveryItems)recoveryItems.outputs=s.unresolvedOutputs;renderRecoveryItems();renderStorageSummary(s,revision);
 if(wasPending){
  // Layout confirmation alone does not confirm current backup contents.
  // Recheck the current fingerprint without writing a verification record.
  await checkBackupContent()
 }
 if(db===active&&!locked&&revision===migrationNoticeRevision&&!migrationLayoutRecheckRequired)notice("保管状態を再確認しました。")
}
function renderStorageSummary(s,revision=migrationNoticeRevision){
 // A read begun before a newer peer notice cannot clear that notice.
 if(revision!==migrationNoticeRevision)return;
 const wasPending=migrationLayoutRecheckRequired;
 const layoutChanged=!!storageInfo&&storageInfo.storageMode!==s.storageMode;
 storageInfo=s;
 migrationLayoutRecheckRequired=false;migrationReadFailed=false;
 if(wasPending)$("issueMigrationStatus").textContent=s.storageMode==="partitioned-ledger"?"保管方式の再確認が完了しました。期間別保管への移行は不要です。":"保管方式の再確認が完了しました。必要な場合は移行内容を確認してください。";
 if(layoutChanged){
  const hadMigrationPlan=!!migrationPlan;
  migrationPlan=null;clearBackupDownload();clearPeriodDownloads();
  if(hadMigrationPlan)$("issueMigrationStatus").textContent="保管方式が変更されたため、以前の移行確認を解除しました。現在の保管状態を確認してください。"
 }
 const a=s.areas,partitioned=s.storageMode==="partitioned-ledger",fmt=n=>nf.format(n);
 $("issueStorageLayout").textContent=partitioned?"期間別分割保管（"+s.partitions.length+"区画）":"単一台帳";
 const areas=$("issueStorageAreas");areas.replaceChildren();
 areas.append(el("p",(partitioned?"現行・末尾追記区画"+(a.currentMonth?"（"+a.currentMonth+"）":""):"現行単一台帳")+" ／ "+fmt(a.currentEvents)+"件 ／ "+fmt(a.currentBytes)+"バイト"));
 areas.append(el("p","確定区画 "+a.sealedPartitions+"件 ／ 履歴 "+fmt(a.sealedEvents)+"件 ／ "+fmt(a.sealedBytes)+"バイト"));
 areas.append(el("p","管理ヘッダ "+fmt(a.headerBytes)+"バイト ／ 保管構造合計 "+fmt(a.serializedBytes)+"バイト（JSON換算）"));
 const parts=$("issueStoragePartitions");parts.replaceChildren();
 for(const p of s.partitions)parts.append(el("p","区画 "+p.index+" ／ "+p.month+" ／ "+(p.sealed?"確定・追記なし":"末尾・追記可能")+" ／ "+fmt(p.eventCount)+"件 ／ "+fmt(p.recordBytes)+"バイト"));
 const label={normal:"通常",warning:"注意",critical:"上限接近",full:"上限到達"}[s.level];
 $("issueStorageStatus").textContent=label+" ／ 発行履歴 "+s.usedEvents+" / "+s.eventLimit+"件（残り "+s.remainingEvents+"件） ／ "+s.usedBytes.toLocaleString("ja-JP")+" / "+s.byteLimit.toLocaleString("ja-JP")+"バイト ／ 帳票 "+s.documents+"件 ／ 未確認出力 "+s.unresolvedOutputs+"件"+(s.level==="normal"?"":"。保存・照合を行い、容量上限に達する前に運用を停止してください。保存だけでは空き容量は増えません。") +" ／ 出力確認用予約 "+s.reservedEvents+"件・"+fmt(s.reservedBytes)+"バイト ／ 通常操作用残り "+fmt(s.availableEvents)+"件・"+fmt(s.availableBytes)+"バイト"+(s.reserveShortfall?"。旧台帳の確認用容量が不足しています。新規操作を停止し、残容量で可能な確認を優先してください。":s.availableEvents===0||s.availableBytes===0?"。通常操作用の予備容量を除いた空きがありません。未確認出力の確認を優先してください。":"");
 const monthList=$("issueStorageMonths");monthList.replaceChildren();for(const row of s.eventMonths)monthList.append(el("p",row.month+" ／ 帳票 "+row.documents+"件 ／ 操作 "+row.events+"件 ／ 未確認出力 "+row.unresolvedOutputs+"件"));
 if(!s.eventMonths.length)monthList.append(el("p","発行履歴はありません。"));
 const txList=$("issueStorageTransactionMonths");txList.replaceChildren();for(const row of s.transactionMonths)txList.append(el("p",row.month+" ／ 帳票 "+row.documents+"件"));
 if(!s.transactionMonths.length)txList.append(el("p","発行帳票はありません。"))
}
$("issueStorageRefresh").onclick=task(async()=>{if(locked||!db)return;await showStorageSummary()});
// Only a validated transaction snapshot, not issued documents, feeds Data Lab.
function transferNotice(s){$("issueTransferStatus").textContent=s}
function transferRange(){const from=$("issueTransferFrom").value,to=$("issueTransferTo").value;if(!from||!to||from>to)throw Error("対象営業日を確認してください");return {from,to}}
$("issueTransferFrom").value=$("issueTransferTo").value=day();
for(const key of ["issueTransferFrom","issueTransferTo"])$(key).addEventListener("input",()=>{clearTransfer();sync()});
$("issueTransferCheck").onclick=task(async()=>{
 if(!db||locked)throw Error("台帳が利用できません");
 discard();const active=db,{from,to}=transferRange(),full=await active.readIssuanceTransferSnapshot();
 const result=buildTransfer(full,from,to),sales=await packetText(result.packet),stock=await packetText(result.stockPacket);
 if(locked||db!==active)throw Error("台帳の状態が変わりました");
 transferPlan={from,to,sales,stock};transferNotice(result.days+"営業日 ／ 売上 "+yen(result.sales)+" ／ 返金 "+yen(result.refunds)+" ／ 純売上 "+yen(result.net)+"。練習連携のみ。")
});
async function downloadTransfer(kind){
 if(!db||locked||!transferPlan)throw Error("先に連携内容を確認してください");
 const active=db,p=transferPlan,{from,to}=transferRange();if(from!==p.from||to!==p.to)throw Error("対象期間が変わりました");
 const result=buildTransfer(await active.readIssuanceTransferSnapshot(),from,to);
 const current=await packetText(kind==="sales"?result.packet:result.stockPacket);
 if(locked||db!==active||current!==p[kind])throw Error("元取引が変わりました。再確認してください");
 const url=URL.createObjectURL(new Blob([current],{type:"application/json"})),a=el("a");a.href=url;a.download="OGB-POS-ISSUANCE-PRACTICE-"+kind+"-"+from+"-"+to+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 transferNotice("練習連携ファイルの保存操作を行いました。保存先を確認してください。")
}
$("issueTransferSales").onclick=task(()=>downloadTransfer("sales"));$("issueTransferStock").onclick=task(()=>downloadTransfer("stock"));
// Restore plan is UI-local; input changes discard it. The backend also
// revalidates the complete payload and pristine target in its write transaction.
let periodUrls=[],singleBackupUrl=null,singleBackupFingerprint=null,periodBackupFingerprint=null;
function clearBackupDownload(){
 backupFileAwaitingVerification=false;
 if(singleBackupUrl)URL.revokeObjectURL(singleBackupUrl);
 singleBackupUrl=null;singleBackupFingerprint=null;
 for(const id of ["issueBackupRetry","issueBackupQuickRetry"]){const a=$(id);a.removeAttribute("href");a.removeAttribute("download");a.hidden=true}
}
for(const id of ["issueBackupRetry","issueBackupQuickRetry"])$(id).addEventListener("click",e=>{e.preventDefault();if(busy||locked||!db||!singleBackupUrl)return;void retryBackupDownload($(id),false)});
function clearPeriodDownloads(){backupFileAwaitingVerification=false;for(const url of periodUrls)URL.revokeObjectURL(url);periodUrls=[];periodBackupFingerprint=null;$("issuePeriodDownloads").replaceChildren()}
// A successful comparison of a newer file can establish that older
// offered downloads are stale even though the compared file is current.
function retireMismatchedDownloads(fingerprint){
 if(singleBackupUrl&&singleBackupFingerprint!==fingerprint)clearBackupDownload();
 if(periodUrls.length&&periodBackupFingerprint!==fingerprint)clearPeriodDownloads()
}
function backupNotice(v){$("issueBackupStatus").textContent=v;$("issueBackupQuickStatus").textContent=v}
$("issueBackupJump").onclick=()=>{$("issueBackupPanel").scrollIntoView({block:"start"});$("issueBackupSave").focus()};
$("issueBackupQuickVerify").onclick=()=>{if(busy||locked||cashUiRecovery||!db)return;$("issueRestoreControls").scrollIntoView({block:"start"});$( $("issueBackupMode").value==="period"?"issuePeriodControlFile":"issueBackupFile").focus()};
let restoreRevision=0;
function discardRestore(){restoreRevision++;restorePlan=null;migrationPlan=null;clearRestoreSummary();clearMigrationStatus();sync()}
function backupErrorMessage(error){
 const message=String(error?.message??"");
 if(/[ぁ-んァ-ヶ一-龯]/u.test(message))return message;
 if(message==="Password required")return "暗号化されたバックアップです。保存時のパスワードを入力してください。";
 if(message==="Incorrect password or damaged encrypted backup")return "パスワードが違うか、保存ファイルが破損しています。パスワードとファイルを確認してください。";
 if(message==="Backup is not password protected")return "このファイルは暗号化されていません。読み込みパスワードを空欄にしてください。";
 if(message.startsWith("Password must contain")||message==="Password too long")return "パスワードは12～128文字で設定してください。制御文字は使用できません。";
 if(/pristine|overwrite refused/i.test(message))return "既存データがある台帳には復元できません。既存データは変更していません。";
 if(/differs from current register/i.test(message))return "現在の台帳と保存ファイルの内容が一致しません。新しいバックアップを保存してください。";
 if(/foreign|register mismatch/i.test(message))return "この台帳用のバックアップか、必要なファイルがそろっているかを確認してください。";
 if(/limit|capacity|too large|size/i.test(message))return "保存ファイルの容量・件数が対応範囲内か確認してください。";
 if(/checksum|length mismatch|signature|format|encoding|JSON|encrypted backup|unexpected|invalid issuance package/i.test(message))return "ファイルの形式または内容を確認できません。保存した元のバックアップを選び直してください。";
 return "バックアップを確認できませんでした。保存ファイルと台帳の状態を確認し、再度操作してください。"
}
function backupTask(fn){return task(async()=>{try{await fn()}catch(e){discardRestore();backupNotice("処理を中止しました："+backupErrorMessage(e))}finally{$("issueBackupPassword").value="";$("issueBackupRepeat").value="";$("issueBackupReadPassword").value=""}})}
const passwordOf=id=>$(id).value||undefined;
const maxBackupFile=ISSUANCE_BACKUP_FILE_BYTES;
async function readBackupFile(f){
 if(!f)throw Error("保存したバックアップファイルを選択してください");
 if(!f.size||f.size>maxBackupFile)throw Error("保存ファイルの種類・容量を確認してください");
 return new TextDecoder("utf-8",{fatal:true}).decode(await f.arrayBuffer())
}
async function readBackup(){
 const password=passwordOf("issueBackupReadPassword");
 if($("issueBackupMode").value!=="period"){
  const file=$("issueBackupFile").files[0];
  if(file&&await isIssuancePackage(file)){
   backupNotice("バックアップを確認しています。");
   return {mode:"period",...await unpackIssuancePeriods(file),password}
  }
  return {mode:"single",text:await readBackupFile(file),password}
 }
 const control=$("issuePeriodControlFile").files[0],files=Array.from($("issuePeriodPartFiles").files);
 if(!control)throw Error("管理ファイルを選択してください");
 let info;try{info=validateIssuancePeriodTransport(control.size,files.map(f=>f.size))}catch{throw Error("管理ファイルと全分割ファイルの容量・件数を確認してください")}
 backupNotice("読込対象：管理1件・分割"+files.length+"件 ／ "+nf.format(info.totalBytes)+"バイト。内容を照合しています。");
 // Generated file names contain a zero-padded sequence. Contents are still strictly verified.
 const numbered=files.map(f=>({f,index:Number(f.name.match(/-part-(\d{4})(?: \(\d+\))?\.json$/i)?.[1])}));
 if(numbered.some(x=>!Number.isSafeInteger(x.index)||x.index<1)||new Set(numbered.map(x=>x.index)).size!==numbered.length)throw Error("分割ファイルの番号を確認してください。保存時のファイル名を使用してください");
 numbered.sort((a,b)=>a.index-b.index);
 if(numbered.some((x,i)=>x.index!==i+1))throw Error("分割ファイルの番号が連続していません");
 const controlText=await readBackupFile(control),partTexts=[];
 for(const x of numbered)partTexts.push(await readBackupFile(x.f));
 return {mode:"period",controlText,partTexts,password}
}
const decodeSelected=f=>f.mode==="period"?decodeIssuancePeriodBackup(f.controlText,f.partTexts,registerId,{password:f.password}):decodeIssuanceBackup(f.text,registerId,{password:f.password});
const verifySelected=(f,active=db)=>f.mode==="period"?active.verifyIssuancePeriods(f.controlText,f.partTexts,{password:f.password,includeFingerprint:true}):active.verifyIssuanceSimulationBackup(f.text,{password:f.password,includeFingerprint:true});
const previewSelected=(f,active=db)=>f.mode==="period"?active.previewIssuancePeriodsRestore(f.controlText,f.partTexts,{password:f.password}):active.previewIssuanceSimulationRestore(f.text,{password:f.password});
function describe(s){return "取引 "+s.transactions+"件 ／ 帳票 "+s.documents+"件 ／ 発行履歴 "+s.issuanceEvents+"件 ／ 次回発行番号 "+s.nextNumber+" ／ 未確認出力 "+s.unresolvedOutputs+"件"+(s.pendingId||s.cashPendingId?" ／ 未確定現金処理あり":"")}
function downloadBackup(blob,fingerprint){
 clearBackupDownload();
 singleBackupUrl=URL.createObjectURL(blob);singleBackupFingerprint=fingerprint;
 const filename="OGB-POS-ISSUANCE-PRACTICE-"+day()+"-"+crypto.randomUUID()+".ogbpos";
 for(const id of ["issueBackupRetry","issueBackupQuickRetry"]){const link=$(id);link.href=singleBackupUrl;link.download=filename;link.hidden=false}
 // The initial download is part of the busy save operation. Visible retry
 // links remain disabled until that operation finishes.
 triggerBackupDownload(singleBackupUrl,filename)
}
function triggerBackupDownload(url,filename){const a=el("a");a.href=url;a.download=filename;document.body.append(a);try{a.click()}finally{a.remove()}}
function ensureExportLayout(revision){
 if(migrationLayoutRecheckRequired||revision!==migrationNoticeRevision){
  clearBackupDownload();clearPeriodDownloads();
  throw Error("別画面から保管方式の変更通知を受けました。保管状態を再確認してから保存してください。")
 }
}
async function checkExportCurrent(active,fingerprint,layoutRevision){
 ensureExportLayout(layoutRevision);
 if(db!==active||locked)throw Error("台帳の状態が変わりました。再読込してください");
 let latest,counts;
 try{
  const s=await active.readIssuanceBackupFingerprint({includeCounts:true});latest=s.fingerprint;
  if(!validFingerprint(latest)||!validFingerprint(fingerprint)||!Number.isSafeInteger(s.transactions)||s.transactions<0||!Number.isSafeInteger(s.issuanceEvents)||s.issuanceEvents<0)throw Error("Invalid fingerprint");
  counts={transactions:s.transactions,issuanceEvents:s.issuanceEvents}
 }catch(e){currentFingerprint=null;backupContentFailed=true;renderBackupReminder();throw Error("保存直前の台帳を確認できませんでした。保存をやり直してください。")}
 ensureExportLayout(layoutRevision);
 if(db!==active||locked)throw Error("台帳の状態が変わりました。再読込してください");
 currentCounts=counts;currentFingerprint=latest;backupContentFailed=false;
 if(latest!==fingerprint){
  backupVerifyFailure="バックアップ作成中に保存対象が変更されました。新しいバックアップを保存してください。";renderBackupReminder();
  throw Error(backupVerifyFailure)
 }
}
function retryBackupDownload(link,period){
 const url=link.getAttribute("href"),filename=link.getAttribute("download"),fingerprint=period?periodBackupFingerprint:singleBackupFingerprint,active=db,layoutRevision=migrationNoticeRevision;
 if(busy||locked||cashUiRecovery||migrationLayoutRecheckRequired||!active||!url||!filename)return;
 return backupTask(async()=>{
  try{
   if(!validFingerprint(fingerprint)||(period?!periodUrls.includes(url):singleBackupUrl!==url))throw Error("保存ファイルの情報を確認できません");
   await checkExportCurrent(active,fingerprint,layoutRevision);
   ensureExportLayout(layoutRevision);
   if(db!==active||locked||link.getAttribute("href")!==url||(period?!periodUrls.includes(url):singleBackupUrl!==url))throw Error("保存ファイルの情報が変わりました");
   triggerBackupDownload(url,filename);backupNotice("保存操作を実行しました。保存したファイルを照合してください。")
  }catch(e){
   clearBackupDownload();clearPeriodDownloads();
   backupVerifyFailure="再保存できませんでした。最新のバックアップを作成してください。";
   renderBackupReminder();throw Error(backupVerifyFailure+" "+backupErrorMessage(e))
  }
 })()
}
const saveBackup=backupTask(async()=>{
 clearBackupDownload();clearPeriodDownloads();backupNotice("");
 discard();discardRestore();if(!db||locked)throw Error("台帳が利用できません");
 const active=db,layoutRevision=migrationNoticeRevision;
 ensureExportLayout(layoutRevision);
 const password=passwordOf("issueBackupPassword");if((password??"")!==$("issueBackupRepeat").value)throw Error("保存パスワードが一致しません");
 if(!password&&!confirm("暗号化なしで試験バックアップを保存しますか？"))return;
 backupNotice("バックアップファイルを作成しています。");
 const {bundle,fingerprint}=await active.exportIssuancePeriods({password,includeFingerprint:true}),blob=packIssuancePeriods(bundle);
 await checkExportCurrent(active,fingerprint,layoutRevision);
 ensureExportLayout(layoutRevision);
 downloadBackup(blob,fingerprint);backupVerifyFailure=null;backupFileAwaitingVerification=true;renderBackupReminder();backupNotice("バックアップファイル1件（"+nf.format(blob.size)+"バイト）の保存操作を実行しました。実際の保存先を確認し、保存したファイルで照合してください。受け取れなかった場合は、同じファイルを再保存できます。")
});
$("issueBackupSave").onclick=saveBackup;
$("issueBackupQuickSave").onclick=saveBackup;
$("issuePeriodSave").onclick=backupTask(async()=>{
 clearBackupDownload();discard();discardRestore();clearPeriodDownloads();if(!db||locked)throw Error("台帳が利用できません");
 const layoutRevision=migrationNoticeRevision;ensureExportLayout(layoutRevision);
 const password=passwordOf("issueBackupPassword");if((password??"")!==$("issueBackupRepeat").value)throw Error("保存パスワードが一致しません");
 if(!password&&!confirm("暗号化なしで期間別試験バックアップを作成しますか？"))return;
 const active=db,{bundle,fingerprint}=await active.exportIssuancePeriods({password,includeFingerprint:true}),prefix="OGB-POS-ISSUANCE-PERIOD-"+day()+"-"+crypto.randomUUID();
 const files=[[prefix+"-control.json",bundle.controlText,"管理ファイルを保存"],...bundle.partTexts.map((text,i)=>[prefix+"-part-"+String(i+1).padStart(4,"0")+".json",text,"分割 "+(i+1)+" を保存"])];
 const blobs=files.map(([filename,text,label])=>({filename,label,blob:new Blob([text],{type:"application/json"})}));
 const info=validateIssuancePeriodTransport(blobs[0].blob.size,blobs.slice(1).map(x=>x.blob.size));
 await checkExportCurrent(active,fingerprint,layoutRevision);
 ensureExportLayout(layoutRevision);
 periodBackupFingerprint=fingerprint;
 for(const {filename,label,blob} of blobs){const url=URL.createObjectURL(blob);periodUrls.push(url);const a=el("a",label+"（"+nf.format(blob.size)+"バイト）");a.href=url;a.download=filename;a.addEventListener("click",e=>{e.preventDefault();void retryBackupDownload(a,true)});const row=el("p");row.append(a);$("issuePeriodDownloads").append(row)}
 backupVerifyFailure=null;backupFileAwaitingVerification=true;renderBackupReminder();backupNotice("管理ファイル1件・分割ファイル"+bundle.partTexts.length+"件、合計"+nf.format(info.totalBytes)+"バイトを作成しました。すべて保存してから完全一致を確認してください。")
});
function migrationTask(fn){return backupTask(async()=>{try{await fn()}catch(e){discardRestore();$("issueMigrationStatus").textContent="処理を中止しました："+backupErrorMessage(e)}})}
$("issueMigrationCheck").onclick=migrationTask(async()=>{
 discard();discardRestore();
 if(!db||locked)throw Error("台帳が利用できません");
 const active=db,inputRevision=restoreRevision,noticeRevision=migrationNoticeRevision;
 const ensureSelection=()=>{if(db!==active||locked||registerReloadRequired)throw Error("台帳の状態が変わりました。再読込してください。");if(migrationLayoutRecheckRequired||noticeRevision!==migrationNoticeRevision)throw Error("別画面から保管方式の変更通知を受けました。保管状態を再確認してください。");if(restoreRevision!==inputRevision)throw Error("確認中にファイルまたは入力内容が変わりました。移行内容を再確認してください。")};
 // A missed peer notification must not make an obsolete layout eligible.
 // Check the real layout before reading or decrypting any selected files.
 let latest;
 try{latest=await active.readIssuanceStorage()}
 catch{requireMigrationReload("移行前の保管状態を確認できませんでした。再読込して確認してください。");return}
 ensureSelection();
 const alreadyMigrated=s=>{
  if(s.storageMode==="single-ledger")return false;
  renderStorageSummary(s,noticeRevision);
  migrationPlan=null;
  $("issueMigrationStatus").textContent="既に保管方式が変更されています。移行前確認は不要です。現在の保管状態を確認してください。";
  sync();return true
 };
 if(alreadyMigrated(latest))return;
 const f=await readBackup();ensureSelection();
 if(f.mode!=="period")throw Error("新しいバックアップファイルまたは期間別バックアップを選択してください");
 let p;
 try{p=await active.previewIssuanceStorageMigration(f.controlText,f.partTexts,{password:f.password})}
 catch(e){
  // If the authoritative preview rejected a concurrently changed layout,
  // distinguish it from a bad backup without treating either as success.
  ensureSelection();
  try{latest=await active.readIssuanceStorage()}
  catch{requireMigrationReload("移行前の保管状態を確認できませんでした。再読込して確認してください。");return}
  ensureSelection();
  if(alreadyMigrated(latest))return;
  throw e
 }
 ensureSelection();
 migrationPlan={token:p.token,active,inputRevision};
 $("issueMigrationStatus").textContent="移行前確認：発行履歴 "+p.events+"件 ／ 分割 "+p.partitions+"区画 ／ 次回発行番号 "+p.nextNumber+"。現行台帳との完全一致を確認しました。まだ台帳を書き換えていません。"
});
function requireMigrationReload(message){
 locked=true;registerReloadRequired=true;storageInfo=null;currentCounts=null;currentFingerprint=null;recoveryItems=null;
 clearBackupDownload();clearPeriodDownloads();clearPendingDisplay();clearClosingDisplay();
 resetTransactionSelection();invalidateSearch("台帳の状態を再確認してください。");$("issueTransactions").replaceChildren();
 $("issueCashStatus").textContent="台帳の状態を再確認してください。";
 $("issueStorageLayout").textContent="保管方式未確認";$("issueStorageStatus").textContent="再読込して保管状態を確認してください。";
 for(const id of ["issueStorageAreas","issueStoragePartitions","issueStorageMonths","issueStorageTransactionMonths"])$(id).replaceChildren();
 $("issueMigrationStatus").textContent=message;
 notice("期間別保管への移行後の状態確認が必要です。再読込してください。");sync()
}
$("issueMigrationApply").onclick=migrationTask(()=>withRegisterLifecycleLock(async()=>{
 const p=migrationPlan;if(!p||!db||locked)throw Error("移行内容を確認してください");
 if(!confirm("確認した台帳を期間別保管に移行しますか？ 過去の記録を削除せず、容量上限は変わりません。"))return;
 if(db!==p.active||locked||registerReloadRequired||localStorage.getItem(marker)!=="initialized")throw Error("台帳の状態が変わりました。再読込してください。");
 if(migrationPlan!==p||restoreRevision!==p.inputRevision)throw Error("確認後に台帳または入力内容が変わりました。移行内容を再確認してください。");
 let latestStorage;
 try{latestStorage=await p.active.readIssuanceStorage()}
 catch{requireMigrationReload("移行前の保管状態を確認できませんでした。再読込して確認してください。");return}
 if(db!==p.active||locked||registerReloadRequired||localStorage.getItem(marker)!=="initialized"){requireMigrationReload("台帳の状態が変わりました。再読込して確認してください。");return}
 if(migrationPlan!==p||restoreRevision!==p.inputRevision)throw Error("確認後に台帳または入力内容が変わりました。移行内容を再確認してください。");
 if(latestStorage.storageMode!=="single-ledger"){
  renderStorageSummary(latestStorage);migrationPlan=null;
  $("issueMigrationStatus").textContent="既に保管方式が変更されています。移行は実行していません。現在の保管状態を確認してください。";sync();return
 }
 discardRestore();discard();
 let result;
 try{result=await p.active.migrateIssuanceStorage(p.token,"issuance-storage-migration-verified")}
 catch{
  // An aborted or rejected attempt must not leave the old physical layout
  // actionable, including when a different connection changed it.
  requireMigrationReload("今回の移行完了を確認できませんでした。現在の保管方式を再確認するため、移行を繰り返さず再読込してください。");return
 }
 // Notify peers only after the journal reports a committed migration.
 // The message is a hint, never proof of the current storage layout.
 try{migrationChannel?.postMessage({type:"storage-layout-changed",registerId})}catch{/* Preflight remains mandatory without notifications. */}
 // The migration transaction has committed before this UI read. A failed
 // refresh must not imply that the migration can safely be performed again.
 try{
  if(db!==p.active||locked||registerReloadRequired||localStorage.getItem(marker)!=="initialized")throw Error("Register changed");
  await refresh();
  if(db!==p.active||locked||registerReloadRequired||localStorage.getItem(marker)!=="initialized"||storageInfo?.storageMode!=="partitioned-ledger")throw Error("Migration display unconfirmed")
 }catch{
  requireMigrationReload("移行前後の完全一致は確認済みです。画面の更新を完了できませんでした。移行を繰り返さず再読込してください。");return
 }
 $("issueMigrationStatus").textContent="移行完了：発行履歴 "+result.events+"件 ／ "+result.partitions+"区画。移行前後の完全一致を確認しました。";
}));
$("issueBackupVerify").onclick=backupTask(async()=>{
 discardRestore();if(!db||locked)throw Error("台帳が利用できません");const active=db,revision=backupRecordRevision,inputRevision=restoreRevision,layoutRevision=migrationNoticeRevision;
 const ensureSelection=()=>{
  if(db!==active||locked||registerReloadRequired)throw Error("台帳の状態が変わりました。再読込してください");
  if(migrationLayoutRecheckRequired||layoutRevision!==migrationNoticeRevision)throw Error("保管方式の変更通知を受けました。保管状態を再確認してから照合してください。");
  if(inputRevision!==restoreRevision)throw Error("照合中にファイルまたは入力内容が変わりました。保存ファイルを再照合してください。")
 };
 try{
  ensureSelection();
  const snapshot=backupRecordSnapshot(),f=await readBackup();
  ensureSelection();
  const s=await verifySelected(f,active);
  ensureSelection();
  if(!s.identical||!validFingerprint(s.fingerprint))throw Error("照合結果を確認できませんでした。再読込してください");
  await withBackupRecordLock(async()=>{
   ensureSelection();
   // Recheck the ledger and metadata inside the shared writer lock.
   let latest;
   try{latest=await active.readIssuanceBackupFingerprint();if(!validFingerprint(latest))throw Error("Invalid verified fingerprint")}
   catch{
    // A failed final ledger read cannot establish that any offered download
    // still represents the current ledger. Revoke both kinds of links.
    clearBackupDownload();clearPeriodDownloads();
    backupContentFailed=true;currentFingerprint=null;
    throw Error("照合結果の再確認ができませんでした。古い保存リンクを無効にしました。保存ファイルを再照合してください。")
   }
   ensureSelection();
   if(latest!==s.fingerprint){
    clearBackupDownload();clearPeriodDownloads();
    throw Error("照合中に保存対象が変更されました。最新のバックアップを保存して再照合してください。")
   }
   retireMismatchedDownloads(latest);
   ensureSelection();
   if(revision!==backupRecordRevision||snapshot!==backupRecordSnapshot()){
    invalidateExternalBackupRecord();
    throw Error("照合中に別画面で照合記録が変更されました。今回の照合記録は保存せず、再照合してください。")
   }
   if(!rememberBackupCheck(s)){backupNotice("照合記録の保存を完了できませんでした。保存ファイルの内容は一致していますが、照合記録の再確認が必要です。");return}
   backupNotice("完全一致を確認（確認時点）："+describe(s))
  })
 }catch(e){
  backupVerifyFailure=backupErrorMessage(e);currentFingerprint=null;renderBackupReminder();throw e
 }
});
function clearRestoreSummary(){
 $("issueRestoreSummary").hidden=true;$("issueRestoreSummaryRows").replaceChildren();
 $("issueRestoreApply").textContent="確認した台帳を復元";
}
function renderRestoreSummary(payload,summary,verifyOnly=false){
 const {full,ledger}=payload;
 const dateFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"});
 function range(values){
  let first=null,last=null;
  for(const value of values){if(first===null||value<first)first=value;if(last===null||value>last)last=value}
  return first===null?"記録なし":first===last?first:first+" ～ "+last
 }
 const day=full.cashbook.days.at(-1),rows=[
  ["今回の操作",verifyOnly?"既存台帳の確認・業務復帰（取引・帳票を書き換えません）":"保存ファイルから台帳を復元（既存記録の上書き不可）"],
  ["取引の対象期間",range(full.journal.entries.map(row=>row.event.businessDate))],
  ["帳票履歴の記録期間（日本時間）",range(ledger.events.map(event=>dateFormat.format(new Date(event.command.at))))],
  ["確定済み取引",nf.format(summary.transactions)+"件"],
  ["発行帳票",nf.format(summary.documents)+"件"],
  ["帳票履歴",nf.format(summary.issuanceEvents)+"件"],
  ["次回発行番号",nf.format(summary.nextNumber)],
  ["最終営業日",day?day.date+" ／ "+(day.close?"締め済み":"営業中"):"営業日なし"],
  ["未確定現金処理",summary.pendingId||summary.cashPendingId?"あり（復元後に確認が必要です）":"なし"],
  ["未確認の帳票出力",nf.format(summary.unresolvedOutputs)+"件"]
 ];
 const box=$("issueRestoreSummaryRows");box.replaceChildren();
 for(const [label,value] of rows){const row=el("tr");const th=el("th",label);th.scope="row";row.append(th,el("td",value));box.append(row)}
 $("issueRestoreApply").textContent=verifyOnly?"一致を再確認して業務へ復帰":"確認した台帳を復元";
 $("issueRestoreSummary").hidden=false;
}
$("issueRestoreCheck").onclick=backupTask(async()=>{
 discard();discardRestore();
 const active=db,saved=localStorage.getItem(marker),revision=restoreRevision,layoutRevision=migrationNoticeRevision;
 const ensureTarget=()=>{
  if(registerReloadRequired||db!==active||localStorage.getItem(marker)!==saved)throw Error("台帳の状態が変わりました。再読込してください。");
  if(migrationLayoutRecheckRequired||layoutRevision!==migrationNoticeRevision)throw Error("保管方式の変更通知を受けました。保管状態を再確認してから復元内容を確認してください。");
  if(restoreRevision!==revision)throw Error("確認中にファイルまたは入力内容が変わりました。復元内容を再確認してください。")
 };
 ensureTarget();
 const f=await readBackup();
 ensureTarget();
 const payload=await decodeSelected(f),summary=issuanceBackupSummary(payload,registerId);
 ensureTarget();
 if(payload.full.catalog.issuerHistory?.some(v=>v.issuer.registrationNumber!=="T0000000000000"||v.issuer.name!=="架空のOGB練習商店"))throw Error("この画面の固定架空発行者の保存ファイルではありません");
 let candidate;
 if(active){
  try{const p=await previewSelected(f,active);candidate={...f,token:p.token}}
  catch(e){
   ensureTarget();
   // A missing local marker does not imply an empty IndexedDB.
   if(!locked||!(saved==="restoring"||saved===null))throw e;
   const verified=await verifySelected(f,active);
   if(!verified.identical)throw Error("保存ファイルの内容が一致しません。");
   candidate={...f,verifyOnly:true}
  }
 }else{
  // Do not create a database at preview time, even after loss.
  candidate={...f,create:true}
 }
 ensureTarget();
 restorePlan={...candidate,active,saved,revision,layoutRevision};
 renderRestoreSummary(payload,summary,!!candidate.verifyOnly);
 backupNotice((candidate.verifyOnly?"既存台帳の確認・業務復帰：保存ファイルと一致しました。取引・帳票を再復元する必要はありません。":"復元前確認：")+describe(summary)+"。まだ台帳を書き換えていません。")
});
$("issueRestoreApply").onclick=backupTask(()=>withRegisterLifecycleLock(async()=>{
 const p=restorePlan;if(!p||!confirm(p.verifyOnly?"既存台帳と保存ファイルの一致を再確認し、通常業務に戻ります。取引・帳票は書き換えません。よろしいですか？":"表示された対象期間・取引件数・帳票件数を確認しましたか？ この試験台帳を復元します。既存の記録は上書きしません。"))return;
 if(registerReloadRequired||db!==p.active||localStorage.getItem(marker)!==p.saved)throw Error("復元前確認後に台帳の状態が変わりました。再読込してください。");
 if(migrationLayoutRecheckRequired||p.layoutRevision!==migrationNoticeRevision)throw Error("保管方式の変更通知を受けました。保管状態を再確認してから復元内容を確認してください。");
 if(restorePlan!==p||restoreRevision!==p.revision)throw Error("確認後に入力内容が変わりました。復元内容を再確認してください。");
 backupRecordRecovery=null;
 const revision=backupRecordRevision;let recordSnapshot;
 try{recordSnapshot=backupRecordSnapshot()}catch{/* Restore may proceed without recording a successful verification. */}
 discardRestore();discard();locked=true;
 localStorage.setItem(marker,"restoring");
 if(localStorage.getItem(marker)!=="restoring")throw Error("復元開始の状態記録を保存できません。台帳はまだ書き換えていません。再読込してください。");
 $("issueSetup").hidden=true;sync();
 if(p.create){
  const opened=await openJournal(opts);
  if(registerReloadRequired||localStorage.getItem(marker)!=="restoring"){opened.close();throw Error("台帳の状態が変わりました。再読込してください。")}
  db=opened
 }
 if(!db)throw Error("試験台帳を開けません");
 const target=db;
 const ensureRestoring=()=>{if(registerReloadRequired||db!==target||localStorage.getItem(marker)!=="restoring")throw Error("台帳の状態が変わりました。復元を繰り返さず再読込してください。")};
 ensureRestoring();
 let verified;
 if(p.verifyOnly){verified=await verifySelected(p,target)}
 else{
  const token=p.create?(await previewSelected(p,target)).token:p.token;
  ensureRestoring();
  await target.restoreIssuanceSimulationBackup(token,"issuance-simulation-restore-verified");
  ensureRestoring();
  verified=await verifySelected(p,target)
 }
 ensureRestoring();
 resetTransactionSelection();closeDocumentSelection();txAfter=0;page=1;
 clearSearchFields();appliedSearchFilters={page:1,pageSize:20};searchDirty=false;
 // At this point the restored file and journal have matched. A later
 // UI refresh or state-marker failure does not undo the committed data.
 try{
  await refresh();ensureRestoring();
  localStorage.setItem(marker,"initialized");
  if(localStorage.getItem(marker)!=="initialized")throw Error("台帳状態の記録を保存できません。")
 }catch{
  locked=true;registerReloadRequired=true;
  currentFingerprint=null;currentCounts=null;recoveryItems=null;
  clearBackupDownload();clearPeriodDownloads();
  backupNotice("復元直後の一致は確認済みです。通常業務への復帰を完了できませんでした。復元を繰り返さず再読込し、必要に応じて保存ファイルとの完全一致を確認してください。");
  notice("復元後の状態確認が必要です。再読込してください。");sync();return
 }
 locked=false;
 const active=db;let recordSaved=false,finalConfirmed=false;
 try{
  recordSaved=await withBackupRecordLock(async()=>{
   const latest=await active.readIssuanceBackupFingerprint();
   if(db!==active||locked||!validFingerprint(latest)||latest!==verified.fingerprint)return false;
   finalConfirmed=true;
   if(revision!==backupRecordRevision||recordSnapshot!==backupRecordSnapshot())return false;
   return rememberBackupCheck(verified)
  })
 }catch{/* A committed restore must not be repeated for a metadata failure. */}
 // A peer may have changed the register during the final asynchronous
 // check. A historical match must not be presented as a live unlocked UI.
 if(registerReloadRequired||db!==active||locked){
  locked=true;registerReloadRequired=true;currentFingerprint=null;currentCounts=null;
  backupNotice("保存ファイルとの一致は確認済みですが、台帳の状態が変わりました。再読込して現在の状態を確認してください。");
  notice("業務復帰の状態確認が必要です。再読込してください。");sync();return
 }
 if(!recordSaved){
  currentFingerprint=null;backupRecordFailed=finalConfirmed;backupContentFailed=!finalConfirmed;
  backupFileAwaitingVerification=false;
  backupVerifyFailure="復元済みです。"+(finalConfirmed?"照合記録の保存は未完了です。":"現在の台帳との最終再確認および照合記録の保存は未完了です。")+"復元を繰り返さず、保存ファイルを再照合してください。"
 }
 renderRecoveryItems();renderBackupReminder();
 const result=recordSaved?"復元完了：全取引・発行履歴の完全一致を確認しました。":"復元完了：復元直後の一致は確認済みです。"+(finalConfirmed?"照合記録の保存は未完了です。":"現在の台帳との最終再確認および照合記録の保存は未完了です。")+"復元を繰り返さず、保存ファイルを再照合してください。";
 // The earlier verified snapshot is not a current pending-operation check.
 // When the final check is unavailable, direct the operator to the live panel.
 const followup=!finalConfirmed?"現在の未確定処理は画面上部の案内を確認してください。":verified.pendingId||verified.cashPendingId||verified.unresolvedOutputs?"確認が必要な処理があります。画面上部の案内を確認してください。":"確認待ちの現金処理・帳票出力はありません。";
 backupNotice((p.verifyOnly?result.replace("復元完了：","業務復帰完了（再復元なし）：").replace("復元直後の一致","既存台帳との一致"):result)+followup);
 notice(p.verifyOnly?"既存台帳の確認と業務復帰が完了しました。":"試験台帳の復元が完了しました。")
}));
function renderBackupSelection(){
 const status=$("issueBackupSelection"),period=$("issueBackupMode").value==="period";
 if(!period){
  const f=$("issueBackupFile").files[0];
  status.textContent=f?"選択中："+f.name+"（"+nf.format(f.size)+"バイト）。内容はまだ確認していません。":"保存したバックアップを1つ選択してください。";
  return
 }
 const control=$("issuePeriodControlFile").files[0],parts=Array.from($("issuePeriodPartFiles").files);
 status.textContent="管理ファイル："+(control?control.name:"未選択")+" ／ 分割ファイル："+parts.length+"件 ／ 合計 "+nf.format((control?.size??0)+parts.reduce((n,f)=>n+f.size,0))+"バイト。内容はまだ確認していません。"
}
$("issueBackupMode").addEventListener("change",()=>{
 const period=$("issueBackupMode").value==="period";
 $("issueSingleFileLabel").hidden=period;$("issuePeriodControlLabel").hidden=!period;$("issuePeriodPartsLabel").hidden=!period;
 for(const id of ["issueBackupFile","issuePeriodControlFile","issuePeriodPartFiles","issueBackupReadPassword"])$(id).value="";
 discardRestore();backupNotice("");renderBackupSelection()
});
for(const id of ["issueBackupFile","issuePeriodControlFile","issuePeriodPartFiles"])$(id).addEventListener("input",()=>{discardRestore();backupNotice("");renderBackupSelection()});
$("issueBackupReadPassword").addEventListener("input",()=>{discardRestore();backupNotice("")});
renderBackupSelection();
// Do not reuse an open journal or stale confirmation after page navigation.
window.addEventListener("pagehide",()=>{registerReloadRequired=true;cashRecoveryResult=null;clearPendingDisplay();clearClosingDisplay();clearTransactionDetail();clearCommitResult();recoveryItems=null;clearRestoreSummary();clearBackupDownload();clearPeriodDownloads();locked=true;db?.close();db=null;plan=null;restorePlan=null;migrationPlan=null;storageInfo=null;clearPrint();clearTransfer();sync()});
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
window.addEventListener("storage",e=>{
 if(e.storageArea!==localStorage||!(e.key===null||e.key===marker))return;
 registerReloadRequired=true;
 // clear() reports a null key, not individual removal events.
 locked=true;db?.close();db=null;
 currentCounts=null;currentFingerprint=null;recoveryItems=null;
 clearPendingDisplay();clearClosingDisplay();clearTransactionDetail();clearBackupDownload();clearPeriodDownloads();
 discardRestore();discard();$("issueSetup").hidden=true;backupNotice("");
 notice("別画面で台帳状態が変更されました。再読み込みしてください。");sync()
});
window.addEventListener("storage",e=>{if(e.key===printPreferenceKey&&!busy){discard();loadPrintPreferences()}if(e.storageArea===localStorage&&(e.key===backupCheckKey||e.key===backupCountsKey||e.key===backupPendingKey||e.key===null))invalidateExternalBackupRecord()});
// Optional notification channel. Losing a message does not weaken the
// verified preflight or the atomic journal-side comparison.
try{
 migrationChannel=new BroadcastChannel("ogb-pos-issuance-storage-layout-v1");
 migrationChannel.onmessage=event=>{
  if(event.data?.type!=="storage-layout-changed"||event.data?.registerId!==registerId||!db||locked||registerReloadRequired||storageInfo?.storageMode==="partitioned-ledger")return;
  migrationNoticeRevision++;migrationLayoutRecheckRequired=true;migrationReadFailed=false;
  discardRestore();
  currentFingerprint=null;
  clearBackupDownload();clearPeriodDownloads();renderBackupReminder();
  $("issueMigrationStatus").textContent=migrationRecheckNotice;
  $("issueStorageLayout").textContent="保管方式の再確認が必要です";
  $("issueStorageStatus").textContent="保管状況を更新して確認してください。";
  for(const id of ["issueStorageAreas","issueStoragePartitions","issueStorageMonths","issueStorageTransactionMonths"])$(id).replaceChildren();
  sync()
 };
 window.addEventListener("pagehide",()=>migrationChannel?.close(),{once:true})
}catch{/* Unsupported environment: keep the existing verified read path. */}
loadPrintPreferences();
await task(start)();
