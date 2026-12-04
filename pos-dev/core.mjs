// OGB POS: pure, dependency-free calculation foundation. Not a production POS.
// Integer JPY, tax-inclusive 8%/10%, per-rate floor, cash-only.
// Persistence, authorization, replay prevention and reconciliation are separate gates.
export const LIMITS=Object.freeze({lines:200,quantity:9999,unit:100000000,total:1000000000});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function exact(obj,keys){if(!obj||typeof obj!=="object"||Array.isArray(obj)||![Object.prototype,null].includes(Object.getPrototypeOf(obj))||Object.keys(obj).length!==keys.length||keys.some(k=>!Object.hasOwn(obj,k)))throw Error("Unsupported or missing fields");return obj}
function integer(v,min,max){if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid integer");return v}
function text(v,max){if(typeof v!=="string"||!v.length||v!==v.trim()||v.length>max||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v))throw Error("Invalid text");return v}
function uuid(v){if(typeof v!=="string"||!UUID.test(v))throw Error("Invalid transaction or register ID");return v}
function day(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<"1900-01-01"||!Number.isFinite(Date.parse(v+"T00:00:00Z"))||new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)throw Error("Invalid business date");return v}
function timestamp(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)throw Error("Invalid timestamp");return v}
const bounded=v=>{if(v<0n||v>BigInt(LIMITS.total))throw Error("Amount limit exceeded");return Number(v)};
function line(r){exact(r,["sku","name","unitPrice","quantity","rate","discount"]);const sku=text(r.sku,100),name=text(r.name,200),unitPrice=integer(r.unitPrice,0,LIMITS.unit),quantity=integer(r.quantity,1,LIMITS.quantity),rate=r.rate;if(rate!==8&&rate!==10)throw Error("Unsupported tax rate");const gross=bounded(BigInt(unitPrice)*BigInt(quantity)),discount=integer(r.discount,0,gross);return {sku,name,unitPrice,quantity,rate,discount,gross:gross-discount}}
export function calculateCart(input){if(!Array.isArray(input)||!input.length||input.length>LIMITS.lines)throw Error("Invalid cart length");const lines=Array.from(input,line);const rates=[8,10].map(rate=>{const group=lines.filter(r=>r.rate===rate),gross=bounded(group.reduce((n,r)=>n+BigInt(r.gross),0n)),tax=Number(BigInt(gross)*BigInt(rate)/BigInt(100+rate));return {rate,gross,tax,net:gross-tax}}).filter(r=>lines.some(l=>l.rate===r.rate));const total=bounded(rates.reduce((n,r)=>n+BigInt(r.gross),0n));return {lines,rates,total,tax:rates.reduce((n,r)=>n+r.tax,0),rounding:"floor-per-rate",priceBasis:"tax-inclusive"}}
export function makeCashSale(input){exact(input,["id","registerId","businessDate","createdAt","lines","received"]);const id=uuid(input.id),registerId=uuid(input.registerId),businessDate=day(input.businessDate),createdAt=timestamp(input.createdAt),cart=calculateCart(input.lines),received=integer(input.received,cart.total,LIMITS.total);return {version:1,kind:"sale",id,registerId,businessDate,createdAt,cart,payment:{method:"cash",received,change:received-cart.total}}}
function cartInputs(lines){return lines.map(r=>({sku:r.sku,name:r.name,unitPrice:r.unitPrice,quantity:r.quantity,rate:r.rate,discount:r.discount}))}
export function validateSale(v){exact(v,["version","kind","id","registerId","businessDate","createdAt","cart","payment"]);if(v.version!==1||v.kind!=="sale")throw Error("Unsupported sale format");exact(v.cart,["lines","rates","total","tax","rounding","priceBasis"]);if(!Array.isArray(v.cart.lines)||!v.cart.lines.length||v.cart.lines.length>LIMITS.lines)throw Error("Invalid cart");for(const l of v.cart.lines)exact(l,["sku","name","unitPrice","quantity","rate","discount","gross"]);exact(v.payment,["method","received","change"]);if(v.payment.method!=="cash")throw Error("Unsupported payment method");const clean=makeCashSale({id:v.id,registerId:v.registerId,businessDate:v.businessDate,createdAt:v.createdAt,lines:cartInputs(v.cart.lines),received:v.payment.received});if(!Array.isArray(v.cart.rates)||v.cart.rates.length!==clean.cart.rates.length)throw Error("Tax data mismatch");for(const [i,r] of v.cart.rates.entries()){exact(r,["rate","gross","tax","net"]);for(const k of ["rate","gross","tax","net"])if(r[k]!==clean.cart.rates[i][k])throw Error("Tax data mismatch")}for(const [i,l] of v.cart.lines.entries())if(l.gross!==clean.cart.lines[i].gross)throw Error("Line data mismatch");for(const k of ["total","tax","rounding","priceBasis"])if(v.cart[k]!==clean.cart[k])throw Error("Cart data mismatch");if(v.payment.change!==clean.payment.change)throw Error("Change mismatch");return clean}
// Pure full cash reversal proposal. The DB MUST verify original sale exists and atomically
// enforce one reversal per sale, unique event ID, open period and authorized operation.
export function makeCashReversal(input,sale){exact(input,["id","registerId","businessDate","createdAt","reason"]);const s=validateSale(sale),id=uuid(input.id),registerId=uuid(input.registerId),businessDate=day(input.businessDate),createdAt=timestamp(input.createdAt);if(id===s.id||businessDate<s.businessDate||createdAt<s.createdAt||registerId!==s.registerId||!["entry-error","customer-return"].includes(input.reason))throw Error("Invalid reversal");return {version:1,kind:"reversal",id,registerId,businessDate,createdAt,originalId:s.id,reason:input.reason,refund:s.cart.total,delta:-s.cart.total}}

// Discount proposals only: retain the version-1 sale schema and final yen amounts.
// Percentage inputs are whole percent; the discount itself is rounded down to yen.
export function percentageDiscount(amount,percent){integer(amount,0,LIMITS.total);integer(percent,0,100);return Number(BigInt(amount)*BigInt(percent)/100n)}
export function applyLinePercent(input,index,percent){const current=calculateCart(input);integer(index,0,current.lines.length-1);const next=cartInputs(current.lines),row=next[index];row.discount=percentageDiscount(bounded(BigInt(row.unitPrice)*BigInt(row.quantity)),percent);calculateCart(next);return next}
// Additional basket discount allocated across remaining gross line values.
// Largest remainders receive leftover yen, in original line order on ties.
export function applyBasketDiscount(input,kind,value){const current=calculateCart(input),next=cartInputs(current.lines),total=current.total;if(kind!=="yen"&&kind!=="percent")throw Error("Unsupported discount type");const amount=kind==="yen"?integer(value,0,total):percentageDiscount(total,value);if(amount===0)return next;
 const den=BigInt(total),shares=current.lines.map((r,i)=>{const n=BigInt(r.gross)*BigInt(amount);return {i,share:Number(n/den),rem:n%den}});let left=amount-shares.reduce((n,r)=>n+r.share,0);shares.sort((a,b)=>a.rem===b.rem?a.i-b.i:a.rem>b.rem?-1:1);for(const r of shares){if(left>0){r.share++;left--}next[r.i].discount+=r.share}if(left!==0||calculateCart(next).total!==total-amount)throw Error("Discount allocation mismatch");return next;
}

