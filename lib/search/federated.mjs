/* Federated academic search. Provider request shapes follow each service's public documentation; NONE has been exercised against the live
   service from the build sandbox (run /api/search/stream?diagnostics=1 after deployment). Each provider is fenced by a deadline, a circuit
   breaker, bounded retries with backoff, and guardedFetch (HTTPS + host allowlist + redirect re-validation). Paywalls are never bypassed:
   only links the provider itself marks open access are returned as full-text candidates. */
import { guardedFetch } from '../security/safe-url.mjs';
import { invertedToText } from '../references.mjs';
const UA = 'ScholiNexus/1.0 (school library; mailto:' + (process.env.OPENALEX_MAILTO || 'library@example.invalid') + ')';
const plain = (v, n = 2400) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const https = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username ? x.href : ''; } catch { return ''; } };
const doiOf = (d) => String(d || '').toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '').trim();
const authorsOf = (list) => (list || []).map((n) => { const s = plain(n, 120); if (!s) return null; if (s.includes(',')) { const [f, g] = s.split(','); return { family: f.trim(), given: (g || '').trim() }; } const p = s.split(' '); return p.length > 1 ? { family: p.at(-1), given: p.slice(0, -1).join(' ') } : { name: s }; }).filter(Boolean).slice(0, 20);
const PH_RX = /philippin|filipin|manila|quezon city|cebu|davao|mindanao|luzon|visayas/i;
const base = (p) => ({ provider: p, type: 'article', authors: [], year: null, doi: '', url: '', abstract: '', isOpenAccess: false, oaUrl: '', fullTextUrl: '', venue: '', license: '', phRelated: false, phInstitution: false, retracted: false });

