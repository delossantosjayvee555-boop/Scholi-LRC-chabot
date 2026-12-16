import {readFileSync,writeFileSync} from 'node:fs';
const starter=JSON.parse(readFileSync('public/read-modern-starter.json','utf8')).works;
const directory=JSON.parse(readFileSync('public/read-volume-links.json','utf8')).works;
const urls=new Set([...starter.flatMap(w=>w.links||[]),...Object.values(directory).flat()].map(x=>x.url));
const report=[];
for(const url of urls){const u=new URL(url);if(u.protocol!=='https:'||!['www.viz.com','tapas.io','www.webtoons.com'].includes(u.hostname))continue;try{const r=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(15000),headers:{'user-agent':'SCHOLI-Nexus publisher link validation/1.0'}});report.push({url,status:r.status,reachable:r.ok,finalUrl:r.url});await r.body?.cancel();}catch(e){report.push({url,reachable:false,error:e.name});}await new Promise(r=>setTimeout(r,1000));}
writeFileSync('publisher-link-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
