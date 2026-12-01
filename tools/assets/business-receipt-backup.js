(()=>{"use strict";
const magic="OGBBIZ01",enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true}),maxHeader=13*1024*1024,maxFile=270*1024*1024,archive=()=>OGBReceiptArchive,rules=()=>OGBReceiptRules;
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const hash=async bytes=>new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
async function isBundle(file){return file instanceof Blob&&file.size>=8&&same(new Uint8Array(await file.slice(0,8).arrayBuffer()),enc.encode(magic))}
async function signatureFor(entries,learning){const order=x=>JSON.stringify(x),sorted=x=>x.slice().sort((a,b)=>order(a).localeCompare(order(b)));return {hash:Array.from(await hash(enc.encode(JSON.stringify([sorted(entries),sorted(learning)]))),x=>x.toString(16).padStart(2,"0")).join(""),count:entries.length,learning:learning.length}}
async function signature(){const raw=localStorage.getItem(rules().key),entries=await archive().list(),learning=canonical(raw);if(raw!==localStorage.getItem(rules().key))throw Error("科目学習が更新されました。再確認してください。");return signatureFor(entries,learning)}
function canonical(raw){return rules().read(raw).map(({vendor,category,count})=>({vendor,category,count}))}
function rulePlan(incoming){const before=localStorage.getItem(rules().key),current=canonical(before),map=new Map(current.map(r=>[JSON.stringify([r.vendor,r.category]),r])),add=[];for(const r of incoming){const old=map.get(JSON.stringify([r.vendor,r.category]));if(old){if(old.count!==r.count)throw Error("同じ科目学習に異なる回数があります。既存データは変更しません。")}else add.push(r)}const next=JSON.stringify({version:1,rules:[...current,...add]});canonical(next);return {before,next,add:add.length}}
async function capture(text){
 const raw=localStorage.getItem(rules().key),learning=canonical(raw),originals=await archive().backup();
 if(raw!==localStorage.getItem(rules().key))throw Error("保存中に科目学習が更新されました。再試行してください。");
 const prefix=new DataView(await originals.slice(0,44).arrayBuffer()),len=prefix.getUint32(8),manifest=JSON.parse(dec.decode(await originals.slice(44,44+len).arrayBuffer())),count=manifest.entries.length;
 if(!count&&!learning.length)return null;
 const header=enc.encode(JSON.stringify({version:1,data:JSON.parse(text),learning,archiveBytes:originals.size}));
 if(header.length>maxHeader||44+header.length+originals.size>maxFile)throw Error("一括バックアップの容量上限を超えています。");
 const head=new Uint8Array(44);head.set(enc.encode(magic));new DataView(head.buffer).setUint32(8,header.length);head.set(await hash(header),12);
 return {blob:new Blob([head,header,originals],{type:"application/octet-stream"}),count,learning:learning.length,signature:await signatureFor(manifest.entries,learning)}
}
async function preview(file,parseData){
 if(!await isBundle(file)||file.size<44||file.size>maxFile)throw Error("業種別一括バックアップの形式・容量を確認してください。");
 const head=new Uint8Array(await file.slice(0,44).arrayBuffer()),len=new DataView(head.buffer).getUint32(8);
 if(!len||len>maxHeader||44+len>=file.size)throw Error("一括バックアップの明細の長さが不正です。");
 const bytes=new Uint8Array(await file.slice(44,44+len).arrayBuffer());if(!same(await hash(bytes),head.slice(12)))throw Error("一括バックアップの明細照合に失敗しました。");
 const h=JSON.parse(dec.decode(bytes));if(!h||h.version!==1||!h.data||!Array.isArray(h.learning)||!Number.isSafeInteger(h.archiveBytes)||h.archiveBytes!==file.size-44-len)throw Error("一括バックアップの構成が不正です。");
 const learning=canonical(JSON.stringify({version:1,rules:h.learning})),data=parseData(JSON.stringify(h.data),true),ap=await archive().previewRestore(file.slice(44+len)),lp=rulePlan(learning);
 if(!ap.items.length&&!learning.length)throw Error("領収書・科目学習データがありません。");
 return {data,receipt:{ap,lp,learning}}
}
async function restore(p){
 let archived=null;
 try{
  const lp=rulePlan(p.learning);if(lp.before!==p.lp.before)throw Error("確認後に科目学習が更新されました。再確認してください。");
  archived=await archive().restore(p.ap.items,p.ap.baseline);
  if(localStorage.getItem(rules().key)!==lp.before)throw Error("科目学習が更新されました。");
  if(lp.add)localStorage.setItem(rules().key,lp.next);
  return {archive:archived,learning:lp.add}
 }catch(e){const error=Error(e.message);error.archived=archived;throw error}
}
globalThis.OGBBusinessReceiptBackup={capture,preview,restore,isBundle,maxFile,signature,encrypted:file=>archive().encrypted(file),encrypt:(file,pw)=>archive().encryptBackup(file,pw),decrypt:(file,pw)=>archive().decryptBackup(file,pw)};
})();