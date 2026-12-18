/* Stories shelf core: validation and reading progress. No DOM, no network. */
export const FORMATS = ['manga', 'manhwa', 'manhua', 'webtoon'];
export const FORMAT_LABEL = { manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', webtoon: 'Webtoon' };
export const PROGRESS_KEY = 'scholi_stories_progress_v1';

export function safeHttps(value) {
  try {
    const u = new URL(String(value));
    return u.protocol === 'https:' && !u.username && !u.password ? u.href : null;
  } catch { return null; }
}

/* A cover is either an https address or a file the school hosts itself under /covers/. */
export function safeCover(value) {
  if (typeof value === 'string' && /^\/covers\/[a-z0-9][a-z0-9-]{0,79}\.(?:jpe?g|png|webp|avif)$/.test(value)) return value;
  return safeHttps(value);
}

const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const wholeNumber = (v) => (Number.isInteger(v) && v > 0 ? v : null);

/* Returns a clean record, or null when the entry is not approved or is unsafe/incomplete. */
export function cleanRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const id = text(r.id, 80);
  const title = text(r.title, 120);
  const url = safeHttps(r.url);
  const formats = (Array.isArray(r.formats) ? r.formats : []).map((f) => String(f).toLowerCase()).filter((f, i, a) => FORMATS.includes(f) && a.indexOf(f) === i);
  if (r.approved !== true || !/^[a-z0-9-]{2,80}$/.test(id) || !title || !url || !formats.length) return null;
  const tpl = typeof r.chapterUrlTemplate === 'string' && r.chapterUrlTemplate.includes('{n}') && safeHttps(r.chapterUrlTemplate.replace('{n}', '1')) ? r.chapterUrlTemplate : null;
  const chapters = wholeNumber(r.chapters);
  return {
    id, title, url, formats,
    author: text(r.author, 120),
    platform: text(r.platform, 60),
    chapterUrlTemplate: tpl,
    chapters,
    chaptersAsOf: chapters ? text(r.chaptersAsOf, 10) : '',
    minAge: Number.isInteger(r.minAge) && r.minAge >= 0 && r.minAge <= 21 ? r.minAge : null,
    ageRating: text(r.ageRating, 40),
    cover: r.coverApproved === true ? safeCover(r.cover) : null,
    coverCredit: text(r.coverCredit, 80),
    pitch: text(r.pitch, 180)
  };
}

export function cleanCatalog(list) {
  const seen = new Set();
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const rec = cleanRecord(raw);
    if (rec && !seen.has(rec.id)) { seen.add(rec.id); out.push(rec); }
  }
  return out;
}

/* ---- reading progress (kept on this device only) ---- */
export function cleanProgress(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, p] of Object.entries(raw)) {
    if (!/^[a-z0-9-]{2,80}$/.test(id) || !p || typeof p !== 'object') continue;
    const read = Number.isInteger(p.read) && p.read >= 0 && p.read <= 100000 ? p.read : 0;
    const t = Date.parse(p.updated);
    out[id] = { read, saved: p.saved === true, updated: Number.isFinite(t) ? new Date(t).toISOString() : '' };
  }
  return out;
}

export function setRead(progress, rec, n, now = new Date()) {
  const cap = rec.chapters || 100000;
  const read = Math.max(0, Math.min(cap, Math.floor(Number(n) || 0)));
  const prev = progress[rec.id] || { read: 0, saved: false };
  return { ...progress, [rec.id]: { read, saved: prev.saved, updated: now.toISOString() } };
}

export function toggleSaved(progress, rec, now = new Date()) {
  const prev = progress[rec.id] || { read: 0, saved: false };
  return { ...progress, [rec.id]: { read: prev.read, saved: !prev.saved, updated: now.toISOString() } };
}

export function stateOf(progress, rec) {
  const p = progress[rec.id] || { read: 0, saved: false, updated: '' };
  const left = rec.chapters ? Math.max(0, rec.chapters - p.read) : null;
  const percent = rec.chapters ? Math.min(100, Math.round((p.read / rec.chapters) * 100)) : null;
  return { read: p.read, saved: p.saved, updated: p.updated, left, percent, finished: left === 0 && p.read > 0 };
}

/* Link for the main button: the next chapter when the publisher has a chapter pattern, otherwise the series page. */
export function nextLink(rec, read) {
  if (read > 0 && rec.chapterUrlTemplate) {
    const next = rec.chapters ? Math.min(read + 1, rec.chapters) : read + 1;
    const u = safeHttps(rec.chapterUrlTemplate.replace('{n}', String(next)));
    if (u) return u;
  }
  return rec.url;
}

/* Titles in progress first (most recent), then saved ones, then the rest in catalog order. */
export function arrange(list, progress) {
  const rank = (rec) => { const p = progress[rec.id]; return !p ? 2 : p.read > 0 ? 0 : p.saved ? 1 : 2; };
  return list.map((rec, i) => ({ rec, i })).sort((a, b) => {
    const ra = rank(a.rec), rb = rank(b.rec);
    if (ra !== rb) return ra - rb;
    if (ra < 2) {
      const ta = Date.parse(progress[a.rec.id].updated) || 0, tb = Date.parse(progress[b.rec.id].updated) || 0;
      if (ta !== tb) return tb - ta;
    }
    return a.i - b.i;
  }).map((x) => x.rec);
}
