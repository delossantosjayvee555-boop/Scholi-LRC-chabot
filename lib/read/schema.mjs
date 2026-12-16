// SCHOLI READ custom catalogue schema (replaces MARC 21).
// One JSON "work" shape, a fixed category taxonomy, and exporters (JSON, CSV, SQL).
// The SQL it targets lives in sql/001_scholi_read.sql (Postgres / Supabase).

export const SCHEMA_VERSION = 1;

export const KINDS = ['novel','light-novel','manga','manhwa','manhua','webcomic','graphic-novel',
  'picture-book','nonfiction','academic','filipiniana','other'];
export const COMIC_KINDS = new Set(['manga','manhwa','manhua','webcomic','graphic-novel']);
export const ACCESS = ['read-here','official-link','metadata-only'];
export const RIGHTS = ['public-domain','open-license','user-upload','institutional','copyrighted','unknown'];
export const RATINGS = ['general','teen','mature','unrated'];

// Fixed taxonomy: every work gets 1+ category slugs. Parent/child lets the UI build a browse tree.
export const CATEGORIES = [
  { slug:'fiction',        label:'Fiction',                parent:null },
  { slug:'novels',         label:'Novels',                 parent:'fiction' },
  { slug:'light-novels',   label:'Light novels',           parent:'fiction' },
  { slug:'picture-books',  label:'Picture books',          parent:'fiction' },
  { slug:'comics',         label:'Comics & graphic works', parent:null },
  { slug:'manga',          label:'Manga (Japan)',          parent:'comics' },
  { slug:'manhwa',         label:'Manhwa (Korea)',         parent:'comics' },
  { slug:'manhua',         label:'Manhua (China)',         parent:'comics' },
  { slug:'webcomics',      label:'Webcomics & webtoons',   parent:'comics' },
  { slug:'graphic-novels', label:'Graphic novels',         parent:'comics' },
  { slug:'nonfiction',     label:'Non-fiction',            parent:null },
  { slug:'academic',       label:'Academic & open textbooks', parent:'nonfiction' },
  { slug:'filipiniana',    label:'Filipiniana',            parent:null },
  { slug:'classics',       label:'Classics (public domain)', parent:null }
];
const CAT_BY_KIND = {
  'novel':['novels'],'light-novel':['light-novels'],'manga':['manga'],'manhwa':['manhwa'],'manhua':['manhua'],
  'webcomic':['webcomics'],'graphic-novel':['graphic-novels'],'picture-book':['picture-books'],
  'nonfiction':['nonfiction'],'academic':['academic'],'filipiniana':['filipiniana'],'other':[]
};

const str = (v, n = 500) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n) : '');
const uniq = a => [...new Set(a.filter(Boolean))];
const stripHtml = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#0?39;/g,"'").trim();
const httpsUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

export function isbnValid(raw) {
  const s = String(raw || '').replace(/[-\s]/g, '').toUpperCase();
  if (/^\d{13}$/.test(s)) { let t = 0; for (let i = 0; i < 12; i++) t += +s[i] * (i % 2 ? 3 : 1); return (10 - t % 10) % 10 === +s[12]; }
  if (/^\d{9}[\dX]$/.test(s)) { let t = 0; for (let i = 0; i < 10; i++) t += (s[i] === 'X' ? 10 : +s[i]) * (10 - i); return t % 11 === 0; }
  return false;
}

