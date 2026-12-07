// Development-only transactional journal. Do not deploy for actual sales.
// One register, one pending cash operation, no remote or card/QR payment.
import {makeCashSale,validateSale,makeCashReversal,makeCashPartialReversal,validateCashPartialReversal,readReturnBalance,makeTaxCashSale,validateTaxCashSale,makeTaxCashPartialReversal,validateTaxCashPartialReversal,readTaxReturnBalance,validatePracticeDocumentRecord,practiceArchiveShape,practiceStorageArchiveShape,PRACTICE_STORAGE_LIMITS,practiceLongStorageArchiveShape,PRACTICE_LONG_STORAGE_LIMITS,mergePracticeArchive,encodePracticeArchive,decodePracticeArchive,searchPracticeArchive,PRACTICE_ARCHIVE_LIMITS,PRACTICE_PART_LIMITS,encodePracticeArchiveParts,decodePracticeArchiveParts,PRACTICE_VOLUME_LIMITS,encodePracticeArchiveVolumes,decodePracticeArchiveVolumes} from "./core.mjs";
import {emptyIssuanceSimulation,previewIssuanceSimulation,applyIssuanceSimulation,readVerifiedIssuanceSnapshot,readIssuanceStorageSummary,issuanceCapacity} from "./issuance-simulation.mjs";
import {encodeIssuanceBackup,decodeIssuanceBackup,validateIssuanceBackupPayload,issuanceBackupSummary,encodeIssuancePeriodBackup,decodeIssuancePeriodBackup,issuanceBackupFingerprint} from "./issuance-backup.mjs";
import {searchIssuanceSimulation,readIssuanceDocumentHistory,readIssuanceOverview} from "./issuance-search.mjs";
import {BACKUP_LIMITS,validateSnapshot,planRestore} from "./backup.mjs";
import {encodePortableBackup,decodePortableBackup,encryptBackupText,decryptBackupText} from "./backup-crypto.mjs";
import {emptyCatalog,validateCatalog,updateCatalog,promoteTaxCatalog,appendCatalogIssuer} from "./catalog.mjs";
import {validateReportingSnapshot,validateFull,encodeFull,decodeFull,planFull,previewPeriodTransition,previewRollingTransition,readSealedPeriods,sealActivePeriod,encodeActivePeriod,decodeActivePeriod} from "./full-backup.mjs";
import {emptyCashBook,validateCashBook,checkCashDay,openCashDay,prepareMovement,finishMovement,closeCashDay,dailyTotals} from "./cashbook.mjs";
const STORES=["state","events","abandoned","catalog","cashbook"],STATE="register",UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const error=m=>new Error(m),PERIOD_HEAD="period-head-v1",ROLL="rolling-window-v1",CAPACITY="capacity-v1",encoder=new TextEncoder(),bytes=v=>encoder.encode(JSON.stringify(v)).length;
function measureCapacity(entries,abandoned){return {version:1,entries:entries.length,abandoned:abandoned.length,entryBytes:entries.reduce((n,r)=>n+bytes(r),0),abandonedBytes:abandoned.reduce((n,r)=>n+bytes(r),0)}}
function capacity(v,s){exact(v,["version","entries","abandoned","entryBytes","abandonedBytes"]);if(v.version!==1||v.entries!==s.nextSequence-1||![v.entries,v.abandoned,v.entryBytes,v.abandonedBytes].every(n=>Number.isSafeInteger(n)&&n>=0))throw error("Capacity metadata mismatch");return v}
function checkedRoll(v,s){if(v===undefined)return null;exact(v,["version","registerId","firstSequence","firstAllowedDate","number","lastHash","base","archivedCashbook","archivedCatalog"]);if(v.version!==1||v.registerId!==s.registerId||!Number.isSafeInteger(v.firstSequence)||v.firstSequence<1||v.firstSequence>s.nextSequence||!Number.isSafeInteger(v.number)||v.number<1||typeof v.lastHash!=="string"||!/^[0-9a-f]{64}$/.test(v.lastHash)||typeof v.firstAllowedDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v.firstAllowedDate)||!Number.isFinite(Date.parse(v.firstAllowedDate+"T00:00:00Z"))||new Date(v.firstAllowedDate+"T00:00:00Z").toISOString().slice(0,10)!==v.firstAllowedDate)throw error("Rolling window mismatch");capacity(v.base,{nextSequence:v.firstSequence});return v}
function activeCapacity(cap,roll){if(!roll)return cap;const result={version:1};for(const k of ["entries","abandoned","entryBytes","abandonedBytes"]){result[k]=cap[k]-roll.base[k];if(!Number.isSafeInteger(result[k])||result[k]<0)throw error("Rolling capacity mismatch")}return result}
function increment(cap,row,discarded=false){return discarded?{...cap,abandoned:cap.abandoned+1,abandonedBytes:cap.abandonedBytes+bytes(row)}:{...cap,entries:cap.entries+1,entryBytes:cap.entryBytes+bytes(row)}}
function payloadBytes(s,cap,catalog,book){return bytes({version:2,journal:{version:1,registerId:s.registerId,nextSequence:s.nextSequence,pending:s.pending,entries:[],abandoned:[]},catalog,cashbook:book})+cap.entryBytes+cap.abandonedBytes+Math.max(0,cap.entries-1)+Math.max(0,cap.abandoned-1)}
function ensureBudget(s,cap,catalog,book,budget){const used=payloadBytes(s,cap,catalog,book),reserve=book.days.length&&!book.days.at(-1).close?2048:0;if(used+1024+reserve>budget)throw error("Backup byte capacity reached; do not accept cash. Save and review retention");return used}
function prospective(s,cap,ev,catalog,book,budget){ensureBudget({...s,pending:ev},cap,catalog,book,budget);ensureBudget({...s,nextSequence:s.nextSequence+1,pending:null},increment(cap,{sequence:s.nextSequence,event:ev}),catalog,book,budget);ensureBudget({...s,pending:null},increment(cap,{id:ev.id,event:ev,abandonedAt:"9999-12-31T23:59:59.999Z",reason:"no-cash-moved"},true),catalog,book,budget)}

function id(v){if(typeof v!=="string"||!UUID.test(v))throw error("Invalid ID");return v}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function exact(v,keys){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw error("Invalid journal fields")}
function validateReversal(v,original){exact(v,["version","kind","id","registerId","businessDate","createdAt","originalId","reason","refund","delta"]);const clean=makeCashReversal({id:v.id,registerId:v.registerId,businessDate:v.businessDate,createdAt:v.createdAt,reason:v.reason},original);if(v.version!==1||v.kind!=="reversal"||v.originalId!==clean.originalId||v.refund!==clean.refund||v.delta!==clean.delta)throw error("Reversal mismatch");return clean}
function state(v,registerId){exact(v,["version","registerId","nextSequence","pending"]);if(v.version!==1||v.registerId!==registerId||!Number.isSafeInteger(v.nextSequence)||v.nextSequence<1)throw error("Register state mismatch");if(v.pending!==null){if(!v.pending||!["sale","reversal","partial-reversal"].includes(v.pending.kind)||v.pending.registerId!==registerId)throw error("Pending operation mismatch");id(v.pending.id)}return v}
function checkedHead(v,s){if(v===undefined)return null;exact(v,["version","registerId","number","lastHash","nextSequence","firstAllowedDate","recordedAt"]);if(v.version!==1||v.registerId!==s.registerId||!Number.isSafeInteger(v.number)||v.number<1||!Number.isSafeInteger(v.nextSequence)||v.nextSequence<1||v.nextSequence>s.nextSequence||typeof v.lastHash!=="string"||!/^[0-9a-f]{64}$/.test(v.lastHash)||typeof v.firstAllowedDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v.firstAllowedDate)||!Number.isFinite(Date.parse(v.firstAllowedDate+"T00:00:00Z"))||new Date(v.firstAllowedDate+"T00:00:00Z").toISOString().slice(0,10)!==v.firstAllowedDate||typeof v.recordedAt!=="string"||!Number.isFinite(Date.parse(v.recordedAt))||new Date(v.recordedAt).toISOString()!==v.recordedAt)throw error("Confirmed period head mismatch");return v}
function headRef(h){return h?{registerId:h.registerId,number:h.number,nextSequence:h.nextSequence,lastHash:h.lastHash}:undefined}
function envelope(v,registerId){exact(v,["sequence","event"]);if(!Number.isSafeInteger(v.sequence)||v.sequence<1||v.event?.registerId!==registerId)throw error("Journal entry mismatch");id(v.event.id);return v}
function openDb(factory,name,registerId,allowCreate){return new Promise((resolve,reject)=>{let blocked=false,missing=false;const req=factory.open(name,5);req.onblocked=()=>{blocked=true;reject(error("Database upgrade blocked; close other tabs"))};req.onupgradeneeded=e=>{const db=req.result,tx=req.transaction;if(e.oldVersion===0&&!allowCreate){missing=true;tx.abort();return}if(e.oldVersion===0){db.createObjectStore("state");const events=db.createObjectStore("events",{keyPath:"event.id"});events.createIndex("sequence","sequence",{unique:true});events.createIndex("original","event.originalId");db.createObjectStore("abandoned",{keyPath:"id"});tx.objectStore("state").add({version:1,registerId,nextSequence:1,pending:null},STATE)}const events=tx.objectStore("events");if(e.oldVersion<4)events.createIndex("businessDate","event.businessDate");if(e.oldVersion>0&&e.oldVersion<5){events.deleteIndex("original");events.createIndex("original","event.originalId")}const cat=e.oldVersion<2?db.createObjectStore("catalog"):null,cash=e.oldVersion<3?db.createObjectStore("cashbook"):null;const check=tx.objectStore("state").get(STATE);check.onsuccess=()=>{try{state(check.result,registerId);if(cat)cat.add(emptyCatalog(registerId),"master");if(cash)cash.add(emptyCashBook(registerId),"book")}catch{tx.abort()}}};req.onerror=()=>reject(missing?error("Existing register database missing"):req.error||error("Database open failed"));req.onsuccess=()=>{const db=req.result;if(blocked){db.close();return}db.onversionchange=()=>db.close();resolve(db)}})}
// Request callbacks enqueue subsequent requests synchronously in the active transaction.
// No external awaits, crypto, timers or UI prompts inside a transaction.
function run(db,mode,work){return new Promise((resolve,reject)=>{let tx,answer,reason;try{tx=mode==="readwrite"?db.transaction(STORES,mode,{durability:"strict"}):db.transaction(STORES,mode)}catch(e){reject(e);return}const fail=e=>{reason=e instanceof Error?e:error(String(e));try{tx.abort()}catch{}};
tx.oncomplete=()=>reason?reject(reason):resolve(answer);
tx.onabort=()=>reject(reason||tx.error||error("Transaction aborted"));
tx.onerror=()=>{}; // default request-error abort remains enabled
if(mode==="readwrite"&&tx.durability!=="strict"){fail(error("Strict durability unsupported; cash operations disabled"));return}
const request=(req,fn)=>{req.onsuccess=()=>{try{fn(req.result)}catch(e){fail(e)}}};
try{work({s:tx.objectStore("state"),e:tx.objectStore("events"),a:tx.objectStore("abandoned"),cat:tx.objectStore("catalog"),cash:tx.objectStore("cashbook"),request,done:v=>{answer=v},fail})}catch(e){fail(e)}})}
function checkedSale(ctx,v){if(v?.version===2){if(!ctx.tax)throw error("Expanded tax journal is experimental");return validateTaxCashSale(v)}return validateSale(v)}
function returnHistory(ctx,registerId,originalId,fn){ctx.request(ctx.e.get(id(originalId)),raw=>{const original=envelope(raw,registerId),sale=checkedSale(ctx,original.event);ctx.request(ctx.e.index("original").getAll(originalId),rawRows=>{const rows=rawRows.map(r=>envelope(r,registerId)).sort((a,b)=>a.sequence-b.sequence);if(rows.some((r,i)=>r.sequence<=original.sequence||r.event.originalId!==originalId||i>0&&r.sequence<=rows[i-1].sequence))throw error("Return history sequence mismatch");fn(sale,rows)})})}
function verifyPartial(ctx,registerId,v,fn,{sequence=null,historical=false}={}){if(!ctx.partial)throw error("Partial return journal is experimental");returnHistory(ctx,registerId,v.originalId,(sale,rows)=>{const history=rows.filter(r=>sequence===null||r.sequence<sequence).map(r=>r.event);if(!Number.isSafeInteger(v.priorReturns)||v.priorReturns<0||v.priorReturns>history.length||!historical&&v.priorReturns!==history.length)throw error("Partial return history changed");fn((sale.version===2?validateTaxCashPartialReversal:validateCashPartialReversal)(v,sale,history.slice(0,v.priorReturns)))})}
function stored(ctx,registerId,v,fn){const x=envelope(v,registerId),ev=x.event;if(ev.kind==="sale"){fn({sequence:x.sequence,event:checkedSale(ctx,ev)});return}if(ev.kind==="partial-reversal"){verifyPartial(ctx,registerId,ev,clean=>fn({sequence:x.sequence,event:clean}),{sequence:x.sequence});return}if(ev.kind!=="reversal")throw error("Unsupported journal event");id(ev.originalId);ctx.request(ctx.e.get(ev.originalId),original=>{const orig=envelope(original,registerId);if(orig.sequence>=x.sequence)throw error("Original sequence mismatch");fn({sequence:x.sequence,event:validateReversal(ev,validateSale(orig.event))})})}
function pending(ctx,registerId,v,fn,historical=false){if(v===null){fn(null);return}if(v.kind==="sale"){fn(checkedSale(ctx,v));return}if(v.kind==="partial-reversal"){verifyPartial(ctx,registerId,v,fn,{historical});return}if(v.kind!=="reversal")throw error("Unsupported pending event");id(v.originalId);ctx.request(ctx.e.get(v.originalId),orig=>{const e=envelope(orig,registerId);fn(validateReversal(v,validateSale(e.event)))})}
function checkCombinedDocuments(full,archive,registerId,{expanded=false}={}){
 const rows=full.journal.entries,byId=new Map(rows.map(r=>[r.event.id,r])),returns=new Map();
 for(const r of rows)if(r.event.kind!=="sale"){const key=r.event.originalId;if(!returns.has(key))returns.set(key,[]);returns.get(key).push(r)}
 const clean=(expanded?practiceLongStorageArchiveShape:practiceArchiveShape)(archive,registerId);
 for(const record of clean.records){const entry=byId.get(record.transactionId);if(!entry)throw error("Original committed transaction missing");const e=entry.event,context=e.kind==="sale"?{issuerHistory:full.catalog.issuerHistory??[]}:{original:byId.get(e.originalId)?.event,priorReturns:(returns.get(e.originalId)??[]).filter(r=>r.sequence<entry.sequence).map(r=>r.event)};validatePracticeDocumentRecord(record,entry,context)}
 return clean;
}
async function decodeCombinedPracticeBackup(text,registerId,password){
 const plain=await decryptBackupText(text,password);if(encoder.encode(plain).length>BACKUP_LIMITS.bytes)throw error("Combined backup too large");const v=JSON.parse(plain);exact(v,["format","version","journal","documents"]);if(v.format!=="ogb-pos-practice-combined"||v.version!==1)throw error("Unsupported combined backup");
 const full=await decodeFull(JSON.stringify(v.journal)),archive=await decodePracticeArchive(JSON.stringify(v.documents),registerId);if(full.journal.registerId!==registerId)throw error("Register mismatch");checkCombinedDocuments(full,archive,registerId);return {full,archive};
}
export async function inspectCombinedPracticeBackup(text,registerId,{password}={}){
 id(registerId);const {full,archive}=await decodeCombinedPracticeBackup(text,registerId,password);return {transactions:full.journal.entries.length,documents:archive.records.length,products:full.catalog.products.length,pendingId:full.journal.pending?.id??null,cashPendingId:full.cashbook.pending?.id??null};
}
// The sealed period chain remains external. The current combined file carries
// the active period and all saved practice document copies; no archived sale is duplicated.
async function decodeRollingCombinedPracticeBackup(texts,text,registerId,{periodPassword,password}={}){
 const plain=await decryptBackupText(text,password);if(encoder.encode(plain).length>BACKUP_LIMITS.bytes)throw error("Combined rolling backup too large");
 const v=JSON.parse(plain);exact(v,["format","version","active","documents"]);if(v.format!=="ogb-pos-practice-rolling-combined"||v.version!==1)throw error("Unsupported combined rolling backup");
 const next=await decodeActivePeriod(texts,JSON.stringify(v.active),{periodPassword}),archive=await decodePracticeArchive(JSON.stringify(v.documents),registerId);
 if(next.active.journal.registerId!==registerId)throw error("Register mismatch");
 checkCombinedDocuments({journal:{entries:[...next.archived.journal.entries,...next.active.journal.entries]},catalog:next.active.catalog},archive,registerId);
 return {next,archive};
}
export async function inspectRollingCombinedPracticeBackup(texts,text,registerId,opts={}){
 id(registerId);const {next,archive}=await decodeRollingCombinedPracticeBackup(texts,text,registerId,opts);
 return {archivedEntries:next.archived.journal.entries.length,activeEntries:next.active.journal.entries.length,nextSequence:next.active.journal.nextSequence,documents:archive.records.length,pendingId:next.active.journal.pending?.id??null,cashPendingId:next.active.cashbook.pending?.id??null};
}
// Pure backup validation shared by live journal and pre-recovery inspection.
function separatedBackupCodec(registerId){
 id(registerId);
const docEmpty=()=>({version:1,registerId,records:[]});

function periodLocator(group){return {number:group.number,firstSequence:group.firstSequence,nextSequence:group.nextSequence,periodChecksum:group.periodChecksum}}
function checkedPeriodLocator(v,record){
 exact(v,["number","firstSequence","nextSequence","periodChecksum"]);
 if(!Number.isSafeInteger(v.number)||v.number<1||v.number>120||!Number.isSafeInteger(v.firstSequence)||v.firstSequence<1||!Number.isSafeInteger(v.nextSequence)||v.nextSequence<v.firstSequence||typeof v.periodChecksum!=="string"||!digestPattern.test(v.periodChecksum)||record&&(record.sequence<v.firstSequence||record.sequence>=v.nextSequence))throw error("Invalid historical document period locator");
 return v
}

function checkedDocumentArea(count,recordBytes){
 const total=bytes(docEmpty())+recordBytes+Math.max(0,count-1);
 if(!Number.isSafeInteger(count)||count<0||count>PRACTICE_ARCHIVE_LIMITS.records||!Number.isSafeInteger(recordBytes)||recordBytes<0||(count===0)!==(recordBytes===0)||total>PRACTICE_ARCHIVE_LIMITS.bytes)throw error("Practice document storage area capacity or header mismatch");
}
function documentStorageLimits(version){return version>=8?PRACTICE_LONG_STORAGE_LIMITS:version>=6?PRACTICE_STORAGE_LIMITS:PRACTICE_ARCHIVE_LIMITS}
function docHeader(count,recordBytes,version=3,archivedCount=0,archivedRecordBytes=0){
 const totalBytes=bytes(docEmpty())+recordBytes+Math.max(0,count-1),limits=documentStorageLimits(version);
 if(!Number.isSafeInteger(count)||count<0||count>limits.records||!Number.isSafeInteger(recordBytes)||recordBytes<0||count===0&&recordBytes!==0||count>0&&recordBytes===0||totalBytes>limits.bytes)throw error("Practice document archive capacity or header mismatch");
 if(![2,3,4,5,6,7,8].includes(version)||!Number.isSafeInteger(archivedCount)||archivedCount<0||archivedCount>count||version<4&&archivedCount!==0)throw error("Practice document historical count mismatch");
 if(version>=5){
  if(version<8)checkedDocumentArea(archivedCount,archivedRecordBytes);
  else if(!Number.isSafeInteger(archivedRecordBytes)||archivedRecordBytes<0||archivedRecordBytes>recordBytes||(archivedCount===0)!==(archivedRecordBytes===0))throw error("Invalid partitioned historical capacity");
  checkedDocumentArea(count-archivedCount,recordBytes-archivedRecordBytes);
  return {version,registerId,count,recordBytes,archivedCount,archivedRecordBytes}
 }
 return version===4?{version,registerId,count,recordBytes,archivedCount}:{version,registerId,count,recordBytes};
}

const digestPattern=/^[0-9a-f]{64}$/;

const documentFileDigest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(text))),b=>b.toString(16).padStart(2,"0")).join("");

