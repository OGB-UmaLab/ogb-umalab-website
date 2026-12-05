// Isolated lifecycle model. Used only by the dedicated issuance test journal.
// All candidates, numbers and events in this module are invalid for real issuance.
import {makeHistoricalInvoicePracticeDraft,issuerAtDate} from "./core.mjs";
import {makeReturnIssuanceCandidate} from "./return-issuance-simulation.mjs";
const NOTICE="練習用・発行不可",ENV="issuance-simulation",MAX_EVENTS=2000,MAX_BYTES=16*1024*1024,MAX_DOCUMENT_BYTES=512*1024,OUTPUT_RESERVE_BYTES=512;
// Explicit caller-selected test capacity, never inferred from imported data.
export function issuanceCapacity(profile="standard"){
 if(profile==="standard")return {events:MAX_EVENTS,bytes:MAX_BYTES};
 if(profile==="load10k")return {events:10000,bytes:64*1024*1024};
 if(profile==="load50k")return {events:50000,bytes:64*1024*1024};
 if(profile==="load100k")return {events:100000,bytes:64*1024*1024};
 throw Error("Unsupported issuance capacity profile")
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const encoder=new TextEncoder(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),size=v=>encoder.encode(JSON.stringify(v)).length;
function exact(v,keys){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error("Invalid issuance fields")}
function id(v){if(typeof v!=="string"||!UUID.test(v))throw Error("Invalid issuance ID");return v}
function time(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)throw Error("Invalid issuance time");return v}
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)throw Error("Invalid registration date");return v}
function jstDay(v){return new Date(Date.parse(time(v))+9*3600000).toISOString().slice(0,10)}
function text(v,max,required=false){if(typeof v!=="string"||v.length>max||/[\u0000-\u001f\u007f]/.test(v)||required&&!v.trim())throw Error("Invalid issuance text");return v}
function registrationAt(proof,profile,businessDate,at){
 if(proof==null)throw Error("Simulated registration evidence required");
 exact(proof,["environment","status","registrationNumber","validFrom","validThrough","checkedAt","reference"]);
 if(proof.environment!==ENV||proof.status!=="registered"||proof.registrationNumber!==profile.issuer.registrationNumber||!/^T[0-9]{13}$/.test(proof.registrationNumber)||!text(proof.reference,200,true))throw Error("Simulated registration not verified");
 const from=date(proof.validFrom),through=proof.validThrough===null?null:date(proof.validThrough),checked=time(proof.checkedAt),issueDay=jstDay(at);
 if(through!==null&&through<from||businessDate<from||issueDay<from||through!==null&&(businessDate>through||issueDay>through)||checked>at)throw Error("Simulated registration outside validity");
 return {...proof}
}
// Resolver must provide a fixed, independently validated committed sale and historical
// issuer context. This model cannot itself prove that an event is committed in IndexedDB.
function makeCandidate(command,registerId,resolve){
 const context=resolve(command.transactionId,command.at)??{}, {entry,issuerHistory,registrationEvidence}=context;
 if(command.mode==="return"){
  if(entry?.event?.registerId!==registerId||entry.event.id!==command.transactionId)throw Error("Committed return context required");
  return makeReturnIssuanceCandidate({at:command.at,recipient:command.recipient,roundingConfirmation:command.roundingConfirmation},context)
 }
 if(entry?.event?.kind!=="sale"||entry.event.id!==command.transactionId||entry.event.registerId!==registerId||!Number.isSafeInteger(entry.sequence)||entry.sequence<1||command.at<entry.event.createdAt)throw Error("Committed sale context required");
 const profile=issuerAtDate(issuerHistory,entry.event.businessDate);
 const draft=makeHistoricalInvoicePracticeDraft(entry.event,issuerHistory,{mode:command.mode,recipient:command.recipient});
 const evidence=command.mode==="receipt"?null:registrationAt(registrationEvidence,profile,entry.event.businessDate,command.at);
 const candidate={version:1,environment:ENV,notice:NOTICE,registerId,transactionId:command.transactionId,sequence:entry.sequence,businessDate:entry.event.businessDate,issueDate:jstDay(command.at),createdAt:command.at,mode:command.mode,recipient:command.recipient,issuerEffectiveFrom:profile.effectiveFrom,registrationEvidence:evidence,taxPolicy:"existing-sale-rate-snapshot-v1",presentationVersion:1,draft};
 if(size(candidate)>MAX_DOCUMENT_BYTES)throw Error("Issuance candidate too large");
 return candidate
}
function cleanCommand(v){
 const type=v?.type,common=["requestId","type","at"];let out;
 if(type==="issue"){
  exact(v,[...common,"transactionId","mode","recipient",...(v.mode==="return"?["roundingConfirmation"]:[])]);
  out={requestId:id(v.requestId),type,at:time(v.at),transactionId:id(v.transactionId),mode:v.mode,recipient:text(v.recipient,200)};
  if(!["receipt","standard","simplified","return"].includes(out.mode))throw Error("Unsupported issuance mode");
  if(v.mode==="return"){if(![null,"simulated-return-rounding-reviewed"].includes(v.roundingConfirmation))throw Error("Invalid rounding confirmation");out.roundingConfirmation=v.roundingConfirmation}
 }
 else if(type==="correct"){exact(v,[...common,"documentId","recipient","reason"]);out={requestId:id(v.requestId),type,at:time(v.at),documentId:id(v.documentId),recipient:text(v.recipient,200),reason:text(v.reason,200,true)}}
 else if(type==="output"){exact(v,[...common,"documentId","medium"]);if(v.medium!=="paper-simulation")throw Error("Only simulated paper output supported");out={requestId:id(v.requestId),type,at:time(v.at),documentId:id(v.documentId),medium:v.medium}}
 else if(type==="delivered"||type==="unknown"){exact(v,[...common,"documentId","outputRequestId","confirmation"]);if(v.confirmation!==(type==="delivered"?"simulated-delivery-confirmed":"simulated-delivery-unknown"))throw Error("Explicit simulated delivery confirmation required");out={requestId:id(v.requestId),type,at:time(v.at),documentId:id(v.documentId),outputRequestId:id(v.outputRequestId),confirmation:v.confirmation}}
 else if(type==="cancel"){exact(v,[...common,"documentId","reason"]);out={requestId:id(v.requestId),type,at:time(v.at),documentId:id(v.documentId),reason:text(v.reason,200,true)}}
 else throw Error("Unknown issuance command");
 return out
}
export function emptyIssuanceSimulation(registerId){return {version:1,environment:ENV,notice:NOTICE,registerId:id(registerId),nextNumber:1,events:[]}}
function buildState(registerId){return {registerId,nextNumber:1,documents:new Map(),latest:new Map(),requests:new Map(),outputs:new Map(),outputsByDocument:new Map(),pendingByDocument:new Map(),events:[],lastAt:null}}
function requireCurrent(state,docId){
 const row=state.documents.get(docId);
 if(!row||row.cancelled||state.latest.get(row.document.transactionId)!==docId)throw Error("Document is not current");
 return row
}
function addDocument(state,c,candidate,revisionOf){
 const number=state.nextNumber++,document={...candidate,documentId:c.requestId,documentNumber:"SIM-"+state.registerId+"-"+String(number).padStart(8,"0"),number,revisionOf};
 if(size(document)>MAX_DOCUMENT_BYTES)throw Error("Issuance document too large");
 state.documents.set(document.documentId,{document,cancelled:false});
 state.latest.set(document.transactionId,document.documentId);return document
}
function execute(state,command,resolve){
 const c=cleanCommand(command);
 if(state.requests.has(c.requestId))throw Error("Duplicate issuance request");
 if(state.lastAt!==null&&c.at<state.lastAt)throw Error("Issuance time moves backwards");
 let document=null;
 if(c.type==="issue"){
  if(state.latest.has(c.transactionId))throw Error("Transaction already has an issuance history");
  document=addDocument(state,c,makeCandidate(c,state.registerId,resolve),null)
 }else if(c.type==="correct"){
  const row=requireCurrent(state,c.documentId),old=row.document;
  if(c.recipient===old.recipient)throw Error("Correction must change recipient");
  if(state.pendingByDocument.has(c.documentId))throw Error("Resolve pending output before correction");
  const candidate=makeCandidate({...c,transactionId:old.transactionId,mode:old.mode,...(old.mode==="return"?{roundingConfirmation:old.draft.roundingConfirmation}:{})},state.registerId,resolve);
  // Corrections must retain the original financial and issuer snapshot. A change
  // of issuer or any original transaction amount requires a separate reviewed flow.
  const {recipient:oldRecipient,...oldDraft}=old.draft,{recipient:newRecipient,...newDraft}=candidate.draft;
  if(!same(oldDraft,newDraft)||candidate.sequence!==old.sequence||candidate.businessDate!==old.businessDate)throw Error("Original financial or issuer snapshot changed");
  document=addDocument(state,c,candidate,c.documentId)
 }else if(c.type==="output"){
  requireCurrent(state,c.documentId);
  if(state.pendingByDocument.has(c.documentId))throw Error("Resolve pending output before retry");
  const output={documentId:c.documentId,resolution:null};
  state.outputs.set(c.requestId,output);
  if(!state.outputsByDocument.has(c.documentId))state.outputsByDocument.set(c.documentId,[]);
  state.outputsByDocument.get(c.documentId).push([c.requestId,output]);
  state.pendingByDocument.set(c.documentId,c.requestId)
 }else if(c.type==="delivered"||c.type==="unknown"){
  requireCurrent(state,c.documentId);const output=state.outputs.get(c.outputRequestId);
  if(!output||output.documentId!==c.documentId||output.resolution||state.pendingByDocument.get(c.documentId)!==c.outputRequestId)throw Error("No unresolved matching output request");
  output.resolution=c.type;state.pendingByDocument.delete(c.documentId)
 }else if(c.type==="cancel"){
  const row=requireCurrent(state,c.documentId);
  if(state.outputsByDocument.has(c.documentId))throw Error("Output history requires reviewed cancellation");
  row.cancelled=true // latest is deliberately retained; number and transaction cannot be reused.
 }
 const event={command:c,document};state.events.push(event);state.requests.set(c.requestId,event);state.lastAt=c.at;return event
}
function replay(ledger,resolve,profile){
 const limits=issuanceCapacity(profile);
 exact(ledger,["version","environment","notice","registerId","nextNumber","events"]);
 if(ledger.version!==1||ledger.environment!==ENV||ledger.notice!==NOTICE||!Array.isArray(ledger.events)||ledger.events.length>limits.events||typeof resolve!=="function")throw Error("Invalid issuance simulation ledger");
 // Count the exact UTF-8 representation of each original event while
 // verifying its canonical regenerated form. Avoid allocating one giant
 // JSON string or UTF-8 buffer for the complete ledger.
 if(!Number.isSafeInteger(ledger.nextNumber)||ledger.nextNumber<1||ledger.nextNumber>limits.events+1)throw Error("Issuance number mismatch");
 const state=buildState(id(ledger.registerId));state.limits=limits;
 let ledgerBytes=size({...ledger,events:[]})+Math.max(0,ledger.events.length-1);
 for(const event of ledger.events){
  exact(event,["command","document"]);const serialized=JSON.stringify(event);
  ledgerBytes+=encoder.encode(serialized).length;
  if(ledgerBytes>limits.bytes)throw Error("Invalid issuance simulation ledger");
  const regenerated=execute(state,event.command,resolve);
  if(serialized!==JSON.stringify(regenerated))throw Error("Issuance event or document mismatch")
 }
 if(ledger.nextNumber!==state.nextNumber)throw Error("Issuance number mismatch");
 state.ledgerBytes=ledgerBytes;
 return state
}
export function validateIssuanceSimulation(ledger,resolve,profile){const s=replay(ledger,resolve,profile);return {...emptyIssuanceSimulation(s.registerId),nextNumber:s.nextNumber,events:s.events}}
function checkedNextLedger(state){
 const next={...emptyIssuanceSimulation(state.registerId),nextNumber:state.nextNumber,events:state.events};
 if(state.events.length>state.limits.events||state.ledgerBytes>state.limits.bytes)throw Error("Issuance ledger capacity reached");
 return next
}
// Reserve one event and enough serialized bytes for each unresolved output.
 // Only resolution commands may use the reserved space. Legacy overcommitted
 // histories remain readable; they may resolve existing outputs if hard space remains.
