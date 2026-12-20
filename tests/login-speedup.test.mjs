import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {account,guardChat} from '../lib/chat-access.mjs';

const email='reader@example.org', password='correct-password-123';
const read=n=>readFileSync(new URL('../public/'+n,import.meta.url),'utf8');
const req=(body,cookie='')=>new Request('https://example.test/api/chat/account',{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie},...(body?{body:JSON.stringify(body)}:{})});
function storage(t,{integrated=false,suspend=false,quotaReached=false}={}){
 const old=process.env;
 process.env={...old,SCHOLI_PHASE9_PLATFORM:integrated?'on':'off',SCHOLI_CHAT_PASSWORD_AUTH:'on',UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture',SCHOLI_PLATFORM_ORIGIN:'https://platform.test'};
 t.after(()=>process.env=old);
 const data=new Map(), actions=[], commands=[];
 let authenticated=false;
 const today=new Date(Date.now()+28800000).toISOString().slice(0,10);
 t.mock.method(globalThis,'fetch',async(url,o)=>{
   if(url==='https://platform.test/api/platform'){
     const b=JSON.parse(o.body);actions.push(b.action);
     if(b.action==='loginChatPassword'){authenticated=true;return Response.json({ok:true,token:'personal_'+'e'.repeat(64)});}
     if(b.action==='chatEntitlement')return Response.json({ok:true,entitlement:{plan:'campus',label:'Campus',dailyLimit:150,features:['chat','deep_research'],tenant:'demo-school'}});
     if(b.action==='logout')return Response.json({ok:true});
     throw Error(b.action);
   }
   assert.equal(url,'https://redis.invalid/multi-exec');
   return Response.json(JSON.parse(o.body).map(([c,k,...a])=>{
     commands.push(c);let result=1;
     if(c==='HMGET'){
       assert.equal(authenticated,true,'suspension must be checked after verification');
       result=a.map(x=>x==='disabled'?(suspend?'1':'0'):x==='limit'?'25':x==='day'?today:x==='today'?'4':null);
     }
     if(c==='SET')data.set(k,a[0]);
     if(c==='GET')result=data.get(k)??null;
     if(c==='TTL')result=3600;
     if(c==='EVAL')result=quotaReached?-1:1;
     if(c==='DEL')data.delete(k);
     return {result};
   }));
 });
 return {actions,commands,data};
}
test('legacy verified sign-in returns complete current allowance in one response',async t=>{
 const f=storage(t);
 const res=await account(req({action:'loginPassword',email,password}));assert.equal(res.status,200);
 const j=await res.json();assert.equal(j.email,email);assert.equal(j.limit,25);assert.equal(j.used,4);assert.equal(j.ttl,3600);assert.equal(j.plan,'free');assert.equal(j.phase9,false);assert.ok(Array.isArray(j.features));
 assert.match(res.headers.get('set-cookie'),/__Host-scholi-chat=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax/);
 assert.deepEqual(f.actions,['loginChatPassword','logout']);
 assert.equal(f.commands.filter(x=>x==='HMGET').length,1);
 assert.deepEqual(await (await account(req(null,res.headers.get('set-cookie').split(';')[0]))).json(),j);
});
test('integrated sign-in returns live verified plan without discarding the platform session',async t=>{
 const f=storage(t,{integrated:true});
 const res=await account(req({action:'loginPassword',email,password}));assert.equal(res.status,200);
 const j=await res.json();assert.equal(j.plan,'campus');assert.equal(j.tenant,'demo-school');assert.equal(j.limit,25);assert.equal(j.used,4);assert.equal(j.phase9,true);assert.ok(j.features.includes('deep_research'));
 assert.deepEqual(f.actions,['loginChatPassword','chatEntitlement']);
 assert.ok([...f.data.keys()].some(k=>k.endsWith(':platform')));
 assert.deepEqual(await (await account(req(null,res.headers.get('set-cookie').split(';')[0]))).json(),j);
});
test('a suspension applied during verification is honored before issuing any session',async t=>{
 const f=storage(t,{integrated:true,suspend:true});
 const res=await account(req({action:'loginPassword',email,password}));
 assert.equal(res.status,403);assert.equal(res.headers.get('set-cookie'),null);
 assert.equal(f.data.size,0);assert.ok(f.actions.includes('logout'));
});
test('early gate preserves all existing registration, invitation, owner and plan controls',()=>{
 const h=read('index.html'), css=read('scholi-chat-focus.css');
 for(const id of ['chatGate','chatOrbStage','chatPassword','chatConfirmPassword','chatSchool','chatInvite','chatPlan','chatUpgrade','chatReport','staffDesk','chatRetry']){
   assert.equal(h.split('id="'+id+'"').length,2,id);
 }
 assert.ok(h.indexOf('window.scholiProbe = fetch')<h.indexOf('<header>'));
 assert.match(h,/interactive-widget=resizes-content/);
 assert.doesNotMatch(h,/id="chatAllowance"|id="chatMeter"/);
 assert.doesNotMatch(read('chat-access.js'),/chatAllowance|chatMeter/);
 assert.match(h,/id="chatUsage" hidden/);
 assert.match(h,/id="chatExit"/);
 assert.match(h,/scholi-chat-focus\.css/);
 assert.match(h,/src="\/glass-break\.js"/);
 assert.doesNotMatch(css,/(?:#staffDesk|#scholi-read-launch|\.sv-open|header|nav\.desk-access)[^}]*display\s*:\s*none/);
});
function frontend({legacyResponse=false}={}){
 const els=new Map(),calls=[],timers=[];
 function el(id){
  if(!els.has(id)){
   const classes=new Set();
   els.set(id,{hidden:false,disabled:false,value:'',checked:true,open:id==='chatGate',dataset:{},firstElementChild:{style:{}},
    classList:{add:v=>classes.add(v),remove:v=>classes.delete(v),toggle:(v,on)=>on?classes.add(v):classes.delete(v)},
    getBoundingClientRect:()=>({left:0,top:0,width:40,height:30}),setAttribute(){},removeAttribute(){},toggleAttribute(){},
    setCustomValidity(){},reportValidity:()=>true,focus(){},reset(){},close(){this.open=false},showModal(){this.open=true},querySelector:()=>({textContent:''})});
  }
  return els.get(id);
 }
 const state={email,ttl:3600,owner:false,limit:30,used:2,plan:'free',planLabel:'Free',features:['chat'],tenant:null,expired:false,phase9:true};
 const rootClasses=new Set(['chat-locked']);
 let broken=0;
 const window={scholiOwnerView:false,scholiProbe:Promise.resolve({email:null,passwordAuth:true,schoolAccess:true}),addEventListener(){},dispatchEvent(){},scholiGlassBreak(){broken++}};
 const location={search:'',hash:'',pathname:'/',href:'https://example.test/',origin:'https://example.test',replace(){},reload(){}};
 vm.runInNewContext(read('chat-access.js'),{
   document:{getElementById:el,documentElement:{classList:{remove:v=>rootClasses.delete(v)}},addEventListener(){}},
   window,location,history:{replaceState(){}},sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},localStorage:{setItem(){}},
   URL,URLSearchParams,CustomEvent:class{},AbortSignal,
   matchMedia:()=>({matches:false}),fetch:async(_url,o)=>{
     calls.push(o.method??'GET');return Response.json(o.method==='POST'&&legacyResponse?{email,owner:false}:state);
   },
   setTimeout:(cb,ms)=>{timers.push({cb,ms});return timers.length;},clearTimeout(){},alert(){}
 });
 return {el,window,calls,timers,rootClasses,broken:()=>broken};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('browser consumes the early probe and uses complete sign-in response without a second request',async()=>{
 const f=frontend();await flush();
 assert.equal(f.el('chatSubmit').textContent,'Sign in');assert.equal(f.calls.length,0);
 f.el('chatEmail').value=email;f.el('chatPassword').value=password;
 f.el('chatLogin').onsubmit({preventDefault(){}});await flush();await flush();
 assert.deepEqual(f.calls,['POST']);
 assert.equal(f.el('chatGate').open,true);
 assert.ok(f.rootClasses.has('chat-locked'),'keep the chat locked during the exit animation');
 f.timers.find(x=>x.ms===180).cb();
 assert.equal(f.el('chatGate').open,false);assert.equal(f.el('chatBar').hidden,false);
 assert.equal(f.rootClasses.has('chat-locked'),false);assert.equal(f.broken(),1);
 assert.equal(f.el('chatPlan').textContent,'Free');
 assert.equal(f.el('chatUsage').hidden,true);
 assert.equal(f.window.scholiAccess.plan,'free');
});
test('older API responses still fall back safely to the authenticated session check',async()=>{
 const f=frontend({legacyResponse:true});await flush();f.el('chatEmail').value=email;f.el('chatPassword').value=password;
 f.el('chatLogin').onsubmit({preventDefault(){}});await flush();await flush();
 assert.deepEqual(f.calls,['POST','GET']);assert.ok(f.timers.some(x=>x.ms===180));
});

test('daily limits still silently enforce normal requests and return a clear prompt only when reached',async t=>{
 storage(t,{quotaReached:true});
 const res=await account(req({action:'loginPassword',email,password}));assert.equal(res.status,200);
 const cookie=res.headers.get('set-cookie').split(';')[0];
 const denied=await guardChat(req(null,cookie));assert.equal(denied.status,429);
 const j=await denied.json();assert.equal(j.quota,true);assert.match(j.message,/Daily question limit reached/);assert.match(j.message,/midnight in Manila/);
});
