// SCHOLI READ studio: views, source adapters, catalogue, policies.
import { CATEGORIES, KINDS, COMIC_KINDS, normalizeWork, validateWork, toJson, toCsv, toSql, callNumber, apaReference } from '../../lib/read/schema.mjs';
import { SOURCES, PORTALS, searchAll } from '../../lib/read/sources.mjs';
import { SEED_WORKS, DEMO_WORK, DEMO_CHAPTERS } from './seed.mjs';
import { createStore, parseBookText, LANGS, escapeHtml } from '../../lib/read/core.mjs';
import { openCbz, pageBlob } from '../../lib/read/zip.mjs';
import { openEpub } from './epub.mjs';
import { createReader } from './reader.js';
import SQL1 from '../../supabase/migrations/001_scholi_read.sql';
import SQL2 from '../../supabase/migrations/002_reader_user_data.sql';

const $ = s => document.querySelector(s);
const el = (t, c, txt) => { const n = document.createElement(t); if (c) n.className = c; if (txt != null) n.textContent = txt; return n; };
const CFG = Object.assign({ api: '/api/read', agency: 'SCHOLI Nexus' }, window.SCHOLI_READ_CONFIG || {});
let store; try { store = createStore(window.localStorage); } catch { store = createStore(null); }
const toastEl = $('#toast'); let toastT = 0;
const toast = m => { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 3200); };
const reader = createReader({ store, toast });

// ---------- registry of every work seen this session ----------
const reg = new Map(); [DEMO_WORK, ...SEED_WORKS].forEach(w => reg.set(w.id, w));
const remember = w => { reg.set(w.id, w); return w; };
for (const w of Object.values(store.works())) if (!reg.has(w.id)) reg.set(w.id, w);
const prefs = () => store.prefs();
// Optional pre-harvested catalogue (scripts/harvest-read-catalog.mjs). Used when live sources are unreachable.
let STATIC = [];
const catalogReady = Promise.all(['read-catalog.json','read-modern-starter.json', 'read-modern-catalog.json'].map(p=>fetch(new URL(p,location.href),{signal:AbortSignal.timeout(5000)}).then(r=>r.ok?r.json():null).catch(()=>null))).then(items=>({ok:true,json:async()=>({works:items.flatMap(j=>j?.works||[])})})).then(r => r.ok ? r.json() : null).then(j => { if (j?.works) { STATIC = j.works.map(normalizeWork).filter(Boolean); STATIC.forEach(w => { if (!reg.has(w.id)) reg.set(w.id, w); }); } }).catch(() => {});

