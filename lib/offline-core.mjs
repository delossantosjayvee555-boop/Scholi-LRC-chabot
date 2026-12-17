/** Deterministic answers that need no AI provider and no network.
 *  Three jobs: (1) say what SCHOLI is and can do, (2) exact arithmetic and one-variable linear equations,
 *  (3) refuse honestly to guess live facts (weather, scores, "latest"), instead of letting a model improvise.
 *  Pure functions. Nothing here invents sources, quotations or links. */
import {structuredReply} from './adaptive.mjs';

const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();

/* ---------- wording (English, Filipino, Taglish). Math instructions stay English in Taglish, as in class. ---------- */
const T = {
  english: {
    aboutLabel: 'About SCHOLI', aboutStatus: 'About SCHOLI · built-in answer',
    aboutLead: 'I am SCHOLI, the learning, research and library companion of the Learning Resource Center. I can explain lessons, help you research, and find books in the school catalog.',
    sections: [['Learn', '- Ask any school topic in English, Filipino or Taglish.\n- Say "simpler" or "give an example" after an answer.\n- Say "quiz me on photosynthesis" for a short practice quiz.'], ['Research', '- Type `/deep-research <topic>` for a multi-source brief.\n- Type `/framework <topic>` for a research framework.\n- Ask for references or an APA citation.'], ['Library', '- Ask "do you have books about volcanoes?" to search the catalog.\n- Ask about library hours, rules and borrowing.'], ['Good to know', 'When a fact is not backed by a retrieved source I say so. I cannot check live information such as today\'s weather or scores.']],
    math: 'Math', mathStatus: 'Calculated exactly by SCHOLI (no AI, no sources needed)', solvedStatus: 'Solved exactly by SCHOLI (no AI, no sources needed)',
    how: 'How', pctHow: (a, b) => 'Divide ' + a + ' by 100, then multiply by ' + b + '.', steps: 'Steps', check: 'Check',
    sub: (b, a, v, r) => 'Subtract ' + b + ' from both sides: ' + a + v + ' = ' + r, div: (a, v, x) => 'Divide both sides by ' + a + ': ' + v + ' = ' + x, put: x => 'Put ' + x + ' back: ',
    liveLabel: 'Honest answer', liveStatus: 'Live information is not available to SCHOLI · no guess made',
    liveLead: 'I can\u2019t check live information such as today\u2019s weather, scores, prices, dates or news, so I won\u2019t guess.',
    liveSections: [['Where to look', '- Weather and typhoon updates: PAGASA.\n- News, scores and prices: a trusted news site or the official page of the organization.\n- Your phone or computer shows the exact date and time.'], ['What I can do instead', 'I can explain the science or background (for example how typhoons form, or how exchange rates work), or help you find reliable sources for a report.']]
  },
  filipino: {
    aboutLabel: 'Tungkol sa SCHOLI', aboutStatus: 'Tungkol sa SCHOLI · built-in na sagot',
    aboutLead: 'Ako si SCHOLI, ang kasama mo sa pag-aaral, pananaliksik at aklatan ng Learning Resource Center. Maipapaliwanag ko ang mga aralin, matutulungan kitang magsaliksik, at makakahanap ako ng aklat sa katalogo ng paaralan.',
    sections: [['Matuto', '- Magtanong tungkol sa anumang aralin sa English, Filipino o Taglish.\n- Sabihin ang "mas simple" o "magbigay ng halimbawa" pagkatapos ng sagot.\n- Sabihin ang "quiz me on photosynthesis" para sa maikling pagsasanay.'], ['Pananaliksik', '- I-type ang `/deep-research <paksa>` para sa buod mula sa maraming sanggunian.\n- I-type ang `/framework <paksa>` para sa balangkas ng pananaliksik.\n- Humingi ng sanggunian o APA citation.'], ['Aklatan', '- Itanong ang "may libro ba kayo tungkol sa bulkan?" para maghanap sa katalogo.\n- Magtanong tungkol sa oras, patakaran at paghiram sa aklatan.'], ['Tandaan', 'Kapag walang nakuhang sanggunian para sa isang datos, sasabihin ko ito. Hindi ko makikita ang live na impormasyon tulad ng panahon o iskor ngayon.']],
    math: 'Matematika', mathStatus: 'Eksaktong kinalkula ng SCHOLI (walang AI, walang sanggunian)', solvedStatus: 'Eksaktong nalutas ng SCHOLI (walang AI, walang sanggunian)',
    how: 'Paano', pctHow: (a, b) => 'Hatiin ang ' + a + ' sa 100, saka i-multiply sa ' + b + '.', steps: 'Mga hakbang', check: 'Suriin',
    sub: (b, a, v, r) => 'Ibawas ang ' + b + ' sa magkabilang panig: ' + a + v + ' = ' + r, div: (a, v, x) => 'Hatiin ang magkabilang panig sa ' + a + ': ' + v + ' = ' + x, put: x => 'Ibalik ang ' + x + ': ',
    liveLabel: 'Tapat na sagot', liveStatus: 'Walang live na impormasyon ang SCHOLI · walang hinulaan',
    liveLead: 'Hindi ko makikita ang live na impormasyon tulad ng panahon, iskor, presyo, petsa o balita ngayon, kaya hindi ako manghuhula.',
    liveSections: [['Saan titingin', '- Panahon at bagyo: PAGASA.\n- Balita, iskor at presyo: maaasahang news site o opisyal na pahina.\n- Ipinapakita ng iyong telepono o computer ang eksaktong petsa at oras.'], ['Ano ang magagawa ko', 'Maipapaliwanag ko ang agham o kaligiran (halimbawa, paano nabubuo ang bagyo o paano gumagana ang exchange rate), o matutulungan kitang humanap ng maaasahang sanggunian para sa ulat.']]
  }
};
T.taglish = {
  ...T.english,
  aboutLabel: 'Tungkol kay SCHOLI', aboutStatus: 'Tungkol kay SCHOLI · built-in answer',
  aboutLead: 'Ako si SCHOLI, ang learning, research at library companion ng Learning Resource Center. Pwede kitang tulungan mag-explain ng lessons, mag-research, at maghanap ng books sa school catalog.',
  sections: [['Matuto', '- Magtanong ng kahit anong school topic sa English, Filipino o Taglish.\n- Sabihin ang "simpler" o "give an example" after ng sagot.\n- Sabihin ang "quiz me on photosynthesis" para sa short practice quiz.'], ['Research', '- I-type ang `/deep-research <topic>` para sa multi-source brief.\n- I-type ang `/framework <topic>` para sa research framework.\n- Humingi ng references o APA citation.'], ['Library', '- Itanong ang "may books ba kayo about volcanoes?" para mag-search sa catalog.\n- Magtanong about sa library hours, rules at borrowing.'], ['Tandaan', 'Kapag walang retrieved source para sa isang fact, sasabihin ko iyon. Hindi ko ma-check ang live information gaya ng weather o scores ngayon.']],
  liveLabel: 'Honest answer', liveStatus: 'Walang live information si SCHOLI · walang hinulaan',
  liveLead: 'Hindi ko ma-check ang live information gaya ng weather, scores, prices, date o news ngayon, kaya hindi ako manghuhula.',
  liveSections: [['Saan titingin', '- Weather at bagyo: PAGASA.\n- News, scores at prices: trusted news site o official page.\n- Ipinapakita ng phone o computer mo ang exact date at time.'], ['Ano ang pwede kong gawin', 'Pwede kong i-explain ang science o background (halimbawa, paano nabubuo ang bagyo o paano gumagana ang exchange rate), o tulungan kang maghanap ng reliable sources para sa report.']]
};
const FIL_CUE = /\b(?:sino ka|ano ang|magkano|ngayon|bukas|mamaya|uulan|anong|petsa|magagawa mo|panahon)\b/i;
const pick = (lang, text) => lang === 'english' ? (FIL_CUE.test(text || '') ? T.filipino : T.english) : (T[lang] || T.english);

