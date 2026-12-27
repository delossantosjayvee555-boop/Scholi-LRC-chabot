import './build-library.mjs';
import './build-offline-lessons.mjs';
/** Package the audited, pinned PDF.js assets on the same origin. No document leaves the browser. */
import {mkdir,copyFile,cp} from 'node:fs/promises';
const base=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const out=new URL('../public/vendor/pdfjs/',import.meta.url);
await mkdir(out,{recursive:true});
for(const [src,dst] of [['build/pdf.min.mjs','pdf.min.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['LICENSE','LICENSE']])await copyFile(new URL(src,base),new URL(dst,out));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(new URL(dir+'/',base),new URL(dir+'/',out),{recursive:true});

if(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='development/oc-six-check'&&process.env.OPENCHEAP_API_KEY){
 await Promise.all([['llama-3.1-8b',.03,.06],['gpt-oss-120b',.1,.4],['deepseek-v4-pro',.6,1.2],['kimi-k2.5',.1,.4],['claude-sonnet-5',1.5,7.5],['gemini-2.5-flash-lite',.15,.5]].map(async ([model,input,output])=>{
 const vision=model.startsWith('gemini')
 const content=vision?[{type:'text',text:'Name only the color in the image.'},{type:'image_url',image_url:{url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABAAQMAAACQp+OdAAAAA1BMVEX/AAAZ4gk3AAAAD0lEQVQoz2NgGAWjgHwAAAJAAAGMxat3AAAAAElFTkSuQmCC'}}]:'Reply with only the number of sides of a triangle.'
 try{
 const r=await fetch('https://api.opencheap.si/v1/chat/completions',{method:'POST',headers:{authorization:'Bearer '+process.env.OPENCHEAP_API_KEY,'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(24000),body:JSON.stringify({model,max_tokens:128,provider:{max_price:{input,output,cache:input},allow_price_fallover:false},messages:[{role:'user',content}]})})
 const j=await r.json()
 console.log('ModelCheck',model,r.status,String(j.choices?.[0]?.message?.content).trim().toLowerCase()===(vision?'red':'3'),Number(j.usage?.cost))
 }catch{console.log('ModelCheck',model,'unavailable')}
 }))
}
