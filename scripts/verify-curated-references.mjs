#!/usr/bin/env node
/** Live check of every curated reference with a DOI against Crossref (and DataCite for SSRN-style DOIs).
 *  Run from a computer with normal internet:   node scripts/verify-curated-references.mjs
 *  For each DOI it compares year and the first words of the title with what the registry returns, and prints PASS, WARN or FAIL.
 *  Nothing is changed automatically: fix any FAIL by hand in lib/pipeline/method-library.mjs or docs/RRL-SUPPORT.md.
 *  Exit code 1 when any reference FAILs; network problems are reported as NET and do not count as FAIL. */
import { REFS } from '../lib/pipeline/method-library.mjs';
const EXTRA = [
  { id: 'JI2023', doi: '10.1145/3571730', year: 2023, title: 'Survey of hallucination in natural language generation' },
  { id: 'GIL2005', doi: '10.1038/438900a', year: 2005, title: 'Internet encyclopaedias go head to head' },
  { id: 'PIW2018', doi: '10.7717/peerj.4375', year: 2018, title: 'The state of OA: a large-scale analysis of the prevalence and impact of Open Access articles' },
  { id: 'GRA1994', doi: '10.3102/00028312031001104', year: 1994, title: 'Question asking during tutoring' },
  { id: 'MAR2006', doi: '10.1145/1121949.1121979', year: 2006, title: 'Exploratory search: from finding to understanding' },
];
const claimed = (r) => ({ id: r.id, doi: r.doi, year: r.year, title: r.text.replace(/^.*?\(\d{4}\)\.\s*/, '').split(/[.?]\s/)[0] });
const list = [...Object.values(REFS).filter((r) => r.doi).map(claimed), ...EXTRA];
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
let fail = 0, net = 0;
for (const r of list) {
  try {
    const res = await fetch('https://api.crossref.org/works/' + encodeURIComponent(r.doi), { headers: { 'user-agent': 'ScholiReferenceCheck/1.0 (mailto:gslibrary@ssam.edu.ph)' }, signal: AbortSignal.timeout(10000) });
    if (res.status === 404) { console.log(`FAIL  ${r.id.padEnd(8)} ${r.doi}  DOI not found in Crossref (try https://doi.org/${r.doi} or DataCite)`); fail++; continue; }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const m = (await res.json()).message;
    const title = (m.title || [])[0] || '', year = m.issued?.['date-parts']?.[0]?.[0] || m.published?.['date-parts']?.[0]?.[0];
    const a = norm(title).split(' ').slice(0, 5).join(' '), b = norm(r.title).split(' ').slice(0, 5).join(' ');
    const titleOk = a === b || norm(title).includes(b) || norm(r.title).includes(a);
    const yearOk = !year || Math.abs(year - r.year) <= 1;
    const status = titleOk && yearOk ? 'PASS' : titleOk || yearOk ? 'WARN' : 'FAIL';
    if (status === 'FAIL') fail++;
    console.log(`${status}  ${r.id.padEnd(8)} ${r.doi}  registry: "${title.slice(0, 70)}" (${year ?? '?'})${status === 'PASS' ? '' : '  ours: "' + r.title.slice(0, 60) + '" (' + r.year + ')'}`);
  } catch (e) { net++; console.log(`NET   ${r.id.padEnd(8)} ${r.doi}  ${e.message} (could not reach Crossref; nothing concluded)`); }
}
console.log(`\n${list.length} references checked: ${list.length - fail - net} usable, ${fail} FAIL, ${net} unreachable.`);
process.exit(fail ? 1 : 0);