// Partial cash returns: pure proposal/replay foundation only. No journal write path.
// Every line is addressed by its immutable original index, even if SKUs repeat.
// Cumulative proportional allocation conserves original discounted gross and tax.
function refundEqual(a,b){if(a===b)return true;if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;if(Array.isArray(a)){if(a.length!==b.length)return false}else if(![Object.prototype,null].includes(Object.getPrototypeOf(a))||![Object.prototype,null].includes(Object.getPrototypeOf(b)))return false;const keys=Object.keys(b);return Object.keys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k)&&refundEqual(a[k],b[k]))}
function partialContext(s){return {sale:s,used:s.cart.lines.map(()=>0),gross:{8:0,10:0},tax:{8:0,10:0},ids:new Set([s.id]),lastDate:s.businessDate,lastTime:s.createdAt,refund:0,closed:false}}
function partialAmount(l,quantity){return Number(BigInt(l.gross)*BigInt(quantity)/BigInt(l.quantity))}
function cumulativeTax(gross,rate){return Number(BigInt(gross)*BigInt(rate)/BigInt(100+rate))}
function partialIdentity(input,s,ctx){const id=uuid(input.id),registerId=uuid(input.registerId),businessDate=day(input.businessDate),createdAt=timestamp(input.createdAt);if(ctx.ids.has(id)||registerId!==s.registerId||businessDate<ctx.lastDate||createdAt<ctx.lastTime||!["entry-error","customer-return"].includes(input.reason))throw Error("Invalid or duplicate partial return identity");return {id,registerId,businessDate,createdAt,reason:input.reason}}
function partialProposal(input,ctx){exact(input,["id","registerId","businessDate","createdAt","reason","selection"]);const s=ctx.sale,base=partialIdentity(input,s,ctx);if(ctx.closed)throw Error("Original sale already fully returned");if(!Array.isArray(input.selection)||!input.selection.length||input.selection.length>s.cart.lines.length)throw Error("Select original line quantities");const seen=new Set(),selection=Array.from(input.selection,r=>{exact(r,["lineIndex","quantity"]);const lineIndex=integer(r.lineIndex,0,s.cart.lines.length-1),l=s.cart.lines[lineIndex],quantity=integer(r.quantity,1,l.quantity-ctx.used[lineIndex]);if(seen.has(lineIndex))throw Error("Duplicate return line");seen.add(lineIndex);return {lineIndex,quantity}}).sort((a,b)=>a.lineIndex-b.lineIndex);
 const grossByRate={8:0,10:0};
 const lines=selection.map(r=>{const l=s.cart.lines[r.lineIndex],before=ctx.used[r.lineIndex],gross=partialAmount(l,before+r.quantity)-partialAmount(l,before),discount=bounded(BigInt(l.unitPrice)*BigInt(r.quantity))-gross;grossByRate[l.rate]+=gross;return {lineIndex:r.lineIndex,sku:l.sku,name:l.name,unitPrice:l.unitPrice,quantity:r.quantity,rate:l.rate,discount,gross}});
 const rates=[8,10].filter(rate=>lines.some(l=>l.rate===rate)).map(rate=>{const gross=grossByRate[rate],tax=cumulativeTax(ctx.gross[rate]+gross,rate)-ctx.tax[rate];return {rate,gross,tax,net:gross-tax}});
 const refund=bounded(lines.reduce((n,l)=>n+BigInt(l.gross),0n)),tax=rates.reduce((n,r)=>n+r.tax,0);if(refund+ctx.refund>s.cart.total||tax<0||tax>refund)throw Error("Return amount exceeds original sale");return {version:2,kind:"partial-reversal",...base,originalId:s.id,priorReturns:ctx.ids.size-1,selection,lines,rates,refund,tax,delta:-refund||0};
}
function acceptPartial(ctx,e){ctx.ids.add(e.id);ctx.lastDate=e.businessDate;ctx.lastTime=e.createdAt;ctx.refund+=e.refund;for(const l of e.lines)ctx.used[l.lineIndex]+=l.quantity;for(const r of e.rates){ctx.gross[r.rate]+=r.gross;ctx.tax[r.rate]+=r.tax}ctx.closed=ctx.used.every((n,i)=>n===ctx.sale.cart.lines[i].quantity);if(ctx.closed&&(ctx.refund!==ctx.sale.cart.total||ctx.sale.cart.rates.some(r=>ctx.tax[r.rate]!==r.tax)))throw Error("Cumulative return reconciliation mismatch")}
function replayPartial(sale,history){const s=validateSale(sale),ctx=partialContext(s);const max=s.cart.lines.reduce((n,l)=>n+l.quantity,0);if(!Array.isArray(history)||history.length>max)throw Error("Invalid return history");for(const e of history){if(!e||typeof e!=="object"||ctx.closed)throw Error("Return after full refund");if(e.kind==="reversal"){if(ctx.ids.size!==1)throw Error("Legacy full reversal after partial return");const clean=makeCashReversal({id:e.id,registerId:e.registerId,businessDate:e.businessDate,createdAt:e.createdAt,reason:e.reason},s);if(!refundEqual(e,clean))throw Error("Invalid legacy reversal");ctx.ids.add(e.id);ctx.used=s.cart.lines.map(l=>l.quantity);ctx.refund=s.cart.total;for(const r of s.cart.rates){ctx.gross[r.rate]=r.gross;ctx.tax[r.rate]=r.tax}ctx.lastDate=e.businessDate;ctx.lastTime=e.createdAt;ctx.closed=true;continue}if(e.kind!=="partial-reversal")throw Error("Unsupported return history event");const clean=partialProposal({id:e.id,registerId:e.registerId,businessDate:e.businessDate,createdAt:e.createdAt,reason:e.reason,selection:e.selection},ctx);if(!refundEqual(e,clean))throw Error("Partial return history mismatch");acceptPartial(ctx,clean)}return ctx}
function partialRemaining(ctx){return {originalId:ctx.sale.id,fullyReturned:ctx.closed,refunded:ctx.refund,remainingRefund:ctx.sale.cart.total-ctx.refund,refundedTax:ctx.tax[8]+ctx.tax[10],remainingTax:ctx.sale.cart.tax-ctx.tax[8]-ctx.tax[10],lines:ctx.sale.cart.lines.map((l,i)=>({lineIndex:i,sku:l.sku,name:l.name,rate:l.rate,originalQuantity:l.quantity,returnedQuantity:ctx.used[i],remainingQuantity:l.quantity-ctx.used[i],remainingGross:l.gross-partialAmount(l,ctx.used[i])}))}}
export function readReturnBalance(sale,history=[]){return partialRemaining(replayPartial(sale,history))}
export function makeCashPartialReversal(input,sale,history=[]){return partialProposal(input,replayPartial(sale,history))}
export function validateCashPartialReversal(v,sale,history=[]){if(!v||v.kind!=="partial-reversal")throw Error("Unsupported partial return");const clean=makeCashPartialReversal({id:v.id,registerId:v.registerId,businessDate:v.businessDate,createdAt:v.createdAt,reason:v.reason,selection:v.selection},sale,history);if(!refundEqual(v,clean))throw Error("Partial return amounts or original mismatch");return clean}

