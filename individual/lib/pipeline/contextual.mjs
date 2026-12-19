// Interpret paired questions as explanations even when "what are" triggers list formatting.
export function pairedTopic(question) {
  return String(question).match(/\b(?:causes?\s+(?:and|&)\s+(?:effects?|impacts?|consequences?)\s+of|sanhi at (?:bunga|epekto) ng)\s+(.+?)[?!.]*$/i)?.[1]?.trim();
}

const guidance = {
  primary:'Use familiar words and one short, observable example a child can picture.',
  intermediate:'Define unfamiliar words and connect a simple sequence of events to an everyday example.',
  'junior-high':'Explain the mechanism step by step and use an example to address a likely misconception.',
  'senior-high':'Explain the mechanism, connect to a real application and interpret a relevant observation.',
  undergraduate:'Connect the underlying theory to a concrete case and discuss assumptions.',
  faculty:'Connect disciplinary evidence to a teachable example and a question for checking understanding.',
  masters:'Synthesize findings across sources. Explain methods, limitations and whether the findings transfer.',
  doctoral:'Contrast evidence and competing explanations, discuss causal inference, uncertainty and open questions.'
};

export function explanationGuide(p,paired) {
  const brief=/\b(?:short|brief(?:ly)?|one sentence|in a sentence|just the answer)\b/i.test(p.text);
  const detail=guidance[p.learning.level] || 'Explain the mechanism in accessible language with a concrete example.';
  return [
    detail,
    brief?'Prioritize the requested brevity.': 'Connect the main idea to how it works, why it matters and an example. Finish with a supported takeaway when useful.',
    paired?'Answer BOTH parts. Introduce the topic, use section "cause" for drivers, "mechanism" for how they act and "effect" for consequences. Explain supported links rather than listing labels. Consider environmental, economic, social and health outcomes only where relevant.':'',
    'Use a Philippine example if relevant and supported by the passages. Never invent a local fact, causal link or statistic. Preserve qualifications. Only include sections with evidence.'
  ].join(' ');
}

// Classify only explicit directional links. For example, "rain causes
// erosion" and "erosion causes flooding" answer different parts.
export function direction(sentence,topic) {
  const line=sentence.toLowerCase();
  const at=line.indexOf(topic.toLowerCase());
  if(at<0)return;
  const before=line.slice(0,at),after=line.slice(at+topic.length);
  const active=/\b(?:causes?|caused|drives?|triggers?|leads? to|contributes? to|results? in|increases?|reduces?|damages?|disrupts?|harms?|worsens?)\b/;
  const passive=/\b(?:caused by|driven by|due to|because of|results? from|occurs? when|triggered by)\b/;
  if(passive.test(after)||/\bcauses? of\s+(?:the )?$/.test(before))return 'cause';
  if(passive.test(before)||/\b(?:effects?|impacts?|consequences?) of\s+(?:the )?$/.test(before))return 'effect';
  if(active.test(before))return 'cause';
  if(active.test(after))return 'effect';
}
