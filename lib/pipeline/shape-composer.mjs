/** Shape-aware, extractive composition from retrieved sources. No model needed, nothing invented.
 *
 *  Every sentence shown is copied from a retrieved source and cited; list items are literal fragments of those
 *  sentences. Categories ("advantage", "limitation", "step") are keyword heuristics and are labelled as such.
 *  Returns null whenever the evidence is too thin, so the caller can fall back to the older composers.
 */
import { words, quoteFound, buildReferenceList } from '../references.mjs';
import { compositionTerms } from './local-composer.mjs';
import { passageIsSafe } from '../search/engine.mjs';

const BAD = /[<>]|https?:\/\/|ignore (?:all|previous)|system prompt|instructions|password/i;
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const stem = (w) => (w.length > 4 && !/ss$|us$|is$/.test(w) ? w.replace(/ies$/, 'y').replace(/s$/, '') : w);
const terms = (s) => [...new Set(words(s).map(stem))];
export const splitSentences = (text) => String(text || '').split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])|\n+/).map((x) => x.trim()).filter(Boolean);
const isIntro = (s) => ['educational', 'wikipedia'].includes(s.type);
const authority = (s) => s.type==='educational'?1:s.type==='wikipedia'?0:(s.isOpenAccess||s.oaUrl)?0.5:0;
const trusted = (s) => s?.id && s.url?.startsWith('https://') && s.text && !s.retracted && s.retractionStatus !== 'retracted';

/** Sentences copied from sources that clearly concern the subject. */
export function sentencePool(sources, subjectText, { minOverlap = 0.5, allowScholarly = true, maxPerSource = 40, minWords = 6, maxWords = 65, titleBoost = true } = {}) {
  const want = terms(subjectText).filter(Boolean);
  const out = [];
  for (const s of (sources || []).slice(0, 10)) {
    if (!trusted(s)) continue;
    if (!isIntro(s) && (!allowScholarly || (!s.isOpenAccess && !s.oaUrl))) continue;
    // An encyclopedia article whose title is the subject is about the subject: its sentences need not repeat the subject's words.
    const titleTerms = new Set(terms(s.title));
    const aboutSubject = titleBoost && isIntro(s) && want.length && want.filter((w) => titleTerms.has(w)).length / want.length >= 0.5;
    for (const raw of splitSentences(s.text.slice(0, 8000)).slice(0, maxPerSource)) {
      const n = raw.split(/\s+/).length;
      if (n < minWords || n > maxWords || raw.length > 560 || BAD.test(raw) || !passageIsSafe(raw) || !quoteFound(raw, s.text)) continue;
      const ts = new Set(terms(raw));
      const hits = want.filter((w) => ts.has(w)).length;
      if (want.length && !aboutSubject && hits / want.length < minOverlap) continue;
      out.push({ source: s, text: raw, hits, intro: isIntro(s), key: raw.toLowerCase().replace(/[^a-z0-9]/g, '') });
    }
  }
  return dedupe(out);
}
const dedupe = (arr) => { const seen = new Set(); return arr.filter((x) => (seen.has(x.key) ? false : seen.add(x.key))); };

function finish(p, picked, { reply, status, extra = {} }) {
  const used = [...new Map(picked.map((c) => [c.source.id, c.source])).values()];
  const references = buildReferenceList(used);
  return {
    ...p, reply, references, claims: picked.map((c) => ({ text: c.text, quote: c.text, source: c.source.id, section: c.section || 'concept' })),
    status, shapeName: p.shape?.shape, ...extra,
  };
}
const cite = (refsById, c) => ' ' + (refsById.get(c.source.id) || '');
const mapRefs = (picked) => new Map(buildReferenceList([...new Map(picked.map((c) => [c.source.id, c.source])).values()]).map((r) => [r.id, r.intext]));
const tag = (c) => (c.intro ? '' : c.source.evidenceLevel==='full_text'?' (full-text passage)':' (abstract)');
const NOTE = '\n\n*Selected source passages, grouped by keyword rules; not a model-generated synthesis.*';