// Independent v2 sale proposal. Not accepted by the v1 journal yet.
// One explicit price basis per cart: no implicit conversion or mixed price bases.
// Exempt and out-of-scope sales remain separate categories, not a zero-rate tax bucket.
export const TAX_CATEGORIES=Object.freeze(["standard","reduced","exempt","out-of-scope"]);
const taxRates=Object.freeze({standard:10,reduced:8,exempt:null,"out-of-scope":null});
function taxBasis(v){if(v!=="tax-inclusive"&&v!=="tax-exclusive")throw Error("Unsupported price basis");return v}
function taxInput(r){exact(r,["sku","name","unitPrice","quantity","taxCategory","discount"]);const sku=text(r.sku,100),name=text(r.name,200),unitPrice=integer(r.unitPrice,0,LIMITS.unit),quantity=integer(r.quantity,1,LIMITS.quantity),taxCategory=r.taxCategory;if(!TAX_CATEGORIES.includes(taxCategory))throw Error("Unsupported tax category");const listAmount=bounded(BigInt(unitPrice)*BigInt(quantity)),discount=integer(r.discount,0,listAmount);return {sku,name,unitPrice,quantity,taxCategory,discount,base:listAmount-discount}}
function taxCartInputs(lines){return lines.map(({sku,name,unitPrice,quantity,taxCategory,discount})=>({sku,name,unitPrice,quantity,taxCategory,discount}))}
// Allocate the already rounded category total without a second independent tax rounding.
function allocateYen(weights,amount){const total=weights.reduce((n,w)=>n+BigInt(w),0n);if(!total){if(amount!==0)throw Error("Allocation without amount basis");return weights.map(()=>0)}const result=weights.map((w,i)=>{const n=BigInt(w)*BigInt(amount);return {i,value:Number(n/total),rem:n%total}});let left=amount-result.reduce((n,r)=>n+r.value,0);result.sort((a,b)=>a.rem===b.rem?a.i-b.i:a.rem>b.rem?-1:1);for(const r of result){if(left>0){r.value++;left--}}if(left!==0)throw Error("Allocation mismatch");return result.sort((a,b)=>a.i-b.i).map(r=>r.value)}
export function calculateTaxCart(input,priceBasis){
 taxBasis(priceBasis);if(!Array.isArray(input)||!input.length||input.length>LIMITS.lines)throw Error("Invalid cart length");
 const lines=Array.from(input,taxInput),inclusive=priceBasis==="tax-inclusive",groups=[];
 for(const taxCategory of TAX_CATEGORIES){const selected=lines.filter(l=>l.taxCategory===taxCategory);if(!selected.length)continue;const rate=taxRates[taxCategory],base=bounded(selected.reduce((n,l)=>n+BigInt(l.base),0n)),tax=rate===null?0:Number(BigInt(base)*BigInt(rate)/BigInt(inclusive?100+rate:100)),gross=bounded(BigInt(base)+(inclusive?0n:BigInt(tax))),net=gross-tax;const allocation=allocateYen(selected.map(l=>l.base),tax);
 for(let i=0;i<selected.length;i++){const l=selected[i];l.tax=allocation[i];l.gross=bounded(BigInt(l.base)+(inclusive?0n:BigInt(l.tax)));l.net=l.gross-l.tax}
 if(selected.reduce((n,l)=>n+l.gross,0)!==gross||selected.reduce((n,l)=>n+l.tax,0)!==tax)throw Error("Tax allocation mismatch");
 groups.push({taxCategory,rate,base,gross,net,tax})}
 const total=bounded(groups.reduce((n,g)=>n+BigInt(g.gross),0n)),tax=groups.reduce((n,g)=>n+g.tax,0),base=bounded(groups.reduce((n,g)=>n+BigInt(g.base),0n));
 return {lines,groups,base,total,tax,net:total-tax,rounding:"floor-per-rate",priceBasis};
}
export function applyTaxLinePercent(input,priceBasis,index,percent){const cart=calculateTaxCart(input,priceBasis),next=taxCartInputs(cart.lines);integer(index,0,next.length-1);const l=next[index];l.discount=percentageDiscount(bounded(BigInt(l.unitPrice)*BigInt(l.quantity)),percent);calculateTaxCart(next,priceBasis);return next}
export function applyTaxBasketDiscount(input,priceBasis,kind,value){const cart=calculateTaxCart(input,priceBasis),next=taxCartInputs(cart.lines);if(kind!=="yen"&&kind!=="percent")throw Error("Unsupported discount type");const amount=kind==="yen"?integer(value,0,cart.base):percentageDiscount(cart.base,value),shares=allocateYen(cart.lines.map(l=>l.base),amount);for(let i=0;i<next.length;i++)next[i].discount+=shares[i];if(calculateTaxCart(next,priceBasis).base!==cart.base-amount)throw Error("Discount allocation mismatch");return next}
export function makeTaxCashSale(input){exact(input,["id","registerId","businessDate","createdAt","priceBasis","lines","received"]);const id=uuid(input.id),registerId=uuid(input.registerId),businessDate=day(input.businessDate),createdAt=timestamp(input.createdAt),cart=calculateTaxCart(input.lines,input.priceBasis),received=integer(input.received,cart.total,LIMITS.total);return {version:2,kind:"sale",id,registerId,businessDate,createdAt,cart,payment:{method:"cash",received,change:received-cart.total}}}
export function validateTaxCashSale(v){exact(v,["version","kind","id","registerId","businessDate","createdAt","cart","payment"]);if(v.version!==2||v.kind!=="sale")throw Error("Unsupported tax sale format");exact(v.cart,["lines","groups","base","total","tax","net","rounding","priceBasis"]);exact(v.payment,["method","received","change"]);if(!Array.isArray(v.cart.lines)||v.cart.lines.length>LIMITS.lines||v.payment.method!=="cash")throw Error("Invalid tax sale");for(const l of v.cart.lines)exact(l,["sku","name","unitPrice","quantity","taxCategory","discount","base","tax","gross","net"]);const clean=makeTaxCashSale({id:v.id,registerId:v.registerId,businessDate:v.businessDate,createdAt:v.createdAt,priceBasis:v.cart.priceBasis,lines:taxCartInputs(v.cart.lines),received:v.payment.received});if(!refundEqual(v,clean))throw Error("Tax sale data mismatch");return clean}

