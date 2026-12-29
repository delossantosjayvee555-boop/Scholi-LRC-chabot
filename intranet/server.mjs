// Single school per installation. Caddy handles campus TLS and authentication.
import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const assets=new Set(['offline.html','offline-library.css','offline-library.js','scholi-offline-lessons.js','scholi-local-knowledge.js','scholi-offline.js','scholi-offline-diagrams.js']);
const fields=['title','author','subject','call_number','isbn'];
export function campus({school,file,model,origin,generate=fetch}){
 if(!/^[a-z0-9][a-z0-9-]{1,62}$/.test(school||'')||!file||!origin)throw Error('Set SCHOOL, CATALOG and CAMPUS_ORIGIN');
 let previous,active=false;
 async function snapshot(){
  const info=await stat(file,{bigint:true});
  const key=[info.ino,info.mtimeNs,info.size].join(':');
  if(previous?.key===key)return previous;
  if(!info.isFile()||info.size>16000000n)throw Error();
  const data=JSON.parse(await readFile(file,'utf8'));
  if(data.format!=='scholi-public-v1'||data.school!==school||!Array.isArray(data.books)||data.books.length>50000||
    !/^\d{4}-\d\d-\d\d$/.test(data.date)||!data.books.every(b=>b?.title&&fields.every(k=>typeof b[k]==='string'&&b[k].length<=500)))throw Error();
  const body=JSON.stringify({format:data.format,school,date:data.date,books:data.books.map(b=>Object.fromEntries(fields.map(k=>[k,b[k]])))});
  previous={key,body,tag:'"'+createHash('sha256').update(body).digest('hex')+'"'};
  return previous;
 }
 return http.createServer({requestTimeout:10000},async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const reply=(status,body='',type='application/json')=>{res.writeHead(status,{'Content-Type':type+'; charset=utf-8'});res.end(body)};
  try{
   if(req.headers.host!==new URL(origin).host)return reply(403);
   if(req.method==='GET'){
    if(req.url==='/campus/catalog'){
     const {body,tag}=await snapshot();
     res.setHeader('ETag',tag);
     return req.headers['if-none-match']===tag?reply(304):reply(200,body);
    }
    const name=req.url==='/'?'offline.html':req.url.slice(1);
    if(!assets.has(name))return reply(404);
    let body=await readFile(new URL('../public/'+name,import.meta.url),'utf8');
    if(name==='offline.html')body=body.replace('<html lang="en">','<html lang="en" data-campus>');
    return reply(200,body,name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':'text/html');
   }
   if(req.method!=='POST'||req.url!=='/campus/tutor'||!model)return reply(404);
   if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403);
   if(active)return reply(429);
   let body='';
   req.setEncoding('utf8');
   for await(const chunk of req){body+=chunk.toString();if(body.length>5000)return reply(413)}
   const {text}=JSON.parse(body);
   if(typeof text!=='string'||!text.trim()||text.length>800)return reply(400);
   if(active)return reply(429);
   active=true;
   try{
    const r=await generate('http://127.0.0.1:11434/api/generate',{method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
     headers:{'content-type':'application/json'},body:JSON.stringify({model,prompt:text,system:'Explain as a school tutor. Keep the response suitable for children. Admit uncertainty. Do not invent citations.',stream:false,options:{num_predict:350}})});
    if(!r.ok)throw Error();
    const answer=(await r.json()).response;
    if(typeof answer!=='string'||!answer.trim())throw Error();
    return reply(200,JSON.stringify({answer}));
   }finally{active=false}
  }catch{return reply(503,'{"error":"School service unavailable"}')}
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {SCHOOL:school,CATALOG:file,LOCAL_MODEL:model,CAMPUS_ORIGIN:origin}=process.env;
 campus({school,file,model,origin}).listen(8787,'127.0.0.1',()=>console.log('Campus service ready on loopback port 8787'));
}
