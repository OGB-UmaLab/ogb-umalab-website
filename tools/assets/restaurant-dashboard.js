"use strict";
// Dashboard read-only calculations use the same pure validation and aggregation routines as the original tools at this revision.
(()=>{
const daily=(()=>{
"use strict";
const $=id=>document.getElementById(id),nf=new Intl.NumberFormat("ja-JP"),key="ogb-restaurant-daily-v1",max=9007199254740991n,types=["ランチ","ディナー","その他"],methods=["現金","カード","QR決済","その他"],fields=["cash","card","qr","other","customers"],week=["日","月","火","水","木","金","土"],header=["営業日","売上目標","営業区分",...methods,"客数"];
let reports=[],result=null,rev=0;
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-01-01"||v>"9999-12-31")throw Error("営業日を確認してください。");const d=new Date(v+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error("存在しない営業日です。");return v}
function amount(v){if(typeof v!=="string"||!/^\d{1,9}$/.test(v.trim())||BigInt(v.trim())>100000000n)throw Error("金額・客数は0～1億の整数で入力してください。");return BigInt(v.trim())}
function add(a,b){const n=a+b;if(n>max)throw Error("合計が大きすぎます。");return n}
function validate(r){if(!r||!Array.isArray(r.sessions)||!r.sessions.length||r.sessions.length>3)throw Error("営業区分を選択してください。");date(r.date);amount(r.target);const seen=new Set();for(const s of r.sessions){if(!s||!types.includes(s.type)||seen.has(s.type))throw Error("営業区分が重複または不正です。");seen.add(s.type);const v=fields.map(f=>amount(s[f]));if(v.slice(0,4).reduce((a,b)=>a+b,0n)>0n&&!v[4])throw Error(s.type+"の客数を入力してください。")}return r}
function validateReports(list){if(!Array.isArray(list)||list.length>1000)throw Error("日報は1,000営業日以内です。");const seen=new Set();for(const r of list){validate(r);if(seen.has(r.date))throw Error("営業日が重複しています。");seen.add(r.date)}return list}
function session(s){const v=fields.map(f=>amount(s[f]));return {type:s.type,pay:v.slice(0,4),sales:v.slice(0,4).reduce(add,0n),customers:v[4]}}
function bucket(){return {n:0,sales:0n,customers:0n,target:0n,targetSales:0n,pay:[0n,0n,0n,0n]}}
function accumulate(b,x){b.n++;b.sales=add(b.sales,x.sales);b.customers=add(b.customers,x.customers);for(let i=0;i<4;i++)b.pay[i]=add(b.pay[i],x.pay[i]);if(x.target>0n){b.target=add(b.target,x.target);b.targetSales=add(b.targetSales,x.sales)}return b}
function summarize(list){validateReports(list);const total=bucket(),byType=types.map(t=>({...bucket(),label:t})),byWeek=week.map(w=>({...bucket(),label:w})),months=new Map(),days=[];for(const r of [...list].sort((a,b)=>a.date.localeCompare(b.date))){const d={...bucket(),date:r.date};for(const s of r.sessions){const x=session(s);accumulate(d,x);accumulate(byType[types.indexOf(s.type)],x)}d.n=1;d.target=amount(r.target);d.targetSales=d.target?d.sales:0n;accumulate(total,d);accumulate(byWeek[new Date(r.date+"T00:00:00Z").getUTCDay()],d);const m=r.date.slice(0,7);if(!months.has(m))months.set(m,{...bucket(),label:m});accumulate(months.get(m),d);days.push(d)}return {total,days,byType,byWeek,months:[...months.values()]}}
function rate(a,b){if(!b)return "—";const n=(a*10000n+b/2n)/b;return nf.format(n/100n)+"."+String(n%100n).padStart(2,"0")+"%"}
function yen(v){return nf.format(v)+"円"}
function avg(a,b){return b?yen(a/BigInt(b)):"—"}

return {summarize};
})();
const reservation=(()=>{
"use strict";
const $=id=>document.getElementById(id),key="ogb-restaurant-reservation-ledger-v1",nf=new Intl.NumberFormat("ja-JP"),states=["予約確定","来店済","キャンセル","無断キャンセル"],fields=["ref","kind","state","start","end","party","tableNo","actualStart","actualEnd","actualParty"];
let days=[],items=[],editing=null,result=null,revision=0;
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-01-01"||v>"2100-12-31"||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error("営業日を確認してください。");return v}
function today(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function minute(v){if(typeof v!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error("時刻を確認してください。");return Number(v.slice(0,2))*60+Number(v.slice(3))}
function clock(m){return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0")}
function num(v){if(typeof v!=="string"||!/^\d{1,4}$/.test(v)||+v<1||+v>1000)throw Error("人数・座席数は1～1,000の整数で入力してください。");return +v}
function identifier(v,optional=false){if(typeof v!=="string"||v.length>40||(!optional&&!v.trim())||v&&!/^[a-zA-Z0-9０-９Ａ-Ｚａ-ｚ_-]+$/.test(v))throw Error("識別番号・席番号は英数字・ハイフン・下線で入力してください。");return v}
function uid(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(v))throw Error("IDを確認してください。");return v}
function validateDays(a){if(!Array.isArray(a)||a.length>1000)throw Error("営業日は1,000件までです。");const m=new Map();for(const x of a){const d=date(x.date),o=minute(x.opening),c=minute(x.closing);num(x.capacity);if(o>=c||m.has(d))throw Error("営業時間・営業日の重複を確認してください。");m.set(d,x)}return m}
function interval(s,e,p,d){const a=minute(s),b=minute(e),n=num(p);if(a>=b||a<minute(d.opening)||b>minute(d.closing))throw Error("時間は営業範囲内で、退店は入店より後にしてください。");return {a,b,n}}
function validate(a,ds){const m=validateDays(ds),seen=new Set(),refs=new Set();if(!Array.isArray(a)||a.length>10000)throw Error("予約・来店は10,000件までです。");for(const x of a){const k=uid(x.id),d=m.get(date(x.date)),ref=identifier(x.ref),table=identifier(x.tableNo,true);if(!d||seen.has(k)||refs.has(x.date+"|"+ref)||!["予約","予約なし"].includes(x.kind)||!states.includes(x.state)||fields.some(f=>typeof x[f]!=="string"))throw Error("予約番号の重複・営業日・区分を確認してください。");if(x.kind==="予約")interval(x.start,x.end,x.party,d);else if(x.state!=="来店済"||x.start||x.end||x.party)throw Error("予約なしは実績のみ登録してください。");if(x.state==="来店済")interval(x.actualStart,x.actualEnd,x.actualParty,d);else if(x.actualStart||x.actualEnd||x.actualParty)throw Error("来店済以外に実績を登録できません。");seen.add(k);refs.add(x.date+"|"+ref)}return m}
function summarize(d,list){const o=minute(d.opening),c=minute(d.closing),cap=num(d.capacity),plan=[],actual=[];let booked=0,walkin=0,confirmed=0,cancel=0,noShow=0;for(const x of list){if(x.kind==="予約"&&["予約確定","来店済"].includes(x.state)){plan.push({...interval(x.start,x.end,x.party,d),id:x.id,table:x.tableNo});confirmed+=+x.party}if(x.state==="来店済"){actual.push({...interval(x.actualStart,x.actualEnd,x.actualParty,d),id:x.id,table:x.tableNo});if(x.kind==="予約")booked+=+x.actualParty;else walkin+=+x.actualParty}if(x.state==="キャンセル")cancel++;if(x.state==="無断キャンセル")noShow++}
function metric(a){const diff=new Int32Array(1441),conflicts=new Set(),tables=new Map();let seatMinutes=0;for(const x of a){diff[x.a]+=x.n;diff[x.b]-=x.n;seatMinutes+=(x.b-x.a)*x.n;if(x.table){if(!tables.has(x.table))tables.set(x.table,[]);tables.get(x.table).push(x)}}for(const t of tables.values()){t.sort((a,b)=>a.a-b.a);let max=null;for(const x of t){if(max&&max.b>x.a){conflicts.add(max.id);conflicts.add(x.id)}if(!max||x.b>max.b)max=x}}const occ=new Int32Array(1440);let n=0,peak=0,over=0;for(let i=o;i<c;i++){n+=diff[i];occ[i]=n;peak=Math.max(peak,n);if(n>cap)over++}return {occ,peak,over,conflicts,rate:seatMinutes/(cap*(c-o))*100}}
const p=metric(plan),a=metric(actual),slots=[];for(let i=o;i<c;i+=30){const e=Math.min(i+30,c);let pp=0,aa=0;for(let j=i;j<e;j++){pp=Math.max(pp,p.occ[j]);aa=Math.max(aa,a.occ[j])}slots.push({start:i,end:e,planned:pp,actual:aa})}return {p,a,slots,cap,booked,walkin,confirmed,cancel,noShow}}

return {validate,summarize};
})();
const expiry=(()=>{
"use strict";
const $=id=>document.getElementById(id),key="ogb-restaurant-expiry-waste-v1",nf=new Intl.NumberFormat("ja-JP"),units={g:["g",1n],kg:["g",1000n],ml:["ml",1n],L:["ml",1000n],"個":["個",1n]},kinds=["消費期限","賞味期限","店舗管理期限","期限不明"],reasons=["期限超過","品質劣化","過剰仕入","破損","その他"];
let foods=[],items=[],movements=[],editing=null,result=null,revision=0;
function id(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(v)||["__proto__","constructor","prototype"].includes(v))throw Error("IDを確認してください。");return v}
function name(v){if(typeof v!=="string"||!v.trim()||v.length>100||/[\r\n\t]/.test(v))throw Error("名称を確認してください。");return v.trim()}
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-01-01"||v>"2100-12-31"||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error("日付を確認してください。");return v}
function today(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function dec(v){if(typeof v!=="string"||!/^\d{1,8}(?:\.\d{1,2})?$/.test(v))throw Error("数量は小数第2位までです。");const [a,b=""]=v.split("."),n=BigInt(a)*100n+BigInt(b.padEnd(2,"0"));if(n<=0n)throw Error("数量は正の値にしてください。");return n}
function moneyInput(v){if(typeof v!=="string"||!/^\d{1,9}$/.test(v)||BigInt(v)>100000000n)throw Error("仕入額は0～1億円の整数です。");return BigInt(v)}
function unit(v){if(!Object.hasOwn(units,v))throw Error("単位を確認してください。");return units[v]}
function raw(n){return String(n/100n)+(n%100n?"."+String(n%100n).padStart(2,"0").replace(/0$/,""):"")}
function fmt(n){const [a,b]=raw(n).split(".");return nf.format(BigInt(a))+(b?"."+b:"")}
function money(n){return nf.format(n)+"円"}
function estimate(cost,waste,amount){return (cost*waste+amount/2n)/amount}
function validateFoods(a){if(!Array.isArray(a)||a.length>1000)throw Error("食材は1,000件までです。");const m=new Map(),ns=new Set();for(const x of a){const k=id(x.id),n=name(x.name);if(m.has(k)||ns.has(n)||!["g","ml","個"].includes(x.base))throw Error("食材ID・名称・単位の重複を確認してください。");m.set(k,{id:k,name:n,base:x.base});ns.add(n)}return m}
function readBook(b){if(!b||b.version!==1||!Array.isArray(b.ingredients)||!b.ingredients.length||b.ingredients.length>500)throw Error("食材登録済みの台帳を読み込んでください。");return [...validateFoods(b.ingredients.map(x=>({id:x.id,name:x.name,base:unit(x.unit)[0]}))).values()]}
function validateState(fs,ls,ms){const f=validateFoods(fs),l=new Map(),seen=new Set();if(!Array.isArray(ls)||ls.length>2000||!Array.isArray(ms)||ms.length>10000)throw Error("ロット2,000件・使用廃棄10,000件までです。");for(const x of ls){const k=id(x.id),food=f.get(id(x.food)),n=name(x.lotName),[base]=unit(x.unit),received=date(x.received);if(!food||food.base!==base||l.has(k)||!kinds.includes(x.kind)||seen.has(x.food+"|"+n))throw Error("ロット名・食材・単位・区分を確認してください。");if(x.kind==="期限不明"){if(x.expiry!=="")throw Error("期限不明の場合は期限日を空欄にしてください。")}else if(date(x.expiry)<received)throw Error("期限日は入荷日以降を指定してください。");const amount=dec(x.amount);moneyInput(x.cost);l.set(k,{x,amount,used:0n});seen.add(x.food+"|"+n)}const mids=new Set();for(const x of ms){const k=id(x.id),a=l.get(id(x.lot));if(!a||mids.has(k)||date(x.date)<a.x.received||!["使用","廃棄"].includes(x.kind)||x.kind==="廃棄"&&!reasons.includes(x.reason)||x.kind==="使用"&&x.reason!=="")throw Error("使用・廃棄記録のロット・日付・理由を確認してください。");a.used+=dec(x.amount);if(a.used>a.amount)throw Error("ロットの入荷量を超える使用・廃棄は登録できません。");mids.add(k)}return {f,l}}
function summarize(fs,ls,ms,from,asof,days){date(from);date(asof);if(from>asof)throw Error("集計開始日は確認日以前にしてください。");if(![1,3,7,14].includes(days))throw Error("期限接近日数を確認してください。");const {f,l}=validateState(fs,ls,ms),rows=[],byReason=new Map(reasons.map(r=>[r,0n])),foodTotals=new Map();let total=0n;const byLot=new Map();for(const m of ms){if(!byLot.has(m.lot))byLot.set(m.lot,[]);byLot.get(m.lot).push(m)}for(const x of ls){if(x.received>asof)continue;const lot=l.get(x.id),food=f.get(x.food),factor=unit(x.unit)[1],a=lot.amount;let balance=a,waste=0n;const rb=new Map();for(const m of byLot.get(x.id)||[]){if(m.date>asof)continue;const v=dec(m.amount);balance-=v;if(m.kind==="廃棄"&&m.date>=from){waste+=v;rb.set(m.reason,(rb.get(m.reason)||0n)+v)}}const cost=moneyInput(x.cost),value=estimate(cost,waste,a);total+=value;for(const [k,v] of rb)byReason.set(k,byReason.get(k)+estimate(cost,v,a));const d=x.expiry?(Date.parse(x.expiry)-Date.parse(asof))/86400000:null,status=balance===0n?"残量なし":d===null?"期限不明":d<0?"期限超過":d===0?"期限当日":d<=days?"期限接近":"期限まで "+d+"日";rows.push({x,food,balance,waste,value,status});const t=foodTotals.get(food.id)||{id:food.id,name:food.name,unit:food.base,balance:0n,waste:0n};t.balance+=balance*factor;t.waste+=waste*factor;foodTotals.set(food.id,t)}rows.sort((a,b)=>(a.x.expiry||"9999").localeCompare(b.x.expiry||"9999")||a.x.received.localeCompare(b.x.received));return {rows,total,byReason,foodTotals:[...foodTotals.values()]}}

return {summarize};
})();
const shift=(()=>{
"use strict";
const $=id=>document.getElementById(id),nf=new Intl.NumberFormat("ja-JP"),key="ogb-restaurant-shifts-v1",kinds=["plan","actual"],sessions=["ランチ","ディナー","通し・その他"],moneyFields=["salesPlan","salesActual","foodPlan","foodActual"],max=9007199254740991n;
let items=[],monthly={},editing=null,activeMonth="",result=null,revision=0;
function date(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-01-01"||v>"9999-12-30")throw Error("勤務日を確認してください。");const d=new Date(v+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error("勤務日が不正です。");return d}
function month(v){if(typeof v!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(v)||v<"1900-01"||v>"9999-12")throw Error("対象月を確認してください。");return v}
function integer(v,limit=100000000n){if(typeof v!=="string"||!/^\d{1,16}$/.test(v.trim())||BigInt(v.trim())>limit)throw Error("0以上の整数を範囲内で入力してください。");return BigInt(v.trim())}
function name(v){if(typeof v!=="string"||!v.trim()||v.length>60||/[\r\n\t]/.test(v))throw Error("担当者名を確認してください。");return v.trim()}
function time(v){if(typeof v!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw Error("時刻を確認してください。");const [h,m]=v.split(":").map(Number);return h*60+m}
function bounded(v){if(v>max||v< -max)throw Error("合計額が大きすぎます。");return v}
function measure(r){if(!r||typeof r.id!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(r.id)||!kinds.includes(r.kind)||!sessions.includes(r.session)||typeof r.overnight!=="boolean")throw Error("勤務明細の形式を確認してください。");const day=date(r.date),staff=name(r.staff),start=time(r.start),end=time(r.end)+(r.overnight?1440:0),duration=end-start;if(duration<=0||duration>1440)throw Error("開始・終了時刻と翌日設定を確認してください。");if(r.overnight){const next=new Date(day.getTime()+86400000).toISOString().slice(0,10);if(next.slice(0,7)!==r.date.slice(0,7)&&end>1440)throw Error("月をまたぐ勤務は月末で分割してください。")}const rest=integer(r.break,1440n);if(rest>=BigInt(duration))throw Error("休憩は勤務時間未満にしてください。");const minutes=BigInt(duration)-rest,rate=integer(r.rate),extra=integer(r.extra),cost=bounded((minutes*rate+59n)/60n+extra),base=day.getTime()/60000;return {...r,staff,minutes,cost,from:base+start,to:base+end}}
function validate(list){if(!Array.isArray(list)||list.length>5000)throw Error("勤務明細は5,000件以内です。");const ids=new Set(),groups=new Map(),rows=[];for(const r of list){const x=measure(r);if(ids.has(x.id))throw Error("勤務IDが重複しています。");ids.add(x.id);rows.push(x);const k=JSON.stringify([x.staff,x.kind]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}for(const g of groups.values()){g.sort((a,b)=>a.from-b.from);let end=-Infinity;for(const x of g){if(x.from<end)throw Error(x.staff+"：同じ予定／実績区分で勤務時間が重複しています。");end=x.to}}return rows}
function bucket(){return {plan:{n:0,minutes:0n,cost:0n},actual:{n:0,minutes:0n,cost:0n}}}
function add(b,x){const t=b[x.kind];t.n++;t.minutes=bounded(t.minutes+x.minutes);t.cost=bounded(t.cost+x.cost)}
function summarize(list,m,values){month(m);const rows=validate(list).filter(x=>x.date.slice(0,7)===m).sort((a,b)=>a.from-b.from||a.staff.localeCompare(b.staff,"ja")),total=bucket(),staff=new Map(),bySession=new Map(sessions.map(s=>[s,bucket()]));for(const x of rows){add(total,x);if(!staff.has(x.staff))staff.set(x.staff,bucket());add(staff.get(x.staff),x);add(bySession.get(x.session),x)}const read=k=>values[k]===""?null:integer(values[k],max),rates=kinds.map((kind,i)=>{const sales=read(i?"salesActual":"salesPlan"),food=read(i?"foodActual":"foodPlan"),labor=total[kind].n?total[kind].cost:null;return {kind,sales,food,labor,laborRate:ratio(labor,sales),foodRate:ratio(food,sales),fl:ratio(labor===null||food===null?null:bounded(labor+food),sales)}});return {rows,total,staff,bySession,rates}}
function ratio(a,b){if(a===null||b===null||!b)return null;return (a*10000n+b/2n)/b}
function pct(n){return n===null?"—":nf.format(n/100n)+"."+String(n%100n).padStart(2,"0")+"%"}
function yen(v){return v===null?"—":nf.format(v)+"円"}
function hours(v){return nf.format(v/60n)+"時間"+String(v%60n)+"分"}

return {validate};
})();
const stock=(()=>{
"use strict";
const $=id=>document.getElementById(id),nf=new Intl.NumberFormat("ja-JP"),key="ogb-restaurant-stock-v1",bookKey="ogb-restaurant-recipe-book-v1",tempKey=key+"-tab",max=1000000000000000n;
const units={g:["g",1n],kg:["g",1000n],ml:["ml",1n],L:["ml",1000n],"個":["個",1n]},fields=["opening","received","used","waste","physical","incoming","buffer","pack"],labels=["期首在庫","入荷実績","通常使用","追加廃棄","実棚在庫","入荷予定","安全在庫","発注単位"];
let book=null,stocks={},plans={},result=null,rev=0;
function id(v){if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(v)||["__proto__","constructor","prototype"].includes(v))throw Error("台帳IDが不正です。");return v}
function name(v){if(typeof v!=="string"||!v.trim()||v.length>100||/[\r\n\t]/.test(v))throw Error("名称を確認してください。");return v.trim()}
function dec(v,positive=false){if(typeof v!=="string"||!/^\d{1,13}(?:\.\d{1,2})?$/.test(v.trim()))throw Error("数量は0以上・小数第2位までの数字で入力してください。");const [a,b=""]=v.trim().split("."),n=BigInt(a)*100n+BigInt(b.padEnd(2,"0"));if(n>max||(positive&&!n))throw Error("数量が範囲外です。");return n}
function int(v,positive=false){if(typeof v!=="string"||!/^\d{1,9}$/.test(v.trim()))throw Error("金額・食数は整数で入力してください。");const n=BigInt(v.trim());if(n>100000000n||(positive&&!n))throw Error("金額・食数が範囲外です。");return n}
function bounded(n){if(n>max||n< -max)throw Error("合計が大きすぎます。");return n}
function ceil(n,d){return (n+d-1n)/d}
function raw(n){const sign=n<0n?"-":"";if(n<0n)n=-n;return sign+String(n/100n)+(n%100n?"."+String(n%100n).padStart(2,"0").replace(/0$/,""):"")}
function fmt(n){if(n===null)return "—";const s=raw(n),[a,b]=s.split(".");return nf.format(BigInt(a))+(a==="-0"?"": "")+(b?"."+b:"")}
function fmtQty(n){if(n===null)return "—";if(n<0n)return "-"+fmt(-n);return fmt(n)}
function checkBook(x){if(!x||x.version!==1||!Array.isArray(x.ingredients)||!Array.isArray(x.recipes)||!x.ingredients.length||x.ingredients.length>500||!x.recipes.length||x.recipes.length>200)throw Error("食材とレシピを登録済みの台帳が必要です。");const names=new Set(),map=new Map(),rnames=new Set(),rids=new Set();for(const i of x.ingredients){const k=id(i.id),n=name(i.name),u=units[i.unit];if(!Object.hasOwn(units,i.unit)||map.has(k)||names.has(n))throw Error("食材の単位・ID・名称を確認してください。");const pack=bounded(dec(i.amount,true)*u[1]),price=int(i.price),yieldRate=dec(i.yield,true);if(yieldRate>10000n)throw Error("使用可能率は100%以下です。");names.add(n);map.set(k,{id:k,name:n,unit:u[0],pack,price,yieldRate})}for(const r of x.recipes){const k=id(r.id),n=name(r.name);if(rids.has(k)||rnames.has(n)||!Array.isArray(r.lines)||!r.lines.length||r.lines.length>100)throw Error("レシピの名称・ID・食材を確認してください。");int(r.portions,true);int(r.price);int(r.extra);rids.add(k);rnames.add(n);const seen=new Set();for(const l of r.lines){const i=map.get(id(l.id));if(!i||i.unit!==l.unit||seen.has(l.id))throw Error("レシピの食材・基準単位が一致しません。");dec(l.used,true);seen.add(l.id)}}return map}
function blankStock(i){return {opening:"",received:"",used:"",waste:"",physical:"",incoming:"",buffer:"",pack:raw(i.pack)}}
function mergeBook(old,oldStocks,oldPlans,next){const nm=checkBook(next),om=old?checkBook(old):new Map(),ns={},np={},removed=[];for(const [k,i] of nm){const p=om.get(k);ns[k]=p&&p.unit===i.unit&&oldStocks[k]?{...oldStocks[k]}:blankStock(i);if(p&&p.unit!==i.unit)removed.push(i.name+"（基準単位変更）")}for(const [k,i] of om)if(!nm.has(k))removed.push(i.name+"（食材削除）");for(const r of next.recipes)np[r.id]=old&&old.recipes.some(o=>o.id===r.id)?oldPlans[r.id]??"":"";
if(old)for(const r of old.recipes)if(!next.recipes.some(n=>n.id===r.id))removed.push(r.name+"（メニュー削除）");return {book:next,stocks:ns,plans:np,removed}}
function summarize(b,s,p){const map=checkBook(b),needed=new Map([...map.keys()].map(k=>[k,0n]));for(const r of b.recipes){const count=int(p[r.id]);const portions=int(r.portions,true);for(const l of r.lines){const i=map.get(l.id);needed.set(l.id,bounded(needed.get(l.id)+ceil(dec(l.used,true)*count*10000n,portions*i.yieldRate)))}}let wasteTotal=0n,orderCount=0,blocked=0;const rows=[];for(const [k,i] of map){const v=s[k];if(!v)throw Error(i.name+"：在庫入力がありません。");let n;try{n=Object.fromEntries(fields.map(f=>[f,f==="physical"&&v[f]===""?null:dec(v[f],f==="pack")]))}catch(e){throw Error(i.name+"："+e.message)}const balance=bounded(n.opening+n.received-n.used-n.waste),stock=n.physical===null?balance:n.physical,diff=n.physical===null?null:bounded(n.physical-balance),need=needed.get(k),wasteValue=bounded(ceil(n.waste*i.price,i.pack)),gap=stock<0n?null:bounded(need+n.buffer-stock-n.incoming),short=gap===null?null:gap>0n?gap:0n,packs=short===null?null:ceil(short,n.pack),order=packs===null?null:bounded(packs*n.pack);wasteTotal=bounded(wasteTotal+wasteValue);if(packs===null)blocked++;else if(packs>0n)orderCount++;rows.push({...i,need,balance,stock,diff,incoming:n.incoming,buffer:n.buffer,short,packs,order,waste:n.waste,wasteValue,status:packs===null?"帳簿負在庫・要確認":balance<0n?"帳簿負在庫・実棚採用":diff!==null&&diff!==0n?"棚卸差異あり":packs>0n?"発注候補":"不足なし"})}return {rows,wasteTotal,orderCount,blocked}}

return {summarize};
})();
const monthly=(()=>{function parseCSV(text){const rows=[];let row=[],cell="",state="start";const push=()=>{row.push(cell);if(row.some(x=>x!==""))rows.push(row);row=[];cell="";state="start"};text=text.replace(/^\uFEFF/,"");for(let i=0;i<text.length;i++){const c=text[i];if(state==="quoted"){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else state="after"}else cell+=c;continue}if(state==="after"&&c!==","&&c!=="\r"&&c!=="\n")throw Error("CSVの引用符が不正です。");if(c===","){row.push(cell);cell="";state="start"}else if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;push()}else if(c==='"'){if(state!=="start")throw Error("CSVの引用符が不正です。");state="quoted"}else{cell+=c;state="plain"}}if(state==="quoted")throw Error("CSVの引用符が閉じていません。");if(row.length||cell!==""||state==="after")push();return rows}
const $=id=>document.getElementById(id),nf=new Intl.NumberFormat("ja-JP"),max=9007199254740991n;
function amount(v){v=String(v).trim();if(!/^\d+$/.test(v)||v.length>16||BigInt(v)>max)throw Error("金額は0以上の安全な整数で入力してください。");return BigInt(v)}
function bounded(v){if(v>max||v< -max)throw Error("合計金額が大きすぎます。");return v}
function date(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-01-01"||v>"9999-12-31")throw Error("日付はYYYY-MM-DD形式で入力してください。");const d=new Date(v+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error("存在しない日付です。");return v}

const header=["対象月","売上","売上原価","人件費","その他経費"],maxMonths=120;
function validMonth(m){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)||m<"1900-01")throw Error("対象月はYYYY-MM形式で指定してください。");return m}
function readMonthly(text,allowEmpty=false){const rows=parseCSV(text),h=rows.shift();if(JSON.stringify(h)!==JSON.stringify(header)||rows.length>maxMonths||(!allowEmpty&&!rows.length)||rows.some(r=>r.length!==5))throw Error("見出し・明細数（1～120か月）・列数を確認してください。");const seen=new Set();return rows.map(r=>{const m=validMonth(r[0].trim());if(seen.has(m))throw Error("同じ対象月が重複しています。");seen.add(m);return [m,...r.slice(1).map(v=>v.trim()===""?"":String(amount(v)))]})}

return {readMonthly,parseCSV,date};})();

const $=id=>document.getElementById(id),nf=new Intl.NumberFormat("ja-JP"),yen=n=>nf.format(n)+"円",count=(n,u)=>nf.format(n)+u;
const source={
 daily:["ogb-restaurant-daily-v1","営業日報","restaurant-daily-report"],
 pos:["ogb-csv-grid-draft-v1:/tools/shop-sales-performance/","日別売上・客数・曜日分析（POS・Excel等）","shop-sales-performance"],
 reservation:["ogb-restaurant-reservation-ledger-v1","予約台帳","restaurant-reservation-ledger"],
 expiry:["ogb-restaurant-expiry-waste-v1","賞味期限・廃棄ロス管理","restaurant-expiry-waste"],
 shift:["ogb-restaurant-shifts-v1","シフト・人件費管理","restaurant-shift-planner"],
 stock:["ogb-restaurant-stock-v1","食材在庫・発注計画","restaurant-stock-planner"],
 monthly:["ogb-csv-grid-draft-v1:/tools/shop-monthly-profit/","店舗月次収支","shop-monthly-profit"]
};
function today(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function validDate(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-01-01"||v>"2100-12-31"||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw Error("確認日を指定してください。");return v}
function load(storage,k){const raw=storage.getItem(source[k][0]);if(raw===null)return null;if(raw.length>6000000)throw Error("保存容量を確認してください。");const x=JSON.parse(raw);if(!x||x.version!==1)throw Error("保存形式を確認してください。");return x}
function card(k,title,value,detail,state="normal",alert=""){return {k,title,value,detail,state,alert}}
function missing(k,title,detail="対象日の保存記録がありません。"){return card(k,title,"未登録・未保存",detail,"missing")}

const salesPrefKey="ogb-restaurant-dashboard-sales-v1";
function readPreference(storage){const raw=storage.getItem(salesPrefKey);if(raw===null)return "auto";const x=JSON.parse(raw);if(!x||x.version!==1||!["auto","daily","pos"].includes(x.source))throw Error("売上の参照元設定を確認してください。");return x.source}
function chooseSales(storage,choice){if(!["auto","daily","pos"].includes(choice))throw Error("売上の参照元を選択してください。");if(choice!=="auto")return choice;const a=storage.getItem(source.daily[0])!==null,b=storage.getItem(source.pos[0])!==null;return a&&b?"choose":b?"pos":"daily"}
function posDays(x){
 const h=["営業日","売上金額","客数","売上目標"],max=9007199254740991n;
 if(!x||JSON.stringify(x.labels)!==JSON.stringify(h)||typeof x.data!=="string"||x.data.length>2000000)throw Error("売上の保存形式を確認してください。");
 const rows=monthly.parseCSV(x.data);if(JSON.stringify(rows.shift())!==JSON.stringify(h)||rows.length>1000)throw Error("売上の見出し・件数を確認してください。");
 const seen=new Set(),int=v=>{v=String(v).trim();if(!/^\d{1,16}$/.test(v)||BigInt(v)>max)throw Error("売上・客数・目標を確認してください。");return BigInt(v)};
 let sales=0n,customers=0n,target=0n;
 return rows.map(r=>{if(r.length!==4)throw Error("売上の列数を確認してください。");const date=monthly.date(r[0].trim());if(seen.has(date))throw Error("営業日が重複しています。");seen.add(date);const [s,n,t]=r.slice(1).map(int);if(s&&!n)throw Error("客数を確認してください。");sales+=s;customers+=n;target+=t;if(sales>max||customers>max||target>max)throw Error("合計が大きすぎます。");return {date,sales:s,customers:n,target:t}});
}
function salesCards(k,days,d){const m=d.slice(0,7),one=days.find(a=>a.date===d),period=days.filter(a=>a.date.startsWith(m)&&a.date<=d),sales=period.reduce((n,a)=>n+a.sales,0n),people=period.reduce((n,a)=>n+a.customers,0n),isPos=k==="pos",qty=n=>isPos?count(n,"（客数欄）"):count(n,"人"),label=isPos?"POS・Excel等":"日報",note=isPos?" ／ 客数欄は来店人数または取引回数。税込・税抜の基準は元の入力を確認。":"";
 return [one?card(k,"確認日の売上",yen(one.sales),qty(one.customers)+" ／ "+(isPos?"客数欄1件当たり":"客単価")+" "+(one.customers?yen(one.sales/one.customers):"—")+(one.target?" ／ 日次目標 "+yen(one.target):"")+note):missing(k,"確認日の売上","選択した参照元に確認日の記録がありません。"),period.length?card(k,"対象月の売上（"+label+"）",yen(sales),period.length+"営業日・"+qty(people)+" ／ "+d+"までの保存記録"+note):missing(k,"対象月の売上（"+label+"）","確認日までの対象月の保存記録がありません。")];
}

function collect(storage,d,choice="auto"){validDate(d);const m=d.slice(0,7),out=[];function read(k,titles,fn){try{const x=load(storage,k);if(!x){out.push(...titles.map(t=>missing(k,t,"このツールの保存記録がありません。")));return}out.push(...fn(x))}catch{out.push(...titles.map(t=>card(k,t,"確認が必要","保存データの形式・入力内容を元のツールで確認してください。","attention",source[k][1]+"：保存内容を確認してください。"))) }}
const selected=chooseSales(storage,choice);
if(selected==="choose"){out.push(...["確認日の売上","対象月の売上"].map(t=>card("daily",t,"参照元を選択","日報とPOS・Excel等の両方に保存記録があります。合算せず、使用する参照元を選択してください。","attention","売上：日報またはPOS・Excel等を参照元に指定してください。")))}
else if(selected==="pos")read("pos",["確認日の売上","対象月の売上（POS・Excel等）"],x=>salesCards("pos",posDays(x),d));
else read("daily",["確認日の売上","対象月の売上（日報）"],x=>salesCards("daily",daily.summarize(x.reports).days,d));
read("reservation",["確認日の予約・来店"],x=>{const map=reservation.validate(x.items,x.days),day=map.get(d);if(!day)return [missing("reservation","確認日の予約・来店","対象日の営業条件が登録されていません。")];const a=x.items.filter(v=>v.date===d),r=reservation.summarize(day,a),waiting=a.filter(v=>v.state==="予約確定").length,issue=r.p.over>0||r.p.conflicts.size>0;return [card("reservation","確認日の予約・来店",count(r.confirmed,"人（予約予定）"),"未来店の確定予約 "+waiting+"件 ／ 来店記録 "+(r.booked+r.walkin)+"人 ／ 予定ピーク "+r.p.peak+"/"+r.cap+"席",issue?"attention":"normal",issue?"予約：座席上限超過または席番号の重複があります。":"")]});
read("shift",["確認日の勤務・人件費"],x=>{const a=shift.validate(x.items).filter(v=>v.date===d);if(!a.length)return [missing("shift","確認日の勤務・人件費","勤務開始日が確認日の保存記録はありません。")];const p=a.filter(v=>v.kind==="plan"),q=a.filter(v=>v.kind==="actual"),cost=v=>v.reduce((n,z)=>n+z.cost,0n),staff=v=>new Set(v.map(z=>z.staff)).size;return [card("shift","確認日の勤務・人件費",p.length?staff(p)+"人（予定）":"予定未登録","予定 "+(p.length?yen(cost(p)):"未登録")+" ／ 実績 "+(q.length?staff(q)+"人・"+yen(cost(q)):"未登録")+" ／ 勤務開始日基準・概算")]});
read("expiry",["食材の期限・廃棄"],x=>{const r=expiry.summarize(x.foods,x.items,x.movements,m+"-01",d,3),a=r.rows.filter(v=>v.balance>0n),over=a.filter(v=>v.status==="期限超過").length,today=a.filter(v=>v.status==="期限当日").length,soon=a.filter(v=>v.status==="期限接近").length,unknown=a.filter(v=>v.status==="期限不明").length;return [r.rows.length?card("expiry","食材の期限・廃棄",count(over+today+soon,"ロット 要確認"),"超過 "+over+" ／ 当日 "+today+" ／ 3日以内 "+soon+" ／ 期限不明 "+unknown+" ／ 当月廃棄評価 "+yen(r.total),over+today+soon+unknown?"attention":"normal",over+today+soon+unknown?"食材：期限超過・当日・接近・不明のロットを確認してください。":""):missing("expiry","食材の期限・廃棄","確認日までの入荷記録がありません。")]});
read("stock",["保存した発注計画"],x=>{if(!x.book)return [missing("stock","保存した発注計画")];if(typeof x.period!=="string"||x.period.length>80)throw Error("期間");const r=stock.summarize(x.book,x.stocks,x.plans);return [card("stock","保存した発注計画",count(r.orderCount,"食材 発注候補"),"計画期間："+(x.period||"未指定")+" ／ 負在庫の確認 "+r.blocked+"食材（確認日とは独立した保存計画）",r.orderCount||r.blocked?"attention":"normal",r.blocked?"発注計画：帳簿負在庫を確認してください。":r.orderCount?"発注計画：候補食材と納期を確認してください。":"")]});
read("monthly",["対象月の月次収支"],x=>{if(typeof x.data!=="string"||JSON.stringify(x.labels)!==JSON.stringify(["対象月","売上","売上原価","人件費","その他経費"]))throw Error("列");const r=monthly.readMonthly(x.data,true).find(a=>a[0]===m);if(!r)return [missing("monthly","対象月の月次収支","対象月の保存された収支明細がありません。")];if(r.slice(1).some(v=>v===""))return [card("monthly","対象月の月次収支","未入力あり","保存月："+m+" ／ 売上 "+(r[1]===""?"未入力":yen(BigInt(r[1]))),"attention","月次収支：未入力の金額を確認してください。")];const a=r.slice(1).map(BigInt),p=a[0]-a[1]-a[2]-a[3];return [card("monthly","対象月の月次収支",yen(p),"保存月："+m+" ／ 売上 "+yen(a[0])+" ／ 原価・人件費・経費 "+yen(a[1]+a[2]+a[3])+" ／ 月全体の入力値",p<0n?"attention":"normal",p<0n?"月次収支：入力された金額では赤字です。":"")]});
return out}

function shifted(day,days){const x=new Date(validDate(day)+"T00:00:00Z");x.setUTCDate(x.getUTCDate()+days);return x.toISOString().slice(0,10)}
function prevMonth(m){const x=new Date(m+"-01T00:00:00Z");x.setUTCMonth(x.getUTCMonth()-1);return x.toISOString().slice(0,7)}
function pct(a,b){if(b<=0n)return "算出不可";const neg=a<0n,n=( (neg?-a:a)*1000n+b/2n)/b;return (neg?"-":"")+nf.format(n/10n)+"."+String(n%10n)+"%"}
function signed(n){return (n>0n?"+":"")+yen(n)}
function readBudget(text){if(text===undefined||text==="")return new Map();if(typeof text!=="string"||text.length>12000)throw Error("予算の保存形式を確認してください。");const rows=monthly.parseCSV(text);if(!rows.length)return new Map();if(JSON.stringify(rows.shift())!==JSON.stringify(["対象月","売上予算","経費予算"])||rows.length>120)throw Error("予算の見出し・件数を確認してください。");const map=new Map();for(const row of rows){if(row.length!==3||!/^\d{4}-(0[1-9]|1[0-2])$/.test(row[0].trim())||map.has(row[0].trim()))throw Error("予算の対象月・重複を確認してください。");map.set(row[0].trim(),row.slice(1).map(s=>{s=s.trim();if(s==="")return null;if(!/^\d{1,16}$/.test(s)||BigInt(s)>9007199254740991n)throw Error("予算の金額を確認してください。");return BigInt(s)}))}return map}
function compareCards(storage,day,choice){
 const out=[],m=day.slice(0,7),selected=chooseSales(storage,choice),stat=(id,title,value,note,slug)=>({id,title,value,note,slug});
 if(selected==="choose")out.push(stat("daily","売上比較","参照元を選択","日報・POS等を合算しません。上の参照元を選択してください。","shop-sales-performance"));
 else try{const x=load(storage,selected),days=x?(selected==="pos"?posDays(x):daily.summarize(x.reports).days):[],slug=source[selected][2],map=new Map(days.map(x=>[x.date,x])),one=map.get(day),oldDay=shifted(day,-7),old=map.get(oldDay),label=selected==="pos"?"客数欄1件当たり":"客単価";
  out.push(stat("daily","先週同曜日の売上比較",one&&old?signed(one.sales-old.sales):"比較データなし",day+" と "+oldDay+"。"+(one&&old?"売上 "+yen(one.sales)+" ／ "+yen(old.sales)+"、前週比 "+pct(one.sales,old.sales):"両日の保存記録が必要です。"),slug));
  const current=days.filter(x=>x.date.startsWith(m)&&x.date<=day),prev=prevMonth(m),pairs=current.map(x=>[x,map.get(prev+x.date.slice(7))]).filter(([,y])=>y),total=(rows,k)=>rows.reduce((n,x)=>n+x[k],0n),sales=total(current,"sales"),people=total(current,"customers"),a=total(pairs.map(x=>x[0]),"sales"),b=total(pairs.map(x=>x[1]),"sales");
  out.push(stat("customer","対象月の"+label,people?yen((sales+people/2n)/people):"算出不可",current.length+"日分の保存記録 ／ 売上 "+yen(sales)+(selected==="pos"?"。客数欄は人数または取引回数です。":"。"),slug));
  out.push(stat("matched","前月との同日付比較",pairs.length?signed(a-b):"比較データなし","共通して記録がある "+pairs.length+"日分（当月記録 "+current.length+"日）。"+(pairs.length?"当月 "+yen(a)+" ／ 前月 "+yen(b)+"、前月比 "+pct(a,b)+"。":"")+" 未登録日はゼロ扱いしません。月全体の比較ではありません。",slug));
  const targets=current.filter(x=>x.target>0n),actual=total(targets,"sales"),target=total(targets,"target");out.push(stat("target","日別売上目標の達成率",target?pct(actual,target):"目標未登録",targets.length+" / "+current.length+"日分（目標登録日のみ）。"+(target?"目標 "+yen(target)+" ／ 実績 "+yen(actual)+" ／ 差 "+signed(actual-target):""),slug))
 }catch(e){out.push(stat("daily","売上比較","要確認",e.message,source[selected][2]))}
 try{const x=load(storage,"monthly"),rows=x?monthly.readMonthly(x.data,true):[],r=rows.find(a=>a[0]===m),before=rows.find(a=>a[0]===prevMonth(m)),valid=a=>a&&a.slice(1).every(v=>v!==""),amounts=a=>a.slice(1).map(BigInt),budget=readBudget(x?.settings?.monthlyBudget).get(m);
  if(valid(r)){const [s,c,l,o]=amounts(r),p=s-c-l-o;out.push(stat("fl","FL比率（原価＋人件費）",pct(c+l,s),"原価率 "+pct(c,s)+" ／ 人件費率 "+pct(l,s)+" ／ 利益率 "+pct(p,s)+"。月次収支の入力値（売上・原価・人件費）を使用。","shop-monthly-profit"));
   out.push(stat("profit","前月の月次収支との差",valid(before)?signed(p-amounts(before).reduce((n,v,i)=>i===0?v:n-v,0n)):"比較データなし","当月 "+yen(p)+"。両月の全金額が入力済みの場合のみ比較。月全体の入力値であり、確定済みかは元の台帳を確認してください。","shop-monthly-profit"));
   const cost=c+l+o;if(budget){const [bs,bc]=budget;out.push(stat("budget","月次予算との差",bs!==null?signed(s-bs):bc!==null?signed(bc-cost):"予算未登録",(bs!==null?"売上：実績 "+yen(s)+" ／ 予算 "+yen(bs)+" ／ 差 "+signed(s-bs)+"。":"")+(bc!==null?"経費：実績 "+yen(cost)+" ／ 予算 "+yen(bc)+" ／ 予算残 "+signed(bc-cost)+"。":"")+" 月次収支に入力された全月の数値を比較。","shop-monthly-profit"))}else out.push(stat("budget","月次予算との差","予算未登録","月次収支で予算を登録すると、ここで自動比較できます。","shop-monthly-profit"))
  }else{for(const [id,title] of [["fl","FL比率（原価＋人件費）"],["profit","前月の月次収支との差"],["budget","月次予算との差"]])out.push(stat(id,title,"月次入力未完了","対象月の売上・原価・人件費・その他経費を登録してください。空欄はゼロ扱いしません。","shop-monthly-profit"))}
 }catch(e){out.push(stat("fl","月次経営指標","要確認",e.message,"shop-monthly-profit"))}
 return out
}
function renderCompare(day,choice){const root=$("restaurantCompareCards");if(!root)return;root.replaceChildren();try{for(const r of compareCards(localStorage,day,choice)){const a=node("article",undefined,"dash-card");a.id="restaurantCompare-"+r.id;const link=node("a","元の入力・分析を開く");link.href="/tools/"+r.slug+"/";a.append(node("h3",r.title),node("strong",r.value,"dash-value"),node("p",r.note),link);root.append(a)}}catch(e){root.append(node("p","比較できません："+e.message))}}

function node(t,v,cls){const n=document.createElement(t);if(v!==undefined)n.textContent=v;if(cls)n.className=cls;return n}
function render(){const d=$("restaurantDashDate").value,root=$("restaurantDashCards"),alerts=$("restaurantDashAlerts"),status=$("restaurantDashStatus");root.replaceChildren();alerts.replaceChildren();try{const rows=collect(localStorage,d,$("restaurantDashSalesSource").value);for(const r of rows){const a=node("article",undefined,"dash-card");a.dataset.state=r.state;a.dataset.source=r.k;const link=node("a",source[r.k][1]+"を開く");link.href="/tools/"+source[r.k][2]+"/";a.append(node("h3",r.title),node("strong",r.value,"dash-value"),node("p",r.detail),node("p","参照：保存済み"+source[r.k][1],"dash-source"),link);root.append(a)}const unique=[...new Set(rows.map(x=>x.alert).filter(Boolean))];for(const a of unique)alerts.append(node("li",a));if(!unique.length)alerts.append(node("li",rows.every(x=>x.state==="missing")?"保存された業務記録がありません。下のツールから登録・保存を始めてください。":"保存記録から判定できる要確認項目はありません。未登録・未保存の業務は別途確認してください。"));status.textContent=d+" ／ 保存データを参照しました。未保存の入力は反映されません。";renderCompare(d,$("restaurantDashSalesSource").value)}catch(e){status.textContent="確認できませんでした："+e.message;const root=$("restaurantCompareCards");if(root)root.replaceChildren()}}
if(typeof document!=="undefined"&&$("restaurantDashDate")){$("restaurantDashDate").value=today();const chooser=$("restaurantDashSalesSource"),prefStatus=$("restaurantDashSalesStatus");function syncPreference(){try{chooser.value=readPreference(localStorage);prefStatus.textContent=""}catch{chooser.value="auto";prefStatus.textContent="参照元設定を読み込めません。選択し直してください。"}}syncPreference();chooser.onchange=()=>{try{localStorage.setItem(salesPrefKey,JSON.stringify({version:1,source:chooser.value}));prefStatus.textContent="参照元をこの端末に記憶しました。"}catch{prefStatus.textContent="参照元を保存できませんでした。現在の画面だけに適用します。"}render()};$("restaurantDashToday").onclick=()=>{$("restaurantDashDate").value=today();render()};for(const [id,n] of [["restaurantDashPrev",-1],["restaurantDashNext",1]])if($(id))$(id).onclick=()=>{try{$("restaurantDashDate").value=validDate(shifted($("restaurantDashDate").value,n));render()}catch(e){$("restaurantDashStatus").textContent=e.message}};$("restaurantDashRefresh").onclick=render;$("restaurantDashDate").onchange=render;window.addEventListener("pageshow",()=>{syncPreference();render()});window.addEventListener("storage",e=>{if(e.key===null||e.key===salesPrefKey)syncPreference();if(e.key===null||e.key===salesPrefKey||Object.values(source).some(x=>x[0]===e.key))render()});render()}
})();
