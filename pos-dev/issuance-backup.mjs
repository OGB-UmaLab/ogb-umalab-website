// Portable issuance-simulation backup. Pure codec; no database writes.
// Never interpret a legacy practice document as an issued record.
import {validateFull} from "./full-backup.mjs";
import {BACKUP_LIMITS} from "./backup.mjs";
import {encryptBackupText,decryptBackupText} from "./backup-crypto.mjs";
import {validateIssuanceSimulation,readIssuanceSimulation,splitIssuancePeriods,joinIssuancePeriods,issuanceCapacity} from "./issuance-simulation.mjs";
const FORMAT="ogb-pos-issuance-simulation-backup",ENV="issuance-simulation",NOTICE="練習用・発行不可",encoder=new TextEncoder(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function exact(v,keys){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error("Invalid issuance backup fields")}
function size(text){if(typeof text!=="string"||text.length>BACKUP_LIMITS.bytes||encoder.encode(text).length>BACKUP_LIMITS.bytes)throw Error("Issuance backup exceeds combined size limit")}
async function digest(v){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,"0")).join("")}
function issuanceResolver(full,events){
 const entries=new Map(full.journal.entries.map(row=>[row.event.id,row])),returns=new Map(),proofs=new Map();
 for(const row of full.journal.entries)if(row.event.kind!=="sale"){
  const key=row.event.originalId;if(!returns.has(key))returns.set(key,[]);returns.get(key).push(row)
 }
 const key=(id,at)=>id+"|"+at;
 for(const event of events)if(event?.document){
  const doc=event.document,k=key(doc.transactionId,doc.createdAt);
  if(proofs.has(k)&&!same(proofs.get(k),doc.registrationEvidence))throw Error("Inconsistent simulated registration evidence");
  proofs.set(k,doc.registrationEvidence)
 }
 const resolve=(id,at)=>{
  const entry=entries.get(id);if(!entry)return null;
  return {entry,issuerHistory:full.catalog.issuerHistory??[],registrationEvidence:proofs.get(key(id,at))??null,...(entry.event.kind==="sale"?{}:{originalEntry:entries.get(entry.event.originalId),priorReturnEntries:(returns.get(entry.event.originalId)??[]).filter(row=>row.sequence<entry.sequence)})}
 };
 return resolve
}
export function validateIssuanceBackupPayload(input,expectedRegisterId,profile){
 const limits=issuanceCapacity(profile);
 exact(input,["environment","notice","full","ledger"]);
 if(input.environment!==ENV||input.notice!==NOTICE||input.full?.version!==2)throw Error("Unsupported issuance simulation environment");
 const full=validateFull(input.full),registerId=full.journal.registerId,ledger=input.ledger;
 if(registerId!==expectedRegisterId||ledger?.registerId!==registerId||!Array.isArray(ledger.events)||ledger.events.length>limits.events||encoder.encode(JSON.stringify(ledger)).length>limits.bytes)throw Error("Issuance backup register or ledger mismatch");
 const resolve=issuanceResolver(full,ledger.events);
 const clean=validateIssuanceSimulation(ledger,resolve,profile);
 return {environment:ENV,notice:NOTICE,full,ledger:clean}
}
// The caller supplies the canonical, fully validated snapshot from the journal.
export async function issuanceBackupFingerprint(verifiedPayload){
 return digest(verifiedPayload)
}
export async function encodeIssuanceBackup(full,ledger,registerId,{password,profile}={}){
 const payload=validateIssuanceBackupPayload({environment:ENV,notice:NOTICE,full,ledger},registerId,profile);
 const text=JSON.stringify({format:FORMAT,version:1,payload,checksum:await digest(payload)});size(text);return encryptBackupText(text,password)
}
export async function decodeIssuanceBackup(text,registerId,{password,profile}={}){
 const plain=await decryptBackupText(text,password);size(plain);
 const v=JSON.parse(plain);exact(v,["format","version","payload","checksum"]);
 if(v.format!==FORMAT||v.version!==1||typeof v.checksum!=="string"||!/^[0-9a-f]{64}$/.test(v.checksum)||await digest(v.payload)!==v.checksum)throw Error("Issuance backup format or checksum mismatch");
 return validateIssuanceBackupPayload(v.payload,registerId,profile)
}
export function issuanceBackupSummary(input,registerId,profile){
 const {full,ledger}=validateIssuanceBackupPayload(input,registerId,profile);
 const outputs=ledger.events.filter(e=>e.command.type==="output"),resolved=new Set(ledger.events.filter(e=>["delivered","unknown"].includes(e.command.type)).map(e=>e.command.outputRequestId));
 return {registerId,transactions:full.journal.entries.length,documents:ledger.events.filter(e=>e.document!==null).length,issuanceEvents:ledger.events.length,nextNumber:ledger.nextNumber,unresolvedOutputs:outputs.filter(e=>!resolved.has(e.command.requestId)).length,pendingId:full.journal.pending?.id??null,cashPendingId:full.cashbook.pending?.id??null}
}

