/** Open-concept retrieval: answer broad, open-ended questions the way a search engine would, from OPEN sources only.
 *
 *  1. `facetQueries` turns a broad subject plus the answer shape into a few focused sub-queries
 *     (types, examples, advantages, history, steps...), so a list or a comparison is not built from one intro paragraph.
 *  2. `crawlTopic` is a small, polite crawler. It never follows arbitrary links. It only
 *       - reads the FULL text of the best-matching open-encyclopedia articles (not just the lead paragraph),
 *       - asks the encyclopedia for related articles ("more like this"), one hop deep,
 *       - optionally reads Wikibooks and Wikiversity, reviewed institutional pages, ERIC and Europe PMC.
 *     Hosts are on the SSRF allowlist (lib/security/safe-url.mjs), every redirect is re-checked, every request has a
 *     timeout, and the number of pages, hops and bytes is capped. Returned records have the same shape as retrieve() sources.
 *
 *  Academic lookup is opt-in for callers that have already classified a public study topic.
 */
import {expandArticle} from './open-passages.mjs';
import { guardedFetch } from '../security/safe-url.mjs';
const UA = 'ScholiOpenConcept/1.0 (St. Scholastica\'s Academy of Marikina GS library; gslibrary@ssam.edu.ph)';
const WIKI = 'https://en.wikipedia.org';
const MAX_CHARS = 24000;
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const wordsOf = (s) => norm(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 2);

/** Sub-queries that widen a broad question. At most 3, never repeating the subject alone. */
export function facetQueries(subject, shape = 'what', { filipino = false } = {}) {
  const s = norm(subject).slice(0, 80);
  if (!s || s.split(' ').length > 8) return [];
  const map = {
    list: [s + ' types', s + ' classification', s + ' categories'],
    examples: [s + ' examples', s + ' applications', s + ' in practice'],
    comparison: [s],
    pros_cons: [s + ' advantages', s + ' disadvantages', s + ' criticism'],
    timeline: ['history of ' + s, s + ' timeline', s + ' origins'],
    steps: [s + ' procedure', s + ' method', s + ' how to'],
    details: [s + ' mechanism', s + ' applications', s + ' history'],
    synthesis: [s + ' research', s + ' effects', s + ' review'],
    opinion: [s + ' debate', s + ' criticism', s + ' advantages'],
    scenario: [s + ' management', s + ' prevention', s + ' policy'],
    why: [s + ' causes', s + ' effects'],
    how: [s + ' mechanism', s + ' process'],
    summary: [s + ' overview'],
    what: [s + ' overview', s + ' types'],
    definition: [s + ' overview'],
    yes_no: [s],
    true_false: [s],
    quantity: [s + ' statistics'],
    who: [s + ' biography'],
    when: [s + ' history'],
    where: [s + ' geography'],
  };
  const list = (map[shape] || [s + ' overview']).filter((q) => q.toLowerCase() !== s.toLowerCase());
  if (filipino) list.push(s + ' Philippines');
  return [...new Set(list)].slice(0, 3);
}

async function json(url, fetchImpl, ms = 6500) {
  const r = await guardedFetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(ms) }, { fetchImpl });
  if (!r.ok) throw new Error('open source returned ' + r.status);
  return r.json();
}

/** Keep the paragraphs that mention the query terms, plus the opening ones, within `max` characters. */
export function pickRelevant(text, terms, max = 6000) {
  const paras = String(text || '').split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 60 && !/^=+.*=+$/.test(p) && !/^(?:see also|references|external links|further reading|notes|bibliography|sources)\b/i.test(p));
  if (!paras.length) return '';
  const want = new Set((terms || []).flatMap(wordsOf));
  const chosen = new Set(); let size = 0;
  const take = (i) => { if (!chosen.has(i) && size < max) { chosen.add(i); size += Math.min(paras[i].length, 1200); } };
  take(0); if (paras.length > 1) take(1);
  paras.map((p, i) => [i, new Set(wordsOf(p).filter((w) => want.has(w))).size]).filter((x) => x[1] >= Math.min(2, Math.max(1, want.size))).sort((a, b) => b[1] - a[1]).forEach(([i]) => take(i));
  return [...chosen].sort((a, b) => a - b).map((i) => paras[i].slice(0, 1200)).join('\n').slice(0, max);
}

