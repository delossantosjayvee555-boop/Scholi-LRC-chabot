// Dev only. Run with PGlite and pgvector in a disposable working directory.
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite-pgvector';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readApproved} from '../lib/knowledge/reference-search.mjs';
import {searchCuratedKnowledge} from '../lib/knowledge/search.mjs';
import {words} from '../lib/references.mjs';
const db=new PGlite({extensions:{vector}});
await db.exec(`create extension vector;
create table dc_records(id int,title text,subject text[],creator text[],year int,source text,identifier text,publisher text,is_approved boolean,type text,relation text);
create table dc_chunks(record_id int,content text,embedding vector(1536));`);
const cases=readFileSync('tests/reference-cases.txt','utf8').trim().split('\n').map(x=>x.split('|'));
// Identical deterministic term vectors in both runs. No simulated semantic similarity.
const dictionary=new Map();
function encode(text){
 const values=Array(1536).fill(0);
 for(const w of words(text)){
  if(!dictionary.has(w))dictionary.set(w,dictionary.size);
  values[dictionary.get(w)]=1;
 }
 return values;
}
await db.exec(readFileSync('sql/reference-reader.sql','utf8'));
async function add(id,title,claim,tenant,approved=true){
 await db.query("insert into dc_records(id,title,subject,creator,year,source,identifier,publisher,is_approved) values($1,$2,'{}','{}',null,$3,'',null,$4)",[id,title,'https://example.edu/'+id,approved]);
 await db.query("insert into dc_chunks values($1,$2,$3)",[id,claim,JSON.stringify(encode(claim))]);
 await db.query("insert into scholi_reference.visibility values ($1,$2)",[String(id),tenant]);
}
for(const [id,[,title,claim,no]] of cases.entries())if(no!=='none')await add(id,title,claim,'alpha');
const scores=[0,0],times=[[],[]];
for(const [question,title,claim,no] of cases){
 const query=words(question+' '+claim).join(' ');
 const vector=encode(query);
 let start=performance.now();
 const old=await searchCuratedKnowledge(query,{},{
  embed:async()=>vector,query:async(sql,params)=>(await db.query(sql,params)).rows});
 times[0].push(performance.now()-start);
 start=performance.now();
 const current=await readApproved(db,'alpha',[...new Set(words(query))].join(' | '),JSON.stringify(vector));
 times[1].push(performance.now()-start);
 if(no!=='none'){
  scores[0]+=Number(old[0]?.title===title);
  scores[1]+=Number(current[0]?.title===title);
 }
}
console.log('Top 1 of 25',scores,'p50 ms',times.map(v=>{v.sort((a,b)=>a-b);return (v[14]+v[15])/2}));
await add(31,'Beta','quasar','beta');
await add(32,'Shared','quasar','*');
await add(33,'Draft','quasar','*',false);
for(const [tenant,expected] of [['beta',['Beta','Shared']],['alpha',['Shared']],['',['Shared']]]){
 const rows=await readApproved(db,tenant,'quasar',null);
 assert.deepEqual(rows.map(x=>x.title).sort(),expected);
}
const hits=await readApproved(db,'alpha','quasar',JSON.stringify(encode(cases[0][2])));
assert.ok(hits.some(x=>x.title==='Penicillin')&&hits.some(x=>x.title==='Shared'));
await db.close();