// Phase 90: independent encrypted (or explicitly unencrypted) files.
// Control file contains the original transaction snapshot and period manifest.
// No writes, relocation, or change to the existing v1 backup.
const PERIOD_CONTROL="ogb-pos-issuance-period-control",PERIOD_PART="ogb-pos-issuance-period-part";
// Transport limits include JSON wrappers, AES-GCM tags and base64 expansion.
// The independent decoded ledger and transaction budgets remain authoritative.
export const ISSUANCE_BACKUP_FILE_BYTES=4*Math.ceil((BACKUP_LIMITS.bytes+16)/3)+1024;
export function issuancePeriodTransportLimits(profile="standard",partCount=0){
 const cap=issuanceCapacity(profile);
 if(!Number.isSafeInteger(partCount)||partCount<0||partCount>cap.events)throw Error("Invalid issuance period file count");
 return {controlBytes:ISSUANCE_BACKUP_FILE_BYTES,partBytes:ISSUANCE_BACKUP_FILE_BYTES,partCount:cap.events,aggregatePartBytes:4*Math.ceil((cap.bytes+2048*partCount)/3)+1028*partCount}
}
export function validateIssuancePeriodTransport(controlBytes,partBytes,profile="standard"){
 if(!Array.isArray(partBytes))throw Error("Invalid issuance period file sizes");
 const limits=issuancePeriodTransportLimits(profile,partBytes.length);
 if(!Number.isSafeInteger(controlBytes)||controlBytes<1||controlBytes>limits.controlBytes)throw Error("Invalid issuance control file size");
 let total=0;
 for(const n of partBytes){
  if(!Number.isSafeInteger(n)||n<1||n>limits.partBytes)throw Error("Invalid issuance part file size");
  total+=n;if(total>limits.aggregatePartBytes)throw Error("Issuance period transport exceeds aggregate limit")
 }
 return {controlBytes,partBytes:total,files:partBytes.length+1,totalBytes:controlBytes+total}
}
function periodTextBytes(text){
 if(typeof text!=="string"||text.length>ISSUANCE_BACKUP_FILE_BYTES)throw Error("Invalid issuance backup file size");
 return encoder.encode(text).length
}
async function encodePeriodFile(format,payload,password){
 const text=JSON.stringify({format,version:1,payload,checksum:await digest(payload)});
 size(text);return encryptBackupText(text,password)
}
async function decodePeriodFile(text,format,password){
 const plain=await decryptBackupText(text,password);size(plain);
 const v=JSON.parse(plain);exact(v,["format","version","payload","checksum"]);
 if(v.format!==format||v.version!==1||typeof v.checksum!=="string"||!/^[0-9a-f]{64}$/.test(v.checksum)||await digest(v.payload)!==v.checksum)throw Error("Issuance period file checksum or format mismatch");
 return v.payload
}
export async function encodeIssuancePeriodBackup(full,ledger,registerId,{password,maxEvents=500,profile}={}){
 const clean=validateIssuanceBackupPayload({environment:ENV,notice:NOTICE,full,ledger},registerId,profile);
 const bundle=await splitIssuancePeriods(clean.ledger,issuanceResolver(clean.full,clean.ledger.events),{maxEvents,profile});
 const controlText=await encodePeriodFile(PERIOD_CONTROL,{environment:ENV,notice:NOTICE,full:clean.full,manifest:bundle.manifest},password);
 const partTexts=[];
 for(const part of bundle.parts)partTexts.push(await encodePeriodFile(PERIOD_PART,part,password));
 validateIssuancePeriodTransport(periodTextBytes(controlText),partTexts.map(periodTextBytes),profile);
 return {controlText,partTexts}
}
export async function decodeIssuancePeriodBackup(controlText,partTexts,registerId,{password,profile}={}){
 const limits=issuanceCapacity(profile);
 if(!Array.isArray(partTexts)||partTexts.length>limits.events)throw Error("Invalid issuance period file count");
 validateIssuancePeriodTransport(periodTextBytes(controlText),partTexts.map(periodTextBytes),profile);
 const control=await decodePeriodFile(controlText,PERIOD_CONTROL,password);
 exact(control,["environment","notice","full","manifest"]);exact(control.manifest,["payload","checksum"]);
 if(control.environment!==ENV||control.notice!==NOTICE||control.full?.version!==2)throw Error("Invalid issuance period environment");
 const full=validateFull(control.full),m=control.manifest.payload;
 if(full.journal.registerId!==registerId||m?.registerId!==registerId||!Array.isArray(m.parts)||m.parts.length>limits.events||!Array.isArray(partTexts)||partTexts.length!==m.parts.length||await digest(m)!==control.manifest.checksum)throw Error("Incomplete or foreign issuance period files");
 const parts=[],events=[];let bytes=0;
 for(let i=0;i<partTexts.length;i++){
  const part=await decodePeriodFile(partTexts[i],PERIOD_PART,password);exact(part,["payload","checksum"]);
  const p=part.payload;
  if(!p||p.index!==i+1||p.registerId!==registerId||part.checksum!==m.parts[i]?.checksum||await digest(p)!==part.checksum||!Array.isArray(p.events)||p.events.length<1||p.events.length+events.length>limits.events)throw Error("Issuance period file order, size or checksum mismatch");
  bytes+=encoder.encode(JSON.stringify(p.events)).length;if(bytes>limits.bytes+limits.events)throw Error("Issuance period aggregate exceeds current ledger limit");
  for(const e of p.events)events.push(e);
  parts.push(part)
 }
 const ledger=await joinIssuancePeriods({manifest:control.manifest,parts},registerId,issuanceResolver(full,events),profile);
 return validateIssuanceBackupPayload({environment:ENV,notice:NOTICE,full,ledger},registerId,profile)
}
export async function verifyIssuancePeriodBackup(full,ledger,registerId,controlText,partTexts,options={}){
 const profile=options.profile;
 const current=validateIssuanceBackupPayload({environment:ENV,notice:NOTICE,full,ledger},registerId,profile);
 const incoming=await decodeIssuancePeriodBackup(controlText,partTexts,registerId,options);
 if(!same(current,incoming))throw Error("Issuance period backup differs from current register");
 return {identical:true,...issuanceBackupSummary(incoming,registerId,profile)}
}

