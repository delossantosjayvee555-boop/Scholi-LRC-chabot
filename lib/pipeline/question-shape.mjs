/** Question-shape detection.
 *
 *  `intent` (lib/pipeline/intent.mjs) says WHAT KIND OF SERVICE the learner wants (catalog, library info, research...).
 *  `shape` says WHAT FORM the answer should take (a list, a yes/no verdict, a comparison table, a scenario plan,
 *  a questionnaire, an interview guide...). The two are independent: a "list" can be a catalog request or an
 *  explanation. Pure functions, no network, English / Filipino / Taglish.
 *
 *  The shapes mirror the question types used in surveys, questionnaires and interviews, so Scholi can answer
 *  closed questions (yes/no, true/false, multiple choice, factual), open questions (why/how/opinion), probing
 *  questions (additional details), situational questions (scenario) and requests to BUILD such instruments.
 */
const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export const SHAPES = [
  'instrument',      // "make a questionnaire / interview guide / survey / rubric"
  'multiple_choice', // "Which is a mammal? a) b) c)"
  'true_false',      // "True or false: ..."
  'yes_no',          // "Is / Can / Does / Do / Are ... ?"
  'list',            // "list / enumerate / name the / types of / kinds of / what are the parts of"
  'examples',        // "give examples of / halimbawa"
  'comparison',      // "compare / difference / versus"
  'pros_cons',       // "advantages and disadvantages / pros and cons / benefits and drawbacks"
  'scenario',        // "suppose / what if / situation: ... what should ..."
  'timeline',        // "timeline / chronology / history of / sequence of events"
  'steps',           // "steps / how to / procedure"
  'synthesis',       // "synthesize / literature review / RRL / what does research say"
  'details',         // "tell me more / additional details / elaborate"
  'summary',         // "summarize / in brief"
  'opinion',         // "what do you think / is it better / should we"
  'quantity',        // "how many / how much / what percentage"
  'who', 'when', 'where', 'why', 'how', 'which', 'what', // WH fallbacks
  'definition',
  'statement',       // not a question (topic or command)
];

const COUNT_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20 };
const INSTRUMENT_KIND = [
  [/\b(?:semi[- ]?structured|unstructured|structured|focus group)?\s*interview(?:s)?\s+(?:guide|questions?|protocol|schedule)\b|\binterview\s+questions?\b|\bpanayam\b/i, 'interview'],
  [/\b(?:questionnaire|survey(?: questions?| form| instrument)?|likert|research instrument|talatanungan|survey questions?)\b/i, 'questionnaire'],
  [/\b(?:observation (?:checklist|guide|sheet)|checklist)\b/i, 'checklist'],
  [/\b(?:rubric)\b/i, 'rubric'],
  [/\b(?:quiz|exam|test questions?|assessment questions?|worksheet)\b/i, 'quiz'],
];
const MAKE = /\b(?:make|create|prepare|draft|write|generate|design|build|construct|develop|gawa|gumawa|bumuo|lumikha|give me|sample|example of|provide|need)\b/i;
const INSTRUMENT_NOUN = /\b(?:questionnaire|survey|interview (?:guide|questions?|protocol|schedule)|interview questions?|likert|research instrument|observation (?:checklist|guide)|rubric|talatanungan|panayam)\b/i;

/** Extract the leading count in "list 5 examples of ..." / "five ways". */
export function requestedCount(text) {
  const t = norm(text).toLowerCase();
  const digit = /\b(?:top |at least |about )?(\d{1,2})\s+(?:\w+\s+){0,2}?(?:examples?|types?|kinds?|ways|reasons?|steps?|causes?|effects?|items?|questions?|advantages?|disadvantages?|benefits?|parts?|characteristics?|factors?|tips|strategies|books?|sources?|studies)\b/.exec(t)
    || /\b(?:list|name|enumerate|give|enumerahin|magbigay ng)\s+(?:me\s+)?(?:the\s+|some\s+)?(?:top\s+)?(\d{1,2})\b/.exec(t);
  if (digit) return Math.min(20, Number(digit[1]));
  const word = new RegExp('\\b(' + Object.keys(COUNT_WORDS).join('|') + ')\\s+(?:\\w+\\s+){0,2}?(?:examples?|types?|kinds?|ways|reasons?|steps?|causes?|effects?|items?|questions?|advantages?|disadvantages?|benefits?|parts?|characteristics?|factors?|tips|strategies|books?|sources?|studies)\\b').exec(t);
  return word ? COUNT_WORDS[word[1]] : 0;
}