// V2 sale -> V3 partial-return proposal. Isolated calculations, no journal writes.
// Retain the original line's allocated tax. Cumulative base/tax differences
// make successive returns reconcile exactly to the original sale.
function taxReturnContext(sale){
 const s=validateTaxCashSale(sale);
 return {sale:s,used:s.cart.lines.map(()=>0),ids:new Set([s.id]),lastDate:s.businessDate,lastTime:s.createdAt,closed:false};
}
function taxLineCumulative(l,quantity,basis){
 integer(quantity,0,l.quantity);
 const base=Number(BigInt(l.base)*BigInt(quantity)/BigInt(l.quantity));
 const tax=l.base?Number(BigInt(l.tax)*BigInt(base)/BigInt(l.base)):0;
 const gross=bounded(BigInt(base)+(basis==="tax-exclusive"?BigInt(tax):0n));
 return {base,tax,gross,net:gross-tax,discount:bounded(BigInt(l.unitPrice)*BigInt(quantity))-base};
}
function taxReturnLine(l,idx,before,quantity,basis){
 const a=taxLineCumulative(l,before,basis),b=taxLineCumulative(l,before+quantity,basis);
 const result={lineIndex:idx,sku:l.sku,name:l.name,unitPrice:l.unitPrice,quantity,taxCategory:l.taxCategory,discount:b.discount-a.discount,base:b.base-a.base,tax:b.tax-a.tax,gross:b.gross-a.gross,net:b.net-a.net};
 for(const k of ["discount","base","tax","gross","net"])integer(result[k],0,LIMITS.total);
 if(result.gross!==result.net+result.tax||result.base+result.discount!==l.unitPrice*quantity)throw Error("Tax return line reconciliation mismatch");
 return result;
}
function taxReturnGroups(lines){
 return TAX_CATEGORIES.filter(taxCategory=>lines.some(l=>l.taxCategory===taxCategory)).map(taxCategory=>{
  const rows=lines.filter(l=>l.taxCategory===taxCategory),sum=k=>bounded(rows.reduce((n,l)=>n+BigInt(l[k]),0n));
  return {taxCategory,rate:taxRates[taxCategory],base:sum("base"),gross:sum("gross"),net:sum("net"),tax:sum("tax")};
 });
}
function taxReturnTotals(groups){const sum=k=>bounded(groups.reduce((n,g)=>n+BigInt(g[k]),0n));return {base:sum("base"),refund:sum("gross"),tax:sum("tax"),net:sum("net")}}
function taxReturnProposal(input,ctx){
 exact(input,["id","registerId","businessDate","createdAt","reason","selection"]);
 const s=ctx.sale,base=partialIdentity(input,s,ctx);
 if(ctx.closed)throw Error("Original sale already fully returned");
 if(!Array.isArray(input.selection)||!input.selection.length||input.selection.length>s.cart.lines.length)throw Error("Select original line quantities");
 const seen=new Set(),selection=Array.from(input.selection,r=>{exact(r,["lineIndex","quantity"]);const lineIndex=integer(r.lineIndex,0,s.cart.lines.length-1),quantity=integer(r.quantity,1,s.cart.lines[lineIndex].quantity-ctx.used[lineIndex]);if(seen.has(lineIndex))throw Error("Duplicate return line");seen.add(lineIndex);return {lineIndex,quantity}}).sort((a,b)=>a.lineIndex-b.lineIndex);
 const priceBasis=s.cart.priceBasis,lines=selection.map(r=>taxReturnLine(s.cart.lines[r.lineIndex],r.lineIndex,ctx.used[r.lineIndex],r.quantity,priceBasis)),groups=taxReturnGroups(lines),totals=taxReturnTotals(groups);
 return {version:3,kind:"partial-reversal",...base,originalId:s.id,priorReturns:ctx.ids.size-1,priceBasis,selection,lines,groups,...totals,delta:-totals.refund||0};
}
function acceptTaxReturn(ctx,e){ctx.ids.add(e.id);ctx.lastDate=e.businessDate;ctx.lastTime=e.createdAt;for(const l of e.lines)ctx.used[l.lineIndex]+=l.quantity;ctx.closed=ctx.used.every((n,i)=>n===ctx.sale.cart.lines[i].quantity)}
function replayTaxReturns(sale,history){
 const ctx=taxReturnContext(sale),max=ctx.sale.cart.lines.reduce((n,l)=>n+l.quantity,0);
 if(!Array.isArray(history)||history.length>max)throw Error("Invalid return history");
 for(const e of history){
  if(!e||e.kind!=="partial-reversal"||e.version!==3||ctx.closed)throw Error("Invalid tax return history");
  const clean=taxReturnProposal({id:e.id,registerId:e.registerId,businessDate:e.businessDate,createdAt:e.createdAt,reason:e.reason,selection:e.selection},ctx);
  if(!refundEqual(e,clean))throw Error("Tax return history mismatch");
  acceptTaxReturn(ctx,clean);
 }
 return ctx;
}
function taxReturnBalance(ctx){
 const s=ctx.sale,basis=s.cart.priceBasis;
 const lines=s.cart.lines.map((l,i)=>{const used=ctx.used[i],cum=taxLineCumulative(l,used,basis);return {lineIndex:i,sku:l.sku,name:l.name,taxCategory:l.taxCategory,originalQuantity:l.quantity,returnedQuantity:used,remainingQuantity:l.quantity-used,remainingBase:l.base-cum.base,remainingGross:l.gross-cum.gross,remainingTax:l.tax-cum.tax,remainingNet:l.net-cum.net,remainingDiscount:l.discount-cum.discount}});
 const groups=TAX_CATEGORIES.filter(k=>lines.some(l=>l.taxCategory===k)).map(taxCategory=>{const ls=lines.filter(l=>l.taxCategory===taxCategory),sum=k=>bounded(ls.reduce((n,l)=>n+BigInt(l[k]),0n));return {taxCategory,rate:taxRates[taxCategory],remainingBase:sum("remainingBase"),remainingGross:sum("remainingGross"),remainingTax:sum("remainingTax"),remainingNet:sum("remainingNet"),remainingDiscount:sum("remainingDiscount")}});
 const sum=k=>bounded(groups.reduce((n,g)=>n+BigInt(g[k]),0n)),remainingRefund=sum("remainingGross"),remainingTax=sum("remainingTax"),remainingBase=sum("remainingBase"),remainingNet=sum("remainingNet"),remainingDiscount=sum("remainingDiscount");
 if(remainingNet+remainingTax!==remainingRefund||ctx.closed&&[remainingRefund,remainingTax,remainingBase,remainingNet,remainingDiscount].some(Boolean))throw Error("Tax return balance mismatch");
 return {originalId:s.id,priceBasis:basis,fullyReturned:ctx.closed,refunded:s.cart.total-remainingRefund,remainingRefund,refundedTax:s.cart.tax-remainingTax,remainingTax,remainingBase,remainingNet,remainingDiscount,lines,groups};
}
export function readTaxReturnBalance(sale,history=[]){return taxReturnBalance(replayTaxReturns(sale,history))}
export function makeTaxCashPartialReversal(input,sale,history=[]){return taxReturnProposal(input,replayTaxReturns(sale,history))}
export function validateTaxCashPartialReversal(v,sale,history=[]){if(!v||v.version!==3||v.kind!=="partial-reversal")throw Error("Unsupported tax return format");const clean=makeTaxCashPartialReversal({id:v.id,registerId:v.registerId,businessDate:v.businessDate,createdAt:v.createdAt,reason:v.reason,selection:v.selection},sale,history);if(!refundEqual(v,clean))throw Error("Tax return data mismatch");return clean}
export function makeTaxCashRemainingReversal(input,sale,history=[]){
 exact(input,["id","registerId","businessDate","createdAt","reason"]);
 const ctx=replayTaxReturns(sale,history),selection=ctx.sale.cart.lines.map((l,i)=>({lineIndex:i,quantity:l.quantity-ctx.used[i]})).filter(r=>r.quantity>0);
 return taxReturnProposal({...input,selection},ctx);
}

