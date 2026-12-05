import assert from 'node:assert/strict';
import {calculateCart,makeCashSale,validateSale,makeCashReversal,percentageDiscount,applyLinePercent,applyBasketDiscount,readReturnBalance,makeCashPartialReversal,validateCashPartialReversal,calculateTaxCart,applyTaxLinePercent,applyTaxBasketDiscount,makeTaxCashSale,validateTaxCashSale,readTaxReturnBalance,makeTaxCashPartialReversal,validateTaxCashPartialReversal,makeTaxCashRemainingReversal,makeInvoicePracticeDraft,validateInvoicePracticeDraft,reviewReturnInvoiceAmounts,validateIssuerHistory,appendIssuerProfile,issuerAtDate,makeHistoricalInvoicePracticeDraft,resolvePracticeTaxPolicy,makePracticePolicyQuote,validatePracticePolicyQuote,makePracticeDocumentRecord,validatePracticeDocumentRecord,encodePracticeDocument,decodePracticeDocument,PRACTICE_ARCHIVE_LIMITS,practiceArchiveShape,searchPracticeArchive,encodePracticeArchive,decodePracticeArchive,LIMITS} from '../pos-dev/core.mjs';
const id='11111111-1111-4111-8111-111111111111',registerId='22222222-2222-4222-8222-222222222222',rid='33333333-3333-4333-8333-333333333333',createdAt='2026-12-02T01:00:00.000Z',businessDate='2026-12-02';
const line=(sku,unitPrice,quantity,rate,discount=0)=>({sku,name:'商品'+sku,unitPrice,quantity,rate,discount});
const lines=[line('A',108,2,8),line('B',110,3,10,30)];
const cart=calculateCart(lines);assert.equal(cart.total,516);assert.deepEqual(cart.rates,[{rate:8,gross:216,tax:16,net:200},{rate:10,gross:300,tax:27,net:273}]);assert.equal(cart.tax,43);
assert.equal(calculateCart([line('A',7,1,10),line('B',7,1,10)]).tax,1); // once per rate, not once per line
assert.equal(calculateCart([line('A',100,1,8,100)]).total,0);
assert.throws(()=>calculateCart(new Array(1)));
const args={id,registerId,businessDate,createdAt,lines,received:1000};
const s=makeCashSale(args);assert.equal(s.payment.change,484);assert.deepEqual(validateSale(JSON.parse(JSON.stringify(s))),s);
lines[0].unitPrice=200;assert.equal(s.cart.lines[0].unitPrice,108);lines[0].unitPrice=108;
for(const bad of [[],[line('A',1,0,8)],[line('A',1.2,1,8)],[line('A',100,1,5)],[line('A',100,1,8,101)],[line('A',LIMITS.unit,9999,8)],[line('A',NaN,1,8)],[{...line('A',100,1,8),cardNumber:'not-allowed'}],[{...line('A',100,1,8),name:'abc\u0000'}]])assert.throws(()=>calculateCart(bad));
assert.throws(()=>makeCashSale({...args,received:515}));assert.throws(()=>makeCashSale({...args,createdAt:'2026-02-30T01:00:00.000Z'}));assert.throws(()=>makeCashSale({...args,businessDate:'2026-02-30'}));assert.throws(()=>makeCashSale({...args,id:'invalid'}));assert.throws(()=>makeCashSale({...args,card:'not-allowed'}));
assert.throws(()=>validateSale({...s,cart:{...s.cart,total:1}}));assert.throws(()=>validateSale({...s,payment:{...s.payment,change:485}}));assert.throws(()=>validateSale({...s,cart:{...s.cart,rates:[{...s.cart.rates[0],tax:0},s.cart.rates[1]]}}));assert.throws(()=>validateSale({...s,cart:{...s.cart,lines:[{...s.cart.lines[0],gross:1},s.cart.lines[1]]}}));
const rr={id:rid,registerId,businessDate,createdAt:'2026-12-02T01:01:00.000Z',reason:'entry-error'};const reverse=makeCashReversal(rr,s);assert.equal(reverse.originalId,id);assert.equal(reverse.refund,516);assert.equal(reverse.delta,-516);assert.throws(()=>makeCashReversal({...rr,id},s));assert.throws(()=>makeCashReversal({...rr,createdAt:'2026-12-02T00:59:00.000Z'},s));assert.throws(()=>makeCashReversal({...rr,reason:'arbitrary'},s));assert.throws(()=>makeCashReversal(rr,{...s,payment:{...s.payment,change:0}}));
console.log('PASS POS calculation foundation: tax grouping, integer bounds, strict fields, snapshots, cash change, tamper validation and reversal proposal');

const pct=[line('A',108,2,8),line('B',110,3,10,30)];
assert.equal(percentageDiscount(109,10),10);assert.throws(()=>percentageDiscount(100,101));assert.throws(()=>percentageDiscount(100,1.5));
const lp=applyLinePercent(pct,1,20);assert.equal(lp[1].discount,66);assert.equal(pct[1].discount,30);
const extra=applyBasketDiscount(pct,'yen',100);assert.deepEqual(extra.map(r=>r.discount),[42,88]);assert.equal(calculateCart(extra).total,416);
assert.equal(calculateCart(applyBasketDiscount(pct,'percent',10)).total,465);
assert.equal(calculateCart(applyBasketDiscount(pct,'percent',100)).total,0);
assert.deepEqual(applyBasketDiscount([line('A',1,1,8),line('B',1,1,10),line('C',1,1,10)],'yen',2).map(r=>r.discount),[1,1,0]);
assert.deepEqual(applyBasketDiscount([line('A',100,1,8,100)],'percent',100),[line('A',100,1,8,100)]);
for(const [kind,value] of [['yen',517],['percent',101],['percent',-1],['percent',1.5],['invalid',1]])assert.throws(()=>applyBasketDiscount(pct,kind,value));
const ds=makeCashSale({...args,lines:extra,received:1000});assert.deepEqual(validateSale(JSON.parse(JSON.stringify(ds))),ds);assert.equal(makeCashReversal(rr,ds).refund,416);assert.equal(calculateCart(pct).total,516);
for(let v=0;v<=516;v++){const next=applyBasketDiscount(pct,'yen',v);assert.equal(calculateCart(next).total,516-v)}
console.log('PASS line percentage, mixed-rate basket discount allocation, rounding, zero total, invalid inputs, immutable source and refund compatibility');

const partialSale=makeCashSale({...args,lines:[line('A',108,3,8,5),line('A',110,2,10,1),line('FREE',100,2,10,200)],received:1000});
const returnId=n=>String(n).padStart(8,'0')+'-4444-4444-8444-444444444444';
const input=(n,selection)=>({id:returnId(n),registerId,businessDate:'2026-12-03',createdAt:'2026-12-03T01:00:00.000Z',reason:'customer-return',selection});
const select=(lineIndex,quantity)=>({lineIndex,quantity});
const p1=makeCashPartialReversal(input(1,[select(0,1),select(1,1)]),partialSale);
assert.equal(p1.refund,215);assert.deepEqual(p1.lines.map(l=>l.gross),[106,109]);assert.equal(p1.tax,16);
assert.deepEqual(validateCashPartialReversal(JSON.parse(JSON.stringify(p1)),partialSale),p1);
const p2=makeCashPartialReversal(input(2,[select(0,2)]),partialSale,[p1]);
assert.equal(p2.refund,213);assert.equal(readReturnBalance(partialSale,[p1,p2]).remainingRefund,110);
const p3=makeCashPartialReversal(input(3,[select(1,1),select(2,2)]),partialSale,[p1,p2]);
const finalBalance=readReturnBalance(partialSale,[p1,p2,p3]);assert.equal(finalBalance.fullyReturned,true);assert.equal(finalBalance.refunded,partialSale.cart.total);assert.equal(finalBalance.refundedTax,partialSale.cart.tax);assert.equal(finalBalance.remainingRefund,0);assert.ok(finalBalance.lines.every(l=>l.remainingQuantity===0));
assert.throws(()=>makeCashPartialReversal(input(4,[select(0,1)]),partialSale,[p1,p2,p3]));
for(const selection of [[],[select(0,0)],[select(0,4)],[select(0,1),select(0,1)],[select(3,1)],[select(1,1.5)],new Array(1)])assert.throws(()=>makeCashPartialReversal(input(4,selection),partialSale));
assert.throws(()=>makeCashPartialReversal(input(4,[select(0,3)]),partialSale,[p1]));assert.throws(()=>makeCashPartialReversal(input(1,[select(0,1)]),partialSale,[p1]));
assert.throws(()=>makeCashPartialReversal({...input(4,[select(0,1)]),businessDate:'2026-12-01'},partialSale));
assert.throws(()=>validateCashPartialReversal({...p1,refund:p1.refund+1},partialSale));assert.throws(()=>validateCashPartialReversal({...p1,lines:[{...p1.lines[0],sku:'other'},p1.lines[1]]},partialSale));assert.throws(()=>readReturnBalance(partialSale,[{...p1,tax:999}]));assert.throws(()=>readReturnBalance(partialSale,[p1,p1]));
const legacy=makeCashReversal({...rr,id:returnId(5)},partialSale);assert.equal(readReturnBalance(partialSale,[legacy]).fullyReturned,true);assert.throws(()=>readReturnBalance(partialSale,[p1,legacy]));assert.throws(()=>makeCashPartialReversal(input(6,[select(0,1)]),partialSale,[legacy]));
const zero=makeCashPartialReversal(input(7,[select(2,1)]),partialSale);assert.equal(zero.refund,0);assert.equal(zero.tax,0);assert.equal(readReturnBalance(partialSale,[zero]).lines[2].remainingQuantity,1);
for(const rate of [8,10])for(let q=1;q<=12;q++)for(let discount=0;discount<=Math.min(q*7,20);discount++){const sale=makeCashSale({...args,lines:[line('T',7,q,rate,discount)],received:1000}),history=[];for(let n=1;n<=q;n++)history.push(makeCashPartialReversal(input(n,[select(0,1)]),sale,history));const balance=readReturnBalance(sale,history);assert.equal(balance.refunded,sale.cart.total);assert.equal(balance.refundedTax,sale.cart.tax);assert.equal(balance.fullyReturned,true)}
console.log('PASS partial return calculation: original line identity, quantity balance, proportional discount, cumulative rate tax, tamper/duplicate rejection, legacy full reversal and zero refund');