function checkOutputReserve(state,command){
 if(command.type==="delivered"||command.type==="unknown")return;
 const pending=state.pendingByDocument.size;
 if(state.events.length+pending>state.limits.events||state.ledgerBytes+pending*OUTPUT_RESERVE_BYTES>state.limits.bytes)throw Error("Issuance capacity reserved for unresolved output confirmations")
}
// The preceding replay established the exact serialized size of the current
// ledger. A single canonical event changes only the event array and nextNumber.
function appendChecked(state,command,resolve){
 const oldCount=state.events.length,oldNumber=state.nextNumber;
 const event=execute(state,command,resolve);
 state.ledgerBytes+=size(event)+(oldCount?1:0)+String(state.nextNumber).length-String(oldNumber).length;
 const ledger=checkedNextLedger(state);checkOutputReserve(state,command);
 return {event,ledger}
}
export function previewIssuanceSimulation(ledger,command,resolve,profile){
 const state=replay(ledger,resolve,profile),c=cleanCommand(command),prior=state.requests.get(c.requestId);
 if(prior){if(!same(prior.command,c))throw Error("Issuance request ID conflict");return {duplicate:true,event:prior}}
 if(state.events.length>=state.limits.events)throw Error("Issuance event capacity reached");
 const {event}=appendChecked(state,c,resolve);return {duplicate:false,event}
}
export function applyIssuanceSimulation(ledger,command,confirmation,resolve,profile){
 if(confirmation!=="issuance-simulation-verified")throw Error("Explicit simulation confirmation required");
 const state=replay(ledger,resolve,profile),c=cleanCommand(command),prior=state.requests.get(c.requestId);
 if(prior){if(!same(prior.command,c))throw Error("Issuance request ID conflict");return {ledger:checkedNextLedger(state),event:prior,duplicate:true}}
 if(state.events.length>=state.limits.events)throw Error("Issuance event capacity reached");
 const {event,ledger:next}=appendChecked(state,c,resolve);return {ledger:next,event,duplicate:false}
}
function viewFromReplay(s){
 return {environment:ENV,notice:NOTICE,nextNumber:s.nextNumber,documents:Array.from(s.documents.values(),r=>({document:r.document,status:r.cancelled?"cancelled":s.latest.get(r.document.transactionId)!==r.document.documentId?"superseded":"current",outputs:(s.outputsByDocument.get(r.document.documentId)??[]).map(([requestId,o])=>({requestId,resolution:o.resolution}))}))}
}
export function readIssuanceSimulation(ledger,resolve,profile){return viewFromReplay(replay(ledger,resolve,profile))}
// The raw ledger and view are produced by one semantic replay, not an unchecked cache.
export function readVerifiedIssuanceSnapshot(ledger,resolve,profile){
 const s=replay(ledger,resolve,profile);
 return {ledger:{...emptyIssuanceSimulation(s.registerId),nextNumber:s.nextNumber,events:s.events},view:viewFromReplay(s)}
}

