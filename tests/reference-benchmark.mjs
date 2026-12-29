// Run in both worktrees. Synthetic library, checker and tutor, no network or provider cost.
import {readFileSync,writeFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {answerQuestion} from '../lib/pipeline/answer.mjs';
import {verifyCitations} from '../lib/references.mjs';
import {createHash} from 'node:crypto';
const post=await import('../lib/post-references.mjs').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND'||!e.message.includes("module '")||!e.message.split("'")[1].endsWith('/post-references.mjs'))throw e});
const script=readFileSync('public/home-evidence.js','utf8');
const cases=readFileSync('tests/reference-cases.txt','utf8').trim().split('\n').map(x=>x.split('|'));
const corpus=cases.map(([,title,claim,no],i)=>({title,id:'S'+(i+1),type:'educational',authors:[],url:'https://example.edu/'+i,text:no==='none'?claim.replace(/ is | wrote /,' is not '):claim}));
const rows=[];
for(const [question,title,claim,no] of cases){
 const calls=[],links=[],retrieved=[];
 const node=()=>({isConnected:true,setAttribute(){},append(){},replaceChildren(){},querySelector(){return null},set href(v){links.push(v)}});
 const window={scholiAccess:{can:()=>true},addEventListener(){}};
 const fetch=async(_,req)=>{
  const {statements}=JSON.parse(req.body);
  // Deliberately permissive checker proposes negated sentences too.
  const match=sources=>statements.flatMap((s,i)=>sources.filter(r=>r.text.replace(' is not ',' is ')===s||r.text.replace(' is not ',' wrote ')===s).map(r=>({source:r.id,n:i+1,quote:r.text})));
  const sources=corpus.filter(r=>statements.some(s=>s.toLowerCase().includes(r.title.toLowerCase())));
  retrieved.push(...sources.map(s=>s.url));
  const data=post?await post.checkAnswer({question,statements},{library:async()=>sources,web:async()=>[],match}):
    {references:sources,citations:verifyCitations(match(sources),statements,sources)};
  return {ok:true,json:async()=>({ok:true,...data})};
 };
 runInNewContext(script,{window,document:{createElement:node,getElementById:node},fetch,URL,AbortSignal});
 const start=performance.now();
 const j=await answerQuestion({text:question},{autoLocal:true,tutorMode:true,generalKnowledge:true,retrieveFn:async()=>({sources:[]}),ai:async(...args)=>{calls.push(args);return claim}});
 const answerMs=performance.now()-start;
 if(j.general&&!j.local&&!j.references?.length)await window.ScholiHomeEvidence.support({querySelector:node},j,question);
 if(j.references?.length){
  const urls=j.references.map(r=>r.url);
  links.push(...urls);retrieved.push(...urls);
 }
 const expected=no==='none'?null:no||corpus.find(r=>r.title===title).url;
 rows.push({question,expected,retrieved,links,answerMs,totalMs:performance.now()-start,input:createHash('sha256').update(JSON.stringify([question,calls,j.reply])).digest('hex'),calls:calls.length});
}
writeFileSync(process.argv[2],JSON.stringify(rows,null,2));
const median=field=>{const v=rows.map(r=>r[field]).sort((a,b)=>a-b);return (v[14]+v[15])/2};
console.log({retrieved:rows.filter(x=>x.retrieved.includes(x.expected)).length,correct:rows.filter(x=>x.links.includes(x.expected)).length,
 citations:rows.flatMap(x=>x.links).length,answerMs:median('answerMs'),totalMs:median('totalMs')});
if(process.argv[3]){
 const before=JSON.parse(readFileSync(process.argv[3]));
 if(before.length!==rows.length||rows.some((r,i)=>r.input!==before[i].input))throw Error('Answer input/output mismatch');
 if(rows.some(r=>r.links.some(l=>l!==r.expected)))throw Error('Incorrect citation');
}
