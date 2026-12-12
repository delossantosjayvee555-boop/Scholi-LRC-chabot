import {contextualFollowUp} from './followup-context.mjs';
/** ScholiNexus unified pipeline - steps 1-3: understand the question, resolve follow-ups, decide whether a visual helps. Pure functions, no network. */
import {curriculumTopic} from './curriculum.mjs';
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export const INTENTS = ['definition', 'explanation', 'comparison', 'procedure', 'research', 'citation', 'visual', 'followup', 'factual', 'catalog', 'library_info'];

const FOLLOW = /^(and |so |then |ok(ay)? |but )?(explain|elaborate|tell me more|more|can you|could you|give me|show me|what about|how about|why|how|what'?s? (is |are )?(the )?(difference|its|their)|what are (its|their)|simpler|simplify|in simpler|example|references?|sources?|cite)\b/i;
const ANAPHORA = /\b(that|this|it|its|they|them|their|these|those|the two|both|the former|the latter|same)\b/i;
const VISUAL_WORDS = /\b(diagrams?|draw|drawing|pictures?|images?|illustrat\w*|chart|map|infographic|visual\w*|show me|labell?ed|photos?|photographs?|figure)\b/i;
const REF_WORDS = /\b(references?|cite|citation|apa|sources?)\b/i;
const CATALOG = /\b(do you have|is there a book|looking for (a )?book|find (me )?(a |some )?books?|search (the )?catalog|books? (about|on)|available|borrow|call number|accession|author of|isbn)\b/i;
const LIB_INFO = /\b(library hours|(?:what time|when) (?:is|does|will|can) (?:the |your |our |gs )?library (?:be )?(?:open|close|shut)|(?:what time|when) (?:do|will) you (?:open|close)|(?:library|reading room) (?:opening|closing) time|library (policies|services|rules|location|email|contact)|opening hours|open on|closed|where is the (gs )?library|contact the librarian|library rules?|how many books can)\b/i;

/** Detect what the learner is asking for. Returns { type, secondary[], followup } */
export function detectIntent(text, history = []) {
  const t = norm(text);
  const secondary = [];
  const followup = isFollowUp(t, history);
  let type = 'explanation';
  if (LIB_INFO.test(t)) type = 'library_info';
  else if (CATALOG.test(t) && !/\b(?:do you have (?:any |some |a )?(?:tips|advice|ideas|suggestions|examples?|time|feelings|opinions?|recommendations for improving)|borrow(?:ed|ing)? (?:money|cash|pesos|dollars|₱?\d+ (?:pesos|dollars)))\b/i.test(t) && (!/\b(?:available|author of)\b/i.test(t) || /\b(?:book|catalog|library|borrow|copy|copies|isbn|call number)\b/i.test(t))) type = 'catalog';
  else if (REF_WORDS.test(t) && t.split(' ').length <= 8 && !/^(what is|what are|what'?s|define|difference)\b/i.test(t)) type = 'citation';
  else if (/\b(difference|differences|compare|versus|vs\.?|similarit\w+|contrast|pagkakaiba|pagkakatulad|ihambing)\b/i.test(t)) type = 'comparison';
  else if (/\b(how (do|to|can)|steps?|procedure|process of|tutorial)\b/i.test(t)) type = 'procedure';
  else if (/\b(research|literature|related studies|rrl|journal|scholarly|peer[- ]reviewed|thesis)\b/i.test(t)) type = 'research';
  else if (/^(what is|what are|what'?s|define|meaning of|ano ang)\b/i.test(t) && t.split(' ').length <= 8) type = 'definition';
  else if (/^(who|when|where|which|how many|how much)\b/i.test(t) && t.split(' ').length <= 10) type = 'factual';
  if (VISUAL_WORDS.test(t)) { if (type === 'explanation') type = 'visual'; else secondary.push('visual'); }
  if (REF_WORDS.test(t) && type !== 'citation') secondary.push('citation');
  if (followup && type === 'explanation') type = 'followup';
  return { type, secondary, followup };
}

/** A follow-up is short, starts like one, or leans on a pronoun, and there is something earlier to refer to. */
export function isFollowUp(text, history = []) {
  const t = norm(text);
  if (!t || !history.some((m) => m.role === 'user')) return false;
  // A question explicitly naming a new curriculum topic must stand on its own,
  // even if it also asks for an example, diagram, or further explanation.
  if (/^(?:now (?:let.?s|tell|explain)|new topic|change (?:the )?topic|instead,? (?:tell|explain)|pag-usapan naman|ibang paksa)\b/i.test(t)) return false;
  if (curriculumTopic(t)||VISUAL_TOPICS.some(topic => topic.re.test(t))) return false;
  if(contextualFollowUp(t))return true;
  if(/^(?:what|how) about\s+(?!(?:it|this|that|them|the same|its|their)\b)\S/i.test(t))return false;
  // An explicit named topic wins over pronouns in later clauses. E.g. "Explain
  // the greenhouse effect, why it matters, and show a diagram" is a new topic,
  // not a follow-up about the previous biology lesson.
  if (/^(?:explain|describe|define|tell me about|what (?:is|are)|how does)\s+(?!(?:that|this|it|its|they|them|their|these|those|the (?:difference|same|two|former|latter)|more|further|in simpler)\b)\S/i.test(t)) return false;

  if (/^(?:paki(?:paliwanag|linaw)|(?:maaari|pwede|puwede) (?:mo|bang)|ano ang (?:ibig sabihin nito|halimbawa nito)|bakit (?:ito|iyon|ganito)|paano (?:ito|iyon)|may halimbawa|mas simple|sa madaling salita|mga sanggunian)\b/i.test(t) && (/\b(?:ito|iyon|nito|niyon|iyan|pa|simple|halimbawa|sanggunian)\b/i.test(t))) return true;
  const words = t.split(' ').length;
  if (words <= 12 && FOLLOW.test(t) && (ANAPHORA.test(t) || words <= 5 || /\b(example|simpler|further|more|references?|diagram|difference)\b/i.test(t))) return true;
  return words <= 7 && ANAPHORA.test(t);
}

const lastUserTopic = (history, current) => {
  const prior = history.filter((m) => m.role === 'user').map((m) => norm(m.content)).filter((c) => c && c !== norm(current));
  for (let i = prior.length - 1; i >= 0; i--) if (!isFollowUp(prior[i], prior.slice(0,i).map(content=>({role:'user',content})))) return prior[i];
  return prior.at(-1) || '';
};

/** Rewrite a follow-up into a standalone question so retrieval and image search know the topic. */
export function resolveFollowUp(text, history = []) {
  const t = norm(text);
  if (!isFollowUp(t, history)) return { text: t, resolved: false, topic: '' };
  const topic = lastUserTopic(history, t);
  if (!topic) return { text: t, resolved: false, topic: '' };
  const cleanTopic = topic.replace(/[?!.]+$/, '');
  return { text: `${t.replace(/[?!.]+$/, '')} (about: ${cleanTopic})`, resolved: true, topic: cleanTopic };
}

/** Choose answer depth from the question, so short questions stay short. */
export function depthFor(text, intent) {
  const words = norm(text).split(' ').length;
  if (/\b(simple|simpler|short|brief|in one sentence|eli5|grade \d)\b/i.test(text)) return 'simple';
  if (intent.type === 'definition' || intent.type === 'factual') return 'moderate';
  if (intent.type === 'research' || intent.type === 'citation') return 'research';
  if (intent.type === 'comparison' || intent.type === 'procedure' || intent.type === 'explanation' || words > 14) return 'moderate';
  return 'moderate';
}

/**
 * Topics where a picture teaches better than words. `generated` means open-access repositories rarely hold a good
 * diagram, so an original labelled diagram is offered instead of searching.
 */
export const VISUAL_TOPICS = [
  { id: 'greenhouse-effect', re: /greenhouse effect|greenhouse gases/i, q: ['greenhouse effect diagram', 'greenhouse effect Earth atmosphere'], subject: 'Earth science' },
  { id: 'cell-division', re: /\bmitosis\b|\bmeiosis\b|cell division/i, q: ['mitosis meiosis cell division diagram'], subject: 'Biology' },
  { id: 'food-chain', re: /food chains?|food webs?/i, q: ['food chain diagram'], subject: 'Science' },
  { id: 'water-cycle', re: /water cycle|hydrologic/i, q: ['water cycle diagram', 'hydrologic cycle'], subject: 'Science' },
  { id: 'photosynthesis', re: /photosynthes/i, q: ['photosynthesis diagram', 'photosynthesis chloroplast'], subject: 'Science' },
  { id: 'plant-cell', re: /plant cell/i, q: ['plant cell diagram', 'plant cell structure'], subject: 'Science' },
  { id: 'cell', re: /\b(animal cell|cell structure|parts of (a|the) cell|mitochondri)/i, q: ['cell diagram organelles'], subject: 'Science' },
  { id: 'solar-system', re: /solar system|planets?\b|the sun and the planets/i, q: ['solar system planets', 'solar system'], subject: 'Astronomy', provider: 'nasa' },
  { id: 'moon-phases', re: /phases of the moon|moon phases|lunar phases/i, q: ['moon phases'], subject: 'Astronomy', provider: 'nasa' },
  { id: 'human-evolution', re: /human evolution|hominin|hominid|australopithec|homo (erectus|sapiens|habilis)/i, q: ['human evolution hominin skulls', 'hominin family tree'], subject: 'Biology' },
  { id: 'human-body', re: /\b(human )?(heart|lungs?|digestive system|circulatory|respiratory system|skeleton|anatomy|brain)\b/i, q: ['human anatomy diagram'], subject: 'Biology' },
  { id: 'computer-parts', re: /parts of (a |the )?computer|computer hardware|motherboard|\bcpu\b/i, q: ['computer hardware parts', 'personal computer components'], subject: 'ICT' },
  { id: 'fractions', re: /\bfractions?\b/i, q: ['fractions diagram', 'fraction circle pie'], subject: 'Mathematics' },
  { id: 'philippine-revolution', re: /philippine revolution|katipunan|rizal|bonifacio|cry of (pugad lawin|balintawak)|spanish colonial/i, q: ['Philippine Revolution 1896', 'Katipunan'], subject: 'History', provider: 'history' },
  { id: 'map', re: /\b(map of|where is .* located|geography of|regions? of the philippines)\b/i, q: ['map'], subject: 'Geography' },
  { id: 'dewey', re: /dewey|\bddc\b|decimal classification/i, q: ['Dewey Decimal Classification'], subject: 'Library science', generated: true },
  { id: 'info-retrieval', re: /information retrieval|search process|boolean (search|operators)/i, q: ['information retrieval process'], subject: 'Library science', generated: true },
  { id: 'indexing', re: /\bindexing\b.*\babstract|\babstracting\b|indexing and abstracting/i, q: ['indexing abstracting'], subject: 'Library science', generated: true },
  { id: 'catalog-cataloging', re: /cataloging|catalogu?ing|\bmarc\b|call number/i, q: ['library catalog card'], subject: 'Library science', generated: true },
];

const SKIP_VISUAL = ['library_info', 'catalog', 'citation'];

/** Decide whether to show a visual, and what to look for. */
export function planVisual(text, history = [], intent = detectIntent(text, history)) {
  if (/^(?:quiz me|test me|practice|(?:give me|make|create) (?:a |an )?(?:quiz|practice questions)|(?:a )?(?:quiz|practice questions))\b/i.test(text))return {needed:false,reason:'practice'};
  if (SKIP_VISUAL.includes(intent.type) && !VISUAL_WORDS.test(text)) return { needed: false, reason: 'not-visual-question' };
  const resolved = resolveFollowUp(text, history);
  const haystack = `${resolved.text}`;
  const explicit = VISUAL_WORDS.test(text);
  const topic = VISUAL_TOPICS.find((t) => t.re.test(haystack));
  if (!topic) {
    const subject=norm(resolved.topic||text).replace(/^(?:please )?(?:show me|give me|draw|create|provide|find)\s+/i,'').replace(/\b(?:a|an|the)\s+(?:diagram|picture|image|illustration|photo)\s+(?:of|for)\s+/i,'').replace(/^(?:explain|describe|define|what (?:is|are)|tell me about)\s+/i,'').replace(/[,;]\s*(?:why|how|with|and)\b.*$/i,'').replace(/\s+and\s+(?:show|draw|give|provide|explain)\b.*$/i,'').replace(/[?!.]+$/,'').slice(0,140);
    if(explicit && /\b(?:diagrams?|pictures?|images?|illustrat\w*|photos?|photographs?|maps?)\b/i.test(text) && subject.length>3 && !SKIP_VISUAL.includes(intent.type))return {needed:true,explicit:true,topicId:'general',subject:'General knowledge',queries:[subject],provider:'general',preferGenerated:false,label:subject};
    return {needed:false,reason:'no-visual-topic'};
  }
  // A bare definition of an abstract library term does not need a picture unless asked.
  if (!explicit && topic.generated && !['explanation', 'procedure', 'followup'].includes(intent.type) ) return { needed: false, reason: 'text-is-enough' };
  return {
    needed: true,
    explicit,
    topicId: topic.id,
    subject: topic.subject,
    queries: topic.q,
    provider: topic.provider || 'general',
    preferGenerated: !!topic.generated,
    label: topic.q[0],
  };
}