// Practice-only document proposals: no issuance, persistence, or registration verification.
// Never recompute historical sale taxes from a later product master.
function invoiceSale(v){return v?.version===2?validateTaxCashSale(v):validateSale(v)}
function invoiceGroup(g){const taxCategory=g.taxCategory??(g.rate===8?"reduced":g.rate===10?"standard":null);if(!TAX_CATEGORIES.includes(taxCategory))throw Error("Unknown invoice tax category");return {taxCategory,rate:g.rate,gross:g.gross,tax:g.tax,net:g.net}}
function invoiceLine(l){const taxCategory=l.taxCategory??(l.rate===8?"reduced":l.rate===10?"standard":null);if(!TAX_CATEGORIES.includes(taxCategory))throw Error("Unknown invoice line category");return {sku:l.sku,name:l.name,quantity:l.quantity,taxCategory,reduced:taxCategory==="reduced",gross:l.gross}}
function invoiceIssuer(v){exact(v,["name","registrationNumber","simplifiedEligible"]);const name=text(v.name,200),registrationNumber=v.registrationNumber;if(typeof registrationNumber!=="string"||registrationNumber!==""&&!/^T[0-9]{13}$/.test(registrationNumber)||typeof v.simplifiedEligible!=="boolean")throw Error("Invalid issuer information");return {name,registrationNumber,simplifiedEligible:v.simplifiedEligible}}
function invoiceOption(v){exact(v,["mode","issuer","recipient"]);const issuer=invoiceIssuer(v.issuer),mode=v.mode,recipient=v.recipient;if(!["receipt","standard","simplified"].includes(mode)||typeof recipient!=="string")throw Error("Invalid invoice options");if(recipient)text(recipient,200);if(mode==="standard"&&!recipient)throw Error("Standard invoice requires recipient");if(mode!=="receipt"&&!issuer.registrationNumber)throw Error("Registration number required");if(mode==="simplified"&&!issuer.simplifiedEligible)throw Error("Simplified invoice eligibility confirmation required");return {mode,issuer,recipient}}
export function makeInvoicePracticeDraft(sale,options){
 const s=invoiceSale(sale),{mode,issuer,recipient}=invoiceOption(options),groups=(s.cart.groups??s.cart.rates).map(invoiceGroup),lines=s.cart.lines.map(invoiceLine);
 const taxable=groups.filter(g=>g.rate!==null),nonTaxable=groups.filter(g=>g.rate===null);
 if(taxable.some(g=>g.rate!==8&&g.rate!==10)||groups.reduce((n,g)=>n+g.gross,0)!==s.cart.total||groups.reduce((n,g)=>n+g.tax,0)!==s.cart.tax)throw Error("Document amount mismatch");
 // An ordinary receipt never suggests a registered invoice by showing a registration number.
 return {version:1,kind:"invoice-practice-draft",notice:"練習用・発行不可",mode,registrationVerified:false,issuerName:issuer.name,registrationNumber:mode==="receipt"?"":issuer.registrationNumber,recipient,transactionId:s.id,businessDate:s.businessDate,priceBasis:s.cart.priceBasis,lines,taxable,nonTaxable,total:s.cart.total,tax:s.cart.tax,net:s.cart.total-s.cart.tax,payment:{...s.payment}};
}
export function validateInvoicePracticeDraft(draft,sale,options){const clean=makeInvoicePracticeDraft(sale,options);if(!refundEqual(draft,clean))throw Error("Invoice draft mismatch");return clean}
// Compare each return's allocated ledger tax with document-level tax rounding.
// The difference is intentionally exposed, not silently posted back to the journal.
export function reviewReturnInvoiceAmounts(original,history,returned){
 const s=invoiceSale(original);if(!Array.isArray(history))throw Error("Invalid return history");
 let e,groups;
 if(returned?.kind==="reversal"){
  if(s.version!==1||history.length)throw Error("Legacy full reversal cannot follow partial returns");
  e=makeCashReversal({id:returned.id,registerId:returned.registerId,businessDate:returned.businessDate,createdAt:returned.createdAt,reason:returned.reason},s);
  if(!refundEqual(e,returned))throw Error("Invalid full reversal");groups=s.cart.rates;
 }else{
  e=(s.version===2?validateTaxCashPartialReversal:validateCashPartialReversal)(returned,s,history);groups=e.groups??e.rates;
 }
 const rows=groups.map(invoiceGroup).map(g=>{const documentTax=g.rate===null?0:Number(BigInt(g.gross)*BigInt(g.rate)/BigInt(100+g.rate));return {...g,documentTax,internalTax:g.tax,difference:documentTax-g.tax}});
 const gross=rows.reduce((n,g)=>n+g.gross,0),internalTax=rows.reduce((n,g)=>n+g.internalTax,0),documentTax=rows.reduce((n,g)=>n+g.documentTax,0);if(gross!==e.refund)throw Error("Return document amount mismatch");
 const taxableGross=rows.filter(g=>g.rate!==null).reduce((n,g)=>n+g.gross,0);
 return {version:1,kind:"return-invoice-practice-review",notice:"練習用・発行不可",originalId:s.id,originalDate:s.businessDate,returnId:e.id,returnDate:e.businessDate,refund:gross,taxableGross,internalTax,documentTax,requiresRoundingReview:rows.some(g=>g.difference!==0),below10000TaxableGross:taxableGross<10000,groups:rows};
}