const taxLine=(sku,unitPrice,quantity,taxCategory,discount=0)=>({sku,name:"商品"+sku,unitPrice,quantity,taxCategory,discount});
const taxRows=[taxLine("S",1000,1,"standard"),taxLine("R",1000,1,"reduced"),taxLine("E",500,1,"exempt"),taxLine("N",500,1,"out-of-scope")];
const exclusive=calculateTaxCart(taxRows,"tax-exclusive");assert.equal(exclusive.total,3180);assert.equal(exclusive.tax,180);assert.equal(exclusive.net,3000);assert.deepEqual(exclusive.groups.map(g=>[g.taxCategory,g.rate,g.gross,g.tax]),[["standard",10,1100,100],["reduced",8,1080,80],["exempt",null,500,0],["out-of-scope",null,500,0]]);
const inclusive=calculateTaxCart([taxLine("S",1100,1,"standard"),taxLine("R",1080,1,"reduced"),taxLine("E",500,1,"exempt"),taxLine("N",500,1,"out-of-scope")],"tax-inclusive");assert.equal(inclusive.total,3180);assert.equal(inclusive.tax,180);assert.equal(inclusive.net,3000);
for(const basis of ["tax-inclusive","tax-exclusive"]){const tiny=calculateTaxCart([taxLine("1",7,1,"standard"),taxLine("2",7,1,"standard")],basis);assert.equal(tiny.tax,1);assert.deepEqual(tiny.lines.map(l=>l.tax),[1,0]);assert.equal(tiny.lines.reduce((n,l)=>n+l.gross,0),tiny.total);assert.equal(tiny.lines.reduce((n,l)=>n+l.net,0),tiny.net);const zeroCart=calculateTaxCart([taxLine("Z",100,1,"reduced",100)],basis);assert.equal(zeroCart.total,0);assert.equal(zeroCart.tax,0)}
const lpTax=applyTaxLinePercent(taxRows,"tax-exclusive",0,10);assert.equal(lpTax[0].discount,100);assert.equal(calculateTaxCart(lpTax,"tax-exclusive").total,3070);
const bd=applyTaxBasketDiscount(taxRows,"tax-exclusive","percent",10);assert.deepEqual(bd.map(l=>l.discount),[100,100,50,50]);assert.equal(calculateTaxCart(bd,"tax-exclusive").total,2862);
const fixed=applyTaxBasketDiscount(taxRows,"tax-inclusive","yen",101);assert.equal(calculateTaxCart(fixed,"tax-inclusive").total,2899);assert.equal(fixed.reduce((n,l)=>n+l.discount,0),101);
assert.equal(calculateTaxCart(applyTaxBasketDiscount(taxRows,"tax-exclusive","percent",100),"tax-exclusive").total,0);assert.equal(taxRows[0].discount,0);
const taxSale=makeTaxCashSale({...args,priceBasis:"tax-exclusive",lines:taxRows,received:4000});assert.equal(taxSale.payment.change,820);assert.deepEqual(validateTaxCashSale(JSON.parse(JSON.stringify(taxSale))),taxSale);
assert.throws(()=>validateSale(taxSale));assert.throws(()=>validateTaxCashSale(s));assert.throws(()=>makeCashPartialReversal(input(1,[select(0,1)]),taxSale));assert.throws(()=>makeCashReversal(rr,taxSale));
for(const bad of [{...taxSale,cart:{...taxSale.cart,tax:179}},{...taxSale,payment:{...taxSale.payment,change:821}},{...taxSale,cart:{...taxSale.cart,lines:taxSale.cart.lines.map((l,i)=>i===0?{...l,tax:99}:l)}},{...taxSale,cart:{...taxSale.cart,groups:taxSale.cart.groups.map((g,i)=>i===2?{...g,taxCategory:"out-of-scope"}:g)}}])assert.throws(()=>validateTaxCashSale(bad));
for(const bad of [[],new Array(1),[taxLine("bad",100,1,"0%")],[taxLine("bad",100,1,"standard",101)],[taxLine("bad",LIMITS.unit,11,"standard")],[taxLine("bad",LIMITS.unit,10,"standard")],[{...taxRows[0],priceBasis:"tax-inclusive"}]])assert.throws(()=>calculateTaxCart(bad,"tax-exclusive"));
assert.throws(()=>calculateTaxCart(taxRows,"mixed"));assert.throws(()=>applyTaxBasketDiscount(taxRows,"tax-exclusive","yen",3001));assert.throws(()=>makeTaxCashSale({...args,priceBasis:"tax-exclusive",lines:taxRows,received:3179}));
for(const basis of ["tax-inclusive","tax-exclusive"])for(let n=0;n<=100;n++){const rows=[taxLine("A",n,1,"standard"),taxLine("B",n+1,1,"standard"),taxLine("C",n+2,1,"reduced"),taxLine("D",n,1,"exempt"),taxLine("E",n,1,"out-of-scope")],cart=calculateTaxCart(rows,basis);for(const key of ["gross","net","tax"])assert.equal(cart.lines.reduce((sum,l)=>sum+l[key],0),cart.groups.reduce((sum,g)=>sum+g[key],0));assert.equal(cart.net+cart.tax,cart.total);for(const l of cart.lines)assert.equal(l.net+l.tax,l.gross)}
console.log("PASS v2 tax proposals: exclusive/inclusive, four categories, rate rounding once, deterministic allocation, discounts, limits and v1 format isolation");

for(const basis of ["tax-inclusive","tax-exclusive"]){
 const sale=makeTaxCashSale({...args,priceBasis:basis,lines:[taxLine("A",101,3,"standard",2),taxLine("A",7,2,"standard",1),taxLine("B",108,2,"reduced",3),taxLine("E",500,2,"exempt",1),taxLine("N",500,3,"out-of-scope",2),taxLine("FREE",50,2,"standard",100)],received:10000});
 const history=[],first=makeTaxCashPartialReversal(input(1,[select(0,1),select(2,1),select(3,1),select(4,1),select(5,1)]),sale);
 assert.equal(first.version,3);assert.equal(first.priorReturns,0);assert.deepEqual(validateTaxCashPartialReversal(JSON.parse(JSON.stringify(first)),sale),first);history.push(first);
 assert.equal(first.lines.find(l=>l.taxCategory==="exempt").tax,0);assert.equal(first.lines.find(l=>l.taxCategory==="out-of-scope").tax,0);assert.equal(first.lines.find(l=>l.sku==="FREE").gross,0);
 const second=makeTaxCashPartialReversal(input(2,[select(1,1),select(0,1)]),sale,history);history.push(second);assert.equal(second.priorReturns,1);
 const bal=readTaxReturnBalance(sale,history);assert.equal(bal.lines[0].remainingQuantity,1);assert.equal(bal.lines[1].remainingQuantity,1);assert.equal(bal.lines[5].remainingQuantity,1);
 assert.throws(()=>makeTaxCashPartialReversal(input(3,[select(0,2)]),sale,history));
 assert.throws(()=>makeTaxCashPartialReversal(input(2,[select(0,1)]),sale,history));
 assert.throws(()=>makeTaxCashPartialReversal({...input(3,[select(0,1)]),businessDate:"2026-12-01"},sale,history));
 for(const bad of [[],[select(0,0)],[select(0,1),select(0,1)],[select(6,1)],[select(0,0.5)],new Array(1)])assert.throws(()=>makeTaxCashPartialReversal(input(3,bad),sale,history));
 for(const bad of [{...first,refund:first.refund+1},{...first,priorReturns:1},{...first,priceBasis:basis==="tax-inclusive"?"tax-exclusive":"tax-inclusive"},{...first,lines:first.lines.map((l,i)=>i===0?{...l,tax:l.tax+1}:l)},{...first,groups:first.groups.map((g,i)=>i===0?{...g,taxCategory:"out-of-scope"}:g)}])assert.throws(()=>validateTaxCashPartialReversal(bad,sale));
 assert.throws(()=>readTaxReturnBalance(sale,[second,first]));assert.throws(()=>readTaxReturnBalance(sale,[first,first]));assert.throws(()=>readTaxReturnBalance(sale,[p1]));
 const {selection:ignored,...remainingInput}=input(3,[]);const last=makeTaxCashRemainingReversal(remainingInput,sale,history);assert.equal(last.refund,bal.remainingRefund);history.push(last);
 const end=readTaxReturnBalance(sale,history);assert.equal(end.fullyReturned,true);assert.equal(end.remainingRefund,0);assert.equal(end.remainingTax,0);assert.equal(end.remainingDiscount,0);
 const sum=(k)=>history.reduce((n,e)=>n+e[k],0);assert.equal(sum("refund"),sale.cart.total);assert.equal(sum("tax"),sale.cart.tax);assert.equal(sum("base"),sale.cart.base);assert.equal(sum("net"),sale.cart.net);
 for(const [i,l] of sale.cart.lines.entries())for(const k of ["quantity","discount","base","tax","gross","net"])assert.equal(history.flatMap(e=>e.lines).filter(r=>r.lineIndex===i).reduce((n,r)=>n+r[k],0),l[k]);
 for(const group of sale.cart.groups)for(const k of ["base","gross","net","tax"])assert.equal(history.flatMap(e=>e.groups).filter(g=>g.taxCategory===group.taxCategory).reduce((n,g)=>n+g[k],0),group[k]);
 assert.throws(()=>makeTaxCashRemainingReversal(remainingInput,sale,history));assert.throws(()=>validateCashPartialReversal(first,sale));assert.throws(()=>validateTaxCashPartialReversal(p1,partialSale));
}
for(const basis of ["tax-inclusive","tax-exclusive"])for(const category of ["standard","reduced","exempt","out-of-scope"])for(let q=1;q<=8;q++)for(let price=0;price<=12;price++)for(const discount of new Set([0,Math.floor(price*q/2),price*q])){
 const sale=makeTaxCashSale({...args,priceBasis:basis,lines:[taxLine("T",price,q,category,discount),taxLine("S",7,1,category)],received:1000}),history=[];
 for(let n=1;n<=q;n++)history.push(makeTaxCashPartialReversal(input(n,[select(0,1)]),sale,history));
 history.push(makeTaxCashPartialReversal(input(q+1,[select(1,1)]),sale,history));
 const bal=readTaxReturnBalance(sale,history);assert.equal(bal.refunded,sale.cart.total);assert.equal(bal.refundedTax,sale.cart.tax);assert.equal(bal.remainingRefund,0);assert.ok(history.every(e=>e.lines.every(l=>l.net>=0&&l.tax>=0&&l.discount>=0&&l.gross===l.net+l.tax)));
}
console.log("PASS v3 tax return proposals: original tax allocation, four categories, both price bases, repeated partial/full remainder, exact line/group reconciliation, tamper rejection and legacy isolation");

const invoiceIssuer={name:"練習商店",registrationNumber:"T1234567890123",simplifiedEligible:true};
const opt={mode:"simplified",issuer:invoiceIssuer,recipient:""};
const invoice=makeInvoicePracticeDraft(taxSale,opt);assert.equal(invoice.notice,"練習用・発行不可");assert.equal(invoice.registrationVerified,false);assert.equal(invoice.total,3180);assert.equal(invoice.tax,180);assert.equal(invoice.lines.filter(l=>l.reduced).length,1);assert.deepEqual(invoice.taxable.map(g=>[g.rate,g.gross,g.tax]),[[10,1100,100],[8,1080,80]]);assert.deepEqual(invoice.nonTaxable.map(g=>g.taxCategory),["exempt","out-of-scope"]);assert.deepEqual(validateInvoicePracticeDraft(JSON.parse(JSON.stringify(invoice)),taxSale,opt),invoice);
assert.throws(()=>makeInvoicePracticeDraft(taxSale,{...opt,mode:"standard"}));assert.equal(makeInvoicePracticeDraft(taxSale,{...opt,mode:"standard",recipient:"練習購入者"}).recipient,"練習購入者");assert.throws(()=>makeInvoicePracticeDraft(taxSale,{...opt,issuer:{...invoiceIssuer,simplifiedEligible:false}}));assert.throws(()=>makeInvoicePracticeDraft(taxSale,{...opt,issuer:{...invoiceIssuer,registrationNumber:""}}));assert.throws(()=>makeInvoicePracticeDraft(taxSale,{...opt,issuer:{...invoiceIssuer,registrationNumber:"T123"}}));assert.equal(makeInvoicePracticeDraft(taxSale,{...opt,mode:"receipt"}).registrationNumber,"");assert.equal(makeInvoicePracticeDraft(taxSale,{...opt,mode:"receipt",issuer:{...invoiceIssuer,registrationNumber:""}}).total,3180);
assert.throws(()=>validateInvoicePracticeDraft({...invoice,total:3181},taxSale,opt));assert.throws(()=>validateInvoicePracticeDraft({...invoice,registrationVerified:true},taxSale,opt));assert.throws(()=>makeInvoicePracticeDraft({...taxSale,cart:{...taxSale.cart,tax:0}},opt));
const oldInvoice=makeInvoicePracticeDraft(s,opt);assert.equal(oldInvoice.tax,43);assert.equal(oldInvoice.total,516);
const oldReturn=reviewReturnInvoiceAmounts(s,[],reverse);assert.equal(oldReturn.refund,516);assert.equal(oldReturn.originalDate,s.businessDate);assert.equal(oldReturn.internalTax,43);
const roundingSale=makeTaxCashSale({...args,priceBasis:"tax-inclusive",lines:[taxLine("T1",7,1,"standard"),taxLine("T2",7,1,"standard")],received:1000});
const roundingReturn=makeTaxCashPartialReversal(input(1,[select(0,1)]),roundingSale);
const review=reviewReturnInvoiceAmounts(roundingSale,[],roundingReturn);assert.equal(review.internalTax,1);assert.equal(review.documentTax,0);assert.equal(review.requiresRoundingReview,true);assert.equal(review.below10000TaxableGross,true);assert.throws(()=>reviewReturnInvoiceAmounts(roundingSale,[],{...roundingReturn,refund:8}));
const lastReturn=makeTaxCashPartialReversal(input(2,[select(1,1)]),roundingSale,[roundingReturn]);assert.throws(()=>reviewReturnInvoiceAmounts(roundingSale,[],lastReturn));assert.equal(reviewReturnInvoiceAmounts(roundingSale,[roundingReturn],lastReturn).requiresRoundingReview,false);
const threshold=makeTaxCashSale({...args,priceBasis:"tax-inclusive",lines:[taxLine("E",5000,1,"exempt"),taxLine("S",10000,1,"standard")],received:15000});const th=makeTaxCashPartialReversal(input(1,[select(1,1)]),threshold);assert.equal(reviewReturnInvoiceAmounts(threshold,[],th).below10000TaxableGross,false);
assert.throws(()=>validateTaxCashSale({...taxSale,cart:{...taxSale.cart,groups:Object.assign(new Array(taxSale.cart.groups.length+1),taxSale.cart.groups)}}));
console.log("PASS practice invoice draft: issuer/recipient gates, both sale versions, tax groups, tamper and return rounding review; no actual issuance");

