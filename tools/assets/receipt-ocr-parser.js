(()=>{"use strict";
function normalize(s){return String(s).normalize("NFKC").replace(/\r/g,"").replace(/[￥¥]/g,"¥")}
function validDate(y,m,d){y=+y;m=+m;d=+d;if(y<1900||y>2100)return "";const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):""}
const label=String.raw`(?:領\s*収\s*金\s*額|お\s*支\s*払\s*(?:い\s*)?(?:合\s*計|金\s*額)|ご\s*請\s*求\s*(?:額|金\s*額)|税\s*込\s*合\s*計|総\s*合\s*計|合\s*計\s*金\s*額|合\s*計)`;
const value=String.raw`(?:¥\s*)?(\d{1,3}(?:,\s*\d{3})+|\d+)\s*(?:円)?`;
const totalLine=new RegExp(label+"\\s*[:：]?\\s*"+value+"\\s*$"),labelOnly=new RegExp("^"+label+"\\s*[:：]?\\s*$"),valueOnly=new RegExp("^"+value+"\\s*$");
const excluded=/小\s*計|税\s*額|税\s*抜|対象額|お預|預り|釣銭|お釣|内税|外税|割引|値引|点\s*数|数\s*量/;
function result(dates,totals,vendors){const warnings=[];if(dates.size!==1)warnings.push(dates.size?"日付候補が複数あります":"日付を特定できません");if(totals.size!==1)warnings.push(totals.size?"合計金額候補が複数あります":"合計金額を特定できません");if(vendors.size!==1)warnings.push(vendors.size?"支払先候補が複数あります":"支払先を特定できません");return {date:dates.size===1?[...dates][0]:"",amount:totals.size===1?[...totals][0]:"",vendor:vendors.size===1?[...vendors][0]:"",dateCandidates:[...dates],amountCandidates:[...totals],vendorCandidates:[...vendors],warnings}}
function parse(text){const lines=normalize(text).split("\n").map(s=>s.trim()).filter(Boolean),dates=new Set(),totals=new Set();
function addAmount(m){if(!m)return;const n=Number(m[1].replace(/[,\s]/g,""));if(Number.isSafeInteger(n)&&n>0&&n<=999999999)totals.add(String(n))}
for(let i=0;i<lines.length;i++){const l=lines[i];
for(const m of l.matchAll(/(?:^|[^\d])((?:19|20)\d{2})\s*(?:年|[\/.-])\s*(\d{1,2})\s*(?:月|[\/.-])\s*(\d{1,2})(?:日)?(?!\d)/g)){const d=validDate(m[1],m[2],m[3]);if(d)dates.add(d)}
for(const m of l.matchAll(/(令和|平成)\s*(元|\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)){const era=m[1],n=m[2]==="元"?1:+m[2],d=validDate((era==="令和"?2018:1988)+n,m[3],m[4]);if(n>=1&&d&&(era==="令和"?d>="2019-05-01":d>="1989-01-08"&&d<="2019-04-30"))dates.add(d)}
if(excluded.test(l))continue;const a=l.match(totalLine)||l.match(new RegExp("^(?:GRAND TOTAL|TOTAL AMOUNT|AMOUNT PAID|TOTAL)\\s*[:：]?\\s*"+value+"\\s*$","i"));if(a)addAmount(a);else if(labelOnly.test(l)&&i+1<lines.length)addAmount(lines[i+1].match(valueOnly))}
const vendor=lines.slice(0,5).find(l=>l.length>=2&&l.length<=80&&/[一-龯ぁ-んァ-ンA-Za-z]/.test(l)&&!/(領収|レシート|登録番号|電話|TEL|住所|〒|合\s*計|年月日|ありがとうございます|お買上|取引|令和|平成|小計)/i.test(l)&&!/\d{4}\s*[/年.-]\s*\d/.test(l)&&!/^T\s*\d{13}$/.test(l))||"";
return result(dates,totals,new Set(vendor?[vendor]:[]))}
function combine(results){const d=new Set(),a=new Set(),v=new Set();for(const r of results){for(const x of r.dateCandidates)d.add(x);for(const x of r.amountCandidates)a.add(x);for(const x of r.vendorCandidates)v.add(x)}return result(d,a,v)}
const api={parse,validDate,combine};if(typeof module!=="undefined"&&module.exports)module.exports=api;else globalThis.OGBReceiptParser=api;
})();