import test from 'node:test';
import assert from 'node:assert/strict';
import {createDistributedCache} from '../lib/research/distributed-cache.mjs';
import {createPublicCache} from '../lib/research/public-cache.mjs';
import {createProviderRunner} from '../lib/research/provider-resilience.mjs';
const env={UPSTASH_REDIS_REST_URL:'https://cache.example.test',UPSTASH_REDIS_REST_TOKEN:'test-only'};
const evidence=()=>({sources:[{title:'A',text:'Text A',url:'https://example.org/a'},{title:'B',text:'Text B',url:'https://example.org/b'}],failed:[]});
function redis(){
 const values=new Map(),calls=[];
 return {values,calls,fetchFn:async(_url,opt)=>{
   const a=JSON.parse(opt.body);calls.push(a);const [cmd,k,v]=a;let result=null;
   if(cmd==='GET')result=values.get(k)??null;
   else if(cmd==='SET'){if(!a.includes('NX')||!values.has(k)){values.set(k,v);result='OK';}}
   else if(cmd==='EVAL'){const key=a[3];if(values.get(key)===a[4]){values.delete(key);result=1;}else result=0;}
   return Response.json({result});
 }};
}
test('two independent instances share only allowlisted retrieval results',async()=>{
 const r=redis(),a=createDistributedCache({env,fetchFn:r.fetchFn}),b=createDistributedCache({env,fetchFn:r.fetchFn});let loads=0;
 const load=async()=>{loads++;await new Promise(r=>setTimeout(r,30));return evidence()};
 const result=await Promise.all([a('public topic',load),b('public topic',load)]);
 assert.equal(loads,1);assert.deepEqual(result[0],result[1]);
 assert.ok([...r.values.keys()].every(k=>k.startsWith('scholi:public-evidence:v2:')&&!k.includes('public topic')));
 const before=r.calls.length;await a(null,load);assert.equal(r.calls.length,before);
});
test('100 requests across ten simulated instances use a single shared retrieval when it finishes within lease wait',async()=>{
 const r=redis();let loads=0;
 const instances=Array.from({length:10},()=>{const local=createPublicCache(),shared=createDistributedCache({env,fetchFn:r.fetchFn});return ()=>local('public topic',()=>shared('public topic',async()=>{loads++;await new Promise(r=>setTimeout(r,25));return evidence()}));});
 await Promise.all(Array.from({length:100},(_,i)=>instances[i%10]()));
 assert.equal(loads,1);
});
test('Redis outage is fail-open for public retrieval, and partial results are not stored',async()=>{
 let calls=0;const offline=createDistributedCache({env,fetchFn:async()=>{calls++;throw Error('outage')}});
 assert.deepEqual(await offline('public',evidence),evidence());assert.deepEqual(await offline('public',evidence),evidence());assert.equal(calls,1);
 const r=redis(),cache=createDistributedCache({env,fetchFn:r.fetchFn});await cache('public',()=>({...evidence(),failed:['ERIC']}));assert.equal(r.values.size,0);
});
test('provider circuit opens after 3 failures and recovers through a probe',async()=>{
 let now=0,calls=0;const run=createProviderRunner({clock:()=>now,cooldown:100});
 const bad=()=>{calls++;throw Error('down')};
 for(let i=0;i<3;i++)assert.equal((await run('ERIC',bad,50)).failed,'ERIC');
 assert.equal((await run('ERIC',bad,50)).failed,'ERIC');assert.equal(calls,3);
 assert.deepEqual(await run('DOAJ',()=>[],50),{values:[],failed:null});
 now=101;assert.deepEqual(await run('ERIC',()=>['recovered'],50),{values:['recovered'],failed:null});
});
test('slow providers time out by name, while healthy providers return',async()=>{
 const run=createProviderRunner();
 const results=await Promise.all([run('slow',()=>new Promise(()=>{}),20),run('healthy',()=>['record'],20)]);
 assert.deepEqual(results,[{values:[],failed:'slow'},{values:['record'],failed:null}]);
});