const issuerFirst={effectiveFrom:"2026-01-01",issuer:invoiceIssuer},issuerSecond={effectiveFrom:"2027-01-01",issuer:{...invoiceIssuer,name:"新練習商店",registrationNumber:"T9876543210123"}};
const ih=appendIssuerProfile([issuerFirst],issuerSecond,"issuer-profile-verified");assert.equal(issuerAtDate(ih,"2026-12-31").issuer.name,"練習商店");assert.equal(issuerAtDate(ih,"2027-01-01").issuer.name,"新練習商店");assert.throws(()=>issuerAtDate(ih,"2025-12-31"));assert.throws(()=>appendIssuerProfile(ih,issuerFirst,"issuer-profile-verified"));assert.throws(()=>appendIssuerProfile(ih,{...issuerSecond,effectiveFrom:"2028-01-01"},"invalid"));assert.throws(()=>validateIssuerHistory(new Array(1)));assert.throws(()=>validateIssuerHistory([issuerSecond,issuerFirst]));
const historical=makeHistoricalInvoicePracticeDraft(taxSale,ih,{mode:"simplified",recipient:""});assert.equal(historical.issuerName,"練習商店");assert.equal(historical.issuerEffectiveFrom,"2026-01-01");assert.equal(historical.registrationVerified,false);
const rates={standard:10,food:8,newspaper:8,exempt:null,"out-of-scope":null},schedule=[{id:"TEST-A",from:"2026-01-01",until:"2027-03-31",rates},{id:"TEST-B",from:"2027-04-01",until:"2029-03-31",rates:{...rates,food:1}},{id:"TEST-C",from:"2029-04-01",until:null,rates}];
const rows=[{sku:"F",name:"食品",unitPrice:1000,quantity:1,classification:"food",discount:0},{sku:"N",name:"新聞",unitPrice:1000,quantity:1,classification:"newspaper",discount:0},{sku:"S",name:"標準",unitPrice:1000,quantity:1,classification:"standard",discount:0},{sku:"E",name:"非課税",unitPrice:100,quantity:1,classification:"exempt",discount:0},{sku:"O",name:"対象外",unitPrice:100,quantity:1,classification:"out-of-scope",discount:0}];
const quote=(businessDate,priceBasis="tax-exclusive")=>makePracticePolicyQuote({businessDate,priceBasis,lines:rows},schedule);
const qa=quote("2027-03-31"),qb=quote("2027-04-01"),qc=quote("2029-03-31"),qd=quote("2029-04-01");assert.equal(qa.tax,260);assert.equal(qb.tax,190);assert.equal(qc.tax,190);assert.equal(qd.tax,260);assert.equal(qb.total,3390);assert.equal(qa.groups.length,4);assert.equal(qb.groups.length,5);assert.equal(quote("2027-04-01","tax-inclusive").total,3200);
assert.deepEqual(validatePracticePolicyQuote(JSON.parse(JSON.stringify(qa))),qa);assert.equal(validatePracticePolicyQuote(qa).policy.id,"TEST-A");assert.throws(()=>validatePracticePolicyQuote({...qa,tax:1}));assert.throws(()=>resolvePracticeTaxPolicy(schedule,"2025-12-31"));assert.throws(()=>resolvePracticeTaxPolicy([schedule[0],{...schedule[1],from:"2027-03-31"}],"2027-04-01"));assert.throws(()=>resolvePracticeTaxPolicy([schedule[0],{...schedule[1],from:"2027-04-02"}],"2027-04-01"));assert.throws(()=>makePracticePolicyQuote({businessDate:"2027-04-01",priceBasis:"tax-exclusive",lines:[{...rows[0],classification:"unknown"}]},schedule));assert.throws(()=>validateSale(qb));assert.throws(()=>validateTaxCashSale(qb));
console.log("PASS dated issuer profiles, historical invoice drafts and isolated tax policy boundary simulator; no live rate change");

const docMeta={id:crypto.randomUUID(),createdAt:"2026-12-03T01:00:00.000Z",mode:"standard",recipient:"練習購入者"},docEntry={sequence:1,event:taxSale},docCtx={issuerHistory:ih},copy=makePracticeDocumentRecord(docMeta,docEntry,docCtx);
assert.equal(copy.document.issuerName,"練習商店");assert.equal(copy.document.recipient,"練習購入者");assert.equal(copy.notice,"練習用・発行不可");
const encoded=await encodePracticeDocument(copy,docEntry,docCtx);assert.deepEqual(await decodePracticeDocument(encoded,docEntry,docCtx),copy);assert.equal(await encodePracticeDocument(copy,docEntry,docCtx),encoded);
await assert.rejects(()=>decodePracticeDocument(encoded,{...docEntry,sequence:2},docCtx));await assert.rejects(()=>decodePracticeDocument(encoded,docEntry,{issuerHistory:[{...issuerFirst,issuer:{...issuerFirst.issuer,name:"異なる名称"}}]}));await assert.rejects(()=>decodePracticeDocument(encoded.replace("練習購入者","改変購入者"),docEntry,docCtx));await assert.rejects(()=>decodePracticeDocument(" ".repeat(524289),docEntry,docCtx));
const forged=JSON.parse(encoded);forged.payload.document.total++;forged.checksum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(forged.payload)))),n=>n.toString(16).padStart(2,"0")).join("");await assert.rejects(()=>decodePracticeDocument(JSON.stringify(forged),docEntry,docCtx));
assert.throws(()=>makePracticeDocumentRecord({...docMeta,createdAt:"2025-01-01T00:00:00.000Z"},docEntry,docCtx));
const retEntry={sequence:2,event:roundingReturn},retCtx={original:roundingSale,priorReturns:[]},retCopy=makePracticeDocumentRecord({...docMeta,mode:"return-review",recipient:""},retEntry,retCtx),retText=await encodePracticeDocument(retCopy,retEntry,retCtx);assert.equal(retCopy.document.requiresRoundingReview,true);assert.deepEqual(await decodePracticeDocument(retText,retEntry,retCtx),retCopy);await assert.rejects(()=>decodePracticeDocument(retText,docEntry,docCtx));
console.log("PASS practice document copies: fixed metadata, roundtrip, exact ledger/issuer verification, checksum and recomputed checksum tamper rejection");

const manyCopies={version:1,registerId:copy.registerId,records:Array.from({length:10000},()=>({...copy,id:crypto.randomUUID()}))};
const archiveRoundtrip=await decodePracticeArchive(await encodePracticeArchive(manyCopies,copy.registerId),copy.registerId);assert.equal(archiveRoundtrip.records.length,10000);
const lastPage=searchPracticeArchive(archiveRoundtrip,copy.registerId,{query:"練習購入者",page:999,pageSize:50});assert.equal(lastPage.page,200);assert.equal(lastPage.records.length,50);assert.equal(lastPage.matches,10000);
assert.throws(()=>practiceArchiveShape({...manyCopies,records:[...manyCopies.records,{...copy,id:crypto.randomUUID()}]},copy.registerId));assert.throws(()=>practiceArchiveShape({...manyCopies,records:[copy,copy]},copy.registerId));assert.throws(()=>searchPracticeArchive(manyCopies,copy.registerId,{pageSize:101}));
console.log("PASS 10000 practice document archive shape and encoding, pagination, duplicate and count limits");

const {encodePracticeArchiveParts,decodePracticeArchiveParts}=await import("../pos-dev/core.mjs");
const partitioned=await encodePracticeArchiveParts(manyCopies,copy.registerId),partitionTexts=partitioned.files.map(f=>f.text);
assert.ok(partitionTexts.length>10);
assert.deepEqual(await decodePracticeArchiveParts(partitionTexts.slice().reverse(),copy.registerId),manyCopies);
await assert.rejects(()=>decodePracticeArchiveParts(partitionTexts.slice(1),copy.registerId));await assert.rejects(()=>decodePracticeArchiveParts(partitionTexts.slice(0,-1),copy.registerId));await assert.rejects(()=>decodePracticeArchiveParts([...partitionTexts,partitionTexts[1]],copy.registerId));
const foreignParts=await encodePracticeArchiveParts(manyCopies,copy.registerId);
await assert.rejects(()=>decodePracticeArchiveParts([partitionTexts[0],foreignParts.files[1].text,...partitionTexts.slice(2)],copy.registerId));
const broken=JSON.parse(partitionTexts[1]);broken.payload.records[0].document.total++;await assert.rejects(()=>decodePracticeArchiveParts([partitionTexts[0],JSON.stringify(broken),...partitionTexts.slice(2)],copy.registerId));
const emptyParts=await encodePracticeArchiveParts({version:1,registerId:copy.registerId,records:[]},copy.registerId);assert.equal(emptyParts.files.length,1);assert.equal((await decodePracticeArchiveParts(emptyParts.files.map(f=>f.text),copy.registerId)).records.length,0);
console.log("PASS 10000 partitioned document archive, shuffled, missing, duplicate, mixed, tampered and empty files");

const {encodePracticeArchiveVolumes,decodePracticeArchiveVolumes}=await import("../pos-dev/core.mjs");
const longRecords=[...manyCopies.records,{...copy,id:crypto.randomUUID()}],volumeSet=await encodePracticeArchiveVolumes(longRecords,copy.registerId),volumeTexts=volumeSet.files.map(f=>f.text);
assert.equal(volumeSet.count,10001);assert.equal(volumeSet.volumes,2);
const decodedVolumes=await decodePracticeArchiveVolumes(volumeTexts.slice().reverse(),copy.registerId);
assert.deepEqual(decodedVolumes.volumes.flatMap(v=>v.records),longRecords);
assert.deepEqual(decodedVolumes.volumes.map(v=>v.records.length),[10000,1]);
for(const invalid of [volumeTexts.slice(1),volumeTexts.slice(0,-1),[...volumeTexts,volumeTexts[1]]])await assert.rejects(()=>decodePracticeArchiveVolumes(invalid,copy.registerId));
const otherVolumeSet=await encodePracticeArchiveVolumes([copy],copy.registerId);
await assert.rejects(()=>decodePracticeArchiveVolumes([volumeTexts[0],otherVolumeSet.files[1].text,volumeTexts[2]],copy.registerId));
await assert.rejects(()=>encodePracticeArchiveVolumes([copy,copy],copy.registerId,{maxRows:1}));
const badVolume=JSON.parse(volumeTexts[2]);badVolume.payload.archive.records[0].document.total++;await assert.rejects(()=>decodePracticeArchiveVolumes([volumeTexts[0],volumeTexts[1],JSON.stringify(badVolume)],copy.registerId));
const emptyVolume=await encodePracticeArchiveVolumes([],copy.registerId);assert.equal((await decodePracticeArchiveVolumes(emptyVolume.files.map(f=>f.text),copy.registerId)).count,0);
console.log("PASS 10001 practice document multi-volume transport, order, global duplicate, missing, mixed, corrupted and empty sets");