const DOCUMENT_VOLUME_WIRE_MAX=4*Math.ceil((PRACTICE_ARCHIVE_LIMITS.bytes+2048+16)/3)+1024;
const DOCUMENT_VOLUME_TOTAL_WIRE_MAX=4*Math.ceil(PRACTICE_VOLUME_LIMITS.inputBytes/3)+(PRACTICE_VOLUME_LIMITS.volumes+1)*2048;
async function readDocumentVolumeFiles(texts,password){
 if(!Array.isArray(texts)||!texts.length||texts.length>PRACTICE_VOLUME_LIMITS.volumes+1||texts.some(x=>typeof x!=="string"||x.length>DOCUMENT_VOLUME_WIRE_MAX)||texts.reduce((n,x)=>n+x.length,0)>DOCUMENT_VOLUME_TOTAL_WIRE_MAX)throw error("Document volume wire limit");
 const plain=[];let total=0;
 for(const text of texts){
  const value=await decryptBackupText(text,password);total+=encoder.encode(value).length;
  if(total>PRACTICE_VOLUME_LIMITS.inputBytes)throw error("Document volume decoded size limit");
  plain.push(value)
 }
 return decodePracticeArchiveVolumes(plain,registerId)
}

const SEPARATED_CONTROL_MAX=2*1024*1024,SEPARATED_CONTROL_WIRE_MAX=4*Math.ceil((SEPARATED_CONTROL_MAX+16)/3)+1024;
function separatedLayout(archive,historicalIds,firstSequence,periodPartitioned=false){
 if(!Array.isArray(historicalIds)||historicalIds.length>archive.records.length||historicalIds.some((x,i)=>!UUID.test(x)||i>0&&x<=historicalIds[i-1]))throw error("Invalid historical document layout");
 const historic=new Set(historicalIds);let matched=0,totalBytes=0,historicalBytes=0;
 for(const record of archive.records){
  const n=bytes(record);totalBytes+=n;
  if(historic.has(record.id)){if(record.sequence>=firstSequence)throw error("Active transaction cannot be in historical document area");matched++;historicalBytes+=n}
 }
 if(matched!==historic.size)throw error("Historical document missing");
 const historyOverflow=matched>PRACTICE_ARCHIVE_LIMITS.records||bytes(docEmpty())+historicalBytes+Math.max(0,matched-1)>PRACTICE_ARCHIVE_LIMITS.bytes;
 const version=periodPartitioned?(historyOverflow?8:7):archive.records.length>PRACTICE_ARCHIVE_LIMITS.records||bytes(docEmpty())+totalBytes+Math.max(0,archive.records.length-1)>PRACTICE_ARCHIVE_LIMITS.bytes?6:5;
 return {historic,header:docHeader(archive.records.length,totalBytes,version,matched,historicalBytes)}
}
// Reconstruct the exact v7 layout from the independently validated sealed
// transaction chain. Compact control files need only the historical IDs
// and the digest of the canonical period placements, not duplicate locators.
async function sealedDocumentPlacements(periodTexts,periodPassword,active,archive,historicalIds){
 const head=active.head,chain=await readSealedPeriods(periodTexts,periodPassword,{registerId,number:head.number,nextSequence:head.firstSequence,lastHash:head.lastHash}),historic=new Set(historicalIds),placements=[],areaUsage=new Map();
 for(const record of archive.records)if(historic.has(record.id)){
  const group=chain.periods.find(p=>record.sequence>=p.firstSequence&&record.sequence<p.nextSequence);
  if(!group||record.businessDate<group.startDate||record.businessDate>group.endDate)throw error("Historical document outside sealed period");
  placements.push({id:record.id,...checkedPeriodLocator(periodLocator({...group,periodChecksum:group.checksum}),record)});
  const usage=areaUsage.get(group.number)??{count:0,recordBytes:0};usage.count++;usage.recordBytes+=bytes(record);areaUsage.set(group.number,usage)
 }
 if(placements.length!==historicalIds.length)throw error("Missing historical period placement");
 for(const usage of areaUsage.values())checkedDocumentArea(usage.count,usage.recordBytes);
 return placements.sort((a,b)=>a.id.localeCompare(b.id))
}