// ---------- helpers ----------
const PAL = [['#16296a', '#0a1536'], ['#0f2c4a', '#07152a'], ['#251a48', '#110c28'], ['#1d3068', '#0b1434'], ['#12302f', '#08191a'], ['#2e1a2c', '#150c18']];
const pal = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
const KIND_LABEL = { novel: 'Novel', 'light-novel': 'Light novel', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', webcomic: 'Webcomic', 'graphic-novel': 'Graphic novel', 'picture-book': 'Picture book', nonfiction: 'Non-fiction', academic: 'Academic', filipiniana: 'Filipiniana', other: 'Other' };
const ACCESS_LABEL = { 'read-here': ['Read here', 'read'], 'official-link': ['Official site', 'official'], 'metadata-only': ['Info only', 'meta'] };
function badge(text, cls) { return el('span', 'badge ' + (cls || ''), text); }
// Repository-maintained permission registry; never infer authorization from a catalogue URL.
const coverCacheKey='scholi-read:cover-success:v1';
const coverCacheTTL=7*86400000;
let coverCache={};
try{const raw=JSON.parse(localStorage.getItem(coverCacheKey)||'{}');if(raw&&typeof raw==='object'&&!Array.isArray(raw))coverCache=Object.fromEntries(Object.entries(raw).filter(([k,v])=>v&&typeof v.url==='string'&&Number.isFinite(v.at)&&Date.now()-v.at<coverCacheTTL).slice(0,400));}catch{}
function rememberCover(id,url){try{coverCache[id]={url,at:Date.now()};coverCache=Object.fromEntries(Object.entries(coverCache).sort((a,b)=>b[1].at-a[1].at).slice(0,400));localStorage.setItem(coverCacheKey,JSON.stringify(coverCache));}catch{}}
const failedCoverUrls=new Map();
const authorizedCovers = new Map();
// Identification thumbnails found by scripts/harvest-covers.mjs. Set "enabled": false in the file to hide them.
const referenceCovers = new Map();
const referenceCoversReady = fetch('/read-covers.json',{signal:AbortSignal.timeout(4000)}).then(r=>r.ok?r.json():null).then(j=>{if(j?.version===1&&j.enabled===true)for(const [k,v] of Object.entries(j.covers||{}))referenceCovers.set(k,v);}).catch(()=>{});
const coverPermissionsReady = Promise.all(['/read-cover-permissions.json','/api/read/cover-admin'].map(url=>fetch(url,{credentials:'same-origin',signal:AbortSignal.timeout(4000)}).then(r=>r.ok?r.json():null).catch(()=>null))).then(results=>({version:1,covers:results.flatMap(j=>j?.version===1&&Array.isArray(j.covers)?j.covers:[])})).then(j=>{
  if(j?.version!==1 || !Array.isArray(j.covers)) return;
  for(const x of j.covers.slice(0,5000)){
    if(!x || typeof x.workId!=='string' || !x.authorizer || !x.permissionReference || !x.attribution || x.scope!=='commercial-cover-display' || !/^\d{4}-\d{2}-\d{2}$/.test(x.grantedOn||'') || x.grantedOn>new Date().toISOString().slice(0,10)) continue;
    if(x.expiresOn && (!/^\d{4}-\d{2}-\d{2}$/.test(x.expiresOn)||x.expiresOn<new Date().toISOString().slice(0,10))) continue;
    try {const u=new URL(x.coverUrl);if(u.protocol!=='https:'||u.username||u.password)continue;authorizedCovers.set(x.workId,{...x,coverUrl:u.href});}catch{}
  }
}).catch(()=>{});
function cover(w) {
  const c = el('div', 'cover2'); const [c1, c2] = pal(w.id); c.style.setProperty('--c1', c1); c.style.setProperty('--c2', c2);
  const fb = el('div', 'fallback'); fb.append(el('span', null, KIND_LABEL[w.kind] || ''), el('strong', null, w.title), el('span', null, w.creators[0]?.name || '')); c.append(fb);
    fb.style.background='linear-gradient(145deg,var(--c1),var(--c2))'; fb.style.padding='12% 9%'; fb.style.boxSizing='border-box'; fb.style.overflow='hidden'; fb.style.textAlign='center'; fb.style.border='1px solid rgba(255,255,255,.22)'; fb.style.borderRadius='inherit'; fb.append(el('span',null,'SCHOLI · ORIGINAL TITLE CARD')); c.setAttribute('aria-label','Cover or original title card for '+w.title);
    const candidates = [];
  const add = raw => { try { const u = new URL(raw); if (u.protocol !== 'https:' || u.username || u.password) return; if (u.hostname === 'covers.openlibrary.org') u.searchParams.set('default','false'); if (!candidates.includes(u.href)) candidates.push(u.href); } catch {} };
  const permission = authorizedCovers.get(w.id);
  if(permission) add(permission.coverUrl);
  add(w.coverUrl);
  // Only reuse artwork from records sharing a verified catalogue identifier.
  const schemes = ['isbn','mangadex','mal','anilist','openlibrary','gutenberg'];
  const ids = (record, scheme) => {
    const values = [...(record.identifiers?.[scheme] || [])];
    if (record.source === scheme && record.sourceId) values.push(record.sourceId);
    return values.map(String).filter(Boolean);
  };
  const matched = [...reg.values()].filter(other => other.id !== w.id && other.kind === w.kind && other.coverUrl &&
    (!prefs().school || other.rating === 'general') &&
    schemes.some(scheme => ids(w,scheme).some(id => ids(other,scheme).includes(id))));
  for (const other of matched.slice(0,5)) add(other.coverUrl);

  if (w.source === 'mangadex' && w.coverUrl) add(w.coverUrl.replace(/\.512\.jpg$/, '.256.jpg'));
  if (w.source === 'gutenberg' && /^\d+$/.test(String(w.sourceId))) add('https://www.gutenberg.org/cache/epub/'+w.sourceId+'/pg'+w.sourceId+'.cover.medium.jpg');
  const isbn = (w.identifiers?.isbn || []).find(x => /^(?:\d{13}|\d{9}[\dX])$/.test(x));
  if (isbn) add('https://covers.openlibrary.org/b/isbn/'+isbn+'-M.jpg?default=false');
  const i = new Image(); i.loading = 'lazy'; i.decoding = 'async'; i.alt = 'Cover of '+w.title; i.referrerPolicy = 'no-referrer';
  let n = 0;
  const next = () => { while(n<candidates.length){const url=candidates[n++];if((failedCoverUrls.get(url)||0)>Date.now())continue;i.src=url;return;}i.remove();c.dataset.cover='unavailable'; };
  i.onload = () => { if (i.naturalWidth < 120 || i.naturalHeight < 160) { if(failedCoverUrls.size>=500)failedCoverUrls.clear();failedCoverUrls.set(i.src,Date.now()+60000);return next(); } c.dataset.cover = 'loaded'; fb.hidden = true;
    const approved=authorizedCovers.get(w.id); if(!approved || i.src!==approved.coverUrl)rememberCover(w.id,i.src); if(approved && i.src===approved.coverUrl){c.title=approved.attribution+' — permission recorded';i.alt='Cover of '+w.title+' — '+approved.attribution;}else{c.title=referenceCovers.get(w.id)?.url===i.src?'Reference thumbnail from '+referenceCovers.get(w.id).source:'Catalogue cover; display rights not independently verified';} };
  i.onerror = () => { if(failedCoverUrls.size>=500)failedCoverUrls.clear();failedCoverUrls.set(i.src,Date.now()+60000);next(); };
  Promise.all([coverPermissionsReady,referenceCoversReady]).then(()=>{
    const approved=authorizedCovers.get(w.id);
    if(['manga','manhwa','manhua','webcomic','light-novel'].includes(w.kind)){candidates.splice(0,candidates.length);if(approved)add(approved.coverUrl);}
    const reference=referenceCovers.get(w.id);if(reference)add(reference.url);

    const cached=coverCache[w.id];if(cached&&Date.now()-cached.at<coverCacheTTL){const pos=candidates.indexOf(cached.url);if(pos>0){candidates.splice(pos,1);candidates.unshift(cached.url);}}
    if(approved){const idx=candidates.indexOf(approved.coverUrl);if(idx>=0)candidates.splice(idx,1);candidates.unshift(approved.coverUrl);}
    if(candidates.length){c.prepend(i);next();}else c.dataset.cover='unavailable';
  });
return c;
}
function card(w) {
  remember(w); const b = el('button', 'card'); b.type = 'button'; b.dataset.id = w.id; b.setAttribute('aria-label', `${w.title}${w.creators[0] ? ' by ' + w.creators[0].name : ''}, ${KIND_LABEL[w.kind]}, ${ACCESS_LABEL[w.access][0]}`);
  const c = cover(w); const pr = store.progress(w.id); if (pr) { const p = el('div', 'prog'), i = el('i'); i.style.width = Math.max(4, Math.round((pr.ratio || 0) * 100)) + '%'; p.append(i); c.append(p); }
  const row = el('div', 'row'); row.append(badge(...ACCESS_LABEL[w.access]), badge(KIND_LABEL[w.kind]));
  b.append(c, el('div', 't', w.title), el('div', 'a', w.creators.map(x => x.name).join(', ') + (w.year ? ' · ' + w.year : '')), row); b.onclick = () => showDetail(w.id); return b;
}
const grid = ws => { const g = el('div', 'grid'); ws.forEach(w => g.append(card(w))); return g; };
const rail = ws => { const g = el('div', 'rail2'); ws.forEach(w => g.append(card(w))); return g; };
function section(title, sub, node) { const s = el('section', 'section'); const h = el('header'); const d = el('div'); d.append(el('h2', 'sec', title)); if (sub) d.append(el('p', 'sub', sub)); h.append(d); s.append(h); if (node) s.append(node); return s; }
function skeletons(n = 6) { const g = el('div', 'rail2'); for (let i = 0; i < n; i++) { const s = el('div', 'skeleton'); s.style.flex = '0 0 10.5rem'; g.append(s); } return g; }
const notice = (m, err) => el('p', 'notice' + (err ? ' err' : ''), m);
const download = (name, text, type = 'text/plain') => { const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
const copy = async (t, m = 'Copied') => { try { await navigator.clipboard.writeText(t); toast(m); } catch { toast('Copy blocked by the browser'); } };

// ---------- live catalogue (direct, then server fallback) ----------
const ttl = 6 * 3600e3;
function cacheGet(k) { try { const v = JSON.parse(localStorage.getItem('scholi-read:v1:cache:' + k)); if (v && Date.now() - v.at < ttl) return v.works; } catch { /* no cache */ } return null; }
function cacheSet(k, works) { try { localStorage.setItem('scholi-read:v1:cache:' + k, JSON.stringify({ at: Date.now(), works })); } catch { /* quota */ } }
async function serverCatalog(source, o) { const u = new URL(CFG.api + '/catalog', location.href); u.searchParams.set('source', source); for (const [k, v] of Object.entries({ q: o.q, kind: o.kind, page: o.page, schoolMode: o.schoolMode })) if (v != null && v !== '') u.searchParams.set(k, v); const tok = unlockGet(); const r = await fetch(u, tok ? { headers: { 'x-scholi-school-unlock': tok } } : undefined); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); return (j.works || []).map(normalizeWork).filter(Boolean); }
const readProviderCooldown = new Map();
const readPending = new Map();
async function live(sources,o,key){
 await catalogReady;
 const school=prefs().school, k=key&&key+'|'+school;
 const q=String(o.q||'').normalize('NFKC').toLowerCase().trim();
 const modern=['manga','manhwa','manhua','webcomic','light-novel'];
 const local=STATIC.filter(w=>(!o.kind||w.kind===o.kind)&&(sources.includes(w.source)||(['wikidata','publisher-directory'].includes(w.source)&&modern.includes(w.kind)))&&(!q||[w.title,...w.creators.map(c=>c.name)].join(' ').normalize('NFKC').toLowerCase().includes(q))&&(!school||w.rating==='general'));
 const merge=ws=>[...new Map([...local,...ws].filter(w=>!school||w.rating==='general').map(w=>[w.id,w])).values()].slice(0,Math.min(100,Math.max(24,Number(o.limit)||24)));
 const cached=k&&cacheGet(k);if(cached)return {works:merge(cached.filter(w=>!['mangadex','mal','anilist'].includes(w.source))),errors:{},cached:true};
 // Commercial catalogue uses independently acquired metadata; restricted providers require separate permission.
 const active=sources.filter(s=>!['mangadex','mal','anilist'].includes(s)&&(readProviderCooldown.get(s)||0)<=Date.now());
 if(!active.length)return {works:merge([]),errors:{},offline:true};
 const pendingKey=JSON.stringify([active,o,school]);
 if(readPending.has(pendingKey))return readPending.get(pendingKey);
 const task=(async()=>{let r;try{r=await searchAll(active,{...o,schoolMode:school},{fallback:serverCatalog,signal:AbortSignal.timeout(8000)});}catch{r={works:[],errors:Object.fromEntries(active.map(s=>[s,'Temporarily unavailable']))};}
 for(const s of Object.keys(r.errors||{}))readProviderCooldown.set(s,Date.now()+120000);
 if(k&&r.works.length)cacheSet(k,r.works);
 return {...r,works:merge(r.works),offline:!r.works.length&&local.length>0};
 })();readPending.set(pendingKey,task);try{return await task;}finally{readPending.delete(pendingKey);}
}
const errText = e => Object.entries(e).map(([s, m]) => `${SOURCES[s]?.label || s}: ${m}`).join(' · ');

// ---------- views ----------
const view = $('#view'); let routeToken = 0;
const CATS = [['novels', 'Novels', 'Aa', ['gutenberg', 'openlibrary'], 'novel'], ['manga', 'Manga', '漫', ['mangadex', 'mal'], 'manga'], ['manhwa', 'Manhwa', '한', ['mangadex', 'mal'], 'manhwa'], ['manhua', 'Manhua', '中', ['mangadex', 'mal'], 'manhua'],
  ['webcomics', 'Webcomics', '▦', ['mangadex'], 'webcomic'], ['graphic-novels', 'Graphic novels', '◧', ['openlibrary'], 'graphic-novel'], ['light-novels', 'Light novels', '軽', ['mal', 'anilist'], 'light-novel'], ['classic-comics', 'Classic comics', '◫', ['iacomics'], 'graphic-novel'], ['open-art', 'Open art', '✧', ['commons'], 'other'], ['picture-books', 'Picture books', '✦', ['gutenberg'], 'picture-book'],
  ['filipiniana', 'Filipiniana', 'Ph', ['gutenberg', 'openlibrary'], 'filipiniana'], ['academic', 'Academic', '§', ['openlibrary'], 'academic']];
const inCat = slug => [...reg.values()].filter(w => w.categories.includes(slug));

function featuredRead(w) {
  const panel = el('section','featured-read');
  panel.setAttribute('aria-label','Featured reading');
  const info = el('div');
  info.append(el('span','eyebrow','Featured reading'),el('h2',null,w.title),el('p','sub',w.creators.map(x=>x.name).join(', ')),el('p',null,(w.description || 'Discover this title and explore its catalogue record.').slice(0,240)));
  const actions = el('div','actions');
  const detail = el('button','btn','Explore title'); detail.type='button'; detail.onclick=()=>showDetail(w.id); actions.append(detail);
  if(w.access==='read-here'){const read=el('button','btn ghost','Read now');read.type='button';read.onclick=()=>openWork(w);actions.append(read);}
  info.append(actions); panel.append(cover(w),info); return panel;
}
function renderHome() {
  const f = document.createDocumentFragment(), hero = el('section', 'hero2'), pf = prefs();
  hero.append(Object.assign(el('span', 'eyebrow'), { textContent: 'SCHOLI Nexus' }), el('h1', null, 'SCHOLI READ'), el('p', 'lede', 'Discover. Read. Translate. Explore.'));
  const form = el('form', 'search'); form.setAttribute('role', 'search'); const inp = el('input'); inp.type = 'search'; inp.placeholder = matchMedia('(max-width:640px)').matches ? 'Search titles, authors…' : 'Search novels, manga, manhwa, webcomics, Filipiniana...'; inp.setAttribute('aria-label', 'Search the catalogue'); inp.maxLength = 120; const go = el('button', 'btn', 'Search'); go.type = 'submit'; form.append(inp, go);
  form.onsubmit = e => { e.preventDefault(); if (inp.value.trim()) location.hash = '#/search/' + encodeURIComponent(inp.value.trim()); };
  hero.append(form);
  if (pf.school) hero.append(notice('School mode is on: only titles rated suitable for all ages are listed. Open Settings to change this.'));
  f.append(hero);
  const featured = [...reg.values()].filter(w => w.coverUrl && (!pf.school || w.rating === 'general') && w.id !== DEMO_WORK.id);
  if(featured.length) f.append(featuredRead(featured[0]));
  const t = el('div', 'tiles'); CATS.forEach(([slug, label, glyph], i) => { const a = el('a', 'tile'); a.href = '#/browse/' + slug; const [c1, c2] = PAL[i % PAL.length]; a.style.setProperty('--c1', c1); a.style.setProperty('--c2', c2); const n = inCat(slug).length; a.append(el('span', 'glyph', glyph), el('b', null, label), el('small', null, n ? n + ' catalogue records' : 'Browse the live catalogue')); t.append(a); });
  f.append(section('Explore your next story', null, t));
  const prog = store.allProgress().map(p => reg.get(p.id)).filter(w=>w&&(!prefs().school||w.rating==='general')).slice(0, 12); if (prog.length) f.append(section('Continue reading', 'Pick up exactly where you left off.', rail(prog)));
  f.append(section('Read free here', 'Public-domain and open-licence works you can open right now.', rail([DEMO_WORK, ...SEED_WORKS.slice(0, 14)])));
  const liveRails = [['manga', 'Popular manga'], ['manhwa', 'Popular manhwa'], ['manhua', 'Popular manhua']];
  for (const [kind, title] of liveRails) { const holder = el('div'); holder.append(skeletons(6)); f.append(section(title, 'Catalogue records from open sources. Titles link to their official publisher or platform.', holder)); loadRail(holder, kind); }
  view.append(f);
}
async function loadRail(holder, kind) {
  await catalogReady;
  const localTitles=STATIC.filter(w=>w.kind===kind&&(!prefs().school||w.rating==='general')).slice(0,14);
  if(localTitles.length){holder.textContent='';holder.append(rail(localTitles));return;}

  const my = routeToken;
  try { const r = await live(['anilist','mangadex','mal'], { kind, limit: 12 }, 'rail-' + kind); if (my !== routeToken) return; holder.textContent = ''; if (r.works.length) holder.append(rail(r.works.slice(0, 14))); else holder.append(notice(Object.keys(r.errors).length ? 'Live catalogue unavailable right now. ' + errText(r.errors) : 'No titles matched School mode right now.', !!Object.keys(r.errors).length)); if (Object.keys(r.errors).length && r.works.length) holder.append(notice('Some sources failed: ' + errText(r.errors))); }
  catch (e) { if (my === routeToken) { holder.textContent = ''; holder.append(notice('Live catalogue unavailable: ' + e.message, true)); } }
}

async function renderSearch(q, kindFilter = '') {
  const sources = Object.keys(SOURCES); const sel = new Set(sources); const f = el('div'); f.append(el('h2', 'sec', 'Results for “' + q + '”'));
  const chips = el('div', 'chips'); sources.forEach(s => { const c = el('button', 'chip', SOURCES[s].label); c.type = 'button'; c.setAttribute('aria-pressed', 'true'); c.onclick = () => { sel.has(s) ? sel.delete(s) : sel.add(s); c.setAttribute('aria-pressed', String(sel.has(s))); run(); }; chips.append(c); });
  const kinds = el('div', 'chips'); [['', 'All types'], ...KINDS.filter(k => k !== 'other').map(k => [k, KIND_LABEL[k]])].forEach(([k, l]) => { const c = el('button', 'chip', l); c.type = 'button'; c.setAttribute('aria-pressed', String(k === kindFilter)); c.onclick = () => { kindFilter = k; kinds.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === c))); run(); }; kinds.append(c); });
  const portals = el('div', 'chips'); portals.append(el('span', 'muted', 'Also search on their own sites: '));
  PORTALS.forEach(pt => { const a = el('a', 'chip', pt.label + ' ↗'); a.href = pt.search(q); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = pt.note; portals.append(a); });
  const out = el('div'); f.append(chips, kinds, portals, out); view.append(f);
  const local = () => [...reg.values()].filter(w => (w.title + ' ' + w.creators.map(c => c.name).join(' ')).toLowerCase().includes(q.toLowerCase()) && (!kindFilter || w.kind === kindFilter) && w.source !== 'mangadex' && w.source !== 'anilist' && w.source !== 'mal' || false);
  let seq = 0;
  async function run() {
    const my = ++seq; out.textContent = ''; out.append(skeletons(6));
    const loc = local().filter(w => w.access === 'read-here'); const r = await live([...sel], { q, kind: kindFilter, limit: 24 }).catch(e => ({ works: [], errors: { all: e.message } })); if (my !== seq) return;
    out.textContent = ''; const seen = new Set(loc.map(w => w.id)); let ws = [...loc, ...r.works.filter(w => !seen.has(w.id))].filter(w => !kindFilter || w.kind === kindFilter); if (prefs().school) ws = ws.filter(w => w.rating === 'general');
    if (Object.keys(r.errors).length) out.append(notice('Some sources could not be reached: ' + errText(r.errors), true));
    out.append(ws.length ? grid(ws) : notice('No matching titles' + (prefs().school ? ' in School mode. Try Settings → School mode if a librarian needs to review more.' : '.')));
  }
  run();
}

