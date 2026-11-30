(()=>{"use strict";
const fields=["registration","payment","taxTotal","base8","basis8","tax8","base10","basis10","tax10"];
const payments=["現金","クレジットカード","デビットカード","電子マネー","QRコード決済","銀行振込","その他"];
const bases=["税込","税抜","記載なし"];
const labels={registration:"インボイス登録番号",payment:"決済方法",taxTotal:"消費税額合計",base8:"8%対象額",basis8:"8%対象額の税込・税抜",tax8:"8%税額",base10:"10%対象額",basis10:"10%対象額の税込・税抜",tax10:"10%税額"};
function normalize(s){return String(s).normalize("NFKC").replace(/\r/g,"").replace(/[￥¥]/g,"¥")}
function money(s){if(typeof s!=="string"||!/^(?:0|[1-9]\d{0,8})$/.test(s))return "";return s}
function parseMoney(s){if(!s)return "";const v=s.replace(/[,\s¥円]/g,"");return /^\d{1,9}$/.test(v)?money(String(Number(v))):""}
function empty(){return Object.fromEntries(fields.map(k=>[k,[]]))}
function finish(c){const values=Object.fromEntries(fields.map(k=>[k,c[k].length===1?c[k][0]:""]));for(const rate of ["8","10"]){if(!values["base"+rate])values["basis"+rate]="";if(c["base"+rate].length>1||c["basis"+rate].length>1){values["base"+rate]="";values["basis"+rate]=""}}return {values,candidates:c,conflicts:fields.filter(k=>c[k].length>1)}}
function parse(text){const c=empty(),add=(k,v)=>{if(v!==""&&!c[k].includes(v))c[k].push(v)},lines=normalize(text).split("\n").map(s=>s.trim()).filter(Boolean);
const amount="(?:¥\\s*)?(\\d{1,3}(?:,\\s*\\d{3})+|\\d+)\\s*(?:円)?";
const taxLine=new RegExp("^\\s*(?:内\\s*)?(?:消費税(?:額)?(?:合計)?|税額合計|合計税額)\\s*[:：]?\\s*"+amount+"\\s*$");
const rateLine=new RegExp("^\\s*(?:軽減税率\\s*)?(8|10)\\s*%\\s*(?:対象(?:額|金額|合計)?|課税対象(?:額|金額)?|税込(?:額|金額|合計)?|税抜(?:額|金額|合計)?|税額|消費税(?:額)?)\\s*(?:[（(]\\s*(税込|税抜)\\s*[）)])?\\s*[:：]?\\s*"+amount+"\\s*$");
for(const l of lines){
for(const m of l.matchAll(/(?:^|[^A-Za-z0-9])T\s*(\d(?:\s*\d){12})(?!\s*\d)/gi))add("registration","T"+m[1].replace(/\s/g,""));
if(!/8\s*%|10\s*%|税率/.test(l)){const a=l.match(taxLine);if(a)add("taxTotal",parseMoney(a[1]))}
const a=l.match(rateLine);if(a){const rate=a[1],n=parseMoney(a[3]);if(n!==""){if(/^\s*(?:軽減税率\s*)?(?:8|10)\s*%\s*(?:税額|消費税)/.test(l))add("tax"+rate,n);else{add("base"+rate,n);add("basis"+rate,a[2]||(/税込/.test(l)?"税込":/税抜/.test(l)?"税抜":"記載なし"))}}}
const p=l.match(/^(?:お?支払(?:い)?方法|決済(?:方法|種別)|支払区分)\s*[:：]?\s*(現金|クレジットカード|クレジット|デビットカード|デビット|電子マネー|QRコード決済|QR決済|銀行振込|振込)\s*$/i);
if(p){const v=p[1];add("payment",({"クレジット":"クレジットカード","デビット":"デビットカード","QR決済":"QRコード決済","振込":"銀行振込"})[v]||v)}
}
return finish(c)}
function combine(results){const c=empty();for(const r of results){for(const k of fields)for(const v of r.candidates[k]||[])if(!c[k].includes(v))c[k].push(v)}return finish(c)}
function validate(v,total){if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).length!==fields.length||fields.some(k=>typeof v[k]!=="string"))throw Error("税情報の形式が不正です。");const out={};for(const k of fields){let s=v[k];if(k==="registration"){if(s&&!/^T\d{13}$/.test(s))throw Error("登録番号はTと13桁の数字で入力してください。")}else if(k==="payment"){if(s&&!payments.includes(s))throw Error("決済方法を選択してください。")}else if(k.startsWith("basis")){if(s&&!bases.includes(s))throw Error("税込・税抜の区分を確認してください。")}else if(s&&!money(s))throw Error(labels[k]+"は0以上の整数で入力してください。");out[k]=s}
for(const rate of ["8","10"]){if(!!out["base"+rate]!==!!out["basis"+rate])throw Error(rate+"%対象額と税込・税抜区分を確認してください。")}
const warnings=[];const n=Number(total);for(const k of ["taxTotal","base8","tax8","base10","tax10"])if(out[k]!==""&&Number(out[k])>n)warnings.push(labels[k]+"が支払総額を超えています。");if(out.taxTotal!==""&&out.tax8!==""&&out.tax10!==""&&Number(out.tax8)+Number(out.tax10)!==Number(out.taxTotal))warnings.push("8%・10%税額の合計が消費税額合計と一致しません。");if(out.base8!==""&&out.base10!==""&&out.basis8==="税込"&&out.basis10==="税込"&&Number(out.base8)+Number(out.base10)>n)warnings.push("税込対象額の合計が支払総額を超えています。");return {values:out,warnings}}
const api={fields,payments,bases,labels,parse,combine,validate};if(typeof module!=="undefined"&&module.exports)module.exports=api;else globalThis.OGBReceiptTax=api;
})();