/** Shared answer-layer rules. Explicit supplementary literature is not a discovery-only request. */
const supportPattern=/\b(?:with|and|include|provide|add|supported by|backed by)\s+(?:(?:a|some|relevant|supporting|scholarly|academic|credible|open[- ]access|related)\s+)*(?:rrl|evidence|references|sources|research (?:studies|papers|articles)|literature|studies)\b/i;
export const SUPPORT_LEAD=/^(?:please\s+)?(?:(?:can|could|would) you\s+)?(?:what|why|how|who|when|where|which|explain|describe|define|compare|tell me about|discuss|elaborate|expand|summari[sz]e|enumerate|narrate|identify|list|give(?: me)?|name|is|are|do|does|did|can|should|ano|bakit|paano|ipaliwanag|ilarawan|magbigay)\b/i;
const supportTrail=/\b(?:support(?:ed)?|back(?:ed)?)\s+(?:it\s+|this\s+|that\s+)?(?:up\s+)?(?:with|by)\s+(?:(?:a|some|relevant|supporting|scholarly|academic|credible|open[- ]access|related)\s+)*(?:rrl|evidence|references|sources|research|studies|literature|citations)\b|\bwith\s+(?:(?:a|some|relevant|supporting|scholarly|academic|credible|open[- ]access|related|brief|short)\s+)*(?:synthesis|citations)\b/i;
export const supportRequest={test:q=>SUPPORT_LEAD.test(String(q||''))&&!/^(?:list|give(?: me)?|name)\b[^?]*\b(?:studies|journals|articles|papers|abstracts)\b/i.test(String(q||''))&&(supportPattern.test(q)||supportTrail.test(q))};
export function explanationTopic(q){
 return String(q||'').replace(/[?.!]+\s*(?:please\s+)?(?:support|back|cite|include|add)\b.*$/i,'?').replace(/\s+(?:with|and|include|provide|add|supported by|backed by)\s+(?:(?:a|some|relevant|supporting|scholarly|academic|credible|open[- ]access|related)\s+)*(?:rrl|evidence|references|sources|research (?:studies|papers|articles)|literature|studies|synthesis|citations)(?:\s*(?:,|and|&)\s*(?:a\s+|an\s+)?(?:diagram|concept map|mind map|table|examples?|synthesis|rrl|citations|details?))*\s*[?.!]*$/i,'').replace(/[,.]?\s*(?:and\s+)?support(?:ed)?\s+(?:it\s+)?(?:with|by)\s+.*$/i,'').trim();
}
export function combineCurated(base,extra,consulted,failed,{supportingLiterature=true}={}){
 if(!extra)return {...base,consulted:[...base.consulted,...consulted],failed,reply:base.reply+(supportingLiterature?'\n\n## Supporting literature\nNo additional sufficiently relevant passages were available. The explanation above uses the named teaching sources.':'')};
 const refs=[...base.references,...extra.references];
 // Keep each citation's ID and formatting; suppress identical URLs only when the citation label also agrees.
 const references=refs.filter((r,i)=>!refs.slice(0,i).some(a=>a.id===r.id||a.url===r.url&&a.intext===r.intext));
 return {...extra,...base,reply:base.reply+'\n\n## '+(supportingLiterature?'Supporting evidence and related literature':'Further explanation')+'\n'+extra.reply,references,claims:extra.claims,curatedOverview:base.reply,consulted:[...base.consulted,...consulted],failed,status:'Curated explanation · source-linked supporting evidence'};
}
