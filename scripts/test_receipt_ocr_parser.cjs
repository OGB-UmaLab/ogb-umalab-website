'use strict';
const assert=require('node:assert/strict');
const {parse}=require('../tools/assets/receipt-ocr-parser.js');
let x=parse("架空スーパー\n2026年11月30日\n小計 2,000\n消費税額 200\n合計 ￥2,200\nお預り 5,000\nお釣り 2,800");assert.equal(x.date,"2026-11-30");assert.equal(x.amount,"2200");assert.equal(x.vendor,"架空スーパー");
x=parse("令和8年11月30日\n合計 ¥1,000\n総合計 ¥2,000");assert.equal(x.date,"2026-11-30");assert.equal(x.amount,"");
x=parse("2026/02/30\n小計 900\nお預り 1000");assert.equal(x.date,"");assert.equal(x.amount,"");
x=parse("２０２６／１１／３０\n税込合計 ￥１，２８０");assert.equal(x.date,"2026-11-30");assert.equal(x.amount,"1280");
x=parse("2026/11/30\n2026/12/01\n合計 300");assert.equal(x.date,"");assert.equal(x.amount,"300");
console.log("PASS receipt parser: Japanese dates, fullwidth digits, ambiguous totals, invalid dates and cash/change exclusion");