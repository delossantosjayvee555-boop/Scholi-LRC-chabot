/**
 * Scholi Video Library: shared rules for curated YouTube videos (Grades 1-6).
 * Pure functions only: no network, no storage. The API, the librarian page and the tests all use these.
 * A video is shown to learners only when a librarian has approved it (status "approved").
 */
import { conceptMatchers, conceptScore } from './concepts.mjs';
await import('../../public/scholi-videos.js'); // shares idOf / words / STOP with the browser
const { idOf, words, STOP, topicOf } = globalThis.ScholiVideos;
export { idOf, topicOf };

export const SUBJECTS = ['English', 'Filipino', 'Mathematics', 'Science', 'Araling Panlipunan', 'Christian Living', 'MAPEH', 'EPP / TLE', 'GMRC / Values', 'Computer', 'STEM / Robotics', 'Stories & Read-Aloud', 'Research', 'Library Skills'];
export const FACULTY_SUBJECTS = ['Lesson Planning', 'Differentiated Instruction', 'Classroom Management', 'Assessment', 'Inclusive Education', 'Professional Development', 'Teaching Strategies'];
export const ALL_SUBJECTS = [...SUBJECTS, ...FACULTY_SUBJECTS];
export const AUDIENCES = ['learner', 'faculty', 'both'];
export const KINDS = ['lesson', 'tutorial', 'demonstration', 'story', 'song', 'interactive', 'documentary'];
export const LANGS = ['en', 'fil', 'both'];
export const STATUSES = ['approved', 'pending', 'hidden'];
export const MAX_VIDEOS = 1000;
export const STALE_DAYS = 30; // YouTube API data is re-checked at least this often

/** Channels the library treats as reputable. Matching is by channel name; the librarian still approves every video. */
export const TRUSTED_CHANNELS = [
  'knowledge channel', 'iquestion', 'deped tv', 'khan academy', 'math antics', 'scishow kids', 'national geographic kids', 'nat geo kids',
  'ted-ed', 'storyline online', 'crash course kids', 'pbs kids', 'code.org', 'nasa',
];
export const isTrustedChannel = (name) => { const n = String(name || '').toLowerCase(); return !!n && TRUSTED_CHANNELS.some((t) => n.includes(t)); };

/** Words that keep a video out of the learner view until a librarian looks at it. Not a substitute for review. */
const UNSAFE = /\b(porn\w*|sex(?:y|ual)?|nude|nsfw|xxx|gore|murder|suicide|kill(?:ing)?|gambl\w*|casino|betting|vape|vaping|cocaine|heroin|meth|hentai|onlyfans|erotic|horror|scary|creepy|prank|18\+|adult only|iyot|puta|tangina|gago)\b/i;
export const flagText = (...parts) => UNSAFE.test(parts.filter(Boolean).join(' '));

const plain = (v, max) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const int = (v, lo, hi, d) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };

