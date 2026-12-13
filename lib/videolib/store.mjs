/**
 * Storage for the librarian's video library. Upstash Redis when configured (same variables as the rest of Scholi),
 * otherwise this server instance's memory. A failed Redis write is an error, never a silent fall back,
 * so the librarian is never told "saved" when it was not.
 */
import { cleanLibrary } from './core.mjs';
import { SEED_VIDEOS } from './seed.mjs';

let seed = SEED_VIDEOS; // used only until the library is first saved
export const setSeed = (list) => { seed = list; cached = null; };

const env = (...k) => k.map((x) => process.env[x]).find(Boolean) || '';
const url = () => env('UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL');
const token = () => env('UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN');
export const hasRedis = () => !!(url() && token());
export const secureStorage = () => hasRedis() && /^https:\/\//i.test(url());
const mem = new Map();
const KEY = 'scholi:videos:library';
let cached = null; // { at, lib } short in-memory copy so learners' lookups do not hit Redis each time
const CACHE_MS = 60e3;

async function redis(cmd) {
  if (!secureStorage()) throw new Error('HTTPS storage required');
  const r = await fetch(url(), { redirect: 'error', method: 'POST', headers: { authorization: `Bearer ${token()}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`Storage returned ${r.status}`);
  const data = await r.json();
  if (data.error || !Object.hasOwn(data, 'result')) throw new Error('Storage command failed');
  return data.result;
}

export async function getLibrary({ fresh = false } = {}) {
  if (!fresh && cached && Date.now() - cached.at < CACHE_MS) return cached.lib;
  const raw = hasRedis() ? await redis(['GET', KEY]) : mem.get(KEY) ?? null;
  let lib; try { lib = cleanLibrary(raw ? JSON.parse(raw) : {}); } catch { lib = cleanLibrary({}); }
  if (!raw) lib = cleanLibrary({ videos: seed }); // never saved yet: start from the librarian's approved set
  cached = { at: Date.now(), lib };
  return lib;
}
export async function saveLibrary(lib) {
  const clean = cleanLibrary({ ...lib, updated: new Date().toISOString() });
  const text = JSON.stringify(clean);
  if (hasRedis()) await redis(['SET', KEY, text]); else mem.set(KEY, text);
  cached = { at: Date.now(), lib: clean };
  return clean;
}
export const resetCache = () => { cached = null; mem.clear(); };