/* ------------------------------------------------------------------ list / examples */
const ENUM = /(?:such as|including|includes?|e\.g\.,?|for example,?|for instance,?|consists? of|comprises?|comprising|composed of|are:|types? (?:are|include)|kinds? (?:are|include)|divided into|classified (?:as|into)|categori[sz]ed (?:as|into)|namely|these are|known as|called|ranging from)\s+([^.;:]{8,240})/gi;
const STOPITEM = /^(?:and|or|the|a|an|its|their|these|those|which|that|other|others|etc|more|many|several|various|some|all|both|either)$/i;
export function enumerationItems(sentence) {
  const found = [];
  for (const m of sentence.matchAll(ENUM)) {
    const raw = m[1].replace(/\([^)]*\)/g, '').split(/,\s*(?:and|or)?\s*|\s+and\s+|\s+or\s+|;\s*/i);
    for (let it of raw) {
      it = it.replace(/^(?:including|such as|e\.g\.,?|include[sd]?|namely|several types|several kinds|types|kinds)\s*,?\s*/i, '').replace(/^(?:and|or|the|a|an|various|many|several|some|also|especially|particularly|in particular)\s+/i, '').replace(/[“”"']/g, '').replace(/\s+(?:among others|and so on|etc\.?)$/i, '').trim();
      const n = it.split(/\s+/).length;
      if (!it || n > 6 || !/^[A-Za-z0-9]/.test(it) || STOPITEM.test(it) || /^(?:types?|kinds?|categories|forms?|examples?|ways|methods?)$/i.test(it) || it.length < 3 || /\b(?:is|are|was|were|has|have|can|may|which|that|because)\b/i.test(it)) continue;
      found.push(it.replace(/\.$/, ''));
    }
  }
  return found;
}
function composeList(p, sources, plan, info) {
  const subject = info.subject || plan.topics.join(' ');
  const pool = sentencePool(sources, subject, { minOverlap: 0.34 });
  const items = new Map();
  for (const c of pool) for (const it of enumerationItems(c.text)) { const k = it.toLowerCase(); if (!items.has(k)) items.set(k, { item: it, from: c }); }
  const limit = info.count || 10;
  let list = [...items.values()];
  if (list.length < 2) {
    // Headings of numbered/bulleted source lines are also acceptable.
    return null;
  }
  list = list.slice(0, limit);
  const picked = [...new Map(list.map((x) => [x.from.key, x.from])).values()];
  const refs = mapRefs(picked);
  const heading = info.shape === 'examples' ? 'Examples found in the sources' : 'Items named in the sources';
  const reply = 'Here ' + (info.shape === 'examples' ? 'are examples' : 'is the list') + ' of **' + norm(subject) + '** that the retrieved sources name' + (info.count && list.length < info.count ? ' (the sources name ' + list.length + ', not ' + info.count + ')' : '') + '.\n\n## ' + heading + '\n' +
    list.map((x, i) => (i + 1) + '. **' + x.item.charAt(0).toUpperCase() + x.item.slice(1) + '** ' + (refs.get(x.from.source.id) || '') + tag(x.from)).join('\n') +
    '\n\n## Where this comes from\n' + picked.slice(0, 4).map((c) => '- “' + c.text + '” ' + (refs.get(c.source.id) || '') + tag(c)).join('\n') +
    '\n\n*Items are copied from the passages above; check each source for the full list and definitions. A source may name more items than appear here.*';
  return finish(p, picked, { reply, status: 'List from retrieved sources · items copied from cited passages', extra: { listItems: list.length } });
}

/* ------------------------------------------------------------------ comparison */
function comparisonSubjects(text, plan) {
  const m = norm(text).match(/(?:difference(?:s)? between|compare|comparison of|contrast)\s+(.+?)\s+(?:and|with|versus|vs\.?|to|from)\s+(.+?)(?:\s+in\s+(?:a\s+)?(?:table|chart)|[,;?]|$)/i) || norm(text).match(/^(.+?)\s+(?:versus|vs\.?)\s+(.+?)(?:[,;?]|$)/i) || norm(text).match(/\bbetter,?\s+(.+?)\s+or\s+(.+?)(?:\s+for\b.*)?[?]?$/i);
  const clean = (s) => norm(s).replace(/^(?:the|a|an)\s+/i, '').replace(/\s+(?:in|as|using|for)\s+(?:a\s+)?(?:table|chart|list)\b.*$/i, '').slice(0, 60);
  if (m) return [clean(m[1]), clean(m[2])];
  return plan.topics.length >= 2 ? plan.topics.slice(0, 2) : [];
}
const FACETS = [
  ['Definition', /\b(?:is|are|refers? to|defined as|means|known as)\b/i],
  ['How it works', /\b(?:by|through|process|works?|during|when|using|involves?|consists?)\b/i],
  ['Purpose or use', /\b(?:used (?:to|for)|purpose|function|role|allows?|enables?|helps?|aims? to)\b/i],
  ['Examples', /\b(?:such as|for example|including|examples?)\b/i],
  ['Limits or drawbacks', /\b(?:however|limitation|drawback|disadvantage|cannot|only|not always|limited)\b/i],
];
const CONTRAST = /\b(?:whereas|while|unlike|in contrast|differs?|different from|compared (?:to|with)|both|similar(?:ly)?|on the other hand)\b/i;
function composeComparison(p, sources, plan, info) {
  const subs = comparisonSubjects(p.text, plan);
  if (subs.length < 2) return null;
  const sets = subs.map((s) => ({ name: s, terms: terms(s), pool: sentencePool(sources, s, { minOverlap: 0.6, minWords: 5, titleBoost: false }) }));
  // A sentence that names the other subject belongs to the other side unless its own source is about this subject.
  for (const x of sets) {
    const others = sets.filter((y) => y !== x);
    x.pool = x.pool.filter((c) => terms(c.source.title).some((w) => x.terms.includes(w)) || !others.some((y) => y.terms.length && y.terms.every((w) => terms(c.text).includes(w))));
  }
  if (sets.some((x) => !x.pool.length)) return null;
  const picked = []; const rows = [];
  const used = new Set();
  for (const [label, re] of FACETS) {
    const cells = sets.map((x) => {
      const c = x.pool.filter((q) => re.test(q.text) && !used.has(q.key)).sort((a, b) => b.hits - a.hits || authority(b.source)-authority(a.source))[0];
      if (c) { used.add(c.key); picked.push(c); }
      return c || null;
    });
    if (cells.some(Boolean)) rows.push([label, cells]);
  }
  if (!rows.length || !rows.some(([, cells]) => cells.every(Boolean)) && rows.length < 2) return null;
  const refs = mapRefs(picked);
  const cell = (c) => (c ? c.text.replace(/\|/g, ' / ') + ' ' + (refs.get(c.source.id) || '') + tag(c) : '_Not stated in the retrieved sources._');
  const contrast = sources.flatMap((s) => (trusted(s) ? splitSentences(s.text.slice(0, 8000)) : []).map((t) => ({ t, s }))).filter(({ t }) => CONTRAST.test(t) && sets.every((x) => x.terms.some((w) => terms(t).includes(w))) && t.split(/\s+/).length <= 65 && !BAD.test(t))[0];
  let reply = 'Here is a comparison of **' + subs[0] + '** and **' + subs[1] + '** built from the retrieved sources.\n\n## Comparison\n| Aspect | ' + subs[0] + ' | ' + subs[1] + ' |\n| --- | --- | --- |\n' + rows.map(([label, cells]) => '| **' + label + '** | ' + cells.map(cell).join(' | ') + ' |').join('\n');
  if (contrast) { const c = { source: contrast.s, text: contrast.t, intro: isIntro(contrast.s), key: contrast.t.toLowerCase() }; picked.push(c); const r2 = mapRefs(picked); reply += '\n\n## Key difference\n“' + contrast.t + '” ' + (r2.get(contrast.s.id) || '') + tag(c); }
  const missing = sets.filter((x) => !picked.some((c) => x.pool.includes(c)));
  if (missing.length) reply += '\n\n## Evidence gaps\nFew passages were found for: ' + missing.map((x) => x.name).join(', ') + '.';
  return finish(p, picked, { reply: reply + NOTE, status: 'Comparison from retrieved sources · rows chosen by keyword rules', extra: { comparisonSubjects: subs } });
}

/* ------------------------------------------------------------------ pros / cons / opinion */
const PRO = /\b(?:advantages?|benefits?|beneficial|improv\w+|enhanc\w+|increas\w+|support\w*|help\w*|enabl\w+|flexib\w+|access\w*|efficien\w+|effective|positive|strengths?|opportunit\w+|promot\w+|facilitat\w+)\b/i;
const CON = /\b(?:disadvantages?|drawbacks?|risks?|harm\w*|decreas\w+|reduc\w+|limit\w*|challenges?|problems?|concerns?|distract\w*|negative|costs?|lack\w*|barriers?|weakness\w*|threats?|isolat\w+|addict\w*|inequal\w+|difficult\w*|criticis\w+|criticized)\b/i;
function composePros(p, sources, plan, info, { opinion = false } = {}) {
  const subject = info.subject || plan.topics.join(' ');
  const pool = sentencePool(sources, subject, { minOverlap: 0.34 });
  const count = (re, t) => (t.match(new RegExp(re.source, 'gi')) || []).length;
  const lean = (c) => count(PRO, c.text) - count(CON, c.text);
  const pros = pool.filter((c) => lean(c) > 0).slice(0, 5);
  const cons = pool.filter((c) => lean(c) < 0).slice(0, 5);
  const mixed = pool.filter((c) => lean(c) === 0 && PRO.test(c.text) && CON.test(c.text)).slice(0, 2);
  if (pros.length + cons.length + mixed.length < 2) return null;
  const picked = [...pros, ...cons, ...mixed];
  const refs = mapRefs(picked);
  const li = (c) => '- ' + c.text + ' ' + (refs.get(c.source.id) || '') + tag(c);
  let reply = (opinion ? 'This is an open question on which reasonable people disagree. Here are the main points the retrieved sources raise about **' : 'Here are the advantages and disadvantages of **') + norm(subject) + (opinion ? '**, without a personal verdict.' : '** that the retrieved sources mention.');
  reply += '\n\n## ' + (opinion ? 'Points in favor' : 'Advantages') + '\n' + (pros.length ? pros.map(li).join('\n') : '_The retrieved sources did not state clear advantages._');
  reply += '\n\n## ' + (opinion ? 'Points of concern' : 'Disadvantages') + '\n' + (cons.length ? cons.map(li).join('\n') : '_The retrieved sources did not state clear disadvantages._');
  if (mixed.length) reply += '\n\n## Mixed or conditional findings\n' + mixed.map(li).join('\n');
  reply += '\n\n## Balanced view\n' + (pros.length && cons.length ? 'The sources describe both benefits and drawbacks, so the outcome depends on how, by whom and for what purpose ' + norm(subject) + ' is used.' : 'Only one side is well covered in the retrieved sources; look for further sources before drawing a conclusion.') + (opinion ? ' Weigh the evidence against your own values and context, and discuss it with your teacher or librarian.' : '');
  return finish(p, picked, { reply: reply + NOTE, status: (opinion ? 'Perspectives' : 'Pros and cons') + ' from retrieved sources · sorted by keyword rules' });
}

/* ------------------------------------------------------------------ timeline */
const YEAR = /\b(1[0-9]{3}|20[0-2][0-9])\b/;
function composeTimeline(p, sources, plan, info) {
  const subject = info.subject || plan.topics.join(' ');
  const pool = sentencePool(sources, subject, { minOverlap: 0.34 }).filter((c) => YEAR.test(c.text));
  const dated = pool.map((c) => ({ ...c, year: Number(c.text.match(YEAR)[1]) })).sort((a, b) => a.year - b.year);
  if (dated.length < 3) return null;
  const limit = info.count || 10;
  const picked = [...new Map(dated.map((c) => [c.year + c.key.slice(0, 20), c])).values()].slice(0, limit);
  const refs = mapRefs(picked);
  const first=picked[0], last=picked.at(-1);
  const span=last.year>first.year?'The first and last years shown are **'+(last.year-first.year)+' calendar years apart** ('+last.year+' − '+first.year+'). '+[...new Set([refs.get(first.source.id),refs.get(last.source.id)])].join(' ')+'\n\n':'';
  const reply = span+'Here is a timeline for **' + norm(subject) + '** from the retrieved sources, in date order.\n\n## Timeline\n' + picked.map((c) => '- **' + c.year + '** — ' + c.text + ' ' + (refs.get(c.source.id) || '') + tag(c)).join('\n') + '\n\n*Dates are as stated in each cited source; sources can disagree, so check important dates in a second source.*';
  return finish(p, picked, { reply, status: 'Timeline from retrieved sources · dates copied from cited passages' });
}

/* ------------------------------------------------------------------ steps */
const STEPCUE = /\b(?:first(?:ly)?|second(?:ly)?|third(?:ly)?|then|next|after that|afterwards|finally|lastly|begin by|start by|step \d+|you (?:should|must|need to)|should be|is (?:then )?(?:followed|repeated))\b/i;
function composeSteps(p, sources, plan, info) {
  const subject = info.subject || plan.topics.join(' ');
  const pool = sentencePool(sources, subject, { minOverlap: 0.25 }).filter((c) => STEPCUE.test(c.text));
  if (pool.length < 3) return null;
  const picked = pool.slice(0, info.count || 8);
  const refs = mapRefs(picked);
  const reply = 'Here are the steps for **' + norm(subject) + '** as described in the retrieved sources.\n\n## Steps\n' + picked.map((c, i) => (i + 1) + '. ' + c.text + ' ' + (refs.get(c.source.id) || '') + tag(c)).join('\n') + '\n\n*Step order follows the order of the source passages; confirm it in the original source before you rely on it.*';
  return finish(p, picked, { reply, status: 'Steps from retrieved sources · passages selected by order words' });
}

/* ------------------------------------------------------------------ scenario (framework + evidence) */
const SCENARIO_FRAME = [
  ['Stay calm and make sure everyone is safe', 'If anyone is at risk of harm, deal with that first and involve a responsible adult.'],
  ['Find out the facts', 'Listen to everyone involved, ask neutral questions, and avoid blaming before you understand what happened.'],
  ['Check the policy', 'Look at the school or library rule that applies (for example, the discipline policy, circulation or damage policy) so that you respond consistently and fairly.'],
  ['Choose a proportionate response', 'Match the response to what happened and to the person’s age and circumstances; protect dignity and privacy.'],
  ['Record and tell the right people', 'Write down what happened and what you did, and inform the supervisor, parent or guardian, or counselor as the policy requires.'],
  ['Follow up and prevent', 'Check later that the situation is resolved and think about what would prevent it from happening again.'],
];
function composeScenario(p, sources, plan, info) {
  const subject = info.subject && info.subject.length < 90 ? info.subject : plan.topics.join(' ');
  const pool = sentencePool(sources, subject || p.text, { minOverlap: 0.34 }).filter((c) => /\b(?:should|can|recommended|effective|prevent\w*|reduc\w+|improv\w+|policy|approach|strateg\w+|intervention|respond\w*)\b/i.test(c.text)).slice(0, 4);
  const library = /\b(?:library|librarian|patron|borrow\w*|book|damaged|overdue|circulation)\b/i.test(p.text);
  const refs = pool.length ? mapRefs(pool) : new Map();
  let reply = '**Situation:** ' + norm(p.text.replace(/[?]+$/, '')) + '\n\nThere is rarely one correct answer to a situation like this, so here is a general problem-solving approach, followed by what the retrieved sources say.\n\n## A step-by-step approach\n' + SCENARIO_FRAME.map(([t, b], i) => (i + 1) + '. **' + t + '.** ' + b).join('\n');
  if (library) reply += '\n\n## Library-specific reminders\n- Apply the circulation policy for damaged, lost or overdue items the same way for every borrower.\n- Separate the item’s condition from the learner: the goal is to repair the item or replace it as the policy provides, and to teach care of books, not to shame.\n- Keep borrower records confidential.';
  if (pool.length) reply += '\n\n## What the sources say\n' + pool.map((c) => '- ' + c.text + ' ' + (refs.get(c.source.id) || '') + tag(c)).join('\n');
  else reply += '\n\n## What the sources say\n_No directly relevant passages were retrieved, so the steps above are a general framework, not evidence about this exact situation._';
  reply += '\n\n*General framework, not professional advice. For safety, health, legal or serious behavior concerns, follow your school’s policy and consult the appropriate person.*';
  return finish(p, pool, { reply, status: 'Scenario guide · general framework' + (pool.length ? ' with cited source passages' : ''), extra: { scenario: true } });
}

/* ------------------------------------------------------------------ yes/no and true/false: evidence for and against, no automatic verdict */
const NEG = /\b(?:not|no|never|cannot|can't|isn't|aren't|doesn't|don't|without|neither|nor|false|myth|misconception|incorrect|unlikely|rarely)\b/i;
function composeYesNo(p, sources, plan, info) {
  const subject = info.subject || plan.topics.join(' ');
  const pool = sentencePool(sources, subject, { minOverlap: 0.5 });
  if (!pool.length) return null;
  const against = pool.filter((c) => NEG.test(c.text) || /\b(?:however|although|but|except|unless|depends)\b/i.test(c.text)).slice(0, 3);
  const forC = pool.filter((c) => !against.includes(c)).slice(0, 3);
  const picked = [...forC, ...against];
  const refs = mapRefs(picked);
  const li = (c) => '- ' + c.text + ' ' + (refs.get(c.source.id) || '') + tag(c);
  let reply = (info.shape === 'true_false' ? '**Statement:** ' : '**Question:** ') + norm(p.text.replace(/^(?:true or false|tama o mali)\s*[:,-]?\s*/i, '')) + '\n\nWithout an AI model, Scholi does not announce a yes/no or true/false verdict from keywords, because a wrong verdict is worse than none. Here is what the retrieved sources say so you can judge.\n';
  reply += '\n## Passages that bear on the statement\n' + (forC.length ? forC.map(li).join('\n') : '_No plain statement found._');
  reply += '\n\n## Passages that qualify, deny or add conditions\n' + (against.length ? against.map(li).join('\n') : '_No passage with a denial or condition was found._');
  reply += '\n\n## How to decide\nRead the passages for the exact terms in the question. A statement is **true** only if a reliable source says the same thing in the same sense; look for words such as “not”, “only”, “except” or “depends”.';
  return finish(p, picked, { reply, status: 'Evidence for and against · no automatic verdict without AI', extra: { noVerdict: true } });
}

/* ------------------------------------------------------------------ multiple choice */
export function parseChoices(text) {
  const t = norm(text);
  const first = t.search(/(?:^|\s)\(?a[).]\s/i);
  if (first < 0) return null;
  const stem = t.slice(0, first).replace(/^multiple choice\s*[:,-]?\s*/i, '').trim();
  const opts = [...t.slice(first).matchAll(/(?:^|\s)\(?([a-e])[).]\s*(.+?)(?=\s\(?[a-e][).]\s|$)/gi)].map((m) => ({ letter: m[1].toUpperCase(), text: m[2].replace(/[;,.?]+$/, '').trim() })).filter((o) => o.text);
  return opts.length >= 2 ? { stem, options: opts } : null;
}
function composeChoice(p, sources, plan, info) {
  const parsed = parseChoices(p.text);
  if (!parsed) return null;
  const stemTerms = compositionTerms(parsed.stem.replace(/\?/g, ''));
  const scored = parsed.options.map((o) => {
    const optT = terms(o.text);
    const hits = [];
    for (const s of sources.filter(trusted)) {
      const titleHit = optT.length && optT.every((w) => terms(s.title).includes(w) || terms(s.text.slice(0, 600)).includes(w));
      for (const t of splitSentences(s.text.slice(0, 8000))) {
        const n = t.split(/\s+/).length; if (n < 5 || n > 65 || BAD.test(t) || !quoteFound(t, s.text)) continue;
        const ts = new Set(terms(t));
        const mentionsOption = optT.every((w) => ts.has(w)) || (titleHit && optT.some((w) => ts.has(w)) && /^(?:they|it|these|this)\b/i.test(t));
        const mentionsStem = stemTerms.length ? stemTerms.some((w) => ts.has(stem(w))) : true;
        if (mentionsOption && mentionsStem) hits.push({ source: s, text: t, intro: isIntro(s), key: t.toLowerCase(), section: 'concept' });
      }
    }
    return { ...o, hits: dedupe(hits.map((h) => ({ ...h, key: h.key.replace(/[^a-z0-9]/g, '') }))).slice(0, 2) };
  });
  if (!scored.some((o) => o.hits.length)) return null;
  const picked = scored.flatMap((o) => o.hits);
  const refs = mapRefs(picked);
  const best = [...scored].sort((a, b) => b.hits.length - a.hits.length)[0];
  const tie = scored.filter((o) => o.hits.length === best.hits.length).length > 1;
  const reply = '**Question:** ' + parsed.stem + '\n\n## Evidence for each option\n| Option | Retrieved passage that mentions it with the question’s key terms |\n| --- | --- |\n' + scored.map((o) => '| **' + o.letter + '.** ' + o.text + ' | ' + (o.hits.length ? o.hits.map((h) => h.text.replace(/\|/g, ' / ') + ' ' + (refs.get(h.source.id) || '')).join(' ') : '_No supporting passage found._') + ' |').join('\n') +
    '\n\n## Best supported by the retrieved sources\n' + (tie ? 'More than one option has support in the sources; read the passages above carefully to see which one fits the exact wording of the question.' : '**' + best.letter + '. ' + best.text + '**, because it is the only option with a passage tying it to the key terms of the question.') +
    '\n\n*This is a count of supporting passages, not a graded answer key. Confirm with your teacher or a textbook.*';
  return finish(p, picked, { reply, status: 'Multiple-choice evidence check · passages per option', extra: { choices: parsed.options.length } });
}

/* ------------------------------------------------------------------ quantity */
function composeQuantity(p, sources, plan, info) {
  const subject = info.subject || plan.topics.join(' ');
  const pool = sentencePool(sources, subject, { minOverlap: 0.4 }).filter((c) => /\b\d[\d,.]*\s*(?:%|percent|per cent|million|billion|thousand|km|kilometers?|meters?|m|cm|kg|kilograms?|years?|days?|hours?|bones?|people|species|degrees?)?\b/i.test(c.text) && /\d/.test(c.text));
  if (!pool.length) return null;
  const picked = pool.sort((a, b) => b.hits - a.hits).slice(0, 3);
  const refs = mapRefs(picked);
  const reply = 'Here is what the retrieved sources state about **' + norm(subject) + '**:\n\n## Numbers as stated\n' + picked.map((c) => '- ' + c.text + ' ' + (refs.get(c.source.id) || '') + tag(c)).join('\n') + '\n\n*Figures are copied from the cited passages and may vary by definition, region and year. Check the source for the date and method before using a number.*';
  return finish(p, picked, { reply, status: 'Figures from retrieved sources · copied from cited passages' });
}

/* ------------------------------------------------------------------ summary / details */
function composeSummary(p, sources, plan, info, { exclude = '' } = {}) {
  const subject = info.subject || plan.topics.join(' ');
  const pool = sentencePool(sources, subject, { minOverlap: 0.4 });
  const prior = new Set(terms(exclude));
  const fresh = exclude ? pool.filter((c) => { const t = terms(c.text); return t.filter((w) => prior.has(w)).length / Math.max(1, t.length) < 0.55; }) : pool;
  if (fresh.length < (exclude ? 3 : 2)) return null;
  const rank = (c) => c.hits * 2 + authority(c.source);
  const picked = [...fresh].sort((a, b) => rank(b) - rank(a)).slice(0, info.shape === 'details' ? 8 : 5);
  const refs = mapRefs(picked);
  const lead = picked[0];
  const rest = picked.slice(1);
  const reply = (info.shape === 'details' ? 'Here are additional details on **' + norm(subject) + '** that were not in the earlier answer.\n\n' : '') + lead.text + ' ' + (refs.get(lead.source.id) || '') + tag(lead) + '\n\n## ' + (info.shape === 'details' ? 'More details' : 'Key points') + '\n' + rest.map((c) => '- ' + c.text + ' ' + (refs.get(c.source.id) || '') + tag(c)).join('\n') + NOTE;
  return finish(p, picked, { reply, status: (info.shape === 'details' ? 'Additional details' : 'Summary') + ' from retrieved sources · exact passages' });
}

/* ------------------------------------------------------------------ synthesis + supplementary RRL */
const LIMITS = /\b(?:however|limitation|limitations|limited|small sample|future research|further research|more research|not (?:always|clear|well)|unclear|mixed|inconclusive|varied|depends? on|did not|no significant|did not find)\b/i;
const THEME_STOP = new Set('study studies research results result paper article analysis effect effects using used also however found findings finding including among between within based data participants sample students student pupil pupils showed shown shows learning education school schools these their which were have been this that with from into than other more most some such many several during after before about examined investigated reported'.split(' '));
const authorsLabel = (r) => {
  const a = (r.authors || []).map((x) => x.family || x.name || '').filter(Boolean);
  const y = r.year || (r.date && r.date.year) || 'n.d.';
  if (!a.length) return r.title.split(/\s+/).slice(0, 4).join(' ') + ' (' + y + ')';
  const fam = (n) => n.includes(',') ? n.split(',')[0] : n.split(' ').slice(-1)[0];
  return (a.length === 1 ? fam(a[0]) : a.length === 2 ? fam(a[0]) + ' & ' + fam(a[1]) : fam(a[0]) + ' et al.') + ' (' + y + ')';
};
export function composeSynthesis(p, sources, plan, info = {}) {
  const subject = info.subject || plan.topics.join(' ');
  const studies = (sources || []).filter((s) => trusted(s) && !isIntro(s) && (s.isOpenAccess || s.oaUrl) && s.text.length > 150 && (s.authors || []).length && s.year);
  if (studies.length < 2) return null;
  const want = terms(subject);
  const rows = [];
  for (const s of studies.slice(0, 6)) {
    const best = splitSentences(s.text).map((t) => ({ t, n: t.split(/\s+/).length, hits: terms(t).filter((w) => want.includes(w)).length })).filter((x) => x.n >= 8 && x.n <= 60 && !BAD.test(x.t) && quoteFound(x.t, s.text)).sort((a, b) => b.hits - a.hits)[0];
    if (best && best.hits >= Math.min(1, want.length)) rows.push({ s, label: authorsLabel(s), sentence: best.t, key: best.t.toLowerCase().replace(/[^a-z0-9]/g, '') });
  }
  if (rows.length < 2) return null;
  const picked = rows.map((r) => ({ source: r.s, text: r.sentence, key: r.key, intro: false, section: 'evidence' }));
  const references = buildReferenceList(rows.map((r) => r.s));
  const byId = new Map(references.map((r) => [r.id, r.intext]));
  // Shared concepts: words that recur across at least two abstracts, excluding the question's own words.
  const count = new Map();
  for (const r of rows) for (const w of new Set(terms(r.s.title + ' ' + r.s.text))) if (w.length > 4 && !THEME_STOP.has(w) && !want.includes(w)) count.set(w, [...(count.get(w) || []), r]);
  const shared = [...count].filter(([, rs]) => rs.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 5);
  const limits = rows.flatMap((r) => splitSentences(r.s.text).filter((t) => LIMITS.test(t) && t.split(/\s+/).length <= 60 && !BAD.test(t) && quoteFound(t, r.s.text)).slice(0, 1).map((t) => ({ source: r.s, text: t, key: t.toLowerCase(), intro: false, section: 'limitations', label: r.label }))).slice(0, 3);
  const years = rows.map((r) => r.s.year).sort();
  const span = years[0] === years.at(-1) ? String(years[0]) : years[0] + '–' + years.at(-1);
  const cell = (t) => t.replace(/\|/g, ' / ');
  const full=rows.some(r=>r.s.evidenceLevel==='full_text');
  const material=full?'retrieved passages':'abstracts';
  let reply = '## Supplementary RRL: literature matrix\n| Study | Focus | Key statement from the '+(full?'study passage':'abstract')+' |\n| --- | --- | --- |\n' + rows.map((r) => '| ' + r.label + ' | ' + cell(r.s.title) + ' | ' + cell(r.sentence) + ' ' + byId.get(r.s.id) + ' |').join('\n');
  reply += '\n\n## Synthesis across the studies\n' + 'The ' + rows.length + ' open-access studies retrieved (' + span + ') address ' + norm(subject) + '. ' +
    (shared.length ? 'Their '+material+' repeatedly turn to ' + shared.map(([w, rs]) => '**' + w + '** (' + rs.map((r) => byId.get(r.s.id).slice(1, -1)).join('; ') + ')').join('; ') + '. ' : 'The '+material+' share little vocabulary, so they may approach the topic from different angles. ') +
    'Read each study’s methods and sample before treating the findings as comparable.';
  if (limits.length) { picked.push(...limits); reply += '\n\n## Where the findings are qualified\n' + limits.map((c) => '- ' + c.text + ' ' + byId.get(c.source.id) + tag(c)).join('\n'); }
  else reply += '\n\n## Where the findings are qualified\n_The '+material+' do not state limitations. Check the full texts._';
  reply += '\n\n## Possible gap to explore\nCompare the Focus column with your own question: aspects of **' + norm(subject) + '** that none of the '+material+' address (a particular grade level, setting or Philippine context) may be a gap. This is a prompt for your own reading, not a finding.';
  reply += '\n\n*The matrix and synthesis are assembled from the '+material+' by keyword rules. They are a starting point for your own literature review, not a verified review. Open each study (links in the reference list) and confirm relevance, methods and retraction status before citing.*';
  return { reply, references, claims: picked.map((c) => ({ text: c.text, quote: c.text, source: c.source.id, section: c.section })), status: 'Local literature synthesis · extractive, '+material, rrl: true, rows: rows.length };
}

/* ------------------------------------------------------------------ dispatcher */
export const composeForShape = (info, p, sources, plan, { history = [] } = {}) => {
  const fn = {
    list: composeList, examples: composeList, comparison: composeComparison, pros_cons: composePros,
    opinion: (a, b, c, d) => composePros(a, b, c, d, { opinion: true }), timeline: composeTimeline, steps: composeSteps,
    scenario: composeScenario, yes_no: composeYesNo, true_false: composeYesNo, multiple_choice: composeChoice, quantity: composeQuantity,
    summary: composeSummary, details: (a, b, c, d) => composeSummary(a, b, c, d, { exclude: [...history].reverse().find((m) => m.role === 'assistant')?.content || '' }),
    synthesis: (a, b, c, d) => { const r = composeSynthesis(a, b, c, d); return r ? { ...a, ...r, shape: 'synthesis' } : null; },
  }[info.shape];
  if (!fn) return null;
  try { const out = fn({ ...p, shape: info }, sources, plan, info); return out ? { ...out, shapeName: info.shape } : null; } catch { return null; }
};
