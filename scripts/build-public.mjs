import './build-library.mjs';
import './build-offline-lessons.mjs';
/** Package the audited, pinned PDF.js assets on the same origin. No document leaves the browser. */
import {mkdir,copyFile,cp} from 'node:fs/promises';
const base=new URL('../node_modules/pdfjs-dist/',import.meta.url);
const out=new URL('../public/vendor/pdfjs/',import.meta.url);
await mkdir(out,{recursive:true});
for(const [src,dst] of [['build/pdf.min.mjs','pdf.min.mjs'],['build/pdf.worker.min.mjs','pdf.worker.min.mjs'],['LICENSE','LICENSE']])await copyFile(new URL(src,base),new URL(dst,out));
for(const dir of ['cmaps','standard_fonts','wasm'])await cp(new URL(dir+'/',base),new URL(dir+'/',out),{recursive:true});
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
