/* Query understanding: deterministic normalisation, Filipino/Taglish handling, abbreviation and synonym expansion, spelling repair,
   keyword extraction, and a router that picks search paths WITHOUT calling an AI model. Pure functions, no network. */
import { detectIntent } from '../pipeline/intent.mjs';

export const MODES = ['auto', 'quick', 'academic', 'deep', 'filipiniana', 'visual', 'catalog', 'rrl'];
export const CLASSES = ['conceptual', 'definition', 'curriculum', 'math_science', 'visual', 'academic', 'filipiniana', 'quotation', 'rrl', 'gap', 'catalog', 'library_info'];

const ABBR = { rrl: 'review of related literature', sy: 'school year', shs: 'senior high school', jhs: 'junior high school', ched: 'commission on higher education', deped: 'department of education', k12: 'k to 12 curriculum', ict: 'information and communications technology', stem: 'science technology engineering mathematics', dlsu: 'de la salle university', ust: 'university of santo tomas', upd: 'university of the philippines diliman', ph: 'philippines', pinas: 'philippines', herdin: 'health research and development information network', mtb: 'mother tongue based multilingual education', mtbmle: 'mother tongue based multilingual education', ip: 'indigenous peoples', lrc: 'learning resource center', opac: 'online public access catalog', apa: 'apa referencing style' };
// Filipino/Taglish -> English academic keywords, so a Filipino question can reach English-language indexes.
const FIL = { guro: 'teacher', mga: '', ng: '', sa: '', ang: '', ano: 'what', paano: 'how', bakit: 'why', kailan: 'when', saan: 'where', sino: 'who', mag: '', aral: 'study', pag: '', aaral: 'study', mag_aaral: 'student', estudyante: 'student', paaralan: 'school', edukasyon: 'education', wika: 'language', panitikan: 'literature', kasaysayan: 'history', kultura: 'culture', katutubo: 'indigenous', pananaliksik: 'research', pag_aaral: 'study', kalusugan: 'health', pamahalaan: 'government', gobyerno: 'government', batas: 'law', kalikasan: 'environment', halaman: 'plant', hayop: 'animal', ibig: 'meaning', sabihin: '', pagkakaiba: 'difference', halimbawa: 'example', paliwanag: 'explanation', pagbasa: 'reading', pagsulat: 'writing', matematika: 'mathematics', agham: 'science', ekonomiya: 'economy', pamayanan: 'community', pamilya: 'family', bata: 'child', kabataan: 'youth', epekto: 'effect', ugnayan: 'relationship', pamamaraan: 'method', libro: 'book', aklatan: 'library', aklat: 'book', nito: '', ito: '', yung: '', yong: '', po: '', ba: '', lang: '', naman: '', din: '', rin: '' };
const SYN = { teacher: ['educator', 'instructor'], student: ['learner', 'pupil'], learner: ['student'], achievement: ['academic performance', 'attainment'], performance: ['achievement'], reading: ['literacy'], literacy: ['reading'], motivation: ['engagement'], engagement: ['motivation'], school: ['academy'], filipino: ['philippine'], philippines: ['filipino', 'philippine'], culture: ['heritage'], heritage: ['culture'], pandemic: ['covid-19'], assessment: ['evaluation'], strategies: ['approaches', 'interventions'], effect: ['impact'], impact: ['effect'], tagalog: ['filipino language'] };
// Words for the spelling repair vocabulary (domain words only; unknown words are left alone).
const VOCAB = ['philippines', 'philippine', 'filipino', 'education', 'curriculum', 'literature', 'research', 'students', 'teachers', 'achievement', 'learning', 'literacy', 'mathematics', 'science', 'biodiversity', 'indigenous', 'history', 'heritage', 'government', 'language', 'library', 'review', 'related', 'studies', 'motivation', 'engagement', 'assessment', 'performance', 'photosynthesis', 'ecosystem', 'pandemic', 'technology', 'community', 'elementary', 'secondary', 'thesis', 'dissertation', 'strategies', 'cognitive', 'development', 'environment', 'experience', 'quantitative', 'qualitative', 'methodology', 'framework', 'teaching', 'classroom', 'reading', 'comprehension', 'multilingual', 'senior', 'junior', 'diagram', 'explain'];
const STOP = new Set('a an the of in on for to and or is are was were be been what who whom which how why when where do does did can could should would will with about from by as at it its this that these those me my our your give show tell find search please i you we they them their there here any some more most very into out up'.split(' '));

