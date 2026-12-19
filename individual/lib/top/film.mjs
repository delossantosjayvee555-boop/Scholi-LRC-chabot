/** Term showcase (terms 1-3): stored beside the board; names are masked before they leave the server. */
import { tidy, maskName, normalizeGrade, gradeOrder } from '../../public/top-core.mjs';
import * as store from './store.mjs';

export const EFFECTS = ['glass','silk','flashlight','pour','ripple','trail','sunset','flip','liquid','whirlpool'];
const IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const img = (v) => (typeof v === 'string' && v.length < 60000 && IMG.test(v) ? v : '');
const count = (v) => Math.min(99999, Math.max(0, Math.floor(Number(v)) || 0));
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const key = (t) => `scholi:top:film:${t}`;
export const termOf = (v) => ([1, 2, 3].includes(Number(v)) ? Number(v) : 1);

export function cleanFilm(x = {}) {
  return {
    effect: EFFECTS.includes(x.effect) ? x.effect : 'flip',
    readers: list(x.readers, 14).map((r) => ({ grade: normalizeGrade(r?.grade), name: tidy(r?.name, 60), count: count(r?.count) })) /* student photos are never stored on the server */
      .filter((r) => r.grade && r.name).sort((a, b) => gradeOrder(a.grade) - gradeOrder(b.grade)),
    books: list(x.books, 10).map((b) => ({ title: tidy(b?.title, 140), count: count(b?.count), image: img(b?.image) }))
      .filter((b) => b.title).sort((a, b) => b.count - a.count),
  };
}
export async function getFilm(term) {
  try { return cleanFilm(JSON.parse(await store.getDoc(key(term))) || {}); } catch { return cleanFilm(); }
}
export async function saveFilm(term, film, show) {
  const clean = cleanFilm(film);
  await store.setDoc(key(term), JSON.stringify(clean));
  if (show) await store.setDoc(key('active'), String(term));
  return clean;
}
export async function publicFilm(term, names) {
  const t = term ? termOf(term) : termOf(await store.getDoc(key('active')));
  const f = await getFilm(t);
  return { ok: true, term: t, ...f, readers: f.readers.map((r) => ({ ...r, name: maskName(r.name, names) })) };
}