import {emptyIssuanceSimulation,validateIssuanceSimulation,previewIssuanceSimulation,applyIssuanceSimulation,readIssuanceSimulation} from '../pos-dev/issuance-simulation.mjs';
{
 const at="2026-12-03T01:00:00.000Z",evidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const resolve=(transactionId)=>transactionId===taxSale.id?{entry:docEntry,issuerHistory:ih,registrationEvidence:evidence}:null;
 const empty=emptyIssuanceSimulation(registerId),issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:taxSale.id,mode:"standard",recipient:"購入者A"},confirm="issuance-simulation-verified";
 const preview=previewIssuanceSimulation(empty,issue,resolve);assert.equal(empty.events.length,0);assert.equal(preview.event.document.number,1);
 assert.throws(()=>applyIssuanceSimulation(empty,issue,"wrong",resolve));
 assert.throws(()=>previewIssuanceSimulation(empty,issue,()=>({...resolve(taxSale.id),registrationEvidence:null})));
 assert.throws(()=>previewIssuanceSimulation(empty,issue,()=>({...resolve(taxSale.id),registrationEvidence:{...evidence,status:"unknown"}})));
 assert.throws(()=>previewIssuanceSimulation(empty,issue,()=>({...resolve(taxSale.id),registrationEvidence:{...evidence,validThrough:"2026-12-02"}})));
 assert.throws(()=>previewIssuanceSimulation(empty,{...issue,mode:"standard",recipient:""},resolve));
 const receipt=previewIssuanceSimulation(empty,{...issue,mode:"receipt",recipient:""},()=>({...resolve(taxSale.id),registrationEvidence:null}));assert.equal(receipt.event.document.registrationEvidence,null);assert.equal(receipt.event.document.draft.registrationNumber,"");
 const committed=applyIssuanceSimulation(empty,issue,confirm,resolve);let ledger=committed.ledger;
 assert.deepEqual(committed.event,preview.event);assert.equal(ledger.nextNumber,2);assert.equal(committed.event.document.draft.total,taxSale.cart.total);
 assert.equal(applyIssuanceSimulation(ledger,issue,confirm,resolve).duplicate,true);assert.throws(()=>applyIssuanceSimulation(ledger,{...issue,recipient:"B"},confirm,resolve));assert.throws(()=>applyIssuanceSimulation(ledger,{...issue,requestId:crypto.randomUUID()},confirm,resolve));
 const output={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"};
 const apply=c=>{ledger=applyIssuanceSimulation(ledger,c,confirm,resolve).ledger};
 apply(output);assert.equal(readIssuanceSimulation(ledger,resolve).documents[0].outputs[0].resolution,null);
 assert.throws(()=>apply({...output,requestId:crypto.randomUUID()}));
 assert.throws(()=>apply({requestId:crypto.randomUUID(),type:"cancel",at,documentId:issue.requestId,reason:"test"}));
 apply({requestId:crypto.randomUUID(),type:"unknown",at,documentId:issue.requestId,outputRequestId:output.requestId,confirmation:"simulated-delivery-unknown"});
 const second={...output,requestId:crypto.randomUUID()};apply(second);
 assert.throws(()=>apply({requestId:crypto.randomUUID(),type:"delivered",at,documentId:issue.requestId,outputRequestId:second.requestId,confirmation:"wrong"}));
 apply({requestId:crypto.randomUUID(),type:"delivered",at,documentId:issue.requestId,outputRequestId:second.requestId,confirmation:"simulated-delivery-confirmed"});
 const correction={requestId:crypto.randomUUID(),type:"correct",at,documentId:issue.requestId,recipient:"購入者B",reason:"宛名訂正"};apply(correction);
 const current=readIssuanceSimulation(ledger,resolve);assert.deepEqual(current.documents.map(x=>[x.status,x.document.number,x.document.recipient]),[["superseded",1,"購入者A"],["current",2,"購入者B"]]);assert.equal(current.documents[1].document.revisionOf,issue.requestId);assert.equal(current.documents[0].document.draft.total,current.documents[1].document.draft.total);
 assert.throws(()=>apply({...output,requestId:crypto.randomUUID()}));
 apply({requestId:crypto.randomUUID(),type:"cancel",at,documentId:correction.requestId,reason:"試験取消"});assert.equal(readIssuanceSimulation(ledger,resolve).documents[1].status,"cancelled");assert.equal(ledger.nextNumber,3);
 assert.throws(()=>apply({...issue,requestId:crypto.randomUUID()}));assert.deepEqual(validateIssuanceSimulation(JSON.parse(JSON.stringify(ledger)),resolve),ledger);
 const forged=JSON.parse(JSON.stringify(ledger));forged.events[0].document.draft.total++;assert.throws(()=>validateIssuanceSimulation(forged,resolve));assert.throws(()=>validateIssuanceSimulation({...ledger,nextNumber:2},resolve));assert.throws(()=>validateIssuanceSimulation({...ledger,environment:"production"},resolve));
 assert.throws(()=>previewIssuanceSimulation(empty,{...issue,mode:"return-review"},resolve));
 console.log("PASS isolated issuance simulation: explicit commit, registration gate, immutable number and snapshot, idempotence, output resolution, correction and cancellation, replay and tamper rejection");
}

import {makeReturnIssuanceCandidate,validateReturnIssuanceCandidate} from '../pos-dev/return-issuance-simulation.mjs';
{
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const originalEntry={sequence:1,event:roundingSale},context={entry:retEntry,originalEntry,priorReturnEntries:[],issuerHistory:ih,registrationEvidence},cmd={at,recipient:"返品購入者",roundingConfirmation:"simulated-return-rounding-reviewed"};
 const first=makeReturnIssuanceCandidate(cmd,context);
 assert.equal(first.draft.refund,7);assert.equal(first.draft.internalTax,1);assert.equal(first.draft.documentTax,0);assert.equal(first.draft.deliveryObligation,"not-determined");assert.equal(first.draft.registrationVerified,false);assert.equal(first.draft.originalId,roundingSale.id);assert.equal(first.draft.returnId,roundingReturn.id);assert.equal(first.draft.lines[0].name,roundingReturn.lines[0].name);
 assert.deepEqual(validateReturnIssuanceCandidate(JSON.parse(JSON.stringify(first)),cmd,context),first);
 assert.throws(()=>makeReturnIssuanceCandidate({...cmd,roundingConfirmation:null},context));
 assert.throws(()=>makeReturnIssuanceCandidate(cmd,{...context,registrationEvidence:null}));
 assert.throws(()=>makeReturnIssuanceCandidate(cmd,{...context,registrationEvidence:{...registrationEvidence,validThrough:"2026-12-02"}}));
 assert.throws(()=>makeReturnIssuanceCandidate(cmd,{...context,entry:{...retEntry,event:{...roundingReturn,refund:8}}}));
 assert.throws(()=>makeReturnIssuanceCandidate(cmd,{...context,originalEntry:{sequence:2,event:roundingSale}}));
 assert.throws(()=>validateReturnIssuanceCandidate({...first,draft:{...first.draft,documentTax:1}},cmd,context));
 const lastCtx={...context,entry:{sequence:3,event:lastReturn},priorReturnEntries:[retEntry]},lastCmd={...cmd,roundingConfirmation:null};
 const last=makeReturnIssuanceCandidate(lastCmd,lastCtx);assert.equal(last.draft.refund,7);assert.equal(last.draft.requiresRoundingReview,false);
 assert.throws(()=>makeReturnIssuanceCandidate(lastCmd,{...lastCtx,priorReturnEntries:[]}));
 assert.throws(()=>makeReturnIssuanceCandidate(lastCmd,{...lastCtx,priorReturnEntries:[{...retEntry,sequence:3}]}));
 const legacyCtx={...context,entry:{sequence:2,event:reverse},originalEntry:{sequence:1,event:s}};
 const legacy=makeReturnIssuanceCandidate({...cmd,roundingConfirmation:null},legacyCtx);assert.equal(legacy.draft.refund,516);assert.equal(legacy.draft.lines.length,2);assert.equal(legacy.draft.lines.filter(l=>l.reduced).length,1);
 console.log("PASS return issuance candidate: committed context, prior returns, legacy reversal, explicit rounding review, registration gate and immutable amounts");
}

{
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const resolve=transactionId=>transactionId===roundingReturn.id?{entry:retEntry,originalEntry:{sequence:1,event:roundingSale},priorReturnEntries:[],issuerHistory:ih,registrationEvidence}:transactionId===lastReturn.id?{entry:{sequence:3,event:lastReturn},originalEntry:{sequence:1,event:roundingSale},priorReturnEntries:[retEntry],issuerHistory:ih,registrationEvidence}:null;
 const confirm="issuance-simulation-verified",empty=emptyIssuanceSimulation(registerId),command={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingReturn.id,mode:"return",recipient:"返品購入者",roundingConfirmation:"simulated-return-rounding-reviewed"};
 assert.throws(()=>previewIssuanceSimulation(empty,{...command,roundingConfirmation:null},resolve));
 let ledger=applyIssuanceSimulation(empty,command,confirm,resolve).ledger;
 assert.equal(ledger.events[0].document.draft.refund,7);assert.equal(ledger.events[0].document.number,1);
 assert.throws(()=>applyIssuanceSimulation(ledger,{...command,requestId:crypto.randomUUID()},confirm,resolve));
 const second={...command,requestId:crypto.randomUUID(),transactionId:lastReturn.id,roundingConfirmation:null};
 ledger=applyIssuanceSimulation(ledger,second,confirm,resolve).ledger;
 const correction={requestId:crypto.randomUUID(),type:"correct",at,documentId:command.requestId,recipient:"訂正購入者",reason:"宛名訂正"};
 ledger=applyIssuanceSimulation(ledger,correction,confirm,resolve).ledger;
 const view=readIssuanceSimulation(ledger,resolve);
 assert.deepEqual(view.documents.map(x=>[x.status,x.document.number]),[["superseded",1],["current",2],["current",3]]);
 assert.equal(view.documents[2].document.draft.roundingConfirmation,command.roundingConfirmation);
 assert.equal(view.documents[2].document.draft.refund,7);assert.equal(view.documents[2].document.draft.documentTax,0);
 assert.deepEqual(validateIssuanceSimulation(JSON.parse(JSON.stringify(ledger)),resolve),ledger);
 console.log("PASS return issuance lifecycle: separate return IDs, duplicate prevention, confirmed rounding, correction and replay");
}

