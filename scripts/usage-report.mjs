// Run privately with the existing admin token in the operator environment.
import {writeFile} from 'node:fs/promises';
const token=process.env.LIBRARIAN_ADMIN_TOKEN;
if(!token)throw Error('LIBRARIAN_ADMIN_TOKEN required');
const url=new URL('https://chat.scholinexus.com/api/ask?allocation=1');
if(process.argv[2])url.searchParams.set('school',process.argv[2]);
const r=await fetch(url,{headers:{authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(10000)});
if(!r.ok)throw Error('Report unavailable '+r.status);
const d=await r.json();
if(!d.enabled)throw Error('Meter disabled');
const fmt=n=>Number(n).toFixed(2);
const safe=s=>String(s).replace(/[^a-zA-Z0-9.-]/g,'');
const {local,assisted,unknown}=d.chat;
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>School AI usage</title>
<style>body{margin:5% auto;max-width:720px;padding:1rem;font:17px system-ui;color:#163451}table{width:100%;border-collapse:collapse}td,th{padding:.6rem;text-align:right;border-bottom:1px solid #abc}td:first-child,th:first-child{text-align:left}meter{width:100%;height:2rem;accent-color:teal}</style>
<h1>OpenCheap · ${safe(d.month)}</h1>Manila month · ${safe(d.tenant||'deployment')}
<h2>Budget alerts</h2>
${d.notices.map(n=>'<p>'+Number(n.percent)+'% committed · '+new Date(n.time).toISOString()+'</p>').join('')||'No thresholds crossed.'}
<h2>₱${fmt(d.committedPHP)} committed of ₱${fmt(d.limitPHP)}</h2>
<meter value="${fmt(d.committedPHP)}" max="${fmt(d.limitPHP)}"></meter>
<p>${+d.threshold}% threshold reached · ${+d.unsettled} unresolved holds included · ₱${fmt(d.fx)} per USD</p>
<table><tr><th>Model</th><th>Attempts</th><th>Share</th><th>Target</th></tr>
${d.models.map(m=>`<tr><td>${safe(m.model)}</td><td>${+m.count}</td><td>${fmt(100*m.count/(d.attempts||1))}%</td><td>${+m.target}%</td></tr>`).join('')}</table>
<h2>Homepage chat</h2><p>${+local} local · ${+assisted} AI attempted · ${+unknown} unclassified</p>
<p>Local share among classified replies · ${local+assisted?fmt(100*local/(local+assisted))+'%':'No data'} · target 60%</p>`;
await writeFile(`school-usage-${safe(d.tenant||'deployment')}.html`,html,{mode:0o600});