async function renderBrowse(slug) {
  const c = CATS.find(x => x[0] === slug); if (!c) return renderHome(); const [, label, , sources, kind] = c; let page = 1;
  const f = el('div'); f.append(el('h2', 'sec', label), el('p', 'sub', CATEGORIES.find(x => x.slug === slug)?.label + ' — free-to-read titles first, then live catalogue records.'));
  const local = inCat(slug); if (local.length) f.append(section('Free to read here', null, grid(local)));
  const holder = el('div'); const more = el('button', 'btn ghost', 'Load more'); more.type = 'button'; const sec = section('From the open catalogues', 'Info-only titles open their official publisher or platform.', holder); f.append(sec); view.append(f);
  async function load() { more.disabled = true; const sk = skeletons(4); holder.append(sk); const extra = slug === 'filipiniana' ? { q: page === 1 ? 'Philippines' : 'Philippines' } : slug === 'picture-books' ? { q: 'children' } : slug === 'academic' ? { q: 'subject:"education"' } : {};
    const r = await live(sources, { kind, page, limit: 24, ...extra }).catch(e => ({ works: [], errors: { all: e.message } })); sk.remove(); const have = new Set(local.map(w => w.id)); let ws = r.works.filter(w => !have.has(w.id) && (slug !== 'webcomics' || w.kind === 'webcomic' || true));
    if (!holder.querySelector('.grid')) holder.append(el('div', 'grid')); ws.forEach(w => holder.querySelector('.grid').append(card(w))); if (Object.keys(r.errors).length) holder.append(notice('Some sources failed: ' + errText(r.errors), true)); if (!ws.length && page === 1 && !Object.keys(r.errors).length) holder.append(notice('Nothing to show here in School mode.'));
    more.disabled = false; if (ws.length && !more.isConnected) sec.append(more); page++; }
  more.onclick = load; load();
}

