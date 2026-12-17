/* Hybrid retrieval over a candidate pool: BM25 + fuzzy (+ optional vector) fused with Reciprocal Rank Fusion, metadata filters,
   dedupe, and a configurable quality score. Embeddings are OPTIONAL: when no vectors are supplied the vector ranker is skipped
   and the result says so. Pure functions. */
import { normalize, editDistance } from './query.mjs';
const tok = (s) => normalize(s).split(' ').filter((w) => w.length > 1);

export function buildIndex(docs, field = (d) => `${d.title || ''} ${d.title || ''} ${d.text || d.abstract || ''}`) {
  const items = docs.map((d, i) => { const t = tok(field(d)); const tf = new Map(); t.forEach((w) => tf.set(w, (tf.get(w) || 0) + 1)); return { i, d, tf, len: t.length }; });
  const df = new Map(); items.forEach((x) => x.tf.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1)));
  const avg = items.reduce((a, x) => a + x.len, 0) / Math.max(1, items.length);
  return { items, df, N: items.length, avg: avg || 1 };
}
export function bm25(index, query, { k1 = 1.4, b = 0.75 } = {}) {
  const q = [...new Set(tok(query))];
  return index.items.map((x) => { let s = 0; for (const w of q) { const f = x.tf.get(w); if (!f) continue; const n = index.df.get(w) || 0; const idf = Math.log(1 + (index.N - n + 0.5) / (n + 0.5)); s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (x.len / index.avg)))); } return { i: x.i, score: s }; }).filter((x) => x.score > 0).sort((a, b2) => b2.score - a.score);
}
/** Token-set fuzzy similarity (typo tolerant): fraction of query tokens with a close match in the document title. */
export function fuzzy(docs, query) {
  const q = [...new Set(tok(query))];
  const sim = (a, b) => { if (a === b) return 1; if (a.length < 4 || b.length < 4) return 0; const d = editDistance(a, b, 2); const m = Math.max(a.length, b.length); return d <= (m >= 8 ? 2 : 1) ? 1 - d / m : 0; };
  return docs.map((d, i) => { const dt = [...new Set(tok(d.title || ''))]; let s = 0; for (const w of q) { let best = 0; for (const x of dt) best = Math.max(best, sim(w, x)); s += best; } return { i, score: q.length ? s / q.length : 0 }; }).filter((x) => x.score > 0.5).sort((a, b) => b.score - a.score);
}
export const cosine = (a, b) => { let d = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return na && nb ? d / Math.sqrt(na * nb) : 0; };
export function vectorRank(docs, queryVec, minSim = 0.2) {
  if (!queryVec) return null;
  const r = docs.map((d, i) => ({ i, score: Array.isArray(d.embedding) && d.embedding.length === queryVec.length ? cosine(d.embedding, queryVec) : -1 })).filter((x) => x.score >= minSim);
  return r.length ? r.sort((a, b) => b.score - a.score) : null;
}
/** Reciprocal Rank Fusion. `lists` are arrays of {i}; returns [{i, rrf, ranks}] best first. k=60 is the usual constant. */
export function rrf(lists, { k = 60, weights = [] } = {}) {
  const m = new Map();
  lists.forEach((list, li) => { if (!list) return; list.forEach((x, r) => { const e = m.get(x.i) || { i: x.i, rrf: 0, ranks: {} }; e.rrf += (weights[li] ?? 1) / (k + r + 1); e.ranks[li] = r + 1; m.set(x.i, e); }); });
  return [...m.values()].sort((a, b) => b.rrf - a.rrf);
}
export function applyFilters(docs, f = {}) {
  return docs.filter((d) => (!f.yearFrom || (d.year && d.year >= f.yearFrom)) && (!f.yearTo || (d.year && d.year <= f.yearTo)) && (!f.type || f.type === 'any' || d.type === f.type) && (!f.openAccess || d.isOpenAccess) && (!f.fullText || d.fullTextUrl || d.oaUrl) && (!f.country || (d.countries || []).includes(f.country) || (f.country === 'PH' && d.phRelated)) && (!f.institution || (d.institutions || []).some((x) => x.toLowerCase().includes(String(f.institution).toLowerCase()))) && (!f.discipline || String(d.discipline || '').toLowerCase().includes(String(f.discipline).toLowerCase())));
}
const normDoi = (d) => String(d || '').toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '').trim();
/** Dedupe by DOI, else by normalised title (+year within 1). Merges providers. A preprint is NOT merged with its published version (different DOI). */
export function dedupe(docs) {
  const byKey = new Map(), out = [];
  for (const d of docs) {
    const doi = normDoi(d.doi), tk = tok(d.title || '').join(' '), key = doi ? 'd:' + doi : 't:' + tk;
    let hit = byKey.get(key) || (doi ? null : null);
    if (!hit && !doi && tk) hit = out.find((o) => !o.doi && tok(o.title || '').join(' ') === tk && Math.abs((o.year || 0) - (d.year || 0)) <= 1);
    if (hit) { hit.providers = [...new Set([...(hit.providers || [hit.provider]), d.provider])]; for (const k of ['abstract', 'text', 'oaUrl', 'fullTextUrl', 'license', 'venue']) if (!hit[k] && d[k]) hit[k] = d[k]; hit.isOpenAccess = hit.isOpenAccess || d.isOpenAccess; hit.retracted = hit.retracted || d.retracted; }
    else { const c = { ...d, doi, providers: [d.provider] }; byKey.set(key, c); out.push(c); }
  }
  return out;
}
export const DEFAULT_WEIGHTS = { relevance: 0.5, recency: 0.08, type: 0.08, openAccess: 0.08, doi: 0.06, fullText: 0.06, philippine: 0.08, method: 0.04, provenance: 0.02 };
const TYPE_Q = { article: 1, 'peer-reviewed': 1, review: 1, book: .7, thesis: .8, dissertation: .8, government: .8, proceedings: .7, preprint: .45, dataset: .4, other: .3 };
export const classifyType = (d) => { const t = String(d.type || '').toLowerCase(); if (/preprint/.test(t)) return 'preprint'; if (/thesis|dissertation/.test(t)) return 'thesis'; if (/proceed|conference/.test(t)) return 'proceedings'; if (/report|government|policy/.test(t)) return 'government'; if (/book/.test(t)) return 'book'; if (/dataset/.test(t)) return 'dataset'; if (/article|journal/.test(t)) return 'article'; return t || 'other'; };
/** Final ranking. Citation counts are deliberately NOT used. Retracted work is excluded from ranking and labelled. */
export function qualityScore(d, relevance, { weights = DEFAULT_WEIGHTS, now = new Date().getFullYear(), plan = null } = {}) {
  const w = { ...DEFAULT_WEIGHTS, ...weights };
  const age = d.year ? Math.max(0, now - d.year) : 15;
  const method = /\b(randomi[sz]ed|quasi-experimental|systematic review|meta-analysis|survey|mixed[- ]methods|case study|phenomenolog|ethnograph|longitudinal)\b/i.test(`${d.title} ${d.abstract || d.text || ''}`) ? 1 : 0;
  const s = w.relevance * relevance + w.recency * Math.max(0, 1 - age / 20) + w.type * (TYPE_Q[classifyType(d)] ?? .3) + w.openAccess * (d.isOpenAccess ? 1 : 0) + w.doi * (/^10\.\d{4,9}\//.test(d.doi || '') ? 1 : 0) + w.fullText * (d.fullTextUrl || d.oaUrl ? 1 : 0) + w.philippine * (d.phRelated || d.phInstitution ? 1 : 0) + w.method * method + w.provenance * Math.min(1, ((d.providers || []).length || 1) / 3);
  return d.retracted ? 0 : s;
}
/** Full pipeline. Returns ranked docs with `_score`, `_why`, and which rankers contributed. */
export function search(docs, query, { filters = {}, limit = 20, threshold = 0.0, queryVec = null, weights, plan = null } = {}) {
  const pool = dedupe(applyFilters(docs, filters));
  if (!pool.length) return { results: [], rankers: [], total: 0 };
  const idx = buildIndex(pool), kw = bm25(idx, query), fz = fuzzy(pool, query), vec = vectorRank(pool, queryVec);
  const fused = rrf([kw, vec, fz], { weights: [1, 1, .5] });
  const top = fused[0]?.rrf || 1;
  const rows = fused.map((f) => { const d = pool[f.i], rel = f.rrf / top; return { ...d, type: classifyType(d), _relevance: +rel.toFixed(4), _score: +qualityScore(d, rel, { weights, plan }).toFixed(4), _ranks: f.ranks, _why: [f.ranks[0] && 'keyword', f.ranks[1] && 'semantic', f.ranks[2] && 'fuzzy'].filter(Boolean) }; }).filter((r) => r._relevance >= threshold || r.retracted);
  rows.sort((a, b) => b._score - a._score);
  return { results: rows.slice(0, limit), rankers: ['bm25', vec ? 'vector' : null, 'fuzzy'].filter(Boolean), total: rows.length, vectorUsed: !!vec };
}
/* ---- offline relevance metrics ---- */
export const precisionAtK = (ranked, rel, k) => ranked.slice(0, k).filter((x) => rel.has(x)).length / k;
export const recallAtK = (ranked, rel, k) => (rel.size ? ranked.slice(0, k).filter((x) => rel.has(x)).length / rel.size : 0);
export const mrr = (ranked, rel) => { const i = ranked.findIndex((x) => rel.has(x)); return i < 0 ? 0 : 1 / (i + 1); };
export const ndcgAtK = (ranked, rel, k) => { const dcg = ranked.slice(0, k).reduce((a, x, i) => a + (rel.has(x) ? 1 / Math.log2(i + 2) : 0), 0); let ideal = 0; for (let i = 0; i < Math.min(k, rel.size); i++) ideal += 1 / Math.log2(i + 2); return ideal ? dcg / ideal : 0; };
