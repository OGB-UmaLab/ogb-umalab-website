(()=>{"use strict";
function normalize(s){return String(s).normalize("NFKC").replace(/\r/g,"").replace(/[￥¥]/g,"¥")}
function validDate(y,m,d){y=+y;m=+m;d=+d;if(y<1900||y>2100)return "";const t=new Date(Date.UTC(y,m-1,d));return t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d?t.toISOString().slice(0,10):""}
function parse(text){const lines=normalize(text).split("\n").map(s=>s.trim()).filter(Boolean),dates=new Set(),totals=new Set(),warnings=[];
for(const l of lines){for(const m of l.matchAll(/(?:^|[^\d])((?:19|20)\d{2})\s*(?:年|[\/.-])\s*(\d{1,2})\s*(?:月|[\/.-])\s*(\d{1,2})(?:日)?(?!\d)/g)){const d=validDate(m[1],m[2],m[3]);if(d)dates.add(d)}
for(const m of l.matchAll(/令和\s*(元|\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g)){const d=validDate(2018+(m[1]==="元"?1:+m[1]),m[2],m[3]);if(d)dates.add(d)}
if(/小計|税額|税抜|対象額|お預|預り|釣銭|お釣|内税|外税|割引|値引|点数|数量/.test(l))continue;
const a=l.match(/(?:領収金額|お支払(?:い)?合計|お支払(?:い)?金額|ご請求(?:額|金額)|税込合計|総合計|合計金額|合\s*計)\s*[:：]?\s*(?:¥\s*)?(\d{1,3}(?:,\d{3})+|\d+)\s*(?:円)?\s*$/);
if(a){const n=Number(a[1].replace(/,/g,""));if(Number.isSafeInteger(n)&&n>0&&n<=999999999)totals.add(String(n))}}
if(dates.size!==1)warnings.push(dates.size?"日付候補が複数あります":"日付を特定できません");
if(totals.size!==1)warnings.push(totals.size?"合計金額候補が複数あります":"合計金額を特定できません");
const vendor=lines.slice(0,5).find(l=>l.length>=2&&l.length<=80&&/[一-龯ぁ-んァ-ンA-Za-z]/.test(l)&&!/(領収|レシート|登録番号|電話|TEL|住所|〒|合計|年月日|ありがとうございます|お買上|取引)/i.test(l)&&!/\d{4}[/年.-]\d/.test(l))||"";
return {date:dates.size===1?[...dates][0]:"",amount:totals.size===1?[...totals][0]:"",vendor,warnings}}
const api={parse,validDate};if(typeof module!=="undefined"&&module.exports)module.exports=api;else globalThis.OGBReceiptParser=api;
})();