function renderShelf() {
  const f = el('div'); f.append(el('h2', 'sec', 'My shelf'), el('p', 'sub', 'Saved on this device. Your place in every book is remembered automatically.'));
  const prog = store.allProgress(); const items = prog.map(p => ({ p, w: reg.get(p.id) })).filter(x => x.w);
  if (items.length) f.append(section('Continue reading', null, rail(items.map(x => x.w))));
  { const tr = store.allTracks().filter(t => t.status === 'reading' || t.status === 'hold').map(t => ({ t, w: reg.get(t.id) || (store.works()[t.id] && normalizeWork(store.works()[t.id])) })).filter(x => x.w); if (tr.length) f.append(section('Reading on official sites', 'Titles you follow elsewhere. Open one to see your chapter and continue.', rail(tr.map(x => x.w)))); }
  const shelf = Object.values(store.shelf()).map(s => reg.get(s.work?.id || '') || (s.work && normalizeWork(s.work))).filter(Boolean); if (shelf.length) f.append(section('Saved for later', null, grid(shelf)));
  const bms = store.bookmarks(); if (bms.length) { const t = el('table', 'tbl'); t.innerHTML = '<thead><tr><th>Title</th><th>Where</th><th>Note</th><th></th></tr></thead>'; const tb = el('tbody'); bms.sort((a, b) => b.at - a.at).forEach(m => { const w = reg.get(m.work); const tr = el('tr'); tr.append(el('td', null, w?.title || m.work), el('td', null, `${m.label || 'Chapter ' + (m.chapter + 1)} · p.${m.page + 1}`), el('td', null, m.note || '')); const td = el('td'); const o = el('button', 'btn sm', 'Open'); o.onclick = () => w && openWork(w, { chapter: m.chapter, page: m.page, ratio: m.ratio }); td.append(o); tr.append(td); tb.append(tr); }); t.append(tb); f.append(section('Bookmarks', null, t)); }
  if (!items.length && !shelf.length && !bms.length) f.append(notice('Nothing here yet. Open a book or comic and it will appear on your shelf.'));
  // local files
  const d = el('div', 'drop'); d.append(el('p', null, 'Drop your own files here or choose them: CBZ, EPUB, PDF, TXT, or page images. Files are read on this device only and are never uploaded.'));
  const rights = el('select'); [['owned', 'I own this file'], ['licensed', 'I am licensed to read it'], ['public-domain', 'It is public domain']].forEach(([v, l]) => { const o = el('option', null, l); o.value = v; rights.append(o); }); rights.setAttribute('aria-label', 'Rights declaration');
  const inp = el('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.cbz,.zip,.epub,.pdf,.txt,.md,image/png,image/jpeg,image/webp,image/gif,image/avif'; inp.setAttribute('aria-label', 'Choose files to read');
  const go = fl => openLocal([...fl], rights.value).catch(e => toast(e.message)); inp.onchange = () => go(inp.files);
  d.ondragover = e => { e.preventDefault(); d.classList.add('over'); }; d.ondragleave = () => d.classList.remove('over'); d.ondrop = e => { e.preventDefault(); d.classList.remove('over'); go(e.dataTransfer.files); };
  const rr = el('div', 'actions'); rr.append(rights, inp); d.append(rr); f.append(section('Read your own files', 'Only open material you are allowed to read. SCHOLI READ never fetches or unlocks protected content.', d));
  const bk = el('div', 'actions'); const ex = el('button', 'btn ghost', 'Back up shelf & bookmarks'); ex.onclick = () => download('scholi-read-backup.json', store.export(), 'application/json'); const im = el('input'); im.type = 'file'; im.accept = 'application/json'; im.setAttribute('aria-label', 'Restore a backup'); im.onchange = async () => { try { const r = store.import(await im.files[0].text()); toast(`Restored ${r.progress} books and ${r.bookmarks} bookmarks`); route(); } catch (e) { toast(e.message); } }; bk.append(ex, im); f.append(section('Backup', 'Move your reading progress to another device.', bk));
  view.append(f);
}

function renderCatalogue() {
  const f = el('div'), ws = [...reg.values()]; f.append(el('h2', 'sec', 'Catalogue & data'), el('p', 'sub', 'Every record is a plain JSON “work” with a fixed category taxonomy, mirrored by the SQL schema scholi_read. Export it, check its quality, or load it into Supabase.'));
  const bar = el('div', 'actions'); [['Export JSON', () => download('scholi-read-catalogue.json', toJson(ws), 'application/json')], ['Export CSV', () => download('scholi-read-catalogue.csv', toCsv(ws), 'text/csv')], ['Export SQL inserts', () => download('scholi-read-catalogue.sql', toSql(ws))], ['Schema SQL (001)', () => download('001_scholi_read.sql', SQL1)], ['User-data SQL (002)', () => download('002_reader_user_data.sql', SQL2)]].forEach(([l, fn]) => { const b = el('button', 'btn ghost sm', l); b.onclick = fn; bar.append(b); }); f.append(bar);
  const tree = el('div', 'panel glass'); tree.append(el('h3', null, 'Categories')); const ul = el('ul'); CATEGORIES.forEach(c => { const n = ws.filter(w => w.categories.includes(c.slug)).length; const li = el('li', null, `${c.parent ? '— ' : ''}${c.label}: ${n}`); li.style.marginLeft = c.parent ? '1rem' : '0'; ul.append(li); }); tree.append(ul); f.append(tree);
  const issues = ws.map(w => ({ w, i: validateWork(w) })); const bad = issues.filter(x => x.i.some(i => i.level !== 'info'));
  const t = el('table', 'tbl'); t.innerHTML = '<thead><tr><th>Title</th><th>Kind</th><th>Categories</th><th>Access</th><th>Rights</th><th>Rating</th><th>Call no.</th><th>Quality</th></tr></thead>'; const tb = el('tbody');
  issues.slice(0, 300).forEach(({ w, i }) => { const tr = el('tr'); const a = el('a', null, w.title); a.href = '#'; a.onclick = e => { e.preventDefault(); showDetail(w.id); }; const td = el('td'); td.append(a); const q = el('td'); i.filter(x => x.level !== 'info').forEach(x => q.append(el('div', x.level === 'error' ? 'e' : 'w', x.field + ': ' + x.msg))); if (!q.childNodes.length) q.textContent = 'OK'; tr.append(td, el('td', null, KIND_LABEL[w.kind]), el('td', null, w.categories.join(', ')), el('td', null, w.access), el('td', null, w.rights.status), el('td', null, w.rating), el('td', null, callNumber(w)), q); tb.append(tr); }); t.append(tb);
  const wrap = el('div', 'panel glass'); wrap.style.overflow = 'auto'; wrap.append(el('p', 'sub', `${ws.length} records in this session · ${bad.length} need attention. Records appear here as you browse and search.`), t); f.append(el('div', null, ''), wrap); view.append(f);
}

function renderPolicies() {
  const d = el('div', 'panel glass policy'); d.innerHTML = `<h2 class="sec">Reading policies & standards</h2><p class="sub">SCHOLI Nexus · SCHOLI READ</p>
<h3>1. What can be read here</h3><ul><li><b>Read here</b>: public-domain books, open-licence works, the library's own material, and files you upload yourself (read on your device only).</li><li><b>Official site</b>: the record is a catalogue entry. The title opens on the publisher's or platform's own website, where the creators are paid.</li><li><b>Info only</b>: bibliographic details with no reading link.</li></ul>
<p>The database enforces this: a work cannot be marked “read here” unless its rights status is public-domain, open-licence, user-upload or institutional.</p>
<h3>2. Sources and what we will not do</h3><ul><li>Records come from open catalogues: Open Library, Project Gutenberg (via Gutendex), MangaDex, AniList, MyAnimeList (via Jikan), Wikimedia Commons and the Internet Archive comic collections. Only metadata and cover thumbnails are used; clicking a title opens the official page. Digital Comic Museum, Comic Book Plus, Standard Ebooks, Pepper&amp;Carrot and Taddy are offered as search links to their own sites. Creator-authorised feeds are accepted only with a named authoriser, date and scope.</li><li>SCHOLI READ does not copy chapters from scanlation or aggregator sites, bypass paywalls or DRM, or ship downloaders for commercial platforms.</li><li>Takedown or correction requests: gslibrary@ssam.edu.ph. A record is hidden on request while it is checked.</li></ul>
<h3>3. School mode (child safety)</h3><p>On by default. Only titles rated “general” are listed. MangaDex titles are requested with the safe content rating; AniList and MyAnimeList titles are rated from their genres and tags, so anything adult-flagged, suggestive-leaning or unrated stays hidden. These ratings are automatic and are not a substitute for librarian review.</p>
<h3>4. Catalogue standard</h3><ul><li>One custom JSON record per work (schema v1) with fixed categories: Fiction (Novels, Light novels, Picture books), Comics (Manga, Manhwa, Manhua, Webcomics, Graphic novels), Non-fiction (Academic), Filipiniana, Classics.</li><li>Fields: title and alternative titles, creators with roles, language and original language, year, publisher, description, status, chapters, rating, access level, rights status and statement, identifiers (ISBN is checksum-verified), links and source provenance.</li><li>Suggested local call numbers (FIC, COM, E, FIL, REF + author letters) and APA 7 references are generated for each record. A cataloguer should check them before they are used in the circulation system.</li><li>The same model is a Postgres schema (<code>scholi_read</code>) with row-level security; see the Catalogue page.</li></ul>
<h3>5. Privacy</h3><p>No accounts, tracking or analytics. Your place, bookmarks, shelf and settings stay in this browser. Backups are files you control. Network requests go only to the catalogue sources above, the translation provider you choose, and fonts/scripts from Google Fonts, cdnjs and jsDelivr.</p>
<h3>6. Translation</h3><p>Order of use: your browser's on-device translator, then the library server, then a public fallback service. Text from the page may be sent to the server or the public service when the on-device translator cannot handle the language pair. Speech-bubble text is read with OCR when a page has no text layer, so accuracy depends on print quality. Treat translations as a reading aid.</p>
<h3>7. Accessibility</h3><ul><li>Full keyboard control: ←/→ pages, Space next, [ ] chapters, T translate, D light/dim, B bookmark, C panel, F full screen, Esc close.</li><li>Four reading themes plus Auto (follows your device and the time of day), a brightness dimmer and a warm-light filter.</li><li>Easy-read font option, adjustable text size, spacing and column width. Animations respect “reduce motion”.</li></ul>
<h3>8. Terms of the data sources</h3><p>Open Library data is CC0. Project Gutenberg books are public domain in the United States. The MangaDex, AniList and Jikan APIs have their own terms; this edition uses them for non-commercial education. Confirm each service's terms before enabling SCHOLI READ in the commercial edition.</p>`; view.append(d);
}

// ---------- detail dialog ----------
const dlg = $('#dlg');
const volumeDirectory=fetch('/read-volume-links.json',{signal:AbortSignal.timeout(4000)}).then(r=>r.ok?r.json():null).catch(()=>null);
function volumePanel(w){
 const box=el('div');box.append(el('h3',null,'Volumes, editions and chapters'));
 const totals=[w.volumes? w.volumes+' volumes':null,w.chapters?w.chapters+' chapters':null].filter(Boolean);
 if(totals.length)box.append(el('p','sub',totals.join(' · ')+' (catalogue reported)'));
 volumeDirectory.then(j=>{
 const entries=j?.works?.[w.id];const links=Array.isArray(entries)?entries:[];const seen=new Set();
 for(const [kind,label] of [['volume','Volumes and editions'],['chapter','Chapters and episodes']]){
 const section=el('div');let count=0;
 for(const x of links.slice(0,300)){if((x.kind==='chapter'?'chapter':'volume')!==kind)continue;try{const u=new URL(x.url);if(u.protocol!=='https:'||u.username||u.password||!x.label||!x.verifiedOn||seen.has(u.href))continue;seen.add(u.href);const a=el('a','btn ghost',String(x.label)+' ↗');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';const item=el('div');item.style.cssText='display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:.35rem 0';item.append(a);
 const key='scholi:read:unit-progress:v1:'+encodeURIComponent(w.id);const unit=u.href;
 const load=()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{return {};}};
 const update=(field)=>{try{const state=load();const old=state[unit]||{};state[unit]={...old,label:String(x.label),kind, [field]:field==='lastOpened'?Date.now():!old[field]};localStorage.setItem(key,JSON.stringify(state));refresh();}catch{status.textContent='Progress could not be saved on this device.';}};
 const bookmark=el('button','btn ghost');bookmark.type='button';const done=el('button','btn ghost');done.type='button';const status=el('span','sub');
 const refresh=()=>{const v=load()[unit]||{};bookmark.textContent=v.bookmarked?'Bookmarked ✓':'Bookmark';done.textContent=v.completed?'Completed ✓':'Mark complete';bookmark.setAttribute('aria-pressed',String(!!v.bookmarked));done.setAttribute('aria-pressed',String(!!v.completed));status.textContent=v.lastOpened?'Last opened '+new Date(v.lastOpened).toLocaleDateString():'';};
 bookmark.onclick=()=>update('bookmarked');done.onclick=()=>update('completed');a.addEventListener('click',()=>update('lastOpened'));refresh();item.append(bookmark,done,status);section.append(item);count++;}catch{}}
 if(count){box.append(el('h4',null,label),section);}
 }
 if(!seen.size)box.append(el('p','sub','Individual publisher links have not yet been verified.'));
 const off=w.links.find(l=>l.kind==='official');if(off){const a=el('a','btn ghost','Browse on official publisher site ↗');a.href=off.url;a.target='_blank';a.rel='noopener noreferrer';box.append(a);}
 });return box;
}
function showDetail(id) {
  const w = reg.get(id); if (!w || (prefs().school && w.rating !== 'general')) return; const b = $('#dlgBody'); b.textContent = ''; const wrap = el('div', 'detail'); const left = el('div'); left.append(cover(w)); const right = el('div');
  right.append(el('h3', null, w.title)); if (w.subtitle) right.append(el('div', 'by', w.subtitle)); right.append(el('div', 'by', w.creators.map(c => c.name + (c.role !== 'author' ? ` (${c.role})` : '')).join(', ') || 'Unknown creator'));
  const row = el('div', 'row'); row.style.display = 'flex'; row.style.gap = '.4rem'; row.append(badge(...ACCESS_LABEL[w.access]), badge(KIND_LABEL[w.kind]), badge('Rated ' + w.rating)); right.append(row);
  if (w.description) { const p = el('p', null, w.description.slice(0, 900)); p.style.fontSize = '.88rem'; right.append(p); }
  const dl = el('dl', 'fields'); const F = (k, v) => { if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) { dl.append(el('dt', null, k), el('dd', null, Array.isArray(v) ? v.join(', ') : String(v))); } };
  F('Year', w.year); F('Language', [w.language, w.originalLanguage && w.originalLanguage !== w.language ? 'original: ' + w.originalLanguage : ''].filter(Boolean).join(' · ')); F('Status', w.status !== 'unknown' ? w.status + (w.chapters ? ` · ${w.chapters} chapters` : '') : ''); F('Publisher', w.publisher);
  F('Categories', w.categories.map(c => CATEGORIES.find(x => x.slug === c)?.label || c)); F('Call number', callNumber(w)); F('Rights', w.rights.status + (w.rights.statement ? ' — ' + w.rights.statement : '')); F('Subjects', w.subjects.slice(0, 6)); F('Tags', w.tags.slice(0, 10)); F('Source', w.source + (w.harvestedAt ? ' · ' + w.harvestedAt.slice(0, 10) : '')); right.append(dl); right.append(volumePanel(w));
  const ac = el('div', 'actions');
  if (w.access === 'read-here') { const r = el('button', 'btn', store.progress(w.id) ? 'Continue reading' : 'Read now'); r.onclick = () => { dlg.close(); openWork(w); }; ac.append(r); }
  w.links.filter(l => l.kind !== 'info').forEach(l => { const a = el('a', 'btn' + (w.access === 'read-here' ? ' ghost' : ''), l.label + ' ↗'); a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; ac.append(a); });
  if (w.access !== 'read-here') { const off = w.links.find(l => l.kind === 'official'); if (off) right.append(trackerBlock(w, off, id)); }
  const sv = store.shelf()[w.id]; const s = el('button', 'btn ghost', sv ? 'Remove from shelf' : 'Save to shelf'); s.onclick = () => { store.setShelf(w, sv ? null : 'saved', w); store.rememberWork(w); toast(sv ? 'Removed' : 'Saved to My shelf'); showDetail(id); }; ac.append(s);
  const ap = el('button', 'btn ghost', 'Copy APA 7 reference'); ap.onclick = () => copy(apaReference(w), 'Reference copied'); ac.append(ap); right.append(ac);
  const info = w.links.find(l => l.kind === 'info'); if (info) { const a = el('a', null, 'Catalogue record at ' + w.source + ' ↗'); a.href = info.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.fontSize = '.78rem'; right.append(a); }
  const det = el('details'); det.append(el('summary', null, 'Catalogue record (JSON)')); const pre = el('pre', 'rec', JSON.stringify(w, null, 2)); const rb = el('div', 'actions'); [['Copy JSON', () => copy(JSON.stringify(w, null, 2))], ['Copy SQL', () => copy(toSql([w]))], ['Download JSON', () => download(w.id.replace(/[^\w.-]/g, '_') + '.json', JSON.stringify(w, null, 2), 'application/json')]].forEach(([l, fn]) => { const x = el('button', 'btn ghost sm', l); x.onclick = fn; rb.append(x); }); det.append(pre, rb); right.append(det);
  wrap.append(left, right); b.append(wrap); if (!dlg.open) dlg.showModal();
}
function trackerBlock(w, off, id) {
  const box = el('div', 'tracker'); const t = store.track(w.id) || { status: 'plan', chapter: 0 }; const total = w.chapters || 0;
  const save = (patch) => { const n = { ...(store.track(w.id) || { status: 'plan', chapter: 0 }), ...patch }; if (total && n.chapter >= total) n.status = 'completed'; store.setTrack(w.id, n); store.setShelf(w, 'saved', w); store.rememberWork(w); showDetail(id); };
  const row = el('div', 'actions'); const sel = el('select'); sel.setAttribute('aria-label', 'Reading status'); [['plan', 'Plan to read'], ['reading', 'Currently reading'], ['completed', 'Completed'], ['hold', 'On hold']].forEach(([v, l]) => { const o = el('option', null, l); o.value = v; if (v === t.status) o.selected = true; sel.append(o); }); sel.onchange = () => save({ status: sel.value });
  const num = el('input'); num.type = 'number'; num.min = 0; num.max = total || 99999; num.value = t.chapter; num.setAttribute('aria-label', 'Chapters read'); num.style.width = '5.5rem'; num.onchange = () => save({ chapter: +num.value, status: t.status === 'plan' ? 'reading' : t.status });
  row.append(sel, el('span', 'sub', 'Chapter'), num, el('span', 'sub', total ? '/ ' + total : '')); box.append(row);
  if (total) { const bar = el('div', 'bar'); const f = el('i'); f.style.width = Math.min(100, Math.round(t.chapter / total * 100)) + '%'; bar.append(f); box.append(bar, el('div', 'sub', `${Math.max(0, total - t.chapter)} chapters remaining · ${Math.min(100, Math.round(t.chapter / total * 100))}% complete`)); }
  const go = el('a', 'btn', (t.chapter ? `Continue: chapter ${t.chapter + 1}` : 'Start reading') + ' on ' + off.label + ' ↗'); go.href = off.url; go.target = '_blank'; go.rel = 'noopener noreferrer'; go.onclick = () => { if (!store.track(w.id)) { store.setTrack(w.id, { status: 'reading', chapter: 0 }); store.setShelf(w, 'saved', w); store.rememberWork(w); } };
  const mk = el('button', 'btn ghost', `Mark chapter ${t.chapter + 1} as read`); mk.onclick = () => save({ chapter: t.chapter + 1, status: 'reading' });
  const act = el('div', 'actions'); act.append(go, mk); box.append(act, el('p', 'sub', 'The official site opens at the title page. Your chapter number is saved on this device; sites do not let us jump to a chapter.')); return box;
}
$('#dlgX').onclick = () => dlg.close(); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

