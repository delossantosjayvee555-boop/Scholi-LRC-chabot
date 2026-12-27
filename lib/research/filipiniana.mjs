/* Filipiniana Research Repository: Philippine open-access scholarship, journals and heritage records.
   Sources (all through guardedFetch): OpenAlex (works by Philippine institutions and works in Philippine-hosted venues),
   DOAJ (journals with country PH), Wikimedia Commons (images) and Internet Archive (public-domain / CC items about the Philippines).
   HERDIN Plus, PhilJOL and Tuklas publish no documented public API, so they are returned as link-outs only.
   Written from the providers' public documentation and tested with fixtures; response shapes are unverified live (see /api/research/filipiniana?diagnostics=1). */
import { guardedFetch } from '../security/safe-url.mjs';
import { clean, splitName, invertedToText, buildReferenceList } from '../references.mjs';
import { searchTerms } from '../search/engine.mjs';

const UA = "ScholiResearch/1.0 (St. Scholastica's Academy of Marikina GS library; Filipiniana repository)";
export const SOURCE_TIMEOUT_MS = 5500;
export const TAG = {
  scholarship: 'Philippine Open Scholarship (PH institution)',
  venue: 'Published in a Philippine journal or repository',
  journal: 'Philippine Open Journal (DOAJ)',
  heritage: 'Filipiniana Archival Heritage',
  archive: 'Filipiniana Public-Domain Archive (Internet Archive)'
};
export const COLLECTIONS = ['all', 'philippine_scholarship', 'historical_archive', 'health_herdin'];
export const LINKS = [
  {name:'Ateneo de Manila University · Archīum',url:'https://archium.ateneo.edu/'},
  {name:'De La Salle University · Animo Repository',url:'https://animorepository.dlsu.edu.ph/'},
  {name:'UP Los Baños · University Knowledge Digital Repository',url:'https://www.ukdr.uplb.edu.ph/'},
  { name: 'HERDIN Plus (health research)', url: 'https://herdin.ph/' },
  { name: 'PhilJOL (Philippine Journals Online)', url: 'https://philjol.info/' },
  { name: 'Tuklas (UP library discovery)', url: 'https://tuklas.up.edu.ph/' },
  { name: 'UP Diliman Digital Archives', url: 'https://digitalarchives.upd.edu.ph/' },
  { name: 'National Library of the Philippines', url: 'https://web.nlp.gov.ph/' },
  { name: 'Commons: History of the Philippines', url: 'https://commons.wikimedia.org/wiki/Category:History_of_the_Philippines' }
];
const OA_SELECT = 'id,title,is_retracted,publication_year,doi,open_access,authorships,primary_location,primary_topic,abstract_inverted_index';
const MEDICINE_FIELD = '27';
const MIME_OK = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']);

const strip = (v, n = 2000) => clean(String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'"), n);
const yearOf = (v) => { const m = String(v ?? '').match(/\b(1[5-9]\d{2}|20\d{2})\b/); return m ? Number(m[1]) : null; };
const https = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password ? x.href : ''; } catch { return ''; } };
const normDoi = (d) => clean(d, 200).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase() || null;

/** CC0, public domain and CC BY only. CC BY-SA needs ALLOW_SHARE_ALIKE=true; NC and ND are always rejected. */
export function licenseLabel(...values) {
  const shareAlike = ['1', 'true', 'yes'].includes(String(process.env.ALLOW_SHARE_ALIKE || '').toLowerCase());
  for (const raw of values) {
    const label = strip(raw, 80), low = label.toLowerCase().replace(/_/g, ' ');
    if (!low) continue;
    if (/cc0|cc-zero|public ?domain/.test(low)) return label || 'Public Domain';
    if (/^pd([ -]|$)/.test(low)) return 'Public Domain';
    if (/^cc[ -]by([ -]\d(\.\d)?|$)/.test(low) && !/-(sa|nc|nd)\b|\b(sa|nc|nd)\b/.test(low)) return label.toUpperCase().replace('CC-BY', 'CC BY');
    if (shareAlike && /^cc[ -]by[ -]sa([ -]\d(\.\d)?|$)/.test(low) && !/\b(nc|nd)\b|-(nc|nd)\b/.test(low)) return label.toUpperCase().replace('CC-BY-SA', 'CC BY-SA');
  }
  return null;
}

