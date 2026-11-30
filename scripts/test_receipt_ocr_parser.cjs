'use strict';
const assert=require('node:assert/strict');
const {parse,combine}=require('../tools/assets/receipt-ocr-parser.js');
let x=parse("架空スーパー\n2026年11月30日\n小計 2,000\n消費税額 200\n合計 ￥2,200\nお預り 5,000\nお釣り 2,800");assert.equal(x.date,"2026-11-30");assert.equal(x.amount,"2200");assert.equal(x.vendor,"架空スーパー");
x=parse("令和8年11月30日\n合計 ¥1,000\n総合計 ¥2,000");assert.equal(x.date,"2026-11-30");assert.equal(x.amount,"");
x=parse("2026/02/30\n小計 900\nお預り 1000");assert.equal(x.date,"");assert.equal(x.amount,"");
x=parse("２０２６／１１／３０\n税込合計 ￥１，２８０");assert.equal(x.date,"2026-11-30");assert.equal(x.amount,"1280");
x=parse("2026/11/30\n2026/12/01\n合計 300");assert.equal(x.date,"");assert.equal(x.amount,"300");
console.log("PASS receipt parser: Japanese dates, fullwidth digits, ambiguous totals, invalid dates and cash/change exclusion");
x=parse("架空商店\n平成31年4月30日\n合 計\n￥ 1, 480");assert.equal(x.date,"2019-04-30");assert.equal(x.amount,"1480");
x=parse("平成31年5月1日\n令和元年4月30日\n合計点数 10\n小 計 900");assert.equal(x.date,"");assert.equal(x.amount,"");
x=parse("令和元年5月1日\nお 支 払 い 金 額 ¥1,980");assert.equal(x.date,"2019-05-01");assert.equal(x.amount,"1980");
x=combine([parse("架空商店\n2026/11/30\n合計 2480"),parse("架空商店\n2026/11/30\n合計 2460")]);assert.equal(x.amount,"");assert.deepEqual(x.amountCandidates,["2480","2460"]);assert.equal(x.date,"2026-11-30");
x=combine([parse("架空商店\n2026/11/30"),parse("架空商店\n合計 2480")]);assert.equal(x.amount,"2480");assert.equal(x.date,"2026-11-30");
console.log("PASS split-line totals, spaced labels, era boundaries, conservative multi-pass consensus");

const tax=require('../tools/assets/receipt-ocr-tax.js');
let q=tax.parse("登録番号 T1234567890123\n8%対象額(税込) 1,080円\n8%税額 80円\n10%税抜額 1,000円\n10%消費税額 100円\n消費税額合計 180円\n決済方法: クレジットカード");
assert.deepEqual(q.values,{registration:"T1234567890123",payment:"クレジットカード",taxTotal:"180",base8:"1080",basis8:"税込",tax8:"80",base10:"1000",basis10:"税抜",tax10:"100"});assert.equal(tax.validate(q.values,"2180").warnings.length,0);
q=tax.parse("Ｔ１２３４５６７８９０１２３\n軽減税率 8％対象額 540\n10%税額 0\nお預り 5000\n消費税率10%");assert.equal(q.values.registration,"T1234567890123");assert.equal(q.values.base8,"540");assert.equal(q.values.basis8,"記載なし");assert.equal(q.values.tax10,"0");assert.equal(q.values.payment,"");assert.equal(q.values.taxTotal,"");
q=tax.parse("T12345678901234\nT123456789012\nカード番号 1234567890123456\n10%対象額 1,000\n10%対象額(税込) 1,100");assert.equal(q.values.registration,"");assert.equal(q.values.base10,"");assert.equal(q.values.basis10,"");
q=tax.combine([tax.parse("8%税額 80\n決済方法 現金"),tax.parse("8%税額 88\n決済方法 クレジット")]);assert.equal(q.values.tax8,"");assert.equal(q.values.payment,"");assert.ok(q.conflicts.includes("tax8"));
q=tax.parse("8%税額 80\n10%税額 100\n消費税額合計 200");assert.equal(tax.validate(q.values,"2180").warnings.length,1);assert.throws(()=>tax.validate({...q.values,registration:"T123"},"2180"));
const rules=require('../tools/assets/receipt-ocr-rules.js');let learned=rules.learn(null,[[" ＴＥＳＴ STORE ","消耗品費"],["test store","消耗品費"],["Test Store","仕入高"]]);assert.deepEqual(rules.lookup(learned,"TEST STORE"),[{category:"消耗品費",count:2},{category:"仕入高",count:1}]);assert.deepEqual(rules.lookup(learned,"TEST STORE 2"),[]);
console.log("PASS tax candidates, explicit bases, conflict suppression, format guards and category learning");

x=parse("TEST PDF STORE\n2026/12/01\nSUBTOTAL 3500\nTOTAL 3820");assert.equal(x.amount,"3820");assert.equal(x.date,"2026-12-01");assert.equal(parse("SUBTOTAL 3500").amount,"");console.log("PASS English PDF total label without subtotal collision");