/** Normalise any source record into the SCHOLI work shape, or null if unusable. */
export function normalizeWork(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const source = str(raw.source, 40), sourceId = str(String(raw.sourceId ?? ''), 200), title = str(raw.title, 300);
  if (!/^[a-z0-9-]{2,40}$/.test(source) || !sourceId || !title) return null;
  const kind = KINDS.includes(raw.kind) ? raw.kind : 'other';
  const access = ACCESS.includes(raw.access) ? raw.access : 'metadata-only';
  const rightsStatus = RIGHTS.includes(raw.rights?.status) ? raw.rights.status : 'unknown';
  // Hard rule: only work with a free-to-read rights status may be "read-here".
  const readable = access === 'read-here' && ['public-domain','open-license','user-upload','institutional'].includes(rightsStatus);
  const creators = (Array.isArray(raw.creators) ? raw.creators : []).map(c => ({
    name: str(typeof c === 'string' ? c : c?.name, 200), role: ['author','artist','illustrator','translator','editor'].includes(c?.role) ? c.role : 'author',
    born: Number.isInteger(c?.born) ? c.born : null, died: Number.isInteger(c?.died) ? c.died : null
  })).filter(c => c.name).slice(0, 20);
  const w = {
    schema: SCHEMA_VERSION,
    id: source + ':' + sourceId,
    source, sourceId, sourceUrl: httpsUrl(raw.sourceUrl),
    title, subtitle: str(raw.subtitle, 300), altTitles: uniq((raw.altTitles || []).map(t => str(t, 300))).filter(t => t !== title).slice(0, 12),
    kind, creators,
    language: str(raw.language, 12).toLowerCase() || null, originalLanguage: str(raw.originalLanguage, 12).toLowerCase() || null,
    year: Number.isInteger(raw.year) && raw.year > 0 && raw.year < 2200 ? raw.year : null,
    publisher: str(raw.publisher, 200),
    description: stripHtml(raw.description).slice(0, 2000),
    status: ['ongoing','completed','hiatus','cancelled','unknown'].includes(raw.status) ? raw.status : 'unknown',
    chapters: Number.isInteger(raw.chapters) && raw.chapters >= 0 ? raw.chapters : null,
    volumes: Number.isInteger(raw.volumes) && raw.volumes >= 0 ? raw.volumes : null,
    coverUrl: httpsUrl(raw.coverUrl),
    rating: RATINGS.includes(raw.rating) ? raw.rating : 'unrated',
    access: readable || access !== 'read-here' ? access : 'metadata-only',
    rights: { status: rightsStatus, statement: str(raw.rights?.statement, 500), license: str(raw.rights?.license, 100) },
    readable: readable && raw.readable && typeof raw.readable === 'object' ? { type: str(raw.readable.type, 30), ...(raw.readable.id ? { id: str(String(raw.readable.id), 100) } : {}), ...(raw.readable.query ? { query: str(raw.readable.query, 200) } : {}) } : null,
    tags: uniq((raw.tags || []).map(t => str(t, 60).toLowerCase())).slice(0, 40),
    subjects: uniq((raw.subjects || []).map(t => str(t, 200))).slice(0, 30),
    identifiers: Object.fromEntries(Object.entries(raw.identifiers || {}).map(([k, v]) => [str(k, 20), Array.isArray(v) ? v.map(x => str(String(x), 80)).filter(Boolean) : [str(String(v), 80)]]).filter(([k, v]) => k && v.length && v[0])),
    links: (Array.isArray(raw.links) ? raw.links : []).map(l => ({ label: str(l?.label, 80), url: httpsUrl(l?.url), kind: ['official','read','info'].includes(l?.kind) ? l.kind : 'info' })).filter(l => l.url && l.label).slice(0, 12),
    categories: [], harvestedAt: str(raw.harvestedAt, 40) || null
  };
  if (w.identifiers.isbn) w.identifiers.isbn = w.identifiers.isbn.filter(isbnValid);
  if (!w.identifiers.isbn?.length) delete w.identifiers.isbn;
  w.categories = categorize(w, raw.categories);
  return w;
}

