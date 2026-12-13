/**
 * Scholi Video Library API.
 *   GET  /api/videolib/recommend  public. ?q=&grade=1-6&subject=&lang=en|fil&kind=&limit=   Approved videos only, from stored metadata.
 *   GET  /api/videolib/channels   public. Trusted channels and the subjects they cover.
 *   POST /api/videolib/admin      librarian PIN (x-admin-pin). { action: check | get | add | import | update | remove | refresh }
 *   GET  /api/videolib/cron       weekly metadata refresh, Authorization: Bearer CRON_SECRET (needs YOUTUBE_API_KEY).
 * Learners never cause a YouTube call here. Only the librarian (add, refresh) and the weekly cron talk to YouTube.
 */
import { createAdminGate, pinEquals } from '../security/admin-gate.mjs';
import { cleanVideo, recommend, classify, idOf, flagText, stats, isStale, SUBJECTS, ALL_SUBJECTS, FACULTY_SUBJECTS, AUDIENCES, KINDS, LANGS, TRUSTED_CHANNELS, MAX_VIDEOS } from './core.mjs';
import * as store from './store.mjs';
import { oembed, details, search } from './youtube.mjs';
import { STARTER } from './starter.mjs';
import { CHANNELS } from './seed.mjs';

const gate = createAdminGate({ local: new Map(), maxFails: 8, scope: 'video-admin' });
const J = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...extra } });
const NS = { 'cache-control': 'no-store' };

/** Merge fresh YouTube details into a stored video without touching the librarian's choices. */
function applyDetails(v, d) {
  if (!d) return v;
  return cleanVideo({ ...v, title: v.title || d.title, channel: d.channel || v.channel, about: v.about || d.about, duration: d.duration || v.duration, meta: d.meta });
}

async function addOne(lib, input, { env, fetcher }) {
  const id = idOf(String(input.url || input.id || '').trim()) || (/^[\w-]{11}$/.test(String(input.id || '')) ? input.id : '');
  if (!id) return { ok: false, error: 'Not a YouTube link.' };
  if (lib.videos.some((v) => v.id === id)) return { ok: false, id, error: 'Already in the library.' };
  if (lib.videos.length >= MAX_VIDEOS) return { ok: false, id, error: `The library is full (${MAX_VIDEOS}).` };
  const o = await oembed(id, fetcher).catch(() => ({ ok: false, error: 'Could not reach YouTube.' }));
  if (!o.ok) return { ok: false, id, error: o.error };
  let d = null;
  if (env.YOUTUBE_API_KEY) d = (await details([id], env.YOUTUBE_API_KEY, fetcher).catch(() => new Map())).get(id) || null;
  const title = input.title || d?.title || o.title, channel = d?.channel || o.channel, about = d?.about || '';
  const base = { ...input, id, title, channel, about, duration: d?.duration || 0, meta: d?.meta || { checkedAt: new Date().toISOString(), embeddable: true } };
  if (input.auto) { // fill what the librarian left at its default from the title, description and channel
    const a = classify({ title, about, channel, hint: input.hint || {} });
    base.subject = input.subject || a.subject; base.kind = !input.kind || input.kind === 'lesson' ? a.kind : input.kind;
    base.lang = !input.lang || input.lang === 'en' ? a.lang : input.lang; base.audience = input.audience || a.audience;
    if (!(input.gradeMin > 1 || input.gradeMax < 6)) { base.gradeMin = a.gradeMin; base.gradeMax = a.gradeMax; }
    if (!String(input.keywords || '').trim()) base.keywords = a.keywords;
  }
  let v = cleanVideo({ ...base, status: input.status === 'approved' ? 'approved' : 'pending' });
  const wanted = input.status === 'approved';
  const flagged = flagText(v.title, v.about, v.keywords.join(' '));
  if (wanted && v.status !== 'approved') v.note = v.note || (flagged ? 'Held for review: the title or description has words that need a librarian check.' : 'Held for review: YouTube says it cannot be shown here.');
  lib.videos.unshift(v);
  return { ok: true, id, status: v.status, held: wanted && v.status !== 'approved', title: v.title };
}

export async function refresh(lib, { env, fetcher, onlyStale = false }) {
  if (!env.YOUTUBE_API_KEY) return { ok: false, error: 'YOUTUBE_API_KEY is not set, so durations cannot be refreshed.' };
  const ids = lib.videos.filter((v) => !onlyStale || isStale(v)).map((v) => v.id);
  if (!ids.length) return { ok: true, checked: 0, missing: 0, held: 0 };
  const got = await details(ids, env.YOUTUBE_API_KEY, fetcher);
  let missing = 0, held = 0;
  lib.videos = lib.videos.map((v) => {
    if (!ids.includes(v.id)) return v;
    const d = got.get(v.id);
    if (!d) { missing++; if (v.status === 'approved') { held++; return { ...v, status: 'hidden', note: 'Hidden: YouTube no longer lists this video.' }; } return v; }
    const next = applyDetails(v, d);
    if (v.status === 'approved' && next.status !== 'approved') held++;
    return next;
  });
  return { ok: true, checked: ids.length, missing, held };
}