import {encodeIssuanceBackup,decodeIssuanceBackup,issuanceBackupSummary,encodeIssuancePeriodBackup,decodeIssuancePeriodBackup,verifyIssuancePeriodBackup,issuancePeriodTransportLimits,validateIssuancePeriodTransport,ISSUANCE_BACKUP_FILE_BYTES,packIssuancePeriods,unpackIssuancePeriods,isIssuancePackage} from '../pos-dev/issuance-backup.mjs';
import {emptyCatalog,promoteTaxCatalog,appendCatalogIssuer} from '../pos-dev/catalog.mjs';
import {emptyCashBook} from '../pos-dev/cashbook.mjs';
{
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const originalEntry={sequence:1,event:roundingSale},entries=[originalEntry,retEntry,{sequence:3,event:lastReturn}];
 const catalog=appendCatalogIssuer(promoteTaxCatalog(emptyCatalog(registerId),"tax-inclusive","tax-catalog-migration-verified"),issuerFirst,"issuer-profile-verified");
 const full={version:2,journal:{version:1,registerId,nextSequence:4,pending:null,entries,abandoned:[]},catalog,cashbook:emptyCashBook(registerId)};
 const resolve=transactionId=>transactionId===roundingSale.id?{entry:originalEntry,issuerHistory:[issuerFirst],registrationEvidence}:transactionId===roundingReturn.id?{entry:retEntry,originalEntry,priorReturnEntries:[],issuerHistory:[issuerFirst],registrationEvidence}:null;
 const confirm="issuance-simulation-verified",saleCommand={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"購入者A"},returnCommand={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingReturn.id,mode:"return",recipient:"購入者A",roundingConfirmation:"simulated-return-rounding-reviewed"};
 let ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),saleCommand,confirm,resolve).ledger;
 ledger=applyIssuanceSimulation(ledger,returnCommand,confirm,resolve).ledger;
 const correction={requestId:crypto.randomUUID(),type:"correct",at,documentId:saleCommand.requestId,recipient:"購入者B",reason:"宛名訂正"};
 ledger=applyIssuanceSimulation(ledger,correction,confirm,resolve).ledger;
 const output={requestId:crypto.randomUUID(),type:"output",at,documentId:correction.requestId,medium:"paper-simulation"};
 ledger=applyIssuanceSimulation(ledger,output,confirm,resolve).ledger;
 const plain=await encodeIssuanceBackup(full,ledger,registerId),decoded=await decodeIssuanceBackup(plain,registerId);
 assert.deepEqual(decoded.full,full);assert.deepEqual(decoded.ledger,ledger);
 const summary=issuanceBackupSummary(decoded,registerId);assert.equal(summary.transactions,3);assert.equal(summary.documents,3);assert.equal(summary.issuanceEvents,4);assert.equal(summary.nextNumber,4);assert.equal(summary.unresolvedOutputs,1);
 const password="issuance-backup-test-password",encrypted=await encodeIssuanceBackup(full,ledger,registerId,{password});assert.deepEqual(await decodeIssuanceBackup(encrypted,registerId,{password}),decoded);
 await assert.rejects(()=>decodeIssuanceBackup(encrypted,registerId,{password:"incorrect-password"}));await assert.rejects(()=>decodeIssuanceBackup(encrypted,registerId));await assert.rejects(()=>decodeIssuanceBackup(plain,crypto.randomUUID()));
 await assert.rejects(()=>decodeIssuanceBackup(JSON.stringify(full),registerId));
 const forged=JSON.parse(plain);forged.payload.ledger.events[1].document.draft.refund++;await assert.rejects(()=>decodeIssuanceBackup(JSON.stringify(forged),registerId));
 forged.checksum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(forged.payload)))),b=>b.toString(16).padStart(2,"0")).join("");await assert.rejects(()=>decodeIssuanceBackup(JSON.stringify(forged),registerId));
 const removed={...full,journal:{...full.journal,entries:[originalEntry],nextSequence:2}};await assert.rejects(()=>encodeIssuanceBackup(removed,ledger,registerId));await assert.rejects(()=>encodeIssuanceBackup(full,{...ledger,nextNumber:1},registerId));

 const split=await encodeIssuancePeriodBackup(full,ledger,registerId,{maxEvents:2});
 assert.equal(split.partTexts.length,2);
 assert.deepEqual(await decodeIssuancePeriodBackup(split.controlText,split.partTexts,registerId),decoded);
 assert.equal((await verifyIssuancePeriodBackup(full,ledger,registerId,split.controlText,split.partTexts)).identical,true);
 const protectedSplit=await encodeIssuancePeriodBackup(full,ledger,registerId,{password,maxEvents:2});
 assert.ok([protectedSplit.controlText,...protectedSplit.partTexts].every(t=>JSON.parse(t).cipher==="AES-256-GCM"&&!t.includes("購入者")));
 assert.deepEqual(await decodeIssuancePeriodBackup(protectedSplit.controlText,protectedSplit.partTexts,registerId,{password}),decoded);
 await assert.rejects(()=>decodeIssuancePeriodBackup(protectedSplit.controlText,protectedSplit.partTexts,registerId,{password:"incorrect-password"}));
 await assert.rejects(()=>decodeIssuancePeriodBackup(protectedSplit.controlText,protectedSplit.partTexts,registerId));
 await assert.rejects(()=>decodeIssuancePeriodBackup(split.controlText,split.partTexts,registerId,{password}));
 for(const bad of [[],split.partTexts.slice(1),[...split.partTexts].reverse(),[split.partTexts[0],split.partTexts[0]],[split.controlText,split.partTexts[1]]])await assert.rejects(()=>decodeIssuancePeriodBackup(split.controlText,bad,registerId));
 const tampered=JSON.parse(split.partTexts[0]);tampered.payload.payload.events[0].document.recipient="改変";await assert.rejects(()=>decodeIssuancePeriodBackup(split.controlText,[JSON.stringify(tampered),split.partTexts[1]],registerId));
 await assert.rejects(()=>decodeIssuancePeriodBackup(split.controlText,split.partTexts,crypto.randomUUID()));
 const other=await encodeIssuancePeriodBackup(full,ledger,registerId,{maxEvents:1});
 await assert.rejects(()=>decodeIssuancePeriodBackup(split.controlText,[other.partTexts[0],split.partTexts[1]],registerId));
 const older=await encodeIssuancePeriodBackup(full,emptyIssuanceSimulation(registerId),registerId);
 assert.deepEqual((await decodeIssuancePeriodBackup(older.controlText,older.partTexts,registerId)).ledger,emptyIssuanceSimulation(registerId));
 await assert.rejects(()=>verifyIssuancePeriodBackup(full,ledger,registerId,older.controlText,older.partTexts));
 assert.equal(issuanceBackupSummary(await decodeIssuancePeriodBackup(split.controlText,split.partTexts,registerId),registerId).unresolvedOutputs,1);
 console.log("PASS issuance period backup: encrypted independent files, original transaction snapshot, exact verification, missing/reordered/duplicate/foreign/mixed/tampered/stale refusal and pending output preservation");
 console.log("PASS issuance backup codec: sale/return/correction/output round-trip, password, foreign register, legacy format, checksum and semantic tamper rejection");
}

import {searchIssuanceSimulation,readIssuanceDocumentHistory} from '../pos-dev/issuance-search.mjs';
{
 const at="2026-12-03T01:00:00.000Z",later="2026-12-04T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const originalEntry={sequence:1,event:roundingSale},resolve=transactionId=>transactionId===roundingSale.id?{entry:originalEntry,issuerHistory:ih,registrationEvidence}:transactionId===roundingReturn.id?{entry:retEntry,originalEntry,priorReturnEntries:[],issuerHistory:ih,registrationEvidence}:transactionId===lastReturn.id?{entry:{sequence:3,event:lastReturn},originalEntry,priorReturnEntries:[retEntry],issuerHistory:ih,registrationEvidence}:null;
 const confirm="issuance-simulation-verified",saleCommand={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"購入者Ａ"},returnCommand={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingReturn.id,mode:"return",recipient:"購入者Ａ",roundingConfirmation:"simulated-return-rounding-reviewed"};
 let ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),saleCommand,confirm,resolve).ledger;
 const apply=command=>{ledger=applyIssuanceSimulation(ledger,command,confirm,resolve).ledger};
 apply(returnCommand);
 const output={requestId:crypto.randomUUID(),type:"output",at,documentId:saleCommand.requestId,medium:"paper-simulation"};apply(output);
 apply({requestId:crypto.randomUUID(),type:"delivered",at,documentId:saleCommand.requestId,outputRequestId:output.requestId,confirmation:"simulated-delivery-confirmed"});
 const correction={requestId:crypto.randomUUID(),type:"correct",at:later,documentId:saleCommand.requestId,recipient:"購入者B",reason:"宛名訂正"};apply(correction);
 const pending={requestId:crypto.randomUUID(),type:"output",at:later,documentId:correction.requestId,medium:"paper-simulation"};apply(pending);
 const cancelled={...returnCommand,at:later,requestId:crypto.randomUUID(),transactionId:lastReturn.id,roundingConfirmation:null};apply(cancelled);
 apply({requestId:crypto.randomUUID(),type:"cancel",at:later,documentId:cancelled.requestId,reason:"試験取消"});
 const old=JSON.stringify(ledger),search=f=>searchIssuanceSimulation(ledger,resolve,f);
 const all=search({});assert.equal(all.total,4);assert.deepEqual(all.rows.map(r=>r.number),[4,3,2,1]);
 assert.deepEqual(search({recipient:"購入者a",status:"current",mode:"return",minAmount:7,maxAmount:7,issueFrom:"2026-12-03",issueTo:"2026-12-03"}).rows.map(r=>r.documentId),[returnCommand.requestId]);
 assert.deepEqual(search({transactionFrom:roundingSale.businessDate,transactionTo:roundingSale.businessDate,issueFrom:"2026-12-04"}).rows.map(r=>r.documentId),[correction.requestId]);
 assert.equal(search({delivery:"pending"}).rows[0].documentId,correction.requestId);assert.equal(search({delivery:"delivered"}).rows[0].status,"superseded");assert.equal(search({status:"cancelled"}).rows[0].documentId,cancelled.requestId);
 assert.equal(search({transactionId:roundingSale.id}).matches,2);assert.equal(search({query:roundingSale.id}).matches,4);
 assert.equal(search({documentNumber:all.rows[1].documentNumber.toLowerCase()}).rows[0].documentId,correction.requestId);
 assert.equal(search({mode:"return"}).rows[1].amountKind,"refund");assert.equal(search({mode:"return"}).rows[1].originalTransactionId,roundingSale.id);
 assert.deepEqual(search({page:2,pageSize:2}).rows.map(r=>r.number),[2,1]);assert.equal(search({page:99,pageSize:2}).page,2);assert.equal(search({query:"不存在"}).pages,1);
 for(const f of [{minAmount:10,maxAmount:1},{issueFrom:"2026-02-30"},{transactionFrom:"2026-12-04",transactionTo:"2026-12-03"},{page:0},{pageSize:101},{mode:"other"},{unrecognized:true}])assert.throws(()=>search(f));
 const history=readIssuanceDocumentHistory(ledger,resolve,correction.requestId);assert.deepEqual(history.chain.map(r=>r.document.number),[1,3]);assert.equal(history.events.length,5);assert.equal(history.chain[0].outputs[0].resolution,"delivered");assert.equal(history.chain[1].outputs[0].resolution,null);
 history.chain[0].document.recipient="改変";assert.equal(JSON.stringify(ledger),old);
 assert.throws(()=>readIssuanceDocumentHistory(ledger,resolve,crypto.randomUUID()));const forged=JSON.parse(old);forged.events[0].document.draft.total++;assert.throws(()=>searchIssuanceSimulation(forged,resolve,{}));
 console.log("PASS issuance read-only search: date and amount ranges, recipient normalization, exact number, delivery and correction history, paging, tamper and invalid filter refusal");
}

import {issuancePrintPaper,makeIssuancePrintModel} from '../pos-dev/issuance-print.mjs';
{
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const originalEntry={sequence:1,event:roundingSale},resolve=transactionId=>transactionId===roundingSale.id?{entry:originalEntry,issuerHistory:ih,registrationEvidence}:transactionId===roundingReturn.id?{entry:retEntry,originalEntry,priorReturnEntries:[],issuerHistory:ih,registrationEvidence}:null;
 for(const mode of ["receipt","standard","simplified"]){
  const command={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode,recipient:mode==="standard"?"架空購入者":""},ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),command,"issuance-simulation-verified",resolve).ledger,old=JSON.stringify(ledger);
  const models=["58","80","a4"].map(paper=>makeIssuancePrintModel(ledger,resolve,command.requestId,{paper}));
  assert.deepEqual(models.map(m=>m.layout.contentWidth),[48,72,190]);assert.ok(models.every(m=>m.notice==="練習用・発行不可"&&m.total===roundingSale.cart.total&&m.tax===roundingSale.cart.tax&&m.number===models[0].number));
  assert.equal(models[0].registrationNumber,mode==="receipt"?"":invoiceIssuer.registrationNumber);assert.equal(models[0].lines.length,roundingSale.cart.lines.length);assert.equal(models[0].payment.received,roundingSale.payment.received);assert.equal(JSON.stringify(ledger),old);
  const forged=JSON.parse(old);forged.events[0].document.draft.total++;assert.throws(()=>makeIssuancePrintModel(forged,resolve,command.requestId));
 }
 const command={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingReturn.id,mode:"return",recipient:"架空",roundingConfirmation:"simulated-return-rounding-reviewed"},ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),command,"issuance-simulation-verified",resolve).ledger;
 const model=makeIssuancePrintModel(ledger,resolve,command.requestId,{paper:"58",contentWidth:42});assert.equal(model.total,7);assert.equal(model.tax,0);assert.equal(model.roundingReview.internalTax,1);assert.equal(model.originalId,roundingSale.id);assert.equal(model.payment,null);
 assert.throws(()=>issuancePrintPaper("58",55));assert.throws(()=>issuancePrintPaper("80",72.5));assert.throws(()=>issuancePrintPaper("a4",200));assert.throws(()=>issuancePrintPaper("unknown"));assert.throws(()=>makeIssuancePrintModel(ledger,resolve,crypto.randomUUID()));
 console.log("PASS issuance print model: all document types, 58/80/A4 widths, immutable amounts, return rounding and tamper refusal");
}

import {defaultIssuancePrintPreferences,validateIssuancePrintPreferences,updateIssuancePrintPreferences} from '../pos-dev/issuance-print.mjs';
{
 const defaults=defaultIssuancePrintPreferences(),a=updateIssuancePrintPreferences(defaults,"58",42),b=updateIssuancePrintPreferences(a,"80",70),c=updateIssuancePrintPreferences(b,"58");
 assert.deepEqual(c,{version:1,paper:"58",widths:{"58":42,"80":70,a4:190}});assert.equal(defaults.widths["58"],48);assert.deepEqual(validateIssuancePrintPreferences(JSON.parse(JSON.stringify(c))),c);
 for(const bad of [null,{...c,version:2},{...c,paper:"unsupported"},{...c,widths:{"58":55,"80":70,a4:190}},{...c,unknown:1},{...c,widths:{...c.widths,a4:"190"}},{...c,widths:{...c.widths,unknown:1}}])assert.throws(()=>validateIssuancePrintPreferences(bad));
 assert.throws(()=>updateIssuancePrintPreferences(c,"80",77));assert.throws(()=>updateIssuancePrintPreferences(c,"58",42.5));
 console.log("PASS issuance device print preferences: independent paper widths, defaults, strict validation and no mutation");
}