/** One record shape for the page, the research basket and the synthesis tools. */
export function makeRecord(f) {
  const isPaper = f.kind === 'paper';
  // Images and archival records credit the uploader or creator exactly as written; only papers get "Family, I." names.
  const authors = (f.authors || []).map((a) => (isPaper ? splitName(a) : clean(a, 200) ? { name: clean(a, 200) } : null)).filter(Boolean).slice(0, 20);
  const descriptor = f.kind === 'image' ? ' [Image]' : f.kind === 'record' ? ' [Archival record]' : '';
  const src = { type: isPaper ? 'article' : 'other', title: (f.title || '') + descriptor, authors, year: f.year || null, journal: isPaper ? f.venue || '' : '', publisher: isPaper ? '' : f.venue || '', doi: f.doi || '', url: f.landing || f.url || '' };
  let apa7 = '', intext = '';
  try { const ref = buildReferenceList([src])[0]; apa7 = ref.markdown; intext = ref.intext; } catch { /* the page falls back to its own line */ }
  const abstract = clean(f.abstract, 1800) || '';
  return {
    id: f.doi ? 'doi:' + f.doi : 'url:' + (f.url || '').toLowerCase(), kind: f.kind, title: f.title, authors, year: f.year || null, venue: f.venue || '', doi: f.doi || null,
    url: f.url, landing: f.landing || f.url, license: f.license || null, provider: f.provider, tag: f.tag, phInstitutions: (f.phInstitutions || []).slice(0, 6),
    abstract, summary: clean(f.summary, 400) || null, imageUrl: f.imageUrl || null, evidence: abstract ? 'abstract' : 'metadata', apa7, intext
  };
}

export function fromOpenAlex(w, tag) {
  if(w?.is_retracted)return null;
  const title = strip(w?.title, 400); if (!title) return null;
  const names = [], inst = [], phInst = [];
  for (const a of w.authorships || []) {
    const n = a?.author?.display_name; if (n && !names.includes(n)) names.push(n);
    for (const i of a?.institutions || []) { const d = i?.display_name; if (!d) continue; if (!inst.includes(d)) inst.push(d); if (i.country_code === 'PH' && !phInst.includes(d)) phInst.push(d); }
  }
  const loc = w.primary_location || {}, doi = normDoi(w.doi);
  const landing = https(loc.landing_page_url) || (doi ? 'https://doi.org/' + doi : https(w.id));
  const url = https(w.open_access?.oa_url) || https(loc.pdf_url) || landing; if (!url) return null;
  return makeRecord({ kind: 'paper', title, authors: names, year: w.publication_year || null, venue: strip(loc.source?.display_name, 250), doi, url, landing, license: loc.license || null,
    provider: 'OpenAlex', tag, phInstitutions: phInst, abstract: invertedToText(w.abstract_inverted_index), summary: [strip(loc.source?.display_name, 120), (phInst.length ? phInst : inst).slice(0, 2).join(', ')].filter(Boolean).join(' | ') });
}

export function fromDoaj(rec) {
  const bib = rec?.bibjson || {}, title = strip(bib.title, 400); if (!title) return null;
  const link = (bib.link || []).find((l) => l?.type === 'fulltext')?.url;
  const doi = normDoi((bib.identifier || []).find((i) => String(i?.type).toLowerCase() === 'doi')?.id);
  const url = https(link) || (doi ? 'https://doi.org/' + doi : ''); if (!url) return null;
  const lic = Array.isArray(bib.journal?.license) && bib.journal.license[0]?.type;
  return makeRecord({ kind: 'paper', title, authors: (bib.author || []).map((a) => a?.name).filter(Boolean), year: yearOf(bib.year), venue: strip(bib.journal?.title, 250), doi, url, landing: doi ? 'https://doi.org/' + doi : url,
    license: lic || null, provider: 'DOAJ', tag: TAG.journal, abstract: strip(bib.abstract, 1800), summary: strip(bib.abstract, 400) || bib.journal?.title });
}

export function fromCommons(page, tag = TAG.heritage) {
  const info = (page?.imageinfo || [])[0]; if (!info || !MIME_OK.has(info.mime)) return null;
  const meta = Object.fromEntries(Object.entries(info.extmetadata || {}).map(([k, v]) => [k, v?.value]));
  const license = licenseLabel(meta.LicenseShortName, meta.License); if (!license) return null;
  const thumb = https(info.thumburl) || https(info.url); if (!thumb) return null;
  const name = String(page.title || '').replace(/^File:/, '').replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/_/g, ' ').trim();
  const who = strip(meta.Artist, 300) || strip(meta.Credit, 300) || 'Wikimedia Commons contributors';
  return makeRecord({ kind: 'image', title: strip(meta.ObjectName, 300) || name, authors: [who], year: yearOf(meta.DateTimeOriginal || meta.DateTime), venue: 'Wikimedia Commons', url: thumb, landing: https(info.descriptionshorturl) || https(info.descriptionurl) || thumb,
    license, provider: 'Wikimedia Commons', tag, abstract: strip(meta.ImageDescription, 1800), summary: strip(meta.ImageDescription, 400), imageUrl: thumb });
}

