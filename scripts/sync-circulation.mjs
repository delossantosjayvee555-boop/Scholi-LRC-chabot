// Run on the library computer. Only aggregate totals leave this machine.
import {readFile,stat} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {splitDelimited, parseBorrowTable, maskName, MAX_BOOKS} from '../public/top-core.mjs';

export function totals(csv) {
  const [header,...rows] = splitDelimited(csv);
  if (!rows.length || rows.length >= 19999 || csv.split('"').length % 2 === 0)
    throw Error('Empty, incomplete or oversized export');
  const fields = header.map(h => h.trim().toLowerCase());
  const indices = ['name','grade','section','title'].map(k => fields.indexOf(k));
  if (indices.includes(-1) || fields.length !== 4 ||
      rows.some(row => row.length !== 4 || [0,1,3].some(i => !row[indices[i]].trim())))
    throw Error('Expected name,grade,section,title and one complete row per checkout');
  const {borrowers, books} = parseBorrowTable(csv);
  for (const group of [borrowers,books])
    if (group.reduce((n,r)=>n+r.count,0) !== rows.length) throw Error('Invalid loan data');
  const grades = new Map();
  const leaders = borrowers.filter(b => {
    const n = (grades.get(b.grade) || 0) + 1;
    grades.set(b.grade,n);
    return n <= 10;
  }).map(b => ({...b,name:maskName(b.name)}));
  return {borrowers:leaders, books:books.slice(0,MAX_BOOKS)};
}

async function run() {
  const source = process.env.REPORT_URL || process.argv[2];
  if (!source) throw Error('Supply a local report path or HTTPS URL');
  async function local(path) {
    const info = await stat(path);
    if (Date.now()-info.mtimeMs > 36*3600000) throw Error('Report older than 36 hours');
    return totals(await readFile(path,'utf8'));
  }
  let snapshot;
  if (/^https:/i.test(source)) {
    if (!process.env.REPORT_TOKEN) throw Error('Set REPORT_TOKEN in the protected job environment');
    try {
      const headers = {authorization:'Bearer '+process.env.REPORT_TOKEN};
      const res = await fetch(source,{headers,redirect:'error',signal:AbortSignal.timeout(30000)});
      if (!res.ok) throw Error('Download failed');
      snapshot = totals(await res.text());
    } catch {
      if (!process.env.DESTINY_CSV) throw Error('Report unavailable or invalid');
      console.warn('Using recent local Destiny export');
      snapshot = await local(process.env.DESTINY_CSV);
    }
  } else snapshot = await local(source);
  console.log(snapshot.borrowers.length,'leaders and',snapshot.books.length,'titles');
  if (!process.argv.includes('--sync')) return;
  const pin = process.env.SCHOLI_ADMIN_PIN;
  if (!pin) throw Error('Set SCHOLI_ADMIN_PIN in the protected job environment');
  const r = await fetch('https://scholi-nexus.vercel.app/api/top/admin',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{'content-type':'application/json','x-admin-pin':pin},
    body:JSON.stringify({action:'sync',...snapshot})});
  if (!r.ok) throw Error('Board update failed with HTTP '+r.status);
  const result = await r.json();
  if (!result.ok || !result.updated) throw Error('Update not confirmed');
  console.log('Synced',result.updated);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch(e => {console.error(e.message); process.exitCode=1;});