import {readIssuanceStorageSummary} from '../pos-dev/issuance-simulation.mjs';
{
 const at="2026-12-03T01:00:00.000Z",later="2027-01-04T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const originalEntry={sequence:1,event:roundingSale},resolve=()=>({entry:originalEntry,issuerHistory:ih,registrationEvidence});
 const command={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"架空購入者"};
 let ledger=emptyIssuanceSimulation(registerId);const empty=readIssuanceStorageSummary(ledger,resolve);assert.equal(empty.remainingEvents,2000);assert.equal(empty.documents,0);assert.equal(empty.storageMode,"single-ledger");assert.equal(empty.automaticDeletion,false);
 ledger=applyIssuanceSimulation(ledger,command,"issuance-simulation-verified",resolve).ledger;
 const output={requestId:crypto.randomUUID(),type:"output",at:later,documentId:command.requestId,medium:"paper-simulation"};
 ledger=applyIssuanceSimulation(ledger,output,"issuance-simulation-verified",resolve).ledger;
 const old=JSON.stringify(ledger),s=readIssuanceStorageSummary(ledger,resolve);
 assert.equal(s.usedEvents,2);assert.equal(s.remainingEvents,1998);assert.equal(s.usedBytes,new TextEncoder().encode(old).length);assert.equal(s.unresolvedOutputs,1);assert.equal(s.documents,1);
 assert.deepEqual(s.eventMonths,[{month:"2026-12",documents:1,events:1,unresolvedOutputs:0},{month:"2027-01",documents:0,events:1,unresolvedOutputs:1}]);
 assert.equal(s.transactionMonths[0].month,roundingSale.businessDate.slice(0,7));assert.equal(JSON.stringify(ledger),old);
 const forged=JSON.parse(old);forged.nextNumber++;assert.throws(()=>readIssuanceStorageSummary(forged,resolve));
 console.log("PASS issuance storage summary: exact UTF-8 capacity, independent transaction/event months, unresolved output and tamper refusal");
}


import {splitIssuancePeriods,joinIssuancePeriods} from '../pos-dev/issuance-simulation.mjs';
{
 const at="2026-12-31T14:59:00.000Z",later="2026-12-31T15:00:00.000Z",last="2027-02-01T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const originalEntry={sequence:1,event:roundingSale},resolve=()=>({entry:originalEntry,issuerHistory:ih,registrationEvidence});
 const issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"架空購入者"};
 let ledger=emptyIssuanceSimulation(registerId);
 const empty=await splitIssuancePeriods(ledger,resolve);assert.deepEqual(await joinIssuancePeriods(empty,registerId,resolve),ledger);
 const apply=command=>{ledger=applyIssuanceSimulation(ledger,command,"issuance-simulation-verified",resolve).ledger};
 apply(issue);
 const output={requestId:crypto.randomUUID(),type:"output",at:later,documentId:issue.requestId,medium:"paper-simulation"};apply(output);
 apply({requestId:crypto.randomUUID(),type:"delivered",at:last,documentId:issue.requestId,outputRequestId:output.requestId,confirmation:"simulated-delivery-confirmed"});
 const correction={requestId:crypto.randomUUID(),type:"correct",at:last,documentId:issue.requestId,recipient:"訂正購入者",reason:"宛名訂正"};apply(correction);
 const old=JSON.stringify(ledger),bundle=await splitIssuancePeriods(ledger,resolve,{maxEvents:1});
 assert.deepEqual(bundle.parts.map(p=>p.payload.month),["2026-12","2027-01","2027-02","2027-02"]);
 assert.deepEqual(bundle.parts.map(p=>p.payload.firstNumber),[1,2,2,2]);
 const restored=await joinIssuancePeriods(JSON.parse(JSON.stringify(bundle)),registerId,resolve);assert.deepEqual(restored,ledger);
 assert.equal(readIssuanceSimulation(restored,resolve).documents[1].document.revisionOf,issue.requestId);
 assert.equal(readIssuanceStorageSummary(restored,resolve).unresolvedOutputs,0);assert.equal(JSON.stringify(ledger),old);
 const grouped=await splitIssuancePeriods(ledger,resolve);assert.equal(grouped.parts.length,3);assert.deepEqual(await joinIssuancePeriods(grouped,registerId,resolve),ledger);
 for(const mutate of [b=>b.parts.pop(),b=>b.parts.push(b.parts[0]),b=>b.parts.reverse(),b=>b.parts[1]=b.parts[0],b=>b.parts[0].payload.events[0].document.recipient="改変",b=>b.manifest.payload.nextNumber++,b=>b.parts[1].payload.previous=null]){
  const copy=structuredClone(bundle);mutate(copy);await assert.rejects(()=>joinIssuancePeriods(copy,registerId,resolve));
 }
 await assert.rejects(()=>joinIssuancePeriods(bundle,crypto.randomUUID(),resolve));
 await assert.rejects(()=>joinIssuancePeriods(bundle,registerId,()=>null));
 await assert.rejects(()=>splitIssuancePeriods(ledger,resolve,{maxEvents:0}));
 const pending=applyIssuanceSimulation(ledger,{requestId:crypto.randomUUID(),type:"output",at:last,documentId:correction.requestId,medium:"paper-simulation"},"issuance-simulation-verified",resolve).ledger;
 assert.equal(readIssuanceStorageSummary(await joinIssuancePeriods(await splitIssuancePeriods(pending,resolve),registerId,resolve),resolve).unresolvedOutputs,1);
 console.log("PASS issuance period codec: JST boundary, month and event chunks, sequential numbering, cross-period correction/output, lossless replay and missing/duplicate/reordered/tampered/foreign rejection");
}