// Date-versioned issuer settings: registration syntax only, never certification.
// Effective date changes are append-only. The journal additionally prevents retroactive edits.
export function validateIssuerHistory(input){
 if(!Array.isArray(input)||input.length>200)throw Error("Invalid issuer history");
 let previous=null;
 return Array.from(input,v=>{exact(v,["effectiveFrom","issuer"]);const effectiveFrom=day(v.effectiveFrom),issuer=invoiceIssuer(v.issuer);if(previous!==null&&effectiveFrom<=previous)throw Error("Issuer dates must strictly increase");previous=effectiveFrom;return {effectiveFrom,issuer}});
}
export function appendIssuerProfile(history,input,confirmation){
 const old=validateIssuerHistory(history);if(confirmation!=="issuer-profile-verified")throw Error("Explicit issuer profile confirmation required");
 return validateIssuerHistory([...old,input]);
}
export function issuerAtDate(history,businessDate){
 const date=day(businessDate),rows=validateIssuerHistory(history),row=rows.filter(v=>v.effectiveFrom<=date).at(-1);
 if(!row)throw Error("No issuer profile for transaction date");return row;
}
export function makeHistoricalInvoicePracticeDraft(sale,history,{mode,recipient}={}){
 const s=invoiceSale(sale),profile=issuerAtDate(history,s.businessDate),draft=makeInvoicePracticeDraft(s,{mode,recipient,issuer:profile.issuer});
 return {...draft,issuerEffectiveFrom:profile.effectiveFrom};
}
// Independent dated tax-policy simulator. These schedules are NOT live statutory rules.
// Classify food and newspaper separately; group taxable lines by actual rate, not product class.
export const POLICY_CLASSES=Object.freeze(["standard","food","newspaper","exempt","out-of-scope"]);
export function validatePracticeTaxSchedule(input){
 if(!Array.isArray(input)||!input.length||input.length>100)throw Error("Invalid practice tax schedule");
 let previous=null;const ids=new Set();
 return Array.from(input,v=>{exact(v,["id","from","until","rates"]);const key=text(v.id,80),from=day(v.from),until=v.until===null?null:day(v.until);
 if(ids.has(key)||until!==null&&until<from||previous&&(previous.until===null||from<=previous.until))throw Error("Overlapping or duplicate practice policy");ids.add(key);
 exact(v.rates,POLICY_CLASSES);const rates={};for(const k of POLICY_CLASSES)rates[k]=k==="exempt"||k==="out-of-scope"?(v.rates[k]===null?null:(()=>{throw Error("Non-taxable class must not have a rate")})()):integer(v.rates[k],0,100);
 const row={id:key,from,until,rates};previous=row;return row});
}
export function resolvePracticeTaxPolicy(schedule,businessDate){
 const date=day(businessDate),rows=validatePracticeTaxSchedule(schedule),match=rows.find(v=>v.from<=date&&(v.until===null||date<=v.until));
 if(!match)throw Error("No tax policy for transaction date");return match;
}
export function makePracticePolicyQuote(input,schedule){
 exact(input,["businessDate","priceBasis","lines"]);const businessDate=day(input.businessDate),priceBasis=taxBasis(input.priceBasis),policy=resolvePracticeTaxPolicy(schedule,businessDate);
 if(!Array.isArray(input.lines)||!input.lines.length||input.lines.length>LIMITS.lines)throw Error("Invalid cart length");
 const lines=Array.from(input.lines,r=>{exact(r,["sku","name","unitPrice","quantity","classification","discount"]);const sku=text(r.sku,100),name=text(r.name,200),unitPrice=integer(r.unitPrice,0,LIMITS.unit),quantity=integer(r.quantity,1,LIMITS.quantity),classification=r.classification;if(!POLICY_CLASSES.includes(classification))throw Error("Invalid tax classification");const amount=bounded(BigInt(unitPrice)*BigInt(quantity)),discount=integer(r.discount,0,amount);return {sku,name,unitPrice,quantity,classification,discount,rate:policy.rates[classification],base:amount-discount}});
 const groups=new Map();for(const l of lines){const key=l.rate===null?l.classification:"rate:"+l.rate;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(l)}
 const inclusive=priceBasis==="tax-inclusive",summary=[];
 for(const [key,rows] of groups){const rate=rows[0].rate,base=bounded(rows.reduce((n,l)=>n+BigInt(l.base),0n)),tax=rate===null?0:Number(BigInt(base)*BigInt(rate)/BigInt(inclusive?100+rate:100)),gross=bounded(BigInt(base)+(inclusive?0n:BigInt(tax))),allocation=allocateYen(rows.map(l=>l.base),tax);
 for(let i=0;i<rows.length;i++){const l=rows[i];l.tax=allocation[i];l.gross=bounded(BigInt(l.base)+(inclusive?0n:BigInt(l.tax)));l.net=l.gross-l.tax}
 summary.push({key,rate,base,gross,tax,net:gross-tax})}
 const total=bounded(summary.reduce((n,g)=>n+BigInt(g.gross),0n)),tax=summary.reduce((n,g)=>n+g.tax,0);
 return {version:1,kind:"practice-tax-policy-quote",notice:"税率試験用・会計不可",businessDate,priceBasis,policy,lines,groups:summary,total,tax,net:total-tax};
}
export function validatePracticePolicyQuote(quote){
 if(!quote||quote.kind!=="practice-tax-policy-quote"||!Array.isArray(quote.lines))throw Error("Invalid practice quote");
 const lines=quote.lines.map(({sku,name,unitPrice,quantity,classification,discount})=>({sku,name,unitPrice,quantity,classification,discount})),clean=makePracticePolicyQuote({businessDate:quote.businessDate,priceBasis:quote.priceBasis,lines},[quote.policy]);
 if(!refundEqual(quote,clean))throw Error("Practice quote mismatch");return clean;
}

// Portable practice-only document copies. The checksum detects accidental damage,
// not authorship. A trusted committed journal entry and issuer history are required
// to verify and display a copy. These are not issuance records.
export const PRACTICE_DOCUMENT_MAX=512*1024;
function practiceDocumentMeta(v){exact(v,["id","createdAt","mode","recipient"]);const id=uuid(v.id),createdAt=timestamp(v.createdAt),mode=v.mode,recipient=v.recipient;if(!["receipt","standard","simplified","return-review"].includes(mode)||typeof recipient!=="string"||mode==="return-review"&&recipient!=="")throw Error("Invalid document metadata");if(recipient)text(recipient,200);return {id,createdAt,mode,recipient}}
export function makePracticeDocumentRecord(meta,entry,{issuerHistory=[],original=null,priorReturns=[]}={}){
 const m=practiceDocumentMeta(meta),sequence=integer(entry?.sequence,1,Number.MAX_SAFE_INTEGER),e=entry?.event;
 if(!e||m.createdAt<e.createdAt)throw Error("Document predates transaction");
 let document;
 if(m.mode==="return-review"){
  if(e.kind!=="partial-reversal"&&e.kind!=="reversal")throw Error("Select a return transaction");
  document=reviewReturnInvoiceAmounts(original,priorReturns,e);
 }else{
  if(e.kind!=="sale")throw Error("Select a sale transaction");
  document=makeHistoricalInvoicePracticeDraft(e,issuerHistory,{mode:m.mode,recipient:m.recipient});
 }
 return {version:1,kind:"practice-document-copy",notice:"練習用・発行不可",...m,registerId:uuid(e.registerId),transactionId:uuid(e.id),sequence,businessDate:day(e.businessDate),document};
}
export function validatePracticeDocumentRecord(record,entry,context){
 if(!record||record.kind!=="practice-document-copy")throw Error("Invalid practice document copy");
 const clean=makePracticeDocumentRecord({id:record.id,createdAt:record.createdAt,mode:record.mode,recipient:record.recipient},entry,context);
 if(!refundEqual(record,clean))throw Error("Document does not match committed transaction or issuer history");return clean;
}
async function documentDigest(v){const bytes=new TextEncoder().encode(JSON.stringify(v));if(bytes.length>PRACTICE_DOCUMENT_MAX)throw Error("Practice document too large");return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("")}
export async function encodePracticeDocument(record,entry,context){
 const payload=validatePracticeDocumentRecord(record,entry,context),checksum=await documentDigest(payload),result=JSON.stringify({format:"ogb-pos-practice-document",payload,checksum});
 if(new TextEncoder().encode(result).length>PRACTICE_DOCUMENT_MAX)throw Error("Practice document too large");return result;
}
export async function decodePracticeDocument(input,entry,context){
 if(typeof input!=="string"||input.length>PRACTICE_DOCUMENT_MAX||new TextEncoder().encode(input).length>PRACTICE_DOCUMENT_MAX)throw Error("Practice document too large");
 const v=JSON.parse(input);exact(v,["format","payload","checksum"]);
 if(v.format!=="ogb-pos-practice-document"||typeof v.checksum!=="string"||!/^[0-9a-f]{64}$/.test(v.checksum)||await documentDigest(v.payload)!==v.checksum)throw Error("Practice document checksum mismatch");
 return validatePracticeDocumentRecord(v.payload,entry,context);
}

