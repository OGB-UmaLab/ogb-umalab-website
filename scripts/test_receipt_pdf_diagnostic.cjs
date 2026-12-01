'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer(async(req,res)=>{try{
 let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';
 const f=path.resolve(root,'.'+p);if(!f.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 const b=await fs.readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});res.end(b);
 }catch(e){res.writeHead(404);res.end();}});


function makePdf(pages){const objects=[null,'<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];const refs=[];for(const lines of pages){const pg=objects.length,stream=pg+1;refs.push(pg+' 0 R');const body='BT /F1 26 Tf 50 500 Td '+lines.map((s,i)=>(i?'0 -45 Td ':'')+'('+s.replace(/[\\()]/g,'\\$&')+') Tj').join('\n')+' ET';objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 650 600] /Resources << /Font << /F1 3 0 R >> >> /Contents '+stream+' 0 R >>','<< /Length '+Buffer.byteLength(body)+' >>\nstream\n'+body+'\nendstream')}objects[2]='<< /Type /Pages /Count '+refs.length+' /Kids ['+refs.join(' ')+'] >>';let pdf='%PDF-1.4\n',offsets=[0];for(let i=1;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=i+' 0 obj\n'+objects[i]+'\nendobj\n'}const xref=Buffer.byteLength(pdf);pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(pdf)}

