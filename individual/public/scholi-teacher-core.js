/* Teacher's Toolkit logic: deterministic, no AI, no network, no school data.
 * Browser: window.ScholiTeacher.  Node (tests): globalThis.ScholiTeacher. */
(function (root) {
  'use strict';
  const LETTERS = 'ABCDEF';

  /** Split `total` into whole numbers proportional to `weights` (largest remainder). */
  function share(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0);
    if (!(sum > 0)) return weights.map(() => 0);
    const exact = weights.map((w) => (total * w) / sum);
    const out = exact.map(Math.floor);
    let left = total - out.reduce((a, b) => a + b, 0);
    exact.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
    return out;
  }

  /** Table of Specifications. rows: [{competency, days}], levels: [{name, percent}]. */
  function buildTos(rows, levels, total) {
    if (!Number.isInteger(total) || total < 1 || total > 200) throw new Error('Total items must be a whole number from 1 to 200.');
    if (!rows.length) throw new Error('Add at least one competency.');
    if (rows.some((r) => !(r.days > 0))) throw new Error('Every competency needs the number of days (or hours) taught, greater than zero.');
    if (levels.some((l) => !(l.percent >= 0))) throw new Error('Percentages cannot be negative.');
    const pct = levels.reduce((a, l) => a + l.percent, 0);
    if (Math.abs(pct - 100) > 0.001) throw new Error('The cognitive level percentages add up to ' + pct + '%. They must add up to 100%.');
    const perRow = share(total, rows.map((r) => r.days));
    const perCol = share(total, levels.map((l) => l.percent));
    const expect = perRow.map((r) => perCol.map((c) => (r * c) / total));
    const cells = expect.map((row) => row.map(Math.floor));
    const rowLeft = perRow.map((r, i) => r - cells[i].reduce((a, b) => a + b, 0));
    const colLeft = perCol.map((c, j) => c - cells.reduce((a, row) => a + row[j], 0));
    while (rowLeft.some((v) => v > 0)) {
      let best = null;
      cells.forEach((row, i) => row.forEach((v, j) => {
        if (rowLeft[i] > 0 && colLeft[j] > 0) { const gap = expect[i][j] - v; if (!best || gap > best[0]) best = [gap, i, j]; }
      }));
      cells[best[1]][best[2]]++; rowLeft[best[1]]--; colLeft[best[2]]--;
    }
    const days = rows.reduce((a, r) => a + r.days, 0);
    let next = 1;
    return {
      levels: levels.map((l) => l.name), colTotals: perCol, total,
      rows: rows.map((r, i) => {
        const n = perRow[i], from = next; next += n;
        return { competency: r.competency, days: r.days, percent: Math.round((r.days / days) * 1000) / 10, cells: cells[i], items: n, placement: n ? (n === 1 ? String(from) : from + '–' + (from + n - 1)) : '—' };
      })
    };
  }

  /** Questions separated by blank lines; options "a) text"; mark the right one with *. */
  function parseQuestions(text) {
    const items = [], errors = [];
    String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).forEach((block, n) => {
      const stem = [], options = [];
      let correct = [];
      for (const line of block.split('\n').map((l) => l.trim()).filter(Boolean)) {
        const m = line.match(/^(\*)?\s*([A-Fa-f])[.)]\s*(\*)?\s*(.+)$/);
        if (m && stem.length) { if (m[1] || m[3]) correct.push(options.length); options.push(m[4].trim()); }
        else if (options.length) errors.push('Item ' + (n + 1) + ': "' + line.slice(0, 40) + '" is not an option. Leave a blank line between questions.');
        else stem.push(line);
      }
      const q = stem.join(' ').replace(/^\d+\s*[.)]\s*/, '');
      if (options.length < 2) errors.push('Item ' + (n + 1) + ': needs at least two options written like "a) …".');
      else if (options.length > 6) errors.push('Item ' + (n + 1) + ': use six options or fewer.');
      else if (correct.length !== 1) errors.push('Item ' + (n + 1) + ': mark exactly one correct option with * (found ' + correct.length + ').');
      items.push({ stem: q, options, answer: correct[0] });
    });
    return { items, errors };
  }

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function shuffle(list, random) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor((random || Math.random)() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const FIXED = /\b(all|none) of (the )?(above|these)\b|\bboth\b|^[a-f] (and|or) [a-f]$|lahat ng nabanggit|wala sa nabanggit/i;

  /** Same seed gives the same set, so a reprint matches the first print. */
  function makeVersion(items, seed) {
    if (!seed) return items.map((q) => ({ ...q }));
    const random = rng(seed * 2654435761);
    return shuffle(items, random).map((q) => {
      if (q.options.some((o) => FIXED.test(o))) return { ...q };
      const order = shuffle(q.options.map((_, i) => i), random);
      return { stem: q.stem, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
    });
  }
  const keyOf = (items) => items.map((q) => LETTERS[q.answer]).join('');

  /** Lines are "ABCDA" or "code, ABCDA". Use - for a blank answer. */
  function itemAnalysis(key, text) {
    const k = String(key || '').toUpperCase().replace(/[\s,]/g, '');
    if (!/^[A-F]+$/.test(k)) throw new Error('Type the answer key as letters only, for example ABCDA.');
    const papers = [], errors = [];
    String(text || '').split('\n').forEach((line, n) => {
      if (!line.trim()) return;
      const parts = line.split(/[,;\t:]/);
      const code = parts.length > 1 ? parts.shift().trim() : '';
      const ans = parts.join('').toUpperCase().replace(/\s/g, '');
      if (!/^[A-F-]+$/.test(ans) || ans.length !== k.length) errors.push('Line ' + (n + 1) + ': expected ' + k.length + ' answers (A–F, or - for blank), got "' + ans.slice(0, 30) + '".');
      else papers.push({ code: code || 'Paper ' + (papers.length + 1), ans, score: [...ans].filter((c, i) => c === k[i]).length });
    });
    if (errors.length) throw new Error(errors.slice(0, 5).join(' '));
    if (papers.length < 2) throw new Error('Enter at least two answer sheets.');
    const ranked = papers.slice().sort((a, b) => b.score - a.score);
    const g = Math.max(1, Math.round(papers.length * 0.27));
    const upper = ranked.slice(0, g), lower = ranked.slice(-g);
    const items = [...k].map((right, i) => {
      const p = papers.filter((x) => x.ans[i] === right).length / papers.length;
      const d = (upper.filter((x) => x.ans[i] === right).length - lower.filter((x) => x.ans[i] === right).length) / g;
      const counts = {};
      for (const x of papers) counts[x.ans[i]] = (counts[x.ans[i]] || 0) + 1;
      return {
        no: i + 1, key: right, p, d, counts,
        difficulty: p >= 0.755 ? 'Easy' : p >= 0.245 ? 'Average' : 'Difficult',
        quality: d < 0 ? 'Check the key' : d < 0.2 ? 'Revise or replace' : d < 0.3 ? 'Improve' : 'Keep'
      };
    });
    const mean = papers.reduce((a, x) => a + x.score, 0) / papers.length;
    return { items, papers, n: papers.length, mean, mps: (mean / k.length) * 100, small: papers.length < 10, leastLearned: items.filter((x) => x.p < 0.5).sort((a, b) => a.p - b.p).map((x) => x.no) };
  }

  /** "[word]" becomes a numbered blank. */
  function cloze(text, random) {
    const answers = [];
    const body = String(text || '').replace(/\[([^\]\n]{1,60})\]/g, (_, w) => { answers.push(w.trim()); return '(' + answers.length + ') ______________'; });
    return { body, answers, bank: shuffle([...new Set(answers)], random) };
  }
  /** "term :: meaning" or "term - meaning", one per line. */
  function pairs(text) {
    return String(text || '').split('\n').map((l) => {
      const m = l.match(/^\s*(.+?)\s*(?:::|\s[-–—]\s)\s*(.+?)\s*$/);
      return m ? { term: m[1], meaning: m[2] } : null;
    }).filter(Boolean);
  }
  function matching(list, random) {
    const order = shuffle(list.map((_, i) => i), random);
    const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + (i % 26)));
    return { left: list.map((p) => p.meaning), right: order.map((i, n) => letter(n) + '. ' + list[i].term), key: list.map((_, i) => letter(order.indexOf(i))) };
  }
  const slides = (text) => String(text || '').replace(/\r/g, '').split(/\n\s*---+\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean)
    .map((s) => { const [title, ...lines] = s.split('\n'); return { title: title.trim(), lines: lines.map((l) => l.trim().replace(/^[-•*]\s*/, '')).filter(Boolean) }; });

  function groups(names, count, random) {
    const n = Math.max(1, Math.min(Math.floor(count) || 1, names.length || 1));
    const out = Array.from({ length: n }, () => []);
    shuffle(names, random).forEach((name, i) => out[i % n].push(name));
    return out;
  }
  /** Class suspended: push every unfinished competency from `fromWeek` onwards by one week. */
  const shiftPacing = (list, fromWeek, by) => list.map((c) => (!c.done && c.week && c.week >= fromWeek ? { ...c, week: Math.max(1, c.week + by) } : { ...c }));
  /* "1 | text", "Week 3 | text", "T2 W3 | CODE | text" or just "text". Nothing is invented: codes only appear if typed. */
  const parseBow = (text) => String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const f = l.split('|').map((x) => x.trim());
    if (f.length < 2 || !f[f.length - 1]) return { week: 0, term: 0, code: '', text: l, done: false };
    const loc = f[0], t = loc.match(/\bt(?:erm)?\s*([1-4])\b/i), w = loc.match(/\bw(?:eek)?\s*(\d{1,2})\b/i) || loc.match(/^(\d{1,2})$/);
    if (!t && !w) return { week: 0, term: 0, code: '', text: l, done: false };
    return { week: w ? +w[1] : 0, term: t ? +t[1] : 0, code: f.length > 2 ? f[1].slice(0, 40) : '', text: f.slice(f.length > 2 ? 2 : 1).join(' | '), done: false };
  });
  /** Filter by term, status and keyword; keeps the original index so ticking still hits the right row. */
  function filterBow(list, o = {}) {
    const q = String(o.q || '').toLowerCase().trim();
    return list.map((b, i) => ({ b, i })).filter(({ b }) => (!o.term || String(b.term || 0) === String(o.term)) &&
      (!o.state || (o.state === 'done' ? b.done : !b.done)) && (!q || (b.text + ' ' + (b.code || '')).toLowerCase().includes(q)));
  }
  /** Which uncovered competencies are scheduled before the current week. The teacher supplies the week. */
  function pacing(list, currentWeek) {
    const weeks = {};
    for (const b of list) if (b.week) { const w = weeks[b.week] || (weeks[b.week] = { week: b.week, planned: 0, done: 0 }); w.planned++; if (b.done) w.done++; }
    const rows = Object.values(weeks).sort((a, b) => a.week - b.week);
    const behind = currentWeek >= 1 ? list.filter((b) => !b.done && b.week && b.week < currentWeek) : [];
    return { rows, behind, unscheduled: list.filter((b) => !b.week).length, covered: list.filter((b) => b.done).length, total: list.length };
  }
  async function sha256(text) {
    const c = (root.crypto && root.crypto.subtle) || (await import('node:crypto')).webcrypto.subtle;
    return [...new Uint8Array(await c.digest('SHA-256', new TextEncoder().encode(text)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  /** A curriculum pack is only as good as its source: refuse anything without a title, and mark unreviewed packs. */
  function checkPack(pack) {
    if (!pack || pack.format !== 'scholi-bow-pack' || !Array.isArray(pack.entries)) throw new Error('This is not a Scholi BOW pack.');
    if (!pack.source || !String(pack.source.title || '').trim()) throw new Error('The pack has no source title. Add the official document title before importing.');
    if (pack.entries.length < 1 || pack.entries.length > 600) throw new Error('A pack needs between 1 and 600 entries.');
    const entries = pack.entries.map((e, i) => {
      if (!e || typeof e.text !== 'string' || !e.text.trim()) throw new Error('Entry ' + (i + 1) + ' has no competency text.');
      return { week: Math.max(0, Math.min(52, Number(e.week) || 0)), term: Math.max(0, Math.min(4, Number(e.term) || 0)), code: String(e.code || '').slice(0, 40), text: e.text.trim().slice(0, 600), page: String(e.page || '').slice(0, 20), done: false };
    });
    const reviewed = !!(pack.reviewed && String(pack.reviewed.by || '').trim());
    return { entries, source: { title: String(pack.source.title).slice(0, 200), url: String(pack.source.url || '').slice(0, 300), revision: String(pack.source.revision || '').slice(0, 60), effective: String(pack.source.effective || '').slice(0, 30) }, reviewed, reviewedBy: reviewed ? String(pack.reviewed.by).slice(0, 80) : '', reviewedOn: reviewed ? String(pack.reviewed.date || '').slice(0, 30) : '', grade: String(pack.grade || '').slice(0, 30), subject: String(pack.subject || '').slice(0, 60) };
  }

  /* ---------- Rubric: criteria x performance levels, deterministic totals ---------- */
  /** levels: [{name, points}] highest first.  rows: "Criterion (x2) | descriptor | descriptor ..." */
  function buildRubric(levels, text) {
    if (levels.length < 2 || levels.length > 6) throw new Error('Use two to six performance levels.');
    if (levels.some((l) => !l.name || !(l.points >= 0) || l.points > 100)) throw new Error('Every level needs a name and points from 0 to 100.');
    for (let i = 1; i < levels.length; i++) if (!(levels[i].points < levels[i - 1].points)) throw new Error('List levels from highest to lowest points, with no repeated points.');
    const rows = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((line, n) => {
      const f = line.split('|').map((x) => x.trim());
      const m = f[0].match(/^(.*?)\s*\(\s*x\s*(\d{1,2})\s*\)\s*$/i);
      const weight = m ? +m[2] : 1;
      if (!(weight >= 1)) throw new Error('Row ' + (n + 1) + ': weight must be 1 or more.');
      if (!f[0] || !(m ? m[1] : f[0])) throw new Error('Row ' + (n + 1) + ' has no criterion name.');
      if (f.length - 1 > levels.length) throw new Error('Row ' + (n + 1) + ' has ' + (f.length - 1) + ' descriptors but there are only ' + levels.length + ' levels.');
      return { criterion: m ? m[1] : f[0], weight, desc: levels.map((_, i) => f[i + 1] || '') };
    });
    if (!rows.length) throw new Error('Add at least one criterion.');
    const top = levels[0].points, max = rows.reduce((a, r) => a + r.weight * top, 0);
    const blank = rows.some((r) => r.desc.some((d) => !d));
    return { levels, rows, max, blank, table: [['Criteria', ...levels.map((l) => l.name + ' (' + l.points + ')'), 'Score'], ...rows.map((r) => [r.criterion + (r.weight > 1 ? ' (x' + r.weight + ')' : ''), ...r.desc, ''])] };
  }
  /** Score = sum(points achieved x weight). levelIdx per criterion. */
  const rubricScore = (rb, picks) => {
    if (picks.length !== rb.rows.length || picks.some((i) => !Number.isInteger(i) || i < 0 || i >= rb.levels.length)) throw new Error('Choose one level for every criterion.');
    const score = picks.reduce((a, i, k) => a + rb.rows[k].weight * rb.levels[i].points, 0);
    return { score, max: rb.max, percent: Math.round((score / rb.max) * 10000) / 100 };
  };

  /* ---------- Checks on a teacher's own questions before printing a key ---------- */
  function checkItems(items) {
    const warn = [], seen = new Map();
    items.forEach((q, i) => {
      const n = i + 1, norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
      if (q.stem.length < 8) warn.push('Item ' + n + ': the question is very short.');
      if (seen.has(norm(q.stem))) warn.push('Item ' + n + ' repeats the question of item ' + seen.get(norm(q.stem)) + '.'); else seen.set(norm(q.stem), n);
      const opts = q.options.map(norm);
      if (opts.some((o, k) => opts.indexOf(o) !== k)) warn.push('Item ' + n + ' has two options with the same wording.');
      if (opts.some((o) => !o)) warn.push('Item ' + n + ' has an empty option.');
      if (!(q.answer >= 0 && q.answer < q.options.length)) warn.push('Item ' + n + ' has no valid correct answer.');
      const lens = q.options.map((o) => o.length), right = lens[q.answer];
      if (q.options.length >= 3 && right === Math.max(...lens) && right > 2.2 * (lens.reduce((a, b) => a + b, 0) - right) / (lens.length - 1)) warn.push('Item ' + n + ': the correct option is much longer than the others, which can give it away.');
    });
    const keyLetters = items.map((q) => LETTERS[q.answer]);
    for (let i = 0; i + 4 < keyLetters.length; i++) if (new Set(keyLetters.slice(i, i + 5)).size === 1) { warn.push('Items ' + (i + 1) + '–' + (i + 5) + ' all have the same answer letter.'); break; }
    return warn;
  }
  /** Text a bank question back into the typing format used by the Test Maker. */
  const questionText = (q) => q.stem + '\n' + q.options.map((o, i) => (i === q.answer ? '*' : '') + LETTERS[i].toLowerCase() + ') ' + o).join('\n');

  /* ---------- Seating plan ---------- */
  function seatPlan(names, rows, cols, random) {
    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1 || rows > 12 || cols > 12) throw new Error('Rows and columns must be whole numbers from 1 to 12.');
    if (names.length > rows * cols) throw new Error(names.length + ' names do not fit in ' + rows * cols + ' seats. Add rows or columns.');
    const seats = shuffle(names, random);
    while (seats.length < rows * cols) seats.push('');
    return { rows, cols, seats };
  }
  const swapSeats = (plan, a, b) => { const seats = plan.seats.slice(); [seats[a], seats[b]] = [seats[b], seats[a]]; return { ...plan, seats }; };

  /* ---------- Exit tickets ---------- */
  function exitTickets(prompts, copies) {
    const list = prompts.map((p) => p.trim()).filter(Boolean);
    if (!list.length || list.length > 5) throw new Error('Write one to five exit-ticket prompts.');
    const slip = () => 'Exit ticket   Date: ___________\n' + list.map((p, i) => (i + 1) + '. ' + p + '\n_______________________________________').join('\n') + '\nHow sure am I?  3 – I can explain it   2 – Almost   1 – Need help\nName (optional): ________________';
    const n = Math.max(2, Math.min(12, Math.floor(copies) || 6)), even = n + (n % 2);
    const rows = []; for (let i = 0; i < even; i += 2) rows.push([slip(), slip()]);
    return { table: rows, slips: even };
  }

  /* ---------- PowerPoint (.pptx): 16:9, title + bullets, real slides ---------- */
  const E = 12700;
  function pptx(slidesIn, zip, deckTitle) {
    const list = [{ title: deckTitle || 'Presentation', lines: [], cover: true }, ...slidesIn].slice(0, 80);
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const rel = (id, type, target) => '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + type + '" Target="' + target + '"/>';
    const rels = (...r) => head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + r.join('') + '</Relationships>';
    const box = (id, name, x, y, w, h, paras) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + x * E + '" y="' + y * E + '"/><a:ext cx="' + w * E + '" cy="' + h * E + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" anchor="t"><a:normAutofit/></a:bodyPr><a:lstStyle/>' + paras + '</p:txBody></p:sp>';
    const run = (t, sz, bold, color) => '<a:r><a:rPr lang="en-PH" sz="' + sz + '"' + (bold ? ' b="1"' : '') + ' dirty="0"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>' + esc(t) + '</a:t></a:r>';
    const slideXml = (s) => {
      const bg = '<p:bg><p:bgPr><a:solidFill><a:srgbClr val="' + (s.cover ? '0B2A5B' : 'FFFFFF') + '"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>';
      let shapes;
      if (s.cover) shapes = box(2, 'Title', 60, 190, 840, 120, '<a:p><a:pPr algn="ctr"/>' + run(s.title, 4400, true, 'FFD966') + '</a:p>');
      else {
        const sz = s.lines.length > 7 ? 2000 : s.lines.length > 5 ? 2400 : 2800;
        shapes = box(2, 'Title', 40, 28, 880, 70, '<a:p>' + run(s.title, 3600, true, '0B2A5B') + '</a:p>') +
          '<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="3" name="Rule"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="' + 40 * E + '" y="' + 100 * E + '"/><a:ext cx="' + 880 * E + '" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="38100"><a:solidFill><a:srgbClr val="D4AF37"/></a:solidFill></a:ln></p:spPr></p:cxnSp>' +
          box(4, 'Body', 40, 120, 880, 390, (s.lines.length ? s.lines : ['']).map((l) => '<a:p><a:pPr marL="342900" indent="-342900"><a:spcAft><a:spcPts val="900"/></a:spcAft>' + (l ? '<a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>') + '</a:pPr>' + run(l, sz, false, '1A1A1A') + '</a:p>').join(''));
      }
      return head + '<p:sld ' + NS + '><p:cSld>' + bg + '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' + shapes + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
    };
    const fillStyles = '<a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>';
    const theme = head + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Scholi"><a:themeElements><a:clrScheme name="Scholi"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="0B2A5B"/></a:dk2><a:lt2><a:srgbClr val="F7F0DF"/></a:lt2><a:accent1><a:srgbClr val="0B2A5B"/></a:accent1><a:accent2><a:srgbClr val="D4AF37"/></a:accent2><a:accent3><a:srgbClr val="0B6E4F"/></a:accent3><a:accent4><a:srgbClr val="B3263E"/></a:accent4><a:accent5><a:srgbClr val="1A49A8"/></a:accent5><a:accent6><a:srgbClr val="6B7B80"/></a:accent6><a:hlink><a:srgbClr val="1A49A8"/></a:hlink><a:folHlink><a:srgbClr val="6B7B80"/></a:folHlink></a:clrScheme><a:fontScheme name="Scholi"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Scholi">' + fillStyles +
      '<a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>' +
      '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
    const empty = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>';
    const master = head + '<p:sldMaster ' + NS + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>' + empty + '</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>';
    const layout = head + '<p:sldLayout ' + NS + ' type="blank" preserve="1"><p:cSld name="Blank">' + empty + '</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    const n = list.length;
    const files = [
      ['[Content_Types].xml', head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' + list.map((_, i) => '<Override PartName="/ppt/slides/slide' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>').join('') + '</Types>'],
      ['_rels/.rels', rels(rel('rId1', 'officeDocument', 'ppt/presentation.xml'))],
      ['ppt/presentation.xml', head + '<p:presentation ' + NS + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + list.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 3) + '"/>').join('') + '</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'],
      ['ppt/_rels/presentation.xml.rels', rels(rel('rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'), rel('rId2', 'theme', 'theme/theme1.xml'), ...list.map((_, i) => rel('rId' + (i + 3), 'slide', 'slides/slide' + (i + 1) + '.xml')))],
      ['ppt/slideMasters/slideMaster1.xml', master],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels(rel('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'), rel('rId2', 'theme', '../theme/theme1.xml'))],
      ['ppt/slideLayouts/slideLayout1.xml', layout],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels(rel('rId1', 'slideMaster', '../slideMasters/slideMaster1.xml'))],
      ['ppt/theme/theme1.xml', theme]
    ];
    list.forEach((s, i) => { files.push(['ppt/slides/slide' + (i + 1) + '.xml', slideXml(s)], ['ppt/slides/_rels/slide' + (i + 1) + '.xml.rels', rels(rel('rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'))]); });
    void n;
    return zip(files);
  }

  /* ---------- One document model for preview, copy, print and Word ----------
   * blocks: {h, level} | {p, bold, center, italic} | {table:[[cell]], head, widths} | {break:true} */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const br = (s) => esc(s).replace(/\n/g, '<br>');
  function toHtml(blocks) {
    return blocks.map((b) => {
      if (b.break) return '<hr class="pagebreak">';
      if (b.h != null) { const n = Math.min(4, (b.level || 1) + 1); return '<h' + n + (b.center ? ' class="center"' : '') + '>' + esc(b.h) + '</h' + n + '>'; }
      if (b.table) return '<div class="tw"><table>' + b.table.map((r, i) => '<tr>' + r.map((c) => (b.head && !i ? '<th>' + br(c) + '</th>' : '<td>' + br(c) + '</td>')).join('') + '</tr>').join('') + '</table></div>';
      const cls = [b.center && 'center', b.italic && 'note'].filter(Boolean).join(' ');
      return '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + (b.bold ? '<strong>' + br(b.p) + '</strong>' : br(b.p)) + '</p>';
    }).join('');
  }
  function toText(blocks) {
    return blocks.map((b) => (b.break ? '\n----------\n' : b.h != null ? b.h.toUpperCase() : b.table ? b.table.map((r) => r.join('\t')).join('\n') : b.p)).join('\n\n');
  }
  function toMarkdown(blocks) {
    const cell = (c) => String(c == null ? '' : c).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
    return blocks.map((b) => {
      if (b.break) return '---';
      if (b.h != null) return '#'.repeat(Math.min(4, (b.level || 1) + 1)) + ' ' + b.h;
      if (b.table) { const w = Math.max(...b.table.map((r) => r.length)), row = (r) => '| ' + Array.from({ length: w }, (_, i) => cell(r[i])).join(' | ') + ' |'; const head = b.head ? b.table[0] : Array(w).fill(''); return [row(head), '| ' + Array(w).fill('---').join(' | ') + ' |', ...b.table.slice(b.head ? 1 : 0).map(row)].join('\n'); }
      return b.bold ? '**' + b.p + '**' : b.italic ? '*' + b.p + '*' : String(b.p == null ? '' : b.p);
    }).join('\n\n');
  }
  /** One self-contained, printable page. No scripts, no external files. */
  const toHtmlPage = (blocks, title) => '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title || 'Document') + '</title><style>body{font:12pt/1.45 "Times New Roman",Tinos,serif;color:#000;max-width:190mm;margin:16px auto;padding:0 12px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #000;padding:4px 6px;text-align:left;vertical-align:top}th{background:#e6edfa}.center{text-align:center}.note{font-size:10pt}.pagebreak{border:0;break-after:page}.tw{overflow-x:auto}@page{size:A4;margin:18mm}</style><body>' + toHtml(blocks) + '</body></html>';

  function run(text, o) {
    const pr = (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + (o.sz ? '<w:sz w:val="' + o.sz + '"/>' : '');
    return String(text == null ? '' : text).split('\n').map((line, k) => (k ? '<w:r><w:br/></w:r>' : '') + '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + esc(line) + '</w:t></w:r>').join('');
  }
  const para = (text, o = {}) => '<w:p><w:pPr>' + (o.center ? '<w:jc w:val="center"/>' : '') + '<w:spacing w:after="' + (o.after == null ? 120 : o.after) + '"/></w:pPr>' + run(text, o) + '</w:p>';
  /** A4, Times New Roman 12 pt, real Word tables. */
  function documentXml(blocks, landscape) {
    const width = landscape ? 14570 : 9638;
    const body = blocks.map((b) => {
      if (b.break) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      if (b.h != null) return para(b.h, { b: true, sz: (b.level || 1) === 1 ? 28 : 24, center: b.center });
      if (b.table) {
        const cols = Math.max(...b.table.map((r) => r.length));
        const w = share(width, b.widths && b.widths.length === cols ? b.widths : Array(cols).fill(1));
        const edge = (n) => '<w:' + n + ' w:val="single" w:sz="4" w:color="000000"/>';
        return '<w:tbl><w:tblPr><w:tblW w:w="' + width + '" w:type="dxa"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(edge).join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + w.map((x) => '<w:gridCol w:w="' + x + '"/>').join('') + '</w:tblGrid>' +
          b.table.map((r, i) => '<w:tr>' + w.map((x, j) => '<w:tc><w:tcPr><w:tcW w:w="' + x + '" w:type="dxa"/></w:tcPr>' + para(r[j], { b: b.head && !i, after: 0, sz: cols > 5 ? 20 : 0 }) + '</w:tc>').join('') + '</w:tr>').join('') + '</w:tbl>' + para('', { after: 0 });
      }
      return para(b.p, { b: b.bold, i: b.italic, center: b.center });
    }).join('');
    const size = landscape ? 'w:w="16838" w:h="11906" w:orient="landscape"' : 'w:w="11906" w:h="16838"';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + '<w:sectPr><w:pgSz ' + size + '/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  }
  function toDocx(blocks, zip, landscape) {
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zip([
      ['[Content_Types].xml', head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
      ['_rels/.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/_rels/document.xml.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['word/styles.xml', head + '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>'],
      ['word/document.xml', documentXml(blocks, landscape)]
    ]);
  }

  root.ScholiTeacher = { toMarkdown, toHtmlPage, buildRubric, rubricScore, checkItems, questionText, seatPlan, swapSeats, exitTickets, pptx, filterBow, pacing, sha256, checkPack, share, buildTos, parseQuestions, makeVersion, keyOf, itemAnalysis, cloze, pairs, matching, slides, groups, shuffle, rng, shiftPacing, parseBow, toHtml, toText, documentXml, toDocx, esc, LETTERS };
})(typeof self !== 'undefined' ? self : globalThis);
