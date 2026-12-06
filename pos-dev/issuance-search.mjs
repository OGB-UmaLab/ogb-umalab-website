// Read-only search and history for the isolated issuance simulation.
// Search the replay-validated documents, never a caller-supplied unchecked index.
import {readIssuanceSimulation,readVerifiedIssuanceSnapshot,readIssuanceOverviewSnapshot} from "./issuance-simulation.mjs";
const NOTICE="練習用・発行不可",ENV="issuance-simulation",UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const FILTERS=["query","recipient","documentNumber","transactionId","mode","status","delivery","transactionFrom","transactionTo","issueFrom","issueTo","minAmount","maxAmount","page","pageSize"];
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)throw Error("Invalid search date");return v}
function term(v,max=200){if(typeof v!=="string"||v.length>max||/[\u0000-\u001f\u007f]/.test(v))throw Error("Invalid search text");return v.normalize("NFKC").toLowerCase().trim()}
function amount(v){if(!Number.isSafeInteger(v)||v<0)throw Error("Invalid search amount");return v}
function filters(v){
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!FILTERS.includes(k)))throw Error("Invalid issuance search filters");
 const out={};
 for(const k of ["query","recipient","documentNumber"])if(Object.hasOwn(v,k))out[k]=term(v[k]);
 if(Object.hasOwn(v,"transactionId")){if(typeof v.transactionId!=="string"||!UUID.test(v.transactionId))throw Error("Invalid transaction ID");out.transactionId=v.transactionId}
 for(const [k,allowed] of [["mode",["receipt","standard","simplified","return"]],["status",["current","superseded","cancelled"]],["delivery",["not-requested","pending","unknown","delivered"]]]){
  if(Object.hasOwn(v,k)){if(!allowed.includes(v[k]))throw Error("Invalid issuance search category");out[k]=v[k]}
 }
 for(const k of ["transactionFrom","transactionTo","issueFrom","issueTo"])if(Object.hasOwn(v,k))out[k]=date(v[k]);
 for(const k of ["minAmount","maxAmount"])if(Object.hasOwn(v,k))out[k]=amount(v[k]);
 for(const [a,b] of [["transactionFrom","transactionTo"],["issueFrom","issueTo"],["minAmount","maxAmount"]])if(Object.hasOwn(out,a)&&Object.hasOwn(out,b)&&out[a]>out[b])throw Error("Reversed search range");
 out.page=Object.hasOwn(v,"page")?v.page:1;out.pageSize=Object.hasOwn(v,"pageSize")?v.pageSize:50;
 if(!Number.isSafeInteger(out.page)||out.page<1||!Number.isSafeInteger(out.pageSize)||out.pageSize<1||out.pageSize>100)throw Error("Invalid search page");
 return out
}
function metadata(row){
 const d=row.document,draft=d.draft,outputs=row.outputs,latest=outputs.at(-1),gross=amount(d.mode==="return"?draft.refund:draft.total);
 return {documentId:d.documentId,documentNumber:d.documentNumber,number:d.number,transactionId:d.transactionId,transactionSequence:d.sequence,originalTransactionId:d.mode==="return"?draft.originalId:null,transactionDate:d.businessDate,originalTransactionDate:d.mode==="return"?draft.originalDate:null,issueDate:d.issueDate,recipient:d.recipient,issuerName:draft.issuerName,mode:d.mode,status:row.status,amount:gross,amountKind:d.mode==="return"?"refund":"sale",revisionOf:d.revisionOf,outputCount:outputs.length,deliveredCount:outputs.filter(o=>o.resolution==="delivered").length,unknownCount:outputs.filter(o=>o.resolution==="unknown").length,delivery:!latest?"not-requested":latest.resolution??"pending"}
}
function searchView(view,f){
 const all=view.documents.map(metadata),matching=all.filter(row=>{
  if(f.query&&![row.documentNumber,row.documentId,row.transactionId,row.originalTransactionId,row.transactionSequence,row.recipient,row.issuerName,row.transactionDate,row.originalTransactionDate,row.issueDate].some(v=>term(String(v??""),512).includes(f.query)))return false;
  if(f.recipient!==undefined&&!term(row.recipient).includes(f.recipient)||f.documentNumber!==undefined&&term(row.documentNumber)!==f.documentNumber)return false;
  for(const k of ["transactionId","mode","status","delivery"])if(Object.hasOwn(f,k)&&row[k]!==f[k])return false;
  if(f.transactionFrom!==undefined&&row.transactionDate<f.transactionFrom||f.transactionTo!==undefined&&row.transactionDate>f.transactionTo||f.issueFrom!==undefined&&row.issueDate<f.issueFrom||f.issueTo!==undefined&&row.issueDate>f.issueTo||f.minAmount!==undefined&&row.amount<f.minAmount||f.maxAmount!==undefined&&row.amount>f.maxAmount)return false;
  return true
 }).sort((a,b)=>b.number-a.number);
 const pages=Math.max(1,Math.ceil(matching.length/f.pageSize)),page=Math.min(f.page,pages),start=(page-1)*f.pageSize;
 // Counts only. Documents and corrected copies must not be used to aggregate revenue.
 return {environment:ENV,notice:NOTICE,total:all.length,matches:matching.length,page,pages,pageSize:f.pageSize,rows:matching.slice(start,start+f.pageSize)}
}
function historyView(clean,view,documentId,{allowMissing=false}={}){
 if(typeof documentId!=="string"||!UUID.test(documentId))throw Error("Invalid document ID");
 const selected=view.documents.find(r=>r.document.documentId===documentId);
 if(!selected){if(allowMissing)return null;throw Error("Issuance document not found")}
 const chain=view.documents.filter(r=>r.document.transactionId===selected.document.transactionId),ids=new Set(chain.map(r=>r.document.documentId));
 const events=clean.events.filter(e=>e.document?ids.has(e.document.documentId):ids.has(e.command.documentId));
 return structuredClone({environment:ENV,notice:NOTICE,selected:metadata(selected),chain,events})
}

export function searchIssuanceSimulation(ledger,resolve,input={},profile){
 const f=filters(input);return searchView(readIssuanceSimulation(ledger,resolve,profile),f)
}
export function readIssuanceDocumentHistory(ledger,resolve,documentId,profile){
 const {ledger:clean,view}=readVerifiedIssuanceSnapshot(ledger,resolve,profile);return historyView(clean,view,documentId)
}
function transactionStatuses(view,ids){
 const byId=new Map(ids.map(transactionId=>[transactionId,{transactionId,count:0,latest:null}]));
 for(const row of view.documents){
  const state=byId.get(row.document.transactionId);if(!state)continue;
  state.count++;
  if(!state.latest||row.document.number>state.latest.number)state.latest=metadata(row)
 }
 return [...byId.values()]
}
export function readIssuanceOverview(ledger,resolve,input={},documentId=null,profile,transactionIds){
 const f=filters(input);
 if(documentId!==null&&(typeof documentId!=="string"||!UUID.test(documentId)))throw Error("Invalid document ID");
 if(transactionIds!==undefined&&(!Array.isArray(transactionIds)||transactionIds.length>20||transactionIds.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(transactionIds).size!==transactionIds.length))throw Error("Invalid dashboard transaction IDs");
 const {ledger:clean,view,storage}=readIssuanceOverviewSnapshot(ledger,resolve,profile);
 return {search:searchView(view,f),storage,detail:documentId===null?null:historyView(clean,view,documentId,{allowMissing:true}),...(transactionIds===undefined?{}:{transactionStatuses:transactionStatuses(view,transactionIds)})}
}
