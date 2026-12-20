// Route factual study prompts by purpose, independent of the subject or grade.
// Existing source verification and APA formatting stay in the answer pipeline.
const studyIntents = new Set(['definition','explanation','comparison','factual','procedure']);
const personal = /\b(?:i|me|my|mine|our|we|you|your|advice|tips|personal|ako|ko|akin|aking|namin|amin|password|student id)\b|@|https?:|\d{7,}/i;
const creative = /^(?:please )?(?:write|compose|invent|draft|imagine|roleplay|translate|rewrite|proofread|edit|create a (?:story|poem|song))\b/i;

export function academicEvidence(p, situational) {
  if (!studyIntents.has(p.intent.type) || situational || p.resolved.resolved) return false;
  const text = p.topicText.replace(/^(?:please )?(?:(?:can|could|would) you )?(tell|teach|show|give) me\b/i,'$1');
  if (personal.test(text) || creative.test(text)) return false;
  return /^(?:please\s+)?(?:what|why|how|when|who|which|where|does|do|is|are|can|explain|describe|define|identify|compare|contrast|differentiate|distinguish|discuss|analy[sz]e|evaluate|assess|summari[sz]e|outline|list|enumerate|name|illustrate|demonstrate|derive|calculate|interpret|examine|critique|trace|give|show|tell|teach|meaning of|difference between|ano|bakit|paano|sino|saan|kailan|ihambing|ilarawan|talakayin|ipaliwanag)\b/i.test(text)
    || (p.learning.level !== 'standard' && /^[\p{L} -]{3,100}[?.!]?$/u.test(text));
}

// Remove only explicit audience qualifiers. A subject such as "high school
// graduation rates" must still reach the search engine unchanged.
export function withoutAudience(text) {
  return text.replace(/\s+(?:for|at)\s+(?:a |an |the )?(?:(?:elementary|grade|middle|(?:junior |senior )?high) school|undergraduates?|college|faculty|teachers?|master[’']?s|doctoral|post[- ]?grad(?:uate)?|ph\.?d\.?)(?:[- ]level)?(?: students?| learners?)?(?=\s*[?.!]*$)/i,'').trim();
}

// Bibliographic metadata for the existing tutor's exact lesson matches.
// Never infer citations from arbitrary further-reading or discovery results.
const noteSources = new Map([
  ['Purring and communication',['(Library of Congress, n.d.)','Library of Congress. (n.d.). Why and how do cats purr?', 'https://www.loc.gov/everyday-mysteries/categories/zoology/item/why-and-how-do-cats-purr/']],
  ['Lift and flight',['(NASA Glenn Research Center, 2022)','NASA Glenn Research Center. (2022, July 21). What is lift?']],
  ['Heat transfer and thermal conductivity',['(Ling et al., 2016)','Ling, S. J., Moebs, W., & Sanny, J. (2016). University physics volume 2. OpenStax.']],
  ['Why is the sky blue?',['(NASA, 2026)','NASA. (2026, December 3). Why is the sky blue? NASA Space Place.']],
  ['Irony',['(Britannica Editors, 2026)','Britannica Editors. (2026, December 6). Irony. In Encyclopaedia Britannica.']],
  ['Philippine Revolution',['(Britannica Editors, 2026)','Britannica Editors. (2026, December 6). Philippine Revolution. In Encyclopaedia Britannica.']],
  ['Opportunity cost',['(Montevirgen, 2026)','Montevirgen, K. (2026, November 14). Opportunity cost. Britannica Money.']]
]);

export function noteReference(title, link) {
  const entry = noteSources.get(title);
  if (!entry) return null;
  const [intext, citation, url=link] = entry;
  return {id:'TUTOR',kind:'educational',intext,text:citation+' '+url,url};
}