/** What else the learner asked for, regardless of the main shape. */
export function wants(text) {
  const t = norm(text);
  return {
    table: /\b(?:table|tabular|matrix|talahanayan)\b/i.test(t),
    list: /\b(?:list|bullet(?:s| points)?|enumerate|listahan)\b/i.test(t),
    examples: /\b(?:examples?|halimbawa|instances?|illustrations?|case studies)\b/i.test(t),
    rrl: /\b(?:rrl|related (?:literature|studies)|review of related|literature(?: review)?|supporting (?:studies|research|evidence|literature)|(?:peer[- ]reviewed|scholarly|academic|research) (?:studies|articles|papers|sources|evidence)|studies|research (?:says|shows|suggests|evidence)|backed by research|evidence[- ]based|citations?|references|sanggunian|pag-aaral)\b/i.test(t),
    synthesis: /\b(?:synthesi[sz]e|synthesis|integrate (?:the )?(?:literature|findings)|consolidate|pull together|big picture|common themes|themes across)\b/i.test(t),
    details: /\b(?:more details?|additional details?|further details?|more information|extra information|in more detail|in detail|detailed|elaborate|expand|dig deeper|deeper|go deeper|tell me more|more about|magdagdag|dagdagan|karagdagang)\b/i.test(t),
    diagram: /\b(?:diagram|chart|concept map|mind map|flowchart|infographic|illustration|drawing|picture|image)\b/i.test(t),
    simple: /\b(?:simple|simpler|simply|eli5|in simple (?:words|terms)|easy words|brief(?:ly)?|short|madali|simpleng)\b/i.test(t),
    filipinoContext: /\b(?:philippines?|philippine|filipino|filipiniana|pilipinas|pinoy|local)\b/i.test(t),
  };
}

/** Strip request scaffolding so retrieval receives the subject, not the form of the answer. */
export function subjectOf(text) {
  let s = norm(text).replace(/[?!.]+$/g, '');
  const rules = [
    /^(?:please\s+)?(?:can|could|would) you\s+/i,
    /^(?:please\s+)?(?:i (?:want|need|would like) (?:you )?to|help me (?:to )?)\s*/i,
    /^(?:true or false|tama o mali|mali o tama)\s*[:,-]?\s*/i,
    /^(?:multiple choice|mcq)\s*[:,-]?\s*/i,
    /^(?:situation|scenario|case)\s*[:,-]\s*/i,
    /^(?:open[- ]ended|opinion)\s*[:,-]\s*/i,
    /^(?:list|enumerate|name|give|show|provide|tell|identify|describe|explain|discuss|summari[sz]e|synthesi[sz]e|compare|define|outline|narrate|elaborate (?:on)?|expand (?:on)?|magbigay ng|ibigay ang|ipaliwanag ang|ano ang|bakit|paano)\s+(?:me\s+)?(?:(?:the|a|an|some|all|top|any)\s+)?(?:\d{1,2}\s+|(?:two|three|four|five|six|seven|eight|nine|ten)\s+)?/i,
    /^(?:what|who|which|where|when|why|how)\s+(?:is|are|was|were|do|does|did|can|could|would|should|has|have|will|many|much)?\s*(?:the\s+)?/i,
    /^(?:is|are|was|were|do|does|did|can|could|would|should|will|has|have)\s+(?:there\s+)?(?:a|an|the)?\s*/i,
    /^(?:the\s+)?(?:types?|kinds?|examples?|parts?|steps?|stages?|causes?|effects?|advantages?|disadvantages?|benefits?|characteristics|features|principles|elements|components|importance|uses?|ways|reasons|factors|timeline|history|pros|cons)\s+(?:and\s+(?:cons|disadvantages|drawbacks|examples?)\s+)?(?:of|for|in|on|about)\s+/i,
    /^(?:more|further|additional|extra)\s+(?:details?\s+|information\s+|info\s+)?(?:about|on|regarding|of)\s+(?:the\s+)?/i,
    /^(?:the\s+)?(?:related\s+)?(?:literature|studies|research|rrl|synthesis|review of related literature|literature review)\s+(?:of|on|about|regarding|for|in)\s+(?:the\s+)?/i,
    /^(?:the\s+)?(?:pros and cons|advantages and disadvantages|benefits and drawbacks|strengths and weaknesses)\s+(?:of|for|in|on)\s+/i,
  ];
  for (let i = 0; i < 3; i++) for (const r of rules) s = s.replace(r, '');
  s = s.replace(/\s+(?:with|and|plus|including|include)\s+(?:(?:a|some|the|relevant|supporting|scholarly|academic|credible|open[- ]access|related|brief|short)\s+)*(?:rrl|synthesis|evidence|references|sources|citations|literature(?: review)?|related (?:studies|literature)|research(?: studies| papers| articles)?|studies|examples?|table|diagram|details?|additional details?)(?:\s*(?:,|and|&)\s*(?:a\s+)?(?:rrl|synthesis|evidence|references|sources|citations|literature|studies|examples?|table|diagram|details?))*\s*$/i, '');
  s = s.replace(/[,;]\s*(?:with|and|please|support(?:ed)?|backed)\b.*$/i, '');
  s = s.replace(/\.\s*(?:support|back|cite|include)\b.*$/i, '');
  return norm(s).slice(0, 200);
}

