import {createAdminGate} from '../security/admin-gate.mjs';
import {getDoc,setDoc,secureStorage} from '../top/store.mjs';
const gate=createAdminGate({scope:'read-cover-admin'});
const key='scholi:read:cover-permissions:v1';
const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function validateCover(x){
 if(!x||typeof x!=='object')return null;
 const y={};for(const k of ['workId','coverUrl','authorizer','permissionReference','attribution','scope','grantedOn','expiresOn']){if(typeof x[k]!=='string'&&k!=='expiresOn')return null;y[k]=String(x[k]||'').trim();if(y[k].length>1000)return null;}
 if(!/^[a-z0-9-]{2,40}:.{1,200}$/.test(y.workId)||!y.authorizer||!y.permissionReference||!y.attribution||y.scope!=='commercial-cover-display')return null;
 const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 if(!date(y.grantedOn)||y.grantedOn>new Date().toISOString().slice(0,10)||y.expiresOn&&(!date(y.expiresOn)||y.expiresOn<y.grantedOn))return null;
 try{const u=new URL(y.coverUrl);if(u.protocol!=='https:'||u.username||u.password)return null;y.coverUrl=u.href;}catch{return null;}
 return y;
}
export async function coverAdmin(r){
 try{
 if(r.method==='GET'){if(!secureStorage())return reply({version:1,covers:[]});const raw=await getDoc(key);return reply({version:1,covers:(raw?JSON.parse(raw):[]).map(({permissionReference,...x})=>({...x,permissionReference:'recorded'}))});}
 if(r.method!=='POST')return reply({error:'Use GET or POST'},405);
 const auth=await gate({headers:Object.fromEntries(r.headers)},process.env.ADMIN_PIN||'');if(!auth.ok)return reply({error:auth.error},auth.status);
 if(!secureStorage())return reply({error:'Persistent Redis storage required'},503);
 const text=await r.text();if(text.length>250000)return reply({error:'Request too large'},413);
 let body;try{body=JSON.parse(text);}catch{return reply({error:'Invalid JSON'},400);}
 if(body.action==='get'){const raw=await getDoc(key);return reply({ok:true,covers:raw?JSON.parse(raw):[]});}
 if(body.action!=='save'||!Array.isArray(body.covers)||body.covers.length>200)return reply({error:'Invalid action or registry'},400);
 const covers=body.covers.map(validateCover);if(covers.some(x=>!x)||new Set(covers.map(x=>x.workId)).size!==covers.length)return reply({error:'Invalid or duplicate permission record'},400);
 await setDoc(key,JSON.stringify(covers));return reply({ok:true,covers});
 }catch{return reply({error:'Cover registry storage unavailable'},503);}
}
