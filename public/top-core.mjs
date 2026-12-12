/**
 * Top borrowers and Top 10 books: the rules, in one place.
 * Pure functions with no network and no DOM, imported by the server (lib/top), the librarian page and the tests.
 *
 * Privacy: the public board is built here, on the server. Unless the librarian chooses "full", a student's
 * last name never leaves the server (see maskName and publicBoard).
 */

export const MAX_BORROWERS = 600;
export const MAX_BOOKS = 10;
export const NAME_MODES = ['initial', 'first', 'full'];
export const DEFAULT_SETTINGS = { names: 'initial', perGrade: 1, period: '', showBorrowers: true, showBooks: true, term: 1, effect: 'flip' };
export const EFFECTS = ['glass', 'silk', 'flashlight', 'pour', 'ripple', 'trail', 'sunset', 'flip', 'liquid', 'whirlpool', 'cube', 'doors', 'mix'];

const CTRL = /[\u0000-\u001f\u007f<>]/g;
export const tidy = (s, max = 80) => String(s ?? '').replace(CTRL, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const int = (v, lo, hi, d = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

/* ---------- names ---------- */

/** "Dela Cruz, Maria S." becomes "Maria S. Dela Cruz". Names without a comma are kept as typed. */
export function normalizeName(raw) {
  const s = tidy(raw, 60);
  const m = s.match(/^([^,]+),\s*(.+)$/);
  return m ? tidy(`${m[2]} ${m[1]}`, 60) : s;
}

/** mode "initial": first name and the first letter of the last name ("Maria D."). "first": first name only. "full": as entered. */
export function maskName(name, mode = 'initial') {
  const n = normalizeName(name);
  if (mode === 'full') return n;
  const parts = n.split(' ').filter(Boolean);
  if (!parts.length) return '';
  if (mode === 'first' || parts.length === 1) return parts[0];
  const last = parts[parts.length - 1].replace(/^[^\p{L}]+/u, '');
  return `${parts.slice(0, -1).join(' ')} ${last ? last[0].toUpperCase() + '.' : ''}`.trim();
}

/* ---------- grades ---------- */

/** "7", "G7", "gr. 7", "Grade 7" => "Grade 7". "K", "Kinder" => "Kindergarten". Anything else is kept (title-cased, max 24 chars). */
export function normalizeGrade(raw) {
  const s = tidy(raw, 24);
  if (!s) return '';
  if (/^(k|kinder|kindergarten|k\d)$/i.test(s)) return 'Kindergarten';
  const m = s.match(/^(?:grade|gr\.?|g|year|yr\.?)?\s*-?\s*(\d{1,2})(?:st|nd|rd|th)?$/i);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `Grade ${Number(m[1])}`;
  return s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}
export const gradeOrder = (g) => { if (g === 'Kindergarten') return 0; const m = /^Grade (\d+)$/.exec(g); return m ? Number(m[1]) : 100; };

/* ---------- books ---------- */

export const newBookId = () => 'b_' + Array.from(globalThis.crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('');
export const BOOK_ID = /^b_[a-f0-9]{8}$/;

/** Lowercase letters and digits only: "Noli Me Tangere!" and "noli me tangere" are the same title. */
export const titleKey = (t) => String(t ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/* ---------- the stored board ---------- */

export function cleanSettings(x = {}) {
  return {
    names: NAME_MODES.includes(x.names) ? x.names : DEFAULT_SETTINGS.names,
    perGrade: 1,
    period: tidy(x.period, 60),
    showBorrowers: x.showBorrowers !== false,
    showBooks: x.showBooks !== false,
    term: [1, 2, 3].includes(Number(x.term)) ? Number(x.term) : 1,
    effect: EFFECTS.includes(x.effect) ? x.effect : 'flip',
    slideFx: Object.fromEntries(Object.entries(x.slideFx || {}).filter(([k, v]) => /^(g:[\p{L}\p{N} ]{1,24}|b:([1-9]|10))$/u.test(k) && EFFECTS.includes(v))),
  };
}

export function cleanBoard(raw = {}) {
  const seen = new Set();
  const borrowers = (Array.isArray(raw.borrowers) ? raw.borrowers : []).slice(0, MAX_BORROWERS).map((b) => ({
    name: normalizeName(b?.name), grade: normalizeGrade(b?.grade), section: tidy(b?.section, 30), count: int(b?.count, 0, 9999),
  })).filter((b) => b.name && b.grade && b.count > 0);
  const books = (Array.isArray(raw.books) ? raw.books : []).slice(0, MAX_BOOKS).map((b) => {
    let id = BOOK_ID.test(String(b?.id)) && !seen.has(b.id) ? b.id : newBookId();
    while (seen.has(id)) id = newBookId();
    seen.add(id);
    return { id, title: tidy(b?.title, 140), author: tidy(b?.author, 100), callNumber: tidy(b?.callNumber, 40), category: tidy(b?.category, 60), publisher: tidy(b?.publisher, 100), year: tidy(b?.year, 12), isbn: tidy(b?.isbn, 32), blurb: tidy(b?.blurb, 360), borrowed: int(b?.borrowed, 0, 99999), cover: int(b?.cover, 0, Number.MAX_SAFE_INTEGER) };
  }).filter((b) => b.title);
  return { version: 1, updated: raw.updated || '', settings: cleanSettings(raw.settings), borrowers, books };
}

/** Standard competition ranking: equal counts share a rank (1, 1, 3). */
export function ranked(rows, key) {
  let rank = 0, prev = null;
  return rows.map((r, i) => { if (r[key] !== prev) { rank = i + 1; prev = r[key]; } return { ...r, rank }; });
}

// One reader per normalized grade, preserving the original records for editing.
export function gradeHighlights(rows) {
  const best = new Map();
  for (const row of rows) {
    const prior = best.get(row.grade);
    if (!prior || row.count > prior.count ||
        (row.count === prior.count && row.name.localeCompare(prior.name, 'en') < 0))
      best.set(row.grade, row);
  }
  return [...best.values()].sort((a,b) => gradeOrder(a.grade)-gradeOrder(b.grade) || a.grade.localeCompare(b.grade));
}

/** What visitors may see. Names are masked here; ids and counts only. */
export function publicBoard(board, coverUrl = (b) => (b.cover ? `/api/top/cover?id=${b.id}&v=${b.cover}` : null)) {
  const b = cleanBoard(board), s = b.settings;
  const grades = gradeHighlights(b.borrowers).map(r => ({
    grade:r.grade, borrowers:[{ name:maskName(r.name,s.names), section:r.section, count:r.count }]
  }));
  const books = ranked([...b.books].filter((x) => x.borrowed > 0).sort((x, y) => y.borrowed - x.borrowed || x.title.localeCompare(y.title)), 'borrowed')
    .map((x) => ({ id: x.id, rank: x.rank, title: x.title, author: x.author, callNumber: x.callNumber, category:x.category, publisher:x.publisher, year:x.year, isbn:x.isbn, blurb: x.blurb, borrowed: x.borrowed, cover: coverUrl(x) }));
  return { ok: true, updated: b.updated, period: [`Term ${s.term}`, s.period].filter(Boolean).join(' · '), term: s.term, effect: s.effect, slideFx: s.slideFx, show: { borrowers: s.showBorrowers && grades.length > 0, books: s.showBooks && books.length > 0 }, grades: s.showBorrowers ? grades : [], books: s.showBooks ? books : [] };
}

/* ---------- reading what a librarian pastes (CSV, or straight from Excel as tab-separated text) ---------- */

export function splitDelimited(text) {
  const src = String(text ?? '').replace(/^﻿/, '');
  const first = src.split(/\r?\n/, 1)[0] || '';
  const delim = [['\t', first.split('\t').length], [',', first.split(',').length], [';', first.split(';').length]].sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows.slice(0, 20000);
}

const HEAD = {
  name: /^(name|student|student name|borrower|borrower name|pangalan|full name)$/i,
  grade: /^(grade|grade level|level|year|year level|baitang)$/i,
  section: /^(section|class|sec|seksyon)$/i,
  count: /^(count|borrowed|total|books|books borrowed|loans|no of books|number of books|times borrowed|borrow count)$/i,
  title: /^(title|book|book title|titulo|libro)$/i,
};

/**
 * Turns a pasted table into totals.
 * With a header row it understands: name, grade, section, count and/or title. One row per loan (no count column) or one row per student/book (with a count column) both work.
 * Without a header it reads the columns as: name, grade, section, count.
 * @returns {{borrowers: object[], books: {title:string,count:number}[], rows:number, skipped:number, columns:string[]}}
 */
export function parseBorrowTable(text) {
  const rows = splitDelimited(text);
  if (!rows.length) return { borrowers: [], books: [], rows: 0, skipped: 0, columns: [] };
  const known = (cells) => cells.map((c) => Object.keys(HEAD).find((k) => HEAD[k].test(tidy(c, 40))) || '');
  let map = known(rows[0]), body = rows;
  if (map.some(Boolean)) body = rows.slice(1); else map = ['name', 'grade', 'section', 'count'];
  const col = (k) => map.indexOf(k);
  const iN = col('name'), iG = col('grade'), iS = col('section'), iC = col('count'), iT = col('title');
  const people = new Map(), books = new Map(); let skipped = 0;
  for (const r of body) {
    const n = iC >= 0 ? Number(String(r[iC] ?? '').trim()) : 1;
    const add = Number.isFinite(n) && n > 0 ? Math.floor(n) : (iC >= 0 ? 0 : 1);
    if (iC >= 0 && (!Number.isInteger(n) || n < 1)) { skipped++; continue; }
    if (iT >= 0 && tidy(r[iT])) { const k = titleKey(r[iT]); if (k) { const cur = books.get(k) || { title: tidy(r[iT], 140), count: 0 }; cur.count += add || 1; books.set(k, cur); } }
    if (iN < 0) continue;
    const name = normalizeName(r[iN]), grade = normalizeGrade(iG >= 0 ? r[iG] : ''), section = tidy(iS >= 0 ? r[iS] : '', 30);
    if (!name || !grade || !add) { if (iT < 0) skipped++; continue; }
    const key = `${name.toLowerCase()}|${grade}|${section.toLowerCase()}`;
    const cur = people.get(key) || { name, grade, section, count: 0 }; cur.count += add; people.set(key, cur);
  }
  const borrowers = [...people.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return { borrowers, books: [...books.values()].sort((a, b) => b.count - a.count), rows: body.length, skipped, columns: map.filter(Boolean) };
}

export function importedBooks(previous, totals) {
  const saved=new Map(previous.filter(b=>b.title).map(b=>[titleKey(b.title),b]));
  return [...totals].sort((a,b)=>b.count-a.count||a.title.localeCompare(b.title)).slice(0,MAX_BOOKS)
    .map(({title,count})=>({...saved.get(titleKey(title)),title,borrowed:count}));
}
