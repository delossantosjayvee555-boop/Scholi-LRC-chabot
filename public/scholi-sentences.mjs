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
export function fuzzySentenceMatches(draftText, tokens, sources, isTaken, { minWords = 8, maxWords = 120, threshold = 80, numPerm = 64, lshThreshold = 0.3, maxPairs = 6000, budgetMs = 1500, excluded = ()=>false, stop = new Set(), now = Date.now } = {}) {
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
  // Index the draft once. Stream references and retain the strongest verified match.
  const index = new MinHashLSH({threshold:lshThreshold,numPerm});
  const best = new Map(), seen = new Set();
  for (const q of dsent) {
    if (now()-started > budgetMs) { stats.truncated=true; break; }
    if (q.words.some((_,i)=>excluded(q.from+i)) || !meaningful(q.words) || q.words.every((_,i)=>isTaken(q.from+i))) continue;
    q.text=q.words.join(' ');
    index.insert(q,MinHash.from(features(q.words),numPerm));
  }
  stats.sentencesChecked=index.size;
  if (!index.size) return {matches,stats};
  scan: for (const [src,source] of sources.entries()) {
    for (const sp of sentenceSpans(String(source.text||'').slice(0,60000))) {
      if (now()-started > budgetMs) { stats.truncated=true; break scan; }
      const w=normWords(sp.text), text=w.join(' ');
      if (w.length<minWords-1 || w.length>maxWords || seen.has(text)) continue;
      seen.add(text);
      const candidates=index.query(MinHash.from(features(w),numPerm));
      stats.candidates+=candidates.length;
      for (const q of candidates) {
        if (stats.verified>=maxPairs || now()-started>budgetMs) { stats.truncated=true; break scan; }
        stats.verified++;
        const score=Math.max(ratio(q.text,text),tokenSortRatio(q.text,text));
        if (score>=threshold && score>(best.get(q)?.score||0))
          best.set(q,{from:q.from,to:q.to,src,score,sourceStart:sp.a,sourceEnd:sp.b});
      }
    }
  }
  for (const m of best.values()) matches.push({...m,score:Math.round(m.score*10)/10});
  return {matches,stats};
}