export function fromArchive(doc) {
  const one = (v) => (Array.isArray(v) ? v[0] : v);
  const lu = String(one(doc?.licenseurl) || '').toLowerCase();
  const license = /publicdomain/.test(lu) ? 'Public Domain' : /\/zero\//.test(lu) ? 'CC0' : /creativecommons\.org\/licenses\/by\/\d/.test(lu) ? 'CC BY' : null;
  const id = clean(doc?.identifier, 200), title = strip(one(doc?.title), 400); if (!license || !id || !title) return null;
  const creator = Array.isArray(doc.creator) ? doc.creator.join(', ') : doc.creator || '';
  const desc = strip(Array.isArray(doc.description) ? doc.description.join(' ') : doc.description, 1800), page = 'https://archive.org/details/' + encodeURIComponent(id);
  return makeRecord({ kind: 'record', title, authors: creator ? [strip(creator, 200)] : [], year: yearOf(doc.year), venue: 'Internet Archive', url: page, landing: page, license, provider: 'Internet Archive',
    tag: TAG.archive, abstract: desc, summary: desc.slice(0, 400), imageUrl: 'https://archive.org/services/img/' + encodeURIComponent(id) });
}

/** Same work from two sources is kept once: by DOI, URL or normalised title plus year. */
export function dedupe(items) {
  const seen = new Set(), out = [];
  for (const it of items) {
    const t = String(it.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const keys = [it.doi && 'doi:' + it.doi, 'url:' + String(it.url || '').toLowerCase(), t && `t:${t}:${it.year || ''}`].filter(Boolean);
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k)); out.push(it);
  }
  return out;
}