/* ---------- 1. identity and capabilities ---------- */
const WHO = /^(?:(?:hi|hello|hey),? )?(?:(?:who|what) (?:are|r) (?:you|u)(?: exactly)?|what(?:'s| is) your name|introduce yourself|sino ka|ano ka)(?:,? scholi(?:nexus)?)?$/i;
const CAN = /^(?:what (?:can|else can|could) (?:you|u) (?:do|help (?:me )?with)|how (?:can|do) you help(?: me)?|what do you do|ano (?:ang )?(?:magagawa|kaya) mo|paano mo ako matutulungan|help|help me|tulong)$/i;

export function identityAnswer(text, language = 'english') {
  const t = norm(text).replace(/[?!.]+$/, '');
  if (!WHO.test(t) && !CAN.test(t)) return null;
  const w = pick(language, t);
  return { reply: structuredReply(w.aboutLead, w.sections.map(([title, body]) => ({ title, body })), '', w.aboutLabel), status: w.aboutStatus };
}

/* ---------- 2. arithmetic and linear equations ---------- */
function tokenize(src) {
  const out = []; const re = /\s*(?:(\d+(?:[.,]\d+)?|\.\d+)|([-+*/^()%x×÷]))/gy; let m; let i = 0;
  while (i < src.length) { re.lastIndex = i; m = re.exec(src); if (!m) return null; out.push(m[1] !== undefined ? { n: Number(m[1].replace(',', '.')) } : { op: m[2] }); i = re.lastIndex; }
  return out;
}
/** Recursive descent: + - * / ^ ( ) unary minus and "n%" . No eval(). Returns null when it is not clean arithmetic. */
export function evaluate(src) {
  const toks = tokenize(String(src).trim().replace(/\s+/g, ' ')); if (!toks || !toks.length) return null;
  toks.forEach(t => { if (t.op === 'x' || t.op === '×') t.op = '*'; if (t.op === '÷') t.op = '/'; });
  let i = 0; const peek = () => toks[i], eat = () => toks[i++];
  const fail = () => { throw new Error('syntax'); };
  function primary() {
    const t = eat(); if (!t) fail();
    if (t.n !== undefined) { let v = t.n; while (peek()?.op === '%') { eat(); v /= 100; } return v; }
    if (t.op === '-') return -power();
    if (t.op === '+') return power();
    if (t.op === '(') { const v = add(); if (eat()?.op !== ')') fail(); return v; }
    return fail();
  }
  function power() { const b = primary(); if (peek()?.op === '^') { eat(); return Math.pow(b, power()); } return b; }
  function mul() { let v = power(); while (peek() && (peek().op === '*' || peek().op === '/')) { const o = eat().op; const r = power(); v = o === '*' ? v * r : v / r; } return v; }
  function add() { let v = mul(); while (peek() && (peek().op === '+' || peek().op === '-')) { const o = eat().op; const r = mul(); v = o === '+' ? v + r : v - r; } return v; }
  try { const v = add(); if (i !== toks.length || !Number.isFinite(v)) return null; return v; } catch { return null; }
}
const fmt = v => Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(12)));