function scanPdf(jpeg){const body='q 1000 0 0 650 0 0 cm /Im0 Do Q',objects=[null,Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),Buffer.from('<< /Type /Pages /Count 1 /Kids [3 0 R] >>'),Buffer.from('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1000 650] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'),Buffer.concat([Buffer.from('<< /Type /XObject /Subtype /Image /Width 1000 /Height 650 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n'),jpeg,Buffer.from('\nendstream')]),Buffer.from('<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream')];const parts=[Buffer.from('%PDF-1.4\n')],offsets=[0];let size=parts[0].length;for(let i=1;i<objects.length;i++){offsets.push(size);const obj=Buffer.concat([Buffer.from(i+' 0 obj\n'),objects[i],Buffer.from('\nendobj\n')]);parts.push(obj);size+=obj.length}parts.push(Buffer.from('xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+size+'\n%%EOF\n'));return Buffer.concat(parts)}

(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({headless:true});
 try{
  const seed=await b.newPage();await seed.goto(origin+'/tools/expense-category-report/');
  const jpeg=await seed.evaluate(()=>{const c=document.createElement('canvas');c.width=1000;c.height=650;const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='54px sans-serif';['SCAN STORE','2026/12/02','TOTAL 5720'].forEach((s,i)=>x.fillText(s,50,100+i*140));return c.toDataURL('image/jpeg',.94).split(',')[1]});await seed.close();
  const scan=[...scanPdf(Buffer.from(jpeg,'base64'))],textPdf=[...makePdf([['TEST PDF','2026/12/01','TOTAL 3820']])];
  const cases=[['6.5.438','top-level','default',false],['6.5.438','sandbox','default',false],['6.5.438','sandbox','default',true],['6.5.438','sandbox','restricted',true],['6.3.289','sandbox','default',true],['5.4.624','sandbox','default',true],['6.5.438','offscreen','display',false],['6.5.438','offscreen','print',false]];
  const results=await Promise.all(cases.map(async ([version,location,flags,sequence])=>{
    const p=await b.newPage();const log=[];p.on('pageerror',e=>log.push('error: '+e.message));p.on('console',m=>{if(m.type()==='warning'||m.type()==='error')log.push(m.text().slice(0,400))});p.on('requestfailed',r=>log.push('network '+r.failure()?.errorText+' '+r.url()));
    try{let f;if(location==='sandbox'||location==='offscreen'){await p.goto(origin+'/tools/expense-category-report/');await p.locator('#receiptOcrPanel > summary').click();await p.locator('#receiptOpen').click();await p.frameLocator('#receiptFrameHost iframe').locator('#receiptFiles').waitFor();f=p.frames().find(v=>v.url().includes('receipt-ocr-frame.html'));if(!f)throw Error('no sandbox frame');if(location==='offscreen'){await p.locator('#receiptFrameHost iframe').evaluate(el=>{el.style.position='absolute';el.style.top='-3000px';el.style.left='0';el.style.width='400px';el.style.height='300px'});await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight))}}else{await p.goto(origin+'/tools/assets/receipt-ocr-frame.html');f=p.mainFrame()}
    const outcome=await f.evaluate(async ({version,flags,sequence,scan,textPdf})=>{
      const result={stages:[],error:null};const limit=async(p,label,ms=12000)=>{let timer;try{return await Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timeout')),ms)})])}finally{clearTimeout(timer)}};
      window.addEventListener('unhandledrejection',e=>console.error('diagnostic unhandled rejection',String(e.reason?.stack||e.reason)));
      const root='https://cdn.jsdelivr.net/npm/pdfjs-dist@'+version+'/';
      let lib,task,page,render;
      try{
        lib=await limit(import(root+'legacy/build/pdf.mjs'),'import');lib.GlobalWorkerOptions.workerSrc=root+'legacy/build/pdf.worker.mjs';result.version=lib.version;
        const config={cMapUrl:root+'cmaps/',cMapPacked:true,standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/',iccUrl:root+'iccs/',disableWorkerRendering:true,isEvalSupported:false,disableFontFace:true,enableXfa:false,stopAtErrors:true,maxImageSize:25000000,useWasm:true,...(flags==='restricted'?{isOffscreenCanvasSupported:false,isImageDecoderSupported:false}:{})};
        async function draw(bytes,label){task=lib.getDocument({data:Uint8Array.from(bytes),...config});const doc=await limit(task.promise,label+' document');result.stages.push(label+' document');page=await limit(doc.getPage(1),label+' page');result.stages.push(label+' page');const v=page.getViewport({scale:.85}),canvas=document.createElement('canvas');canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);render=page.render({canvas,canvasContext:canvas.getContext('2d'),viewport:v,intent:flags==='print'?'print':'display',annotationMode:lib.AnnotationMode.DISABLE,background:'#fff'});try{await limit(render.promise,label+' render');const d=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let dark=0;for(let i=0;i<d.length;i+=4)if(d[i]<100&&d[i+1]<100&&d[i+2]<100&&d[i+3]>200)dark++;result.stages.push(label+' pixels '+dark);if(dark<100)throw Error(label+' blank image')}catch(e){result.error=e.message;try{render.cancel();const ops=await limit(page.getOperatorList(),label+' operator list',5000);result.operators=ops.fnArray.map((n,i)=>({op:Object.keys(lib.OPS).find(k=>lib.OPS[k]===n)||n,args:lib.OPS.dependency===n?ops.argsArray[i]:undefined}));result.dependencies=ops.fnArray.flatMap((n,i)=>n===lib.OPS.dependency?ops.argsArray[i]:[]).map(id=>({id,ready:!!(id.startsWith('g_')?page.commonObjs:page.objs)?.has(id)}))}catch(err){result.operatorError=err.message}throw e}finally{try{page.cleanup()}catch{}await limit(task.destroy(),label+' cleanup',3000).catch(()=>{});task=null}}
        if(sequence)await draw(textPdf,'text');
        await draw(scan,'scan');
        result.pass=true;
      }catch(e){result.error=result.error||e.message;result.pass=false}finally{if(task)await limit(task.destroy(),'final cleanup',3000).catch(()=>{})}return result;
    },{version,flags,sequence,scan,textPdf});
    return {version,location,flags,sequence,...outcome,log:log.slice(-15)};
    }catch(e){return {version,location,flags,sequence,pass:false,error:e.message,log:log.slice(-15)}}finally{await p.close()}
  }));for(const result of results)console.log('PDF_DIAGNOSTIC '+JSON.stringify(result));console.log('Diagnostic only: actual receipt regression remains required.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
