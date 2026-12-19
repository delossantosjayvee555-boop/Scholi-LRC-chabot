/**
 * Finds a book's title from what the OCR engine read off a cover photo, then matches it to the library catalog.
 * Pure functions, no DOM and no network: the librarian page runs the OCR engine and passes its result here.
 *
 * Why this is a heuristic and not a guarantee: a cover's title is almost always its largest type, so the biggest
 * text block is the first guess; the catalog match corrects spelling mistakes the OCR makes on stylised lettering.
 * The librarian always sees and can edit the result before it is saved.
 */
import { titleKey } from './top-core.mjs';

const ARTICLES = new Set(['the', 'a', 'an', 'ang']);
const SMALL = new Set(['a', 'an', 'the', 'of', 'and', 'in', 'on', 'at', 'to', 'for', 'by', 'sa', 'ng', 'ang', 'mga', 'ni', 'at', 'o']);

/** Tesseract.js returns lines directly (data.lines) or nested in blocks > paragraphs > lines, depending on version and options. */
export function linesFrom(data) {
  if (Array.isArray(data?.lines) && data.lines.length) return data.lines;
  const out = [];
  for (const b of data?.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) out.push(l);
  return out;
}

const cleanLine = (s) => String(s ?? '').replace(/[|_~^<>{}\[\]\\\/@#*=+]/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const letterRatio = (s) => { const t = s.replace(/\s/g, ''); return t ? (t.match(/\p{L}/gu) || []).length / t.length : 0; };

export function titleCase(s, force = false) {
  const letters = s.replace(/[^\p{L}]/gu, '');
  const shouty = force || (letters.length > 3 && letters === letters.toUpperCase());
  const words = s.split(' ');
  return words.map((w, i) => {
    if (!shouty) return w;
    const lower = w.toLowerCase();
    return i > 0 && SMALL.has(lower) ? lower : lower.replace(/^\p{L}/u, (c) => c.toUpperCase());
  }).join(' ');
}

/** "IMG_2231.jpg", "Screenshot 2026..." and similar camera names are not titles. "noli-me-tangere.jpg" is. */
export function titleFromFileName(name) {
  const base = String(name ?? '').replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]{2,5}$/i, '');
  if (!base || /^(img|dsc|pxl|photo|image|screenshot|scan|cover|download|whatsapp|received|mvimg|pict)[\s_\-.]*\d*/i.test(base) && !/[a-z]{4,}\s+[a-z]{3,}/i.test(base.replace(/[_\-.]+/g, ' ').replace(/^(img|dsc|pxl|photo|image|screenshot|scan|cover)\s*/i, ''))) return '';
  const t = cleanLine(base.replace(/[_\-.]+/g, ' ').replace(/\(\d+\)|\bcopy\b/gi, ''));
  return letterRatio(t) >= 0.7 && t.length >= 4 ? titleCase(t, true) : '';
}

/**
 * Ranked guesses for the title, best first.
 * @param {object[]} lines     OCR lines: { text, confidence, bbox: { x0, y0, x1, y1 } }
 * @param {{fileName?: string, max?: number}} opts
 * @returns {{ text: string, source: 'cover'|'cover-line'|'file-name', score: number }[]}
 */
export function titleCandidates(lines, { fileName = '', max = 5 } = {}) {
  const items = (lines || []).map((l) => {
    const text = cleanLine(l.text), b = l.bbox || {};
    return { text, h: Math.max(0, (b.y1 ?? 0) - (b.y0 ?? 0)), y: b.y0 ?? 0, conf: Number.isFinite(l.confidence) ? l.confidence : 70 };
  }).filter((l) => l.text.length >= 3 && l.h > 0 && l.conf >= 35 && letterRatio(l.text) >= 0.6 && /\p{L}{2}/u.test(l.text));
  const out = [];
  const push = (text, source, score) => { const t = titleCase(text.replace(/\s+([,.:;!?])/g, '$1')); const k = titleKey(t); if (k.length >= 3 && !out.some((o) => titleKey(o.text) === k)) out.push({ text: t, source, score }); };

  if (items.length) {
    const maxH = Math.max(...items.map((i) => i.h));
    const big = items.filter((i) => i.h >= maxH * 0.55).sort((a, b) => a.y - b.y);
    // Neighbouring big lines are one wrapped title ("THE LITTLE" / "PRINCE").
    const blocks = [];
    for (const l of big) {
      const last = blocks[blocks.length - 1];
      const lastLine = last && last.lines[last.lines.length - 1];
      if (last && l.y - (lastLine.y + lastLine.h) <= Math.max(l.h, lastLine.h) * 1.1) last.lines.push(l); else blocks.push({ lines: [l] });
    }
    blocks.forEach((b) => { b.text = b.lines.map((l) => l.text).join(' '); b.h = b.lines.reduce((s, l) => s + l.h, 0) / b.lines.length; b.score = b.h * Math.min(Math.max(b.text.split(' ').length, 1), 6) * (b.lines.reduce((s, l) => s + l.conf, 0) / b.lines.length / 100); });
    blocks.sort((a, b) => b.score - a.score);
    const top = blocks[0]?.score || 1;
    blocks.slice(0, 3).forEach((b) => push(b.text, 'cover', Math.round((b.score / top) * 100) / 100));
    big.filter((l) => !blocks.slice(0, 1).some((b) => b.lines.includes(l))).slice(0, 3).forEach((l) => push(l.text, 'cover-line', 0.3));
  }
  const fromFile = titleFromFileName(fileName);
  if (fromFile) push(fromFile, 'file-name', out.length ? 0.2 : 0.5);
  return out.slice(0, max);
}