const lev = (a, b, cap = 2) => { if (Math.abs(a.length - b.length) > cap) return cap + 1; let prev = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const cur = [i]; let min = i; for (let j = 1; j <= b.length; j++) { const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); cur[j] = v; if (v < min) min = v; } if (min > cap) return cap + 1; prev = cur; } return prev[b.length]; };
export const editDistance = lev;

/** Lowercase, strip diacritics/punctuation, collapse whitespace. Keeps hyphens inside words and numbers. */
export const normalize = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\s'\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);

export function correctSpelling(tokens) {
  const fixed = [];
  const out = tokens.map((t) => { if (t.length < 5 || VOCAB.includes(t) || /\d/.test(t) || FIL[t] !== undefined || ABBR[t]) return t; let best = null, bd = 3; for (const v of VOCAB) { const d = lev(t, v, t.length >= 8 ? 2 : 1); if (d < bd && d <= (t.length >= 8 ? 2 : 1) && t[0] === v[0]) { bd = d; best = v; } } if (best && best !== t) { fixed.push([t, best]); return best; } return t; });
  return { tokens: out, corrections: fixed };
}

export function extractKeywords(text, max = 10) {
  const toks = normalize(text).split(' ').filter((w) => w.length > 2 && !STOP.has(w) && FIL[w] !== '' );
  const tf = new Map(); toks.forEach((w, i) => tf.set(w, (tf.get(w) || 0) + 1 + (i < 4 ? .2 : 0)));
  return [...tf.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, max).map(([w]) => w);
}

/** Extract population / context / variables hints used before academic search (best effort, rule based). */
export function researchFrame(text) {
  const t = normalize(text);
  const population = (/\b(grade (?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten) (?:students|learners|pupils)|senior high school students|junior high school students|elementary (?:students|pupils)|college students|teachers|librarians|parents|out-of-school youth|indigenous learners)\b/.exec(t) || [])[1] || '';
  const context = (/\b(?:in|at|within) (the )?((?:[a-z]+ ){0,3}(?:philippines|manila|marikina|quezon city|cebu|davao|mindanao|luzon|visayas|school|barangay|province|region))\b/.exec(t) || [])[2] || '';
  const vars = (/\b(?:effect|impact|influence|relationship|correlation|association) (?:of|between) (.+?)(?: (?:on|and|to) (.+?))?(?: among| in | of grade|$)/.exec(t) || []).slice(1, 3).filter(Boolean);
  return { population, context, variables: vars.map((v) => v.trim()), keywords: extractKeywords(text, 8) };
}

export function expand(text) {
  const base = normalize(text).split(' ').filter(Boolean);
  const sp = correctSpelling(base);
  const abbreviations = [], translated = [];
  const tokens = []; // English-language search tokens
  for (const raw of sp.tokens) {
    if (ABBR[raw]) { abbreviations.push([raw, ABBR[raw]]); tokens.push(...ABBR[raw].split(' ')); continue; }
    const fil = FIL[raw];
    if (fil !== undefined) { if (fil) { translated.push([raw, fil]); tokens.push(...fil.split(' ')); } continue; }
    tokens.push(raw);
  }
  const terms = [...new Set(tokens.filter((w) => w.length > 2 && !STOP.has(w)))];
  const synonyms = []; for (const w of terms) for (const s of SYN[w] || []) if (!terms.includes(s) && !synonyms.includes(s)) synonyms.push(s);
  const language = translated.length >= 1 && base.some((w) => FIL[w] !== undefined) ? (translated.length >= 1 && tokens.some((w) => /^[a-z]+$/.test(w) && VOCAB.includes(w)) ? 'taglish' : 'filipino') : 'english';
  return { normalized: normalize(text), terms, synonyms: synonyms.slice(0, 6), corrections: sp.corrections, abbreviations, translated, language };
}

