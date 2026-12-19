/** MinHash and locality-sensitive hashing (LSH) following the documented Datasketch approach (MIT):
 *  estimate Jaccard similarity from small signatures, and find likely-similar items without comparing every pair.
 *  Deterministic (seeded) and dependency-free, so it runs in the browser or on the server.
 *  Difference from Datasketch: permutations are seeded 32-bit mixing functions, not linear permutations mod 2^61-1,
 *  so signatures are not byte-identical to Datasketch's, but they estimate the same Jaccard value. */
const fmix = (h) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
/** 32-bit string hash (FNV-1a followed by a finaliser). */
export function hash32(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return fmix(h >>> 0); }
const seedCache = new Map();
function seedsFor(n, seed) {
  const key = n + ':' + seed; let s = seedCache.get(key);
  if (!s) { s = new Uint32Array(n); let a = (seed >>> 0) || 1; for (let i = 0; i < n; i++) { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; s[i] = (t ^ (t >>> 14)) >>> 0; } seedCache.set(key, s); }
  return s;
}
export class MinHash {
  constructor(numPerm = 128, seed = 1) {
    if (!Number.isInteger(numPerm) || numPerm < 2 || numPerm > 1024) throw new RangeError('numPerm must be an integer from 2 to 1024');
    this.numPerm = numPerm; this.seed = seed; this.seeds = seedsFor(numPerm, seed); this.h = new Uint32Array(numPerm).fill(0xffffffff); this.empty = true;
  }
  update(token) { const b = hash32(String(token)), h = this.h, s = this.seeds; for (let i = 0; i < this.numPerm; i++) { const v = fmix((b ^ s[i]) >>> 0); if (v < h[i]) h[i] = v; } this.empty = false; return this; }
  static from(tokens, numPerm = 128, seed = 1) { const m = new MinHash(numPerm, seed); for (const t of tokens) m.update(t); return m; }
  jaccard(other) {
    if (other.numPerm !== this.numPerm || other.seed !== this.seed) throw new Error('MinHash objects must share numPerm and seed');
    if (this.empty || other.empty) return 0;
    let eq = 0; for (let i = 0; i < this.numPerm; i++) if (this.h[i] === other.h[i]) eq++; return eq / this.numPerm;
  }
}
const integrate = (f, a, b, steps = 200) => { const dx = (b - a) / steps; let s = 0; for (let i = 0; i < steps; i++) s += f(a + (i + 0.5) * dx) * dx; return s; };
const optimalCache = new Map();
/** Choose bands b and rows r (b*r <= numPerm) that minimise weighted false-positive and false-negative probability at a Jaccard threshold. */
export function optimalParams(threshold, numPerm, weights = [0.5, 0.5]) {
  const key = [threshold, numPerm, weights[0], weights[1]].join('|'); if (optimalCache.has(key)) return optimalCache.get(key);
  let best = Infinity, out = [1, numPerm];
  for (let b = 1; b <= numPerm; b++) for (let r = 1; r <= Math.floor(numPerm / b); r++) {
    const fp = integrate((x) => 1 - Math.pow(1 - Math.pow(x, r), b), 0, threshold), fn = integrate((x) => Math.pow(1 - Math.pow(x, r), b), threshold, 1), e = fp * weights[0] + fn * weights[1];
    if (e < best) { best = e; out = [b, r]; }
  }
  optimalCache.set(key, out); return out;
}
export class MinHashLSH {
  constructor({ threshold = 0.5, numPerm = 128, weights = [0.5, 0.5], params = null } = {}) {
    if (!(threshold > 0 && threshold <= 1)) throw new RangeError('threshold must be in (0, 1]');
    this.threshold = threshold; this.numPerm = numPerm;
    [this.b, this.r] = params || optimalParams(threshold, numPerm, weights);
    this.tables = Array.from({ length: this.b }, () => new Map()); this.keys = new Map();
  }
  get size() { return this.keys.size; }
  #bands(mh) { if (mh.numPerm !== this.numPerm) throw new Error('numPerm mismatch'); const o = []; for (let i = 0; i < this.b; i++) o.push(mh.h.subarray(i * this.r, (i + 1) * this.r).join(',')); return o; }
  insert(key, mh) {
    if (this.keys.has(key)) throw new Error('key already present');
    const bands = this.#bands(mh); this.keys.set(key, bands);
    bands.forEach((k, i) => { const t = this.tables[i]; const l = t.get(k); if (l) l.push(key); else t.set(k, [key]); });
  }
  remove(key) {
    const bands = this.keys.get(key); if (!bands) return false;
    bands.forEach((k, i) => { const t = this.tables[i], l = t.get(k).filter((x) => x !== key); if (l.length) t.set(k, l); else t.delete(k); });
    this.keys.delete(key); return true;
  }
  /** Keys of items that share at least one band with the query (candidates: verify with an exact score). */
  query(mh) { const out = new Set(); this.#bands(mh).forEach((k, i) => { const l = this.tables[i].get(k); if (l) for (const x of l) out.add(x); }); return [...out]; }
}
