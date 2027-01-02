import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {island,shore,coast,constrain} from '../public/robotics/coast.mjs';
import {solveLeg,fieldRig,domain,grille} from '../public/robotics/field-rig.mjs';
import {TEMPLATES,part} from '../public/robotics/design.mjs';
import {startPose,stepPose} from '../public/robotics/inventor.mjs';
import {cleanModel,showcase} from '../lib/robotics/showcase.mjs';
import {account} from '../lib/chat-access.mjs';

test('coastal vehicles can climb and roam well beyond the old course',()=>{
 const p=startPose(false);
 p.yaw=Math.atan2(-19,-33);
 for(let i=0;i<112;i++)stepPose(p,new Set(['forward']),.1,false,'coast');
 assert.ok(coast(p.x,p.z)>10);
 assert.ok(coast(22,0)<0);
 for(const kind of ['land','sea','amphibious','air']){
  const v={x:kind==='land'?14:-15,z:0};constrain(v,kind);
  if(kind==='land')assert.ok(v.x<shore(0));
  else if(kind==='sea')assert.ok(v.x>shore(0));
  else assert.equal(v.x,-15);
 }
 const world=island(T,'low');
 world.update(50,0);world.update(70,0);
 assert.ok(world.terrain.geometry.attributes.position.array.every(Number.isFinite));
 assert.ok(world.water.geometry.parameters.width>=144);world.dispose();
});

test('leg solver reaches its target and handles full extension',()=>{
 for(const [x,y] of [[.3,.7],[-.2,.3],[0,1],[0,2]]){
  const [a,b]=solveLeg(y,x,.5);
  assert.ok(Math.abs(.5*(Math.sin(a)+Math.sin(a+b))-x)<1e-6);
  assert.ok(Math.abs(.5*(Math.cos(a)+Math.cos(a+b))-Math.min(1,y))<1e-6);
 }
 const g=grille(T);
 assert.equal(g.parameters.shapes.holes.length,7);g.dispose();
});
test('shared rigs preserve templates and produce finite transforms',()=>{
 for(const [name,build] of Object.entries(TEMPLATES)){
  const parts=build();if(!parts.length)continue;
  const before=JSON.stringify(parts);
  assert.ok(cleanModel(parts),name);
  const model=fieldRig(T,parts,()=>null,true);
  const p=startPose(domain(parts)==='air');
  for(let i=0;i<6;i++){
   stepPose(p,new Set(['forward']),.12,true,'coast');
   model.update(p,i,.12,false,.05);model.root.updateMatrixWorld();
   model.root.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite)));
  }
  model.dispose();assert.equal(JSON.stringify(parts),before);
 }
 assert.equal(domain(TEMPLATES['Amphibious explorer']()),'amphibious');
 assert.equal(domain(TEMPLATES.Airship()),'air');
 assert.equal(domain(TEMPLATES.Watership()),'sea');
});

test('room accepts only component fields and authenticated sessions',async()=>{
 const p=part('body');
 assert.equal(cleanModel([{...p,name:'private'}])[0].name,undefined);
 for(const bad of [{sx:99},{type:'__proto__'},{x:Infinity},{color:'#fff'}])assert.equal(cleanModel([{...p,...bad}]),null);
 assert.equal(cleanModel(Array(61).fill(p)),null);
 const req=new Request('https://chat.scholinexus.com/api/chat/account',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'robotRoom',op:'create'})});
 assert.equal((await account(req)).status,401);
 assert.equal(await showcase({op:'join',code:'invalid'},'a','test',()=>assert.fail(),(_,status)=>status),400);
});

test('room creation honors the multiplayer entitlement without charging AI points',async t=>{
 const {resolveEntitlement}=await import('../lib/entitlements.mjs');
 const env=process.env;
 process.env={...env,SCHOLI_INDIVIDUAL_PLANS:'on',SCHOLI_CHAT_PASSWORD_AUTH:'on',SCHOLI_PHASE9_PLATFORM:'off',UPSTASH_REDIS_REST_URL:'https://redis.invalid',UPSTASH_REDIS_REST_TOKEN:'fixture'};
 t.after(()=>process.env=env);
 let plan='free',writes=0;
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  const b=JSON.parse(o.body);
  if(b.action==='chatEntitlement')return Response.json({ok:true,entitlement:resolveEntitlement({plan})});
  return Response.json(b.map(c=>{
   if(c[0]==='GET')return {result:c[1].endsWith(':platform')?JSON.stringify({token:'personal_'+'d'.repeat(64)}):'student@example.org'};
   if(c[0]==='EVAL'){
    assert.match(c[3],/^robot:v[12]:/);writes++;
    return {result:'{"slot":1,"peers":[]}'};
   }
   return {result:['0','',null,'0',null,'0']};
  }));
 });
 const call=(op='create')=>account(new Request('https://chat.scholinexus.com/api/chat/account',{method:'POST',headers:{'content-type':'application/json',cookie:'__Host-scholi-chat='+'f'.repeat(64)},body:JSON.stringify({action:'robotRoom',op,auto:op==='match',pilot:'a'.repeat(32),pose:[0,0,0,0,0,0],parts:TEMPLATES.Watership()})}));
 assert.equal((await call()).status,403);
 assert.equal((await call('match')).status,403);
 assert.equal(writes,0);
 plan='individual';
 const r=await call();assert.equal(r.status,200);assert.equal((await r.json()).slot,1);
 assert.equal((await call('match')).status,200);
 assert.equal(writes,2);
});

import {velocity,predict,contact} from '../public/robotics/contact.mjs';
test('swept robot contact stops tunneling, slides, distinguishes altitude and separates coincident pilots',()=>{
 const body={kind:'land',height:1.3,radius:1,mass:2},origin={x:-9,z:0,height:0};
 const old={...origin,z:4},p={...origin,z:-4};
 assert.ok(contact(p,old,body,origin,origin,body,1,2).normalSpeed>0);
 assert.ok(p.z>=2);
 const side={...origin,x:-8,z:1.55};
 contact(side,old,body,origin,origin,body,1,2);
 assert.ok(side.x>-9&&Math.hypot(side.x+9,side.z)>=2);
 assert.equal(contact({...origin,height:4},old,body,origin,origin,body,1,2),null);
 const first={...origin},second={...origin};
 contact(first,origin,body,origin,origin,body,1,2);
 contact(second,origin,body,origin,origin,body,2,1);
 assert.ok(first.x<origin.x&&second.x>origin.x);
});
test('motion prediction wraps angles, limits stalls and ignores teleports',()=>{
 const old=startPose(false),next={...old,yaw:-Math.PI+.1,x:.5};
 const speed=velocity(next,old,.1);
 assert.deepEqual(speed,[5,0,1,0,0,0]);
 const peer={pose:{...old},target:next,velocity:speed,at:0,rig:{kind:'air'}};
 predict(peer,150,.2);
 assert.ok(peer.pose.x>1&&peer.pose.yaw>Math.PI);
 predict(peer,10000,.2);
 assert.ok(peer.pose.x<=2.1);
 assert.equal(velocity({...next,x:50},old,.1)[0],0);
});