function storageFromReplay(state){
 const usedBytes=state.ledgerBytes,usedEvents=state.events.length,months=new Map(),transactionMonths=new Map();
 const month=(map,key)=>{if(!map.has(key))map.set(key,{month:key,documents:0,events:0,unresolvedOutputs:0});return map.get(key)};
 for(const event of state.events){
  const row=month(months,jstDay(event.command.at).slice(0,7));row.events++;
  if(event.document){row.documents++;month(transactionMonths,event.document.businessDate.slice(0,7)).documents++}
 }
 let unresolvedOutputs=0;
 for(const [requestId,out] of state.outputs)if(out.resolution===null){
  unresolvedOutputs++;const event=state.requests.get(requestId),row=month(months,jstDay(event.command.at).slice(0,7));row.unresolvedOutputs++;
 }
 const remainingEvents=state.limits.events-usedEvents,remainingBytes=state.limits.bytes-usedBytes,ratio=Math.max(usedEvents/state.limits.events,usedBytes/state.limits.bytes);
 const reservedEvents=unresolvedOutputs,reservedBytes=unresolvedOutputs*OUTPUT_RESERVE_BYTES,availableEvents=Math.max(0,remainingEvents-reservedEvents),availableBytes=Math.max(0,remainingBytes-reservedBytes),reserveShortfall=remainingEvents<reservedEvents||remainingBytes<reservedBytes;
 return {environment:ENV,notice:NOTICE,usedEvents,remainingEvents,eventLimit:state.limits.events,usedBytes,remainingBytes,byteLimit:state.limits.bytes,reservedEvents,reservedBytes,availableEvents,availableBytes,reserveShortfall,documents:state.documents.size,unresolvedOutputs,nextNumber:state.nextNumber,level:remainingEvents===0||remainingBytes===0?"full":ratio>=0.9?"critical":ratio>=0.8?"warning":"normal",eventMonths:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month)),transactionMonths:[...transactionMonths.values()].sort((a,b)=>a.month.localeCompare(b.month)),storageMode:"single-ledger",automaticDeletion:false}
}


