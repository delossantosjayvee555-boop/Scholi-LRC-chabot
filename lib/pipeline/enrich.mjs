/** Supporting details and WH answers for explanatory replies. Prompt text only, no network. */
const EXACT_FORMAT=new Set(['yes_no','true_false','multiple_choice','instrument','summary','list','timeline']);
const SHORT=/\b(?:short(?:er)?|brief(?:ly)?|in (?:one|1) (?:sentence|word)|just the answer|answer only|maikli)\b/i;
export function wantsEnrichment(p){
  return p?.depth!=='simple' && !p?.shape?.count && !EXACT_FORMAT.has(p?.shape?.shape) && !SHORT.test(p?.text||'');
}
export function enrichmentInstruction(p){
  const level=' If the question itself names a level (for example "like I am 5", college or expert), follow that level.';
  if(!wantsEnrichment(p))return level+' Keep to the format and length the learner asked for.';
  return level+' For any factual or explanatory topic, after the direct answer add a "## Supporting details" section with background, how or why it works, and a concrete example.'+
   ' Then, only if it would deepen understanding, add a "## WH questions answered" section: two to five bullets such as "- **Why?** answer", choosing only the What, Who, When, Where, Why and How that truly apply and that the text above has not already answered.'+
   ' Write the headings in the reply language. Skip both sections for greetings, small talk, calculations and one-fact follow-ups. For a follow-up, add only new information. If you are unsure of a fact, say so.';
}
