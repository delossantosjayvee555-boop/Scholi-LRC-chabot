import './build-library.mjs';
import './build-offline-lessons.mjs';
/** Package the audited, pinned PDF.js assets on the same origin. No document leaves the browser. */
import {mkdir,copyFile,cp,readFile,writeFile} from 'node:fs/promises';
const base=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const out=new URL('../public/vendor/pdfjs/',import.meta.url);
await mkdir(out,{recursive:true});
for(const [src,dst] of [['build/pdf.min.mjs','pdf.min.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['LICENSE','LICENSE']])await copyFile(new URL(src,base),new URL(dst,out));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(new URL(dir+'/',base),new URL(dir+'/',out),{recursive:true});

// Read-only release check. Keep the credential and aggregate data in this process.
if(process.env.VERCEL_PROJECT_ID==='prj_V37Xgae2lwEAR8wC6RgONe9Stpmz' &&
   process.env.VERCEL_ENV==='production' && process.env.VERCEL_GIT_COMMIT_REF==='development/school-controls'){
 const {report,weights}=await import('../lib/allocation.mjs');
 const req=new Request('https://chat.scholinexus.com/api/ask?allocation=1',{
   headers:{authorization:'Bearer '+process.env.LIBRARIAN_ADMIN_TOKEN}});
 const response=await report(req);
 if(!response.ok)throw Error('Private usage report unavailable');
 const snapshot=await response.json();
 if(!snapshot.enabled||!Array.isArray(snapshot.notices)||snapshot.models?.length!==Object.keys(weights).length)
   throw Error('Invalid private report shape');
 console.log('School usage report authenticated and validated');
}
/** Robotics Lab: pinned Three.js served from our own origin. */
const three=new URL('../node_modules/three/',import.meta.url),threeOut=new URL('../public/vendor/three/',import.meta.url);
await mkdir(threeOut,{recursive:true});
for(const f of ['build/three.module.js','build/three.core.js','LICENSE'])await copyFile(new URL(f,three),new URL(f.split('/').pop(),threeOut));
/** Robotics Lab: pinned Blockly served from our own origin. */
const blockly=new URL('../node_modules/blockly/',import.meta.url),blocklyOut=new URL('../public/vendor/blockly/',import.meta.url);
await mkdir(blocklyOut,{recursive:true});
for(const f of ['blockly_compressed.js','msg/en.js'])await copyFile(new URL(f,blockly),new URL(f.split('/').pop(),blocklyOut));
await cp(new URL('media/',blockly),new URL('media/',blocklyOut),{recursive:true});
/** Robotics Lab: pinned Rapier physics served from our own origin. */
const rapierOut=new URL('../public/vendor/rapier/',import.meta.url);
await mkdir(rapierOut,{recursive:true});
await copyFile(new URL('../node_modules/@dimforge/rapier3d-compat/rapier.mjs',import.meta.url),new URL('rapier.mjs',rapierOut));
// Use the same pinned Three.js instance in the planar mirror and the studio.
const reflector = await readFile(new URL('examples/jsm/objects/Reflector.js',three),'utf8');
await writeFile(new URL('Reflector.js',threeOut),reflector.replace("from 'three';","from './three.module.js';"));
