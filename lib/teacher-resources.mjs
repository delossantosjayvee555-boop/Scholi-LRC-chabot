/**
 * Teacher's Toolkit resource finder: POST /api/teacher/resources (search), GET (adapter registry).
 * Metadata only. It never fetches full text, never scrapes, and never calls a provider that is not
 * listed in ADAPTERS. Rights are decided per record and shown to the teacher; unknown means link-only.
 * Provider terms were NOT re-verified in this build: review each `terms` URL before school-wide use.
 */
import { admit, boundedJson, busyResponse, sameOrigin } from './admission.mjs';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (error, status = 400) => json({ ok: false, error }, status);
const env = (k) => (typeof process !== 'undefined' && process.env && process.env[k]) || '';
const PER_PROVIDER = 6, TIMEOUT_MS = 6500, MAX_PROVIDERS = 7, ENRICH_MAX = 5;

export const ADAPTERS = {
  crossref: {
    name: 'Crossref', kind: 'article', label: 'Scholarly metadata and DOI records', endpoint: 'https://api.crossref.org/works',
    access: 'Public REST API, no key. Set SCHOLI_CONTACT_EMAIL to use the polite pool.', needsKey: null,
    terms: 'https://www.crossref.org/documentation/retrieve-metadata/rest-api/', rate: 'Public pool is limited; stay within bounded fan-out.',
    storage: 'Short-lived results only in the teacher\'s browser list.', commercialUse: 'Metadata only; check item licenses.', defaultOn: true
  },
  openalex: {
    name: 'OpenAlex', kind: 'article', label: 'Scholarly metadata, open-access status and license indicators', endpoint: 'https://api.openalex.org/works',
    access: 'Requires a free API key since 13 February 2026. Set OPENALEX_API_KEY on the server.', needsKey: 'OPENALEX_API_KEY',
    terms: 'https://help.openalex.org/api/authentication/', rate: 'Daily credit budget per key; each list request spends credits.',
    storage: 'Short-lived results only in the teacher\'s browser list.', commercialUse: 'Metadata is CC0; item licenses vary.', defaultOn: true
  },
  eric: {
    name: 'ERIC (IES)', kind: 'article', label: 'Education research records', endpoint: 'https://api.ies.ed.gov/eric/',
    access: 'Public API, no key.', needsKey: null, terms: 'https://eric.ed.gov/?copyright',
    rate: 'Bounded fan-out only.', storage: 'Short-lived results only in the teacher\'s browser list.',
    commercialUse: 'Records carry no reuse license here, so they are link-only.', defaultOn: true
  },
  europepmc: {
    name: 'Europe PMC', kind: 'article', label: 'Science and health research (check age-appropriateness)', endpoint: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search',
    access: 'Public REST API, no key.', needsKey: null, terms: 'https://europepmc.org/RestfulWebService',
    rate: 'Bounded fan-out only.', storage: 'Short-lived results only in the teacher\'s browser list.', commercialUse: 'Article licenses vary; reported per item.', defaultOn: true
  },
  internetarchive: {
    name: 'Internet Archive', kind: 'book', label: 'Books and texts, including public-domain works', endpoint: 'https://archive.org/advancedsearch.php',
    access: 'Public search API, no key.', needsKey: null, terms: 'https://archive.org/developers/',
    rate: 'Bounded fan-out only.', storage: 'Short-lived results only in the teacher\'s browser list.', commercialUse: 'Only items that report an open license are reusable; many are borrow-only.', defaultOn: true
  },
  loc: {
    name: 'Library of Congress', kind: 'book', label: 'Library and cultural-heritage records', endpoint: 'https://www.loc.gov/search/',
    access: 'Public JSON API, no key.', needsKey: null, terms: 'https://www.loc.gov/apis/',
    rate: 'The Library publishes request limits; stay bounded.', storage: 'Metadata and links only.', commercialUse: 'Rights are stated per item at the source, so everything is link-only here.', defaultOn: false
  },
  commons: {
    name: 'Wikimedia Commons', kind: 'image', label: 'Open images and media with attribution', endpoint: 'https://commons.wikimedia.org/w/api.php',
    access: 'Public MediaWiki API, no key.', needsKey: null, terms: 'https://www.mediawiki.org/wiki/API:Etiquette',
    rate: 'Bounded fan-out and a descriptive User-Agent.', storage: 'Metadata and thumbnails linked from Wikimedia; no files are copied.', commercialUse: 'Per-file license and required attribution are shown.', defaultOn: true
  },
  doaj: {
    name: 'DOAJ', kind: 'article', label: 'Open-access journal articles', endpoint: 'https://doaj.org/api/search/articles/',
    access: 'Public API, no key.', needsKey: null, terms: 'https://doaj.org/api/v4/docs',
    rate: 'Bounded fan-out only.', storage: 'Short-lived results only in the teacher\'s browser list.',
    commercialUse: 'Check each article license.', defaultOn: false
  }
};
/** Not searchable here: portals the teacher opens in a new tab. Links only; nothing is fetched from them. */
export const DIRECTORY = [
  { name: 'DepEd Learning Resource Portal (LRMDS)', url: 'https://lrmds.deped.gov.ph', note: 'Official DepEd-developed and approved learning resources. Free registration; a DepEd email unlocks teacher\'s guides.' },
  { name: 'OpenStax', url: 'https://openstax.org', note: 'Free, openly licensed textbooks.' },
  { name: 'OER Commons', url: 'https://oercommons.org', note: 'Open educational resources by subject and grade; check each item\'s license.' },
  { name: 'Project Gutenberg', url: 'https://www.gutenberg.org', note: 'Public-domain books. Check that a title is public domain in the Philippines.' },
  { name: 'ERIC', url: 'https://eric.ed.gov', note: 'Education research from the U.S. Institute of Education Sciences.' },
  { name: 'DOAJ', url: 'https://doaj.org', note: 'Directory of open-access journals.' }
];
const KIND_OF = (id) => ADAPTERS[id].kind;
export function enabledProviders(getEnv = env) {
  const forced = getEnv('TEACHER_RESOURCE_PROVIDERS').split(',').map((s) => s.trim().toLowerCase()).filter((s) => ADAPTERS[s]);
  const base = forced.length ? forced : Object.keys(ADAPTERS).filter((k) => ADAPTERS[k].defaultOn);
  return base.map((id) => ({ id, ready: !ADAPTERS[id].needsKey || !!getEnv(ADAPTERS[id].needsKey) }));
}
export const enrichmentReady = (getEnv = env) => !!(getEnv('UNPAYWALL_EMAIL')||getEnv('SCHOLI_CONTACT_EMAIL'));