// ---------- book adapters ----------
const GUT_PROXY = () => CFG.api + '/text?src=gutenberg&id=';
async function resolveGutenbergId(w) {
  if (w.readable?.id) return w.readable.id; const q = w.readable?.query || w.title; const r = await fetch('https://gutendex.com/books/?search=' + encodeURIComponent(q)); if (!r.ok) throw new Error('Gutendex HTTP ' + r.status);
  const j = await r.json(), want = w.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); const hit = (j.results || []).find(b => b.copyright !== true && b.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').includes(want.split(' ').slice(0, 3).join(' '))) || (j.results || []).find(b => b.copyright !== true);
  if (!hit) throw new Error('Not found on Project Gutenberg'); return String(hit.id);
}
async function gutenbergBook(w) {
  const id = await resolveGutenbergId(w); let text = null, why = '';
  for (const u of [GUT_PROXY() + id, `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`, `https://www.gutenberg.org/ebooks/${id}.txt.utf-8`]) { try { const r = await fetch(u); if (r.ok) { const t = await r.text(); if (t.length > 2000) { text = t; break; } } else why = 'HTTP ' + r.status; } catch (e) { why = e.message; } }
  if (!text) throw Object.assign(new Error('The text could not be fetched here (' + why + '). Open it on Project Gutenberg, or download the .txt/.epub and open it from My shelf.'), { link: 'https://www.gutenberg.org/ebooks/' + id });
  const chs = parseBookText(text); return { kind: 'text', lang: w.language || 'en', chapters: chs.map(c => ({ title: c.title })), getChapter: async i => ({ paras: chs[i].paras }) };
}
const demoBook = () => ({ kind: 'images', lang: 'en', chapters: DEMO_CHAPTERS.map(c => ({ title: c.title, lang: c.lang })), pageCount: i => DEMO_CHAPTERS[i].pages.length, getPage: async (c, i) => DEMO_CHAPTERS[c].pages[i] });
const natural = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
async function pdfBook(file) {
  // Prefer the copy your deployment serves from its own domain (scripts/build-public.mjs); fall back to a pinned CDN build.
  let lib, root = '/vendor/pdfjs/'; try { if (!location.protocol.startsWith('http')) throw 0; lib = await import(/* webpackIgnore: true */ root + 'pdf.min.mjs'); } catch { root = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/'; const u = root + 'pdf.min.mjs'; lib = await import(/* webpackIgnore: true */ u); }
  lib.GlobalWorkerOptions.workerSrc = root + 'pdf.worker.min.mjs';
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise; const cache = new Map();
  return { kind: 'images', lang: 'en', chapters: [{ title: file.name }], pageCount: () => doc.numPages, release: (_c, i) => { const u = cache.get(i); if (u) { URL.revokeObjectURL(u.url); cache.delete(i); } },
    getPage: async (_c, i) => { if (cache.has(i)) return cache.get(i); const p = await doc.getPage(i + 1), v0 = p.getViewport({ scale: 1 }), scale = Math.min(3, Math.max(1.2, (1800 * Math.min(2, devicePixelRatio || 1)) / v0.width)), v = p.getViewport({ scale }); const c = document.createElement('canvas'); c.width = Math.floor(v.width); c.height = Math.floor(v.height); await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; const blob = await new Promise(r => c.toBlob(r, 'image/png')); const d = { url: URL.createObjectURL(blob) }; cache.set(i, d); return d; },
    dispose() { cache.forEach(d => URL.revokeObjectURL(d.url)); cache.clear(); doc.destroy?.(); } };
}
async function buildLocal(files, rights) {
  if (!['owned', 'licensed', 'public-domain'].includes(rights)) throw new Error('Please declare your rights to this file first.');
  const f0 = files[0]; if (!f0) throw new Error('No file chosen'); if (files.reduce((n, f) => n + f.size, 0) > 200 * 1024 * 1024) throw new Error('Files are too large (200 MB limit)');
  const name = f0.name.replace(/\.[^.]+$/, ''), id = 'local:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50) + '-' + f0.size;
  const mkWork = (kind, title) => normalizeWork({ source: 'local', sourceId: id.slice(6), title: title || name, kind, access: 'read-here', rights: { status: 'user-upload', statement: 'Opened from your own file (' + rights + '). Not uploaded.' }, readable: { type: 'local' }, rating: 'general', creators: [{ name: 'Your file' }], harvestedAt: new Date().toISOString() });
  const ext = f0.name.split('.').pop().toLowerCase(); let book, w;
  if (/^(cbz|zip)$/.test(ext)) { const c = await openCbz(f0); const cache = new Map(); w = mkWork('graphic-novel'); book = { kind: 'images', chapters: [{ title: f0.name }], pageCount: () => c.count, release: (_c, i) => { const u = cache.get(i); if (u) { URL.revokeObjectURL(u.url); cache.delete(i); } }, getPage: async (_c, i) => { if (cache.has(i)) return cache.get(i); const d = { url: URL.createObjectURL(await c.page(i)) }; cache.set(i, d); return d; }, dispose() { cache.forEach(d => URL.revokeObjectURL(d.url)); cache.clear(); } }; }
  else if (ext === 'epub') { const e = await openEpub(f0); w = mkWork('novel', e.title || name); if (e.creator) w.creators = [{ name: e.creator, role: 'author' }]; book = { kind: 'text', lang: (e.language || 'en').slice(0, 2), chapters: e.chapters.map(c => ({ title: c.title })), getChapter: i => e.chapter(i), dispose: () => e.dispose() }; }
  else if (ext === 'pdf') { w = mkWork('nonfiction'); book = await pdfBook(f0); }
  else if (/^(txt|md)$/.test(ext)) { const chs = parseBookText(await f0.text()); w = mkWork('novel'); book = { kind: 'text', lang: 'en', chapters: chs.map(c => ({ title: c.title })), getChapter: async i => ({ paras: chs[i].paras }) }; }
  else { const imgs = files.filter(f => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|avif)$/i.test(f.name)).sort(natural); if (!imgs.length) throw new Error('Unsupported file type'); if (imgs.length > 600) throw new Error('Too many images'); const cache = new Map(); w = mkWork('webcomic', imgs.length > 1 ? 'Image set (' + imgs.length + ' pages)' : imgs[0].name); w.id = 'local:' + imgs[0].name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '-' + imgs.length; book = { kind: 'images', chapters: [{ title: imgs[0].name }], pageCount: () => imgs.length, release: (_c, i) => { const u = cache.get(i); if (u) { URL.revokeObjectURL(u.url); cache.delete(i); } }, getPage: async (_c, i) => { if (cache.has(i)) return cache.get(i); const d = { url: URL.createObjectURL(pageBlob(new Uint8Array(await imgs[i].arrayBuffer()))) }; cache.set(i, d); return d; }, dispose() { cache.forEach(d => URL.revokeObjectURL(d.url)); cache.clear(); } }; }
  return { w: remember(w), book };
}
async function openLocal(files, rights) { toast('Opening…'); const { w, book } = await buildLocal(files, rights); store.rememberWork(w); reader.open(w, book, { onClose: () => route() }); }