async function getJson(url, label, fetchImpl) {
  const r = await guardedFetch(url, { ...(label==='OpenAlex'?{redirect:'error'}:{}), headers: { 'user-agent': UA, 'api-user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS) }, { fetchImpl });
  if (!r.ok) throw new Error(`${label} returned ${r.status}`);
  return r.json();
}
function openAlexUrl(params) {
  const u = new URL('https://api.openalex.org/works');
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  if (process.env.OPENALEX_API_KEY) u.searchParams.set('api_key', process.env.OPENALEX_API_KEY);
  if (process.env.OPENALEX_MAILTO) u.searchParams.set('mailto', process.env.OPENALEX_MAILTO);
  return u;
}
const phFilter = (extra = [], health = false) => ['is_oa:true', 'is_retracted:false', 'authorships.institutions.country_code:PH', ...(health ? ['primary_topic.field.id:' + MEDICINE_FIELD] : []), ...extra].join(',');

/** @returns {Promise<{records: object[], meta: object}>} */
const oaWorks = async (params, tag, f) => { const j = await getJson(openAlexUrl({ select: OA_SELECT, ...params }), 'OpenAlex', f); return { records: (j.results || []).map((w) => fromOpenAlex(w, tag)).filter(Boolean), meta: j.meta || {} }; };
const repositories=async(search,page,extra,f)=>(await oaWorks({...search,page,per_page:5,
 filter:['is_oa:true','is_retracted:false','locations.source.type:repository','authorships.institutions.country_code:PH',...extra].join(',')
},'Repository copy · Philippine affiliation',f)).records;
// Title-based discovery includes international authors studying Philippine settings.
const localTopics=async(topic,page,extra,f)=>{
 const {records}=await oaWorks({search:topic,filter:['is_oa:true','is_retracted:false','title.search:Philippines|Philippine|Filipino',...extra].join(','),page,per_page:5},'Philippine topic in title',f);
 return records.filter(r=>/\b(?:Philippines?|Filipinos?)\b/i.test(r.title));
};
const oaVenues = async (topic, limit, health, extra, page, f) => (await oaWorks({ search: topic, filter: ['is_oa:true', 'is_retracted:false', 'primary_location.source.country_code:PH', ...(health ? ['primary_topic.field.id:' + MEDICINE_FIELD] : []), ...extra].join(','), per_page: limit, page }, TAG.venue, f)).records;

async function doajSearch(topic, limit, page, f) {
  const words = String(topic || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const expr = 'bibjson.journal.country:PH' + (words ? ` AND (${words})` : '');
  const u = new URL('https://doaj.org/api/search/articles/' + encodeURIComponent(expr)); u.searchParams.set('pageSize', String(limit)); u.searchParams.set('page', String(page));
  return ((await getJson(u, 'DOAJ', f)).results || []).map(fromDoaj).filter(Boolean);
}
/** Lightweight homepage route: existing PH adapters without the dashboard facets. */
export async function searchPhilippinePapers(query,{fetchImpl}={}){
 const topic=clean(query,200);
 const jobs=[repositories({search:topic},1,[],fetchImpl),oaWorks({search:topic,filter:phFilter(),per_page:6},TAG.scholarship,fetchImpl).then(x=>x.records),oaVenues(topic,4,false,[],1,fetchImpl),doajSearch(topic,4,1,fetchImpl)];
 const settled=await Promise.allSettled(jobs);
 if(settled.every(x=>x.status==='rejected'))throw Error('Philippine sources unavailable');
 return dedupe(settled.flatMap(x=>x.status==='fulfilled'?x.value:[]));
}
async function commonsSearch(topic, limit, offset, f) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  for (const [k, v] of Object.entries({ action: 'query', format: 'json', formatversion: 2, generator: 'search', gsrnamespace: 6, gsrsearch: `Philippines ${topic || ''}`.trim(), gsrlimit: Math.min(Math.max(limit * 5, 10), 40), gsroffset: offset, prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: 1024, iiextmetadatafilter: 'LicenseShortName|License|Artist|Credit|ImageDescription|DateTimeOriginal|DateTime|ObjectName' })) u.searchParams.set(k, String(v));
  const pages = (await getJson(u, 'Wikimedia Commons', f)).query?.pages || [];
  return (Array.isArray(pages) ? pages : Object.values(pages)).sort((a, b) => (a.index || 0) - (b.index || 0)).map((p) => fromCommons(p)).filter(Boolean).slice(0, limit);
}
async function archiveSearch(topic, limit, page, f) {
  const subject = '(subject:philippines OR subject:filipiniana OR coverage:philippines)', t = String(topic || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const u = new URL('https://archive.org/advancedsearch.php');
  u.searchParams.set('q', `${t ? `(${t}) AND ` : ''}${subject} AND mediatype:(texts OR image OR movies) AND licenseurl:(*creativecommons.org*)`);
  u.searchParams.set('rows', String(Math.min(limit * 6, 60))); u.searchParams.set('page', String(page)); u.searchParams.set('output', 'json'); u.searchParams.append('sort[]', 'downloads desc');
  for (const fl of ['identifier', 'title', 'creator', 'year', 'licenseurl', 'description', 'mediatype']) u.searchParams.append('fl[]', fl);
  return ((await getJson(u, 'Internet Archive', f)).response?.docs || []).map(fromArchive).filter(Boolean).slice(0, limit);
}

const GAP = (share) => (share < 0.005 ? 'wide' : share < 0.02 ? 'moderate' : 'narrow');

/** The page's main call: one slice of Philippine holdings, a knowledge-gap measurement and facets. */
export async function browseFilipiniana(opts = {}, { fetchImpl } = {}) {
  // Nexus query understanding: a Filipino/Taglish or abbreviated query reaches the English-language indexes as English terms.
  const typed = clean(opts.query, 200), understood = searchTerms(typed).join(' ');
  const topic = understood || typed, collection = COLLECTIONS.includes(opts.collection) ? opts.collection : 'all';
  const perPage = Math.max(3, Math.min(Number(opts.perPage) || 12, 25)), page = Math.max(1, Math.min(Number(opts.page) || 1, 50));
  const health = collection === 'health_herdin', scholarship = collection !== 'historical_archive', archive = collection === 'all' || collection === 'historical_archive';
  const extra = [];
  const yf = Number(opts.yearFrom), yt = Number(opts.yearTo);
  if (Number.isInteger(yf) && yf >= 1500 && yf <= 2100) extra.push(`from_publication_date:${yf}-01-01`);
  if (Number.isInteger(yt) && yt >= 1500 && yt <= 2100) extra.push(`to_publication_date:${yt}-12-31`);
  if (/^\d{1,4}$/.test(String(opts.field || ''))) extra.push('primary_topic.field.id:' + opts.field);
  const filter = phFilter(extra, health), search = topic ? { search: topic } : {};
  const jobs = {};
  if (scholarship) {
    if(topic&&!health)jobs.localTopics=localTopics(topic,page,extra,fetchImpl);
    if(!health)jobs.repositories=repositories(search,page,extra,fetchImpl);
    jobs.works = oaWorks({ ...search, filter, per_page: perPage, page, ...(topic ? {} : { sort: 'publication_date:desc' }) }, TAG.scholarship, fetchImpl);
    jobs.global = getJson(openAlexUrl({ ...search, filter: 'is_oa:true' + (health ? ',primary_topic.field.id:' + MEDICINE_FIELD : ''), per_page: 1, select: 'id' }), 'OpenAlex', fetchImpl);
    jobs.years = getJson(openAlexUrl({ ...search, filter, group_by: 'publication_year' }), 'OpenAlex', fetchImpl);
    jobs.fields = getJson(openAlexUrl({ ...search, filter, group_by: 'primary_topic.field.id' }), 'OpenAlex', fetchImpl);
    if (collection !== 'health_herdin') jobs.journals = doajSearch(topic, Math.max(3, Math.floor(perPage / 3)), page, fetchImpl);
    jobs.venues = oaVenues(topic, Math.max(3, Math.floor(perPage / 3)), health, extra, page, fetchImpl);
  }
  if (archive) {
    const half = collection === 'all' ? Math.max(3, Math.floor(perPage / 2)) : perPage;
    jobs.commons = commonsSearch(topic, half, (page - 1) * half, fetchImpl);
    jobs.archive = archiveSearch(topic, half, page, fetchImpl);
  }
  const names = Object.keys(jobs), settled = await Promise.allSettled(Object.values(jobs)), out = Object.fromEntries(names.map((n, i) => [n, settled[i]]));
  const warnings = names.filter((n) => out[n].status === 'rejected').map((n) => `${n} source unavailable`);
  const val = (n) => (out[n]?.status === 'fulfilled' ? out[n].value : null);
  const works = val('works') || { records: [], meta: {} };
  const papers = dedupe([...works.records, ...(val('repositories')||[]), ...(val('journals') || []), ...(val('venues') || []), ...(val('localTopics')||[])]);
  const heritage = dedupe([...(val('commons') || []), ...(val('archive') || [])]);
  const phTotal = Number.isInteger(works.meta?.count) ? works.meta.count : null, globalTotal = val('global')?.meta?.count;
  const coverage = Number.isInteger(phTotal) && Number.isInteger(globalTotal) && globalTotal > 0 ? { philippineOpenAccess: phTotal, globalOpenAccess: globalTotal, sharePercent: Math.round((phTotal / globalTotal) * 10000) / 100, gapLevel: GAP(phTotal / globalTotal) } : null;
  const facet = (n, id) => (val(n)?.group_by || []).map((g) => ({ key: id ? String(g.key).split('/').pop() : String(g.key), label: g.key_display_name || String(g.key), count: g.count || 0 }));
  const years = facet('years').filter((x) => /^\d+$/.test(x.key)).sort((a, b) => a.key.localeCompare(b.key)).slice(-40), fields = facet('fields', true).sort((a, b) => b.count - a.count).slice(0, 12);
  const allFailed = names.length > 0 && warnings.length === names.length;
  return { ok: !allFailed, query: topic, ...(understood && understood !== typed ? { searchedAs: understood, typedAs: typed } : {}), collection, page, perPage, totalScholarship: phTotal, papers, heritage, coverage, facets: { years, fields }, links: LINKS, warnings,
    notice: 'Open-access and public-domain records only. Always open the source to confirm the licence before reuse. HERDIN Plus, PhilJOL and Tuklas are links, not searched.' };
}

/** Live check of each source from the deployed server. Reports status and time, never record content. */
export async function diagnostics({ fetchImpl } = {}) {
  const probes = {
    openalex_ph_works: () => getJson(openAlexUrl({ filter: phFilter(), per_page: 1, select: 'id,title' }), 'OpenAlex', fetchImpl),
    openalex_ph_venues: () => getJson(openAlexUrl({ filter: 'is_oa:true,primary_location.source.country_code:PH', per_page: 1, select: 'id' }), 'OpenAlex', fetchImpl),
    doaj_ph: () => doajSearch('education', 1, 1, fetchImpl),
    commons: () => commonsSearch('Manila', 1, 0, fetchImpl),
    internet_archive: () => archiveSearch('history', 1, 1, fetchImpl)
  };
  const rows = await Promise.all(Object.entries(probes).map(async ([name, run]) => { const t = Date.now(); try { await run(); return { name, ok: true, ms: Date.now() - t }; } catch (e) { return { name, ok: false, ms: Date.now() - t, error: String(e.message || e).slice(0, 120) }; } }));
  return { ok: rows.every((r) => r.ok), checkedAt: new Date().toISOString(), sources: rows };
}
