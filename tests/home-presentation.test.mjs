import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {classroomDiagram} from '../lib/pipeline/classroom.mjs';
const ctx=vm.createContext({window:{},document:{getElementById:()=>null},URL});
for(const f of ['scholi-offline-lessons.js','scholi-offline-diagrams.js','scholi-local-knowledge.js','scholi-offline.js','scholi-presentation-core.js','scholi-home-presentation.js','scholi-home-retrieval.js'])vm.runInContext(readFileSync(new URL('../public/'+f,import.meta.url),'utf8'),ctx);
const {ScholiOffline,ScholiHomePresentation,ScholiHomeRetrieval}=ctx.window;
test('original diagrams are byte-identical to existing server illustrations, no AI or network',()=>{
 const q='Explain photosynthesis with a summary table and diagram';
 const r=ScholiHomePresentation.enrich(q,ScholiOffline.answer(q));
 assert.equal(r.lessonId,'photosynthesis');assert.equal(r.classroomDiagram.image_data,classroomDiagram('photosynthesis').image_data);
 assert.equal(r.presentation.kind,'diagram');assert.match(r.reply,/Summary table/);assert.ok(r.references.length);
 assert.equal(ScholiOffline.answer('photosynthesis and unrelated secret question').references.length,0);
});
test('local supplied-data charts preserve values and reject mixed units',async()=>{
 const engine=ScholiHomeRetrieval.create({lesson:ScholiOffline.answer,search:()=>{throw Error('must not search');}});
 const r=await engine.localResult(ScholiHomeRetrieval.plan('Make a line chart: Monday: 3, Tuesday: -2'),{online:false});
 assert.equal(r.presentation.chartType,'line');assert.equal(r.presentation.rows[1].value,-2);
 assert.equal(ScholiHomePresentation.supplied('chart: A: 2 kg, B: 4 cm'),null);
});
test('metadata relationships are marked as vocabulary, never evidence',()=>{
 const r=ScholiHomePresentation.enrich('concept map',{local:true,reply:'results',references:[],savedMetadata:[{id:'1'}],conceptRelationships:[{from:'Education',to:'Teaching',type:'Related practice'}]});
 assert.match(r.presentation.notice,/not empirical/);assert.equal(r.references.length,0);
});
test('homepage Teams entry, local renderer and offline scripts remain present',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8'),sw=readFileSync(new URL('../public/scholi-offline-sw.js',import.meta.url),'utf8');
 assert.match(html,/href="https:\/\/teams.microsoft.com\//);assert.match(html,/ScholiVisuals.attachLocal/);
 for(const f of ['scholi-offline-diagrams.js','scholi-presentation-core.js','scholi-home-presentation.js']){assert.ok(html.includes('/'+f));assert.ok(sw.includes('/'+f));}
});
test('Teams and copy controls survive an optional chart rendering failure',async()=>{
 const el=()=>({children:[],append(...items){this.children.push(...items)},querySelector(){return null},setAttribute(){}});
 const opened=[],copied=[];
 const c=vm.createContext({document:{createElement:el,createElementNS(){throw Error('SVG unavailable')}},navigator:{clipboard:{writeText:async t=>copied.push(t)}},open:(...args)=>opened.push(args)});
 vm.runInContext(readFileSync(new URL('../public/scholi-response.js',import.meta.url),'utf8'),c);
 const bub=el();
 c.ScholiResponse.attach({querySelector:()=>bub},{reply:'Lesson',presentation:{kind:'chart',chartType:'line',title:'Test',rows:[{label:'A',value:1},{label:'B',value:2}]}},()=>{});
 const [copy,teams]=bub.children[0].children;
 assert.equal(copy.textContent,'Copy answer');assert.equal(teams.textContent,'Copy & open Teams');
 await teams.onclick();assert.equal(opened[0][0],'https://teams.microsoft.com/');assert.match(copied[0],/A: 1/);
});
