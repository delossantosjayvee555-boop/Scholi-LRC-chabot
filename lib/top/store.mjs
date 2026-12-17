/**
 * Storage for the Top borrowers / Top 10 books board.
 * Upstash Redis when configured (same variables as the rest of the app); otherwise this server instance's memory,
 * which is cleared on a cold start. Unlike lib/images/store.mjs, a Redis write that fails here is an error,
 * never a silent fall back to memory, so the librarian is never told "saved" when it was not.
 */
import { cleanBoard, BOOK_ID } from '../../public/top-core.mjs';

const env = (...k) => k.map((x) => process.env[x]).find(Boolean) || '';
const url = () => env('UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL');
const token = () => env('UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN');
export const hasRedis = () => !!(url() && token());
const mem = new Map();

export async function redis(cmd) {
  if (!secureStorage()) throw new Error('HTTPS storage required');
  const r = await fetch(url(), { redirect:'error', method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`Storage returned ${r.status}`);
  const data = await r.json();
  if (data.error || !Object.hasOwn(data, "result")) throw new Error("Storage command failed");
  return data.result;
}
const get = async (k) => (hasRedis() ? redis(['GET', k]) : mem.get(k) ?? null);
const set = async (k, v) => { if (hasRedis()) await redis(['SET', k, v]); else mem.set(k, v); };
const del = async (k) => { if (hasRedis()) await redis(['DEL', k]); else mem.delete(k); };

const BOARD = 'scholi:top:board', COVER = (id) => `scholi:top:cover:${id}`;

export async function getBoard() {
  const raw = await get(BOARD);
  try { return cleanBoard(raw ? JSON.parse(raw) : {}); } catch { return cleanBoard({}); }
}
export async function saveBoard(board) {
  const clean = cleanBoard({ ...board, updated: new Date().toISOString() });
  await set(BOARD, JSON.stringify(clean));
  return clean;
}
export async function setCover(id, mime, base64) { if (!BOOK_ID.test(id)) throw new Error('Bad id'); await set(COVER(id), `${mime}|${base64}`); }
export async function getCover(id) {
  if (!BOOK_ID.test(id)) return null;
  const raw = await get(COVER(id)); if (!raw) return null;
  const i = raw.indexOf('|'); return { mime: raw.slice(0, i), bytes: Buffer.from(raw.slice(i + 1), 'base64') };
}
export async function deleteCover(id) { if (BOOK_ID.test(id)) await del(COVER(id)); }

export const secureStorage = () => hasRedis() && /^https:\/\//i.test(url());
export async function syncLog(value) {
  if (!secureStorage()) return null;
  const key='scholi:top:sync-status';
  if(value) await set(key,JSON.stringify(value));
  return JSON.parse(await get(key)||'null');
}

export const getDoc = (k) => get(k);
export const setDoc = (k, v) => set(k, v);