/** Category slugs from kind + subjects/tags + explicit hints. */
export function categorize(w, extra = []) {
  const set = new Set((CAT_BY_KIND[w.kind] || []));
  const text = [...(w.subjects || []), ...(w.tags || [])].join(' ').toLowerCase();
  if (/philippin|filipin/.test(text) || (w.creators || []).some(c => /rizal/i.test(c.name))) set.add('filipiniana');
  if (w.rights?.status === 'public-domain' && !COMIC_KINDS.has(w.kind)) set.add('classics');
  if (/\bjuvenile|children'?s\b/.test(text) && w.kind === 'novel') set.add('picture-books');
  if (/\bfiction\b/.test(text) && !COMIC_KINDS.has(w.kind) && !set.has('light-novels')) set.add('novels');
  if (COMIC_KINDS.has(w.kind)) set.add('comics');
  if (set.has('novels') || set.has('light-novels') || set.has('picture-books')) set.add('fiction');
  for (const s of Array.isArray(extra) ? extra : []) if (CATEGORIES.some(c => c.slug === s)) set.add(s);
  return [...set];
}

/** Basic quality report used by the catalogue checker UI and the harvest script. */
export function validateWork(w) {
  const issues = [];
  const add = (level, field, msg) => issues.push({ level, field, msg });
  if (!w.title) add('error', 'title', 'Missing title');
  if (!w.creators?.length) add('warn', 'creators', 'No creator recorded');
  if (!w.year) add('warn', 'year', 'No year');
  if (!w.language) add('warn', 'language', 'No language code');
  if (!w.description) add('info', 'description', 'No description');
  if (!w.categories?.length) add('warn', 'categories', 'Not categorised');
  if (w.access === 'read-here' && !w.readable) add('error', 'readable', 'read-here without a readable source');
  if (w.access === 'read-here' && !['public-domain','open-license','user-upload','institutional'].includes(w.rights?.status)) add('error', 'rights', 'read-here requires a free-to-read rights status');
  if (w.access !== 'read-here' && !w.links?.some(l => l.kind === 'official' || l.kind === 'read')) add('info', 'links', 'No official/reading link');
  if (w.rating === 'unrated') add('info', 'rating', 'Unrated: hidden in School mode');
  return issues;
}

// ---------- exporters -------------------------------------------------------------------------
export const toJson = works => JSON.stringify({ schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), works }, null, 2);