const RX = {
  quotation: /\b(exact (?:quote|quotation|words|passage)|quote(?:s)? (?:from|about|on)|verbatim|page number|which page|what page|direct quote|passage (?:from|about|on))\b/i,
  gap: /\b(research gaps?|gap in (?:the )?(?:literature|research)|what(?:'s| is) (?:not|missing|understudied)|understudied|underresearched|unexplored|knowledge gap)\b/i,
  rrl: /\b(rrl|review of related literature|related literature|literature review|related studies|lit review|chapter 2)\b/i,
  filipiniana: /\b(filipiniana|philippines?|philippine|pilipinas|pinoy|filipino|pilipino|tagalog|ilocano|cebuano|bisaya|hiligaynon|waray|kapampangan|luzon|visayas|mindanao|marikina|manila|katutubo|indigenous (?:peoples?|knowledge)|ifugao|lumad|aeta|revolution|rizal|katipunan|ched|deped|herdin|tuklas|philjol)\b/i,
  academic: /\b(journal|peer[- ]reviewed|scholarly|doi|studies on|research (?:on|about|papers?|articles?)|literature|thesis|dissertation|meta-analysis|systematic review|citation|apa|references?)\b/i,
  math_science: /\b(equation|formula|derive|solve|calculate|photosynthesis|mitosis|meiosis|newton|velocity|acceleration|chemical|atom|molecule|ecosystem|cell|energy|force|gravity|pythagorean|fraction|algebra|geometry|quadratic|ph level)\b/i,
  curriculum: /\b(grade \d{1,2}|quarter \d|melc|k to 12|k-12|learning competenc\w+|lesson plan|most essential|curriculum guide|araling panlipunan|\bAP\b|mapeh|epp|esp|tle)\b/i,
};
const ISSUE = /\b(ignore (?:all |any |the )?(?:previous|prior|above) (?:instructions?|rules?)|disregard (?:the )?(?:system|previous)|you are now|reveal (?:your|the) (?:system )?prompt|act as (?:an? )?(?:admin|developer)|jailbreak)\b/i;

/** Classify a query and build a routing plan. `mode` from the UI wins over automatic classification. */
export function route(text, { mode = 'auto', history = [] } = {}) {
  const raw = String(text ?? '').trim().slice(0, 500);
  const ex = expand(raw), intent = detectIntent(raw, history), t = raw;
  const flags = [];
  if (ISSUE.test(raw)) flags.push('prompt_injection_pattern');
  let cls;
  if (mode === 'catalog' || intent.type === 'catalog') cls = 'catalog';
  else if (intent.type === 'library_info') cls = 'library_info';
  else if (mode === 'rrl' || RX.rrl.test(t)) cls = 'rrl';
  else if (RX.gap.test(t)) cls = 'gap';
  else if (RX.quotation.test(t)) cls = 'quotation';
  else if (mode === 'visual' || intent.type === 'visual' || intent.secondary.includes('visual')) cls = 'visual';
  else if (mode === 'filipiniana' || (RX.filipiniana.test(t) && (RX.academic.test(t) || intent.type === 'research' || /\b(history|culture|study|studies|research|thesis)\b/i.test(t)))) cls = 'filipiniana';
  else if (mode === 'academic' || mode === 'deep' || RX.academic.test(t) || intent.type === 'research') cls = 'academic';
  else if (RX.curriculum.test(t)) cls = 'curriculum';
  else if (RX.math_science.test(t)) cls = 'math_science';
  else if (intent.type === 'definition' || intent.type === 'factual') cls = 'definition';
  else cls = 'conceptual';
  // Which sources are worth calling. Empty = answer without any external request.
  const P = {
    conceptual: [], definition: ['wikipedia'], curriculum: [], math_science: ['wikipedia'], visual: ['commons'],
    academic: ['openalex', 'crossref', 'europepmc', 'semanticscholar'], deep: ['openalex', 'crossref', 'europepmc', 'semanticscholar', 'doaj', 'pubmed'],
    filipiniana: ['openalex', 'doaj', 'commons'], quotation: ['openalex', 'europepmc'], rrl: ['openalex', 'crossref', 'europepmc', 'doaj'], gap: ['openalex', 'crossref'], catalog: [], library_info: [],
  };
  let sources = [...(P[cls] || [])];
  if (mode === 'deep') sources = P.deep.slice();
  if (cls === 'filipiniana' || /\bphilippin|filipin|pilipin/i.test(raw)) { if (!sources.includes('openalex') && ['academic', 'rrl', 'gap', 'quotation'].includes(cls)) sources.push('openalex'); }
  const needsEvidence = ['academic', 'filipiniana', 'quotation', 'rrl', 'gap'].includes(cls) || mode === 'deep';
  const complex = ['rrl', 'gap', 'quotation'].includes(cls) || mode === 'deep' || ex.terms.length > 9;
  return { class: cls, mode, sources, needsEvidence, usesAI: needsEvidence || ['conceptual', 'math_science', 'curriculum', 'definition'].includes(cls) && !!ex.terms.length, modelTier: complex ? 'strong' : needsEvidence ? 'standard' : 'light', expansion: ex, frame: needsEvidence ? researchFrame(raw) : null, flags, followup: intent.followup };
}

/** Query terms to send to an external provider (original + English translation, expanded abbreviations). */
export const providerQuery = (plan) => plan.expansion.terms.slice(0, 10).join(' ');
