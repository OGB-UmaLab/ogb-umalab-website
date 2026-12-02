import assert from 'node:assert/strict';
import {calculateCart,makeCashSale,validateSale,makeCashReversal,percentageDiscount,applyLinePercent,applyBasketDiscount,LIMITS} from '../pos-dev/core.mjs';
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