async function decodeRollingSeparatedPracticeBackup(periodTexts,controlText,activeText,documentTexts,{periodPassword,password}={}){
 if(typeof controlText!=="string"||controlText.length>SEPARATED_CONTROL_WIRE_MAX)throw error("Separated backup control size limit");
 const plain=await decryptBackupText(controlText,password);if(encoder.encode(plain).length>SEPARATED_CONTROL_MAX)throw error("Separated backup control size limit");
 const v=JSON.parse(plain);exact(v,["format","version","payload","checksum"]);const p=v.payload;
 if(v.format!=="ogb-pos-practice-rolling-separated"||![1,2].includes(v.version)||typeof v.checksum!=="string"||await documentFileDigest(JSON.stringify(p))!==v.checksum)throw error("Separated backup control checksum mismatch");
 const periodPartitioned=v.version===2;
 exact(p,["registerId","activeChecksum","documentSetId","documentCount","documentChecksum","historicalIds",...(periodPartitioned?["periodPlacementChecksum"]:[])]);
 if(periodPartitioned&&(typeof p.periodPlacementChecksum!=="string"||!digestPattern.test(p.periodPlacementChecksum)))throw error("Invalid period placement checksum");
 if(p.registerId!==registerId||typeof activeText!=="string"||activeText.length>4*Math.ceil((BACKUP_LIMITS.bytes+16)/3)+1024||!digestPattern.test(p.activeChecksum)||!digestPattern.test(p.documentChecksum)||!Number.isSafeInteger(p.documentCount)||p.documentCount<0||p.documentCount>(periodPartitioned?PRACTICE_LONG_STORAGE_LIMITS:PRACTICE_STORAGE_LIMITS).records)throw error("Invalid separated backup control");
 id(p.documentSetId);
 if(await documentFileDigest(activeText)!==p.activeChecksum)throw error("Separated active file mismatch");
 const next=await decodeActivePeriod(periodTexts,activeText,{periodPassword,password}),packed=await readDocumentVolumeFiles(documentTexts,password);
 const archive=(periodPartitioned?practiceLongStorageArchiveShape:practiceStorageArchiveShape)({version:1,registerId,records:packed.volumes.flatMap(x=>x.records)},registerId);
 if(packed.setId!==p.documentSetId||packed.count!==p.documentCount||await documentFileDigest(JSON.stringify(archive))!==p.documentChecksum)throw error("Separated document set mismatch");
 if(next.active.journal.registerId!==registerId)throw error("Register mismatch");
 checkCombinedDocuments({journal:{entries:[...next.archived.journal.entries,...next.active.journal.entries]},catalog:next.active.catalog},archive,registerId,{expanded:true});
 separatedLayout(archive,p.historicalIds,next.active.journal.firstSequence,periodPartitioned);
 const periodPlacements=periodPartitioned?await sealedDocumentPlacements(periodTexts,periodPassword,next.active,archive,p.historicalIds):[];
 if(periodPartitioned&&await documentFileDigest(JSON.stringify(periodPlacements))!==p.periodPlacementChecksum)throw error("Historical period placement checksum mismatch");
 return {next,archive,historicalIds:p.historicalIds,periodPartitioned,periodPlacements}
}
function separatedCounts(v){
 return {archivedEntries:v.next.archived.journal.entries.length,activeEntries:v.next.active.journal.entries.length,nextSequence:v.next.active.journal.nextSequence,documents:v.archive.records.length,historical:v.historicalIds.length,unfiled:v.archive.records.length-v.historicalIds.length,periodPartitioned:v.periodPartitioned,pendingId:v.next.active.journal.pending?.id??null,cashPendingId:v.next.active.cashbook.pending?.id??null}
}

 return {docEmpty,periodLocator,checkedPeriodLocator,checkedDocumentArea,documentStorageLimits,docHeader,digestPattern,documentFileDigest,readDocumentVolumeFiles,SEPARATED_CONTROL_MAX,separatedLayout,sealedDocumentPlacements,decodeRollingSeparatedPracticeBackup,separatedCounts}
}
export async function inspectRollingSeparatedPracticeBackup(periodTexts,controlText,activeText,documentTexts,registerId,opts={}){
 const codec=separatedBackupCodec(registerId);
 return codec.separatedCounts(await codec.decodeRollingSeparatedPracticeBackup(periodTexts,controlText,activeText,documentTexts,opts))
}
export async function openJournal({registerId,name="ogb-pos-development-v1",factory=globalThis.indexedDB,allowCreate=true,byteBudget=BACKUP_LIMITS.bytes,entryBudget=BACKUP_LIMITS.events,experimentalRollover=false,experimentalPartialReturn=false,experimentalTax=false,experimentalIssuance=false,experimentalIssuanceCapacity="standard"}={}){
id(registerId);if(typeof name!=="string"||!/^ogb-pos-development-[a-z0-9-]{1,100}$/.test(name)||!factory)throw error("Development journal only");
if(typeof experimentalIssuance!=="boolean"||experimentalIssuance!==name.startsWith("ogb-pos-development-tax-issuance-")||experimentalIssuance&&(!experimentalTax||!experimentalPartialReturn||experimentalRollover))throw error("Issuance simulation journal isolation required");
const issuanceProfile=experimentalIssuanceCapacity,issuanceLimits=issuanceCapacity(issuanceProfile);
const namedCapacity=name.match(/^ogb-pos-development-tax-issuance-(load10k|load50k|load100k)-/)?.[1]??"standard";
if(issuanceProfile!==namedCapacity||issuanceProfile!=="standard"&&!experimentalIssuance)throw error("Expanded issuance test database isolation required");
if(typeof experimentalTax!=="boolean"||experimentalTax!==(/^ogb-pos-development-(?:rollover-)?tax-/.test(name))||experimentalTax&&!experimentalPartialReturn)throw error("Expanded tax test journal isolation required");if(typeof experimentalPartialReturn!=="boolean"||experimentalPartialReturn!==(/^ogb-pos-development-(?:rollover-)?(?:partial|tax)-/.test(name)))throw error("Partial return test journal isolation required");if(typeof experimentalRollover!=="boolean"||experimentalRollover&&!name.startsWith("ogb-pos-development-rollover-")||!Number.isInteger(entryBudget)||entryBudget<1||entryBudget>BACKUP_LIMITS.events||entryBudget!==BACKUP_LIMITS.events&&!experimentalRollover)throw error("Invalid experimental rollover configuration");if(!Number.isSafeInteger(byteBudget)||byteBudget<4096||byteBudget>BACKUP_LIMITS.bytes)throw error("Invalid capacity budget");if(typeof allowCreate!=="boolean")throw error("Invalid creation flag");const db=await openDb(factory,name,registerId,allowCreate);
const transact=(mode,fn)=>run(db,mode,c=>c.request(c.s.get(STATE),v=>{const s=state(v,registerId);c.request(c.s.get(ROLL),raw=>{const roll=checkedRoll(raw,s);if(roll&&!experimentalRollover)throw error("Experimental rolling journal; legacy access stopped");c.roll=roll;c.partial=experimentalPartialReturn;c.tax=experimentalTax;fn(c,s)})}));
try{await transact("readwrite",(c,s)=>c.request(c.cat.get("master"),v=>{if(checkedCatalog(v).registerId!==registerId)throw error("Catalog register mismatch");c.request(c.e.count(),n=>{if(n!==s.nextSequence-1)throw error("Journal sequence/count mismatch");c.request(c.s.get(CAPACITY),raw=>{if(raw===undefined){c.request(c.e.index("sequence").getAll(),entries=>c.request(c.a.getAll(),abandoned=>{const ss=validateSnapshot({version:1,registerId,nextSequence:s.nextSequence,pending:s.pending,entries,abandoned});checkPartialImport(ss);c.s.add(measureCapacity(ss.entries,ss.abandoned),CAPACITY);c.done(s.registerId)}))}else{const cap=capacity(raw,s);c.request(c.a.count(),n=>{if(n!==cap.abandoned)throw error("Abandoned capacity/count mismatch");c.done(s.registerId)})}})})}))}catch(e){db.close();throw e}
function checkPartialImport(journal){const blocked=e=>e&&(!experimentalTax&&(e.kind==="sale"&&e.version===2||e.kind==="partial-reversal"&&e.version===3)||!experimentalPartialReturn&&e.kind==="partial-reversal");if(blocked(journal.pending)||journal.entries.some(r=>blocked(r.event))||journal.abandoned.some(r=>blocked(r.event)))throw error("Backup requires the matching isolated experimental journal")}
function capRead(c,s,fn){c.request(c.s.get(CAPACITY),v=>fn(capacity(v,s)))}
function activeCapRead(c,s,fn){capRead(c,s,cap=>fn(activeCapacity(cap,c.roll)))}
function cashRead(c,fn){c.request(c.cash.get("book"),v=>fn(validateCashBook(v,registerId)))}
function prepare(proposed){id(proposed.id);if(proposed.registerId!==registerId)throw error("Wrong register");return transact("readwrite",(c,s)=>{
const verified=ev=>{c.request(c.e.get(ev.id),old=>{if(old!==undefined){stored(c,registerId,old,x=>{if(!equal(x.event,ev))throw error("Transaction ID conflict");c.done({status:"committed",entry:x})});return}
c.request(c.a.get(ev.id),discarded=>{if(discarded!==undefined)throw error("Abandoned transaction ID cannot be reused");
pending(c,registerId,s.pending,p=>{if(p){if(!equal(p,ev))throw error("Another cash operation is pending; reconcile it first");c.done({status:"pending",event:p});return}
const save=()=>{activeCapRead(c,s,cap=>{if(cap.entries>=entryBudget)throw error("Journal capacity reached; do not accept cash. Export and review retention before continuing");if(cap.abandoned>=BACKUP_LIMITS.abandoned)throw error("Abandoned journal capacity reached; do not accept cash");cashRead(c,book=>{if(c.roll&&!book.days.length)throw error("Open new period business day first");checkCashDay(book,ev.businessDate);headRead(c,s,head=>{if(head&&ev.businessDate<head.firstAllowedDate)throw error("Business date belongs to a confirmed period");catalogRead(c,cat=>{prospective(s,cap,ev,cat,book,byteBudget);c.s.put({...s,pending:ev},STATE);c.done({status:"pending",event:ev})})})})})};
if(ev.kind==="reversal"){c.request(c.e.index("original").get(ev.originalId),oldReversal=>{if(oldReversal!==undefined)throw error("Original sale already reversed");save()})}else if(ev.kind==="partial-reversal")verifyPartial(c,registerId,ev,save);else save()})})})};
if(proposed.kind==="sale"){verified(checkedSale(c,proposed));return}if(proposed.kind==="partial-reversal"){verifyPartial(c,registerId,proposed,verified,{historical:true});return}if(proposed.kind!=="reversal")throw error("Unsupported operation");c.request(c.e.get(id(proposed.originalId)),orig=>verified(validateReversal(proposed,validateSale(envelope(orig,registerId).event))))})}
function prepareSale(input){return prepare(makeCashSale(input))}
function prepareTaxSale(input){if(!experimentalTax)throw error("Expanded tax test journal only");return prepare(makeTaxCashSale(input))}
function prepareReversal(input,originalId){id(originalId);id(input?.id);if(input.registerId!==registerId)throw error("Wrong register");return transact("readonly",(c,s)=>c.request(c.e.get(originalId),orig=>c.done(makeCashReversal(input,validateSale(envelope(orig,registerId).event))))).then(prepare)}
function preparePartialReversal(input,originalId,expected=null){if(!experimentalPartialReturn)throw error("Partial return test journal only");id(originalId);id(input?.id);if(input.registerId!==registerId)throw error("Wrong register");return transact("readonly",(c,s)=>returnHistory(c,registerId,originalId,(sale,rows)=>{const existing=rows.find(r=>r.event.id===input.id);if(existing&&existing.event.kind!=="partial-reversal")throw error("Transaction ID conflict");const history=(existing?rows.filter(r=>r.sequence<existing.sequence):rows).map(r=>r.event);const proposed=(sale.version===2?makeTaxCashPartialReversal:makeCashPartialReversal)(input,sale,history);if(expected!==null&&!equal(proposed,expected))throw error("Return quote changed; review the quantity and amount again");c.done(proposed)})).then(prepare)}
function confirmCash(idValue,confirmation){id(idValue);if(confirmation!=="cash-exchange-verified")throw error("Explicit cash exchange confirmation required");return transact("readwrite",(c,s)=>{
c.request(c.e.get(idValue),existing=>{if(existing!==undefined){stored(c,registerId,existing,entry=>c.done({status:"committed",entry}));return}
pending(c,registerId,s.pending,ev=>{if(!ev||ev.id!==idValue)throw error("Pending transaction not found; reconcile first");
if(s.nextSequence>=Number.MAX_SAFE_INTEGER)throw error("Sequence limit exceeded");
c.request(c.a.get(idValue),abandoned=>{if(abandoned!==undefined)throw error("Abandoned transaction conflict");
const commit=()=>cashRead(c,book=>{checkCashDay(book,ev.businessDate);const entry={sequence:s.nextSequence,event:ev};capRead(c,s,cap=>{c.e.add(entry);c.s.put(increment(cap,entry),CAPACITY);c.s.put({...s,nextSequence:s.nextSequence+1,pending:null},STATE);c.done({status:"committed",entry})})});
if(ev.kind==="reversal"){c.request(c.e.index("original").get(ev.originalId),existingReversal=>{if(existingReversal!==undefined)throw error("Original sale already reversed");commit()})}else if(ev.kind==="partial-reversal")verifyPartial(c,registerId,ev,commit);else commit()})})})})}
function abandon(idValue,confirmation){id(idValue);if(confirmation!=="no-cash-moved")throw error("Explicit confirmation that no cash moved required");return transact("readwrite",(c,s)=>{
c.request(c.e.get(idValue),existing=>{if(existing!==undefined)throw error("Committed operation cannot be abandoned");c.request(c.a.get(idValue),old=>{if(old!==undefined){c.done({status:"abandoned",id:idValue});return}pending(c,registerId,s.pending,ev=>{if(!ev||ev.id!==idValue)throw error("Pending transaction not found");const row={id:idValue,event:ev,abandonedAt:new Date().toISOString(),reason:"no-cash-moved"};capRead(c,s,cap=>{c.a.add(row);c.s.put(increment(cap,row,true),CAPACITY);c.s.put({...s,pending:null},STATE);c.done({status:"abandoned",id:idValue})})})})})})}
function readIssuanceCashOperation(idValue){
 if(!experimentalIssuance)throw error("Issuance test journal only");id(idValue);
 return transact("readonly",(c,s)=>c.request(c.e.get(idValue),existing=>c.request(c.a.get(idValue),abandoned=>{
  const isPending=s.pending?.id===idValue;
  if(Number(existing!==undefined)+Number(abandoned!==undefined)+Number(isPending)>1)throw error("Cash operation identity conflict");
  if(existing!==undefined){stored(c,registerId,existing,entry=>{if(entry.event.id!==idValue)throw error("Cash operation identity mismatch");c.done({status:"committed",event:entry.event,sequence:entry.sequence})});return}
  if(abandoned!==undefined){
   exact(abandoned,["id","event","abandonedAt","reason"]);
   if(abandoned.id!==idValue||abandoned.event?.id!==idValue||abandoned.reason!=="no-cash-moved"||typeof abandoned.abandonedAt!=="string"||!Number.isFinite(Date.parse(abandoned.abandonedAt))||new Date(abandoned.abandonedAt).toISOString()!==abandoned.abandonedAt)throw error("Invalid abandoned cash operation");
   pending(c,registerId,abandoned.event,event=>{if(!equal(event,abandoned.event))throw error("Abandoned cash operation mismatch");c.done({status:"abandoned",event})},true);return
  }
  if(isPending){pending(c,registerId,s.pending,event=>c.done({status:"pending",event}));return}
  c.done({status:"missing"})
 })))
}
function recover(){return transact("readonly",(c,s)=>pending(c,registerId,s.pending,p=>c.done({registerId,nextSequence:s.nextSequence,pending:p,requiresCashReconciliation:p!==null})))}
function getEntry(idValue){id(idValue);return transact("readonly",(c,s)=>c.request(c.e.get(idValue),v=>{if(v===undefined){c.done(null);return}stored(c,registerId,v,c.done)}))}
function listEntries({after=0,limit=100}={}){if(!Number.isSafeInteger(after)||after<0||!Number.isInteger(limit)||limit<1||limit>1000)throw error("Invalid journal page");return transact("readonly",(c,s)=>{const out=[];const req=c.e.index("sequence").openCursor(IDBKeyRange.lowerBound(after,true));c.request(req,cur=>{if(!cur||out.length===limit){if(!cur&&after+out.length< s.nextSequence-1)throw error("Journal sequence gap");c.done(out);return}stored(c,registerId,cur.value,v=>{if(v.sequence!==after+out.length+1||v.sequence>=s.nextSequence)throw error("Journal sequence gap");out.push(v);if(out.length===limit)c.done(out);else cur.continue()})})})}
// A single read transaction gives a consistent snapshot of state and both journals.
function snapshot(c,s,fn){if(c.roll)throw error("Cumulative backup disabled after experimental rollover; use active snapshot");c.request(c.e.count(),n=>{if(n>BACKUP_LIMITS.events||n!==s.nextSequence-1)throw error("Journal sequence/count mismatch or backup limit");c.request(c.a.count(),aCount=>{if(aCount>BACKUP_LIMITS.abandoned)throw error("Abandoned backup limit");c.request(c.e.index("sequence").getAll(),entries=>c.request(c.a.getAll(),abandoned=>{const v=validateSnapshot({version:1,registerId,nextSequence:s.nextSequence,pending:s.pending,entries,abandoned});checkPartialImport(v);fn(v)}))})})}
function activeSnapshot(c,s,fn){if(!c.roll){snapshot(c,s,fn);return}const roll=c.roll;c.request(c.e.index("sequence").getAll(IDBKeyRange.lowerBound(roll.firstSequence)),rows=>c.request(c.a.getAll(),allAbandoned=>{const abandoned=allAbandoned.filter(x=>x.event?.businessDate>=roll.firstAllowedDate).sort((a,b)=>a.id.localeCompare(b.id));activeCapRead(c,s,cap=>{if(rows.length!==s.nextSequence-roll.firstSequence||rows.length>BACKUP_LIMITS.events||!equal(cap,measureCapacity(rows,abandoned)))throw error("Active journal capacity or sequence mismatch");const entries=[];let i=0,a=0;function next(){while(i<rows.length){const row=rows[i];if(row.sequence!==roll.firstSequence+i||row.event?.businessDate<roll.firstAllowedDate)throw error("Active period sequence/date mismatch");i++;if(row.event.kind==="sale"){const v=envelope(row,registerId);entries.push({sequence:v.sequence,event:checkedSale(c,v.event)});continue}stored(c,registerId,row,clean=>{entries.push(clean);next()});return}nextAbandoned()}function nextAbandoned(){while(a<abandoned.length){const row=abandoned[a++];exact(row,["id","event","abandonedAt","reason"]);if(row.id!==row.event?.id||row.reason!=="no-cash-moved"||typeof row.abandonedAt!=="string"||!Number.isFinite(Date.parse(row.abandonedAt))||new Date(row.abandonedAt).toISOString()!==row.abandonedAt)throw error("Invalid active abandoned record");if(row.event.kind==="sale"){if(!equal(checkedSale(c,row.event),row.event))throw error("Invalid abandoned event");continue}pending(c,registerId,row.event,p=>{if(!equal(p,row.event))throw error("Invalid abandoned event");nextAbandoned()},true);return}pending(c,registerId,s.pending,p=>{if(p&&p.businessDate<roll.firstAllowedDate)throw error("Pending outside active period");fn({version:1,registerId,firstSequence:roll.firstSequence,nextSequence:s.nextSequence,pending:p,entries,abandoned})})}next()})}))}
function activeFull(c,s,fn){activeSnapshot(c,s,journal=>catalogRead(c,catalog=>cashRead(c,book=>fn({version:1,head:c.roll?{number:c.roll.number,lastHash:c.roll.lastHash,firstSequence:c.roll.firstSequence,firstAllowedDate:c.roll.firstAllowedDate}:null,journal,catalog,cashbook:validateCashBook(book,registerId,journal.entries)}))))}
function readReportingSnapshot(){return transact("readonly",(c,s)=>{if(!c.roll){fullSnapshot(c,s,c.done);return}archivedFull(c,s,archived=>activeFull(c,s,active=>c.done({version:3,archived,active})))})}
function readActiveSnapshot(){return transact("readonly",activeFullRead)}
function activeFullRead(c,s){activeFull(c,s,c.done)}
function readSnapshot(){return transact("readonly",(c,s)=>snapshot(c,s,c.done))}
async function exportBackup({password}={}){return encodePortableBackup(await readSnapshot(),password)}
let restorePreview=null,previewRevision=0;
async function previewRestore(text,{password}={}){restorePreview=null;const revision=++previewRevision,next=await decodePortableBackup(text,password);checkPartialImport(next);const old=await readSnapshot(),plan=planRestore(old,next),token=crypto.randomUUID();if(revision!==previewRevision)throw error("Restore preview superseded");restorePreview={token,old,next};return {token,...plan,registerId,existingEntries:old.entries.length,incomingEntries:next.entries.length,pendingId:next.pending?.id??null}}
function restoreBackup(token,confirmation){if(confirmation!=="restore-verified"||!restorePreview||restorePreview.token!==token)throw error("Restore preview and explicit confirmation required");const {old,next}=restorePreview;restorePreview=null;return transact("readwrite",(c,s)=>cashRead(c,book=>{if(book.days.length||book.pending)throw error("Cash management active; use full backup");snapshot(c,s,current=>{if(!equal(old,current))throw error("Journal changed after preview; preview again");const plan=planRestore(current,next);if(plan.kind==="identical"){c.done(plan);return}const ids=new Set(current.abandoned.map(r=>r.id));for(const row of next.entries.slice(current.entries.length))c.e.add(row);for(const row of next.abandoned)if(!ids.has(row.id))c.a.add(row);const nextState={version:1,registerId,nextSequence:next.nextSequence,pending:next.pending},cap=measureCapacity(next.entries,next.abandoned);catalogRead(c,cat=>{ensureBudget(nextState,cap,cat,book,byteBudget);if(next.pending)prospective(nextState,cap,next.pending,cat,book,byteBudget);c.s.put(cap,CAPACITY);c.s.put(nextState,STATE);c.done(plan)})})}))}
// Bounded reverse sequence scan; searches across the journal, not only recent rows.
function searchEntries({date=null,sequence=null,kind=null,before=null,limit=100}={}){if(date!==null&&(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date)||sequence!==null&&(!Number.isSafeInteger(sequence)||sequence<1)||kind!==null&&!["sale","reversal","partial-reversal"].includes(kind)||before!==null&&(!Number.isSafeInteger(before)||before<1)||!Number.isInteger(limit)||limit<1||limit>100)throw error("Invalid search filter");
return transact("readonly",(c,s)=>{const out=[];let scanned=0;const max=before===null?s.nextSequence:Math.min(before,s.nextSequence),index=c.e.index("sequence");if(sequence!==null){c.request(index.get(sequence),v=>{if(v===undefined){c.done({entries:[],nextBefore:null});return}stored(c,registerId,v,x=>c.done({entries:(!date||x.event.businessDate===date)&&(!kind||x.event.kind===kind)?[x]:[],nextBefore:null}))});return}if(max<=1){c.done({entries:[],nextBefore:null});return}const req=index.openCursor(IDBKeyRange.upperBound(max,true),"prev");let expected=max-1;c.request(req,cur=>{if(!cur){if(expected!==0)throw error("Journal sequence gap");c.done({entries:out,nextBefore:null});return}stored(c,registerId,cur.value,x=>{if(x.sequence!==expected--)throw error("Journal sequence gap");scanned++;if((!date||x.event.businessDate===date)&&(!kind||x.event.kind===kind))out.push(x);if(out.length>=limit||scanned>=1000){c.done({entries:out,nextBefore:x.sequence>1?x.sequence:null});return}cur.continue()})})})}
function getTransactionDetail(idValue){id(idValue);return transact("readonly",(c,s)=>c.request(c.e.get(idValue),v=>{if(v===undefined)throw error("Transaction not found");stored(c,registerId,v,entry=>{if(entry.event.kind!=="sale"){c.done({entry,reversal:null});return}if(experimentalPartialReturn){returnHistory(c,registerId,idValue,(sale,rows)=>{const balance=(sale.version===2?readTaxReturnBalance:readReturnBalance)(sale,rows.map(r=>r.event));c.done({entry,reversal:rows.find(r=>r.event.kind==="reversal")||null,returns:rows,balance})});return}c.request(c.e.index("original").get(idValue),rev=>{if(rev===undefined)c.done({entry,reversal:null});else stored(c,registerId,rev,reversal=>c.done({entry,reversal}))})})}))}
function checkedCatalog(v){const cat=validateCatalog(v);if(cat.version!==1&&!experimentalTax)throw error("Expanded tax catalog requires isolated tax journal");return cat}
function catalogRead(c,fn){c.request(c.cat.get("master"),v=>{const cat=checkedCatalog(v);if(cat.registerId!==registerId)throw error("Catalog register mismatch");fn(cat)})}
function readCatalog(){return transact("readonly",(c,s)=>catalogRead(c,c.done))}
// Keep the existing backup shape (version 1). On-device version 2 stores
// independent immutable rows in the existing state store. The old key becomes
// a header, so older code fails closed rather than treating documents as absent.
const {docEmpty,periodLocator,checkedPeriodLocator,checkedDocumentArea,documentStorageLimits,docHeader,digestPattern,documentFileDigest,readDocumentVolumeFiles,SEPARATED_CONTROL_MAX,separatedLayout,sealedDocumentPlacements,decodeRollingSeparatedPracticeBackup,separatedCounts}=separatedBackupCodec(registerId);
const DOCUMENT_ARCHIVE="practice-document-archive-v1",DOCUMENT_ROW="practice-document-row-v2",DOCUMENT_INDEX="practice-document-index-v3",DOCUMENT_HISTORICAL="practice-document-historical-v4",DOCUMENT_PERIOD_ROW="practice-document-period-row-v7";
const docKey=recordId=>[DOCUMENT_ROW,id(recordId)],docRange=()=>IDBKeyRange.bound([DOCUMENT_ROW,""],[DOCUMENT_ROW,"\uffff"]);
const historicalKey=recordId=>[DOCUMENT_HISTORICAL,id(recordId)],historicalRange=()=>IDBKeyRange.bound([DOCUMENT_HISTORICAL,""],[DOCUMENT_HISTORICAL,"\uffff"]);
const periodRowKey=(number,recordId)=>[DOCUMENT_PERIOD_ROW,number,id(recordId)],periodRowRange=()=>IDBKeyRange.bound([DOCUMENT_PERIOD_ROW,0],[DOCUMENT_PERIOD_ROW,Number.MAX_SAFE_INTEGER,"\uffff"]);
const indexKey=position=>[DOCUMENT_INDEX,position],indexRange=()=>IDBKeyRange.bound([DOCUMENT_INDEX,1],[DOCUMENT_INDEX,PRACTICE_LONG_STORAGE_LIMITS.records]);
function docIndex(record,position){return {position,id:record.id,sequence:record.sequence,businessDate:record.businessDate,recipient:record.recipient,issuerName:record.document?.issuerName??"",mode:record.mode}}
function checkedDocIndex(row,position){
 exact(row,["position","id","sequence","businessDate","recipient","issuerName","mode"]);
 if(row.position!==position||!Number.isSafeInteger(row.sequence)||row.sequence<1||typeof row.businessDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(row.businessDate)||typeof row.recipient!=="string"||row.recipient.length>200||typeof row.issuerName!=="string"||row.issuerName.length>200||!["receipt","standard","simplified","return-review"].includes(row.mode))throw error("Practice archive index mismatch");id(row.id);return row;
}
function archiveHeader(c,fn){
 if(!experimentalTax)throw error("Practice document archive requires isolated tax journal");
 c.request(c.s.get(DOCUMENT_ARCHIVE),raw=>c.request(c.s.count(docRange()),n=>c.request(c.s.count(indexRange()),i=>c.request(c.s.count(historicalRange()),h=>c.request(c.s.count(periodRowRange()),p=>{
  if(raw?.version===7||raw?.version===8){exact(raw,["version","registerId","count","recordBytes","archivedCount","archivedRecordBytes"]);if(raw.registerId!==registerId||!c.roll||p!==h||h!==raw.archivedCount||n+h!==raw.count||i!==raw.count)throw error("Practice archive period row count mismatch");fn(docHeader(raw.count,raw.recordBytes,raw.version,h,raw.archivedRecordBytes),null);return}
  if(p!==0)throw error("Unexpected historical period rows");
  if(raw?.version===5||raw?.version===6){exact(raw,["version","registerId","count","recordBytes","archivedCount","archivedRecordBytes"]);if(raw.registerId!==registerId||h!==raw.archivedCount||n+h!==raw.count||i!==raw.count||raw.version===6&&!c.roll)throw error("Practice archive area row or index count mismatch");fn(docHeader(raw.count,raw.recordBytes,raw.version,h,raw.archivedRecordBytes),null);return}
  if(raw?.version===4){exact(raw,["version","registerId","count","recordBytes","archivedCount"]);if(raw.registerId!==registerId||h!==raw.archivedCount||n+h!==raw.count||i!==raw.count)throw error("Practice archive split row or index count mismatch");fn(docHeader(raw.count,raw.recordBytes,4,h),null);return}
  if(raw?.version===2||raw?.version===3){exact(raw,["version","registerId","count","recordBytes"]);if(raw.registerId!==registerId||h!==0||n!==raw.count||i!==(raw.version===3?raw.count:0))throw error("Practice archive row or index count mismatch");fn(docHeader(raw.count,raw.recordBytes,raw.version),null);return}
  if(n!==0||i!==0||h!==0)throw error("Unexpected practice archive rows");
  fn(null,practiceArchiveShape(raw??docEmpty(),registerId))
 })))));
}
function checkedDocRow(row,key,header){
 exact(row,["position","record"]);if(!Array.isArray(key)||!(key.length===2&&(key[0]===DOCUMENT_ROW||header.version>=4&&header.version<7&&key[0]===DOCUMENT_HISTORICAL)&&key[1]===row.record?.id||header.version>=7&&key.length===3&&key[0]===DOCUMENT_PERIOD_ROW&&key[2]===row.record?.id)||!Number.isSafeInteger(row.position)||row.position<1||row.position>header.count)throw error("Practice archive row mismatch");
 practiceArchiveShape({version:1,registerId,records:[row.record]},registerId);return row;
}
function archiveRead(c,fn){archiveHeader(c,(header,legacy)=>{
 if(!header){fn(legacy,{historicalCount:0,historicalIds:[],periodPartitioned:false,periodPlacements:[],historicalRecordBytes:0,unfiledRecordBytes:legacy.records.reduce((n,r)=>n+bytes(r),0)});return}
 c.request(c.s.getAllKeys(docRange()),keys=>c.request(c.s.getAll(docRange()),raw=>{
  const finishRows=(historicalKeys,historicalRows,periodPlacements=[])=>{
  if(raw.length+historicalRows.length!==header.count||keys.length!==raw.length||historicalKeys.length!==historicalRows.length)throw error("Practice archive row count mismatch");
  const rows=[...raw.map((r,i)=>checkedDocRow(r,keys[i],header)),...historicalRows.map((r,i)=>checkedDocRow(r,historicalKeys[i],header))].sort((a,b)=>a.position-b.position);
  if(rows.some((r,i)=>r.position!==i+1)||rows.reduce((n,r)=>n+bytes(r.record),0)!==header.recordBytes)throw error("Practice archive sequence or byte mismatch");
  const historicalRecordBytes=historicalRows.reduce((n,r)=>n+bytes(r.record),0),layout={historicalCount:historicalRows.length,historicalIds:historicalRows.map(x=>x.record.id).sort(),periodPartitioned:header.version>=7,periodPlacements,historicalRecordBytes,unfiledRecordBytes:header.recordBytes-historicalRecordBytes};
  if(header.version>=5&&historicalRecordBytes!==header.archivedRecordBytes)throw error("Practice archive historical byte mismatch");
  const finish=()=>fn((header.version>=8?practiceLongStorageArchiveShape:header.version>=6?practiceStorageArchiveShape:practiceArchiveShape)({version:1,registerId,records:rows.map(r=>r.record)},registerId),layout);
  if(header.version===2){finish();return}
  c.request(c.s.getAll(indexRange()),indexes=>{if(indexes.length!==rows.length||indexes.some((x,i)=>!equal(checkedDocIndex(x,i+1),docIndex(rows[i].record,i+1))))throw error("Practice archive search index differs from records");finish()})
  };
  if(header.version>=7){
   c.request(c.s.getAllKeys(historicalRange()),locatorKeys=>c.request(c.s.getAll(historicalRange()),locators=>c.request(c.s.getAllKeys(periodRowRange()),periodKeys=>c.request(c.s.getAll(periodRowRange()),periodRows=>{
    if(locatorKeys.length!==locators.length||periodKeys.length!==periodRows.length||locators.length!==periodRows.length)throw error("Historical period locator count mismatch");
    const byId=new Map(),placements=[],areaUsage=new Map();
    for(let i=0;i<locators.length;i++){const k=locatorKeys[i],v=checkedPeriodLocator(locators[i]);if(!Array.isArray(k)||k.length!==2||k[0]!==DOCUMENT_HISTORICAL)throw error("Invalid historical locator key");byId.set(id(k[1]),v)}
    for(let i=0;i<periodRows.length;i++){const row=checkedDocRow(periodRows[i],periodKeys[i],header),v=checkedPeriodLocator(byId.get(row.record.id),row.record);if(!equal(periodKeys[i],periodRowKey(v.number,row.record.id)))throw error("Historical period row key mismatch");placements.push({id:row.record.id,...v});const usage=areaUsage.get(v.number)??{scope:v,count:0,recordBytes:0};if(!equal(usage.scope,v))throw error("Inconsistent historical period scope");usage.count++;usage.recordBytes+=bytes(row.record);areaUsage.set(v.number,usage);byId.delete(row.record.id)}
    if(byId.size)throw error("Missing historical period record");
    for(const usage of areaUsage.values())checkedDocumentArea(usage.count,usage.recordBytes);
    finishRows(periodKeys,periodRows,placements.sort((a,b)=>a.id.localeCompare(b.id)))
   }))))
  }else if(header.version>=4)c.request(c.s.getAllKeys(historicalRange()),ks=>c.request(c.s.getAll(historicalRange()),rs=>finishRows(ks,rs)));else finishRows([],[])
 }))
})}
function readDocumentRow(c,header,recordId,fn){
 const key=docKey(recordId);
 c.request(c.s.get(key),raw=>{
  if(header.version<4){fn(raw,key);return}
  const historic=historicalKey(recordId);
  c.request(c.s.get(historic),old=>{
   if(raw!==undefined&&old!==undefined)throw error("Duplicate document across storage areas");
   if(header.version>=7&&old!==undefined){
    const locator=checkedPeriodLocator(old),periodKey=periodRowKey(locator.number,recordId);
    c.request(c.s.get(periodKey),row=>{if(row===undefined)throw error("Historical period document missing");checkedPeriodLocator(locator,checkedDocRow(row,periodKey,header).record);fn(row,periodKey)});return
   }
   fn(raw===undefined?old:raw,raw===undefined?historic:key)
  })
 })
}
// Called within the same write transaction as all related restored records.
// Old rows are never overwritten. Legacy arrays are converted atomically.
function nextDocumentHeader(c,header,count,recordBytes){
 const oldVersion=header?.version>=4?header.version:3,aggregateBytes=bytes(docEmpty())+recordBytes+Math.max(0,count-1),overflow=count>PRACTICE_ARCHIVE_LIMITS.records||aggregateBytes>PRACTICE_ARCHIVE_LIMITS.bytes;
 const version=oldVersion>=7?oldVersion:overflow&&oldVersion>=5&&c.roll?6:oldVersion;
 return docHeader(count,recordBytes,version,header?.archivedCount??0,header?.archivedRecordBytes??0)
}
function mergeDocumentStorage(c,header,old,incoming){
 const a=practiceLongStorageArchiveShape(old,registerId),b=practiceLongStorageArchiveShape(incoming,registerId),map=new Map(a.records.map(r=>[r.id,r]));let added=0,duplicates=0,addedBytes=0;
 for(const record of b.records){const existing=map.get(record.id);if(existing){if(!equal(existing,record))throw error("Practice document ID conflict");duplicates++}else{map.set(record.id,record);added++;addedBytes+=bytes(record)}}
 const value=practiceLongStorageArchiveShape({version:1,registerId,records:[...map.values()]},registerId);
 nextDocumentHeader(c,header,value.records.length,(header?.recordBytes??a.records.reduce((n,r)=>n+bytes(r),0))+addedBytes);
 return {value,added,duplicates}
}
function archiveWrite(c,old,next,fn){
 const clean=practiceLongStorageArchiveShape(next,registerId);if(old.records.length>clean.records.length||old.records.some((r,i)=>!equal(r,clean.records[i])))throw error("Practice archive must be append-only");
 archiveHeader(c,(header,legacy)=>{
  if(header&&header.count!==old.records.length||!header&&!equal(legacy,old))throw error("Practice archive changed");
  const rows=header?clean.records.slice(old.records.length):clean.records,offset=header?old.records.length:0;
  const size=(header?.recordBytes??0)+rows.reduce((n,r)=>n+bytes(r),0),nextHeader=nextDocumentHeader(c,header,clean.records.length,size);
  for(const [i,record] of rows.entries())c.s.add({position:offset+i+1,record},docKey(record.id));
  const indexStart=header?.version>=3?old.records.length:0;
  for(let i=indexStart;i<clean.records.length;i++)c.s.add(docIndex(clean.records[i],i+1),indexKey(i+1));
  c.s.put(nextHeader,DOCUMENT_ARCHIVE);fn()
 })
}
function appendDocument(c,clean,fn){archiveHeader(c,(header,legacy)=>{
 if(!header){const result=mergePracticeArchive(legacy,{version:1,registerId,records:[clean]},registerId);if(!result.added){fn(result);return}archiveWrite(c,legacy,result.value,()=>fn(result));return}
 if(header.version===2){archiveRead(c,old=>{const result=mergePracticeArchive(old,{version:1,registerId,records:[clean]},registerId);archiveWrite(c,old,result.value,()=>fn(result))});return}
 readDocumentRow(c,header,clean.id,(raw,key)=>{
  if(raw!==undefined){const row=checkedDocRow(raw,key,header);if(!equal(row.record,clean))throw error("Practice document ID conflict");c.request(c.s.get(indexKey(row.position)),meta=>{if(!equal(checkedDocIndex(meta,row.position),docIndex(row.record,row.position)))throw error("Practice archive index mismatch");fn({added:0,duplicates:1})});return}
  const next=nextDocumentHeader(c,header,header.count+1,header.recordBytes+bytes(clean));c.s.add({position:next.count,record:clean},docKey(clean.id));c.s.add(docIndex(clean,next.count),indexKey(next.count));c.s.put(next,DOCUMENT_ARCHIVE);fn({added:1,duplicates:0})
 })
})}
// Dedicated non-rolling simulation only. Existing backup formats cannot carry issuance history.
const ISSUANCE_STATE="issuance-simulation-ledger-v1",ISSUANCE_PART_PREFIX="issuance-simulation-part-v1:",ISSUANCE_PART_EVENTS=500;
const issuancePartKey=n=>ISSUANCE_PART_PREFIX+String(n).padStart(6,"0");
const issuancePartRange=()=>IDBKeyRange.bound(ISSUANCE_PART_PREFIX,ISSUANCE_PART_PREFIX+"\uffff");
function issuanceMonth(ev){const at=ev?.command?.at;if(typeof at!=="string"||!Number.isFinite(Date.parse(at)))throw error("Invalid issuance storage date");return new Date(Date.parse(at)+9*3600000).toISOString().slice(0,7)}
// Canonical physical layout: old history stays in the same database, in independently
// keyed month/chunk records. All logical history must still pass semantic replay.
function issuancePhysicalParts(ledger){
 const parts=[];let start=0,number=1;
 while(start<ledger.events.length){
  const month=issuanceMonth(ledger.events[start]);let end=start+1;
  while(end<ledger.events.length&&end-start<ISSUANCE_PART_EVENTS&&issuanceMonth(ledger.events[end])===month)end++;
  const events=ledger.events.slice(start,end),firstNumber=number;number+=events.filter(e=>e.document!==null).length;
  parts.push({version:1,registerId,index:parts.length+1,month,startEvent:start+1,nextEvent:end+1,firstNumber,nextNumber:number,events});start=end
 }
 if(number!==ledger.nextNumber)throw error("Issuance physical numbering mismatch");
 return parts
}
function issuancePartMeta(p){return {index:p.index,month:p.month,startEvent:p.startEvent,nextEvent:p.nextEvent,firstNumber:p.firstNumber,nextNumber:p.nextNumber,bytes:bytes(p)}}
function issuanceHeaderFields(nextNumber,eventCount,ledgerBytes,parts){return {version:2,registerId,storageMode:"partitioned-ledger",nextNumber,eventCount,ledgerBytes,parts}}
function issuancePhysicalHeader(ledger,parts){return issuanceHeaderFields(ledger.nextNumber,ledger.events.length,bytes(ledger),parts.map(issuancePartMeta))}
function issuanceRawRead(c,fn){
 c.request(c.s.get(ISSUANCE_STATE),raw=>c.request(c.s.getAllKeys(issuancePartRange()),keys=>{
  if(raw?.storageMode!=="partitioned-ledger"){
   if(keys.length)throw error("Orphan issuance storage partitions");
   const ledger=raw??emptyIssuanceSimulation(registerId);
   if(ledger.version!==1||ledger.registerId!==registerId||!Array.isArray(ledger.events)||ledger.events.length>issuanceLimits.events||bytes(ledger)>issuanceLimits.bytes)throw error("Invalid issuance ledger storage");
   fn(ledger,{mode:"single-ledger",parts:[]});return
  }
  exact(raw,["version","registerId","storageMode","nextNumber","eventCount","ledgerBytes","parts"]);
  if(raw.version!==2||raw.registerId!==registerId||!Number.isSafeInteger(raw.eventCount)||raw.eventCount<0||raw.eventCount>issuanceLimits.events||!Array.isArray(raw.parts)||raw.parts.length>raw.eventCount||keys.length!==raw.parts.length||keys.some((k,i)=>k!==issuancePartKey(i+1)))throw error("Issuance partition header or keys mismatch");
  const parts=[],events=[],metadata=[];let number=1,previousMonth=null,previousCount=0,ledgerEventBytes=0;
  const next=()=>{
   if(parts.length===keys.length){
    const ledger={...emptyIssuanceSimulation(registerId),nextNumber:number,events};
    const ledgerBytes=bytes({...ledger,events:[]})+ledgerEventBytes+Math.max(0,events.length-1);
    if(events.length!==raw.eventCount||ledgerBytes>issuanceLimits.bytes||!equal(raw,issuanceHeaderFields(number,events.length,ledgerBytes,metadata)))throw error("Issuance partition integrity mismatch");
    fn(ledger,{mode:"partitioned-ledger",parts,header:raw});return
   }
   c.request(c.s.get(keys[parts.length]),part=>{
    exact(part,["version","registerId","index","month","startEvent","nextEvent","firstNumber","nextNumber","events"]);
    if(!Array.isArray(part.events)||!part.events.length||part.events.length>ISSUANCE_PART_EVENTS||events.length+part.events.length>raw.eventCount)throw error("Invalid issuance storage partition");
    const month=issuanceMonth(part.events[0]),startEvent=events.length+1,firstNumber=number;
    if(previousMonth===month&&previousCount!==ISSUANCE_PART_EVENTS||part.events.some(ev=>issuanceMonth(ev)!==month))throw error("Invalid issuance partition boundary");
    number+=part.events.filter(ev=>ev.document!==null).length;
    const canonical={version:1,registerId,index:parts.length+1,month,startEvent,nextEvent:startEvent+part.events.length,firstNumber,nextNumber:number,events:part.events};
    // Compare metadata without serializing the entire accumulated history.
    if(Object.keys(part).join(",")!==Object.keys(canonical).join(",")||Object.keys(canonical).some(k=>k!=="events"&&part[k]!==canonical[k]))throw error("Issuance partition metadata mismatch");
    const meta=issuancePartMeta(part);
    if(!equal(raw.parts[parts.length],meta))throw error("Issuance partition header mismatch");
    ledgerEventBytes+=meta.bytes-bytes({...part,events:[]})-Math.max(0,part.events.length-1);
    if(ledgerEventBytes>issuanceLimits.bytes)throw error("Issuance partition capacity exceeded");
    metadata.push(meta);parts.push(part);for(const event of part.events)events.push(event);
    previousMonth=month;previousCount=part.events.length;next()
   })
  };next()
 }))
}
function issuancePhysicalWrite(c,ledger,layout,{migrate=false}={}){
 if(layout.mode==="single-ledger"&&!migrate&&issuanceProfile==="standard"){c.s.put(ledger,ISSUANCE_STATE);return}
 const parts=issuancePhysicalParts(ledger),old=layout.parts;
 if(parts.length<old.length)throw error("Issuance partition rollback refused");
 for(let i=0;i<old.length;i++){
  const prior=old[i],current=parts[i];
  if(i<old.length-1&&!equal(prior,current)||i===old.length-1&&!equal(prior.events,current.events.slice(0,prior.events.length)))throw error("Existing issuance partition rewrite refused");
 }
 // Only new records or an extended tail are written. Older sealed chunks are untouched.
 for(let i=0;i<parts.length;i++)if(!equal(parts[i],old[i]))c.s.put(parts[i],issuancePartKey(i+1));
 c.s.put(issuancePhysicalHeader(ledger,parts),ISSUANCE_STATE)
}
// Ordinary appends follow a fully checked replay inside the same write
// transaction. Reuse validated sealed metadata, updating only the tail or a new
// part; migration and restore still use the complete physical writer.
function issuanceAppendPhysical(c,before,after,layout){
 if(layout.mode!=="partitioned-ledger"){issuancePhysicalWrite(c,after,layout);return}
 const event=after.events.at(-1),header=layout.header,old=layout.parts.at(-1);
 if(after.events.length!==before.events.length+1||header.eventCount!==before.events.length||header.nextNumber!==before.nextNumber||after.nextNumber!==before.nextNumber+(event.document===null?0:1))throw error("Invalid issuance append boundary");
 const month=issuanceMonth(event),extend=!!old&&old.month===month&&old.events.length<ISSUANCE_PART_EVENTS;
 const part=extend?{...old,nextEvent:old.nextEvent+1,nextNumber:after.nextNumber,events:[...old.events,event]}:{version:1,registerId,index:layout.parts.length+1,month,startEvent:before.events.length+1,nextEvent:after.events.length+1,firstNumber:before.nextNumber,nextNumber:after.nextNumber,events:[event]};
 const meta=issuancePartMeta(part),parts=extend?[...header.parts.slice(0,-1),meta]:[...header.parts,meta];
 const ledgerBytes=header.ledgerBytes+bytes(event)+(before.events.length?1:0)+String(after.nextNumber).length-String(before.nextNumber).length;
 if(ledgerBytes>issuanceLimits.bytes)throw error("Issuance append capacity exceeded");
 c.s.put(part,issuancePartKey(part.index));
 c.s.put(issuanceHeaderFields(after.nextNumber,after.events.length,ledgerBytes,parts),ISSUANCE_STATE)
}
let issuanceMigrationPlan=null,issuanceMigrationRevision=0;
async function previewIssuanceStorageMigration(controlText,partTexts,{password}={}){
 issuanceMigrationPlan=null;const revision=++issuanceMigrationRevision;
 const verified=await decodeIssuancePeriodBackup(controlText,partTexts,registerId,{password,profile:issuanceProfile});
 const current=await transact("readonly",(c,s)=>issuanceGate(c,s,()=>issuanceBackupRead(c,s,(payload,layout)=>c.done({payload,layout}))));
 if(current.layout.mode!=="single-ledger"||!current.payload.ledger.events.length||!equal(verified,current.payload))throw error("Migration requires a verified current nonempty single ledger");
 if(revision!==issuanceMigrationRevision)throw error("Issuance migration preview superseded");
 const token=crypto.randomUUID(),parts=issuancePhysicalParts(current.payload.ledger);
 issuanceMigrationPlan={token,current};
 return {token,events:current.payload.ledger.events.length,partitions:parts.length,nextNumber:current.payload.ledger.nextNumber}
}
function migrateIssuanceStorage(token,confirmation){
 if(confirmation!=="issuance-storage-migration-verified"||!issuanceMigrationPlan||issuanceMigrationPlan.token!==token)throw error("Verified migration preview and confirmation required");
 const plan=issuanceMigrationPlan;issuanceMigrationPlan=null;issuancePreview=null;issuanceRevision++;issuanceRestorePlan=null;issuanceRestoreRevision++;
 return transact("readwrite",(c,s)=>issuanceGate(c,s,()=>issuanceBackupRead(c,s,(payload,layout)=>{
  if(!equal({payload,layout},plan.current))throw error("Issuance storage changed after migration preview");
  issuancePhysicalWrite(c,payload.ledger,layout,{migrate:true});
  issuanceRawRead(c,(ledger,nextLayout)=>{
   if(!equal(ledger,payload.ledger)||nextLayout.mode!=="partitioned-ledger")throw error("Issuance migration verification mismatch");
   c.done({identical:true,events:ledger.events.length,partitions:nextLayout.parts.length,nextNumber:ledger.nextNumber})
  })
 })))
}
// A pending preview retains exact canonical event strings, not the complete
// nested source ledger objects. No hash collision or metadata-only shortcut.
// Both reads still validate every source transaction and lifecycle event.
function issuancePreviewSnapshot(ledger){
 return {header:JSON.stringify({...ledger,events:[]}),events:ledger.events.map(ev=>JSON.stringify(ev))}
}
function sameIssuancePreview(ledger,snapshot){
 if(JSON.stringify({...ledger,events:[]})!==snapshot.header||ledger.events.length!==snapshot.events.length)return false;
 for(let i=0;i<ledger.events.length;i++)if(JSON.stringify(ledger.events[i])!==snapshot.events[i])return false;
 return true
}
let issuancePreview=null,issuanceRevision=0;
function issuanceRead(c,s,command,evidence,fn){
 if(!experimentalIssuance)throw error("Issuance simulation journal only");
 issuanceRawRead(c,(ledger,layout)=>{
  const ids=new Set(),proofs=new Map(),contexts=new Map(),key=(transactionId,at)=>transactionId+"|"+at;
  for(const ev of ledger.events)if(ev?.document){
   const doc=ev.document,transactionId=id(doc.transactionId),k=key(transactionId,doc.createdAt);
   if(proofs.has(k)&&!equal(proofs.get(k),doc.registrationEvidence))throw error("Inconsistent historical simulated evidence");
   ids.add(transactionId);proofs.set(k,doc.registrationEvidence)
  }
  let target=null;
  if(command?.type==="issue")target=id(command.transactionId);
  if(command?.type==="correct")target=ledger.events.find(ev=>ev.document?.documentId===command.documentId)?.document.transactionId??null;
  if(target){
   ids.add(target);const k=key(target,command.at);
   if(proofs.has(k)&&evidence!==undefined&&!equal(proofs.get(k),evidence))throw error("Simulated registration evidence conflict");
   if(!proofs.has(k))proofs.set(k,evidence??null)
  }
  // Queue a bounded number of primary-key reads at once, rather than round
  // trips for each individual sale. Keep the same transaction and validators;
  // do not cache source records or read unrelated entries.
  const queue=[...ids],SOURCE_BATCH=128;let cursor=0;
  const next=()=>{
   if(cursor===queue.length){
    if(contexts.size!==queue.length)throw error("Incomplete issuance source lookup");
    catalogRead(c,cat=>{
     const resolve=(transactionId,at)=>({...contexts.get(transactionId),issuerHistory:cat.issuerHistory??[],registrationEvidence:proofs.get(key(transactionId,at))??null});
     // Every consumer below performs its own full semantic replay exactly once.
     fn(ledger,resolve,layout)
    });return
   }
   const end=Math.min(cursor+SOURCE_BATCH,queue.length);let remaining=end-cursor;
   const complete=(transactionId,context)=>{
    if(contexts.has(transactionId))throw error("Duplicate issuance source context");
    contexts.set(transactionId,context);if(--remaining===0)next()
   };
   while(cursor<end){
    const transactionId=queue[cursor++];c.request(c.e.get(transactionId),row=>{
     if(!row)throw error("Original committed transaction missing");
     stored(c,registerId,row,entry=>{
      if(entry.event.id!==transactionId||entry.sequence>=s.nextSequence)throw error("Invalid committed transaction for issuance");
      if(entry.event.kind==="sale"){complete(transactionId,{entry});return}
      returnHistory(c,registerId,entry.event.originalId,(sale,rows)=>{
       c.request(c.e.get(sale.id),originalRow=>{
        const originalEntry=envelope(originalRow,registerId);
        if(originalEntry.sequence>=entry.sequence||!rows.some(r=>r.sequence===entry.sequence&&equal(r.event,entry.event)))throw error("Return issuance history mismatch");
        const priorReturnEntries=rows.filter(r=>r.sequence<entry.sequence);
        complete(transactionId,{entry,originalEntry:{sequence:originalEntry.sequence,event:sale},priorReturnEntries})
       })
      })
     })
    })
   }
  };next()
 })
}
function issuanceGate(c,s,fn){
 if(!experimentalIssuance||s.pending)throw error("Issuance simulation unavailable or cash operation pending");
 cashRead(c,book=>{if(book.pending)throw error("Pending cash movement");fn()})
}
function readIssuanceLedger(){return transact("readonly",(c,s)=>issuanceRead(c,s,null,undefined,(ledger,resolve)=>c.done(readVerifiedIssuanceSnapshot(ledger,resolve,issuanceProfile))))}
async function previewIssuanceCommand(command,{registrationEvidence}={}){
 issuancePreview=null;const revision=++issuanceRevision,input=structuredClone(command),proof=registrationEvidence===undefined?undefined:structuredClone(registrationEvidence);
 const plan=await transact("readonly",(c,s)=>issuanceGate(c,s,()=>issuanceRead(c,s,input,proof,(ledger,resolve)=>{
  const preview=previewIssuanceSimulation(ledger,input,resolve,issuanceProfile);
  c.done({snapshot:issuancePreviewSnapshot(ledger),preview})
 })));
 if(revision!==issuanceRevision)throw error("Issuance preview superseded");
 const token=crypto.randomUUID();issuancePreview={token,input,proof,...plan};
 return structuredClone({token,...plan.preview})
}
function commitIssuanceCommand(token,confirmation){
 if(confirmation!=="issuance-simulation-commit-verified"||!issuancePreview||issuancePreview.token!==token)throw error("Issuance preview and explicit confirmation required");
 const plan=issuancePreview;issuancePreview=null;
 return transact("readwrite",(c,s)=>issuanceGate(c,s,()=>issuanceRead(c,s,plan.input,plan.proof,(ledger,resolve,layout)=>{
  const result=applyIssuanceSimulation(ledger,plan.input,"issuance-simulation-verified",resolve,issuanceProfile);
  if((!result.duplicate&&!sameIssuancePreview(ledger,plan.snapshot))||!equal(result.event,plan.preview.event))throw error("Issuance history changed after preview; preview again");
  if(!result.duplicate)issuanceAppendPhysical(c,ledger,result.ledger,layout);
  c.done({event:result.event,duplicate:result.duplicate,nextNumber:result.ledger.nextNumber})
 })))
}
// Dedicated issuance backup. Full transaction snapshot and issuance state must
// be read together; restore both in one strict write transaction, never merge.
let issuanceRestorePlan=null,issuanceRestoreRevision=0;
function issuanceBackupRead(c,s,fn){
 if(!experimentalIssuance||c.roll)throw error("Issuance backup requires isolated non-rolling journal");
 headRead(c,s,h=>{if(h)throw error("Issuance backup requires no period head");
  fullSnapshot(c,s,full=>issuanceRawRead(c,(ledger,layout)=>{
   fn(validateIssuanceBackupPayload({environment:"issuance-simulation",notice:"練習用・発行不可",full,ledger},registerId,issuanceProfile),layout)
  }))
 })
}
function pristineIssuanceTarget(v){
 const f=v.full;
 if(f.journal.nextSequence!==1||f.journal.entries.length||f.journal.abandoned.length||f.journal.pending||!equal(f.catalog,emptyCatalog(registerId))||!equal(f.cashbook,emptyCashBook(registerId))||!equal(v.ledger,emptyIssuanceSimulation(registerId)))throw error("Issuance restore requires a pristine register; overwrite refused")
}
function readIssuanceBackupPayload(){return transact("readonly",(c,s)=>issuanceBackupRead(c,s,c.done))}
async function readIssuanceBackupFingerprint({includeCounts=false}={}){
  const payload=await readIssuanceBackupPayload(),fingerprint=await issuanceBackupFingerprint(payload);
  return includeCounts?{fingerprint,transactions:payload.full.journal.entries.length,issuanceEvents:payload.ledger.events.length}:fingerprint
 }
async function exportIssuanceSimulationBackup({password}={}){
 const {full,ledger}=await readIssuanceBackupPayload();return encodeIssuanceBackup(full,ledger,registerId,{password,profile:issuanceProfile})
}
async function verifyIssuanceSimulationBackup(text,{password,includeFingerprint=false}={}){
 const incoming=await decodeIssuanceBackup(text,registerId,{password,profile:issuanceProfile}),current=await readIssuanceBackupPayload();
 if(!equal(incoming,current))throw error("Issuance backup differs from current register");
 return {identical:true,...issuanceBackupSummary(current,registerId,issuanceProfile),...(includeFingerprint?{fingerprint:await issuanceBackupFingerprint(current)}:{})}
}
async function exportIssuancePeriods({password,maxEvents,includeFingerprint=false}={}){
 const payload=await readIssuanceBackupPayload(),{full,ledger}=payload;
 const fingerprint=includeFingerprint?await issuanceBackupFingerprint(payload):null;
 const bundle=await encodeIssuancePeriodBackup(full,ledger,registerId,{password,maxEvents,profile:issuanceProfile});
 return includeFingerprint?{bundle,fingerprint}:bundle
}
async function verifyIssuancePeriods(controlText,partTexts,{password,includeFingerprint=false}={}){
 const incoming=await decodeIssuancePeriodBackup(controlText,partTexts,registerId,{password,profile:issuanceProfile}),current=await readIssuanceBackupPayload();
 if(!equal(incoming,current))throw error("Issuance period backup differs from current register");
 return {identical:true,...issuanceBackupSummary(current,registerId,issuanceProfile),...(includeFingerprint?{fingerprint:await issuanceBackupFingerprint(current)}:{})}
}
async function previewIssuancePeriodsRestore(controlText,partTexts,{password}={}){
 issuanceRestorePlan=null;const revision=++issuanceRestoreRevision;
 const incoming=await decodeIssuancePeriodBackup(controlText,partTexts,registerId,{password,profile:issuanceProfile});
 return prepareIssuanceRestore(incoming,revision)
}
async function previewIssuanceSimulationRestore(text,{password}={}){
 issuanceRestorePlan=null;const revision=++issuanceRestoreRevision,incoming=await decodeIssuanceBackup(text,registerId,{password,profile:issuanceProfile});
 return prepareIssuanceRestore(incoming,revision)
}
async function prepareIssuanceRestore(incoming,revision){
 checkPartialImport(incoming.full.journal);checkedCatalog(incoming.full.catalog);
 // Check the destination budget before any write; applyFullRestore rechecks it.
 const f=incoming.full,ns={version:1,registerId,nextSequence:f.journal.nextSequence,pending:f.journal.pending},cap=measureCapacity(f.journal.entries,f.journal.abandoned);
 ensureBudget(ns,cap,f.catalog,f.cashbook,byteBudget);if(ns.pending)prospective(ns,cap,ns.pending,f.catalog,f.cashbook,byteBudget);
 const current=await readIssuanceBackupPayload();pristineIssuanceTarget(current);planFull(current.full,f);
 if(revision!==issuanceRestoreRevision)throw error("Issuance restore preview superseded");
 const token=crypto.randomUUID();issuanceRestorePlan={token,incoming,current};
 return {token,...issuanceBackupSummary(incoming,registerId,issuanceProfile)}
}
function restoreIssuanceSimulationBackup(token,confirmation){
 if(confirmation!=="issuance-simulation-restore-verified"||!issuanceRestorePlan||issuanceRestorePlan.token!==token)throw error("Issuance restore preview and explicit confirmation required");
 const plan=issuanceRestorePlan;issuanceRestorePlan=null;issuancePreview=null;issuanceRevision++;
 return transact("readwrite",(c,s)=>issuanceBackupRead(c,s,(current,layout)=>{
  pristineIssuanceTarget(current);if(!equal(current,plan.current))throw error("Register changed after issuance restore preview");
  const incoming=validateIssuanceBackupPayload(plan.incoming,registerId,issuanceProfile),summary=issuanceBackupSummary(incoming,registerId,issuanceProfile);
  applyFullRestore(c,current.full,incoming.full);issuancePhysicalWrite(c,incoming.ledger,layout);c.done(summary)
 }))
}
// Read-only transfer source validates issuance consistency but exposes only
// the existing transaction/catalog/cash snapshot to the transfer builder.
function issuanceStorageAreas(ledger,layout,summary){
 const partitioned=layout.mode==="partitioned-ledger",tail=layout.parts.at(-1),sealed=layout.parts.slice(0,-1);
 const partitions=layout.parts.map((p,i)=>{const {events,...meta}=p,recordBytes=layout.header.parts[i].bytes;return {...meta,eventCount:events.length,bytes:recordBytes-bytes({...p,events:[]})+2,recordBytes,sealed:i<layout.parts.length-1}});
 const currentEvents=partitioned?(tail?.events.length??0):summary.usedEvents,currentBytes=partitioned?(layout.header.parts.at(-1)?.bytes??0):summary.usedBytes;
 const sealedEvents=sealed.reduce((n,p)=>n+p.events.length,0),sealedBytes=partitioned?layout.header.parts.slice(0,-1).reduce((n,p)=>n+p.bytes,0):0,headerBytes=partitioned?bytes(layout.header):0;
 return {...summary,storageMode:layout.mode,partitions,areas:{currentMonth:tail?.month??null,currentEvents,currentBytes,sealedEvents,sealedBytes,sealedPartitions:sealed.length,headerBytes,serializedBytes:currentBytes+sealedBytes+headerBytes},capacityReleased:false}
}
function readIssuanceStorage(){return transact("readonly",(c,s)=>issuanceRead(c,s,null,undefined,(ledger,resolve,layout)=>c.done(issuanceStorageAreas(ledger,layout,readIssuanceStorageSummary(ledger,resolve,issuanceProfile)))))}
function readIssuanceDashboard(filters={},documentId=null,transactionIds){
 const input=structuredClone(filters),ids=structuredClone(transactionIds);
 return transact("readonly",(c,s)=>issuanceRead(c,s,null,undefined,(ledger,resolve,layout)=>{
  const view=readIssuanceOverview(ledger,resolve,input,documentId,issuanceProfile,ids);
  c.done({...view,storage:issuanceStorageAreas(ledger,layout,view.storage)})
 }))
}
function readIssuanceTransferSnapshot(){return transact("readonly",(c,s)=>issuanceBackupRead(c,s,p=>c.done(p.full)))}
function searchIssuanceDocuments(filters={}){
 const input=structuredClone(filters);return transact("readonly",(c,s)=>issuanceRead(c,s,null,undefined,(ledger,resolve)=>c.done(searchIssuanceSimulation(ledger,resolve,input,issuanceProfile))))
}
function getIssuanceDocumentHistory(documentId){
 return transact("readonly",(c,s)=>issuanceRead(c,s,null,undefined,(ledger,resolve)=>c.done(readIssuanceDocumentHistory(ledger,resolve,documentId,issuanceProfile))))
}
function checkDocument(c,record,fn){
 c.request(c.e.get(id(record.transactionId)),raw=>{
  if(!raw)throw error("Original committed transaction missing");
  stored(c,registerId,raw,entry=>{
   if(entry.event.kind==="sale"){catalogRead(c,cat=>fn(validatePracticeDocumentRecord(record,entry,{issuerHistory:cat.issuerHistory??[]})));return}
   returnHistory(c,registerId,entry.event.originalId,(sale,rows)=>fn(validatePracticeDocumentRecord(record,entry,{original:sale,priorReturns:rows.filter(r=>r.sequence<entry.sequence).map(r=>r.event)})));
  });
 });
}
function verifyArchive(c,archive,fn){let i=0;const next=()=>{if(i===archive.records.length){fn(archive);return}checkDocument(c,archive.records[i++],next)};next()}
function readDocumentArchive(){return transact("readonly",(c,s)=>archiveRead(c,v=>verifyArchive(c,v,c.done)))}
function searchDocumentArchive({query="",page=1,pageSize=50}={}){
 if(typeof query!=="string"||query.length>200||!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)throw error("Invalid document search");
 return transact("readonly",(c,s)=>archiveHeader(c,(header,legacy)=>{
  if(!header||header.version<3){archiveRead(c,v=>{const result=searchPracticeArchive(v,registerId,{query,page,pageSize});verifyArchive(c,{version:1,registerId,records:result.records},()=>c.done(result))});return}
  c.request(c.s.getAll(indexRange()),raw=>{
   if(raw.length!==header.count)throw error("Practice archive index count mismatch");
   const seen=new Set(),norm=v=>String(v??"").normalize("NFKC").toLowerCase(),q=norm(query.trim()),matches=[];
   for(let i=0;i<raw.length;i++){const x=checkedDocIndex(raw[i],i+1);if(seen.has(x.id))throw error("Duplicate practice archive index ID");seen.add(x.id);if(!q||[x.sequence,x.businessDate,x.recipient,x.id,x.issuerName,x.mode].some(v=>norm(v).includes(q)))matches.push(x)}
   const pages=Math.max(1,Math.ceil(matches.length/pageSize)),current=Math.min(page,pages),chosen=matches.reverse().slice((current-1)*pageSize,current*pageSize),records=[];
   let i=0;function next(){if(i===chosen.length){c.done({records,total:header.count,matches:matches.length,page:current,pages,bytes:bytes(docEmpty())+header.recordBytes+Math.max(0,header.count-1),limits:{...documentStorageLimits(header.version)}});return}
    const meta=chosen[i++];readDocumentRow(c,header,meta.id,(raw,key)=>{const row=checkedDocRow(raw,key,header);if(!equal(meta,docIndex(row.record,row.position)))throw error("Practice archive index differs from record");checkDocument(c,row.record,record=>{records.push(record);next()})})
   }next()
  })
 }))
}
function getDocumentRecord(recordId){id(recordId);return transact("readonly",(c,s)=>archiveHeader(c,(header,legacy)=>{
 if(!header){const record=legacy.records.find(r=>r.id===recordId);if(!record)throw error("Document not found");checkDocument(c,record,c.done);return}
 readDocumentRow(c,header,recordId,(raw,key)=>{if(raw===undefined)throw error("Document not found");const row=checkedDocRow(raw,key,header);if(header.version===2){checkDocument(c,row.record,c.done);return}c.request(c.s.get(indexKey(row.position)),meta=>{if(!equal(checkedDocIndex(meta,row.position),docIndex(row.record,row.position)))throw error("Practice archive index mismatch");checkDocument(c,row.record,c.done)})})
}))}

function saveDocumentRecord(record,confirmation){if(confirmation!=="practice-document-verified")throw error("Explicit document confirmation required");return transact("readwrite",(c,s)=>{if(!experimentalTax||s.pending)throw error("Practice document archive unavailable or cash operation pending");cashRead(c,book=>{if(book.pending)throw error("Pending cash movement");checkDocument(c,record,clean=>appendDocument(c,clean,result=>c.done({record:clean,added:result.added,duplicates:result.duplicates})))})})}
async function exportDocumentArchive({password}={}){return encryptBackupText(await encodePracticeArchive(await readDocumentArchive(),registerId),password)}
async function exportDocumentArchiveParts({password,maxRows}={}){
 const result=await encodePracticeArchiveParts(await readDocumentArchive(),registerId,{maxRows}),files=[];
 for(const f of result.files)files.push({name:f.name,text:await encryptBackupText(f.text,password)});
 return {...result,files}
}
// Read-only period document snapshots. A document belongs to the period of
// its committed transaction, not the date the copy was created. A later copy
// of an old sale therefore changes that period's document snapshot.
const DOCUMENT_PERIOD_RECEIPTS="practice-document-period-receipts-v1";
function checkedDocumentPeriodReceipts(raw,head){
 if(raw===undefined)return [];
 exact(raw,["version","registerId","receipts"]);
 if(raw.version!==1||raw.registerId!==registerId||!Array.isArray(raw.receipts)||raw.receipts.length>120)throw error("Invalid document period receipt store");
 let previous=0;
 for(const x of raw.receipts){
  exact(x,["number","periodChecksum","firstSequence","nextSequence","count","bytes","archiveChecksum","fileChecksum","verifiedAt"]);
  if(!Number.isSafeInteger(x.number)||x.number<=previous||x.number>head.number||!Number.isSafeInteger(x.firstSequence)||x.firstSequence<1||!Number.isSafeInteger(x.nextSequence)||x.nextSequence<x.firstSequence||x.nextSequence>head.nextSequence||!Number.isSafeInteger(x.count)||x.count<0||x.count>PRACTICE_ARCHIVE_LIMITS.records||!Number.isSafeInteger(x.bytes)||x.bytes<1||x.bytes>PRACTICE_ARCHIVE_LIMITS.bytes||![x.periodChecksum,x.archiveChecksum,x.fileChecksum].every(v=>typeof v==="string"&&digestPattern.test(v))||typeof x.verifiedAt!=="string"||!Number.isFinite(Date.parse(x.verifiedAt))||new Date(x.verifiedAt).toISOString()!==x.verifiedAt)throw error("Invalid document period receipt");
  previous=x.number;
 }
 return raw.receipts;
}
function documentPeriodReceiptRead(c,head,fn){c.request(c.s.get(DOCUMENT_PERIOD_RECEIPTS),raw=>fn(checkedDocumentPeriodReceipts(raw,head)))}
function activatedDocumentHead(c,s,fn){
 if(!c.roll)throw error("No activated sealed transaction periods");
 headRead(c,s,head=>{
  if(!head||head.number!==c.roll.number||head.lastHash!==c.roll.lastHash||head.nextSequence!==c.roll.firstSequence||head.firstAllowedDate!==c.roll.firstAllowedDate)throw error("Activated period head mismatch");
  fn(head)
 })
}
async function documentPeriodSnapshot(periodTexts,{periodPassword,includeState=false}={}){
 if(!experimentalTax||!experimentalRollover)throw error("Isolated rolling tax journal required");
 const snapshot=await transact("readonly",(c,s)=>{
  activatedDocumentHead(c,s,head=>archiveRead(c,(archive,layout)=>verifyArchive(c,archive,()=>{
   const finish=receipts=>c.done({head,archive,layout,nextSequence:s.nextSequence,receipts});
   if(includeState)documentPeriodReceiptRead(c,head,finish);else finish([])
  })))
 });
 const chain=await readSealedPeriods(periodTexts,periodPassword,headRef(snapshot.head));
 const last=chain.periods.at(-1);
 if(!last||new Date(Date.parse(last.endDate+"T00:00:00Z")+86400000).toISOString().slice(0,10)!==snapshot.head.firstAllowedDate)throw error("Document period date boundary mismatch");
 const groups=chain.periods.map(p=>({number:p.number,firstSequence:p.firstSequence,nextSequence:p.nextSequence,startDate:p.startDate,endDate:p.endDate,periodChecksum:p.checksum,sealed:true,records:[]}));
 groups.push({number:snapshot.head.number+1,firstSequence:snapshot.head.nextSequence,nextSequence:snapshot.nextSequence,startDate:snapshot.head.firstAllowedDate,endDate:null,periodChecksum:null,sealed:false,records:[]});
 for(const record of snapshot.archive.records){
  const group=groups.find(p=>record.sequence>=p.firstSequence&&record.sequence<p.nextSequence);
  if(!group||record.businessDate<group.startDate||group.endDate!==null&&record.businessDate>group.endDate)throw error("Document outside verified transaction period");
  group.records.push(record)
 }
 return includeState?{groups,head:snapshot.head,receipts:snapshot.receipts,historicalIds:snapshot.layout.historicalIds,periodPlacements:snapshot.layout.periodPlacements}:groups;
}
function scopedDocumentArchive(group){return practiceArchiveShape({version:1,registerId,records:group.records},registerId)}
function documentPeriodInfo(group){const {records,...scope}=group;return {...scope,count:records.length,bytes:bytes(practiceStorageArchiveShape({version:1,registerId,records},registerId))}}
async function listDocumentPeriods(periodTexts,options={}){
 return (await documentPeriodSnapshot(periodTexts,options)).map(documentPeriodInfo)
}
async function listDocumentPeriodStorage(periodTexts,{periodPassword}={}){
 const {groups,historicalIds,periodPlacements}=await documentPeriodSnapshot(periodTexts,{periodPassword,includeState:true}),historic=new Set(historicalIds),placements=new Map(periodPlacements.map(x=>[x.id,x])),result=[];
 for(const group of groups){
  let count=0,recordBytes=0,unfiledBytes=0;
  for(const record of group.records){if(historic.has(record.id)){if(!group.sealed)throw error("Active period contains historical document");const placement=placements.get(record.id);if(placement){const {id:recordId,...locator}=placement;if(!equal(locator,periodLocator(group)))throw error("Historical period scope differs from chain")}count++;recordBytes+=bytes(record)}else unfiledBytes+=bytes(record)}
  result.push({...documentPeriodInfo(group),historical:documentAreaCapacity(count,recordBytes),unfiled:documentAreaCapacity(group.records.length-count,unfiledBytes),allRelocated:group.sealed&&count===group.records.length,physicallyPartitioned:group.records.filter(x=>placements.has(x.id)).length,periodLimitEnforced:group.sealed&&group.records.some(x=>placements.has(x.id))})
 }
 return result
}
function documentPeriodScope(group){
 return {registerId,number:group.number,firstSequence:group.firstSequence,nextSequence:group.nextSequence,startDate:group.startDate,endDate:group.endDate,periodChecksum:group.periodChecksum}
}
async function selectedDocumentPeriod(periodTexts,number,options){
 if(!Number.isSafeInteger(number)||number<1)throw error("Invalid document period number");
 const group=(await documentPeriodSnapshot(periodTexts,options)).find(p=>p.number===number);
 if(!group||!group.sealed)throw error("Only activated sealed periods can be exported");
 return group;
}
async function exportDocumentPeriod(periodTexts,number,{periodPassword,password}={}){
 const group=await selectedDocumentPeriod(periodTexts,number,{periodPassword});
 const payload={scope:documentPeriodScope(group),archive:scopedDocumentArchive(group)},plain=JSON.stringify({format:"ogb-pos-practice-document-period",version:2,payload,checksum:await documentFileDigest(JSON.stringify(payload))});
 const text=await encryptBackupText(plain,password);
 return {...documentPeriodInfo(group),name:"OGB-POS-PRACTICE-DOC-PERIOD-"+String(number).padStart(3,"0")+"-"+group.periodChecksum.slice(0,12)+".json",text}
}
async function decodeScopedDocumentPeriod(text,group,password){
 const plain=await decryptBackupText(text,password);
 if(encoder.encode(plain).length>PRACTICE_ARCHIVE_LIMITS.bytes+4096)throw error("Document period file too large");
 const v=JSON.parse(plain);
 if(v?.format==="ogb-pos-practice-document-archive")return {archive:await decodePracticeArchive(plain,registerId),scopeBound:false};
 exact(v,["format","version","payload","checksum"]);
 if(v.format!=="ogb-pos-practice-document-period"||v.version!==2||typeof v.checksum!=="string"||await documentFileDigest(JSON.stringify(v.payload))!==v.checksum)throw error("Document period file checksum mismatch");
 exact(v.payload,["scope","archive"]);
 if(!equal(v.payload.scope,documentPeriodScope(group)))throw error("Document period scope mismatch");
 return {archive:practiceArchiveShape(v.payload.archive,registerId),scopeBound:true}
}
async function verifyDocumentPeriod(periodTexts,number,text,{periodPassword,password}={}){
 const group=await selectedDocumentPeriod(periodTexts,number,{periodPassword});
 const incoming=await decodeScopedDocumentPeriod(text,group,password);
 if(!equal(incoming.archive,scopedDocumentArchive(group)))throw error("Document period backup differs from current period records; export again");
 return {...documentPeriodInfo(group),identical:true,scopeBound:incoming.scopeBound}
}
// Period-bound multi-volume backup. The control file commits to the exact
// period and ordered record content, and the volume manifest to the set.
async function exportDocumentPeriodVolumes(periodTexts,number,{periodPassword,password,maxRows}={}){
 const group=await selectedDocumentPeriod(periodTexts,number,{periodPassword}),packed=await encodePracticeArchiveVolumes(group.records,registerId,{maxRows}),files=[];
 for(const f of packed.files)files.push({name:f.name,text:await encryptBackupText(f.text,password)});
 const payload={scope:documentPeriodScope(group),setId:packed.setId,count:packed.count,archiveChecksum:await documentPeriodDigest(group)};
 const plain=JSON.stringify({format:"ogb-pos-practice-document-period-volumes",version:1,payload,checksum:await documentFileDigest(JSON.stringify(payload))});
 return {...documentPeriodInfo(group),controlText:await encryptBackupText(plain,password),files,volumes:packed.volumes}
}
async function decodeDocumentPeriodVolumes(controlText,texts,group,password){
 if(typeof controlText!=="string"||controlText.length>16384)throw error("Document period control size limit");
 const plain=await decryptBackupText(controlText,password);if(encoder.encode(plain).length>8192)throw error("Document period control size limit");
 const v=JSON.parse(plain);exact(v,["format","version","payload","checksum"]);
 if(v.format!=="ogb-pos-practice-document-period-volumes"||v.version!==1||typeof v.checksum!=="string"||await documentFileDigest(JSON.stringify(v.payload))!==v.checksum)throw error("Document period control checksum mismatch");
 const p=v.payload;exact(p,["scope","setId","count","archiveChecksum"]);
 if(!equal(p.scope,documentPeriodScope(group))||!Number.isSafeInteger(p.count)||p.count<0||p.count>PRACTICE_STORAGE_LIMITS.records||typeof p.archiveChecksum!=="string"||!digestPattern.test(p.archiveChecksum))throw error("Document period scope mismatch");
 id(p.setId);
 const packed=await readDocumentVolumeFiles(texts,password),archive=practiceStorageArchiveShape({version:1,registerId,records:packed.volumes.flatMap(x=>x.records)},registerId);
 if(packed.setId!==p.setId||packed.count!==p.count||await documentFileDigest(JSON.stringify(archive))!==p.archiveChecksum||!equal(archive.records,group.records))throw error("Document period volume set differs");
 return {archive,volumes:packed.volumes.length}
}
async function verifyDocumentPeriodVolumes(periodTexts,number,controlText,texts,{periodPassword,password}={}){
 const group=await selectedDocumentPeriod(periodTexts,number,{periodPassword}),incoming=await decodeDocumentPeriodVolumes(controlText,texts,group,password);
 return {...documentPeriodInfo(group),identical:true,scopeBound:true,volumes:incoming.volumes}
}
// A receipt attests only to the file presented at verification time. It never
// proves the external file still exists, and does not authorize deletion.
let documentPeriodReceiptPlan=null,documentPeriodReceiptRevision=0;
const documentPeriodDigest=async group=>documentFileDigest(JSON.stringify(practiceStorageArchiveShape({version:1,registerId,records:group.records},registerId)));
function receiptScopeMatches(receipt,group){return receipt.periodChecksum===group.periodChecksum&&receipt.firstSequence===group.firstSequence&&receipt.nextSequence===group.nextSequence}
async function listDocumentPeriodReceipts(periodTexts,{periodPassword}={}){
 const {groups,receipts}=await documentPeriodSnapshot(periodTexts,{periodPassword,includeState:true});
 const result=[];
 for(const group of groups){
  const receipt=receipts.find(x=>x.number===group.number)??null,info=documentPeriodInfo(group);
  if(receipt&&!receiptScopeMatches(receipt,group))throw error("Document period receipt boundary mismatch");
  const status=!group.sealed?"active":!receipt?"unverified":receipt.count===info.count&&receipt.bytes===info.bytes&&receipt.archiveChecksum===await documentPeriodDigest(group)?"verified-at-check":"stale";
  result.push({...info,status,receipt})
 }
 return result;
}
async function previewDocumentPeriodReceipt(periodTexts,number,text,{periodPassword,password}={}){
 documentPeriodReceiptPlan=null;const revision=++documentPeriodReceiptRevision;
 if(!Number.isSafeInteger(number)||number<1)throw error("Invalid document period number");
 const {groups,head,receipts}=await documentPeriodSnapshot(periodTexts,{periodPassword,includeState:true}),group=groups.find(x=>x.number===number);
 if(!group?.sealed)throw error("Only activated sealed periods can be verified");
 const incoming=await decodeScopedDocumentPeriod(text,group,password);
 if(!incoming.scopeBound||!equal(incoming.archive,scopedDocumentArchive(group)))throw error("Period-bound backup required; export again");
 return prepareDocumentPeriodReceipt(group,head,receipts,text,revision)
}
async function previewDocumentPeriodVolumeReceipt(periodTexts,number,controlText,texts,{periodPassword,password}={}){
 documentPeriodReceiptPlan=null;const revision=++documentPeriodReceiptRevision;
 if(!Number.isSafeInteger(number)||number<1)throw error("Invalid document period number");
 const {groups,head,receipts}=await documentPeriodSnapshot(periodTexts,{periodPassword,includeState:true}),group=groups.find(x=>x.number===number);
 if(!group?.sealed)throw error("Only activated sealed periods can be verified");
 await decodeDocumentPeriodVolumes(controlText,texts,group,password);
 // Relocation continues to enforce one bounded historical area. Larger
 // periods may be exported and read-only verified, but cannot be relocated.
 scopedDocumentArchive(group);
 return prepareDocumentPeriodReceipt(group,head,receipts,controlText,revision)
}
async function prepareDocumentPeriodReceipt(group,head,receipts,text,revision){
 const number=group.number;
 const prior=receipts.find(x=>x.number===number)??null;
 if(prior&&!receiptScopeMatches(prior,group))throw error("Document period receipt boundary mismatch");
 const info=documentPeriodInfo(group),archiveChecksum=await documentPeriodDigest(group),fileChecksum=await documentFileDigest(text),token=crypto.randomUUID();
 if(revision!==documentPeriodReceiptRevision)throw error("Document period receipt preview superseded");
 documentPeriodReceiptPlan={token,head,group,prior,archiveChecksum,fileChecksum};
 return {...info,token,archiveChecksum,fileChecksum,identical:true};
}
function recordDocumentPeriodReceipt(token,confirmation){return commitDocumentPeriodReceipt(token,confirmation,false)}
function relocateDocumentPeriod(token,confirmation){return commitDocumentPeriodReceipt(token,confirmation,true)}
function commitDocumentPeriodReceipt(token,confirmation,relocate){
 if(confirmation!==(relocate?"practice-document-period-relocation-verified":"practice-document-period-receipt-verified")||!documentPeriodReceiptPlan||documentPeriodReceiptPlan.token!==token)throw error("Document period receipt preview and explicit confirmation required");
 const {head,group,prior,archiveChecksum,fileChecksum}=documentPeriodReceiptPlan;documentPeriodReceiptPlan=null;
 return transact("readwrite",(c,s)=>activatedDocumentHead(c,s,currentHead=>{
  if(!equal(currentHead,head))throw error("Transaction period changed after preview; preview again");
  if(s.pending)throw error("Pending cash operation");
  cashRead(c,book=>{
   if(book.pending)throw error("Pending cash movement");
   archiveRead(c,archive=>verifyArchive(c,archive,()=>{
    const records=archive.records.filter(x=>x.sequence>=group.firstSequence&&x.sequence<group.nextSequence);
    if(!equal(records,group.records))throw error("Document period changed after preview; preview again");
    documentPeriodReceiptRead(c,head,receipts=>{
     if(!equal(receipts.find(x=>x.number===group.number)??null,prior))throw error("Document period receipt changed after preview; preview again");
     const info=documentPeriodInfo(group),receipt={number:group.number,periodChecksum:group.periodChecksum,firstSequence:group.firstSequence,nextSequence:group.nextSequence,count:info.count,bytes:info.bytes,archiveChecksum,fileChecksum,verifiedAt:new Date().toISOString()};
     const next=[...receipts.filter(x=>x.number!==group.number),receipt].sort((a,b)=>a.number-b.number),value={version:1,registerId,receipts:next};
     checkedDocumentPeriodReceipts(value,head);
     const finish=moved=>{c.s.put(value,DOCUMENT_PERIOD_RECEIPTS);c.done(relocate?{...receipt,moved}:receipt)};
     if(relocate)relocateVerifiedDocumentRows(c,archive,group,finish);else finish(0)
    })
   }))
  })
 }))
}
// Move row keys only, atomically with receipt. Global index positions, IDs,
// document payloads and total capacity remain unchanged. No logical deletion.
function relocateVerifiedDocumentRows(c,archive,group,fn){
 archiveHeader(c,(header,legacy)=>{
  if(!header||header.version===2){
   archiveWrite(c,archive,archive,()=>relocateVerifiedDocumentRows(c,archive,group,fn));return
  }
  if(header.version===4){
   archiveRead(c,(current,layout)=>{
    if(!equal(current,archive))throw error("Document archive changed before area migration");
    c.s.put(docHeader(header.count,header.recordBytes,5,layout.historicalCount,layout.historicalRecordBytes),DOCUMENT_ARCHIVE);
    relocateVerifiedDocumentRows(c,archive,group,fn)
   });return
  }
  checkedDocumentArea(group.records.length,group.records.reduce((n,r)=>n+bytes(r),0));
  let i=0,moved=0,movedBytes=0;
  const next=()=>{
   if(i===group.records.length){
    const hc=(header.archivedCount??0)+moved,hb=(header.archivedRecordBytes??0)+movedBytes,overHistory=hc>PRACTICE_ARCHIVE_LIMITS.records||bytes(docEmpty())+hb+Math.max(0,hc-1)>PRACTICE_ARCHIVE_LIMITS.bytes;
    const version=header.version>=7&&overHistory?8:header.version>=6?header.version:5;
    c.s.put(docHeader(header.count,header.recordBytes,version,hc,hb),DOCUMENT_ARCHIVE);fn(moved);return
   }
   const record=group.records[i++];
   readDocumentRow(c,header,record.id,(raw,key)=>{
    const row=checkedDocRow(raw,key,header);
    if(!equal(row.record,record))throw error("Document changed during relocation");
    if(key[0]===DOCUMENT_HISTORICAL){next();return}
    if(key[0]===DOCUMENT_PERIOD_ROW){
     c.request(c.s.get(historicalKey(record.id)),locator=>{if(!equal(checkedPeriodLocator(locator,record),periodLocator(group)))throw error("Historical period scope mismatch");next()});return
    }
    if(header.version>=7){c.s.add(checkedPeriodLocator(periodLocator(group),record),historicalKey(record.id));c.s.add(row,periodRowKey(group.number,record.id))}else c.s.add(row,historicalKey(record.id));
    c.s.delete(key);moved++;movedBytes+=bytes(record);next()
   })
  };next()
 })
}
// Explicit one-time conversion of already retained historical payloads.
let periodStoragePlan=null,periodStorageRevision=0;
async function previewDocumentPeriodStorageMigration(periodTexts,{periodPassword}={}){
 periodStoragePlan=null;const revision=++periodStorageRevision,{groups,head,historicalIds,periodPlacements}=await documentPeriodSnapshot(periodTexts,{periodPassword,includeState:true});
 const historic=new Set(historicalIds),placements=[];
 for(const group of groups)for(const record of group.records)if(historic.has(record.id)){
  if(!group.sealed)throw error("Active document cannot be migrated as history");
  placements.push({id:record.id,...checkedPeriodLocator(periodLocator(group),record)})
 }
 placements.sort((a,b)=>a.id.localeCompare(b.id));
 if(placements.length!==historicalIds.length||periodPlacements.length&&!equal(placements,periodPlacements))throw error("Historical storage placement differs from verified chain");
 if(revision!==periodStorageRevision)throw error("Period storage migration superseded");
 const token=crypto.randomUUID();periodStoragePlan={token,head,groups,historicalIds,placements};
 return {token,historical:historicalIds.length,periods:new Set(placements.map(x=>x.number)).size,alreadyPartitioned:periodPlacements.length}
}
function migrateDocumentPeriodStorage(token,confirmation){
 if(confirmation!=="practice-document-period-storage-migration-verified"||!periodStoragePlan||periodStoragePlan.token!==token)throw error("Period storage migration preview and confirmation required");
 const plan=periodStoragePlan;periodStoragePlan=null;
 return transact("readwrite",(c,s)=>activatedDocumentHead(c,s,head=>{
  if(!equal(head,plan.head)||s.pending)throw error("Period or pending cash operation changed");
  cashRead(c,book=>{
   if(book.pending)throw error("Pending cash movement");
   archiveRead(c,(archive,layout)=>verifyArchive(c,archive,()=>archiveHeader(c,(header,legacy)=>{
    if(!header||header.version<5)throw error("Verified historical storage required before migration");
    if(!equal(layout.historicalIds,plan.historicalIds))throw error("Historical placement changed after preview");
    const byId=new Map(archive.records.map(x=>[x.id,x]));
    for(const group of plan.groups){const now=archive.records.filter(x=>x.sequence>=group.firstSequence&&x.sequence<group.nextSequence);if(!equal(now,group.records))throw error("Documents changed after preview")}
    if(archive.records.length!==plan.groups.reduce((n,g)=>n+g.records.length,0))throw error("Documents changed after preview");
    if(header.version>=7){if(!equal(layout.periodPlacements,plan.placements))throw error("Historical placement mismatch");c.done({moved:0,version:header.version});return}
    let i=0;const next=()=>{
     if(i===plan.placements.length){c.s.put(docHeader(header.count,header.recordBytes,7,header.archivedCount,header.archivedRecordBytes),DOCUMENT_ARCHIVE);c.done({moved:i,version:7});return}
     const {id:recordId,...locator}=plan.placements[i++],key=historicalKey(recordId);
     c.request(c.s.get(key),row=>{
      const record=byId.get(recordId);if(!equal(checkedDocRow(row,key,header).record,record))throw error("Historical document changed during migration");
      c.s.add(row,periodRowKey(locator.number,recordId));c.s.put(locator,key);next()
     })
    };next()
   })))
  })
 }))
}
function documentAreaCapacity(count,recordBytes,expanded=false,long=false){
 const archiveBytes=bytes(docEmpty())+recordBytes+Math.max(0,count-1),limits={...(long?PRACTICE_LONG_STORAGE_LIMITS:expanded?PRACTICE_STORAGE_LIMITS:PRACTICE_ARCHIVE_LIMITS)};
 return {count,recordBytes,archiveBytes,remainingRecords:limits.records-count,remainingBytes:limits.bytes-archiveBytes,limits}
}
// Fast capacity summary is a header/count check, not a substitute for a
// full payload and original-transaction audit.
function readDocumentCapacitySummary(){
 return transact("readonly",(c,s)=>archiveHeader(c,(header,legacy)=>{
  if(!header||header.version<5){
   if(header?.version===4){c.done({available:false,requiresAudit:true});return}
   const count=header?.count??legacy.records.length,recordBytes=header?.recordBytes??legacy.records.reduce((n,r)=>n+bytes(r),0);
   c.done({available:true,version:header?.version??1,aggregateLimitEnforced:true,historical:documentAreaCapacity(0,0),unfiled:documentAreaCapacity(count,recordBytes),aggregate:documentAreaCapacity(count,recordBytes)});return
  }
  c.done({available:true,version:header.version,aggregateLimitEnforced:header.version<6,historical:documentAreaCapacity(header.archivedCount,header.archivedRecordBytes,false,header.version>=8),unfiled:documentAreaCapacity(header.count-header.archivedCount,header.recordBytes-header.archivedRecordBytes),aggregate:documentAreaCapacity(header.count,header.recordBytes,header.version>=6,header.version>=8),...(header.version>=8?{historicalPerPeriodLimits:{...PRACTICE_ARCHIVE_LIMITS}}:{})})
 }))
}
function readDocumentStorageLayout(){
 return transact("readonly",(c,s)=>archiveRead(c,(archive,layout)=>verifyArchive(c,archive,()=>archiveHeader(c,(header,legacy)=>{
  const historical=layout.historicalCount,total=archive.records.length,unfiled=total-historical;
  const expanded=header?.version>=6,aggregate=documentAreaCapacity(total,layout.historicalRecordBytes+layout.unfiledRecordBytes,expanded,header?.version>=8);
  if(aggregate.archiveBytes!==bytes(archive)||historical!==(header?.archivedCount??0))throw error("Document storage capacity mismatch");
  c.done({version:header?.version??1,total,historical,unfiled,bytes:aggregate.archiveBytes,limits:{...documentStorageLimits(header?.version??1)},capacity:{historical:documentAreaCapacity(historical,layout.historicalRecordBytes,false,header?.version>=8),unfiled:documentAreaCapacity(unfiled,layout.unfiledRecordBytes),aggregate,aggregateLimitEnforced:!expanded,...(header?.version>=8?{historicalPerPeriodLimits:{...PRACTICE_ARCHIVE_LIMITS}}:{})}})
 }))))
}
async function previewDocumentArchiveParts(texts,{password}={}){
 documentRestorePlan=null;const revision=++documentRestoreRevision;
 if(!Array.isArray(texts)||!texts.length||texts.length>PRACTICE_PART_LIMITS.files||texts.some(x=>typeof x!=="string"||x.length>4*Math.ceil((PRACTICE_PART_LIMITS.bytes+16)/3)+1024)||texts.reduce((n,x)=>n+x.length,0)>64*1024*1024)throw error("Document files too large");
 const plain=[];for(const text of texts)plain.push(await decryptBackupText(text,password));
 const incoming=await decodePracticeArchiveParts(plain,registerId);if(revision!==documentRestoreRevision)throw error("Document preview superseded");
 const encoded=await encodePracticeArchive(incoming,registerId);if(revision!==documentRestoreRevision)throw error("Document preview superseded");
 return previewDocumentArchive(encoded)
}
// All volume files must be present and authenticated before any write plan.
// The existing aggregate capacity remains enforced for journal restoration.
async function exportDocumentArchiveVolumes({password,maxRows}={}){
 const archive=await readDocumentArchive(),packed=await encodePracticeArchiveVolumes(archive.records,registerId,{maxRows}),files=[];
 for(const f of packed.files)files.push({name:f.name,text:await encryptBackupText(f.text,password)});
 return {...packed,files}
}
async function verifyDocumentArchiveVolumes(texts,{password}={}){
 const packed=await readDocumentVolumeFiles(texts,password);
 const incoming=packed.volumes.flatMap(v=>v.records),current=await readDocumentArchive();
 if(!equal(incoming,current.records))throw error("Document volume set differs from current archive; export again");
 return {identical:true,count:packed.count,volumes:packed.volumes.length,setId:packed.setId}
}
async function previewDocumentArchiveVolumes(texts,{password}={}){
 documentRestorePlan=null;const rev=++documentRestoreRevision;
 const packed=await readDocumentVolumeFiles(texts,password),incoming=practiceLongStorageArchiveShape({version:1,registerId,records:packed.volumes.flatMap(v=>v.records)},registerId);
 if(rev!==documentRestoreRevision)throw error("Document preview superseded");
 const plan=await transact("readonly",(c,s)=>archiveRead(c,old=>verifyArchive(c,incoming,()=>archiveHeader(c,(header,legacy)=>{const result=mergeDocumentStorage(c,header,old,incoming);c.done({old,result})}))));
 if(rev!==documentRestoreRevision)throw error("Document preview superseded");const token=crypto.randomUUID();documentRestorePlan={token,...plan};
 return {token,added:plan.result.added,duplicates:plan.result.duplicates,total:plan.result.value.records.length,volumes:packed.volumes.length}
}
let documentRestorePlan=null,documentRestoreRevision=0;
async function previewDocumentArchive(text,{password}={}){
 documentRestorePlan=null;const rev=++documentRestoreRevision,incoming=await decodePracticeArchive(await decryptBackupText(text,password),registerId);
 const plan=await transact("readonly",(c,s)=>archiveRead(c,old=>verifyArchive(c,incoming,()=>archiveHeader(c,(header,legacy)=>{const result=mergeDocumentStorage(c,header,old,incoming);c.done({old,result})}))));
 if(rev!==documentRestoreRevision)throw error("Document preview superseded");const token=crypto.randomUUID();documentRestorePlan={token,...plan};return {token,added:plan.result.added,duplicates:plan.result.duplicates,total:plan.result.value.records.length};
}
function restoreDocumentArchive(token,confirmation){if(confirmation!=="practice-document-archive-verified"||!documentRestorePlan||documentRestorePlan.token!==token)throw error("Document archive preview and confirmation required");const {old,result}=documentRestorePlan;documentRestorePlan=null;return transact("readwrite",(c,s)=>{if(s.pending)throw error("Pending cash operation");cashRead(c,book=>{if(book.pending)throw error("Pending cash movement");archiveRead(c,current=>{if(!equal(current,old))throw error("Archive changed after preview; preview again");verifyArchive(c,result.value,()=>{const done=()=>c.done({added:result.added,duplicates:result.duplicates,total:result.value.records.length});if(result.added)archiveWrite(c,current,result.value,done);else done()})})})})}

function migrateTaxCatalog(expectedRevision,priceBasis,confirmation){if(!experimentalTax)throw error("Expanded tax test journal only");return transact("readwrite",(c,s)=>{if(s.pending)throw error("Pending cash operation");cashRead(c,book=>{if(book.pending)throw error("Cash movement pending");catalogRead(c,v=>{if(v.revision!==expectedRevision)throw error("Catalog changed; reload before saving");const next=promoteTaxCatalog(v,priceBasis,confirmation);activeCapRead(c,s,cap=>{ensureBudget(s,cap,next,book,byteBudget);c.cat.put(next,"master");c.done(next)})})})})}
function saveIssuerProfile(expectedRevision,profile,confirmation){
 if(!experimentalTax)throw error("Expanded tax test journal only");
 return transact("readwrite",(c,s)=>{if(s.pending)throw error("Pending cash operation");cashRead(c,book=>{if(book.pending)throw error("Cash movement pending");catalogRead(c,v=>{if(v.revision!==expectedRevision)throw error("Catalog changed; reload before saving");const next=appendCatalogIssuer(v,profile,confirmation),date=next.issuerHistory.at(-1).effectiveFrom;
 if(book.days.at(-1)?.date>=date||c.roll&&date<c.roll.firstAllowedDate)throw error("Issuer change must precede future business days");
 c.request(c.e.index("businessDate").openCursor(null,"prev"),last=>{if(last&&last.value.event.businessDate>=date)throw error("Issuer change cannot be retroactive");activeCapRead(c,s,cap=>{ensureBudget(s,cap,next,book,byteBudget);c.cat.put(next,"master");c.done(next)})})
 })})})
}
function saveCatalog(expectedRevision,input){return transact("readwrite",(c,s)=>{if(s.pending!==null)throw error("Pending cash operation; catalog change stopped");cashRead(c,book=>{if(book.pending)throw error("Cash movement pending; catalog change stopped");catalogRead(c,v=>{if(v.revision!==expectedRevision)throw error("Catalog changed; reload before saving");const next=updateCatalog(v,input);activeCapRead(c,s,cap=>{ensureBudget(s,cap,next,book,byteBudget);c.cat.put(next,"master");c.done(next)})})})})}
function fullSnapshot(c,s,fn){snapshot(c,s,journal=>capRead(c,s,cap=>{if(!equal(cap,measureCapacity(journal.entries,journal.abandoned)))throw error("Journal byte accounting mismatch");catalogRead(c,catalog=>cashRead(c,cashbook=>fn(validateFull({version:2,journal,catalog,cashbook}))))})) }
function readFull(){return transact("readonly",(c,s)=>fullSnapshot(c,s,c.done))}
function headRead(c,s,fn){c.request(c.s.get(PERIOD_HEAD),v=>fn(checkedHead(v,s)))}
function readPeriodHead(){return transact("readonly",(c,s)=>headRead(c,s,c.done))}
let periodPreview=null,periodRevision=0;
function transitionSnapshot(c,s,fn){if(c.roll){archivedFull(c,s,archived=>activeFull(c,s,active=>fn({archived,active})));return}fullSnapshot(c,s,fn)}
async function sealCurrentPeriod(texts,{password}={}){if(!experimentalRollover)throw error("Experimental rollover only");const {archived,active}=await transact("readonly",(c,s)=>archivedFull(c,s,archived=>activeFull(c,s,active=>c.done({archived,active}))));return sealActivePeriod(texts,active,{password,archived})}
async function previewPeriodBoundary(texts,{password}={}){periodPreview=null;const revision=++periodRevision,{snapshot,prior}=await transact("readonly",(c,s)=>headRead(c,s,prior=>transitionSnapshot(c,s,snapshot=>c.done({snapshot,prior}))));const result=snapshot.active?await previewRollingTransition(texts,snapshot.active,snapshot.archived,{password,prior:headRef(prior)}):await previewPeriodTransition(texts,snapshot,{password,prior:headRef(prior)});const token=crypto.randomUUID();if(revision!==periodRevision)throw error("Period preview superseded");periodPreview={token,snapshot,prior,result};return {...result,token,alreadyRecorded:!!prior&&prior.lastHash===result.lastHash}}
function recordPeriodBoundary(token,confirmation){if(confirmation!=="period-boundary-verified"||!periodPreview||periodPreview.token!==token)throw error("Period boundary preview and explicit confirmation required");const {snapshot,prior,result}=periodPreview;periodPreview=null;return transact("readwrite",(c,s)=>headRead(c,s,old=>{if(!equal(old,prior))throw error("Period head changed after preview; preview again");fullSnapshot(c,s,current=>{if(!equal(current,snapshot))throw error("Register changed after period preview; preview again");if(old&&old.lastHash===result.lastHash){c.done(old);return}if(old&&result.number<=old.number)throw error("Cannot roll back period head");const next=checkedHead({version:1,registerId,number:result.number,lastHash:result.lastHash,nextSequence:result.nextSequence,firstAllowedDate:result.firstAllowedDate,recordedAt:new Date().toISOString()},s);c.s.put(next,PERIOD_HEAD);c.done(next)})}))}

function activateNextPeriod(token,confirmation){if(!experimentalRollover||confirmation!=="experimental-rollover-verified"||!periodPreview||periodPreview.token!==token)throw error("Experimental rollover preview and explicit confirmation required");const {snapshot,prior,result}=periodPreview;periodPreview=null;return transact("readwrite",(c,s)=>{headRead(c,s,old=>{if(!equal(old,prior))throw error("Period head changed after preview; preview again");if(c.roll&&(!old||result.number!==old.number+1))throw error("Additional period must extend current head");transitionSnapshot(c,s,current=>{if(!equal(current,snapshot))throw error("Register changed after period preview; preview again");capRead(c,s,cap=>{const live=c.roll?current.active:current,previous=c.roll?.archivedCashbook,archivedCashbook=previous?{version:1,registerId,days:[...previous.days,...live.cashbook.days],pending:null,abandoned:[...previous.abandoned,...live.cashbook.abandoned].sort()}:live.cashbook;const next=checkedHead({version:1,registerId,number:result.number,lastHash:result.lastHash,nextSequence:result.nextSequence,firstAllowedDate:result.firstAllowedDate,recordedAt:new Date().toISOString()},s),roll=checkedRoll({version:1,registerId,firstSequence:s.nextSequence,firstAllowedDate:next.firstAllowedDate,number:next.number,lastHash:next.lastHash,base:cap,archivedCashbook,archivedCatalog:live.catalog},s);const book=emptyCashBook(registerId);ensureBudget(s,activeCapacity(cap,roll),live.catalog,book,byteBudget);c.s.put(next,PERIOD_HEAD);c.s.put(roll,ROLL);c.cash.put(book,"book");c.done({number:roll.number,nextSequence:s.nextSequence,firstAllowedDate:roll.firstAllowedDate,archivedEntries:cap.entries})})})})})}
function readRolloverArchive(){return transact("readonly",(c,s)=>{if(!c.roll)throw error("No archived rolling period");c.done({firstSequence:1,nextSequence:c.roll.firstSequence,number:c.roll.number,lastHash:c.roll.lastHash,cashbook:validateCashBook(c.roll.archivedCashbook,registerId,null,{historical:true}),catalog:checkedCatalog(c.roll.archivedCatalog)})})}
// Only the isolated rolling journal exposes these APIs. Export reads both sides in
// one consistent transaction; restore is atomic and restricted to a pristine DB.
function archivedFull(c,s,fn){const roll=c.roll;if(!roll)throw error("No archived rolling period");const bound=IDBKeyRange.upperBound(roll.firstSequence,true);c.request(c.e.index("sequence").getAll(bound),entries=>c.request(c.a.getAll(),rows=>{const abandoned=rows.filter(x=>x.event?.businessDate<roll.firstAllowedDate).sort((a,b)=>a.id.localeCompare(b.id));if(!equal(roll.base,measureCapacity(entries,abandoned)))throw error("Archived capacity mismatch");checkPartialImport({entries,abandoned,pending:null});fn({version:2,journal:{version:1,registerId,nextSequence:roll.firstSequence,pending:null,entries,abandoned},catalog:checkedCatalog(roll.archivedCatalog),cashbook:validateCashBook(roll.archivedCashbook,registerId,entries,{historical:true})})}))}
async function exportRollingBackup(texts,{periodPassword,password}={}){if(!experimentalRollover)throw error("Experimental rollover only");const {active,archived}=await transact("readonly",(c,s)=>archivedFull(c,s,archived=>activeFull(c,s,active=>c.done({active,archived}))));return encodeActivePeriod(texts,active,{periodPassword,password,archived})}
let rollingPreview=null,rollingRevision=0;
function requireEmptyRolling(c,s,fn){if(c.roll||s.nextSequence!==1||s.pending)throw error("Rolling restore requires empty journal");headRead(c,s,h=>{if(h)throw error("Rolling restore requires no period head");fullSnapshot(c,s,v=>{if(v.journal.entries.length||v.journal.abandoned.length||v.catalog.revision!==0||v.catalog.categories.length||v.catalog.products.length||v.cashbook.days.length||v.cashbook.pending||v.cashbook.abandoned.length)throw error("Rolling restore requires pristine register");fn()})})}
function rollingRestoreBudget(active){const j=active.journal,s={version:1,registerId,nextSequence:j.nextSequence,pending:j.pending},cap=measureCapacity(j.entries,j.abandoned),b=active.cashbook,cat=active.catalog;if(j.registerId!==registerId||cap.entries>entryBudget||j.pending&&(cap.entries>=entryBudget||cap.abandoned>=BACKUP_LIMITS.abandoned))throw error("Rolling restore register or capacity mismatch");ensureBudget(s,cap,cat,b,byteBudget);if(j.pending)prospective(s,cap,j.pending,cat,b,byteBudget);if(b.pending){ensureBudget(s,cap,cat,finishMovement(b,b.pending.id,"cash-movement-verified"),byteBudget);ensureBudget(s,cap,cat,finishMovement(b,b.pending.id,"no-cash-moved"),byteBudget)}return {s,cap}}
async function previewRollingRestore(texts,text,{periodPassword,password}={}){if(!experimentalRollover)throw error("Experimental rollover only");rollingPreview=null;const rev=++rollingRevision,next=await decodeActivePeriod(texts,text,{periodPassword,password});checkPartialImport(next.archived.journal);checkPartialImport(next.active.journal);checkedCatalog(next.archived.catalog);checkedCatalog(next.active.catalog);rollingRestoreBudget(next.active);await transact("readonly",(c,s)=>requireEmptyRolling(c,s,()=>c.done(true)));const token=crypto.randomUUID();if(rev!==rollingRevision)throw error("Rolling restore preview superseded");rollingPreview={token,next};return {token,archivedEntries:next.archived.journal.entries.length,activeEntries:next.active.journal.entries.length,nextSequence:next.active.journal.nextSequence,pendingId:next.active.journal.pending?.id??null,cashPendingId:next.active.cashbook.pending?.id??null}}
function applyRollingRestore(c,next){const {archived,active}=next,{s:nextState,cap}=rollingRestoreBudget(active),base=measureCapacity(archived.journal.entries,archived.journal.abandoned),h=active.head,head=checkedHead({version:1,registerId,number:h.number,lastHash:h.lastHash,nextSequence:h.firstSequence,firstAllowedDate:h.firstAllowedDate,recordedAt:new Date().toISOString()},nextState),roll=checkedRoll({version:1,registerId,number:h.number,lastHash:h.lastHash,firstSequence:h.firstSequence,firstAllowedDate:h.firstAllowedDate,base,archivedCashbook:archived.cashbook,archivedCatalog:archived.catalog},nextState);for(const row of [...archived.journal.entries,...active.journal.entries])c.e.add(row);for(const row of [...archived.journal.abandoned,...active.journal.abandoned])c.a.add(row);const total={version:1};for(const k of ["entries","abandoned","entryBytes","abandonedBytes"])total[k]=base[k]+cap[k];c.s.put(capacity(total,nextState),CAPACITY);c.s.put(nextState,STATE);c.s.add(head,PERIOD_HEAD);c.s.add(roll,ROLL);c.cat.put(active.catalog,"master");c.cash.put(active.cashbook,"book");return {nextSequence:nextState.nextSequence,archivedEntries:base.entries,activeEntries:cap.entries}}
function restoreRollingBackup(token,confirmation){if(!experimentalRollover||confirmation!=="rolling-restore-verified"||!rollingPreview||rollingPreview.token!==token)throw error("Rolling restore preview and explicit confirmation required");const {next}=rollingPreview;rollingPreview=null;return transact("readwrite",(c,s)=>requireEmptyRolling(c,s,()=>c.done(applyRollingRestore(c,next))))}
function rollingCombinedRead(c,s,fn){
 if(!experimentalTax||!experimentalRollover||!c.roll)throw error("Combined rolling backup requires tax journal after period rollover");
 archivedFull(c,s,archived=>activeFull(c,s,active=>archiveRead(c,archive=>{checkCombinedDocuments({journal:{entries:[...archived.journal.entries,...active.journal.entries]},catalog:active.catalog},archive,registerId);fn({archived,active,archive})})));
}
async function exportRollingCombinedPracticeBackup(texts,{periodPassword,password}={}){
 const {archived,active,archive}=await transact("readonly",(c,s)=>rollingCombinedRead(c,s,c.done));
 const activeFile=JSON.parse(await encodeActivePeriod(texts,active,{periodPassword,archived})),documents=JSON.parse(await encodePracticeArchive(archive,registerId));
 return encryptBackupText(JSON.stringify({format:"ogb-pos-practice-rolling-combined",version:1,active:activeFile,documents}),password);
}
async function verifyRollingCombinedPracticeBackup(texts,text,opts={}){
 const {next,archive}=await decodeRollingCombinedPracticeBackup(texts,text,registerId,opts);
 const current=await transact("readonly",(c,s)=>rollingCombinedRead(c,s,c.done));
 if(!equal(current.archived,next.archived)||!equal(current.active,next.active)||!equal(current.archive,archive))throw error("Saved combined backup differs from current transactions or documents");
 return {archivedEntries:next.archived.journal.entries.length,activeEntries:next.active.journal.entries.length,documents:archive.records.length};
}
let rollingCombinedPreview=null,rollingCombinedRevision=0;
function requireEmptyCombinedRolling(c,s,fn){requireEmptyRolling(c,s,()=>archiveRead(c,archive=>{if(archive.records.length)throw error("Combined rolling restore requires empty document archive");fn()}))}
async function previewRollingCombinedPracticeRestore(texts,text,opts={}){
 if(!experimentalTax||!experimentalRollover)throw error("Combined rolling restore requires isolated tax journal");
 rollingCombinedPreview=null;const rev=++rollingCombinedRevision,{next,archive}=await decodeRollingCombinedPracticeBackup(texts,text,registerId,opts);
 checkPartialImport(next.archived.journal);checkPartialImport(next.active.journal);checkedCatalog(next.archived.catalog);checkedCatalog(next.active.catalog);rollingRestoreBudget(next.active);
 await transact("readonly",(c,s)=>requireEmptyCombinedRolling(c,s,()=>c.done(true)));
 if(rev!==rollingCombinedRevision)throw error("Combined rolling preview superseded");const token=crypto.randomUUID();rollingCombinedPreview={token,next,archive};
 return {token,archivedEntries:next.archived.journal.entries.length,activeEntries:next.active.journal.entries.length,nextSequence:next.active.journal.nextSequence,documents:archive.records.length,pendingId:next.active.journal.pending?.id??null,cashPendingId:next.active.cashbook.pending?.id??null};
}
function restoreRollingCombinedPracticeBackup(token,confirmation){
 if(!experimentalTax||!experimentalRollover||confirmation!=="practice-rolling-combined-restore-verified"||!rollingCombinedPreview||rollingCombinedPreview.token!==token)throw error("Combined rolling preview and confirmation required");
 const {next,archive}=rollingCombinedPreview;rollingCombinedPreview=null;
 return transact("readwrite",(c,s)=>requireEmptyCombinedRolling(c,s,()=>{const result=applyRollingRestore(c,next);const done=()=>c.done({...result,documents:archive.records.length});if(archive.records.length)archiveWrite(c,docEmpty(),archive,done);else done()}));
}
// Full separated backup: all components originate from one verified database
// snapshot. The manifest binds the exact active file and document set, plus
// the historical row placement. Receipt evidence is deliberately not restored.
function separatedRead(c,s,fn){
 if(!experimentalTax||!experimentalRollover||!c.roll)throw error("Separated practice backup requires activated rolling tax journal");
 activatedDocumentHead(c,s,head=>archivedFull(c,s,archived=>activeFull(c,s,active=>archiveRead(c,(archive,layout)=>{
  checkCombinedDocuments({journal:{entries:[...archived.journal.entries,...active.journal.entries]},catalog:active.catalog},archive,registerId,{expanded:true});
  separatedLayout(archive,layout.historicalIds,head.nextSequence,layout.periodPartitioned);
  fn({archived,active,archive,historicalIds:layout.historicalIds,periodPartitioned:layout.periodPartitioned,periodPlacements:layout.periodPlacements})
 }))))
}
async function exportRollingSeparatedPracticeBackup(periodTexts,{periodPassword,password,maxRows}={}){
 const current=await transact("readonly",(c,s)=>separatedRead(c,s,c.done));
 const activeText=await encodeActivePeriod(periodTexts,current.active,{periodPassword,password,archived:current.archived});
 const packed=await encodePracticeArchiveVolumes(current.archive.records,registerId,{maxRows}),files=[];
 for(const f of packed.files)files.push({name:f.name,text:await encryptBackupText(f.text,password)});
 const payload={registerId,activeChecksum:await documentFileDigest(activeText),documentSetId:packed.setId,documentCount:packed.count,documentChecksum:await documentFileDigest(JSON.stringify(current.archive)),historicalIds:current.historicalIds};
 if(current.periodPartitioned){
  const placements=await sealedDocumentPlacements(periodTexts,periodPassword,current.active,current.archive,current.historicalIds);
  if(!equal(placements,current.periodPlacements))throw error("Historical document placement differs from verified chain");
  payload.periodPlacementChecksum=await documentFileDigest(JSON.stringify(placements))
 }
 const plain=JSON.stringify({format:"ogb-pos-practice-rolling-separated",version:current.periodPartitioned?2:1,payload,checksum:await documentFileDigest(JSON.stringify(payload))});
 if(encoder.encode(plain).length>SEPARATED_CONTROL_MAX)throw error("Separated backup control size limit");
 return {controlText:await encryptBackupText(plain,password),activeText,files,documents:packed.count,historical:payload.historicalIds.length,unfiled:packed.count-payload.historicalIds.length,periodPartitioned:current.periodPartitioned}
}
async function verifyRollingSeparatedPracticeBackup(periodTexts,controlText,activeText,documentTexts,opts={}){
 const v=await decodeRollingSeparatedPracticeBackup(periodTexts,controlText,activeText,documentTexts,opts);
 const current=await transact("readonly",(c,s)=>separatedRead(c,s,c.done));
 if(!equal(current.archived,v.next.archived)||!equal(current.active,v.next.active)||!equal(current.archive,v.archive)||!equal(current.historicalIds,v.historicalIds)||current.periodPartitioned!==v.periodPartitioned||!equal(current.periodPlacements,v.periodPlacements))throw error("Separated backup differs from current register or document placement");
 return {...separatedCounts(v),identical:true}
}
let separatedPreview=null,separatedRevision=0;
async function previewRollingSeparatedPracticeRestore(periodTexts,controlText,activeText,documentTexts,opts={}){
 if(!experimentalTax||!experimentalRollover)throw error("Separated practice restore requires isolated rolling tax journal");
 separatedPreview=null;const rev=++separatedRevision,v=await decodeRollingSeparatedPracticeBackup(periodTexts,controlText,activeText,documentTexts,opts);
 checkPartialImport(v.next.archived.journal);checkPartialImport(v.next.active.journal);checkedCatalog(v.next.archived.catalog);checkedCatalog(v.next.active.catalog);rollingRestoreBudget(v.next.active);
 await transact("readonly",(c,s)=>requireEmptyCombinedRolling(c,s,()=>c.done(true)));
 if(rev!==separatedRevision)throw error("Separated restore preview superseded");
 const token=crypto.randomUUID();separatedPreview={token,...v};return {token,...separatedCounts(v)}
}
function restoreRollingSeparatedPracticeBackup(token,confirmation){
 if(!experimentalTax||!experimentalRollover||confirmation!=="practice-rolling-separated-restore-verified"||!separatedPreview||separatedPreview.token!==token)throw error("Separated restore preview and explicit confirmation required");
 const v=separatedPreview;separatedPreview=null;
 return transact("readwrite",(c,s)=>requireEmptyCombinedRolling(c,s,()=>{
  const {historic,header}=separatedLayout(v.archive,v.historicalIds,v.next.active.journal.firstSequence,v.periodPartitioned),placements=new Map(v.periodPlacements.map(x=>[x.id,x])),result=applyRollingRestore(c,v.next);
  for(const [i,record] of v.archive.records.entries()){
   const position=i+1,row={position,record};
   if(v.periodPartitioned&&historic.has(record.id)){
    const placement=placements.get(record.id);if(!placement)throw error("Historical placement missing");
    const {id:recordId,...locator}=placement;
    c.s.add(checkedPeriodLocator(locator,record),historicalKey(recordId));c.s.add(row,periodRowKey(locator.number,recordId))
   }else c.s.add(row,historic.has(record.id)?historicalKey(record.id):docKey(record.id));
   c.s.add(docIndex(record,position),indexKey(position))
  }
  c.s.put(header,DOCUMENT_ARCHIVE);c.done({...result,...separatedCounts(v)})
 }))
}
async function exportFullBackup({password}={}){return encodeFull(await readFull(),password)}
let fullPreview=null,fullRevision=0;
async function previewFullRestore(text,{password}={}){fullPreview=null;const rev=++fullRevision,next=await decodeFull(text,password);checkPartialImport(next.journal);checkedCatalog(next.catalog);const old=await readFull(),plan=planFull(old,next),token=crypto.randomUUID();if(rev!==fullRevision)throw error("Full restore preview superseded");fullPreview={token,old,next};return {token,...plan,registerId,pendingId:next.journal.pending?.id??null}}
function applyFullRestore(c,current,next){const plan=planFull(current,next),journal=next.journal,nextState={version:1,registerId,nextSequence:journal.nextSequence,pending:journal.pending},cap=measureCapacity(journal.entries,journal.abandoned);ensureBudget(nextState,cap,next.catalog,next.cashbook,byteBudget);if(journal.pending)prospective(nextState,cap,journal.pending,next.catalog,next.cashbook,byteBudget);if(plan.journal.kind!=="identical"){const ids=new Set(current.journal.abandoned.map(r=>r.id));for(const row of journal.entries.slice(current.journal.entries.length))c.e.add(row);for(const row of journal.abandoned)if(!ids.has(row.id))c.a.add(row);c.s.put(cap,CAPACITY);c.s.put(nextState,STATE)}if(plan.catalog!=="identical")c.cat.put(next.catalog,"master");if(plan.cashbook!=="identical")c.cash.put(next.cashbook,"book");return plan}
function restoreFullBackup(token,confirmation){if(confirmation!=="restore-full-verified"||!fullPreview||fullPreview.token!==token)throw error("Full restore preview and explicit confirmation required");const {old,next}=fullPreview;fullPreview=null;return transact("readwrite",(c,s)=>fullSnapshot(c,s,current=>{if(!equal(old,current))throw error("Register changed after preview; preview again");c.done(applyFullRestore(c,current,next))}))}
// Combined practice backup for an unrolled journal. Both datasets are captured in
// one read transaction and restored in one strict write transaction.
function combinedDocumentCheck(full,archive){return checkCombinedDocuments(full,archive,registerId)}
function combinedRead(c,s,fn){if(!experimentalTax||c.roll)throw error("Combined practice backup requires tax journal before period rollover");fullSnapshot(c,s,full=>archiveRead(c,archive=>{combinedDocumentCheck(full,archive);fn({full,archive})}))}
async function exportCombinedPracticeBackup({password}={}){
 const {full,archive}=await transact("readonly",(c,s)=>combinedRead(c,s,c.done));
 const journal=JSON.parse(await encodeFull(full)),documents=JSON.parse(await encodePracticeArchive(archive,registerId));
 return encryptBackupText(JSON.stringify({format:"ogb-pos-practice-combined",version:1,journal,documents}),password)
}
let combinedPreview=null,combinedRevision=0;
async function previewCombinedPracticeRestore(text,{password}={}){
 combinedPreview=null;const revision=++combinedRevision,{full:next,archive}=await decodeCombinedPracticeBackup(text,registerId,password);checkPartialImport(next.journal);checkedCatalog(next.catalog);
 const preview=await transact("readonly",(c,s)=>combinedRead(c,s,old=>{const plan=planFull(old.full,next),merged=mergePracticeArchive(old.archive,archive,registerId);combinedDocumentCheck(next,merged.value);c.done({old,next,merged,plan})}));
 if(revision!==combinedRevision)throw error("Combined restore preview superseded");const token=crypto.randomUUID();combinedPreview={token,...preview};return {token,transactions:next.journal.entries.length,added:preview.merged.added,duplicates:preview.merged.duplicates,documents:preview.merged.value.records.length,pendingId:next.journal.pending?.id??null};
}
function restoreCombinedPracticeBackup(token,confirmation){
 if(confirmation!=="practice-combined-restore-verified"||!combinedPreview||combinedPreview.token!==token)throw error("Combined preview and confirmation required");
 const {old,next,merged}=combinedPreview;combinedPreview=null;
 return transact("readwrite",(c,s)=>combinedRead(c,s,current=>{if(!equal(current,old))throw error("Register or documents changed after preview");combinedDocumentCheck(next,merged.value);const plan=applyFullRestore(c,current.full,next);const done=()=>c.done({plan,added:merged.added,duplicates:merged.duplicates,documents:merged.value.records.length});if(merged.added)archiveWrite(c,current.archive,merged.value,done);else done()}));
}
function dayEntries(c,date,fn){const rows=[];const req=c.e.index("businessDate").openCursor(IDBKeyRange.only(date));c.request(req,cur=>{if(!cur){fn(rows);return}stored(c,registerId,cur.value,x=>{if(x.event.businessDate!==date)throw error("Business date mismatch");rows.push(x);cur.continue()})})}
// Fast path for routine screen refresh. Full journal validation remains on backup/close.
function readCash(){return transact("readonly",(c,s)=>cashRead(c,book=>{const d=book.days.at(-1);if(!d){c.done({book,totals:null});return}dayEntries(c,d.date,entries=>{const totals=dailyTotals(d.date,d.opening,d.movements,entries);if(d.close&&!equal(totals,d.close.totals))throw error("Closed day transaction totals mismatch");c.done({book,totals})})}))}
function readCapacity(){return transact("readonly",(c,s)=>activeCapRead(c,s,cap=>catalogRead(c,cat=>cashRead(c,book=>c.done({entries:cap.entries,abandoned:cap.abandoned,bytes:payloadBytes(s,cap,cat,book)+1024,byteLimit:byteBudget,entryLimit:entryBudget})))))}
function auditJournal(){return readReportingSnapshot().then(validateReportingSnapshot).then(v=>({entries:v.journal.entries.length,abandoned:v.journal.abandoned.length,closedDays:v.cashbook.days.filter(d=>d.close).length}))}
function mutateCash(fn){return transact("readwrite",(c,s)=>{if(s.pending!==null)throw error("Sale or refund pending; reconcile first");activeSnapshot(c,s,ss=>cashRead(c,book=>{headRead(c,s,head=>{const next=fn(validateCashBook(book,registerId,ss.entries),ss.entries,head,c.roll);activeCapRead(c,s,cap=>catalogRead(c,cat=>{ensureBudget(s,cap,cat,next,byteBudget);if(next.pending){ensureBudget(s,cap,cat,finishMovement(next,next.pending.id,"cash-movement-verified"),byteBudget);ensureBudget(s,cap,cat,finishMovement(next,next.pending.id,"no-cash-moved"),byteBudget)}c.cash.put(next,"book");c.done(next)}))})}))})}
function openDay(date,opening,confirmation){if(confirmation!=="opening-cash-verified")throw error("Explicit opening confirmation required");return mutateCash((b,entries,head)=>{if(head&&date<head.firstAllowedDate)throw error("Business date belongs to a confirmed period");return openCashDay(b,date,opening,new Date().toISOString(),entries)})}
function prepareCashMovement(input){return mutateCash((b,entries,head,roll)=>{if(roll&&(roll.archivedCashbook.abandoned.includes(input.id)||roll.archivedCashbook.days.some(d=>d.movements.some(m=>m.id===input.id))))throw error("Cash movement ID used in archived period");return prepareMovement(b,input)})}
function confirmCashMovement(key,confirmation){return mutateCash(b=>finishMovement(b,key,confirmation))}
function closeDay(date,actual,expected,confirmation){if(confirmation!=="closing-cash-verified")throw error("Explicit closing confirmation required");return mutateCash((b,entries)=>{const d=b.days.at(-1);if(!d||d.date!==date||!equal(dailyTotals(date,d.opening,d.movements,entries),expected))throw error("Cash totals changed; recount and refresh");return closeCashDay(b,date,actual,new Date().toISOString(),entries)})}
// Exclude legacy backup/restore and rollover APIs: they do not include issuance records.
if(experimentalIssuance)return Object.freeze({registerId,readCatalog,migrateTaxCatalog,saveIssuerProfile,prepareTaxSale,prepareSale,prepareReversal,preparePartialReversal,confirmCash,abandon,recover,getEntry,listEntries,getTransactionDetail,readCash,openDay,closeDay,readIssuanceCashOperation,readIssuanceLedger,previewIssuanceCommand,commitIssuanceCommand,exportIssuanceSimulationBackup,verifyIssuanceSimulationBackup,previewIssuanceSimulationRestore,restoreIssuanceSimulationBackup,exportIssuancePeriods,verifyIssuancePeriods,previewIssuancePeriodsRestore,searchIssuanceDocuments,getIssuanceDocumentHistory,readIssuanceTransferSnapshot,readIssuanceBackupFingerprint,readIssuanceStorage,readIssuanceDashboard,previewIssuanceStorageMigration,migrateIssuanceStorage,close:()=>{issuanceMigrationPlan=null;issuanceMigrationRevision++;issuancePreview=null;issuanceRevision++;issuanceRestorePlan=null;issuanceRestoreRevision++;db.close()}});
return Object.freeze({readReportingSnapshot,sealCurrentPeriod,exportRollingBackup,previewRollingRestore,restoreRollingBackup,activateNextPeriod,readActiveSnapshot,readRolloverArchive,readPeriodHead,previewPeriodBoundary,recordPeriodBoundary,readCapacity,auditJournal,readCash,openDay,prepareCashMovement,confirmCashMovement,closeDay,registerId,prepareSale,prepareTaxSale,prepareReversal,preparePartialReversal,confirmCash,abandon,recover,getEntry,listEntries,searchEntries,getTransactionDetail,readSnapshot,exportBackup,previewRestore,restoreBackup,readCatalog,saveCatalog,migrateTaxCatalog,saveIssuerProfile,readDocumentArchive,searchDocumentArchive,getDocumentRecord,saveDocumentRecord,exportDocumentArchive,exportDocumentArchiveParts,exportDocumentArchiveVolumes,verifyDocumentArchiveVolumes,previewDocumentArchiveVolumes,listDocumentPeriods,listDocumentPeriodStorage,previewDocumentPeriodStorageMigration,migrateDocumentPeriodStorage,exportDocumentPeriod,verifyDocumentPeriod,exportDocumentPeriodVolumes,verifyDocumentPeriodVolumes,listDocumentPeriodReceipts,previewDocumentPeriodReceipt,previewDocumentPeriodVolumeReceipt,recordDocumentPeriodReceipt,relocateDocumentPeriod,readDocumentStorageLayout,readDocumentCapacitySummary,previewDocumentArchive,previewDocumentArchiveParts,restoreDocumentArchive,exportCombinedPracticeBackup,previewCombinedPracticeRestore,restoreCombinedPracticeBackup,exportRollingCombinedPracticeBackup,verifyRollingCombinedPracticeBackup,previewRollingCombinedPracticeRestore,restoreRollingCombinedPracticeBackup,exportRollingSeparatedPracticeBackup,verifyRollingSeparatedPracticeBackup,previewRollingSeparatedPracticeRestore,restoreRollingSeparatedPracticeBackup,readFull,exportFullBackup,previewFullRestore,restoreFullBackup,close:()=>{restorePreview=null;previewRevision++;fullPreview=null;fullRevision++;periodPreview=null;periodRevision++;rollingPreview=null;rollingRevision++;documentRestorePlan=null;documentRestoreRevision++;documentPeriodReceiptPlan=null;documentPeriodReceiptRevision++;combinedPreview=null;combinedRevision++;rollingCombinedPreview=null;rollingCombinedRevision++;separatedPreview=null;separatedRevision++;periodStoragePlan=null;periodStorageRevision++;db.close()}})
}
