import './build-library.mjs';
import './build-offline-lessons.mjs';
/** Package the audited, pinned PDF.js assets on the same origin. No document leaves the browser. */
import {mkdir,copyFile,cp} from 'node:fs/promises';
const base=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const out=new URL('../public/vendor/pdfjs/',import.meta.url);
await mkdir(out,{recursive:true});
for(const [src,dst] of [['build/pdf.min.mjs','pdf.min.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['LICENSE','LICENSE']])await copyFile(new URL(src,base),new URL(dst,out));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(new URL(dir+'/',base),new URL(dir+'/',out),{recursive:true});

// Synthetic operator check for this isolated preview only.
if (process.env.VERCEL_ENV==='preview' && process.env.VERCEL_GIT_COMMIT_REF==='development/oc-check-228da63' && process.env.OPENCHEAP_API_KEY) {
 const headers={authorization:'Bearer '+process.env.OPENCHEAP_API_KEY,'content-type':'application/json'};
 const model='deepseek-v4.1-flash';
 try {
  const result=await fetch('https://api.opencheap.si/v1/models',{headers,redirect:'error',signal:AbortSignal.timeout(8000)});
  const candidate=(await result.json()).data.find(x=>x.id===model);
  if(candidate&&!candidate.uncensored){
   const r=await fetch('https://api.opencheap.si/v1/chat/completions',{headers,method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),body:JSON.stringify({
    model,max_tokens:12,provider:{max_price:{input:0.03,output:0.1,cache:0.03},allow_price_fallover:false},
    messages:[{role:'user',content:'Reply only with the number of sides on a triangle.'}]
   })});
   console.log('Probe status',r.status);
   if(r.ok){
    const j=await r.json();
    console.log('Probe correct',j.choices?.[0]?.message?.content?.trim()==='3');
    for(const k of ['prompt_tokens','completion_tokens','cost'])if(j.usage?.[k]!=null&&Number.isFinite(+j.usage[k]))console.log('Probe',k,+j.usage[k]);
   }
  }else console.log('Probe skipped');
 }catch{console.log('Probe unavailable')}
}
