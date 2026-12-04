// Independent return-document candidate for issuance simulation only.
// Does not alter the journal, decide legal exemption, or enable printing.
import {reviewReturnInvoiceAmounts,issuerAtDate} from "./core.mjs";
const ENV="issuance-simulation",NOTICE="練習用・発行不可";
function exact(v,keys){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))throw Error("Invalid return issuance fields")}
function stamp(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)throw Error("Invalid issuance time");return v}
function day(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)throw Error("Invalid date");return v}
function entryShape(entry){if(!entry||!Number.isSafeInteger(entry.sequence)||entry.sequence<1||!entry.event)throw Error("Committed entry context required");return entry}
export function makeReturnIssuanceCandidate(command,context){
 exact(command,["at","recipient","roundingConfirmation"]);
 const at=stamp(command.at),issueDate=new Date(Date.parse(at)+9*3600000).toISOString().slice(0,10),recipient=command.recipient;
 if(typeof recipient!=="string"||recipient.length>200||/[\u0000-\u001f\u007f]/.test(recipient))throw Error("Invalid recipient");
 const entry=entryShape(context.entry),original=entryShape(context.originalEntry),e=entry.event,s=original.event;
 if(s.kind!=="sale"||!["reversal","partial-reversal"].includes(e.kind)||e.originalId!==s.id||e.registerId!==s.registerId||original.sequence>=entry.sequence||at<e.createdAt||issueDate<e.businessDate)throw Error("Invalid return issuance context");
 if(!Array.isArray(context.priorReturnEntries))throw Error("Prior committed return entries required");
 let last=original.sequence;
 const prior=context.priorReturnEntries.map(row=>{entryShape(row);if(row.sequence<=last||row.sequence>=entry.sequence||row.event.originalId!==s.id||row.event.registerId!==s.registerId)throw Error("Invalid prior return order or identity");last=row.sequence;return row.event});
 const review=reviewReturnInvoiceAmounts(s,prior,e),originalProfile=issuerAtDate(context.issuerHistory,s.businessDate),returnProfile=issuerAtDate(context.issuerHistory,e.businessDate);
 // Conservative initial rule: do not guess across registration/issuer changes.
 if(originalProfile.issuer.registrationNumber!==returnProfile.issuer.registrationNumber||originalProfile.issuer.name!==returnProfile.issuer.name)throw Error("Issuer change requires reviewed return flow");
 const proof=context.registrationEvidence;
 exact(proof,["environment","status","registrationNumber","validFrom","validThrough","checkedAt","reference"]);
 if(proof.environment!==ENV||proof.status!=="registered"||!/^T[0-9]{13}$/.test(proof.registrationNumber)||proof.registrationNumber!==returnProfile.issuer.registrationNumber||typeof proof.reference!=="string"||!proof.reference.trim()||proof.reference.length>200||/[\u0000-\u001f\u007f]/.test(proof.reference))throw Error("Simulated registration evidence required");
 const from=day(proof.validFrom),through=proof.validThrough===null?null:day(proof.validThrough);
 if(from>s.businessDate||from>e.businessDate||from>issueDate||through!==null&&(through<from||through<s.businessDate||through<e.businessDate||through<issueDate)||stamp(proof.checkedAt)>at)throw Error("Simulated registration outside validity");
 if(command.roundingConfirmation!==(review.requiresRoundingReview?"simulated-return-rounding-reviewed":null))throw Error("Return rounding review confirmation mismatch");
 const lines=(e.kind==="reversal"?s.cart.lines:e.lines).map(l=>{
  const taxCategory=l.taxCategory??(l.rate===8?"reduced":l.rate===10?"standard":null);
  if(!["standard","reduced","exempt","out-of-scope"].includes(taxCategory))throw Error("Invalid return line category");
  return {sku:l.sku,name:l.name,quantity:l.quantity,taxCategory,reduced:taxCategory==="reduced",gross:l.gross}
 });
 if(lines.reduce((n,l)=>n+l.gross,0)!==review.refund)throw Error("Return document line total mismatch");
 const draft={version:1,kind:"return-issuance-simulation-draft",notice:NOTICE,registrationVerified:false,issuerName:returnProfile.issuer.name,registrationNumber:proof.registrationNumber,recipient,originalId:s.id,originalDate:s.businessDate,returnId:e.id,returnDate:e.businessDate,originalSequence:original.sequence,lines,groups:review.groups,refund:review.refund,taxableGross:review.taxableGross,internalTax:review.internalTax,documentTax:review.documentTax,requiresRoundingReview:review.requiresRoundingReview,roundingConfirmation:command.roundingConfirmation,below10000TaxableGross:review.below10000TaxableGross,deliveryObligation:"not-determined"};
 const candidate={version:1,environment:ENV,notice:NOTICE,registerId:e.registerId,transactionId:e.id,sequence:entry.sequence,businessDate:e.businessDate,issueDate,createdAt:at,mode:"return",recipient,issuerEffectiveFrom:returnProfile.effectiveFrom,registrationEvidence:{...proof},taxPolicy:"original-sale-return-rate-snapshot-v1",presentationVersion:1,draft};
 if(new TextEncoder().encode(JSON.stringify(candidate)).length>512*1024)throw Error("Return issuance candidate too large");return candidate
}
export function validateReturnIssuanceCandidate(candidate,command,context){
 const expected=makeReturnIssuanceCandidate(command,context);
 if(JSON.stringify(candidate)!==JSON.stringify(expected))throw Error("Return issuance candidate mismatch");return expected
}