async function openWork(w, pos = {}) {
  try {
    let book; const t = w.readable?.type;
    if (t === 'demo') book = demoBook(); else if (t === 'gutenberg') { toast('Fetching the text…'); book = await gutenbergBook(w); }
    else if (t === 'ia-embed' && /^[A-Za-z0-9._-]{3,100}$/.test(w.readable.id)) book = { kind: 'embed', chapters: [{ title: 'Internet Archive viewer' }], embedUrl: 'https://archive.org/embed/' + encodeURIComponent(w.readable.id) };
    else if (t === 'local') { toast('Choose the file again from My shelf to continue.'); location.hash = '#/shelf'; return; }
    else { showDetail(w.id); return; }
    store.rememberWork(w); reader.open(w, book, { ...pos, onClose: () => route() });
  } catch (e) {
    const d = $('#dlgBody'); d.textContent = ''; d.append(el('h3', null, 'This book could not be opened'), el('p', null, e.message)); if (e.link) { const a = el('a', 'btn', 'Open on Project Gutenberg ↗'); a.href = e.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; d.append(a); } if (!dlg.open) dlg.showModal();
  }
}


// ---------- account sync (email code sign-in; the token lives only in this tab's sessionStorage) ----------
const acctToken = () => { try { return sessionStorage.getItem('scholi-read:account-token') || ''; } catch { return ''; } };
const acctPost = async (path, body) => { const r = await fetch(CFG.api + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Request failed'); return j; };
async function acctSignIn() {
  const email = (prompt('Email address for your SCHOLI READ account (a sign-in code will be sent):') || '').trim(); if (!email) return;
  try { await acctPost('/account/start', { email }); const code = (prompt('Enter the code we emailed to ' + email + ':') || '').trim(); if (!code) return;
    const j = await acctPost('/account/verify', { email, code }); try { sessionStorage.setItem('scholi-read:account-token', j.token); } catch { /* optional */ }
    toast('Signed in'); await acctSync(); showSettings();
  } catch (e) { toast(e.message); }
}
function acctSignOut() { try { sessionStorage.removeItem('scholi-read:account-token'); } catch { /* optional */ } toast('Signed out'); showSettings(); }
/** Merge cloud into this device (newest progress wins, bookmarks union), then upload the merged result. School mode is never synced. */
async function acctSync() {
  const t = acctToken(); if (!t) return; const h = { authorization: 'Bearer ' + t };
  try {
    const r = await fetch(CFG.api + '/sync', { headers: h }); if (r.status === 401) { acctSignOut(); return; } if (!r.ok) throw new Error('Sync unavailable');
    const { state } = await r.json(); if (state) store.import(JSON.stringify({ app: 'scholi-read', v: 1, ...state }));
    const { progress, bookmarks, shelf, track } = JSON.parse(store.export());
    const w = await fetch(CFG.api + '/sync', { method: 'PUT', headers: { ...h, 'content-type': 'application/json' }, body: JSON.stringify({ state: { progress, bookmarks, shelf, track } }) });
    if (!w.ok) throw new Error('Upload failed'); toast('Synced'); route();
  } catch (e) { toast(e.message || 'Sync failed'); }
}

// ---------- settings ----------
const setDlg = $('#setdlg');
function showSettings() {
  const b = $('#setBody'), p = prefs(); b.textContent = ''; b.append(el('h2', 'sec', 'Settings'));
  const row = (label, ctl) => { const l = el('label', 'f'); l.append(el('span', null, label), ctl); return l; };
  const cbx = (v, fn) => { const c = el('input'); c.type = 'checkbox'; c.checked = v; c.onchange = async () => { const want = c.checked; if ((await fn(want)) === false) c.checked = !want; }; return c; };
  const sel = (opts, cur, fn) => { const s = el('select'); opts.forEach(([v, l]) => { const o = el('option', null, l); o.value = v; o.selected = v === cur; s.append(o); }); s.onchange = () => fn(s.value); return s; };
  b.append(row('School mode (only titles rated for all ages)', cbx(p.school, v => setSchool(v))));
  b.append(row('Translate to', sel(LANGS, p.target, v => store.setPrefs({ target: v }))));
  b.append(row('Auto-translate when the page language differs', cbx(p.autoTranslate, v => store.setPrefs({ autoTranslate: v }))));
  b.append(row('Default theme', sel([['auto', 'Auto (device + time of day)'], ['light', 'Light'], ['sepia', 'Sepia'], ['dim', 'Dim'], ['night', 'Night']], p.theme, v => store.setPrefs({ theme: v }))));
  b.append(row('Translation order', sel([['chrome,server,mymemory', 'On-device → library server → public'], ['server,chrome,mymemory', 'Library server first'], ['chrome,server', 'No public fallback (most private)']], p.order.join(','), v => store.setPrefs({ order: v.split(',') }))));
  { const a = el('div', 'actions'); a.append(el('strong', null, 'Account sync: ')); if (acctToken()) { const n = el('button', 'btn sm', 'Sync now'); n.onclick = acctSync; const o = el('button', 'btn ghost sm', 'Sign out'); o.onclick = acctSignOut; a.append(n, o); } else { const i = el('button', 'btn sm', 'Sign in with email'); i.onclick = acctSignIn; a.append(i); } b.append(a, el('p', 'sub', 'Syncs progress, bookmarks, shelf and tracker across devices. School mode and display settings stay on each device.')); }
  const bar = el('div', 'actions'); const clr = el('button', 'btn ghost sm', 'Clear catalogue cache'); clr.onclick = () => { Object.keys(localStorage).filter(k => k.startsWith('scholi-read:v1:cache:')).forEach(k => localStorage.removeItem(k)); toast('Cache cleared'); }; const ex = el('button', 'btn ghost sm', 'Back up data'); ex.onclick = () => download('scholi-read-backup.json', store.export(), 'application/json'); bar.append(ex, clr); b.append(bar);
  if (!setDlg.open) setDlg.showModal();
}
$('#setX').onclick = () => setDlg.close(); setDlg.addEventListener('click', e => { if (e.target === setDlg) setDlg.close(); });
const unlockGet = () => { try { const t = sessionStorage.getItem('scholi-read:school-unlock'); return t && Number(t.split('.')[0]) > Date.now() ? t : ''; } catch { return ''; } };
async function setSchool(on) {
  if (on) { try { sessionStorage.removeItem('scholi-read:school-unlock'); } catch { /* optional */ } store.setPrefs({ school: true }); syncSchool(); route(); return true; }
  // Turning School mode off needs the librarian PIN; the server verifies it and then honours the override.
  const pin = prompt('Librarian PIN required to turn School mode off. Titles rated teen, mature or unrated may then appear.'); if (!pin) return false;
  try {
    const r = await fetch(CFG.api + '/school-unlock', { method: 'POST', headers: { 'x-admin-pin': pin } }); const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) { toast(r.status === 429 ? 'Too many wrong PINs. Try again later.' : 'PIN not accepted. School mode stays on.'); return false; }
    try { sessionStorage.setItem('scholi-read:school-unlock', j.token); } catch { /* optional */ }
  } catch { toast('Could not verify the PIN. School mode stays on.'); return false; }
  store.setPrefs({ school: false }); syncSchool(); route(); return true;
}
// A device that turned School mode off before the PIN requirement (or whose unlock expired) goes back to School mode.
if (!prefs().school && !unlockGet()) store.setPrefs({ school: true });
function syncSchool() { const b = $('#schoolBtn'), on = prefs().school; b.setAttribute('aria-pressed', String(on)); b.textContent = 'School mode: ' + (on ? 'on' : 'off'); }
$('#schoolBtn').onclick = () => setSchool(!prefs().school); $('#settingsBtn').onclick = showSettings;
$('#bgBtn').onclick = () => { const p = $('#bgpop'), open = p.hidden; p.hidden = !open; $('#bgBtn').setAttribute('aria-expanded', String(open)); };
document.addEventListener('click', e => { const p = $('#bgpop'); if (!p.hidden && !p.contains(e.target) && e.target !== $('#bgBtn')) { p.hidden = true; $('#bgBtn').setAttribute('aria-expanded', 'false'); } });

// ---------- router ----------
function route() {
  routeToken++; if (reader.isOpen) return; view.textContent = ''; const h = location.hash.replace(/^#/, ''), parts = h.split('/').filter(Boolean).map(decodeURIComponent), r = parts[0] || 'home';
  document.querySelectorAll('#nav a').forEach(a => a.removeAttribute('aria-current')); const nav = document.querySelector(`#nav a[data-r="${r === 'search' || r === 'browse' ? 'home' : r}"]`); nav?.setAttribute('aria-current', 'page');
  if (r === 'search' && parts[1]) renderSearch(parts[1]); else if (r === 'browse' && parts[1]) renderBrowse(parts[1]); else if (r === 'shelf') renderShelf(); else if (r === 'catalogue') renderCatalogue(); else if (r === 'policies') renderPolicies();
  else if (r === 'read' && parts[1]) { renderHome(); const w = reg.get(parts[1]); if (w) openWork(w); }
  else renderHome();
  document.title = 'SCHOLI READ — ' + ({ shelf: 'My shelf', catalogue: 'Catalogue', policies: 'Policies', search: 'Search', browse: 'Browse' }[r] || 'Digital Reading Studio'); window.scrollTo(0, 0);
}
addEventListener('hashchange', route); syncSchool(); route();
$('#foot').textContent = 'SCHOLI READ · SCHOLI Nexus. Catalogue data: Open Library, Project Gutenberg, MangaDex, AniList, MyAnimeList. Titles marked “Official site” are not hosted here.';
window.ScholiRead = { open: id => { const w = reg.get(id); if (w) openWork(w); }, openLocal, works: () => [...reg.values()], store, reader };
