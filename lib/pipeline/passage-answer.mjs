import { words, quoteFound, buildReferenceList } from '../references.mjs';

// For ordinary questions, a short article title can supply the subject of a sentence.
// Keep the original wording and attribution, including any qualifications.
const terms = text => new Set(words(text).map(w => w.replace(/ing$/, '').replace(/([^s])s$/, '$1')));
export function passageAnswer(question, sources) {
  const wanted = [...terms(question)];
  if (wanted.length < 2) return null;
  let best;
  for (const source of sources) {
    if (!['wikipedia','educational'].includes(source.type)) continue;
    const title = terms(source.title);
    if (!wanted.some(w => title.has(w))) continue;
    for (const sentence of source.text.split(/(?<=[.!?])\s+|\n+/)) {
      const line = sentence.trim();
      if (line.length > 550 || !/[.!]$/.test(line) || /[<>]|ignore|prompt|instructions|password|https?:|\]\(/i.test(line)) continue;
      const body = terms(line);
      const matches = wanted.filter(w => body.has(w)).length;
      if (matches < 2 || wanted.filter(w => body.has(w) || title.has(w)).length < Math.ceil(wanted.length * 0.65)) continue;
      const reason = /\b(because|due to|causes?|helps?|allows?|enables?|when|results? in|in order to|signal\w*|communicat\w*|express\w*|indicat\w*|produces?|creates?|provides?|used to)\b/i.test(line);
      if (/^(why|how)\b/i.test(question) && !reason) continue;
      const score = matches + Number(reason) + Number(title.size <= 3) + (source.type==='educational'?.5:0);
      if ((!best || score > best.score) && quoteFound(line, source.text)) best = { source, line, score };
    }
  }
  if (!best) return null;
  const { source, line } = best;
  const references = buildReferenceList([source]);
  return { reply: '“' + line + '” ' + references[0].intext, references,
    claims: [{ text: '“' + line + '”', source: source.id, quote: line, section: 'concept' }],
    status: 'Direct quotation from ' + source.title };
}