/* ---------- rights ---------- */
const CC = /(?:creativecommons\.org\/(?:licenses|publicdomain)\/([a-z-]+)\/?([\d.]*)|^\s*(cc0|cc[- ]by(?:[- ](?:nc|nd|sa))*(?:[- ]\d(?:\.\d)?)?|public[- ]domain|pdm)\s*$)/i;
export function classifyLicense(raw) {
  const text = String(raw || '').trim();
  if (!text) return { code: '', tier: 'unknown', reuse: false, adapt: false, note: 'No license information. Use the link; do not copy or adapt.' };
  const m = text.match(CC);
  if (!m) return { code: 'other', tier: 'restricted', reuse: false, adapt: false, note: 'Publisher or other terms. Link only unless your school has permission.', url: /^https?:\/\//i.test(text) ? text : '' };
  let code = (m[1] || m[3] || '').toLowerCase().replace(/\s+/g, '-');
  if (m[1] && m[2]) code += '-' + m[2];
  if (/^zero|^cc0|publicdomain|^pdm|^public/.test(code) || /^(zero|mark)/.test(m[1] || '')) return { code: 'cc0-or-public-domain', tier: 'public-domain', reuse: true, adapt: true, note: 'Public domain or CC0. Reuse allowed; still credit the source.' };
  const nc = /\bnc\b|-nc/.test(code), nd = /\bnd\b|-nd/.test(code), sa = /-sa\b/.test(code);
  if (nc) return { code, tier: 'noncommercial', reuse: false, adapt: false, note: 'NonCommercial license. Link only in this paid service unless you have written permission.' };
  if (nd) return { code, tier: 'no-derivatives', reuse: true, adapt: false, note: 'NoDerivatives: use unchanged with credit. Do not translate, edit or remix.' };
  if (sa) return { code, tier: 'sharealike', reuse: true, adapt: true, note: 'ShareAlike: credit the creator, note changes, and share adaptations under the same license.' };
  return { code, tier: 'attribution', reuse: true, adapt: true, note: 'Attribution: credit the creator, link the license and note any changes.' };
}

/* ---------- APA 7 ---------- */
function initials(given) { return String(given || '').split(/[\s.-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + '.').join(' '); }
export function person(a) {
  if (a && (a.family || a.given)) return { family: String(a.family || a.name || '').trim(), given: String(a.given || '').trim() };
  const s = String((a && a.name) || a || '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  if (s.includes(',')) { const [family, ...rest] = s.split(','); return { family: family.trim(), given: rest.join(' ').trim() }; }
  const parts = s.split(' ');
  return parts.length === 1 ? { family: s, given: '' } : { family: parts.pop(), given: parts.join(' ') };
}
export function apa(r) {
  const people = (r.authors || []).map(person).filter(Boolean).map((p) => p.family + (p.given ? ', ' + initials(p.given) : ''));
  let who = '';
  if (people.length === 1) who = people[0];
  else if (people.length > 1 && people.length <= 20) who = people.slice(0, -1).join(', ') + ', & ' + people.at(-1);
  else if (people.length > 20) who = people.slice(0, 19).join(', ') + ', . . . ' + people.at(-1);
  const when = r.year ? '(' + r.year + ')' : '(n.d.)';
  const tail = (r.source ? r.source + (r.volume ? ', ' + r.volume + (r.issue ? '(' + r.issue + ')' : '') : '') + (r.pages ? ', ' + r.pages : '') + '. ' : '') + (r.doi ? 'https://doi.org/' + r.doi : r.url || '');
  const title = String(r.title || 'Untitled').replace(/\.$/, '');
  return (who ? who + ' ' : title + '. ') + when + '. ' + (who ? title + '. ' : '') + tail.trim();
}

/* ---------- normalizing one record ---------- */
const clean = (s, n = 400) => String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const doiOf = (s) => { const m = String(s || '').match(/10\.\d{4,9}\/[^\s"<>]+/); return m ? m[0].toLowerCase().replace(/[).,;]+$/, '') : ''; };
const httpUrl = (s) => (/^https?:\/\//i.test(String(s || '')) ? String(s).slice(0, 500) : '');
const first = (v) => (Array.isArray(v) ? v[0] : v);

/** Thumbnails are shown only from Wikimedia's own image host. */
const wikiImg = (u) => (/^https:\/\/upload\.wikimedia\.org\/[\w%/().,'-]+$/.test(String(u || '')) ? String(u) : '');

function finish(r, provider) {
  const license = classifyLicense(r.licenseRaw);
  const rec = {
    provider, title: clean(r.title, 300), authors: (r.authors || []).slice(0, 40).map((a) => (a.family || a.given ? { family: clean(a.family, 80), given: clean(a.given, 80) } : { name: clean(a.name, 100) })),
    year: r.year ? String(r.year).slice(0, 4) : '', source: clean(r.source, 200), publisher: clean(r.publisher, 150), volume: clean(r.volume, 20), issue: clean(r.issue, 20), pages: clean(r.pages, 30),
    doi: doiOf(r.doi), url: httpUrl(r.url) || (doiOf(r.doi) ? 'https://doi.org/' + doiOf(r.doi) : ''), type: clean(r.type, 40), subjects: (r.subjects || []).slice(0, 6).map((s) => clean(s, 60)).filter(Boolean),
    kind: r.kind || ADAPTERS[provider].kind, imageUrl: wikiImg(r.imageUrl), attribution: clean(r.attribution, 400), ageCheck: !!r.ageCheck,
    language: clean(r.language, 10), oa: r.oa == null ? null : !!r.oa, peerReviewed: r.peerReviewed == null ? null : !!r.peerReviewed,
    license: { raw: clean(r.licenseRaw, 200), ...license }, retracted: !!r.retracted, providers: [provider], retrievedAt: new Date().toISOString().slice(0, 10)
  };
  rec.rights = { metadata: 'ok', citation: 'ok', fullText: license.reuse ? (license.adapt ? 'reuse-with-credit' : 'use-unchanged') : 'link-only' };
  rec.verification = rec.doi ? 'doi-present' : 'unverified';
  rec.citation = apa(rec);
  return rec.title ? rec : null;
}

export const PARSERS = {
  crossref(j) {
    return ((j && j.message && j.message.items) || []).map((i) => {
      const lic = (i.license || []).find((l) => /creativecommons|public/i.test(l.URL || '')) || null;
      const upd = (i['updated-by'] || []).some((u) => /retract|withdraw/i.test(u.type || ''));
      return finish({ title: first(i.title), authors: (i.author || []).map((a) => ({ family: a.family, given: a.given, name: a.name })), year: ((i.issued || {})['date-parts'] || [[]])[0][0], source: first(i['container-title']), publisher: i.publisher, volume: i.volume, issue: i.issue, pages: i.page, doi: i.DOI, url: i.URL, type: i.type, subjects: i.subject, language: i.language, oa: lic ? true : null, licenseRaw: lic ? lic.URL : (i.license && i.license[0] ? 'publisher terms' : ''), retracted: upd || /^(retraction|withdrawn|withdrawal)\b/i.test(first(i.title) || '') }, 'crossref');
    });
  },
  openalex(j) {
    return ((j && j.results) || []).map((w) => {
      const loc = w.best_oa_location || {}, prim = w.primary_location || {}, src = prim.source || {};
      return finish({ title: w.title || w.display_name, authors: (w.authorships || []).map((a) => ({ name: a.author && a.author.display_name })), year: w.publication_year, source: src.display_name, publisher: src.host_organization_name, doi: w.doi, url: loc.landing_page_url || prim.landing_page_url || w.doi, type: w.type, subjects: (w.topics || []).map((t) => t.display_name), language: w.language, oa: w.open_access && w.open_access.is_oa, licenseRaw: loc.license || prim.license || '', retracted: w.is_retracted }, 'openalex');
    });
  },
  eric(j) {
    return ((j && j.response && j.response.docs) || []).map((d) => finish({ title: d.title, authors: (d.author || []).map((name) => ({ name })), year: d.publicationdateyear, source: d.source, publisher: d.publisher, url: d.id ? 'https://eric.ed.gov/?id=' + encodeURIComponent(d.id) : '', type: Array.isArray(d.publicationtype) ? d.publicationtype.join(', ') : d.publicationtype, subjects: d.subject || d.descriptor, language: first(d.language), peerReviewed: d.peerreviewed === 'T' ? true : d.peerreviewed === 'F' ? false : null, doi: doiOf(JSON.stringify(d.url || '')) }, 'eric'));
  },
  europepmc(j) {
    return (((j && j.resultList) || {}).result || []).map((r) => {
      const authors = ((r.authorList || {}).author || []).map((a) => ({ family: a.lastName, given: a.firstName || a.initials, name: a.fullName }));
      const ji = r.journalInfo || {}, full = (((r.fullTextUrlList || {}).fullTextUrl) || []).find((u) => /open/i.test(u.availability || '') || u.availabilityCode === 'OA');
      return finish({ title: r.title, authors: authors.length ? authors : String(r.authorString || '').split(',').map((n) => ({ name: n.replace(/\.$/, '') })), year: r.pubYear, source: (ji.journal || {}).title || r.journalTitle, volume: ji.volume, issue: ji.issue, pages: r.pageInfo, doi: r.doi, url: r.id && r.source ? 'https://europepmc.org/article/' + encodeURIComponent(r.source) + '/' + encodeURIComponent(r.id) : (full && full.url), type: 'journal-article', oa: r.isOpenAccess === 'Y' ? true : r.isOpenAccess === 'N' ? false : null, licenseRaw: r.license || '', ageCheck: true }, 'europepmc');
    });
  },
  internetarchive(j) {
    return (((j && j.response) || {}).docs || []).filter((d) => /^[\w.-]{1,120}$/.test(String(d.identifier || ''))).map((d) => {
      const first = (v) => (Array.isArray(v) ? v[0] : v);
      return finish({ title: first(d.title), authors: [].concat(d.creator || []).slice(0, 6).map((name) => ({ name })), year: d.year || (String(d.date || '').slice(0, 4)), publisher: first(d.publisher), url: 'https://archive.org/details/' + d.identifier, type: 'book', language: first(d.language), oa: d.licenseurl ? true : null, licenseRaw: first(d.licenseurl) || '' }, 'internetarchive');
    });
  },
  loc(j) {
    return ((j && j.results) || []).map((r) => finish({ title: Array.isArray(r.title) ? r.title[0] : r.title, authors: [].concat(r.contributor || []).slice(0, 6).map((name) => ({ name: String(name).replace(/^(\w+), ?(.*)$/, '$2 $1') })), year: (String(r.date || '').match(/\d{4}/) || [''])[0], publisher: '', source: 'Library of Congress', url: /^https:\/\/www\.loc\.gov\//.test(r.url || r.id || '') ? (r.url || r.id) : '', type: [].concat(r.original_format || [])[0] || 'record', subjects: [].concat(r.subject || []).slice(0, 6), language: [].concat(r.language || [])[0], licenseRaw: '' }, 'loc'));
  },
  commons(j) {
    const strip = (s) => clean(s, 300);
    return Object.values(((j && j.query) || {}).pages || {}).map((p) => {
      const ii = (p.imageinfo || [])[0] || {}, m = ii.extmetadata || {}, v = (k) => strip((m[k] || {}).value);
      const lic = v('LicenseUrl') || v('LicenseShortName'), artist = v('Artist') || v('Credit');
      const title = String(p.title || '').replace(/^File:/, '').replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/_/g, ' ');
      const year = (v('DateTimeOriginal').match(/\b(1[5-9]\d\d|20\d\d)\b/) || [''])[0];
      const link = ii.descriptionurl || '';
      return finish({ title, authors: artist ? [{ name: artist }] : [], year, source: 'Wikimedia Commons', url: /^https:\/\/commons\.wikimedia\.org\//.test(link) ? link : '', type: 'image', imageUrl: ii.thumburl, oa: true, licenseRaw: lic, kind: 'image', attribution: '“' + title + '” by ' + (artist || 'unknown author') + ', via Wikimedia Commons' + (v('LicenseShortName') ? ', ' + v('LicenseShortName') : '') + (link ? ', ' + link : '') + '.' }, 'commons');
    });
  },
  doaj(j) {
    return ((j && j.results) || []).map((x) => {
      const b = x.bibjson || {}, j2 = b.journal || {}, lic = (j2.license || [])[0] || {};
      const id = (b.identifier || []).find((i) => String(i.type).toLowerCase() === 'doi');
      const link = (b.link || [])[0] || {};
      return finish({ title: b.title, authors: (b.author || []).map((a) => ({ name: a.name })), year: b.year, source: j2.title, publisher: j2.publisher, volume: j2.volume, issue: j2.number, doi: id && id.id, url: link.url, type: 'journal-article', subjects: (b.subject || []).map((s) => s.term), oa: true, licenseRaw: lic.url || lic.type || '' }, 'doaj');
    });
  }
};

function buildUrl(id, q, getEnv) {
  const e = encodeURIComponent, n = PER_PROVIDER;
  if (id === 'crossref') return ADAPTERS.crossref.endpoint + '?query.bibliographic=' + e(q) + '&rows=' + n + '&select=DOI,title,author,issued,container-title,publisher,type,license,URL,subject,language,volume,issue,page' + (getEnv('SCHOLI_CONTACT_EMAIL') ? '&mailto=' + e(getEnv('SCHOLI_CONTACT_EMAIL')) : '');
  if (id === 'openalex') return ADAPTERS.openalex.endpoint + '?search=' + e(q) + '&per-page=' + n + '&select=id,doi,title,display_name,authorships,publication_year,primary_location,best_oa_location,open_access,type,language,is_retracted,topics';
  if (id === 'eric') return ADAPTERS.eric.endpoint + '?search=' + e(q) + '&format=json&rows=' + n;
  if (id === 'europepmc') return ADAPTERS.europepmc.endpoint + '?query=' + e(q) + '&format=json&resultType=core&pageSize=' + n;
  if (id === 'internetarchive') return ADAPTERS.internetarchive.endpoint + '?q=' + e('(' + q + ') AND mediatype:(texts)') + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=creator&fl%5B%5D=year&fl%5B%5D=licenseurl&fl%5B%5D=publisher&fl%5B%5D=language&rows=' + n + '&page=1&output=json';
  if (id === 'loc') return ADAPTERS.loc.endpoint + '?q=' + e(q) + '&fo=json&c=' + n;
  if (id === 'commons') return ADAPTERS.commons.endpoint + '?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=' + n + '&gsrsearch=' + e(q) + '&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=360&origin=*';
  return ADAPTERS.doaj.endpoint + e(q) + '?pageSize=' + n;
}

/* ---------- dedupe and merge ---------- */
const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function dedupe(list) {
  const map = new Map();
  for (const r of list) {
    const au = r.authors[0] ? norm(person(r.authors[0]).family) : '';
    const key = r.doi ? 'doi:' + r.doi : 'tt:' + norm(r.title) + '|' + au + '|' + r.year;
    const prev = map.get(key);
    if (!prev) { map.set(key, r); continue; }
    prev.providers = [...new Set([...prev.providers, ...r.providers])];
    if (!prev.license.raw && r.license.raw) { prev.license = r.license; prev.rights = r.rights; }
    prev.oa = prev.oa || r.oa; prev.retracted = prev.retracted || r.retracted;
    if (prev.peerReviewed == null) prev.peerReviewed = r.peerReviewed;
    if (!prev.doi && r.doi) { prev.doi = r.doi; prev.citation = r.citation; }
    prev.subjects = [...new Set([...prev.subjects, ...r.subjects])].slice(0, 6);
  }
  return [...map.values()].map((r) => ({ ...r, verification: r.providers.length > 1 ? 'cross-checked' : r.doi ? 'doi-present' : 'unverified' }));
}
/** Words of the query found in the title or subjects, so the teacher can see why a result matched. */
export function why(q, r) {
  const words = norm(q).split(' ').filter((w) => w.length > 2), hay = norm(r.title + ' ' + r.subjects.join(' '));
  const hit = words.filter((w) => hay.includes(w));
  return hit.length ? 'Matches: ' + [...new Set(hit)].slice(0, 6).join(', ') : 'Found by the provider\'s own ranking; check the title.';
}

export function checkSearch(body) {
  const q = String(body && body.q || '').replace(/\s+/g, ' ').trim(), subject = String(body && body.subject || '').replace(/\s+/g, ' ').trim();
  if (q.length < 3 || q.length > 200) return { error: 'Type a topic of 3 to 200 characters.' };
  if (subject.length > 60) return { error: 'Subject is too long.' };
  return { q: subject && !norm(q).includes(norm(subject)) ? q + ' ' + subject : q, license: body.license === 'reusable' ? 'reusable' : 'any', kind: ['article', 'book', 'image'].includes(body.kind) ? body.kind : 'all', ask: Array.isArray(body.providers) ? body.providers.filter((p) => typeof p === 'string' && ADAPTERS[p]).slice(0, MAX_PROVIDERS) : null };
}

/** Unpaywall fills in open-access status and license for DOI records that came back without one. Needs SCHOLI_CONTACT_EMAIL. */
async function enrich(list, { fetchImpl, getEnv }) {
  const email = getEnv('UNPAYWALL_EMAIL')||getEnv('SCHOLI_CONTACT_EMAIL');
  if (!email) return { ok: false, reason: 'Not set up: SCHOLI_CONTACT_EMAIL is missing on the server.' };
  const todo = list.filter((r) => r.doi && !r.license.raw && r.oa !== false).slice(0, ENRICH_MAX);
  let filled = 0;
  await Promise.all(todo.map(async (r) => {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 4000);
    try {
      const res = await fetchImpl('https://api.unpaywall.org/v2/' + r.doi.split('/').map(encodeURIComponent).join('/') + '?email=' + encodeURIComponent(email), { headers: { accept: 'application/json', 'user-agent': 'ScholiTeacherToolkit/1.0' }, signal: ac.signal, redirect: 'error' });
      if (!res.ok) return;
      const u = await res.json(), loc = u.best_oa_location || {};
      if (typeof u.is_oa === 'boolean') r.oa = u.is_oa;
      if (loc.license) { r.license = { raw: clean(loc.license, 100), ...classifyLicense(loc.license) }; r.rights = { metadata: 'ok', citation: 'ok', fullText: r.license.reuse ? (r.license.adapt ? 'reuse-with-credit' : 'use-unchanged') : 'link-only' }; filled++; }
      if (!r.providers.includes('unpaywall')) r.providers.push('unpaywall');
    } catch { /* leave the record as it was */ } finally { clearTimeout(t); }
  }));
  return { ok: true, count: filled };
}

export async function search(q, { fetchImpl = fetch, getEnv = env, only = null, kind = 'all' } = {}) {
  const on = enabledProviders(getEnv).filter((p) => (!only || !only.length || only.includes(p.id)) && (kind === 'all' || KIND_OF(p.id) === kind)).slice(0, MAX_PROVIDERS);
  const status = {}, all = [];
  await Promise.all(on.map(async (p) => {
    if (!p.ready) { status[p.id] = { ok: false, reason: 'Not set up: ' + ADAPTERS[p.id].needsKey + ' is missing on the server.' }; return; }
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const headers = { accept: 'application/json', 'user-agent': 'ScholiTeacherToolkit/1.0 (school library; metadata search)' };
      if (p.id === 'openalex') headers.authorization = 'Bearer ' + getEnv('OPENALEX_API_KEY');
      const res = await fetchImpl(buildUrl(p.id, q, getEnv), { headers, signal: ac.signal, redirect: 'error' });
      if (res.status === 429) { status[p.id] = { ok: false, reason: 'Busy or over its limit. Try again later.' }; return; }
      if (!res.ok) { status[p.id] = { ok: false, reason: 'Provider answered ' + res.status + '.' }; return; }
      const items = PARSERS[p.id](await res.json()).filter(Boolean);
      status[p.id] = { ok: true, count: items.length }; all.push(...items);
    } catch (e) { status[p.id] = { ok: false, reason: e && e.name === 'AbortError' ? 'Took too long.' : 'Unavailable right now.' }; }
    finally { clearTimeout(t); }
  }));
  const merged = dedupe(all);
  const en = await enrich(merged, { fetchImpl, getEnv });
  if (!en.ok || en.count) status.unpaywall = en.ok ? { ok: true, count: en.count, note: 'licenses added' } : { ok: false, reason: en.reason };
  return { results: merged.map((r) => ({ ...r, why: why(q, r) })), status };
}

/* Short per-instance cache: a class searching the same topic calls the providers once. */
const recent = new Map();
async function cachedSearch(q, options) {
  if (options.fetchImpl !== fetch) return search(q, options);
  const key = JSON.stringify([q.toLowerCase(), options.kind, [...(options.only || [])].sort()]), hit = recent.get(key);
  if (hit && Date.now() - hit.at < 600000) return hit.out;
  const out = await search(q, options);
  if (out.results.length && Object.values(out.status).every((s) => s.ok)) {
    recent.set(key, { at: Date.now(), out });
    if (recent.size > 100) recent.delete(recent.keys().next().value);
  }
  return out;
}

export async function teacherResources(request, { fetchImpl = fetch, admission = admit, getEnv = env } = {}) {
  if (request.method === 'GET') return json({ ok: true, adapters: enabledProviders(getEnv).map((p) => ({ id: p.id, ready: p.ready, ...ADAPTERS[p.id], termsVerifiedInThisBuild: false })), directory: DIRECTORY, enrichment: { name: 'Unpaywall', ready: enrichmentReady(getEnv), terms: 'https://unpaywall.org/products/api' } });
  if (request.method !== 'POST') return fail('Use GET or POST.', 405);
  if (!sameOrigin(request)) return fail('Cross-site requests are not allowed.', 403);
  let body;
  try { body = await boundedJson(request, 4000); } catch (e) { return fail(e.message, e.status); }
  const job = checkSearch(body);
  if (job.error) return fail(job.error);
  const slot = await admission(request, 'teacher');
  if (!slot.ok) return busyResponse(slot);
  try {
    const out = await cachedSearch(job.q, { fetchImpl, getEnv, only: job.ask, kind: job.kind });
    const results = job.license === 'reusable' ? out.results.filter((r) => r.license.reuse) : out.results;
    return json({ ok: true, query: job.q, results, status: out.status, note: 'Metadata only. Rights shown are what the provider reported; unknown means link-only.' });
  } finally { slot.release(); }
}
