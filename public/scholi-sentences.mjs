/** Sentence-level detection of lightly edited text.
 *  1. MinHash + LSH (Datasketch-style) finds candidate source sentences without comparing every pair.
 *  2. RapidFuzz-style scores (ratio / token_sort_ratio) verify each candidate.
 *  Work is bounded (pair cap and time budget) so a very large paste cannot freeze a school computer. */
import { MinHash, MinHashLSH } from './scholi-minhash.mjs';
import { ratio, tokenSortRatio } from './scholi-fuzzy.mjs';

const WORD = /[\p{L}\p{N}]+/gu;
export const normWords = (s) => [...String(s).normalize('NFKC').toLowerCase().matchAll(WORD)].map((m) => m[0]);
/** Sentence character spans. Abbreviations may split a sentence; that only makes matching slightly more cautious. */
export function sentenceSpans(text) {
  const out = [];
  for (const m of String(text).matchAll(/[^.!?\n]+(?:[.!?]+["”')\]]*|\n|$)/g)) if (m[0].trim()) out.push({ a: m.index, b: m.index + m[0].length, text: m[0] });
  return out;
}
const features = (w) => { const f = w.slice(); for (let i = 0; i + 1 < w.length; i++) f.push(w[i] + '_' + w[i + 1]); return f; };

/** @param draftText  the draft
 *  @param tokens     draft word tokens [{a,b,v}] (character offsets into draftText)
 *  @param sources    [{text}] comparison sources (already filtered)
 *  @param isTaken    (tokenIndex) => true when a word is excluded or already matched
 *  @returns {matches:[{from,to,src,score}], stats} where from/to are draft token indices (to exclusive) */
export function fuzzySentenceMatches(draftText, tokens, sources, isTaken, { minWords = 8, maxWords = 120, threshold = 80, numPerm = 64, lshThreshold = 0.3, maxPairs = 6000, budgetMs = 1500, stop = new Set(), now = Date.now } = {}) {
  const started = now(), stats = { sentencesChecked: 0, candidates: 0, verified: 0, truncated: false };
  const matches = [], spans = sentenceSpans(draftText);
  // map each draft sentence to its token range (tokens are in order)
  const dsent = []; let ti = 0;
  for (const sp of spans) {
    while (ti < tokens.length && tokens[ti].a < sp.a) ti++;
    let tj = ti; while (tj < tokens.length && tokens[tj].b <= sp.b) tj++;
    const n = tj - ti; if (n >= minWords && n <= maxWords) dsent.push({ from: ti, to: tj, words: tokens.slice(ti, tj).map((t) => t.v) });
    ti = tj;
  }
  const meaningful = (w) => w.filter((x) => !stop.has(x)).length / w.length >= 0.4;
  const queries = dsent.filter((s) => meaningful(s.words)).map((s) => ({ ...s, mh: MinHash.from(features(s.words), numPerm), text: s.words.join(' ') }));
  let pairs = 0; const done = new Set();
  sources.forEach((src, si) => {
    if (stats.truncated) return;
    const lsh = new MinHashLSH({ threshold: lshThreshold, numPerm }), store = [];
    for (const sp of sentenceSpans(String(src.text || '').slice(0, 60000))) {
      const w = normWords(sp.text); if (w.length < minWords || w.length > maxWords) continue;
      const k = store.length; store.push(w.join(' ')); lsh.insert(k, MinHash.from(features(w), numPerm));
    }
    if (!store.length) return;
    for (const q of queries) {
      if (done.has(q.from)) continue; // first matching source wins, as in the exact pass
      if (now() - started > budgetMs || pairs > maxPairs) { stats.truncated = true; return; }
      let free = 0; for (let k = q.from; k < q.to; k++) if (!isTaken(k)) free++;
      if (free < (q.to - q.from) * 0.5) continue; // mostly handled already
      stats.sentencesChecked++;
      const cands = lsh.query(q.mh); stats.candidates += cands.length;
      let best = 0;
      for (const c of cands.slice(0, 8)) { pairs++; stats.verified++; const v = Math.max(ratio(q.text, store[c]), tokenSortRatio(q.text, store[c])); if (v > best) best = v; }
      if (best >= threshold) { done.add(q.from); matches.push({ from: q.from, to: q.to, src: si, score: Math.round(best * 10) / 10 }); }
    }
  });
  return { matches, stats };
}
