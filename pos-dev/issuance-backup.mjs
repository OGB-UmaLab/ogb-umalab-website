// Portable issuance-simulation backup. Pure codec; no database writes.
// Never interpret a legacy practice document as an issued record.
import {validateFull} from "./full-backup.mjs";
import {BACKUP_LIMITS} from "./backup.mjs";
import {encryptBackupText,decryptBackupText} from "./backup-crypto.mjs";
import {validateIssuanceSimulation,readIssuanceSimulation} from "./issuance-simulation.mjs";
const FORMAT="ogb-pos-issuance-simulation-backup",ENV="issuance-simulation",NOTICE="練習用・発行不可",encoder=new TextEncoder(),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function exact(v,keys){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error("Invalid issuance backup fields")}
function size(text){if(typeof text!=="string"||text.length>BACKUP_LIMITS.bytes||encoder.encode(text).length>BACKUP_LIMITS.bytes)throw Error("Issuance backup exceeds combined size limit")}
async function digest(v){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(JSON.stringify(v)))),b=>b.toString(16).padStart(2,"0")).join("")}
export function validateIssuanceBackupPayload(input,expectedRegisterId){
 exact(input,["environment","notice","full","ledger"]);
 if(input.environment!==ENV||input.notice!==NOTICE||input.full?.version!==2)throw Error("Unsupported issuance simulation environment");
 const full=validateFull(input.full),registerId=full.journal.registerId,ledger=input.ledger;
 if(registerId!==expectedRegisterId||ledger?.registerId!==registerId||!Array.isArray(ledger.events)||ledger.events.length>2000||encoder.encode(JSON.stringify(ledger)).length>16*1024*1024)throw Error("Issuance backup register or ledger mismatch");
 const entries=new Map(full.journal.entries.map(row=>[row.event.id,row])),returns=new Map(),proofs=new Map();
 for(const row of full.journal.entries)if(row.event.kind!=="sale"){
  const key=row.event.originalId;if(!returns.has(key))returns.set(key,[]);returns.get(key).push(row)
 }
 const key=(id,at)=>id+"|"+at;
 for(const event of ledger.events)if(event?.document){
  const doc=event.document,k=key(doc.transactionId,doc.createdAt);
  if(proofs.has(k)&&!same(proofs.get(k),doc.registrationEvidence))throw Error("Inconsistent simulated registration evidence");
  proofs.set(k,doc.registrationEvidence)
 }
 const resolve=(id,at)=>{
  const entry=entries.get(id);if(!entry)return null;
  return {entry,issuerHistory:full.catalog.issuerHistory??[],registrationEvidence:proofs.get(key(id,at))??null,...(entry.event.kind==="sale"?{}:{originalEntry:entries.get(entry.event.originalId),priorReturnEntries:(returns.get(entry.event.originalId)??[]).filter(row=>row.sequence<entry.sequence)})}
 };
 const clean=validateIssuanceSimulation(ledger,resolve);
 return {environment:ENV,notice:NOTICE,full,ledger:clean}
}
export async function encodeIssuanceBackup(full,ledger,registerId,{password}={}){
 const payload=validateIssuanceBackupPayload({environment:ENV,notice:NOTICE,full,ledger},registerId);
 const text=JSON.stringify({format:FORMAT,version:1,payload,checksum:await digest(payload)});size(text);return encryptBackupText(text,password)
}
export async function decodeIssuanceBackup(text,registerId,{password}={}){
 const plain=await decryptBackupText(text,password);size(plain);
 const v=JSON.parse(plain);exact(v,["format","version","payload","checksum"]);
 if(v.format!==FORMAT||v.version!==1||typeof v.checksum!=="string"||!/^[0-9a-f]{64}$/.test(v.checksum)||await digest(v.payload)!==v.checksum)throw Error("Issuance backup format or checksum mismatch");
 return validateIssuanceBackupPayload(v.payload,registerId)
}
export function issuanceBackupSummary(input,registerId){
 const {full,ledger}=validateIssuanceBackupPayload(input,registerId);
 const outputs=ledger.events.filter(e=>e.command.type==="output"),resolved=new Set(ledger.events.filter(e=>["delivered","unknown"].includes(e.command.type)).map(e=>e.command.outputRequestId));
 return {registerId,transactions:full.journal.entries.length,documents:ledger.events.filter(e=>e.document!==null).length,issuanceEvents:ledger.events.length,nextNumber:ledger.nextNumber,unresolvedOutputs:outputs.filter(e=>!resolved.has(e.command.requestId)).length,pendingId:full.journal.pending?.id??null,cashPendingId:full.cashbook.pending?.id??null}
}
