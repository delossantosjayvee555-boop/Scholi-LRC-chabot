import {scheduled,checkSync} from './schedule.mjs';
import { mergeTotals } from './sync.mjs';
/**
 * /api/top/board   GET   public. The Top borrowers and Top 10 books, with names already masked.
 * /api/top/cover   GET   public. ?id=b_xxxxxxxx&v=<version>  A book cover image. Versioned URL, so cached for a year.
 * /api/top/admin   POST  librarian PIN (x-admin-pin). { action: check | get | save | cover | clearCover }
 */
import { createAdminGate } from '../security/admin-gate.mjs';
import { publicBoard, cleanBoard, BOOK_ID } from '../../public/top-core.mjs';
import * as store from './store.mjs';
import { publicFilm, getFilm, saveFilm, termOf } from './film.mjs';

const gate = createAdminGate({ local: new Map(), maxFails: 8, scope: 'top-admin' });
const J = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { 'x-content-type-options': 'nosniff', ...extra } });
const MAX_COVER_BYTES = 300 * 1024;

/** The first bytes of a real JPEG, PNG or WebP file. A data URL's label alone is not trusted. */
function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return '';
}

export async function top(request) {
  const u = new URL(request.url);
  const sub = u.pathname.replace(/^\/api\/top\/?/, '').replace(/\/$/, '');

  if (sub === 'cron' || sub === 'import') return scheduled(request,sub);
  if (sub === 'board') {
    if (request.method !== 'GET') return J({ ok: false, error: 'Use GET.' }, 405);
    try { return J(publicBoard(await store.getBoard()), 200, { 'cache-control': 'public, s-maxage=30, stale-while-revalidate=120' }); }
    catch { return J({ ok: true, show: { borrowers: false, books: false }, grades: [], books: [] }, 200, { 'cache-control': 'no-store' }); }
  }

  if (sub === 'film') {
    if (request.method !== 'GET') return J({ ok: false, error: 'Use GET.' }, 405);
    try { return J(await publicFilm(u.searchParams.get('term'), (await store.getBoard()).settings.names), 200, { 'cache-control': 'no-store' }); }
    catch { return J({ ok: true, readers: [], books: [] }, 200, { 'cache-control': 'no-store' }); }
  }

  if (sub === 'cover') {
    if (request.method !== 'GET') return J({ ok: false, error: 'Use GET.' }, 405);
    const id = u.searchParams.get('id') || '';
    const c = BOOK_ID.test(id) ? await store.getCover(id).catch(() => null) : null;
    if (!c) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
    return new Response(c.bytes, { headers: { 'content-type': c.mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
  }

  if (sub === 'admin') {
    if (request.method !== 'POST') return J({ ok: false, error: 'Use POST.' }, 405, { allow: 'POST' });
    const auth = await gate({ headers: Object.fromEntries(request.headers) }, process.env.ADMIN_PIN || '');
    if (!auth.ok) return J({ ok: false, error: auth.error }, auth.status, { 'cache-control': 'no-store' });
    let body;
    try { const text = await request.text(); if (text.length > 600000) return J({ ok: false, error: 'Too large.' }, 413); body = JSON.parse(text || '{}'); } catch { return J({ ok: false, error: 'Invalid JSON.' }, 400); }
    const NS = { 'cache-control': 'no-store' };
    try {
      const persistent = store.hasRedis();
      if (body.action === 'checkSync') return J({ok:true,checks:await checkSync()},200,NS);
      if (body.action === 'check') return J({ ok: true, persistent }, 200, NS);
      if (body.action === 'get') return J({ ok: true, persistent, board: await store.getBoard() }, 200, NS);
      if (body.action === 'sync') {
        if (!persistent) return J({ok:false,error:'Persistent storage required.'},503,NS);
        const next = mergeTotals(await store.getBoard(), body);
        if (!next) return J({ok:false,error:'Invalid circulation totals.'},400,NS);
        const saved = await store.saveBoard(next);
        return J({ok:true,updated:saved.updated},200,NS);
      }
      if (body.action === 'getFilm') return J({ ok: true, persistent, film: await getFilm(termOf(body.term)) }, 200, NS);
      if (body.action === 'saveFilm') return J({ ok: true, persistent, film: await saveFilm(termOf(body.term), body.film, body.show === true) }, 200, NS);
      if (body.action === 'save') {
        const before = await store.getBoard();
        const incoming = cleanBoard(body.board);
        const next = await store.saveBoard({ ...incoming, books: incoming.books.map((b) => ({ ...b, cover: before.books.find((x) => x.id === b.id)?.cover || 0 })) });
        for (const old of before.books) if (!next.books.some((b) => b.id === old.id)) await store.deleteCover(old.id);
        return J({ ok: true, persistent, board: next }, 200, NS);
      }
      if (body.action === 'cover' || body.action === 'clearCover') {
        const id = String(body.id || ''); const board = await store.getBoard(); const book = board.books.find((b) => b.id === id);
        if (!book) return J({ ok: false, error: 'Save the book first, then add its cover.' }, 400, NS);
        if (body.action === 'clearCover') { await store.deleteCover(id); book.cover = 0; await store.saveBoard(board); return J({ ok: true, cover: 0 }, 200, NS); }
        const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
        if (!m) return J({ ok: false, error: 'Use a JPEG, PNG or WebP image.' }, 400, NS);
        const bytes = Buffer.from(m[2], 'base64');
        if (bytes.length > MAX_COVER_BYTES) return J({ ok: false, error: 'Image is too large after resizing (limit 300 KB).' }, 413, NS);
        const mime = sniff(bytes);
        if (!mime) return J({ ok: false, error: 'That file is not a real image.' }, 400, NS);
        await store.setCover(id, mime, bytes.toString('base64'));
        book.cover = Date.now(); await store.saveBoard(board);
        return J({ ok: true, cover: book.cover }, 200, NS);
      }
      return J({ ok: false, error: 'Unknown action.' }, 400, NS);
    } catch (e) { return J({ ok: false, error: 'The board could not be saved. Check the Redis settings in Vercel, then try again.' }, 502, NS); }
  }
  return J({ ok: false, error: 'Not found.' }, 404);
}
