// Read-only practice print layout. No issuance, output request or printer action.
// All displayed values come from the replay-validated persisted document.
import {readIssuanceDocumentHistory} from "./issuance-search.mjs";
const NOTICE="練習用・発行不可",labels={receipt:"領収書",standard:"適格請求書（試験）",simplified:"適格簡易請求書（試験）",return:"適格返還請求書（試験）"},taxLabels={standard:"標準税率10%",reduced:"軽減税率8%",exempt:"非課税","out-of-scope":"不課税"},statusLabels={current:"現行",superseded:"訂正済み",cancelled:"取消済み"};
const paperOptions=Object.freeze({"58":{paperWidth:58,defaultWidth:48,minWidth:40,maxWidth:54},"80":{paperWidth:80,defaultWidth:72,minWidth:48,maxWidth:76},a4:{paperWidth:210,defaultWidth:190,minWidth:150,maxWidth:190}});
export function issuancePrintPaper(paper,width){
 if(typeof paper!=="string"||!Object.hasOwn(paperOptions,paper))throw Error("Unsupported paper");
 const p=paperOptions[paper],contentWidth=width===undefined?p.defaultWidth:width;
 if(!Number.isInteger(contentWidth)||contentWidth<p.minWidth||contentWidth>p.maxWidth)throw Error("Invalid printable width");
 return {paper,paperWidth:p.paperWidth,contentWidth}
}
// Device-local preferences, deliberately excluded from the issuance ledger and backup.
export function defaultIssuancePrintPreferences(){return {version:1,paper:"80",widths:{"58":48,"80":72,a4:190}}}
function exactKeys(v,keys){return !!v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))}
export function validateIssuancePrintPreferences(v){
 if(!exactKeys(v,["version","paper","widths"])||v.version!==1||!exactKeys(v.widths,["58","80","a4"]))throw Error("Invalid print preferences");
 issuancePrintPaper(v.paper);
 return {version:1,paper:v.paper,widths:Object.fromEntries(["58","80","a4"].map(k=>[k,issuancePrintPaper(k,v.widths[k]).contentWidth]))}
}
export function updateIssuancePrintPreferences(v,paper,width){
 const clean=validateIssuancePrintPreferences(v),layout=issuancePrintPaper(paper,width===undefined?clean.widths[paper]:width);
 return {...clean,paper,widths:{...clean.widths,[paper]:layout.contentWidth}}
}
export function makeIssuancePrintModel(ledger,resolve,documentId,{paper="80",contentWidth}={}){
 return layoutVerifiedIssuanceHistory(readIssuanceDocumentHistory(ledger,resolve,documentId),documentId,{paper,contentWidth})
}
// The caller must obtain history directly from the verified journal read API.
// This function is a presentation adapter, not a validator of arbitrary imports.
export function layoutVerifiedIssuanceHistory(history,documentId,{paper="80",contentWidth}={}){
 const layout=issuancePrintPaper(paper,contentWidth);
 if(history?.environment!=="issuance-simulation"||history.notice!==NOTICE||history.selected?.documentId!==documentId)throw Error("Verified issuance history required");
 const row=history.chain.find(x=>x.document.documentId===documentId),d=row?.document;
 if(!d||d.environment!=="issuance-simulation"||d.notice!==NOTICE||!Object.hasOwn(labels,d.mode)||!Object.hasOwn(statusLabels,row.status))throw Error("Invalid practice document context");
 const draft=d.draft,refund=d.mode==="return";
 // Preserve immutable historical amounts. The renderer does not recompute tax.
 const groups=(refund?draft.groups:[...draft.taxable,...draft.nonTaxable]).map(g=>({category:g.taxCategory,label:taxLabels[g.taxCategory],rate:g.rate,gross:g.gross,tax:refund?g.documentTax:g.tax,...(refund?{internalTax:g.internalTax,difference:g.difference}:{})}));
 return {environment:"issuance-simulation",notice:NOTICE,layout,title:labels[d.mode],status:row.status,statusLabel:statusLabels[row.status],number:d.documentNumber,documentId:d.documentId,transactionId:d.transactionId,transactionSequence:d.sequence,transactionDate:d.businessDate,issueDate:d.issueDate,issuerName:draft.issuerName,registrationNumber:draft.registrationNumber,recipient:d.recipient||"無記名",revisionOf:d.revisionOf,originalId:refund?draft.originalId:null,originalDate:refund?draft.originalDate:null,lines:draft.lines.map(l=>({name:l.name,sku:l.sku,quantity:l.quantity,category:l.taxCategory,label:taxLabels[l.taxCategory],reduced:l.reduced,gross:l.gross})),groups,total:refund?draft.refund:draft.total,tax:refund?draft.documentTax:draft.tax,amountLabel:refund?"返還額":"税込合計",payment:refund?null:{...draft.payment},roundingReview:refund?{required:draft.requiresRoundingReview,internalTax:draft.internalTax,documentTax:draft.documentTax,confirmation:draft.roundingConfirmation}:null}
}
const yen=n=>new Intl.NumberFormat("ja-JP").format(n)+"円";
export function renderIssuancePrint(container,ledger,resolve,documentId,options={}){
 return renderIssuancePrintModel(container,makeIssuancePrintModel(ledger,resolve,documentId,options))
}
export function renderIssuancePrintModel(container,m){
 if(m?.environment!=="issuance-simulation"||m.notice!==NOTICE)throw Error("Practice print model required");
 const layout=issuancePrintPaper(m.layout.paper,m.layout.contentWidth);
 if(layout.paperWidth!==m.layout.paperWidth)throw Error("Invalid paper width");
 const doc=container.ownerDocument;
 const el=(tag,text,cls)=>{const x=doc.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
 const article=el("article",undefined,"issuance-print-paper");article.dataset.paper=m.layout.paper;
 article.dataset.width=String(m.layout.contentWidth);
 // Width classes are defined in external CSS, compatible with strict CSP.
 article.classList.add("issuance-width-"+m.layout.contentWidth);
 const block=(title,rows)=>{const section=el("section",undefined,"issuance-print-block");section.append(el("h3",title));for(const [label,value] of rows){const r=el("div",undefined,"issuance-print-pair");r.append(el("span",label),el("span",String(value)));section.append(r)}article.append(section)};
 article.append(el("p",NOTICE,"issuance-print-warning"),el("h2",m.title),el("p","帳票状態："+m.statusLabel,"issuance-print-warning"));
 block("発行情報",[["発行番号",m.number],["発行日",m.issueDate],["取引日",m.transactionDate],["取引番号",String(m.transactionSequence)],["取引ID",m.transactionId],["発行者",m.issuerName],...(m.registrationNumber?[["架空登録番号",m.registrationNumber]]:[]),["宛名",m.recipient],...(m.revisionOf?[["訂正元帳票ID",m.revisionOf]]:[]),...(m.originalId?[["元取引日",m.originalDate],["元取引ID",m.originalId]]:[])]);
 const section=el("section",undefined,"issuance-print-block");section.append(el("h3","明細"));
 for(const line of m.lines){const item=el("div",undefined,"issuance-print-line");item.append(el("p",line.name),el("p","商品コード："+line.sku),el("p","数量 "+line.quantity+" ／ "+line.label+(line.reduced?"（軽減対象）":"")),el("p",yen(line.gross),"issuance-print-amount"));section.append(item)}article.append(section);
 block("税区分別内訳",m.groups.flatMap(g=>[[g.label+" 対象額",yen(g.gross)],[g.label+" 税額",yen(g.tax)],...(m.roundingReview&&g.difference!==0?[["内部配分税額",yen(g.internalTax)],["税額差",yen(g.difference)]]:[])]));
 block("合計",[[m.amountLabel,yen(m.total)],["消費税額",yen(m.tax)],...(m.payment?[["お預り",yen(m.payment.received)],["お釣り",yen(m.payment.change)]]:[]),...(m.roundingReview?.required?[["端数差","試験確認済み・元取引の税額変更なし"]]:[])]);
 article.append(el("p",NOTICE+"｜実際の交付・支払証明には使用できません。","issuance-print-warning"));container.replaceChildren(article);return m
}