import {readVerifiedIssuanceSnapshot} from '../pos-dev/issuance-simulation.mjs';
{
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const entry={sequence:1,event:roundingSale};let calls=0;const resolve=()=>{calls++;return {entry,issuerHistory:ih,registrationEvidence}};
 const confirm="issuance-simulation-verified",issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"架空購入者"};
 const ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),issue,confirm,resolve).ledger;
 for(let i=0;i<999;i++){
  const output={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"};
  ledger.events.push({command:output,document:null},{command:{requestId:crypto.randomUUID(),type:i%2?"unknown":"delivered",at,documentId:issue.requestId,outputRequestId:output.requestId,confirmation:i%2?"simulated-delivery-unknown":"simulated-delivery-confirmed"},document:null});
 }
 const pending={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"};ledger.events.push({command:pending,document:null});
 assert.equal(ledger.events.length,2000);
 const old=JSON.stringify(ledger),start=performance.now();calls=0;
 const snap=readVerifiedIssuanceSnapshot(ledger,resolve);assert.equal(calls,1);assert.deepEqual(snap.ledger,ledger);assert.equal(snap.view.documents[0].outputs.length,1000);assert.equal(snap.view.documents[0].outputs.at(-1).resolution,null);
 calls=0;const history=readIssuanceDocumentHistory(ledger,resolve,issue.requestId);assert.equal(calls,1);assert.equal(history.events.length,2000);assert.equal(history.selected.outputCount,1000);
 calls=0;const retry=applyIssuanceSimulation(ledger,pending,confirm,resolve);assert.equal(calls,1);assert.equal(retry.duplicate,true);assert.deepEqual(retry.ledger,ledger);
 const summary=readIssuanceStorageSummary(ledger,resolve);assert.equal(summary.level,"full");assert.equal(summary.remainingEvents,0);assert.equal(summary.unresolvedOutputs,1);
 assert.throws(()=>previewIssuanceSimulation(ledger,{...pending,requestId:crypto.randomUUID()},resolve),/capacity/);
 assert.throws(()=>applyIssuanceSimulation(ledger,{...pending,at:"2026-12-04T01:00:00.000Z"},confirm,resolve),/conflict/);
 const invalid=structuredClone(ledger);invalid.events[2].command.outputRequestId=crypto.randomUUID();assert.throws(()=>readVerifiedIssuanceSnapshot(invalid,resolve));
 const bad=structuredClone(ledger);bad.events[2].command.documentId=crypto.randomUUID();assert.throws(()=>readIssuanceDocumentHistory(bad,resolve,issue.requestId));
 assert.equal(JSON.stringify(ledger),old);
 console.log("PASS issuance replay 2000 events: one candidate resolution per read/history/retry, output ordering, pending, capacity and corruption; elapsed "+Math.round(performance.now()-start)+" ms");
}

{
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const entry={sequence:1,event:roundingSale},resolve=()=>({entry,issuerHistory:ih,registrationEvidence}),confirm="issuance-simulation-verified";
 const issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"架空購入者"};
 const ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),issue,confirm,resolve).ledger;
 const output=()=>({requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"});
 const resolution=(o,type="delivered")=>({requestId:crypto.randomUUID(),type,at,documentId:issue.requestId,outputRequestId:o.requestId,confirmation:type==="delivered"?"simulated-delivery-confirmed":"simulated-delivery-unknown"});
 for(let i=0;i<998;i++){const o=output();ledger.events.push({command:o,document:null},{command:resolution(o),document:null})}
 assert.equal(ledger.events.length,1997);
 const o=output(),pending=applyIssuanceSimulation(ledger,o,confirm,resolve).ledger;
 assert.equal(pending.events.length,1998);
 const ps=readIssuanceStorageSummary(pending,resolve);assert.equal(ps.reservedEvents,1);assert.equal(ps.reservedBytes,512);assert.equal(ps.availableEvents,1);assert.equal(ps.reserveShortfall,false);
 const done=applyIssuanceSimulation(pending,resolution(o,"unknown"),confirm,resolve).ledger;
 assert.equal(done.events.length,1999);assert.equal(readIssuanceStorageSummary(done,resolve).reservedEvents,0);
 const blocked=output(),before=JSON.stringify(done);
 assert.throws(()=>previewIssuanceSimulation(done,blocked,resolve),/capacity reserved/);
 assert.throws(()=>applyIssuanceSimulation(done,blocked,confirm,resolve),/capacity reserved/);
 assert.equal(JSON.stringify(done),before);
 const corrected={requestId:crypto.randomUUID(),type:"correct",at,documentId:issue.requestId,recipient:"訂正先",reason:"宛名訂正"};
 const full=applyIssuanceSimulation(done,corrected,confirm,resolve).ledger;
 assert.equal(full.events.length,2000);assert.equal(readIssuanceStorageSummary(full,resolve).reservedEvents,0);
 // A pre-upgrade full ledger with unresolved output is readable, never silently changed.
 const legacy=structuredClone(done);legacy.events.push({command:blocked,document:null});
 assert.equal(readIssuanceStorageSummary(legacy,resolve).reserveShortfall,true);
 assert.equal(readVerifiedIssuanceSnapshot(legacy,resolve).view.documents[0].outputs.at(-1).resolution,null);
 assert.throws(()=>applyIssuanceSimulation(legacy,resolution(blocked),confirm,resolve),/capacity/);
 // Fixed-schema resolution events always fit the conservative 512-byte allowance.
 for(const type of ["delivered","unknown"]){const ev={command:resolution(o,type),document:null};assert.ok(new TextEncoder().encode(JSON.stringify(ev)).length+1<=512)}
 console.log("PASS issuance output reserve: event boundary, reserved bytes, preview/commit refusal, resolution, legacy shortfall and immutable input");
}

import {issuanceCapacity} from '../pos-dev/issuance-simulation.mjs';
{
 const profile="load10k",at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"};
 const entry={sequence:1,event:roundingSale},catalog=appendCatalogIssuer(promoteTaxCatalog(emptyCatalog(registerId),"tax-inclusive","tax-catalog-migration-verified"),issuerFirst,"issuer-profile-verified"),full={version:2,journal:{version:1,registerId,nextSequence:2,pending:null,entries:[entry],abandoned:[]},catalog,cashbook:emptyCashBook(registerId)};
 const resolve=()=>({entry,issuerHistory:[issuerFirst],registrationEvidence}),confirm="issuance-simulation-verified",issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"負荷試験"};
 let ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),issue,confirm,resolve,profile).ledger;
 for(let i=0;i<4999;i++){const o={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"};ledger.events.push({command:o,document:null},{command:{requestId:crypto.randomUUID(),type:"delivered",at,documentId:issue.requestId,outputRequestId:o.requestId,confirmation:"simulated-delivery-confirmed"},document:null})}
 assert.equal(ledger.events.length,9999);const start=performance.now();
 const correct={requestId:crypto.randomUUID(),type:"correct",at,documentId:issue.requestId,recipient:"訂正後",reason:"宛名訂正"};
 assert.throws(()=>previewIssuanceSimulation(ledger,correct,resolve));assert.throws(()=>issuanceCapacity("unbounded"));
 ledger=applyIssuanceSimulation(ledger,correct,confirm,resolve,profile).ledger;
 assert.equal(ledger.events.length,10000);assert.equal(readIssuanceStorageSummary(ledger,resolve,profile).remainingEvents,0);
 assert.equal(searchIssuanceSimulation(ledger,resolve,{recipient:"訂正後"},profile).rows[0].number,2);assert.equal(readIssuanceDocumentHistory(ledger,resolve,issue.requestId,profile).events.length,10000);
 const bundle=await encodeIssuancePeriodBackup(full,ledger,registerId,{profile});assert.equal(bundle.partTexts.length,20);
 const restored=await decodeIssuancePeriodBackup(bundle.controlText,bundle.partTexts,registerId,{profile});assert.deepEqual(restored.ledger,ledger);assert.deepEqual(restored.full,full);
 await assert.rejects(()=>decodeIssuancePeriodBackup(bundle.controlText,bundle.partTexts,registerId));
 await assert.rejects(()=>decodeIssuancePeriodBackup(bundle.controlText,bundle.partTexts.slice(1),registerId,{profile}));
 const single=await encodeIssuanceBackup(full,ledger,registerId,{profile});assert.deepEqual((await decodeIssuanceBackup(single,registerId,{profile})).ledger,ledger);await assert.rejects(()=>decodeIssuanceBackup(single,registerId));
 console.log("PASS isolated issuance load10k: 10000 events, correction, search, 20 parts, full and separated backup round trips, default profile refusal; elapsed "+Math.round(performance.now()-start)+" ms, serialized bytes "+new TextEncoder().encode(JSON.stringify(ledger)).length);
}

{
 // Generate each independent document through the existing issue command; only
 // assign its synthetic global sequence, then fully replay all records before use.
 const profile="load50k",at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},confirm="issuance-simulation-verified";
 const catalog=appendCatalogIssuer(promoteTaxCatalog(emptyCatalog(registerId),"tax-inclusive","tax-catalog-migration-verified"),issuerFirst,"issuer-profile-verified"),entries=[],events=[],contexts=new Map();
 const ledger=emptyIssuanceSimulation(registerId);
 const start=performance.now();
 for(let i=1;i<=10000;i++){
  const sale=makeTaxCashSale({...args,id:crypto.randomUUID(),priceBasis:"tax-inclusive",lines:[taxLine("T1",7,1,"standard"),taxLine("T2",7,1,"standard")],received:1000}),entry={sequence:i,event:sale};
  entries.push(entry);const context={entry,issuerHistory:[issuerFirst],registrationEvidence};contexts.set(sale.id,context);
  const issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient:"独立購入者 "+i};
  const event=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),issue,confirm,()=>context).event;
  event.document.number=i;event.document.documentNumber="SIM-"+registerId+"-"+String(i).padStart(8,"0");events.push(event);
  for(let k=0;k<(i===10000?1:2);k++){const o={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"};events.push({command:o,document:null},{command:{requestId:crypto.randomUUID(),type:k?"unknown":"delivered",at,documentId:issue.requestId,outputRequestId:o.requestId,confirmation:k?"simulated-delivery-unknown":"simulated-delivery-confirmed"},document:null})}
 }
 ledger.nextNumber=10001;ledger.events=events;const resolve=id=>contexts.get(id),last=events.at(-3).document.documentId;
 assert.equal(events.length,49998);
 assert.throws(()=>validateIssuanceSimulation(ledger,resolve));assert.throws(()=>validateIssuanceSimulation(ledger,resolve,"load10k"));
 const clean=validateIssuanceSimulation(ledger,resolve,profile);assert.deepEqual(clean,ledger);
 const correction={requestId:crypto.randomUUID(),type:"correct",at,documentId:last,recipient:"訂正後の独立購入者",reason:"宛名訂正"};
 const corrected=applyIssuanceSimulation(clean,correction,confirm,resolve,profile).ledger;
 const cancellation={requestId:crypto.randomUUID(),type:"cancel",at,documentId:correction.requestId,reason:"練習取消"};
 const complete=applyIssuanceSimulation(corrected,cancellation,confirm,resolve,profile).ledger;
 assert.equal(complete.events.length,50000);assert.equal(complete.nextNumber,10002);
 const summary=readIssuanceStorageSummary(complete,resolve,profile);assert.equal(summary.documents,10001);assert.equal(summary.unresolvedOutputs,0);assert.equal(summary.remainingEvents,0);
 assert.equal(searchIssuanceSimulation(complete,resolve,{recipient:"訂正後の独立購入者",status:"cancelled"},profile).matches,1);
 assert.equal(readIssuanceDocumentHistory(complete,resolve,last,profile).chain.length,2);
 const full={version:2,journal:{version:1,registerId,nextSequence:10001,pending:null,entries,abandoned:[]},catalog,cashbook:emptyCashBook(registerId)};
 const packed=await encodeIssuancePeriodBackup(full,complete,registerId,{profile});assert.equal(packed.partTexts.length,100);
 const restored=await decodeIssuancePeriodBackup(packed.controlText,packed.partTexts,registerId,{profile});assert.deepEqual(restored.ledger,complete);assert.deepEqual(restored.full,full);
 await assert.rejects(()=>decodeIssuancePeriodBackup(packed.controlText,packed.partTexts,registerId,{profile:"load10k"}));
 await assert.rejects(()=>decodeIssuancePeriodBackup(packed.controlText,packed.partTexts.slice(0,-1),registerId,{profile}));
 const bad=structuredClone(complete);bad.events[0].document.number=999;assert.throws(()=>validateIssuanceSimulation(bad,resolve,profile));
 console.log("PASS isolated issuance load50k: 10000 independent sales, 50000 events, correction/cancellation, search, 100 parts, exact backup restoration and lower profile refusal; elapsed "+Math.round(performance.now()-start)+" ms, serialized bytes "+new TextEncoder().encode(JSON.stringify(complete)).length+", heap used "+process.memoryUsage().heapUsed);
}

{
 // 100k events with 10k independent transactions, four output pairs per
 // document plus an extra pair on half of them: 100000 events in total.
 const profile="load100k",at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},confirm="issuance-simulation-verified";
 const catalog=appendCatalogIssuer(promoteTaxCatalog(emptyCatalog(registerId),"tax-inclusive","tax-catalog-migration-verified"),issuerFirst,"issuer-profile-verified"),entries=[],contexts=new Map(),ledger=emptyIssuanceSimulation(registerId);
 const start=performance.now();
 let last;
 for(let i=1;i<=10000;i++){
  const sale=makeTaxCashSale({...args,id:crypto.randomUUID(),priceBasis:"tax-inclusive",lines:[taxLine("T1",7,1,"standard"),taxLine("T2",7,1,"standard")],received:1000}),entry={sequence:i,event:sale};
  entries.push(entry);const context={entry,issuerHistory:[issuerFirst],registrationEvidence};contexts.set(sale.id,context);
  const issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient:"長期独立購入者 "+i};
  const event=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),issue,confirm,()=>context).event;
  event.document.number=i;event.document.documentNumber="SIM-"+registerId+"-"+String(i).padStart(8,"0");ledger.events.push(event);last=issue.requestId;
  for(let k=0;k<(i<=4999?5:4);k++){
   const o={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"};
   ledger.events.push({command:o,document:null},{command:{requestId:crypto.randomUUID(),type:k%2?"unknown":"delivered",at,documentId:issue.requestId,outputRequestId:o.requestId,confirmation:k%2?"simulated-delivery-unknown":"simulated-delivery-confirmed"},document:null})
  }
 }
 ledger.nextNumber=10001;
 const resolve=id=>contexts.get(id);
 assert.equal(ledger.events.length,99998);
 assert.throws(()=>validateIssuanceSimulation(ledger,resolve,"load50k"));
 const correction={requestId:crypto.randomUUID(),type:"correct",at,documentId:last,recipient:"長期訂正先",reason:"宛名訂正"};
 const corrected=applyIssuanceSimulation(ledger,correction,confirm,resolve,profile).ledger;
 const complete=applyIssuanceSimulation(corrected,{requestId:crypto.randomUUID(),type:"cancel",at,documentId:correction.requestId,reason:"練習取消"},confirm,resolve,profile).ledger;
 assert.equal(complete.events.length,100000);
 const summary=readIssuanceStorageSummary(complete,resolve,profile);assert.equal(summary.documents,10001);assert.equal(summary.remainingEvents,0);
 assert.equal(searchIssuanceSimulation(complete,resolve,{recipient:"長期訂正先",status:"cancelled"},profile).matches,1);
 assert.equal(readIssuanceDocumentHistory(complete,resolve,last,profile).chain.length,2);
 const full={version:2,journal:{version:1,registerId,nextSequence:10001,pending:null,entries,abandoned:[]},catalog,cashbook:emptyCashBook(registerId)};
 // Encrypted independent files, larger chunks only for this codec load test.
 const password="isolated-100k-backup-password",packStart=performance.now();
 const packed=await encodeIssuancePeriodBackup(full,complete,registerId,{profile,password,maxEvents:2000});assert.equal(packed.partTexts.length,50);
 const encodeMs=performance.now()-packStart;
 for(const text of [packed.controlText,...packed.partTexts]){assert.equal(JSON.parse(text).cipher,"AES-256-GCM");assert.ok(!text.includes("長期独立購入者"))}
 await assert.rejects(()=>decodeIssuancePeriodBackup(packed.controlText,packed.partTexts,registerId,{profile,password:"incorrect-password"}));
 await assert.rejects(()=>decodeIssuancePeriodBackup(packed.controlText,packed.partTexts.slice(0,-1),registerId,{profile,password}));
 await assert.rejects(()=>decodeIssuancePeriodBackup(packed.controlText,packed.partTexts,registerId,{profile:"load50k",password}));
 const decodeStart=performance.now(),restored=await decodeIssuancePeriodBackup(packed.controlText,packed.partTexts,registerId,{profile,password});
 assert.deepEqual(restored.ledger,complete);assert.deepEqual(restored.full,full);
 const decodeMs=performance.now()-decodeStart;
 console.log("PASS isolated issuance load100k: 10000 independent sales, 100000 events, correction/cancellation, encrypted 50-part backup and exact restoration; elapsed "+Math.round(performance.now()-start)+" ms, encode "+Math.round(encodeMs)+" ms, decode "+Math.round(decodeMs)+" ms, serialized bytes "+new TextEncoder().encode(JSON.stringify(complete)).length+", heap used "+process.memoryUsage().heapUsed);
}

import {readIssuanceOverview} from '../pos-dev/issuance-search.mjs';
{
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},entry={sequence:1,event:roundingSale};
 let calls=0;const resolve=()=>{calls++;return {entry,issuerHistory:ih,registrationEvidence}};
 const issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:roundingSale.id,mode:"standard",recipient:"一括表示試験"},confirm="issuance-simulation-verified";
 let ledger=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),issue,confirm,resolve).ledger;
 const out={requestId:crypto.randomUUID(),type:"output",at,documentId:issue.requestId,medium:"paper-simulation"};
 ledger=applyIssuanceSimulation(ledger,out,confirm,resolve).ledger;
 const input={recipient:"一括表示",pageSize:20},original=JSON.stringify(ledger);
 const separate={search:searchIssuanceSimulation(ledger,resolve,input),storage:readIssuanceStorageSummary(ledger,resolve),detail:readIssuanceDocumentHistory(ledger,resolve,issue.requestId)};
 calls=0;const combined=readIssuanceOverview(ledger,resolve,input,issue.requestId);assert.equal(calls,1);assert.deepEqual(combined,separate);
 assert.equal(readIssuanceOverview(ledger,resolve,{},crypto.randomUUID()).detail,null);
 assert.throws(()=>readIssuanceOverview(ledger,resolve,{page:0}));assert.throws(()=>readIssuanceOverview(ledger,resolve,{},"invalid"));
 const bad=structuredClone(ledger);bad.events[0].document.draft.total++;assert.throws(()=>readIssuanceOverview(bad,resolve,input,issue.requestId));
 combined.detail.chain[0].document.recipient="mutated";assert.equal(JSON.stringify(ledger),original);
 console.log("PASS issuance dashboard: one verified replay, exact search/storage/detail, invalid input and tamper refusal, detached output");
}

