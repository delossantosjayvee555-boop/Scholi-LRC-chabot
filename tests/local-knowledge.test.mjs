import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx=vm.createContext({window:{},document:{getElementById:()=>null}});
for(const file of ['scholi-offline-lessons.js','scholi-local-knowledge.js','scholi-offline.js'])vm.runInContext(readFileSync(new URL('../public/'+file,import.meta.url),'utf8'),ctx);
const {ScholiLocalKnowledge,ScholiOffline,SCHOLI_OFFLINE_LESSONS}=ctx.window;
test('index resolves all unambiguous titles and preserves citations',()=>{
 const index=ScholiLocalKnowledge.createIndex(SCHOLI_OFFLINE_LESSONS);
 assert.equal(index.size,SCHOLI_OFFLINE_LESSONS.length);
 assert.equal(index.exact('PHOTOSYNTHESIS!').id,'photosynthesis');
 assert.match(ScholiOffline.answer('What is photosynthesis?').references[0].url,/openstax/);
});
test('related retrieval is not presented as evidence or a direct answer',()=>{
 const index=ScholiLocalKnowledge.createIndex(SCHOLI_OFFLINE_LESSONS);
 assert.equal(index.related('chlorophyll sunlight')[0].id,'photosynthesis');
 const result=ScholiOffline.answer('chlorophyll sunlight');
 assert.equal(result.references.length,0);
 assert.match(result.chips[0].label,/Related lesson: Photosynthesis/);
 assert.equal(ScholiOffline.answer('photosynthesis and unrelated secret question').chips.length,0);
 assert.equal(index.related('the and of').length,0);
});
test('ambiguous aliases and untrusted source URLs do not produce exact hits',()=>{
 const lesson={id:'a',title:'A',aliases:['shared'],text:'example',source:{reference:'Example',url:'https://example.org'}};
 const index=ScholiLocalKnowledge.createIndex([lesson,{...lesson,id:'b'},{...lesson,id:'c',source:{reference:'bad',url:'javascript:bad'}}]);
 assert.equal(index.size,2);assert.equal(index.exact('shared'),null);
});