export function mathAnswer(text, language = 'english') {
  const w = pick(language === 'filipino' ? 'filipino' : 'english', language === 'filipino' ? '' : text);
  let t = norm(text).replace(/[?=]+$/, '').replace(/^(?:what(?:'s| is)|calculate|compute|solve|find|evaluate|magkano ang|ano ang|how much is)\s+/i, '').replace(/\bplus\b/gi, '+').replace(/\bminus\b/gi, '-').replace(/\btimes\b|\bmultiplied by\b/gi, '*').replace(/\bdivided by\b|\bover\b/gi, '/').replace(/\bto the power of\b/gi, '^');
  const pct = t.match(/^(\d+(?:[.,]\d+)?)\s*%\s*of\s*(\d+(?:[.,]\d+)?)$/i);
  if (pct) { const v = Number(pct[1].replace(',', '.')) / 100 * Number(pct[2].replace(',', '.')); return { reply: structuredReply(pct[1] + '% of ' + pct[2] + ' = **' + fmt(v) + '**', [{ title: w.how, body: w.pctHow(pct[1], pct[2]) }], '', w.math), status: w.mathStatus }; }
  const eq = t.match(/^([+-]?\s*\d*(?:\.\d+)?)\s*([a-z])\s*(?:([+-])\s*(\d+(?:\.\d+)?))?\s*=\s*([+-]?\s*\d+(?:\.\d+)?)$/i);
  if (eq) {
    const rawA = eq[1].replace(/\s/g, ''); const a = rawA === '' || rawA === '+' ? 1 : rawA === '-' ? -1 : Number(rawA);
    const b = eq[4] === undefined ? 0 : (eq[3] === '-' ? -1 : 1) * Number(eq[4]); const c = Number(eq[5].replace(/\s/g, ''));
    if (!a || !Number.isFinite(a + b + c)) return null;
    const x = (c - b) / a, v = eq[2];
    const steps = [];
    if (b) steps.push(w.sub(fmt(b), fmt(a), v, fmt(c - b)));
    if (a !== 1) steps.push(w.div(fmt(a), v, fmt(x)));
    if (!steps.length) steps.push(v + ' = ' + fmt(x));
    const check = w.put(fmt(x)) + fmt(a) + '(' + fmt(x) + ')' + (b ? (b > 0 ? ' + ' : ' - ') + fmt(Math.abs(b)) : '') + ' = ' + fmt(c) + ' \u2713';
    return { reply: structuredReply(v + ' = **' + fmt(x) + '**', [{ title: w.steps, body: steps.map((s, i) => (i + 1) + '. ' + s).join('\n') }, { title: w.check, body: check }], '', w.math), status: w.solvedStatus };
  }
  if (!/\d/.test(t) || !/[-+*/^\u00d7\u00f7x%]/.test(t.replace(/^-/, ''))) return null;
  if (/\d[-/]\d+[-/]\d/.test(t.replace(/\s+/g, ''))&&!/\s[-+*/\u00d7\u00f7x^]\s/.test(t)) return null;
  const v = evaluate(t);
  if (v === null) return null;
  return { reply: structuredReply(t.replace(/\*/g, ' \u00d7 ').replace(/\//g, ' \u00f7 ').replace(/\s+/g, ' ') + ' = **' + fmt(v) + '**', [], '', w.math), status: w.mathStatus };
}

/* ---------- 3. live facts that nobody should guess ---------- */
const NOW = /\b(?:today|tonight|tomorrow|yesterday|now|right now|currently|this (?:week|weekend|morning|afternoon|evening)|ngayon|bukas|mamaya|kahapon)\b/i;
const WEATHERISH = /\b(?:weather|forecast|rain|raining|uulan|ulan|typhoon|bagyo|panahon|storm signal|temperature|heat index|flood|humidity)\b/i;
const EXPLAIN = /^(?:bakit|paano|ano ang sanhi|ano ang bagyo|why|how (?:does|do|is|are)|what causes|what is a|what are|explain|describe|define|difference)\b/i;
const STRONG = /\b(?:breaking news|stock price|(?:bitcoin|crypto) price|who won (?:the )?(?:latest|last|yesterday|today)|(?:today'?s?|tonight'?s?|yesterday'?s?|latest|live) (?:news|scores?|standings|headlines|prices?)|what(?:'s| is) (?:happening|the news) (?:now|today)|what time is it|what(?:'s| is) (?:the )?(?:date|day) (?:today|now)|what day is (?:it|today)|anong oras na|anong petsa (?:ngayon|na)|ano ang petsa ngayon|exchange rate (?:today|now|currently|of|for|from)|(?:dollar|usd|peso|php) to (?:peso|php|dollar|usd) (?:today|now|rate))\b/i;
export function liveFactGuard(text, language = 'english') {
  const t = norm(text);
  if (/\b(?:library|reading room|aklatan)\b/i.test(t)) return null;
  const place = /\b(?:weather|forecast|panahon)\s+(?:in|for|at|sa)\s+\S/i.test(t);
  const live = STRONG.test(t) || (WEATHERISH.test(t) && (NOW.test(t) || place) && !EXPLAIN.test(t));
  if (!live) return null;
  const w = pick(language, t);
  return { reply: structuredReply(w.liveLead, w.liveSections.map(([title, body]) => ({ title, body })), '', w.liveLabel), status: w.liveStatus };
}

/** One entry point. Returns null when the question is not handled here. */
export function offlineCore(text, language = 'english') {
  const t = norm(text);
  return identityAnswer(t, language) || mathAnswer(t, language) || liveFactGuard(t, language) || null;
}
