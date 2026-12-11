#!/usr/bin/env node
/** Live check of the DataCite, Zenodo and Unpaywall adapters. Run it from a computer with normal internet access:
 *      node scripts/check-providers.mjs            (add UNPAYWALL_EMAIL=you@school.edu to include Unpaywall)
 *  It makes a handful of real requests, validates the response shape the adapters expect, and prints PASS or FAIL for each.
 *  Until this passes, keep SCHOLI_EXTRA_PROVIDERS unset in production. */
import { dataciteSearch, zenodoSearch, unpaywallLookup } from '../lib/research/adapters.mjs';
const QUERIES = ['reading comprehension elementary students', 'climate change adaptation coastal communities'];
const problems = (r) => {
  const p = [];
  if (!r.title) p.push('no title'); if (!r.provider) p.push('no provider');
  if (r.url && !r.url.startsWith('https://')) p.push('non-https url'); if (!r.url) p.push('no url');
  if (!(r.text && r.text.length >= 100)) p.push('abstract shorter than 100 chars');
  if (!Array.isArray(r.authors)) p.push('authors not an array'); if (r.year != null && !(r.year >= 1900 && r.year <= 2100)) p.push('bad year');
  return p;
};
let failed = 0, unreachable = 0;
const NET = /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|aborted|timed out/i;
async function check(name, fn) {
  for (const q of QUERIES) {
    const t0 = Date.now();
    try {
      const rows = await fn(q), bad = rows.map(problems).filter((x) => x.length);
      const ok = rows.length > 0 && bad.length === 0; if (!ok) failed++;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(9)} "${q}"  ${rows.length} usable records, ${Date.now() - t0} ms${bad.length ? '  problems: ' + [...new Set(bad.flat())].join('; ') : ''}`);
      if (rows[0]) console.log(`        first: ${rows[0].title.slice(0, 70)} (${rows[0].year ?? 'n.d.'}) doi=${rows[0].doi || '-'}`);
    } catch (e) { const net = NET.test(e.message + (e.cause?.code || '') + e.name); net ? unreachable++ : failed++; console.log(`${net ? 'NET ' : 'FAIL'}  ${name.padEnd(9)} "${q}"  ${e.message}${e.cause?.code ? ' (' + e.cause.code + ')' : ''}${net ? '  <- this computer could not reach the service; nothing can be concluded' : ''}`); }
  }
}
await check('DataCite', (q) => dataciteSearch(q));
await check('Zenodo', (q) => zenodoSearch(q));
if (process.env.UNPAYWALL_EMAIL) {
  const r = await unpaywallLookup('10.1371/journal.pone.0000308');
  const ok = r && typeof r.isOpenAccess === 'boolean'; if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  Unpaywall  known open-access DOI -> ${JSON.stringify(r)}`);
} else console.log('SKIP  Unpaywall  (set UNPAYWALL_EMAIL to test)');
if (unreachable) { console.log(`\n${unreachable} check(s) could not reach the internet service. Run this on a computer with normal internet access (not a restricted sandbox).`); process.exit(3); }
console.log(failed ? `\n${failed} check(s) failed: do NOT enable SCHOLI_EXTRA_PROVIDERS yet; send the output above to be fixed.` : '\nAll checks passed. It is reasonable to set SCHOLI_EXTRA_PROVIDERS=1 on the Preview deployment.');
/* Open-concept crawler (Wikipedia full articles, related pages, Wikibooks, Wikiversity). Added in 4.8.0. */
try {
  const { crawlTopic } = await import('../lib/research/open-concept.mjs');
  const t0 = Date.now(); const r = await crawlTopic('volcano', ['volcano', 'types'], { budgetMs: 8000 });
  const ok = r.records.length > 0 && r.records.every((x) => x.url.startsWith('https://') && x.text.length >= 80);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  crawler   "volcano"  ${r.records.length} pages (${r.records.map((x) => x.provider).join(', ')}), ${Date.now() - t0} ms${r.failed.length ? '  unavailable: ' + r.failed.join(', ') : ''}`);
} catch (e) { console.log('NET   crawler   ' + e.message); }

process.exit(failed ? 1 : 0);