export async function videolib(request, { env = process.env, fetcher = fetch } = {}) {
  const u = new URL(request.url);
  const sub = u.pathname.replace(/^\/api\/videolib\/?/, '').replace(/\/$/, '');

  if (sub === 'recommend') {
    if (request.method !== 'GET') return J({ ok: false, error: 'Use GET.' }, 405);
    const p = u.searchParams;
    const q = (p.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const subject = ALL_SUBJECTS.includes(p.get('subject')) ? p.get('subject') : '';
    const role = p.get('role') === 'faculty' ? 'faculty' : 'learner';
    const kind = KINDS.includes(p.get('kind')) ? p.get('kind') : '';
    const lang = ['en', 'fil'].includes(p.get('lang')) ? p.get('lang') : '';
    if (q.length < 3 && !subject && !kind) return J({ ok: false, error: 'Type a topic of at least 3 characters.' }, 400);
    try {
      const lib = await store.getLibrary();
      const items = recommend(lib.videos, { q, grade: p.get('grade'), subject, lang, kind, role, limit: p.get('limit') });
      return J({ ok: true, items, library: lib.videos.filter((v) => v.status === 'approved').length }, 200, { 'cache-control': 'public, s-maxage=60, stale-while-revalidate=300' });
    } catch { return J({ ok: true, items: [], library: 0, unavailable: true }); }
  }

  if (sub === 'browse') {
    if (request.method !== 'GET') return J({ ok: false, error: 'Use GET.' }, 405);
    const p = u.searchParams;
    try {
      const lib = await store.getLibrary();
      const r = recommend(lib.videos, { q: (p.get('q') || '').slice(0, 120), grade: p.get('grade'), subject: ALL_SUBJECTS.includes(p.get('subject')) ? p.get('subject') : '', lang: ['en', 'fil'].includes(p.get('lang')) ? p.get('lang') : '', kind: KINDS.includes(p.get('kind')) ? p.get('kind') : '', role: p.get('role') === 'faculty' ? 'faculty' : 'learner', limit: p.get('limit') || 12, page: p.get('page'), browse: true });
      return J({ ok: true, ...r }, 200, { 'cache-control': 'public, s-maxage=60, stale-while-revalidate=300' });
    } catch { return J({ ok: true, items: [], total: 0, unavailable: true }); }
  }

  if (sub === 'channels') {
    if (request.method !== 'GET') return J({ ok: false, error: 'Use GET.' }, 405);
    return J({ ok: true, channels: CHANNELS, subjects: SUBJECTS, facultySubjects: FACULTY_SUBJECTS, kinds: KINDS }, 200, { 'cache-control': 'public, max-age=3600' });
  }

  if (sub === 'cron') {
    const secret = env.CRON_SECRET || '';
    if (request.method !== 'GET') return J({ ok: false }, 405);
    if (secret.trim().length < 32 || secret === env.ADMIN_PIN || !pinEquals(request.headers.get('authorization'), 'Bearer ' + secret)) return J({ ok: false }, 401);
    if (!store.secureStorage()) return J({ ok: false, error: 'Persistent storage required.' }, 503);
    try {
      const lib = await store.getLibrary({ fresh: true });
      const r = await refresh(lib, { env, fetcher, onlyStale: true });
      if (r.ok && r.checked) await store.saveLibrary(lib);
      return J(r, r.ok ? 200 : 503);
    } catch { return J({ ok: false, error: 'Refresh failed.' }, 502); }
  }

  if (sub === 'admin') {
    if (request.method !== 'POST') return J({ ok: false, error: 'Use POST.' }, 405, { allow: 'POST' });
    const auth = await gate({ headers: Object.fromEntries(request.headers) }, env.ADMIN_PIN || '');
    if (!auth.ok) return J({ ok: false, error: auth.error }, auth.status);
    let body;
    try { const text = await request.text(); if (text.length > 200000) return J({ ok: false, error: 'Too large.' }, 413); body = JSON.parse(text || '{}'); } catch { return J({ ok: false, error: 'Invalid JSON.' }, 400); }
    try {
      const persistent = store.hasRedis(), hasKey = !!env.YOUTUBE_API_KEY;
      if (body.action === 'check') return J({ ok: true, persistent, hasKey }, 200, NS);
      const lib = await store.getLibrary({ fresh: true });
      const save = async () => store.saveLibrary(lib);
      if (body.action === 'get') return J({ ok: true, persistent, hasKey, videos: lib.videos, stats: stats(lib.videos), updated: lib.updated, trusted: TRUSTED_CHANNELS, subjects: ALL_SUBJECTS, facultySubjects: FACULTY_SUBJECTS, audiences: AUDIENCES, kinds: KINDS, langs: LANGS }, 200, NS);
      if (!persistent) return J({ ok: false, error: 'Persistent storage (Upstash) is required to change the library.' }, 503, NS);
      if (body.action === 'add') {
        const r = await addOne(lib, body.video || {}, { env, fetcher });
        if (r.ok) await save();
        return J(r, r.ok ? 200 : 400, NS);
      }
      if (body.action === 'import') {
        const rows = (Array.isArray(body.videos) ? body.videos : []).slice(0, 25), results = [];
        for (const row of rows) results.push(await addOne(lib, row, { env, fetcher }));
        if (results.some((r) => r.ok)) await save();
        return J({ ok: true, results, added: results.filter((r) => r.ok).length, skipped: rows.length < (body.videos || []).length }, 200, NS);
      }
      if (body.action === 'starter') {
        const have = new Set(lib.videos.map((v) => v.id));
        return J({ ok: true, starter: STARTER.map((x) => ({ ...x, inLibrary: x.type === 'direct' && have.has(x.id) })) }, 200, NS);
      }
      if (body.action === 'starterImport') { // the direct links, added as "needs review" with suggested classification
        const results = [];
        for (const x of STARTER.filter((y) => y.type === 'direct')) results.push(await addOne(lib, { id: x.id, hint: x.hint, auto: true, status: body.approve === true ? 'approved' : 'pending', gradeMin: 1, gradeMax: 6, note: '' }, { env, fetcher }));
        // approve:true is the librarian saying "I curated these"; unsafe-looking text or no embedding still holds a video for review
        if (results.some((r) => r.ok)) await save();
        return J({ ok: true, results, added: results.filter((r) => r.ok).length, held: results.filter((r) => r.held).length }, 200, NS);
      }
      if (body.action === 'resolve') { // find candidates for a search; nothing is saved until the librarian adds one
        if (!env.YOUTUBE_API_KEY) return J({ ok: false, error: 'YOUTUBE_API_KEY is needed to look up videos. Without it, use the YouTube link to find one and paste its link above.' }, 400, NS);
        const q = String(body.query || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (q.length < 3) return J({ ok: false, error: 'Type a search.' }, 400, NS);
        try {
          const have = new Set(lib.videos.map((v) => v.id));
          const found = await search(q, env.YOUTUBE_API_KEY, fetcher);
          const hint = STARTER.find((x) => x.query === q)?.hint || {};
          return J({ ok: true, candidates: found.map((c) => ({ id: c.id, title: c.title, channel: c.channel, about: String(c.about || '').slice(0, 200), duration: c.duration, trusted: cleanVideo({ id: c.id, channel: c.channel }).trusted, flagged: flagText(c.title, c.about), inLibrary: have.has(c.id), suggest: classify({ title: c.title, about: c.about, channel: c.channel, hint }) })) }, 200, NS);
        } catch { return J({ ok: false, error: 'YouTube search failed (key, quota or network).' }, 502, NS); }
      }
      if (body.action === 'update') {
        const i = lib.videos.findIndex((v) => v.id === body.id);
        if (i < 0) return J({ ok: false, error: 'Video not found.' }, 404, NS);
        const p = body.patch || {}, keep = lib.videos[i];
        const next = cleanVideo({ ...keep, ...p, id: keep.id, meta: keep.meta, duration: keep.duration, added: keep.added });
        if (p.status === 'approved' && next.status !== 'approved') return J({ ok: false, error: 'This video cannot be approved: its text has words that need editing, or YouTube says it cannot be embedded.' }, 400, NS);
        lib.videos[i] = next; await save();
        return J({ ok: true, video: next }, 200, NS);
      }
      if (body.action === 'remove') {
        const n = lib.videos.length; lib.videos = lib.videos.filter((v) => v.id !== body.id);
        if (lib.videos.length === n) return J({ ok: false, error: 'Video not found.' }, 404, NS);
        await save(); return J({ ok: true }, 200, NS);
      }
      if (body.action === 'refresh') {
        const r = await refresh(lib, { env, fetcher });
        if (r.ok) await save();
        return J(r, r.ok ? 200 : 400, NS);
      }
      return J({ ok: false, error: 'Unknown action.' }, 400, NS);
    } catch { return J({ ok: false, error: 'The library could not be read or saved. Check Upstash in Vercel.' }, 502, NS); }
  }
  return J({ ok: false, error: 'Not found.' }, 404);
}
