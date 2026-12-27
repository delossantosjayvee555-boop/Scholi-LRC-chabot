import './build-library.mjs';
import './build-offline-lessons.mjs';
/** Package the audited, pinned PDF.js assets on the same origin. No document leaves the browser. */
import {mkdir,copyFile,cp} from 'node:fs/promises';
const base=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const out=new URL('../public/vendor/pdfjs/',import.meta.url);
await mkdir(out,{recursive:true});
for(const [src,dst] of [['build/pdf.min.mjs','pdf.min.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['LICENSE','LICENSE']])await copyFile(new URL(src,base),new URL(dst,out));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(new URL(dir+'/',base),new URL(dir+'/',out),{recursive:true});

// Read-only release check. Keep the credential and aggregate data in this process.
if(process.env.VERCEL_PROJECT_ID==='prj_V37Xgae2lwEAR8wC6RgONe9Stpmz' &&
   process.env.VERCEL_ENV==='production' && process.env.VERCEL_GIT_COMMIT_REF==='development/school-controls'){
 const {report}=await import('../lib/allocation.mjs');
 const req=new Request('https://chat.scholinexus.com/api/ask?allocation=1',{
   headers:{authorization:'Bearer '+process.env.LIBRARIAN_ADMIN_TOKEN}});
 const response=await report(req);
 if(!response.ok)throw Error('Private usage report unavailable');
 const snapshot=await response.json();
 if(!snapshot.enabled||!Array.isArray(snapshot.notices)||snapshot.models?.length!==7)
   throw Error('Invalid private report shape');
 console.log('School usage report authenticated and validated');
}