export function readIssuanceStorageSummary(ledger,resolve,profile){return storageFromReplay(replay(ledger,resolve,profile))}
// Ephemeral projection of one verified snapshot. No persistent trust or cache.
export function readIssuanceOverviewSnapshot(ledger,resolve,profile){
 const state=replay(ledger,resolve,profile);
 return {ledger:{...emptyIssuanceSimulation(state.registerId),nextNumber:state.nextNumber,events:state.events},view:viewFromReplay(state),storage:storageFromReplay(state)}
}

// Phase 89: read-only, lossless period partition. No storage relocation.
const PERIOD_FORMAT="ogb-pos-issuance-period-simulation";
async function periodDigest(value){
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,"0")).join("")
}
export async function splitIssuancePeriods(ledger,resolve,{maxEvents=500,profile}={}){
 if(!Number.isSafeInteger(maxEvents)||maxEvents<1||maxEvents>MAX_EVENTS)throw Error("Invalid issuance period size");
 const clean=validateIssuanceSimulation(ledger,resolve,profile),parts=[];
 let start=0,number=1,previous=null;
 while(start<clean.events.length){
  const month=jstDay(clean.events[start].command.at).slice(0,7);
  let end=start+1;
  while(end<clean.events.length&&end-start<maxEvents&&jstDay(clean.events[end].command.at).slice(0,7)===month)end++;
  const events=clean.events.slice(start,end),firstNumber=number;
  number+=events.filter(e=>e.document!==null).length;
  const payload={format:PERIOD_FORMAT,version:1,registerId:clean.registerId,index:parts.length+1,month,startEvent:start+1,nextEvent:end+1,firstNumber,nextNumber:number,previous,events};
  const checksum=await periodDigest(payload);
  parts.push({payload,checksum});previous=checksum;start=end;
 }
 const payload={format:PERIOD_FORMAT,version:1,registerId:clean.registerId,maxEvents,totalEvents:clean.events.length,nextNumber:clean.nextNumber,ledgerChecksum:await periodDigest(clean),parts:parts.map(({payload:p,checksum})=>({index:p.index,month:p.month,startEvent:p.startEvent,nextEvent:p.nextEvent,firstNumber:p.firstNumber,nextNumber:p.nextNumber,checksum}))};
 return {manifest:{payload,checksum:await periodDigest(payload)},parts}
}
export async function joinIssuancePeriods(bundle,registerId,resolve,profile){
 const limits=issuanceCapacity(profile);
 exact(bundle,["manifest","parts"]);exact(bundle.manifest,["payload","checksum"]);
 const m=bundle.manifest.payload;
 exact(m,["format","version","registerId","maxEvents","totalEvents","nextNumber","ledgerChecksum","parts"]);
 if(m.format!==PERIOD_FORMAT||m.version!==1||m.registerId!==id(registerId)||!Number.isSafeInteger(m.maxEvents)||m.maxEvents<1||m.maxEvents>MAX_EVENTS||!Number.isSafeInteger(m.totalEvents)||m.totalEvents<0||m.totalEvents>limits.events||!Array.isArray(m.parts)||!Array.isArray(bundle.parts)||m.parts.length!==bundle.parts.length||m.parts.length>m.totalEvents||await periodDigest(m)!==bundle.manifest.checksum)throw Error("Invalid issuance period manifest");
 let events=[],number=1,previous=null,aggregateBytes=0,previousMonth=null,previousCount=0;
 for(let i=0;i<bundle.parts.length;i++){
  const part=bundle.parts[i];exact(part,["payload","checksum"]);const p=part.payload;
  exact(p,["format","version","registerId","index","month","startEvent","nextEvent","firstNumber","nextNumber","previous","events"]);
  if(p.format!==PERIOD_FORMAT||p.version!==1||p.registerId!==registerId||p.index!==i+1||p.startEvent!==events.length+1||p.firstNumber!==number||p.previous!==previous||!Array.isArray(p.events)||p.events.length<1||p.events.length>m.maxEvents||p.nextEvent!==p.startEvent+p.events.length||p.nextEvent-1>m.totalEvents||size(p.events)>limits.bytes||p.events.some(e=>jstDay(e.command.at).slice(0,7)!==p.month)||await periodDigest(p)!==part.checksum)throw Error("Invalid issuance period or boundary");
  if(previousMonth===p.month&&previousCount!==m.maxEvents)throw Error("Noncanonical issuance period partition");
  const canonical={format:PERIOD_FORMAT,version:1,registerId,index:i+1,month:p.month,startEvent:events.length+1,nextEvent:events.length+p.events.length+1,firstNumber:number,nextNumber:number+p.events.filter(e=>e.document!==null).length,previous,events:p.events};
  if(!same(part,{payload:canonical,checksum:part.checksum}))throw Error("Noncanonical issuance period partition");
  previousMonth=p.month;previousCount=p.events.length;
  number=canonical.nextNumber;
  if(p.nextNumber!==number||!same(m.parts[i],{index:p.index,month:p.month,startEvent:p.startEvent,nextEvent:p.nextEvent,firstNumber:p.firstNumber,nextNumber:p.nextNumber,checksum:part.checksum}))throw Error("Issuance period sequence mismatch");
  aggregateBytes+=size(p.events);if(aggregateBytes>limits.bytes+limits.events)throw Error("Issuance period aggregate capacity reached");
  events.push(...p.events);previous=part.checksum;
 }
 if(events.length!==m.totalEvents||number!==m.nextNumber)throw Error("Incomplete issuance period history");
 const ledger=validateIssuanceSimulation({...emptyIssuanceSimulation(registerId),nextNumber:number,events},resolve,profile);
 if(await periodDigest(ledger)!==m.ledgerChecksum)throw Error("Issuance period ledger checksum mismatch");
 // The canonical boundaries, payload key order, per-part digest and complete
 // semantic replay have already been checked. Do not rebuild a second bundle.
 const canonicalManifest={format:PERIOD_FORMAT,version:1,registerId,maxEvents:m.maxEvents,totalEvents:ledger.events.length,nextNumber:ledger.nextNumber,ledgerChecksum:m.ledgerChecksum,parts:m.parts};
 if(!same(bundle.manifest,{payload:canonicalManifest,checksum:bundle.manifest.checksum})||Object.keys(bundle).join(",")!=="manifest,parts")throw Error("Noncanonical issuance period partition");
 return ledger
}