// Bounded practice archive, separate from live transaction records.
// Record identity is immutable; identical repeats are idempotent, conflicts fail.
export const PRACTICE_ARCHIVE_LIMITS=Object.freeze({records:10000,bytes:32*1024*1024});
export const PRACTICE_STORAGE_LIMITS=Object.freeze({records:2*PRACTICE_ARCHIVE_LIMITS.records,bytes:2*PRACTICE_ARCHIVE_LIMITS.bytes});
export function practiceArchiveShape(v,registerId){return boundedPracticeArchive(v,registerId,PRACTICE_ARCHIVE_LIMITS)}
export function practiceStorageArchiveShape(v,registerId){return boundedPracticeArchive(v,registerId,PRACTICE_STORAGE_LIMITS)}
export const PRACTICE_LONG_STORAGE_LIMITS=Object.freeze({records:3*PRACTICE_ARCHIVE_LIMITS.records,bytes:3*PRACTICE_ARCHIVE_LIMITS.bytes});
export function practiceLongStorageArchiveShape(v,registerId){return boundedPracticeArchive(v,registerId,PRACTICE_LONG_STORAGE_LIMITS)}
function boundedPracticeArchive(v,registerId,limits){
 exact(v,["version","registerId","records"]);if(v.version!==1||v.registerId!==uuid(registerId)||!Array.isArray(v.records)||v.records.length>limits.records)throw Error("Invalid practice archive");
 const ids=new Set(),records=Array.from(v.records,r=>{if(!r||r.kind!=="practice-document-copy"||r.registerId!==registerId||ids.has(uuid(r.id))||new TextEncoder().encode(JSON.stringify(r)).length>PRACTICE_DOCUMENT_MAX)throw Error("Invalid archive record");ids.add(r.id);return r});
 const result={version:1,registerId,records};if(new TextEncoder().encode(JSON.stringify(result)).length>limits.bytes)throw Error("Practice archive capacity reached");return result;
}
export function mergePracticeArchive(old,incoming,registerId){
 const a=practiceArchiveShape(old,registerId),b=practiceArchiveShape(incoming,registerId),map=new Map(a.records.map(r=>[r.id,r]));let added=0,duplicates=0;
 for(const r of b.records){const existing=map.get(r.id);if(existing){if(!refundEqual(existing,r))throw Error("Practice document ID conflict");duplicates++}else{map.set(r.id,r);added++}}
 return {value:practiceArchiveShape({version:1,registerId,records:[...map.values()]},registerId),added,duplicates};
}
async function practiceArchiveDigest(v){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(v)))),n=>n.toString(16).padStart(2,"0")).join("")}
export async function encodePracticeArchive(v,registerId){const payload=practiceArchiveShape(v,registerId);return JSON.stringify({format:"ogb-pos-practice-document-archive",payload,checksum:await practiceArchiveDigest(payload)})}
export async function decodePracticeArchive(input,registerId){if(typeof input!=="string"||input.length>PRACTICE_ARCHIVE_LIMITS.bytes+1024||new TextEncoder().encode(input).length>PRACTICE_ARCHIVE_LIMITS.bytes+1024)throw Error("Practice archive too large");const v=JSON.parse(input);exact(v,["format","payload","checksum"]);if(v.format!=="ogb-pos-practice-document-archive"||typeof v.checksum!=="string"||await practiceArchiveDigest(v.payload)!==v.checksum)throw Error("Practice archive checksum mismatch");return practiceArchiveShape(v.payload,registerId)}

export function searchPracticeArchive(input,registerId,{query="",page=1,pageSize=50}={}){
 const archive=practiceArchiveShape(input,registerId);
 if(typeof query!=="string"||query.length>200||!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)throw Error("Invalid document search");
 const norm=s=>String(s??"").normalize("NFKC").toLowerCase(),q=norm(query.trim());
 const matches=archive.records.filter(r=>!q||[r.sequence,r.businessDate,r.recipient,r.id,r.document?.issuerName,r.mode].some(v=>norm(v).includes(q)));
 const pages=Math.max(1,Math.ceil(matches.length/pageSize)),current=Math.min(page,pages),records=matches.slice().reverse().slice((current-1)*pageSize,current*pageSize);
 return {records,total:archive.records.length,matches:matches.length,page:current,pages,bytes:new TextEncoder().encode(JSON.stringify(archive)).length,limits:{...PRACTICE_ARCHIVE_LIMITS}};
}

// Partitioned archive transport: complete snapshot, not a retention/delete operation.
export const PRACTICE_PART_LIMITS=Object.freeze({files:129,rows:1000,bytes:4*1024*1024,inputBytes:48*1024*1024});
const partBytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
export async function encodePracticeArchiveParts(input,registerId,{maxRows=PRACTICE_PART_LIMITS.rows}={}){
 const archive=practiceArchiveShape(input,registerId);
 if(!Number.isSafeInteger(maxRows)||maxRows<1||maxRows>PRACTICE_PART_LIMITS.rows)throw Error("Invalid document part size");
 const setId=crypto.randomUUID(),files=[],parts=[];let records=[],start=0,size=0;
 async function flush(){if(!records.length)return;
  const payload={setId,registerId,number:parts.length+1,start,records},checksum=await practiceArchiveDigest(payload),file={format:"ogb-pos-practice-document-part",version:1,payload,checksum};
  if(partBytes(file)>PRACTICE_PART_LIMITS.bytes||parts.length>=PRACTICE_PART_LIMITS.files-1)throw Error("Document part limit");
  parts.push({number:payload.number,start,count:records.length,checksum});files.push({name:"OGB-POS-DOC-"+setId+"-"+String(payload.number).padStart(3,"0")+".json",text:JSON.stringify(file)});start+=records.length;records=[];size=0;
 }
 for(const r of archive.records){const n=partBytes(r)+1;if(records.length>=maxRows||size+n>PRACTICE_PART_LIMITS.bytes-2048)await flush();records.push(r);size+=n}await flush();
 const payload={setId,registerId,count:archive.records.length,archiveChecksum:await practiceArchiveDigest(archive),parts},checksum=await practiceArchiveDigest(payload),manifest={format:"ogb-pos-practice-document-index",version:1,payload,checksum};
 files.unshift({name:"OGB-POS-DOC-"+setId+"-index.json",text:JSON.stringify(manifest)});return {files,count:archive.records.length,setId};
}
export async function decodePracticeArchiveParts(texts,registerId){
 uuid(registerId);if(!Array.isArray(texts)||texts.length<1||texts.length>PRACTICE_PART_LIMITS.files)throw Error("Invalid document file count");
 let manifest=null,total=0;const parts=new Map();
 for(const text of texts){if(typeof text!=="string"||text.length>PRACTICE_PART_LIMITS.bytes)throw Error("Invalid document file size");const n=new TextEncoder().encode(text).length;total+=n;if(n>PRACTICE_PART_LIMITS.bytes||total>PRACTICE_PART_LIMITS.inputBytes)throw Error("Document files too large");
  const f=JSON.parse(text);exact(f,["format","version","payload","checksum"]);if(f.version!==1||typeof f.checksum!=="string"||await practiceArchiveDigest(f.payload)!==f.checksum)throw Error("Document part checksum mismatch");
  const p=f.payload;if(f.format==="ogb-pos-practice-document-index"){if(manifest)throw Error("Duplicate document manifest");exact(p,["setId","registerId","count","archiveChecksum","parts"]);manifest=p;continue}
  if(f.format!=="ogb-pos-practice-document-part")throw Error("Unknown document file");exact(p,["setId","registerId","number","start","records"]);
  if(!Number.isSafeInteger(p.number)||p.number<1||p.number>=PRACTICE_PART_LIMITS.files||parts.has(p.number)||!Array.isArray(p.records)||!p.records.length||p.records.length>PRACTICE_PART_LIMITS.rows)throw Error("Invalid or duplicate document part");parts.set(p.number,f)
 }
 if(!manifest||manifest.registerId!==registerId||!Array.isArray(manifest.parts)||manifest.parts.length!==parts.size||!Number.isSafeInteger(manifest.count)||manifest.count<0||manifest.count>PRACTICE_ARCHIVE_LIMITS.records)throw Error("Incomplete document archive");
 uuid(manifest.setId);const records=[];
 for(let i=0;i<manifest.parts.length;i++){const m=manifest.parts[i],f=parts.get(i+1);exact(m,["number","start","count","checksum"]);if(!f||m.number!==i+1||m.start!==records.length||m.count!==f.payload.records.length||m.checksum!==f.checksum||f.payload.setId!==manifest.setId||f.payload.registerId!==registerId||f.payload.start!==m.start)throw Error("Mixed or incomplete document archive");records.push(...f.payload.records);if(records.length>PRACTICE_ARCHIVE_LIMITS.records)throw Error("Document count limit")}
 const archive=practiceArchiveShape({version:1,registerId,records},registerId);if(records.length!==manifest.count||await practiceArchiveDigest(archive)!==manifest.archiveChecksum)throw Error("Document archive checksum mismatch");return archive;
}

