import {randomBytes,createHash} from 'node:crypto';
import {TYPES,SHAPES,PATTERNS,MATERIALS} from '../../public/robotics/design.mjs';
const axes=['x','y','z','sx','sy','sz','rx','ry','rz'];
export function cleanModel(parts){
 if(!Array.isArray(parts)||!parts.length||parts.length>60)return null;
 const out=[];
 for(const p of parts){
  if(!p||typeof p.type!=='string'||!Object.hasOwn(TYPES,p.type)||!SHAPES.includes(p.shape)||
    !PATTERNS.includes(p.pattern)||!MATERIALS.includes(p.material)||typeof p.color!=='string'||!/^#[a-f0-9]{6}$/i.test(p.color))return null;
  const {type,color,shape,pattern,material}=p,q={type,color,shape,pattern,material};
  for(const k of axes){
   const v=p[k];
   if(!Number.isFinite(v)||(k[0]==='s'?v<.4||v>2.5:Math.abs(v)>(k[0]==='r'?180:3)))return null;
   q[k]=v;
  }
  out.push(q);
 }
 return out;
}
// Atomically claim one of six slots. All room state expires without heartbeats.
export const roomScript=`
local key,rate=KEYS[1],KEYS[2]
local who,op,now=ARGV[1],ARGV[2],tonumber(ARGV[3])
local n=redis.call('INCR',rate)
if n==1 then redis.call('EXPIRE',rate,60) end
if n>650 then return 'slow' end
local auto=ARGV[8]=='auto'
if auto then
 if redis.call('EXISTS',KEYS[3])==0 then return 'signedout' end
 local seat=KEYS[4]
 local current=redis.call('GET',seat)
 if op=='match' then
  if current and string.sub(current,1,#key+1)==key..':' and redis.call('HEXISTS',current,who)==1 then
   key=current
  else
   local pool=key
   key=nil
   for i=1,64 do
    local candidate=pool..':'..i
    if redis.call('HLEN',candidate)<6 then key=candidate; break end
   end
   if not key then return 'full' end
  end
 elseif not current then return 'expired'
 else key=current end
 if op=='leave' then redis.call('DEL',seat)
 else redis.call('SET',seat,key,'EX',25) end
end
local live,used,me={}, {}, nil
for _,id in ipairs(redis.call('HKEYS',key)) do
 local r=cjson.decode(redis.call('HGET',key,id))
 if now-r.t>20000 then redis.call('HDEL',key,id)
 elseif id==who then me=r
 else used[r.slot]=true; table.insert(live,r) end
end
if op=='leave' then redis.call('HDEL',key,who); return '{}' end
if op=='create' and (#live>0 or me) then return 'collision' end
if op~='create' and op~='match' and #live==0 and not me then return 'expired' end
if op=='sync' and not me then return 'expired' end
if op=='sync' and now-me.auth>60000 then return 'renew' end
if not me then
 local slot=1
 while used[slot] do slot=slot+1 end
 if slot>6 then return 'full' end
 me={slot=slot,fresh=true}
end
if op~='sync' then me.auth=now;me.model=ARGV[4];me.rev=ARGV[5] end
me.t=now;me.pose=cjson.decode(ARGV[6])
if auto and me.fresh then
 local starts={0,-3,3,-6,6,-9}
 me.pose[2]=starts[me.slot]
end
me.fresh=nil
me.velocity=cjson.decode(ARGV[9])
redis.call('HSET',key,who,cjson.encode(me));redis.call('EXPIRE',key,25)
local known=cjson.decode(ARGV[7])
for _,r in ipairs(live) do
 if known[tostring(r.slot)]==r.rev then r.model=nil end
 r.age=math.max(0,now-r.t);r.t=nil;r.auth=nil
end
return cjson.encode({slot=me.slot,peers=live})
`;
export async function showcase(b,session,scope,redis,reply,sessionKey){
 const auto=b.auto===true;
 if(auto&&(!sessionKey||!['match','sync','leave'].includes(b.op)||typeof b.pilot!=='string'||!/^[a-f0-9]{32}$/.test(b.pilot)))return reply({error:'Invalid pilot.'},400);
 const op=b.op,code=auto?null:op==='create'?randomBytes(5).toString('hex').toUpperCase():b.code;
 if(!auto&&(!['create','join','sync','leave'].includes(op)||typeof code!=='string'||!/^[A-F0-9]{10}$/.test(code)))return reply({error:'Enter the 10-character room code.'},400);
 const parts=['match','join','create'].includes(op)?cleanModel(b.parts):[];
 const pose=b.pose;
 if(!parts||!Array.isArray(pose)||pose.length!==6||!pose.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=[75,110,4,10,1e7,1e7][i]))return reply({error:'Check your design and position.'},400);
 const known={};
 for(let i=1;i<=6;i++)if(typeof b.known?.[i]==='string')known[i]=b.known[i].slice(0,16);
 const model=JSON.stringify(parts),hash=x=>createHash('sha256').update(x).digest('hex');
 const velocity=b.velocity??[0,0,0,0,0,0];
 if(!Array.isArray(velocity)||velocity.length!==6||!velocity.every(v=>Number.isFinite(v)&&Math.abs(v)<=9))return reply({error:'Invalid speed.'},400);
 const who=auto?hash(session+':'+b.pilot):session;
 const keys=auto?['robot:v2:'+hash(scope||'lookup'),'robot:rate:'+session,sessionKey,'robot:seat:'+who]:
  ['robot:v1:'+hash(scope+':'+code),'robot:rate:'+session];
 const [raw]=await redis(['EVAL',roomScript,keys.length,...keys,who,op,Date.now(),model,hash(model).slice(0,16),JSON.stringify(pose),JSON.stringify(known),auto?'auto':'private',JSON.stringify(velocity)]);
 if(raw==='signedout')return reply({error:'Sign in again.'},401);
 if(auto&&raw==='expired')return reply({renew:true});
 if(raw==='renew')return reply({renew:true});
 const errors={slow:'Too many updates. Try again shortly.',expired:'Room closed or code incorrect. Create or join again.',full:'All six pilot slots are taken.',collision:'Create another room.'};
 if(Object.hasOwn(errors,raw))return reply({error:errors[raw]},409);
 const result=JSON.parse(raw);
 return reply({code,slot:result.slot,peers:Array.isArray(result.peers)?result.peers:[]});
}
