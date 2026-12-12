// Run on the library computer. Only aggregate totals leave this machine.
import {readFile,stat} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {totals,download} from '../lib/top/report.mjs';
export {totals};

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
      snapshot = await download(source,process.env.REPORT_TOKEN);
    } catch {
      if (!process.env.DESTINY_CSV) throw Error('Report unavailable or invalid');
      console.warn('Using recent local Destiny export');
      snapshot = await local(process.env.DESTINY_CSV);
    }
  } else snapshot = await local(source);
  console.log(snapshot.borrowers.length,'leaders and',snapshot.books.length,'titles');
  if (!process.argv.includes('--sync')) return;
  const pin = process.env.SCHOLI_SYNC_TOKEN;
  if (!pin) throw Error('Set SCHOLI_SYNC_TOKEN in the protected job environment');
  const r = await fetch('https://scholi-nexus.vercel.app/api/top/import',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{'content-type':'application/json',authorization:'Bearer '+pin},
    body:JSON.stringify({action:'sync',...snapshot})});
  if (!r.ok) throw Error('Board update failed with HTTP '+r.status);
  const result = await r.json();
  if (!result.ok || !result.updated) throw Error('Update not confirmed');
  console.log('Synced',result.updated);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run().catch(e => {console.error(e.message); process.exitCode=1;});
