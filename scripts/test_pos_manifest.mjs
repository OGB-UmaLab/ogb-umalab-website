import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
const sw=await readFile("pos-dev/practice-sw.js","utf8"),m=JSON.parse(sw.match(/manifest=(\{[^}]+\}),allowed=/)[1]);for(const [f,h] of Object.entries(m))assert.equal(createHash("sha256").update(await readFile("pos-dev/"+f)).digest("hex"),h,"Static asset changed without manifest update: "+f);console.log("PASS offline manifest "+Object.keys(m).length+" files");

const html=await readFile("pos-dev/practice.html","utf8"),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,"Duplicate practice screen IDs");console.log("PASS practice screen unique IDs "+ids.length);