const PROVIDERS = {
  openalex: { host: 'api.openalex.org', label: 'OpenAlex',
    url: (q, f) => { const u = new URL('https://api.openalex.org/works'); u.searchParams.set('search', q); u.searchParams.set('per-page', '15'); const fl = ['is_retracted:false']; if (f.yearFrom) fl.push('from_publication_date:' + f.yearFrom + '-01-01'); if (f.yearTo) fl.push('to_publication_date:' + f.yearTo + '-12-31'); if (f.openAccess) fl.push('is_oa:true'); if (f.country === 'PH') fl.push('institutions.country_code:PH'); u.searchParams.set('filter', fl.join(',')); u.searchParams.set('select', 'id,title,publication_year,authorships,primary_location,best_oa_location,doi,type,abstract_inverted_index,open_access,is_retracted,primary_topic'); if (process.env.OPENALEX_API_KEY) u.searchParams.set('api_key', process.env.OPENALEX_API_KEY); else if (process.env.OPENALEX_MAILTO) u.searchParams.set('mailto', process.env.OPENALEX_MAILTO); return u; },
    parse: (j) => (j.results || []).map((w) => { const phi = (w.authorships || []).some((a) => (a.institutions || []).some((i) => i.country_code === 'PH')); const abs = invertedToText(w.abstract_inverted_index); return { ...base('OpenAlex'), title: plain(w.title, 400), authors: authorsOf((w.authorships || []).map((a) => a.author?.display_name)), year: w.publication_year || null, doi: doiOf(w.doi), url: https(w.doi) || https(w.id), abstract: plain(abs), venue: plain(w.primary_location?.source?.display_name, 200), type: w.type === 'article' ? 'article' : w.type || 'other', isOpenAccess: !!w.open_access?.is_oa, oaUrl: https(w.best_oa_location?.landing_page_url), fullTextUrl: https(w.best_oa_location?.pdf_url), license: w.best_oa_location?.license || '', phInstitution: phi, phRelated: phi || PH_RX.test(`${w.title} ${abs}`), retracted: !!w.is_retracted, discipline: w.primary_topic?.field?.display_name || '', institutions: (w.authorships || []).flatMap((a) => (a.institutions || []).map((i) => i.display_name)).filter(Boolean).slice(0, 6), countries: [...new Set((w.authorships || []).flatMap((a) => (a.institutions || []).map((i) => i.country_code)).filter(Boolean))] }; }) },
  crossref: { host: 'api.crossref.org', label: 'Crossref',
    url: (q, f) => { const u = new URL('https://api.crossref.org/works'); u.searchParams.set('query.bibliographic', q); u.searchParams.set('rows', '12'); const fl = ['type:journal-article']; if (f.yearFrom) fl.push('from-pub-date:' + f.yearFrom + '-01-01'); if (f.yearTo) fl.push('until-pub-date:' + f.yearTo + '-12-31'); u.searchParams.set('filter', fl.join(',')); u.searchParams.set('select', 'DOI,title,author,issued,container-title,abstract,URL,type,license,update-to,subtype'); return u; },
    parse: (j) => (j.message?.items || []).map((x) => ({ ...base('Crossref'), title: plain((x.title || [])[0], 400), authors: (x.author || []).map((a) => (a.family ? { family: plain(a.family, 80), given: plain(a.given, 80) } : a.name ? { name: plain(a.name, 120) } : null)).filter(Boolean).slice(0, 20), year: x.issued?.['date-parts']?.[0]?.[0] || null, doi: doiOf(x.DOI), url: https(x.URL), abstract: plain(x.abstract), venue: plain((x['container-title'] || [])[0], 200), retracted: (x['update-to'] || []).some((u) => /retract/i.test(u.type || '')) })) },
  europepmc: { host: 'ebi.ac.uk', label: 'Europe PMC',
    url: (q, f) => { const u = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search'); const parts = [q]; if (f.yearFrom || f.yearTo) parts.push(`PUB_YEAR:[${f.yearFrom || 1900} TO ${f.yearTo || 2100}]`); if (f.openAccess) parts.push('OPEN_ACCESS:y'); u.searchParams.set('query', parts.join(' AND ')); u.searchParams.set('format', 'json'); u.searchParams.set('resultType', 'core'); u.searchParams.set('pageSize', '12'); return u; },
    parse: (j) => (j.resultList?.result || []).map((r) => ({ ...base('Europe PMC'), title: plain(r.title, 400), authors: authorsOf(String(r.authorString || '').replace(/\.$/, '').split(/,\s(?=[A-Z])/).map((n) => { const m = /^(.+?)\s([A-Z]{1,3})$/.exec(n.trim()); return m ? m[1] + ', ' + m[2] : n; })), year: Number(r.pubYear) || null, doi: doiOf(r.doi), url: r.doi ? 'https://doi.org/' + doiOf(r.doi) : r.pmid ? 'https://europepmc.org/article/MED/' + r.pmid : '', abstract: plain(r.abstractText), venue: plain(r.journalTitle, 200), isOpenAccess: r.isOpenAccess === 'Y', oaUrl: r.isOpenAccess === 'Y' && r.pmcid ? 'https://europepmc.org/article/PMC/' + r.pmcid : '', discipline: 'Health and life sciences' })) },
  semanticscholar: { host: 'api.semanticscholar.org', label: 'Semantic Scholar', needsKey: 'SEMANTIC_SCHOLAR_API_KEY', approval:'SCHOLI_SEMANTIC_SCHOLAR_APPROVED',
    url: (q, f) => { const u = new URL('https://api.semanticscholar.org/graph/v1/paper/search'); u.searchParams.set('query', q); u.searchParams.set('limit', '12'); u.searchParams.set('fields', 'title,year,authors,externalIds,abstract,openAccessPdf,venue,publicationTypes,isOpenAccess'); if (f.yearFrom || f.yearTo) u.searchParams.set('year', `${f.yearFrom || ''}-${f.yearTo || ''}`); if (f.openAccess) u.searchParams.set('openAccessPdf', ''); return u; },
    headers: (env=process.env) => (env.SEMANTIC_SCHOLAR_API_KEY ? { 'x-api-key': env.SEMANTIC_SCHOLAR_API_KEY } : {}),
    parse: (j) => (j.data || []).map((p) => ({ ...base('Semantic Scholar'), title: plain(p.title, 400), authors: authorsOf((p.authors || []).map((a) => a.name)), year: p.year || null, doi: doiOf(p.externalIds?.DOI), url: p.externalIds?.DOI ? 'https://doi.org/' + doiOf(p.externalIds.DOI) : '', abstract: plain(p.abstract), venue: plain(p.venue, 200), type: (p.publicationTypes || []).includes('Review') ? 'review' : 'article', isOpenAccess: !!p.isOpenAccess, fullTextUrl: https(p.openAccessPdf?.url) })) },
  doaj: { host: 'doaj.org', label: 'DOAJ',
    url: (q, f) => { const u = new URL('https://doaj.org/api/search/articles/' + encodeURIComponent(f.country === 'PH' ? `${q} AND bibjson.journal.country:PH` : q)); u.searchParams.set('pageSize', '12'); return u; },
    parse: (j) => (j.results || []).map((r) => { const b = r.bibjson || {}, doi = doiOf((b.identifier || []).find((i) => i.type === 'doi')?.id); const link = (b.link || []).find((l) => l.type === 'fulltext')?.url; return { ...base('DOAJ'), title: plain(b.title, 400), authors: authorsOf((b.author || []).map((a) => a.name)), year: Number(b.year) || null, doi, url: https(link) || (doi ? 'https://doi.org/' + doi : ''), abstract: plain(b.abstract), venue: plain(b.journal?.title, 200), isOpenAccess: true, oaUrl: https(link), phRelated: b.journal?.country === 'PH' || PH_RX.test(b.title + ' ' + (b.abstract || '')), phInstitution: b.journal?.country === 'PH', license: (b.journal?.license || [])[0]?.type || '' }; }) },
  pubmed: { host: 'eutils.ncbi.nlm.nih.gov', label: 'PubMed', twoStep: true,
    url: (q, f) => { const u = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi'); u.searchParams.set('db', 'pubmed'); u.searchParams.set('term', q); u.searchParams.set('retmax', '10'); u.searchParams.set('retmode', 'json'); if (f.yearFrom || f.yearTo) { u.searchParams.set('datetype', 'pdat'); u.searchParams.set('mindate', String(f.yearFrom || 1900)); u.searchParams.set('maxdate', String(f.yearTo || 2100)); } return u; },
    next: (j) => { const ids = j.esearchresult?.idlist || []; if (!ids.length) return null; const u = new URL('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi'); u.searchParams.set('db', 'pubmed'); u.searchParams.set('id', ids.join(',')); u.searchParams.set('retmode', 'json'); return u; },
    parse: (j) => Object.values(j.result || {}).filter((x) => x && x.uid).map((x) => { const doi = doiOf((x.articleids || []).find((a) => a.idtype === 'doi')?.value); return { ...base('PubMed'), title: plain(x.title, 400), authors: authorsOf((x.authors || []).map((a) => a.name.replace(/ ([A-Z]{1,3})$/, ', $1'))), year: Number(String(x.pubdate || '').slice(0, 4)) || null, doi, url: 'https://pubmed.ncbi.nlm.nih.gov/' + x.uid + '/', venue: plain(x.fulljournalname, 200), discipline: 'Health and life sciences' }; }) },
  core: { host: 'api.core.ac.uk', label: 'CORE', needsKey: 'CORE_API_KEY', approval:'SCHOLI_CORE_APPROVED',
    url: (q) => { const u = new URL('https://api.core.ac.uk/v3/search/works'); u.searchParams.set('q', q); u.searchParams.set('limit', '10'); return u; },
    headers: (env=process.env) => ({ authorization: 'Bearer ' + env.CORE_API_KEY }),
    parse: (j) => (j.results || []).map((r) => ({ ...base('CORE'), title: plain(r.title, 400), authors: authorsOf((r.authors || []).map((a) => a.name)), year: r.yearPublished || null, doi: doiOf(r.doi), url: https(r.downloadUrl) || (r.doi ? 'https://doi.org/' + doiOf(r.doi) : ''), abstract: plain(r.abstract), isOpenAccess: true, fullTextUrl: https(r.downloadUrl), type: /thesis/i.test(r.documentType || '') ? 'thesis' : 'article' })) },
};
export const PROVIDER_NAMES = Object.keys(PROVIDERS);
/** Providers that can be used right now (key present where one is required). Unavailable ones are reported, not faked. */
function missing(name,env){
  const {needsKey,approval}=PROVIDERS[name];
  if(needsKey&&!env[needsKey])return needsKey;
  if(approval&&env[approval]!=='1')return approval;
  return null;
}
export const availability = (env = process.env) => Object.fromEntries(PROVIDER_NAMES.map(n=>[n,!missing(n,env)]));

const breakers = new Map();
export const breaker = { state: (n, now = Date.now()) => { const b = breakers.get(n); return !b ? 'closed' : b.openUntil > now ? 'open' : b.fails >= 3 ? 'half' : 'closed'; }, fail: (n, now = Date.now()) => { const b = breakers.get(n) || { fails: 0, openUntil: 0 }; b.fails++; if (b.fails >= 3) b.openUntil = now + 30_000 * Math.min(8, 2 ** (b.fails - 3)); breakers.set(n, b); }, ok: (n) => breakers.delete(n), reset: () => breakers.clear() };

const sleep = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(signal.reason || new Error('aborted')); }, { once: true }); });
async function call(name, url, { fetchImpl, signal, timeout, env = process.env, retries = 1 }) {
  const P = PROVIDERS[name];
  url=new URL(url);
  if(name==='pubmed'&&env.NCBI_API_KEY)url.searchParams.set('api_key',env.NCBI_API_KEY);
  if(name==='openalex'&&env.OPENALEX_API_KEY)url.searchParams.set('api_key',env.OPENALEX_API_KEY);
  for (let a = 0; ; a++) {
    const sig = AbortSignal.any([AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]);
    let r; try { r = await guardedFetch(url, { redirect:'error', headers: { 'user-agent': UA, accept: 'application/json', ...(P.headers?.(env) || {}) }, signal: sig }, { fetchImpl }); } catch (e) { if (signal?.aborted) throw e; if (a < retries) { await sleep(250 * 2 ** a, signal); continue; } throw e; }
    if (r.status === 429 || r.status >= 500) { if (a < retries) { const ra = Math.min(2000, (Number(r.headers?.get?.('retry-after')) || 0) * 1000); await sleep(Math.max(ra, 250 * 2 ** a), signal); continue; } throw Object.assign(new Error(`${P.label} returned ${r.status}`), { status: r.status }); }
    if (!r.ok) throw Object.assign(new Error(`${P.label} returned ${r.status}`), { status: r.status });
    return r.json();
  }
}
async function one(name, q, filters, opts) {
  const P = PROVIDERS[name], t0 = Date.now();
  const j1 = await call(name, P.url(q, filters), opts);
  const j = P.twoStep ? (() => { const n = P.next(j1); return n ? call(name, n, opts) : { result: {} }; })() : j1;
  const docs = P.parse(await j).filter((d) => d.title && d.title.length > 3);
  return { docs, ms: Date.now() - t0 };
}
/** Run providers with bounded concurrency. onSource(name, {docs|error, ms}) fires as each finishes so the caller can stream partial results. */
export async function federate(names, query, { filters = {}, fetchImpl, signal, concurrency = 4, deadlineMs = 6500, perProviderMs = 5500, onSource, env = process.env } = {}) {
  const avail = availability(env), skipped = [], jobs = [];
  for (const n of new Set(names)) { if (!Object.hasOwn(PROVIDERS,n)) continue; if (!avail[n]) { skipped.push({ name: n, reason: 'not configured (' + missing(n,env) + ')' }); continue; } if (breaker.state(n) === 'open') { skipped.push({ name: n, reason: 'temporarily paused after repeated failures' }); continue; } jobs.push(n); }
  const dl = AbortSignal.any([AbortSignal.timeout(deadlineMs), ...(signal ? [signal] : [])]);
  const status = {}, docs = [],results=new Map(); let next = 0;
  // Include parsing, retries and both PubMed calls in the same provider budget.
  async function bounded(name){
    const signal=AbortSignal.any([dl,AbortSignal.timeout(perProviderMs)]);
    signal.throwIfAborted();
    let stop;
    const timeout=new Promise((_,reject)=>{
      stop=()=>reject(Error('provider deadline reached'));
      signal.addEventListener('abort',stop,{once:true});
    });
    try{return await Promise.race([one(name,query,filters,{env,fetchImpl,signal,timeout:perProviderMs}),timeout]);}
    finally{signal.removeEventListener('abort',stop);}
  }
  const worker = async () => { while (next < jobs.length && !dl.aborted) { const n = jobs[next++]; try { const r = await bounded(n); breaker.ok(n); status[n] = { ok: true, count: r.docs.length, ms: r.ms }; results.set(n,r.docs); onSource?.(n, { docs: r.docs, ms: r.ms }); } catch (e) { if (!signal?.aborted) breaker.fail(n); status[n] = { ok: false, error: dl.aborted && !signal?.aborted ? 'deadline reached' : 'provider unavailable' }; onSource?.(n, { error: status[n].error }); } } };
  await Promise.all(Array.from({ length: Math.min(Math.max(1,Math.floor(concurrency)||1), jobs.length, 6) }, worker));
  // Deterministic round-robin output regardless of provider latency.
  const groups=jobs.map(n=>results.get(n)||[]);
  for(let i=0;i<Math.max(0,...groups.map(g=>g.length));i++)for(const group of groups)if(group[i])docs.push(group[i]);
  for (const n of jobs) if (!status[n]) status[n] = { ok: false, error: 'deadline reached' };
  return { docs, status, skipped, aborted: !!signal?.aborted, partialFailure: Object.values(status).some((s) => !s.ok) };
}
/** Live check of every provider (used by ?diagnostics=1). */
export async function diagnose({ fetchImpl } = {}) { const out = {}; await Promise.all(PROVIDER_NAMES.map(async (n) => { if (!availability()[n]) { out[n] = { ok: false, error: 'needs ' + missing(n,process.env) }; return; } try { const r = await one(n, 'education', {}, { fetchImpl, timeout: 6000, retries: 0 }); out[n] = { ok: r.docs.length > 0, count: r.docs.length, ms: r.ms }; } catch (e) { out[n] = { ok: false, error: 'provider unavailable' }; } })); return out; }
export const _providers = PROVIDERS;
