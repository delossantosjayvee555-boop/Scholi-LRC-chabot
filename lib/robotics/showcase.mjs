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
if n>100 then return 'slow' end
local live,used,me={}, {}, nil
for _,id in ipairs(redis.call('HKEYS',key)) do
 local r=cjson.decode(redis.call('HGET',key,id))
 if now-r.t>20000 then redis.call('HDEL',key,id)
 elseif id==who then me=r
 else used[r.slot]=true; table.insert(live,r) end
end
if op=='leave' then redis.call('HDEL',key,who); return '{}' end
if op=='create' and (#live>0 or me) then return 'collision' end
if op~='create' and #live==0 and not me then return 'expired' end
if op=='sync' and not me then return 'expired' end
if op=='sync' and now-me.auth>60000 then return 'renew' end
if not me then
 local slot=1
 while used[slot] do slot=slot+1 end
 if slot>6 then return 'full' end
 me={slot=slot}
end
if op~='sync' then me.auth=now;me.model=ARGV[4];me.rev=ARGV[5] end
me.t=now;me.pose=cjson.decode(ARGV[6])
redis.call('HSET',key,who,cjson.encode(me));redis.call('EXPIRE',key,25)
local known=cjson.decode(ARGV[7])
for _,r in ipairs(live) do
 if known[tostring(r.slot)]==r.rev then r.model=nil end
 r.t=nil;r.auth=nil
end
return cjson.encode({slot=me.slot,peers=live})
`;
export async function showcase(b,session,scope,redis,reply){
 const op=b.op,code=op==='create'?randomBytes(5).toString('hex').toUpperCase():b.code;
 if(!['create','join','sync','leave'].includes(op)||typeof code!=='string'||!/^[A-F0-9]{10}$/.test(code))return reply({error:'Enter the 10-character room code.'},400);
 const parts=['join','create'].includes(op)?cleanModel(b.parts):[];
 const pose=b.pose;
 if(!parts||!Array.isArray(pose)||pose.length!==6||!pose.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=[75,110,4,10,1e7,1e7][i]))return reply({error:'Check your design and position.'},400);
 const known={};
 for(let i=1;i<=6;i++)if(typeof b.known?.[i]==='string')known[i]=b.known[i].slice(0,16);
 const model=JSON.stringify(parts),hash=x=>createHash('sha256').update(x).digest('hex');
 const [raw]=await redis(['EVAL',roomScript,2,'robot:v1:'+hash(scope+':'+code),'robot:rate:'+session,session,op,Date.now(),model,hash(model).slice(0,16),JSON.stringify(pose),JSON.stringify(known)]);
 if(raw==='renew')return reply({renew:true});
 const errors={slow:'Too many updates. Try again shortly.',expired:'Room closed or code incorrect. Create or join again.',full:'All six pilot slots are taken.',collision:'Create another room.'};
 if(Object.hasOwn(errors,raw))return reply({error:errors[raw]},409);
 const result=JSON.parse(raw);
 return reply({code,slot:result.slot,peers:Array.isArray(result.peers)?result.peers:[]});
}
