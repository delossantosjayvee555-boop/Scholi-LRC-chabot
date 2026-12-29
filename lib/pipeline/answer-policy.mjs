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
  references:[],consulted:[],status:'Quick fact',topicLabel:'Adam Smith',requestedSuggestions:fil?['Ano ang paghahati ng paggawa ayon kay Adam Smith?','Bakit mahalaga ang The Wealth of Nations?']:['Why is Adam Smith called the father of modern economics?','How did Adam Smith explain the division of labor?','What is The Wealth of Nations about?']};
}
