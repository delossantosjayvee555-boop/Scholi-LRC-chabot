import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/scholi-home-retrieval.js';
import '../public/scholi-metadata-library.js';
import '../public/scholi-semantic.js';
const {plan,create}=globalThis.ScholiHomeRetrieval;
const record={id:'doi:10.1234/abc',title:'Reading comprehension',venue:'Education',authors:[],url:'https://doi.org/10.1234/abc',provider:'OpenAlex',savedAt:1};
const engine=create({lesson:q=>q==='photosynthesis'?{reply:'Reviewed lesson',references:[{url:'https://example.org'}],local:true}:null,search:async(mode,q)=>mode==='exact'?{records:globalThis.ScholiMetadataLibrary.search([record],q)}:globalThis.ScholiSemantic.discover([record],q)});
test('explicit lookup uses local semantic records but never treats metadata as evidence',async()=>{
 const p=plan('Find research papers on pag-unawa sa binasa');assert.equal(p.mode,'lookup');
 const r=await engine.localResult(p);assert.equal(r.savedMetadata[0].id,record.id);assert.equal(r.references.length,0);assert.equal(r.local,true);assert.match(r.chips[0].q,/^\/live/);
});
test('freshness, dates, synthesis, catalog and ordinary queries preserve live routing',async()=>{
 for(const q of ['Find latest papers on reading comprehension','Find papers on reading comprehension since 2020','Write an RRL on reading comprehension','Do you have books on reading comprehension?','Explain reading comprehension','Find peer-reviewed papers on reading comprehension'])assert.equal(await engine.localResult(plan(q)),null,q);
 assert.equal(await engine.localResult(plan('/live Find research papers on reading comprehension')),null);
});
test('local only, offline and fallback preserve evidence boundary',async()=>{
 assert.equal((await engine.localResult(plan('/local unknown'))).local,true);
 assert.equal((await engine.localResult(plan('photosynthesis'),{noAI:true})).references.length,1);
 assert.equal(await engine.localResult(plan('photosynthesis'),{noAI:true,language:'filipino'}),null);
 assert.equal((await engine.localResult(plan('reading comprehension'),{online:false})).savedMetadata.length,1);
 assert.equal((await engine.localResult(plan('/live Find papers on reading comprehension'),{fallback:true})).savedMetadata.length,1);
 assert.equal(await engine.localResult(plan('unknown'),{fallback:true}),null);
});
test('homepage scripts and offline allowlist are integrated; local replies do not enter remote chat history',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../public/scholi-offline-sw.js',import.meta.url),'utf8');
 for(const file of ['scholi-metadata-library.js','scholi-semantic.js','scholi-index-client.js','scholi-home-retrieval.js']){assert.ok(html.includes('/'+file));assert.ok(sw.includes('/'+file));}
 assert.match(html,/if\(j.local\)msgs.pop\(\);else msgs.push/);assert.match(html,/Saved scholarly metadata — discovery only/);
});
