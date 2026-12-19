/** Text-reuse measures following the documented Textreuse (rOpenSci, MIT) approach, for word tokens:
 *  shingles, Jaccard similarity, ratio of matches (containment) and Smith-Waterman local alignment.
 *  Plain JavaScript, browser-safe. Local alignment is O(n*m), so it refuses inputs above maxTokens instead of freezing the page. */
export const shingles = (tokens, k = 5) => { const s = new Set(); for (let i = 0; i + k <= tokens.length; i++) s.add(tokens.slice(i, i + k).join(' ')); return s; };
const inter = (a, b) => { let n = 0; const [s, l] = a.size <= b.size ? [a, b] : [b, a]; for (const x of s) if (l.has(x)) n++; return n; };
/** |A and B| / |A or B| */
export const jaccardSimilarity = (a, b) => { const i = inter(a, b), u = a.size + b.size - i; return u ? i / u : 0; };
/** Share of A found in B: |A and B| / |A| (Textreuse ratio_of_matches). Directional: A is the draft. */
export const containment = (a, b) => (a.size ? inter(a, b) / a.size : 0);
/** Smith-Waterman on word tokens with Textreuse defaults (match 2, mismatch -1, gap -1). Returns the best locally aligned passage. */
export function alignLocal(a, b, { match = 2, mismatch = -1, gap = -1, maxTokens = 2500 } = {}) {
  const n = a.length, m = b.length;
  if (!n || !m) return { score: 0, matches: 0, length: 0, aStart: 0, aEnd: 0, bStart: 0, bEnd: 0 };
  if (n > maxTokens || m > maxTokens) return { skipped: true, reason: 'too long for local alignment' };
  const W = m + 1, dir = new Uint8Array((n + 1) * W); // 1 diag, 2 up, 3 left, 0 stop
  let prev = new Int16Array(W), cur = new Int16Array(W), best = 0, bi = 0, bj = 0;
  for (let i = 1; i <= n; i++) {
    cur[0] = 0;
    for (let j = 1; j <= m; j++) {
      const d = prev[j - 1] + (a[i - 1] === b[j - 1] ? match : mismatch), u = prev[j] + gap, l = cur[j - 1] + gap;
      let v = 0, t = 0; if (d > v) { v = d; t = 1; } if (u > v) { v = u; t = 2; } if (l > v) { v = l; t = 3; }
      cur[j] = v; dir[i * W + j] = t; if (v > best) { best = v; bi = i; bj = j; }
    }
    [prev, cur] = [cur, prev];
  }
  let i = bi, j = bj, matches = 0, length = 0;
  while (i > 0 && j > 0 && dir[i * W + j]) {
    const t = dir[i * W + j]; length++;
    if (t === 1) { if (a[i - 1] === b[j - 1]) matches++; i--; j--; } else if (t === 2) i--; else j--;
  }
  return { score: best, matches, length, aStart: i, aEnd: bi, bStart: j, bEnd: bj };
}