{
 // Exact UTF-8 accounting across first append, multibyte characters,
 // JSON escaping, number digit boundaries, correction and output resolution.
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},contexts=new Map(),confirm="issuance-simulation-verified",resolve=id=>contexts.get(id);
 const encoder=new TextEncoder(),actual=v=>encoder.encode(JSON.stringify(v)).length;
 let ledger=emptyIssuanceSimulation(registerId),last;
 const check=()=>{const a=readIssuanceStorageSummary(ledger,resolve);assert.equal(a.usedBytes,actual(ledger));assert.equal(a.remainingBytes,a.byteLimit-actual(ledger));assert.equal(a.availableBytes,Math.max(0,a.remainingBytes-a.reservedBytes));assert.equal(readIssuanceOverview(ledger,resolve).storage.usedBytes,a.usedBytes)};
 const append=command=>{const original=JSON.stringify(ledger),p=previewIssuanceSimulation(ledger,command,resolve),r=applyIssuanceSimulation(ledger,command,confirm,resolve);assert.deepEqual(p.event,r.event);assert.equal(JSON.stringify(ledger),original);ledger=r.ledger;check()};
 check();
 for(let i=1;i<=101;i++){
  const sale=makeTaxCashSale({...args,id:crypto.randomUUID(),priceBasis:"tax-inclusive",lines:[taxLine("T1",7,1,"standard"),taxLine("T2",7,1,"standard")],received:1000});
  contexts.set(sale.id,{entry:{sequence:i,event:sale},issuerHistory:[issuerFirst],registrationEvidence});
  const issue={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient:'日本語😀"\\宛名 '+i};
  append(issue);last=issue.requestId;
 }
 const correction={requestId:crypto.randomUUID(),type:"correct",at,documentId:last,recipient:"修正・𠮷田",reason:"宛名訂正"};append(correction);
 const out={requestId:crypto.randomUUID(),type:"output",at,documentId:correction.requestId,medium:"paper-simulation"};append(out);
 const before=readIssuanceStorageSummary(ledger,resolve);assert.equal(before.reservedBytes,512);
 const delivery={requestId:crypto.randomUUID(),type:"delivered",at,documentId:correction.requestId,outputRequestId:out.requestId,confirmation:"simulated-delivery-confirmed"};append(delivery);
 const retry=applyIssuanceSimulation(ledger,delivery,confirm,resolve);assert.equal(retry.duplicate,true);assert.deepEqual(retry.ledger,ledger);check();
 console.log("PASS issuance exact byte accounting: UTF-8, JSON escaping, number digit boundaries, reserve, duplicate and overview");
}

{
 // The byte budget must stop valid large documents well before the event
 // limit. Generate independent canonical source documents, not invalid padding.
 const at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},contexts=new Map(),resolve=id=>contexts.get(id),confirm="issuance-simulation-verified";
 const encoder=new TextEncoder(),actual=v=>encoder.encode(JSON.stringify(v)).length,limit=issuanceCapacity().bytes,ledger=emptyIssuanceSimulation(registerId);
 const lines=Array.from({length:200},(_,i)=>({sku:"BIG-"+i,name:"大容量日本語商品".repeat(20)+i,unitPrice:7,quantity:1,taxCategory:"standard",discount:0}));
 let eventBytes=0,overflowCommand,overflowEvent;
 for(let i=1;i<=2000;i++){
  const sale=makeTaxCashSale({...args,id:crypto.randomUUID(),priceBasis:"tax-inclusive",lines,received:2000}),entry={sequence:i,event:sale},context={entry,issuerHistory:[issuerFirst],registrationEvidence};
  contexts.set(sale.id,context);
  const cmd={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient:"大容量試験 "+i};
  const event=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),cmd,confirm,()=>context).event;
  event.document.number=i;event.document.documentNumber="SIM-"+registerId+"-"+String(i).padStart(8,"0");
  const projected=actual({...ledger,nextNumber:i+1,events:[]})+eventBytes+actual(event)+ledger.events.length;
  if(projected>limit){overflowCommand=cmd;overflowEvent=event;break}
  eventBytes+=actual(event);ledger.events.push(event);ledger.nextNumber=i+1;
 }
 assert.ok(overflowCommand&&ledger.events.length>0&&ledger.events.length<2000);
 const summary=readIssuanceStorageSummary(ledger,resolve);assert.equal(summary.usedBytes,actual(ledger));assert.ok(summary.usedBytes<=limit);
 assert.equal(summary.remainingBytes,limit-summary.usedBytes);assert.ok(summary.remainingBytes<actual(overflowEvent)+2);
 assert.throws(()=>previewIssuanceSimulation(ledger,overflowCommand,resolve),/capacity/);
 assert.throws(()=>applyIssuanceSimulation(ledger,overflowCommand,confirm,resolve),/capacity/);
 const oversized={...ledger,nextNumber:ledger.nextNumber+1,events:[...ledger.events,overflowEvent]};assert.ok(actual(oversized)>limit);
 assert.throws(()=>validateIssuanceSimulation(oversized,resolve),/Invalid issuance simulation ledger/);
 assert.equal(readIssuanceStorageSummary(oversized,resolve,"load10k").usedBytes,actual(oversized));
 assert.equal(readIssuanceStorageSummary(ledger,resolve).usedBytes,summary.usedBytes);
 console.log("PASS issuance byte-limit boundary: valid "+ledger.events.length+" large documents, "+summary.usedBytes+" bytes, refused next canonical document, expanded profile acceptance, immutable source ledger");
}

{
 // Expanded-profile byte boundary: only legitimate independently issued
 // 200-line documents, no arbitrary oversized field or padding.
 const profile="load100k",at="2026-12-03T01:00:00.000Z",registrationEvidence={environment:"issuance-simulation",status:"registered",registrationNumber:invoiceIssuer.registrationNumber,validFrom:"2026-01-01",validThrough:null,checkedAt:at,reference:"synthetic fixture only"},contexts=new Map(),resolve=id=>contexts.get(id),confirm="issuance-simulation-verified";
 const encoder=new TextEncoder(),actual=v=>encoder.encode(JSON.stringify(v)).length,limit=issuanceCapacity(profile).bytes,ledger=emptyIssuanceSimulation(registerId);
 const lines=Array.from({length:200},(_,i)=>({sku:"BIG64-"+i,name:"大容量日本語商品".repeat(20)+i,unitPrice:7,quantity:1,taxCategory:"standard",discount:0}));
 let eventBytes=0,overflowCommand,overflowEvent;
 for(let i=1;i<=2000;i++){
  const sale=makeTaxCashSale({...args,id:crypto.randomUUID(),priceBasis:"tax-inclusive",lines,received:2000}),entry={sequence:i,event:sale},context={entry,issuerHistory:[issuerFirst],registrationEvidence};
  contexts.set(sale.id,context);
  const cmd={requestId:crypto.randomUUID(),type:"issue",at,transactionId:sale.id,mode:"standard",recipient:"拡張大容量試験 "+i};
  const event=applyIssuanceSimulation(emptyIssuanceSimulation(registerId),cmd,confirm,()=>context).event;
  event.document.number=i;event.document.documentNumber="SIM-"+registerId+"-"+String(i).padStart(8,"0");
  const projected=actual({...ledger,nextNumber:i+1,events:[]})+eventBytes+actual(event)+ledger.events.length;
  if(projected>limit){overflowCommand=cmd;overflowEvent=event;break}
  eventBytes+=actual(event);ledger.events.push(event);ledger.nextNumber=i+1;
 }
 assert.ok(overflowCommand&&ledger.events.length>0&&ledger.events.length<2000);
 const summary=readIssuanceStorageSummary(ledger,resolve,profile);
 assert.equal(summary.usedBytes,actual(ledger));assert.ok(summary.usedBytes<=limit);
 assert.equal(summary.remainingBytes,limit-summary.usedBytes);assert.ok(summary.remainingBytes<actual(overflowEvent)+2);
 assert.throws(()=>previewIssuanceSimulation(ledger,overflowCommand,resolve,profile),/capacity/);
 assert.throws(()=>applyIssuanceSimulation(ledger,overflowCommand,confirm,resolve,profile),/capacity/);
 const oversized={...ledger,nextNumber:ledger.nextNumber+1,events:[...ledger.events,overflowEvent]};assert.ok(actual(oversized)>limit);
 assert.throws(()=>validateIssuanceSimulation(oversized,resolve,profile),/Invalid issuance simulation ledger/);
 assert.equal(readIssuanceStorageSummary(ledger,resolve,profile).usedBytes,summary.usedBytes);
 console.log("PASS issuance 64MiB byte-limit boundary: valid "+ledger.events.length+" large documents, "+summary.usedBytes+" bytes, refused next canonical document and oversized read, immutable source ledger");
}

{
 const standard=issuancePeriodTransportLimits("standard",2000),expanded=issuancePeriodTransportLimits("load100k",200);
 assert.equal(standard.partCount,2000);assert.equal(expanded.partCount,100000);
 assert.ok(standard.aggregatePartBytes>=Math.ceil(16*1024*1024*4/3));
 assert.ok(expanded.aggregatePartBytes>=Math.ceil(64*1024*1024*4/3));
 assert.equal(validateIssuancePeriodTransport(ISSUANCE_BACKUP_FILE_BYTES,[]).files,1);
 const exact=issuancePeriodTransportLimits("standard",1).aggregatePartBytes;
 assert.equal(validateIssuancePeriodTransport(1,[exact]).partBytes,exact);
 assert.throws(()=>validateIssuancePeriodTransport(1,[exact+1]));
 assert.throws(()=>validateIssuancePeriodTransport(0,[]));
 assert.throws(()=>validateIssuancePeriodTransport(ISSUANCE_BACKUP_FILE_BYTES+1,[]));
 assert.throws(()=>validateIssuancePeriodTransport(1,[0]));
 assert.throws(()=>validateIssuancePeriodTransport(1,[NaN]));
 assert.throws(()=>validateIssuancePeriodTransport(1,Array(2001).fill(1)));
 assert.equal(validateIssuancePeriodTransport(1,Array(2001).fill(1),"load100k").files,2002);
 console.log("PASS issuance period transport: shared encode/decode/UI budgets, exact aggregate boundary and profile refusal");
}

{
 const bundle={controlText:'管理😀"\\',partTexts:["分割1","分割2𠮷"]},blob=packIssuancePeriods(bundle);
 assert.equal(await isIssuancePackage(blob),true);assert.deepEqual(await unpackIssuancePeriods(blob),bundle);
 assert.equal(await isIssuancePackage(new Blob(["{}"])),false);
 await assert.rejects(()=>unpackIssuancePeriods(blob.slice(0,blob.size-1)));
 await assert.rejects(()=>unpackIssuancePeriods(new Blob([blob,"x"])));
 const badHeader=new Uint8Array(await blob.slice(0,12).arrayBuffer());new DataView(badHeader.buffer).setUint32(8,0xffffffff);
 await assert.rejects(()=>unpackIssuancePeriods(new Blob([badHeader,blob.slice(12)])));
 await assert.rejects(()=>unpackIssuancePeriods(new Blob(["BAD",blob])));
 const largeCount=packIssuancePeriods({controlText:"x",partTexts:Array(2001).fill("y")},"load100k");
 await assert.rejects(()=>unpackIssuancePeriods(largeCount));assert.equal((await unpackIssuancePeriods(largeCount,"load100k")).partTexts.length,2001);
 console.log("PASS issuance single package framing: Unicode, exact roundtrip, truncated/trailing/invalid header and profile refusal");
}