// One portable file containing the existing independently verified period files.
// Length framing avoids JSON string escaping, ZIP dependencies and filename
// matching. It never replaces the underlying checksum/semantic validation.
const PACKAGE_MAGIC="OGBIPK1\n",PACKAGE_HEADER_MAX=2*1024*1024;
export async function isIssuancePackage(blob){
 return blob instanceof Blob&&blob.size>=8&&await blob.slice(0,8).text()===PACKAGE_MAGIC
}
export function packIssuancePeriods(bundle,profile="standard"){
 exact(bundle,["controlText","partTexts"]);
 if(!Array.isArray(bundle.partTexts)||bundle.partTexts.length>issuanceCapacity(profile).events)throw Error("Invalid issuance package count");
 const controlBytes=periodTextBytes(bundle.controlText),partBytes=bundle.partTexts.map(periodTextBytes);
 validateIssuancePeriodTransport(controlBytes,partBytes,profile);
 const header=JSON.stringify({format:"ogb-pos-issuance-package",version:1,controlBytes,partBytes}),headerBytes=encoder.encode(header);
 if(headerBytes.length>PACKAGE_HEADER_MAX)throw Error("Issuance package header too large");
 const length=new Uint8Array(4);new DataView(length.buffer).setUint32(0,headerBytes.length);
 return new Blob([PACKAGE_MAGIC,length,headerBytes,bundle.controlText,...bundle.partTexts],{type:"application/octet-stream"})
}
export async function unpackIssuancePeriods(blob,profile="standard"){
 if(!(await isIssuancePackage(blob))||blob.size<12)throw Error("Invalid issuance package signature");
 const max=issuancePeriodTransportLimits(profile,issuanceCapacity(profile).events);
 if(blob.size>12+PACKAGE_HEADER_MAX+max.controlBytes+max.aggregatePartBytes)throw Error("Issuance package exceeds transport limit");
 const length=new DataView(await blob.slice(8,12).arrayBuffer()).getUint32(0);
 if(length<1||length>PACKAGE_HEADER_MAX||12+length>blob.size)throw Error("Invalid issuance package header length");
 const decoder=new TextDecoder("utf-8",{fatal:true}),raw=decoder.decode(await blob.slice(12,12+length).arrayBuffer()),header=JSON.parse(raw);
 exact(header,["format","version","controlBytes","partBytes"]);
 if(header.format!=="ogb-pos-issuance-package"||header.version!==1||raw!==JSON.stringify({format:header.format,version:1,controlBytes:header.controlBytes,partBytes:header.partBytes}))throw Error("Invalid issuance package header");
 const info=validateIssuancePeriodTransport(header.controlBytes,header.partBytes,profile);
 if(blob.size!==12+length+info.totalBytes)throw Error("Issuance package length mismatch");
 let offset=12+length;
 const read=async n=>{const result=decoder.decode(await blob.slice(offset,offset+n).arrayBuffer());offset+=n;return result};
 const controlText=await read(header.controlBytes),partTexts=[];
 for(const n of header.partBytes)partTexts.push(await read(n));
 return {controlText,partTexts}
}