/* ---------- matching a guess to the catalog ---------- */

const tokens = (s) => titleKey(s).split(' ').filter(Boolean);
function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}

/** 0..1. High when the words overlap, when one title contains the other, or when the letters differ only by OCR slips. */
export function similarity(a, b) {
  const ka = titleKey(a), kb = titleKey(b);
  if (!ka || !kb) return 0;
  if (ka === kb) return 1;
  const ta = tokens(a), tb = tokens(b), sb = new Set(tb);
  const common = ta.filter((t) => sb.has(t)).length;
  const dice = (2 * common) / (ta.length + tb.length);
  const contain = common === Math.min(ta.length, tb.length) && common >= 2 ? 0.88 : 0;
  const chars = 1 - levenshtein(ka, kb) / Math.max(ka.length, kb.length);
  // "Hobbit" is the start of "The Hobbit, or, There and back again": a plausible match, but not a sure one.
  const strip = (t) => t.filter((x) => !ARTICLES.has(x)), pa = strip(ta), pb = strip(tb), [short, long] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
  const prefix = short.length && short.length < long.length && short.every((w, i) => w === long[i]) ? 0.7 : 0;
  return Math.max(dice, contain, chars, prefix);
}

/** The words worth sending to the catalog search for a guess. */
export const searchQueryFor = (text) => tokens(text).filter((t) => !SMALL.has(t)).slice(0, 6).join(' ');

/**
 * @param {string[]} guesses  candidate title texts, best first
 * @param {{title:string, author?:string, callNumber?:string}[]} books  catalog results for those guesses
 * @returns {{ book: object, score: number, guess: string } | null}
 */
export function pickCatalogMatch(guesses, books, minScore = 0.6) {
  let best = null;
  for (const g of guesses) for (const b of books || []) {
    const s = similarity(g, b.title);
    if (!best || s > best.score) best = { book: b, score: Math.round(s * 100) / 100, guess: g };
  }
  return best && best.score >= minScore ? best : null;
}

/**
 * Combines the guesses from several OCR passes (different image scales). A guess several passes agree on rises;
 * a guess that is mostly punctuation, digits or one-letter fragments is dropped.
 * @param {{text:string, source:string, score:number}[][]} passes
 */
export function mergeCandidates(passes, { max = 6 } = {}) {
  const pool = new Map();
  for (const list of passes) for (const c of list) {
    const words = c.text.split(' ').filter(Boolean);
    const wordlike = words.filter((w) => /^\p{L}{2,}[.,:;!?']*$/u.test(w) || SMALL.has(w.toLowerCase()) || /^[sSaAiI]$/.test(w));
    if (c.source !== 'file-name' && (wordlike.length < Math.ceil(words.length * 0.66) || !wordlike.some((w) => w.length >= 3))) continue;
    const k = titleKey(c.text);
    const cur = pool.get(k) || { text: c.text, source: c.source, score: 0, passes: 0 };
    cur.score += c.score; cur.passes += 1; pool.set(k, cur);
  }
  return [...pool.values()].sort((a, b) => b.passes - a.passes || b.score - a.score).slice(0, max).map(({ text, source, score, passes }) => ({ text, source, score: Math.round(score * 100) / 100, passes }));
}
