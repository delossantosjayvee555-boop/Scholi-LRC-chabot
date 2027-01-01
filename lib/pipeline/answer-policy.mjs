// Only the current request can opt into academic discovery.
export function asksForLiterature(text){
 if(/\b(?:without|no|skip|omit|do not include)\s+(?:an?\s+)?(?:rrl|studies|research|literature review)\b/i.test(text))return false;
 if(/^(?:what (?:is|are)|define|meaning of|explain what)\s+(?:an? |the )?(?:rrl|research|literature review|related literature|research gap|synthesis)[?.! ]*$/i.test(text))return false;
 return /\b(?:rrl|literature review|related literature|related studies|review of (?:the )?literature|meta.analysis|systematic review|supporting (?:studies|research)|research (?:articles?|papers?|studies|findings|says?|shows?|suggests?)|(?:peer.reviewed|scholarly|academic) (?:papers?|articles?|sources?|studies)|(?:find|give|search|list|show|include|with|provide|synthesize|summarize)\b.{0,45}\b(?:studies|papers|journals|research|abstracts)|studies (?:on|about|show|say|suggest)|what does (?:the )?research)\b/i.test(text);
}
export function quickFact(p){
 if(!/^(?:(?:who (?:is|was)(?: (?:known|regarded|considered) as)?|name) )?(?:the )?father of (?:modern |classical )?economics[?.!]*$/i.test(p.text.trim()))return null;
 const fil=['filipino','taglish'].includes(p.learning?.language);
 return {...p,reply:fil?'Si Adam Smith ang karaniwang tinatawag na ama ng modernong ekonomiks. Sa The Wealth of Nations (1776), ipinaliwanag niya kung paano nakatutulong ang paghahati ng paggawa sa pagtaas ng produksyon.':'Adam Smith is commonly called the father of modern economics. In The Wealth of Nations (1776), he explained how dividing work into specialized tasks can increase productivity.',
  references:[
   {id:'smith',kind:'primary',intext:'(Smith, 1776)',text:'Smith, A. (1776). Of the division of labour. In An inquiry into the nature and causes of the wealth of nations (Book I, Chapter I).',url:'https://www.gutenberg.org/files/3300/3300-h/3300-h.htm#chap03'},
   {id:'econlib',kind:'encyclopedia',intext:'(“Adam Smith,” n.d.)',text:'Adam Smith. (n.d.). In The concise encyclopedia of economics. Library of Economics and Liberty.',url:'https://www.econlib.org/library/Enc/bios/Smith.html'}
  ],claims:[
   {source:'smith',quote:'The greatest improvements in the productive powers of labour, and the greater part of the skill, dexterity, and judgment, with which it is anywhere directed, or applied, seem to have been the effects of the division of labour.'},
   {source:'econlib',quote:'Smith saw the main cause of prosperity as increasing division of labor.'}
  ],supplement:'Smith links specialization to productivity in Book I, Chapter I (Smith, 1776). The encyclopedia illustrates the argument with his example of pin production (“Adam Smith,” n.d.).',consulted:[],status:'Quick fact',topicLabel:'Adam Smith',requestedSuggestions:fil?['Ano ang paghahati ng paggawa ayon kay Adam Smith?','Bakit mahalaga ang The Wealth of Nations?']:['Why is Adam Smith called the father of modern economics?','How did Adam Smith explain the division of labor?','What is The Wealth of Nations about?']};
}

// Separate an optional evidence request from the question used for model selection.
// A standalone request for a review, bibliography or study stays with research.
const supportMarker=/\b(?:with(?:out)?|plus|include|including|add|provide|give(?: me)?|cite|and(?=\s+rrl\b)|no|skip|omit|do not include|(?:support|back)(?:ed)?(?: (?:it|this|that))?(?: up)? (?:with|by))\s+/gi;
const evidenceTerms=/\b(?:rrl|literature review|review of related literature|related literature|research (?:papers?|studies|articles?)|studies|evidence|sources?|references?|citations?)\b/i;
const modifiers=/^(?:a|an|the|your|some|\d+(?:th)?|brief|short|supplementary|supporting|cited|citated|relevant|related|credible|scholarly|academic|peer-reviewed|open-access|apa|edition|format|style|in|and|with|plus|in-text|please)$/i;
export function tutoringQuestion(text){
 let core=text.trim();
 for(const marker of text.matchAll(supportMarker)){
   const tail=text.slice(marker.index+marker[0].length);
   if(!evidenceTerms.test(tail))continue;
   const rest=tail.replace(new RegExp(evidenceTerms,'gi'),' ').replace(/to back it up/gi,' ');
   if(!rest.split(/[\s,.?!;&]+/).every(word=>!word||modifiers.test(word)))continue;
   core=text.slice(0,marker.index).replace(/(?:\s+and)?(?:\s+please)?[,.?!;\s]*$/i,'').trim();
   break;
 }
 if(core.length<2||/^(?:write|create|generate|prepare|make|find|search|cite|format|summari[sz]e (?:the )?(?:studies|literature)|add|include)\b/i.test(core))return null;
 if(/\b(?:latest|today|currently|recent|news|statistics|real.time|as of|current events|live scores|this year|president now|according to|bibliography|doi|abstracts?)\b/i.test(core))return null;
 if(asksForLiterature(core)||/^(?:(?:give me|provide|list|show me)\s+)?(?:sources?|references?|citations?|studies|papers|articles|journals)\b/i.test(core))return null;
 return core;
}