const csvCell = v => { const s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function toCsv(works) {
  const cols = ['id','title','creators','kind','categories','language','year','publisher','access','rights','rating','status','chapters','sourceUrl'];
  const rows = works.map(w => [w.id, w.title, w.creators.map(c => c.name), w.kind, w.categories, w.language, w.year, w.publisher, w.access, w.rights.status, w.rating, w.status, w.chapters, w.sourceUrl]);
  return [cols, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const q = v => v == null || v === '' ? 'null' : typeof v === 'number' ? String(v) : "'" + String(v).replace(/'/g, "''") + "'";
const arr = a => a?.length ? 'array[' + a.map(q).join(',') + ']::text[]' : "'{}'::text[]";
/** Idempotent INSERT ... ON CONFLICT statements for schema scholi_read (see sql/001). */
export function toSql(works) {
  const out = ['begin;'];
  for (const w of works) {
    out.push(`insert into scholi_read.works(id,source,source_id,source_url,title,subtitle,alt_titles,kind,language,original_language,year,publisher,description,status,chapters,volumes,cover_url,rating,access,rights_status,rights_statement,rights_license,readable,tags,subjects,harvested_at) values(${[
      q(w.id),q(w.source),q(w.sourceId),q(w.sourceUrl),q(w.title),q(w.subtitle),arr(w.altTitles),q(w.kind),q(w.language),q(w.originalLanguage),q(w.year),q(w.publisher),q(w.description),q(w.status),q(w.chapters),q(w.volumes),q(w.coverUrl),q(w.rating),q(w.access),q(w.rights.status),q(w.rights.statement),q(w.rights.license),w.readable ? q(JSON.stringify(w.readable)) + '::jsonb' : 'null',arr(w.tags),arr(w.subjects),w.harvestedAt ? q(w.harvestedAt) + '::timestamptz' : 'now()'].join(',')}) on conflict(id) do update set title=excluded.title,subtitle=excluded.subtitle,alt_titles=excluded.alt_titles,kind=excluded.kind,description=excluded.description,status=excluded.status,chapters=excluded.chapters,volumes=excluded.volumes,cover_url=excluded.cover_url,rating=excluded.rating,access=excluded.access,rights_status=excluded.rights_status,rights_statement=excluded.rights_statement,readable=excluded.readable,tags=excluded.tags,subjects=excluded.subjects,updated_at=now();`);
    out.push(`delete from scholi_read.work_creators where work_id=${q(w.id)};`);
    w.creators.forEach((c, i) => out.push(`insert into scholi_read.work_creators(work_id,position,name,role,born,died) values(${q(w.id)},${i},${q(c.name)},${q(c.role)},${q(c.born)},${q(c.died)});`));
    out.push(`delete from scholi_read.work_categories where work_id=${q(w.id)};`);
    w.categories.forEach(c => out.push(`insert into scholi_read.work_categories(work_id,category) values(${q(w.id)},${q(c)}) on conflict do nothing;`));
    out.push(`delete from scholi_read.work_identifiers where work_id=${q(w.id)};`);
    for (const [k, vs] of Object.entries(w.identifiers)) for (const v of vs) out.push(`insert into scholi_read.work_identifiers(work_id,scheme,value) values(${q(w.id)},${q(k)},${q(v)}) on conflict do nothing;`);
    out.push(`delete from scholi_read.work_links where work_id=${q(w.id)};`);
    w.links.forEach(l => out.push(`insert into scholi_read.work_links(work_id,label,url,kind) values(${q(w.id)},${q(l.label)},${q(l.url)},${q(l.kind)});`));
  }
  out.push('commit;');
  return out.join('\n') + '\n';
}

/** Suggested local call number: school-library style (FIC/COM prefix + author letters). */
export function callNumber(w) {
  const au = (w.creators[0]?.name || w.title).split(/[,\s]+/)[0].replace(/[^\p{L}]/gu, '').toUpperCase().slice(0, 3) || 'XXX';
  const prefix = COMIC_KINDS.has(w.kind) ? 'COM' : w.kind === 'picture-book' ? 'E' : ['novel','light-novel'].includes(w.kind) ? 'FIC' : w.kind === 'filipiniana' ? 'FIL' : 'REF';
  return prefix + ' ' + au;
}

/** APA 7 reference. Public-domain reprints carry "(Original work published YYYY)" when known. */
export function apaReference(w) {
  const name = n => { if (n.includes(',')) { const [s, g] = n.split(','); return s.trim() + ', ' + (g || '').trim().split(/\s+/).filter(Boolean).map(x => x[0].toUpperCase() + '.').join(' '); } const p = n.trim().split(/\s+/); return p.length === 1 ? p[0] : p.at(-1) + ', ' + p.slice(0, -1).map(x => x[0].toUpperCase() + '.').join(' '); };
  const au = w.creators.filter(c => ['author','artist'].includes(c.role)).slice(0, 20).map(c => name(c.name));
  const who = au.length === 0 ? '' : au.length === 1 ? au[0] : au.slice(0, -1).join(', ') + ', & ' + au.at(-1);
  const sentence = s => (/[.?!]$/.test(s) ? s : s + '.');
  const publisher = w.publisher || ({ gutenberg: 'Project Gutenberg', openlibrary: 'Open Library', mangadex: 'MangaDex', anilist: 'AniList', mal: 'MyAnimeList', demo: 'SCHOLI READ' }[w.source] || '');
  const head = who ? sentence(who) + ' ' : '';
  return `${head}(${w.year || 'n.d.'}). ${w.title}${w.subtitle ? ': ' + w.subtitle : ''}. ${publisher ? publisher + '. ' : ''}${w.sourceUrl || ''}`.replace(/\s+$/, '').replace(/\.\s*\.$/, '.');
}