/** "PT4M13S" -> 253. Returns 0 when unknown. */
export function parseDuration(iso) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(iso || ''));
  if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
}
export function durationText(sec) {
  sec = Math.trunc(Number(sec)); if (!(sec > 0)) return '';
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export const gradeLabel = (a, b) => (a === b ? `Grade ${a}` : `Grades ${a}\u2013${b}`);

/** One stored video, cleaned. Returns null when it has no valid YouTube id. Nothing from outside is trusted. */
export function cleanVideo(raw, now = new Date().toISOString()) {
  const id = String(raw?.id || '').trim();
  if (!/^[\w-]{11}$/.test(id)) return null;
  let min = int(raw.gradeMin, 1, 6, 1), max = int(raw.gradeMax, 1, 6, 6);
  if (min > max) [min, max] = [max, min];
  const title = plain(raw.title, 150), about = plain(raw.about, 400), channel = plain(raw.channel, 80);
  const keywords = [...new Set((Array.isArray(raw.keywords) ? raw.keywords : String(raw.keywords || '').split(','))
    .map((k) => plain(k, 40).toLowerCase()).filter(Boolean))].slice(0, 12);
  const meta = raw.meta && typeof raw.meta === 'object' ? raw.meta : {};
  let status = STATUSES.includes(raw.status) ? raw.status : 'pending';
  if (status === 'approved' && (!title || flagText(title, about, keywords.join(' ')) || meta.embeddable === false || meta.privacy === 'private')) status = 'pending';
  return {
    id, title, channel, about, keywords, status,
    trusted: isTrustedChannel(channel),
    gradeMin: min, gradeMax: max,
    subject: ALL_SUBJECTS.includes(raw.subject) ? raw.subject : '',
    lang: LANGS.includes(raw.lang) ? raw.lang : 'en',
    kind: KINDS.includes(raw.kind) ? raw.kind : 'lesson',
    duration: int(raw.duration, 0, 14400, 0),
    audience: AUDIENCES.includes(raw.audience) ? raw.audience : (FACULTY_SUBJECTS.includes(raw.subject) ? 'faculty' : 'learner'),
    objectives: (Array.isArray(raw.objectives) ? raw.objectives : String(raw.objectives || '').split('\n')).map((o) => plain(o, 140)).filter(Boolean).slice(0, 4),
    tags: [...new Set((Array.isArray(raw.tags) ? raw.tags : String(raw.tags || '').split(',')).map((t) => plain(t, 40)).filter(Boolean))].slice(0, 8),
    curriculum: plain(raw.curriculum, 120),
    note: plain(raw.note, 240),
    added: typeof raw.added === 'string' ? raw.added.slice(0, 30) : now,
    meta: {
      checkedAt: typeof meta.checkedAt === 'string' ? meta.checkedAt.slice(0, 30) : '',
      embeddable: typeof meta.embeddable === 'boolean' ? meta.embeddable : null,
      madeForKids: typeof meta.madeForKids === 'boolean' ? meta.madeForKids : null,
      privacy: ['public', 'unlisted', 'private'].includes(meta.privacy) ? meta.privacy : '',
    },
  };
}

export function cleanLibrary(raw) {
  const seen = new Set(), videos = [];
  for (const r of Array.isArray(raw?.videos) ? raw.videos : []) {
    const v = cleanVideo(r); if (!v || seen.has(v.id)) continue;
    seen.add(v.id); videos.push(v); if (videos.length >= MAX_VIDEOS) break;
  }
  return { videos, updated: typeof raw?.updated === 'string' ? raw.updated.slice(0, 30) : '' };
}

export const isStale = (v, now = Date.now()) => { const t = Date.parse(v?.meta?.checkedAt || ''); return !(t > 0) || now - t > STALE_DAYS * 86400e3; };

/** What a learner is allowed to see. Internal fields (status, notes about checks) stay on the server. */
export function publicVideo(v) {
  return {
    id: v.id, title: v.title, channel: v.channel, about: v.about, trusted: v.trusted,
    gradeMin: v.gradeMin, gradeMax: v.gradeMax, grades: gradeLabel(v.gradeMin, v.gradeMax),
    subject: v.subject, lang: v.lang, kind: v.kind, duration: v.duration, durationText: durationText(v.duration),
    curriculum: v.curriculum, note: v.note, audience: v.audience, objectives: v.objectives, tags: v.tags,
    thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`,
    embed: `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1&playsinline=1`,
    watch: `https://www.youtube.com/watch?v=${v.id}`,
  };
}

/** What a question is after. Used as a gentle boost, never as a filter. */
export function inferIntent(q) {
  const t = String(q || '').toLowerCase(), out = {};
  const rules = [
    [/\b(lesson plan|lesson planning|daily lesson|dll|dlp)\b/, { subject: 'Lesson Planning', role: 'faculty' }],
    [/\b(differentiat\w*|mixed.?ability|multi.?level)\b/, { subject: 'Differentiated Instruction', role: 'faculty' }],
    [/\b(classroom management|discipline|class routine|behavio\w+ management)\b/, { subject: 'Classroom Management', role: 'faculty' }],
    [/\b(assessment|rubric|formative|summative|test construction|pagsusulit)\b/, { subject: 'Assessment', role: 'faculty' }],
    [/\b(inclusive|special needs|sped|learning disab\w*|dyslexi\w*|autis\w*|adhd)\b/, { subject: 'Inclusive Education', role: 'faculty' }],
    [/\b(professional development|lac session|teacher training|pedagog\w*|teaching strateg\w*)\b/, { subject: 'Professional Development', role: 'faculty' }],
    [/\b(dewey|call number|catalog|library skills|how to use the library|opac)\b/, { subject: 'Library Skills' }],
    [/\b(research|cite|citation|sources?|bibliograph\w*|plagiar\w*|paraphras\w*)\b/, { subject: 'Research' }],
    [/\b(scratch|coding|programming|robot\w*|spike|arduino|stem)\b/, { subject: 'STEM / Robotics' }],
    [/\b(kuwento|story|stories|read.?aloud|picture book)\b/, { kind: 'story' }],
    [/\b(song|sing\w*|awit|kanta|musikantahan)\b/, { kind: 'song' }],
    [/\b(how to|tutorial|step by step|paano)\b/, { kind: 'tutorial' }],
    [/\b(pandiwa|pangngalan|pang-uri|wika|talasalitaan|bayanihan)\b/, { subject: 'Filipino' }],
    [/\b(noun|verb|adjective|grammar|phonics|vocabulary)\b/, { subject: 'English' }],
    [/\b(fraction|decimal|multiplic\w*|division|geometry|algebra|percent\w*)\b/, { subject: 'Mathematics' }],
    [/\b(solar system|planet|photosynthesis|water cycle|volcano|ecosystem|force|matter|energy|weather)\b/, { subject: 'Science' }],
    [/\b(museum|history|kasaysayan|heograpiya|government|culture|kultura)\b/, { subject: 'Araling Panlipunan' }],
  ];
  for (const [re, v] of rules) if (re.test(t)) Object.assign(out, { ...v, ...out });
  return out;
}

/** Suggest subject, grades, type, language and audience for a new video from its text. The librarian confirms. */
export function classify({ title = '', about = '', channel = '', hint = {} } = {}) {
  const text = `${title} ${about}`.toLowerCase();
  const it = inferIntent(text);
  const filWords = (text.match(/\b(ang|ng|mga|sa|ay|na|para|paano|bakit|pandiwa|pangngalan|kuwento|kwento|awit|bahay|bayanihan|negosyo|magsimula|maliit|wikaharian|estudyantipid)\b/g) || []).length;
  const lang = hint.lang || (filWords >= 2 || /knowledge channel|deped tv/i.test(channel) && filWords >= 1 ? 'fil' : 'en');
  const subject = hint.subject || it.subject || '';
  const audience = hint.audience || (FACULTY_SUBJECTS.includes(subject) ? 'faculty' : 'learner');
  const kind = hint.kind || it.kind || 'lesson';
  const young = /\b(sing|song|rhyme|abc|colors?|shapes?|nursery|phonics|awit|banana)\b/.test(text);
  const gradeMin = hint.gradeMin || (young ? 1 : /ted-ed|crash course/i.test(channel) ? 5 : 1);
  const gradeMax = hint.gradeMax || (young ? 3 : 6);
  const keywords = hint.keywords || [...new Set(words(topicOf(title) || title).filter((w) => !STOP.has(w) && w.length > 2))].slice(0, 6);
  return { subject, audience, kind, lang, gradeMin, gradeMax, keywords };
}

/**
 * Pick videos for a question. Only approved videos. A learner never gets faculty videos, and never one more than a grade above them
 * (one grade above is a marked stretch). Faculty see faculty and shared videos; grade is then only a soft hint.
 */
export function recommend(videos, { q = '', grade = 0, subject = '', lang = '', kind = '', role = 'learner', limit = 6, browse = false, page = 1 } = {}) {
  const want = words(topicOf(q) || q).filter((w) => !STOP.has(w));
  const g = int(grade, 1, 6, 0), faculty = role === 'faculty', intent = inferIntent(q);
  const patterns = conceptMatchers(q);
  const out = [];
  for (const v of videos || []) {
    if (v.status !== 'approved') continue;
    if (faculty ? v.audience === 'learner' : v.audience === 'faculty') continue;
    if (!faculty && g && v.gradeMin > g + 1) continue; // too advanced for this learner
    if (subject && v.subject !== subject) continue;
    if (lang && v.lang !== 'both' && v.lang !== lang) continue;
    if (kind && v.kind !== kind) continue;
    const have = new Set(words([v.title, v.subject, v.curriculum, v.about, ...v.keywords, ...v.tags, ...v.objectives].join(' ')));
    const hit = want.filter((w) => have.has(w)).length;
    const titleHit = want.filter((w) => words(v.title).includes(w)).length;
    const concepts = conceptScore(patterns, v);
    // A generic word alone cannot identify a multi-word topic such as "parts of a flower".
    if (!browse && !concepts && hit === 1 && want.length > 1 &&
        want.some(w => have.has(w) && ['part', 'cycle', 'word', 'example', 'type'].includes(w))) continue;
    if (!browse && !concepts && (want.length ? hit * 2 < want.length : !subject && !kind)) continue; // off-topic, or nothing asked
    let score = hit * 10 + titleHit * 4 + (v.trusted ? 2 : 0) + (v.meta?.madeForKids ? 1 : 0);
    if (hit || concepts || browse) { // intent only breaks ties among videos that already fit the words
      if (intent.subject && v.subject === intent.subject) score += 6;
      if (intent.kind && v.kind === intent.kind) score += 3;
    }
    if (g && !faculty) { if (g >= v.gradeMin && g <= v.gradeMax) score += 6; else if (g > v.gradeMax) score += 2 - Math.min(2, g - v.gradeMax); else score -= 3; }
    if (v.duration && v.duration <= 600) score += 1; // short videos suit young learners
    out.push({ v, score, hit, concepts });
  }
  out.sort(browse && !want.length ? (a, b) => a.v.gradeMin - b.v.gradeMin || a.v.title.localeCompare(b.v.title) : (a, b) => b.score - a.score || a.v.duration - b.v.duration);
  const per = Math.min(Math.max(+limit || 6, 1), browse ? 24 : 12), from = browse ? (Math.max(+page || 1, 1) - 1) * per : 0;
  // A complete topic match takes precedence over sharing just one word (water cycle vs tap water).
  const exact = want.length && out.some(x => x.hit === want.length);
  let ranked = out;
  if (!browse && exact) ranked = out.filter(x => x.hit === want.length);
  else if (!exact && out.some(x => x.concepts)) {
    // Stable sort retains the original grade, format and keyword ranking for ties.
    // Browse keeps the whole filtered collection for pagination.
    ranked = (browse ? out : out.filter(x => x.concepts)).sort((a,b) => b.concepts - a.concepts);
  }
  const items = ranked.slice(from, from + per).map((x) => ({ ...publicVideo(x.v), stretch: !faculty && !!g && g < x.v.gradeMin }));
  return browse ? { items, total: out.length, page: Math.max(+page || 1, 1), per } : items;
}

export function stats(videos) {
  const by = (f) => videos.reduce((m, v) => { const k = f(v) || '(none)'; m[k] = (m[k] || 0) + 1; return m; }, {});
  return { total: videos.length, status: by((v) => v.status), subject: by((v) => v.subject), lang: by((v) => v.lang), stale: videos.filter((v) => isStale(v)).length,
    byGrade: [1, 2, 3, 4, 5, 6].map((g) => videos.filter((v) => v.status === 'approved' && g >= v.gradeMin && g <= v.gradeMax).length) };
}
