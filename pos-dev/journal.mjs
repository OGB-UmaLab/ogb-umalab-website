// Development-only transactional journal. Do not deploy for actual sales.
// One register, one pending cash operation, no remote or card/QR payment.
import {makeCashSale,validateSale,makeCashReversal} from "./core.mjs";
import {BACKUP_LIMITS,validateSnapshot,planRestore} from "./backup.mjs";
import {encodePortableBackup,decodePortableBackup} from "./backup-crypto.mjs";
const STORES=["state","events","abandoned"],STATE="register",UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const error=m=>new Error(m);
function id(v){if(typeof v!=="string"||!UUID.test(v))throw error("Invalid ID");return v}
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function exact(v,keys){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw error("Invalid journal fields")}
function validateReversal(v,original){exact(v,["version","kind","id","registerId","businessDate","createdAt","originalId","reason","refund","delta"]);const clean=makeCashReversal({id:v.id,registerId:v.registerId,businessDate:v.businessDate,createdAt:v.createdAt,reason:v.reason},original);if(v.version!==1||v.kind!=="reversal"||v.originalId!==clean.originalId||v.refund!==clean.refund||v.delta!==clean.delta)throw error("Reversal mismatch");return clean}
function state(v,registerId){exact(v,["version","registerId","nextSequence","pending"]);if(v.version!==1||v.registerId!==registerId||!Number.isSafeInteger(v.nextSequence)||v.nextSequence<1)throw error("Register state mismatch");if(v.pending!==null){if(!v.pending||!["sale","reversal"].includes(v.pending.kind)||v.pending.registerId!==registerId)throw error("Pending operation mismatch");id(v.pending.id)}return v}
function envelope(v,registerId){exact(v,["sequence","event"]);if(!Number.isSafeInteger(v.sequence)||v.sequence<1||v.event?.registerId!==registerId)throw error("Journal entry mismatch");id(v.event.id);return v}
function openDb(factory,name,registerId){return new Promise((resolve,reject)=>{let blocked=false;const req=factory.open(name,1);req.onblocked=()=>{blocked=true;reject(error("Database upgrade blocked; close other tabs"))};req.onupgradeneeded=()=>{const db=req.result;db.createObjectStore("state");const events=db.createObjectStore("events",{keyPath:"event.id"});events.createIndex("sequence","sequence",{unique:true});events.createIndex("original","event.originalId",{unique:true});db.createObjectStore("abandoned",{keyPath:"id"});req.transaction.objectStore("state").add({version:1,registerId,nextSequence:1,pending:null},STATE)};req.onerror=()=>reject(req.error||error("Database open failed"));req.onsuccess=()=>{const db=req.result;if(blocked){db.close();return}db.onversionchange=()=>db.close();resolve(db)}})}
// Request callbacks enqueue subsequent requests synchronously in the active transaction.
// No external awaits, crypto, timers or UI prompts inside a transaction.
function run(db,mode,work){return new Promise((resolve,reject)=>{let tx,answer,reason;try{tx=mode==="readwrite"?db.transaction(STORES,mode,{durability:"strict"}):db.transaction(STORES,mode)}catch(e){reject(e);return}const fail=e=>{reason=e instanceof Error?e:error(String(e));try{tx.abort()}catch{}};
tx.oncomplete=()=>reason?reject(reason):resolve(answer);
tx.onabort=()=>reject(reason||tx.error||error("Transaction aborted"));
tx.onerror=()=>{}; // default request-error abort remains enabled
if(mode==="readwrite"&&tx.durability!=="strict"){fail(error("Strict durability unsupported; cash operations disabled"));return}
const request=(req,fn)=>{req.onsuccess=()=>{try{fn(req.result)}catch(e){fail(e)}}};
try{work({s:tx.objectStore("state"),e:tx.objectStore("events"),a:tx.objectStore("abandoned"),request,done:v=>{answer=v},fail})}catch(e){fail(e)}})}
function stored(ctx,registerId,v,fn){const x=envelope(v,registerId),ev=x.event;if(ev.kind==="sale"){fn({sequence:x.sequence,event:validateSale(ev)});return}if(ev.kind!=="reversal")throw error("Unsupported journal event");id(ev.originalId);ctx.request(ctx.e.get(ev.originalId),original=>{const orig=envelope(original,registerId);if(orig.sequence>=x.sequence)throw error("Original sequence mismatch");fn({sequence:x.sequence,event:validateReversal(ev,validateSale(orig.event))})})}
function pending(ctx,registerId,v,fn){if(v===null){fn(null);return}if(v.kind==="sale"){fn(validateSale(v));return}if(v.kind!=="reversal")throw error("Unsupported pending event");id(v.originalId);ctx.request(ctx.e.get(v.originalId),orig=>{const e=envelope(orig,registerId);fn(validateReversal(v,validateSale(e.event)))})}
export async function openJournal({registerId,name="ogb-pos-development-v1",factory=globalThis.indexedDB}={}){
id(registerId);if(typeof name!=="string"||!/^ogb-pos-development-[a-z0-9-]{1,100}$/.test(name)||!factory)throw error("Development journal only");
const db=await openDb(factory,name,registerId);
const transact=(mode,fn)=>run(db,mode,c=>c.request(c.s.get(STATE),v=>fn(c,state(v,registerId))));
try{await transact("readwrite",(c,s)=>c.done(s.registerId))}catch(e){db.close();throw e}
function prepare(proposed){id(proposed.id);if(proposed.registerId!==registerId)throw error("Wrong register");return transact("readwrite",(c,s)=>{
const verified=ev=>{c.request(c.e.get(ev.id),old=>{if(old!==undefined){stored(c,registerId,old,x=>{if(!equal(x.event,ev))throw error("Transaction ID conflict");c.done({status:"committed",entry:x})});return}
c.request(c.a.get(ev.id),discarded=>{if(discarded!==undefined)throw error("Abandoned transaction ID cannot be reused");
pending(c,registerId,s.pending,p=>{if(p){if(!equal(p,ev))throw error("Another cash operation is pending; reconcile it first");c.done({status:"pending",event:p});return}
const save=()=>{c.s.put({...s,pending:ev},STATE);c.done({status:"pending",event:ev})};
if(ev.kind==="reversal"){c.request(c.e.index("original").get(ev.originalId),oldReversal=>{if(oldReversal!==undefined)throw error("Original sale already reversed");save()})}else save()})})})};
if(proposed.kind==="sale"){verified(validateSale(proposed));return}if(proposed.kind!=="reversal")throw error("Unsupported operation");c.request(c.e.get(id(proposed.originalId)),orig=>verified(validateReversal(proposed,validateSale(envelope(orig,registerId).event))))})}
function prepareSale(input){return prepare(makeCashSale(input))}
function prepareReversal(input,originalId){id(originalId);id(input?.id);if(input.registerId!==registerId)throw error("Wrong register");return transact("readonly",(c,s)=>c.request(c.e.get(originalId),orig=>c.done(makeCashReversal(input,validateSale(envelope(orig,registerId).event))))).then(prepare)}
function confirmCash(idValue,confirmation){id(idValue);if(confirmation!=="cash-exchange-verified")throw error("Explicit cash exchange confirmation required");return transact("readwrite",(c,s)=>{
c.request(c.e.get(idValue),existing=>{if(existing!==undefined){stored(c,registerId,existing,entry=>c.done({status:"committed",entry}));return}
pending(c,registerId,s.pending,ev=>{if(!ev||ev.id!==idValue)throw error("Pending transaction not found; reconcile first");
if(s.nextSequence>=Number.MAX_SAFE_INTEGER)throw error("Sequence limit exceeded");
c.request(c.a.get(idValue),abandoned=>{if(abandoned!==undefined)throw error("Abandoned transaction conflict");
const commit=()=>{const entry={sequence:s.nextSequence,event:ev};c.e.add(entry);c.s.put({...s,nextSequence:s.nextSequence+1,pending:null},STATE);c.done({status:"committed",entry})};
if(ev.kind==="reversal"){c.request(c.e.index("original").get(ev.originalId),existingReversal=>{if(existingReversal!==undefined)throw error("Original sale already reversed");commit()})}else commit()})})})})}
function abandon(idValue,confirmation){id(idValue);if(confirmation!=="no-cash-moved")throw error("Explicit confirmation that no cash moved required");return transact("readwrite",(c,s)=>{
c.request(c.e.get(idValue),existing=>{if(existing!==undefined)throw error("Committed operation cannot be abandoned");c.request(c.a.get(idValue),old=>{if(old!==undefined){c.done({status:"abandoned",id:idValue});return}pending(c,registerId,s.pending,ev=>{if(!ev||ev.id!==idValue)throw error("Pending transaction not found");c.a.add({id:idValue,event:ev,abandonedAt:new Date().toISOString(),reason:"no-cash-moved"});c.s.put({...s,pending:null},STATE);c.done({status:"abandoned",id:idValue})})})})})}
function recover(){return transact("readonly",(c,s)=>pending(c,registerId,s.pending,p=>c.done({registerId,nextSequence:s.nextSequence,pending:p,requiresCashReconciliation:p!==null})))}
function getEntry(idValue){id(idValue);return transact("readonly",(c,s)=>c.request(c.e.get(idValue),v=>{if(v===undefined){c.done(null);return}stored(c,registerId,v,c.done)}))}
function listEntries({after=0,limit=100}={}){if(!Number.isSafeInteger(after)||after<0||!Number.isInteger(limit)||limit<1||limit>1000)throw error("Invalid journal page");return transact("readonly",(c,s)=>{const out=[];const req=c.e.index("sequence").openCursor(IDBKeyRange.lowerBound(after,true));c.request(req,cur=>{if(!cur||out.length===limit){c.done(out);return}stored(c,registerId,cur.value,v=>{if(v.sequence!==after+out.length+1||v.sequence>=s.nextSequence)throw error("Journal sequence gap");out.push(v);if(out.length===limit)c.done(out);else cur.continue()})})})}
// A single read transaction gives a consistent snapshot of state and both journals.
function snapshot(c,s,fn){c.request(c.e.count(),n=>{if(n>BACKUP_LIMITS.events||n!==s.nextSequence-1)throw error("Journal sequence/count mismatch or backup limit");c.request(c.a.count(),aCount=>{if(aCount>BACKUP_LIMITS.abandoned)throw error("Abandoned backup limit");c.request(c.e.index("sequence").getAll(),entries=>c.request(c.a.getAll(),abandoned=>fn(validateSnapshot({version:1,registerId,nextSequence:s.nextSequence,pending:s.pending,entries,abandoned}))))})})}
function readSnapshot(){return transact("readonly",(c,s)=>snapshot(c,s,c.done))}
async function exportBackup({password}={}){return encodePortableBackup(await readSnapshot(),password)}
let restorePreview=null,previewRevision=0;
async function previewRestore(text,{password}={}){restorePreview=null;const revision=++previewRevision,next=await decodePortableBackup(text,password),old=await readSnapshot(),plan=planRestore(old,next),token=crypto.randomUUID();if(revision!==previewRevision)throw error("Restore preview superseded");restorePreview={token,old,next};return {token,...plan,registerId,existingEntries:old.entries.length,incomingEntries:next.entries.length,pendingId:next.pending?.id??null}}
function restoreBackup(token,confirmation){if(confirmation!=="restore-verified"||!restorePreview||restorePreview.token!==token)throw error("Restore preview and explicit confirmation required");const {old,next}=restorePreview;restorePreview=null;return transact("readwrite",(c,s)=>snapshot(c,s,current=>{if(!equal(old,current))throw error("Journal changed after preview; preview again");const plan=planRestore(current,next);if(plan.kind==="identical"){c.done(plan);return}const ids=new Set(current.abandoned.map(r=>r.id));for(const row of next.entries.slice(current.entries.length))c.e.add(row);for(const row of next.abandoned)if(!ids.has(row.id))c.a.add(row);c.s.put({version:1,registerId,nextSequence:next.nextSequence,pending:next.pending},STATE);c.done(plan)}))}
return Object.freeze({registerId,prepareSale,prepareReversal,confirmCash,abandon,recover,getEntry,listEntries,readSnapshot,exportBackup,previewRestore,restoreBackup,close:()=>{restorePreview=null;previewRevision++;db.close()}})
}