const pageUrl = (host, p) => 'https://' + host + '/w/index.php?title=' + encodeURIComponent(p.title.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':').replace(/%2C/g, ',') + '&oldid=' + p.revisions[0].revid;
function record(host, provider, type, p, terms) {
  const rev = p?.revisions?.[0];
  if (!p?.extract || !rev || !p.title || (p.pageprops && 'disambiguation' in p.pageprops)) return null;
  const d = new Date(rev.timestamp);
  const text = pickRelevant(p.extract, terms);
  if (text.length < 80) return null;
  return { type, provider, title: p.title, date: Number.isNaN(+d) ? null : { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, url: pageUrl(host, p), text, deep: true };
}
const FULL = { action: 'query', format: 'json', formatversion: '2', prop: 'extracts|revisions|pageprops', explaintext: '1', exlimit: 'max', exchars: String(MAX_CHARS), rvprop: 'ids|timestamp', ppprop: 'disambiguation' };

/** Full text of the best articles for one query on one open wiki. */
export async function searchFull(host, provider, type, query, terms, { limit = 2, fetchImpl } = {}) {
  const u = new URL('https://' + host + '/w/api.php');
  u.search = new URLSearchParams({ ...FULL, generator: 'search', gsrsearch: norm(query).slice(0, 200), gsrlimit: String(limit), gsrnamespace: '0' });
  const j = await json(u, fetchImpl);
  return (j.query?.pages || []).sort((a, b) => (a.index || 0) - (b.index || 0)).map((p) => record(host, provider, type, p, terms)).filter(Boolean);
}

/** "More like this" neighbours of a known article title (one hop). */
export async function relatedPages(title, terms, { limit = 3, fetchImpl } = {}) {
  const u = new URL(WIKI + '/w/api.php');
  u.search = new URLSearchParams({ ...FULL, exintro: '1', exchars: '4000', generator: 'search', gsrsearch: 'morelike:' + norm(title).slice(0, 200), gsrlimit: String(limit), gsrnamespace: '0' });
  const j = await json(u, fetchImpl);
  return (j.query?.pages || []).sort((a, b) => (a.index || 0) - (b.index || 0)).filter((p) => p.title !== title).map((p) => record('en.wikipedia.org', 'Wikipedia', 'wikipedia', p, terms)).filter(Boolean);
}

/** Bounded crawl. `budgetMs` is a soft deadline: whatever has arrived is returned. */
export async function crawlTopic(subject, terms = [], { maxPages = 6, hops = 1, budgetMs = 5000, textbooks = true, academic = false, fetchImpl, extraQueries = [] } = {}) {
  const started = Date.now();
  const left = () => budgetMs - (Date.now() - started);
  const seen = new Map(); const titles = new Set();
  const failed = [];
  const add = (r) => { if (r && !r.retracted && !seen.has(r.url) && !titles.has(r.provider + '|' + r.title) && seen.size < maxPages) { seen.set(r.url, r); titles.add(r.provider + '|' + r.title); } };
  const safe = async (label, fn) => {
    let timer;
    try {
      return await Promise.race([fn(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('timeout')),Math.max(1,left()));
      })]);
    }catch{failed.push(label);return [];}
    finally{clearTimeout(timer);}
  };
  const queries=[...new Set([norm(subject),...extraQueries].filter(Boolean))].slice(0,4);
  const wiki=Promise.all(queries.map((q,i)=>safe('Wikipedia',()=>searchFull('en.wikipedia.org','Wikipedia','wikipedia',q,terms,{limit:i?1:2,fetchImpl}))));
  const neighbours=wiki.then(([first])=>hops>=1&&first?.length&&left()>800?
    safe('Wikipedia related',()=>relatedPages(first[0].title,terms,{limit:3,fetchImpl})):[]);
  const books=textbooks?['Wikibooks','Wikiversity'].map(name=>safe(name,()=>searchFull('en.'+name.toLowerCase()+'.org',name,'educational',subject,terms,{limit:1,fetchImpl}))):[];
  const extra=[];
  if(academic&&queries.length){
    const {institutionalSearch,ericSearch,europePmcSearch}=await import('../references.mjs');
    extra.push(safe('Institutional sources',()=>institutionalSearch(subject,terms,fetchImpl)));
    if(/educat|school|literacy|learn|teach|student|reading|pedagog/i.test(subject))extra.push(safe('ERIC',()=>ericSearch(subject,fetchImpl)));
    extra.push(safe('Europe PMC',async()=>{
      const papers=await europePmcSearch(subject,fetchImpl);
      if(papers[0]?.pmcid&&left()>800){
        const upgraded=await safe('Europe PMC full text',async()=>[await expandArticle(papers[0],terms,fetchImpl)]);
        if(upgraded.length)papers[0]=upgraded[0];
      }
      return papers;
    }));
  }
  const groups=await Promise.all([...extra,wiki.then(rows=>rows.flat()),...books,neighbours]);
  // Reserve first-page space for independent sources before adding more from any one.
  for(let i=0;i<maxPages&&i<6;i++)for(const group of groups)add(group[i]);
  const records = [...seen.values()];
  return { records, failed: [...new Set(failed)], ms: Date.now() - started };
}

/** Replace the short lead text of already-retrieved encyclopedia records with the relevant parts of the full article. */
export async function deepenRecords(records, terms, { max = 2, fetchImpl } = {}) {
  const wiki = records.filter((r) => r.type === 'wikipedia' && !r.deep).slice(0, max);
  const upgraded = new Map();
  await Promise.all(wiki.map(async (r) => {
    try {
      const u = new URL(WIKI + '/w/api.php');
      u.search = new URLSearchParams({ ...FULL, titles: r.title });
      const j = await json(u, fetchImpl);
      const full = record('en.wikipedia.org', 'Wikipedia', 'wikipedia', j.query?.pages?.[0], terms);
      if (full && full.text.length > r.text.length) upgraded.set(r.title, { ...r, text: full.text, url: full.url || r.url, deep: true });
    } catch { /* keep the lead text */ }
  }));
  return records.map((r) => upgraded.get(r.title) || r);
}
