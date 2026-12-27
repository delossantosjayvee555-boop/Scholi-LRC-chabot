// Local-only warm vendor cache scenario. No user data, public endpoints or provider calls.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {once} from 'node:events';
const paths=['robotics-lab.html',...['lab','hologram','studio','bench','coder','program','sim','portfolio','teacher'].map(name=>'robotics/'+name+'.mjs')];
const files=new Map(await Promise.all(paths.map(async path=>['/'+path,await readFile(new URL('../public/'+path,import.meta.url))])));
const server=createServer((req,res)=>{
  if(!files.has(req.url)) res.writeHead(404);
  res.end(files.get(req.url));
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
const times=[];
let failed=0,requests=0;
const start=performance.now();
try{
  await Promise.all(Array.from({length:500},async()=>{
    const begin=performance.now();
    for(const path of files.keys()){
      requests++;
      try{
        const r=await fetch(base+path,{signal:AbortSignal.timeout(20000)});
        if(!r.ok || (await r.arrayBuffer()).byteLength!==files.get(path).length) failed++;
      }catch{failed++;}
    }
    times.push(Math.round(performance.now()-begin));
  }));
  times.sort((a,b)=>a-b);
  console.log({visitors:times.length,requests,failed,medianMs:times[249],p95Ms:times[474],totalMs:Math.round(performance.now()-start)});
  if(failed) process.exitCode=1;
}finally{server.close();}