/** Detect the answer shape. Returns {shape, secondary[], wants, count, instrument, subject, wh}. */
export function detectShape(text, history = []) {
  const t = norm(text);
  const w = wants(t);
  const count = requestedCount(t);
  const subject = subjectOf(t);
  const hasHistory = history.some((m) => m.role === 'user');
  const secondary = [];
  let shape = 'statement';
  let instrument = null;
  const wh = (/^(?:what|ano|anong)\b/i.test(t) ? 'what' : /^(?:who|sino)\b/i.test(t) ? 'who' : /^(?:when|kailan)\b/i.test(t) ? 'when' : /^(?:where|saan)\b/i.test(t) ? 'where' : /^(?:why|bakit)\b/i.test(t) ? 'why' : /^(?:how|paano)\b/i.test(t) ? 'how' : /^(?:which|alin)\b/i.test(t) ? 'which' : '');

  const instrumentKind = INSTRUMENT_KIND.find(([re]) => re.test(t))?.[1];
  const buildsInstrument = instrumentKind && INSTRUMENT_NOUN.test(t) && (MAKE.test(t) || /^(?:sample|example)\b/i.test(t) || /\b(?:for|about|on|tungkol sa)\b/i.test(t) && !/^(?:what|why|how|explain|define|describe|compare|difference|types?|kinds?|list)\b/i.test(t));
  if (buildsInstrument && !/^(?:what|who|why|how|explain|define|describe|compare|difference|are|is|which)\b/i.test(t)) {
    shape = 'instrument';
    instrument = instrumentKind;
  } else if (/\b(?:a\)|\(a\)|a\.)\s*\S+.*\b(?:b\)|\(b\)|b\.)\s*\S+/i.test(t) || /^multiple choice\b/i.test(t)) shape = 'multiple_choice';
  else if (/^(?:true or false|tama o mali|mali o tama|true\/false|t\/f)\b/i.test(t) || /\b(?:true or false|tama o mali)\??$/i.test(t)) shape = 'true_false';
  else if (/\b(?:pros and cons|advantages and disadvantages|benefits and drawbacks|strengths and weaknesses|merits and demerits|positive and negative effects|pros\/cons|good and bad|kalamangan at kahinaan|bentahe at disbentahe)\b/i.test(t)) shape = 'pros_cons';
  else if (/\b(?:compare|comparison|contrast|differences? between|difference of|versus|vs\.?|similarit(?:y|ies) (?:and|between)|how (?:is|are|does|do) .{2,60}\b(?:differ|different from|similar to)\b|better,? .{2,40}\bor\b|pagkakaiba|pagkakatulad|ihambing|paghahambing)\b/i.test(t)) shape = 'comparison';
  else if (/^(?:suppose|imagine|what if|what would happen|what will happen if|situation|scenario|case|let'?s say|assume|paano kung|kung ikaw)\b/i.test(t) || /\b(?:what should (?:the |a |an |i |we |you )?(?:\w+ )?(?:do|be done)|what (?:can|could|would|do) (?:the |a |an |i |we |you )?(?:\w+ )?(?:do|should)|how (?:should|can|could) (?:the |a |an |i |we |you )?(?:\w+ )?(?:handle|deal with|respond|react|address|manage|solve))\b/i.test(t) && /\b(?:if|when|suppose|situation|scenario|student|teacher|librarian|patron|parent|child|class|bully|bullied|damaged|lost|late|complain)\b/i.test(t)) shape = 'scenario';
  else if (/\b(?:timeline|chronolog\w*|sequence of events|history of|evolution of|key events|kasaysayan ng|pagkakasunod-sunod|time line)\b/i.test(t)) shape = 'timeline';
  else if (!/^(?:what is|what are|define|meaning of|explain what)\s+(?:an?\s+|the\s+)?(?:rrl|literature review|related literature|synthesis|research gap)\b/i.test(t) && (/^(?:please\s+)?(?:(?:can|could) you\s+)?(?:(?:write|give|provide|prepare|make|draft|find|show|search|do)\s+(?:me\s+)?(?:an?\s+|the\s+|some\s+)?(?:brief\s+|short\s+)?)?(?:synthesi[sz]e|synthesis|literature review|review of related literature|rrl|related (?:literature|studies)|what does (?:the )?research (?:say|show|suggest)|what do (?:studies|researchers|scholars) (?:say|show|find)|state of the (?:art|research)|research gap)\b/i.test(t) || /\b(?:synthesi[sz]e (?:the )?(?:literature|studies|findings|research)|literature review (?:on|of|about)|review of related literature (?:on|of|about)|what does (?:the )?research (?:say|show|suggest))\b/i.test(t))) shape = 'synthesis';
  else if (/^(?:list|enumerate|name|identify|outline|itemi[sz]e|magbigay ng(?!\s+(?:ng\s+)?(?:mga\s+)?halimbawa)|enumerahin|ilista)\b/i.test(t) || (/^(?:what|which|ano)\s+(?:are|is|were)\s+(?:the|ang mga)\s+(?!steps?\b|differences?\b|similarit)\S/i.test(t) && !/\b(?:meaning|definition)\b/i.test(t)) || (/\blist\b/i.test(t) && !/\b(?:reading|wish|check|mailing|waiting|price|booklist)\s*list\b/i.test(t) && t.split(' ').length <= 12) || /\b(?:list (?:of|down|the|all|\d+)|enumerate|listahan ng)\b/i.test(t) || /^(?:what|which|ano(?:ng)?)\s+(?:are|is|were)\s+(?:the\s+)?(?:\d+\s+|(?:two|three|four|five|six|seven|eight|nine|ten)\s+)?(?:(?:main|major|key|common|different|various|basic|primary|important|best|top|possible|typical)\s+)*(?:types?|kinds?|categories|classes|classifications?|parts?|stages?|phases?|levels?|forms?|branches|characteristics|features|elements|components|principles|causes?|effects?|reasons?|functions?|uses?|examples?|ways|methods?|techniques|strategies|factors|sources|ingredients|sampling techniques|continents|planets|oceans|layers|organs|systems|signs|symptoms|rules|laws)\b/i.test(t) || /^(?:types?|kinds?|parts?|stages?|categories|classification) of\b/i.test(t) || /\b(?:types|kinds|categories|classifications?) of\b/i.test(t) && /\b(?:list|enumerate|name|what are|ano ang)\b/i.test(t)) shape = 'list';
  else if (/\b(?:examples?|instances?|samples? of|halimbawa|illustrations? of|case studies?)\b/i.test(t) && (/^(?:give|show|provide|list|what are|what's|can you give|magbigay|ano ang mga|examples?|any)/i.test(t) || /\bexamples?\s*[?.!]*$/i.test(t) && t.split(' ').length <= 8 || /^(?:what are|give me)\s+(?:some\s+)?(?:common\s+)?examples/i.test(t))) shape = 'examples';
  else if (/^(?:how (?:to|do i|can i|do you|should i|could i|can you)|steps? (?:to|in|of|for)|paano (?:ako|mag|gumawa|i-)|what (?:are|is) the steps?)/i.test(t) || /\b(?:steps? (?:in|to|of|for)|procedure (?:for|of|to)|step[- ]by[- ]step|process of|hakbang)\b/i.test(t)) shape = 'steps';
  else if (/^(?:summari[sz]e|sum up|give (?:me )?(?:a )?(?:summary|overview|gist)|in (?:brief|short|summary)|brief(?:ly)? (?:explain|describe)|buod|lagumin)\b/i.test(t)) shape = 'summary';
  else if (/^(?:tell me more|more(?: details?| info(?:rmation)?)?|go deeper|dig deeper|additional details?|further details?|can you elaborate|continue|magdagdag|dagdagan)\b/i.test(t) || (hasHistory && /^(?:elaborate|expand|more about|tell me more about)\b/i.test(t) && subjectOf(t).split(' ').length <= 1) || (hasHistory && w.details && t.split(' ').length <= 9)) shape = 'details';
  else if (/^(?:elaborate|expand)\s+(?:on|upon)\b/i.test(t)) shape = 'what';
  else if (/\b(?:what do you think|your (?:opinion|view|thoughts)|do you (?:think|believe|agree)|should (?:we|schools?|students?|teachers?|i)\b|is it (?:good|bad|better|worth|right|wrong|ethical|fair)|sa palagay mo|ano sa tingin mo)\b/i.test(t) || /^open[- ]ended\b/i.test(t)) shape = 'opinion';
  else if (/^(?:how (?:many|much|long|far|old|tall|big|often)|what (?:percent(?:age)?|proportion|number|amount|is the (?:total )?(?:number|population|height|length|distance|speed|age))|ilan|magkano|gaano)\b/i.test(t)) shape = 'quantity';
  else if (/^(?:is|are|was|were|do|does|did|can|could|would|should|will|has|have|am|isn'?t|aren'?t|doesn'?t|don'?t|can'?t|may|might|totoo ba|tama ba|posible ba|pwede ba|puwede ba|mayroon ba|may )\b/i.test(t) && /\?\s*$|^(?:is|are|do|does|can|totoo ba|tama ba|may)\b/i.test(t)) shape = 'yes_no';
  else if (/^(?:what is|what are|what'?s|what was|define|meaning of|ano ang|ano po ang|what do you mean by|explain what)\b/i.test(t)) shape = 'definition';
  else if (/^(?:which|alin)\b/i.test(t)) shape = 'which';
  else if (/^(?:who|sino)\b/i.test(t)) shape = 'who';
  else if (/^(?:when|kailan)\b/i.test(t)) shape = 'when';
  else if (/^(?:where|saan)\b/i.test(t)) shape = 'where';
  else if (/^(?:why|bakit)\b/i.test(t)) shape = 'why';
  else if (/^(?:how|paano)\b/i.test(t)) shape = 'how';
  else if (/^what\b/i.test(t)) shape = 'what';
  else if (/^(?:explain|describe|discuss|narrate|ipaliwanag|ilarawan)\b/i.test(t)) shape = w.examples ? 'examples' : 'what';

  // Secondary forms requested alongside the main shape.
  if (shape !== 'comparison' && /\b(?:compare|difference|versus|vs\.?)\b/i.test(t)) secondary.push('comparison');
  if (shape !== 'examples' && w.examples) secondary.push('examples');
  if (shape !== 'synthesis' && (w.rrl || w.synthesis)) secondary.push('synthesis');
  if (shape !== 'details' && w.details) secondary.push('details');
  if (shape !== 'list' && w.list) secondary.push('list');
  if (shape !== 'pros_cons' && /\b(?:pros|cons|advantages|disadvantages|benefits|drawbacks)\b/i.test(t)) secondary.push('pros_cons');
  if (w.table) secondary.push('table');
  return { shape, secondary: [...new Set(secondary)], wants: w, count, instrument, subject, wh };
}

/** Shapes that benefit from structured composition rather than a plain definition. */
export const STRUCTURED_SHAPES = new Set(['list', 'examples', 'comparison', 'pros_cons', 'scenario', 'timeline', 'steps', 'synthesis', 'details', 'yes_no', 'true_false', 'multiple_choice', 'summary', 'opinion', 'instrument']);

/** Instruction text appended to a model prompt so the form of the answer matches the question. */
export function shapeInstruction(info) {
  const n = info.count ? ' Provide exactly ' + info.count + ' items.' : '';
  const secondary = new Set(info.secondary || []);
  const bits = [];
  switch (info.shape) {
    case 'list': bits.push('The learner wants a LIST. Open with one sentence, then a numbered list; one short line of explanation per item.' + n); break;
    case 'examples': bits.push('The learner wants EXAMPLES. Open with a one-sentence definition, then concrete, varied examples each with one line saying why it fits.' + n); break;
    case 'comparison': bits.push('The learner wants a COMPARISON. Give a Markdown table (Feature | A | B) followed by 2-3 sentences on the key difference and when each applies.'); break;
    case 'pros_cons': bits.push('The learner wants PROS AND CONS. Give two clearly separated lists (Advantages, Disadvantages), then a balanced one-sentence conclusion. Do not take a side on contested questions.'); break;
    case 'scenario': bits.push('The learner described a SITUATION. Give a short, practical, step-by-step course of action, name what to avoid, and say when to involve a supervisor, parent, counselor or other responsible adult.'); break;
    case 'timeline': bits.push('The learner wants a TIMELINE. Give dated entries in chronological order (Year - event). Say plainly when a date is uncertain.'); break;
    case 'steps': bits.push('The learner wants STEPS. Give numbered steps in order, each one action, then one common mistake to avoid.'); break;
    case 'yes_no': bits.push('This is a YES/NO question. Begin with "Yes", "No", or "It depends", then give the reason in 2-3 sentences and one important exception or caveat.'); break;
    case 'true_false': bits.push('This is a TRUE/FALSE item. Begin with "True" or "False", then explain why in 2-3 sentences and correct any misconception.'); break;
    case 'multiple_choice': bits.push('This is a MULTIPLE-CHOICE item. State the correct option letter first, explain why it is correct, then briefly say why each other option is wrong.'); break;
    case 'summary': bits.push('The learner wants a SUMMARY. Give a 3-5 sentence summary followed by 3-5 bullet key points.'); break;
    case 'details': bits.push('The learner wants ADDITIONAL DETAILS on the earlier topic. Do not repeat the earlier answer; add new information: mechanisms, background, applications, limits, common misconceptions.'); break;
    case 'opinion': bits.push('This is an OPEN-ENDED / opinion question. Present the main viewpoints fairly, give the strongest reason for each, and make clear that reasonable people disagree. Do not state a personal verdict on contested political or moral questions.'); break;
    case 'quantity': bits.push('The learner wants a NUMBER. Give the figure first with its unit, say how it varies, and never invent precise statistics you are not sure of.'); break;
    case 'synthesis': bits.push('The learner wants a SYNTHESIS of what is known. Group points by theme, note where sources agree and differ, and note limits of the evidence.'); break;
    default: break;
  }
  if (secondary.has('table') && info.shape !== 'comparison') bits.push('Include a Markdown table where it helps.');
  if (secondary.has('examples') && info.shape !== 'examples') bits.push('Include 2-3 concrete examples.');
  if (secondary.has('details') && info.shape !== 'details') bits.push('Add a short section of additional details.');
  return bits.join(' ');
}
