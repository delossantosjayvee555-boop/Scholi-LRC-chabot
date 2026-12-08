/* ScholiNexus cataloging helpers: Cutter numbers, MARC 21, name headings, metadata quality checks.
   Pure rules, no AI. Browser: window.ScholiCat. Node (tests): globalThis.ScholiCat. */
(function (root) {
  'use strict';
  const fold = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '');
  const trim = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  /* ---------- Library of Congress Cutter table (instruction sheet G 63) ---------- */
  const step = (ch, table) => { let n = table[0][1]; for (const [from, v] of table) if (ch >= from) n = v; return n; };
  const VOWEL = [['a', 2], ['d', 3], ['l', 4], ['n', 5], ['p', 6], ['r', 7], ['s', 8], ['u', 9]];
  const AFTER_S = [['a', 2], ['e', 4], ['h', 5], ['m', 6], ['t', 7], ['u', 8], ['w', 9]];
  const AFTER_QU = [['a', 3], ['e', 4], ['i', 5], ['o', 6], ['r', 7], ['t', 8], ['y', 9]];
  const CONSONANT = [['a', 3], ['e', 4], ['i', 5], ['o', 6], ['r', 7], ['u', 8], ['y', 9]];
  const MORE = [['a', 3], ['e', 4], ['i', 5], ['m', 6], ['p', 7], ['t', 8], ['w', 9]];

  function lcCutter(name, digits = 2) {
    const w = fold(name).toLowerCase().replace(/[^a-z]/g, '');
    if (w.length < 2) return null;
    const first = w[0];
    let num, used = 2;
    if ('aeiou'.includes(first)) num = String(step(w[1], VOWEL));
    else if (first === 's') { if (w.startsWith('sch') || w.startsWith('sci')) { num = w[1] === 'c' && w[2] === 'h' ? '3' : '2'; used = num === '3' ? 3 : 2; } else num = String(step(w[1], AFTER_S)); }
    else if (first === 'q') { if (w[1] === 'u' && w[2]) { num = String(step(w[2], AFTER_QU)); used = 3; } else num = '2' + step(w[1], MORE); }
    else num = String(step(w[1], CONSONANT));
    while (num.length < digits && w[used]) num += step(w[used++], MORE);
    return first.toUpperCase() + num;
  }

  /** A librarian's own table (for example Cutter-Sanborn): lines of "name-letters,number". */
  function parseCutterTable(text) {
    const rows = [];
    for (const line of String(text || '').split(/\r?\n/)) {
      const m = line.match(/^\s*"?([A-Za-zÀ-ɏ' .-]+?)"?\s*[,;\t]\s*"?(\d{1,4})"?\s*$/) || line.match(/^\s*(\d{1,4})\s*[,;\t ]\s*([A-Za-zÀ-ɏ' .-]+?)\s*$/);
      if (!m) continue;
      const [key, num] = /^\d/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
      rows.push([fold(key).toLowerCase().replace(/[^a-z]/g, ''), num]);
    }
    return rows.filter((r) => r[0]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  }
  function tableCutter(name, rows) {
    const w = fold(name).toLowerCase().replace(/[^a-z]/g, '');
    let hit = null;
    for (const r of rows) { if (r[0][0] === w[0] && r[0] <= w) hit = r; }
    return hit ? { cutter: w[0].toUpperCase() + hit[1], entry: hit[0] } : null;
  }
  const workMark = (title) => (fold(title).toLowerCase().replace(/^(the|an|a|ang) /, '').match(/[a-z0-9]/) || [''])[0];

  /* ---------- names and headings ---------- */
  const PARTICLE = new Set('de del dela delos da das di dos du la le los san santa van von der den ter bin al'.split(' '));
  const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;
  const CORPORATE = /\b(inc|corp|company|department|university|college|academy|school|association|society|commission|council|institute|foundation|press|publishing|library|office|ministry|center|centre)\b/i;
  const cap = (w) => (/^[a-z]+$/.test(w) || (/^[A-Z]{3,}$/.test(w) && !/^(III|VII)$/.test(w)) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w);

  /** Suggests an "Surname, Forenames" heading. Corporate names are left in direct order. */
  function heading(name) {
    let n = trim(name).replace(/\[.*?\]/g, '').replace(/\s*;.*$/, '').replace(/^(by|dr\.?|mr\.?|mrs\.?|ms\.?|prof\.?|fr\.?|sr\.(?= ))\s+/i, '').replace(/[,.]\s*$/, '').trim();
    if (!n) return '';
    if (CORPORATE.test(n)) return n;
    const initials = (g) => g.replace(/\b([A-Z])\b\.?/g, '$1.').replace(/\.(?=[A-Z])/g, '. ');
    if (n.includes(',')) {
      const [f, ...g] = n.split(',').map(trim);
      const given = g.join(', ');
      return `${f.split(' ').map(cap).join(' ')}, ${initials(given.split(' ').map(cap).join(' '))}`;
    }
    const p = n.split(' ');
    const suffix = p.length > 2 && SUFFIX.test(p[p.length - 1]) ? p.pop() : '';
    if (p.length === 1) return cap(p[0]);
    let i = p.length - 1;
    while (i > 1 && PARTICLE.has(p[i - 1].toLowerCase())) i--;
    return `${p.slice(i).map(cap).join(' ')}, ${initials(p.slice(0, i).map(cap).join(' '))}${suffix ? ', ' + cap(suffix.replace(/\.?$/, '.')) : ''}`;
  }
  const surname = (name) => { const h = heading(name); return h.includes(',') ? h.split(',')[0] : h; };
  /** Same key means the headings probably refer to the same name written differently. */
  const nameKey = (n) => fold(heading(n)).toLowerCase().replace(/[^a-z ,]/g, '').replace(/,\s*([a-z])[a-z]*.*$/, ', $1').trim();

  /* ---------- identifiers ---------- */
  function isbnValid(v) {
    const s = String(v || '').replace(/[^0-9Xx]/g, '').toUpperCase();
    if (s.length === 10) return /^\d{9}[\dX]$/.test(s) && [...s].reduce((t, c, i) => t + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0;
    if (s.length === 13) return /^\d{13}$/.test(s) && [...s].reduce((t, c, i) => t + +c * (i % 2 ? 3 : 1), 0) % 10 === 0;
    return false;
  }

  /* ---------- MARC 21 bibliographic records ---------- */
  const list = (v) => (Array.isArray(v) ? v : String(v || '').split(/\r?\n|;\s*/)).map(trim).filter(Boolean);
  const authorsOf = (v) => (Array.isArray(v) ? v : String(v || '').split(/\r?\n|;|\s+and\s+|\s*&\s*/)).map(trim).filter(Boolean);
  const end = (s, p = '.') => (/[.?!\])-]$/.test(s) ? s : s + p);

  function marcRecord(r, now = new Date()) {
    const title = trim(r.title);
    if (!title) throw new Error('A title is required.');
    const lang = /^[a-z]{3}$/i.test(trim(r.language)) ? trim(r.language).toLowerCase() : 'eng';
    const year = (String(r.year || '').match(/\d{4}/) || [])[0] || '';
    const fields = [];
    const add = (tag, ind, subs) => { const s = subs.filter((x) => x[1]); if (s.length) fields.push({ tag, ind, subs: s }); };
    const yymmdd = now.toISOString().slice(2, 10).replace(/-/g, '');
    fields.push({ tag: '008', data: `${yymmdd}${year ? 's' + year : 'nuuuu'}    xx ${' '.repeat(11)}000 0 ${lang} d` });
    list(r.isbn).forEach((i) => add('020', '  ', [['a', i.replace(/[^0-9Xx]/g, '')]]));
    add('040', '  ', [['b', 'eng'], ['e', 'rda']]);
    if (trim(r.ddc)) add('082', '04', [['a', trim(r.ddc)]]);
    const names = authorsOf(r.authors).map(heading);
    const nameField = (tag, n, last) => add(tag, (CORPORATE.test(n) ? '2 ' : n.includes(',') ? '1 ' : '0 '), [['a', last ? end(n) : n]]);
    if (names[0]) nameField(CORPORATE.test(names[0]) ? '110' : '100', names[0], true);
    const [main, ...rest] = title.split(/\s*:\s*/);
    const sub = trim(r.subtitle) || rest.join(': ');
    const article = main.match(/^(the |an |a |ang |ang mga )/i);
    const resp = authorsOf(r.authors).join(', ');
    add('245', `${names.length ? '1' : '0'}${article ? Math.min(9, article[0].length) : 0}`, [['a', sub ? `${main} :` : resp ? `${main} /` : end(main)], ['b', sub ? (resp ? `${sub} /` : end(sub)) : ''], ['c', resp ? end(resp) : '']]);
    if (trim(r.edition)) add('250', '  ', [['a', end(trim(r.edition))]]);
    add('264', ' 1', [['a', trim(r.place) ? `${trim(r.place)} :` : ''], ['b', trim(r.publisher) ? `${trim(r.publisher)},` : ''], ['c', year ? end(year) : '']]);
    add('300', '  ', [['a', trim(r.pages) ? `${trim(r.pages)}${/\D/.test(trim(r.pages)) ? '' : ' pages'}` : '']]);
    add('336', '  ', [['a', 'text'], ['b', 'txt'], ['2', 'rdacontent']]);
    add('337', '  ', [['a', 'unmediated'], ['b', 'n'], ['2', 'rdamedia']]);
    add('338', '  ', [['a', 'volume'], ['b', 'nc'], ['2', 'rdacarrier']]);
    if (trim(r.series)) add('490', '0 ', [['a', trim(r.series)]]);
    if (trim(r.note)) add('500', '  ', [['a', end(trim(r.note))]]);
    if (trim(r.summary)) add('520', '  ', [['a', trim(r.summary)]]);
    list(r.subjects).forEach((s) => add('650', ' 4', [['a', end(s)]]));
    names.slice(1).forEach((n) => nameField(CORPORATE.test(n) ? '710' : '700', n, true));
    if (trim(r.doi)) add('024', '7 ', [['a', trim(r.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//, '')], ['2', 'doi']]);
    if (/^https?:\/\//.test(trim(r.url))) add('856', '40', [['u', trim(r.url)]]);
    if (trim(r.callNumber)) add('852', '  ', [['h', trim(r.callNumber)]]);
    fields.sort((a, b) => a.tag.localeCompare(b.tag));
    return { leader: '00000nam a2200000 i 4500', fields };
  }

  /** ISO 2709 exchange format (.mrc) in UTF-8. */
  function toIso2709(rec) {
    const enc = new TextEncoder();
    const bodies = rec.fields.map((f) => enc.encode((f.data != null ? f.data : f.ind + f.subs.map(([c, v]) => '\u001f' + c + String(v).replace(/[\u001d-\u001f]/g, '')).join('')) + '\u001e'));
    let offset = 0, directory = '';
    rec.fields.forEach((f, i) => { if (bodies[i].length > 9999) throw new Error(`Field ${f.tag} is too long for MARC.`); directory += f.tag + String(bodies[i].length).padStart(4, '0') + String(offset).padStart(5, '0'); offset += bodies[i].length; });
    const base = 24 + directory.length + 1, total = base + offset + 1;
    if (total > 99999) throw new Error('The record is too long for MARC.');
    const leader = String(total).padStart(5, '0') + rec.leader.slice(5, 12) + String(base).padStart(5, '0') + rec.leader.slice(17);
    const parts = [enc.encode(leader + directory + '\u001e'), ...bodies, enc.encode('\u001d')];
    const out = new Uint8Array(total); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; }
    return out;
  }
  const toMrk = (rec) => [`=LDR  ${rec.leader}`, ...rec.fields.map((f) => `=${f.tag}  ${f.data != null ? f.data.replace(/ /g, '\\') : f.ind.replace(/ /g, '\\') + f.subs.map(([c, v]) => `$${c}${v}`).join('')}`)].join('\n') + '\n';
  const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const toMarcXml = (rec) => `<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="http://www.loc.gov/MARC21/slim">\n<record>\n  <leader>${rec.leader}</leader>\n${rec.fields.map((f) => (f.data != null ? `  <controlfield tag="${f.tag}">${xml(f.data)}</controlfield>` : `  <datafield tag="${f.tag}" ind1="${f.ind[0]}" ind2="${f.ind[1]}">${f.subs.map(([c, v]) => `<subfield code="${c}">${xml(v)}</subfield>`).join('')}</datafield>`)).join('\n')}\n</record>\n</collection>\n`;

  /* ---------- metadata quality ---------- */
  function parseCsv(text) {
    const s = String(text || '').replace(/^﻿/, '');
    const head = s.split(/\r?\n/)[0] || '';
    const sep = head.includes('\t') ? '\t' : head.split(';').length > head.split(',').length ? ';' : ',';
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"' && !cell) quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
    if (rows.length < 2) return [];
    const ALIAS = [['title', /title|pamagat/], ['author', /author|creator|may.?akda/], ['year', /year|date|copyright|published/], ['isbn', /isbn/], ['callNumber', /call/], ['publisher', /publisher/], ['subjects', /subject|keyword/]];
    const map = rows[0].map((h) => (ALIAS.find(([, re]) => re.test(h.toLowerCase())) || [h.toLowerCase().trim()])[0]);
    return rows.slice(1).filter((r) => r.some((c) => c.trim())).map((r) => { const o = {}; map.forEach((k, i) => { if (!o[k]) o[k] = trim(r[i]); }); return o; });
  }

  function qualityCheck(records, thisYear = new Date().getFullYear()) {
    const issues = [], seen = new Map(), forms = new Map(), isbns = new Map();
    const flag = (i, type, detail) => issues.push({ row: i + 1, title: records[i].title || '(no title)', type, detail });
    records.forEach((r, i) => {
      for (const [k, label] of [['title', 'title'], ['author', 'author'], ['year', 'year'], ['callNumber', 'call number'], ['publisher', 'publisher'], ['subjects', 'subject']]) if (k in r && !trim(r[k])) flag(i, 'Missing', `No ${label}`);
      const y = trim(r.year);
      if (y && !(/(1[5-9]|20)\d\d/.test(y) && +y.match(/(1[5-9]|20)\d\d/)[0] <= thisYear + 1)) flag(i, 'Invalid', `Check the year "${y}"`);
      if (trim(r.isbn) && !isbnValid(r.isbn)) flag(i, 'Invalid', `ISBN "${r.isbn}" fails the check digit`);
      const t = fold(r.title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (t) { const key = `${t}|${nameKey(r.author)}|${y}`; if (seen.has(key)) flag(i, 'Duplicate', `Same title, author and year as row ${seen.get(key) + 1}`); else seen.set(key, i); }
      const d = String(r.isbn || '').replace(/[^0-9Xx]/g, '');
      if (d.length >= 10) { if (isbns.has(d) && fold(records[isbns.get(d)].title).toLowerCase() !== fold(r.title).toLowerCase()) flag(i, 'Inconsistent', `ISBN also used for a different title in row ${isbns.get(d) + 1}`); else if (!isbns.has(d)) isbns.set(d, i); }
      const a = trim(r.author);
      if (a) { const k = nameKey(a); if (!forms.has(k)) forms.set(k, new Map()); const m = forms.get(k); if (!m.has(a)) m.set(a, i); }
    });
    for (const m of forms.values()) if (m.size > 1) { const all = [...m.keys()]; flag([...m.values()][1], 'Inconsistent', `Author written ${m.size} ways: ${all.slice(0, 4).join(' | ')}`); }
    const counts = {}; for (const x of issues) counts[x.type] = (counts[x.type] || 0) + 1;
    return { total: records.length, issues, counts };
  }

  root.ScholiCat = { lcCutter, parseCutterTable, tableCutter, workMark, heading, surname, nameKey, isbnValid, marcRecord, toIso2709, toMrk, toMarcXml, parseCsv, qualityCheck };
})(typeof self !== 'undefined' ? self : globalThis);
