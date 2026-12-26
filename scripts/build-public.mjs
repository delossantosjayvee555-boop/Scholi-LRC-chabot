import './build-library.mjs';
import './build-offline-lessons.mjs';
/** Package the audited, pinned PDF.js assets on the same origin. No document leaves the browser. */
import {mkdir,copyFile,cp} from 'node:fs/promises';
const base=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const out=new URL('../public/vendor/pdfjs/',import.meta.url);
await mkdir(out,{recursive:true});
for(const [src,dst] of [['build/pdf.min.mjs','pdf.min.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['LICENSE','LICENSE']])await copyFile(new URL(src,base),new URL(dst,out));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(new URL(dir+'/',base),new URL(dir+'/',out),{recursive:true});

// Temporary review on this preview only. Never log credentials or provider response text.
if (process.env.VERCEL_ENV==='preview' && process.env.VERCEL_GIT_COMMIT_REF==='development/chat-preview-8b2aca39') {
  const key=process.env.OPENCHEAP_API_KEY;
  if(key)try {
    const r=await fetch('https://api.opencheap.si/v1/models',{headers:{authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(10000)});
    console.log('Catalog status',r.status);
    if(r.ok){
      const {data}=await r.json();
      if(Array.isArray(data)){
        console.log('Catalog count',data.length);
        const configured=process.env.OPENCHEAP_DEFAULT_MODEL||process.env.OPENCHEAP_MODEL||'opencheap/claude-sonnet-5';
        const candidates=data.filter(row=>/^[a-z0-9.:_/-]{3,90}$/i.test(row.id)&&/llama|gpt-oss|deepseek|gemini.*flash|sonnet|qwen.*(vl|flash)/i.test(row.id));
        for(const row of candidates.slice(0,45)){
          const number=v=>v!=null&&Number.isFinite(Number(v))?Number(v):null;
          console.log('Catalog candidate',row.id,number(row.context_length),number(row.pricing?.prompt),number(row.pricing?.completion));
        }
        const m=data.find(x=>x.id===configured);
        console.log('Catalog configured model present',!!m);
        if(m)for(const [k,v] of Object.entries({context:m.context_length,input:m.pricing?.prompt,output:m.pricing?.completion,max:m.max_output_tokens})){
          if(v!=null&&Number.isFinite(Number(v)))console.log('Catalog',k,Number(v));
        }
      }
    }
  }catch{console.log('Catalog unavailable')}
}