// Independently bounded document volumes. This transport is not a journal
// restore format: callers must separately validate all original transactions.
export const PRACTICE_VOLUME_LIMITS=Object.freeze({volumes:120,manifestBytes:128*1024,inputBytes:256*1024*1024});
export async function encodePracticeArchiveVolumes(records,registerId,{maxRows=PRACTICE_ARCHIVE_LIMITS.records}={}){
 uuid(registerId);
 if(!Array.isArray(records)||records.length>PRACTICE_VOLUME_LIMITS.volumes*PRACTICE_ARCHIVE_LIMITS.records||!Number.isSafeInteger(maxRows)||maxRows<1||maxRows>PRACTICE_ARCHIVE_LIMITS.records)throw Error("Invalid document volume input");
 const setId=crypto.randomUUID(),files=[],volumes=[],seen=new Set(),base=partBytes({version:1,registerId,records:[]});
 let group=[],size=base,start=0,totalBytes=0;
 async function flush(){
  if(!group.length)return;
  if(volumes.length>=PRACTICE_VOLUME_LIMITS.volumes)throw Error("Document volume count limit");
  const payload={setId,registerId,number:volumes.length+1,start,archive:practiceArchiveShape({version:1,registerId,records:group},registerId)},checksum=await practiceArchiveDigest(payload),file=JSON.stringify({format:"ogb-pos-practice-document-volume",version:1,payload,checksum}),fileBytes=new TextEncoder().encode(file).length;
  totalBytes+=fileBytes;if(fileBytes>PRACTICE_ARCHIVE_LIMITS.bytes+2048||totalBytes>PRACTICE_VOLUME_LIMITS.inputBytes-PRACTICE_VOLUME_LIMITS.manifestBytes)throw Error("Document volume size limit");
  volumes.push({number:payload.number,start,count:group.length,checksum});
  files.push({name:"OGB-POS-DOC-VOLUME-"+setId+"-"+String(payload.number).padStart(3,"0")+".json",text:file});
  start+=group.length;group=[];size=base
 }
 for(const record of records){
  const clean=practiceArchiveShape({version:1,registerId,records:[record]},registerId).records[0];
  if(seen.has(clean.id))throw Error("Duplicate document across volumes");seen.add(clean.id);
  const n=partBytes(clean);
  if(group.length&&(group.length>=maxRows||size+n+1>PRACTICE_ARCHIVE_LIMITS.bytes))await flush();
  size+=n+(group.length?1:0);group.push(clean)
 }await flush();
 const payload={setId,registerId,count:start,volumes},checksum=await practiceArchiveDigest(payload),manifest=JSON.stringify({format:"ogb-pos-practice-document-volume-index",version:1,payload,checksum});
 if(new TextEncoder().encode(manifest).length>PRACTICE_VOLUME_LIMITS.manifestBytes)throw Error("Document volume manifest too large");
 files.unshift({name:"OGB-POS-DOC-VOLUME-"+setId+"-index.json",text:manifest});
 return {files,count:start,setId,volumes:volumes.length}
}
export async function decodePracticeArchiveVolumes(texts,registerId){
 uuid(registerId);
 if(!Array.isArray(texts)||!texts.length||texts.length>PRACTICE_VOLUME_LIMITS.volumes+1)throw Error("Invalid document volume file count");
 let manifest=null,totalBytes=0;const files=new Map();
 for(const text of texts){
  if(typeof text!=="string"||text.length>PRACTICE_ARCHIVE_LIMITS.bytes+2048)throw Error("Invalid document volume size");
  const n=new TextEncoder().encode(text).length;totalBytes+=n;
  if(n>PRACTICE_ARCHIVE_LIMITS.bytes+2048||totalBytes>PRACTICE_VOLUME_LIMITS.inputBytes)throw Error("Document volume input limit");
  const f=JSON.parse(text);exact(f,["format","version","payload","checksum"]);
  if(f.version!==1||typeof f.checksum!=="string"||await practiceArchiveDigest(f.payload)!==f.checksum)throw Error("Document volume checksum mismatch");
  const p=f.payload;
  if(f.format==="ogb-pos-practice-document-volume-index"){
   if(manifest||n>PRACTICE_VOLUME_LIMITS.manifestBytes)throw Error("Invalid or duplicate document volume manifest");
   exact(p,["setId","registerId","count","volumes"]);manifest=p;continue
  }
  if(f.format!=="ogb-pos-practice-document-volume")throw Error("Unknown document volume format");
  exact(p,["setId","registerId","number","start","archive"]);
  if(!Number.isSafeInteger(p.number)||p.number<1||p.number>PRACTICE_VOLUME_LIMITS.volumes||files.has(p.number)||p.registerId!==registerId)throw Error("Invalid or duplicate document volume");
  const archive=practiceArchiveShape(p.archive,registerId);
  if(!archive.records.length)throw Error("Empty document volume");
  files.set(p.number,{...f,payload:{...p,archive}})
 }
 if(!manifest||manifest.registerId!==registerId||!Array.isArray(manifest.volumes)||manifest.volumes.length!==files.size||!Number.isSafeInteger(manifest.count)||manifest.count<0||manifest.count>PRACTICE_VOLUME_LIMITS.volumes*PRACTICE_ARCHIVE_LIMITS.records)throw Error("Incomplete document volume set");
 uuid(manifest.setId);let count=0;const volumes=[],seen=new Set();
 for(let i=0;i<manifest.volumes.length;i++){
  const m=manifest.volumes[i],f=files.get(i+1);exact(m,["number","start","count","checksum"]);
  if(!f||m.number!==i+1||m.start!==count||m.count!==f.payload.archive.records.length||m.checksum!==f.checksum||f.payload.setId!==manifest.setId||f.payload.start!==count)throw Error("Mixed or incomplete document volume set");
  for(const record of f.payload.archive.records){if(seen.has(record.id))throw Error("Duplicate document across volumes");seen.add(record.id)}
  volumes.push(f.payload.archive);count+=m.count
 }
 if(count!==manifest.count)throw Error("Document volume count mismatch");
 return {registerId,setId:manifest.setId,count,volumes}
}
