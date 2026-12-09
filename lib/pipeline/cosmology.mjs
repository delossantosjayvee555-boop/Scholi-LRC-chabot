// Local editorial summaries of NASA's public educational material; not live quotations.
const refs=[
 {id:'NASA-COSMOS',kind:'educational',url:'https://science.nasa.gov/universe/overview/',text:'NASA. (n.d.-b). Universe overview. https://science.nasa.gov/universe/overview/',intext:'(NASA, n.d.-b)'},
 {id:'NASA-EARLY',kind:'educational',url:'https://science.nasa.gov/mission/webb/early-universe/',text:'NASA. (n.d.-a). Early universe. https://science.nasa.gov/mission/webb/early-universe/',intext:'(NASA, n.d.-a)'}
];
export function cosmologyAnswer(p){
 const q=p.topicText.toLowerCase().replace(/big[ -]?bang/g,'big bang').replace(/[?!.]+$/,'').trim();
 if(p.resolved.resolved||!['definition','explanation','factual'].includes(p.intent.type)||p.learning.language!=='english')return null;
 const before=/^(?:(?:what|how) (?:was|is|did) (?:the )?(?:universe|space|time|everything|there|it)(?: (?:like|exist|look like))? before (?:the )?big bang(?: theory)?(?: happened| occurred)?|what (?:happened|came|existed|was there) before (?:the )?big bang(?: theory)?|(?:before (?:the )?big bang))$/.test(q);
 const intro=/^(?:(?:what (?:is|was)|explain|describe|define|tell me about) (?:the )?)?big bang(?: theory)?$/.test(q);
 if(!before&&!intro)return null;
 const a=refs[0].intext,b=refs[1].intext;
 const lead=before?'Scientists do not yet know what, if anything, existed before the earliest period of the universe. The Big Bang model describes the evolution of the universe from an early hot, dense state; it does not establish what ultimately caused it. '+a+' '+b:'The Big Bang model explains how the universe evolved from an early hot, dense state about 13.8 billion years ago. Space expanded and the universe cooled. '+a;
 const reply=lead+'\n\n## What scientists know\n- Cosmic inflation describes a very early period of extremely rapid expansion. Evidence is consistent with inflation, but its cause remains unknown. '+a+' '+b+'\n- As the universe expanded and cooled, matter formed; much later, stars and galaxies developed. '+a+'\n\n## What remains unknown\nWe do not have a confirmed explanation of what preceded inflation. It is not established that there was nothing before it, or that time had a beginning. '+a+' '+b+'\n\n**Key takeaway:** The early evolution of the universe is supported by scientific evidence, but its ultimate origin remains an open question.';
 return {...p,reply,references:refs,consulted:refs.map(r=>({title:r.id==='NASA-COSMOS'?'NASA — Universe overview':'NASA — Early universe',url:r.url,provider:'NASA'})),status:'Curated educational explanation · NASA teaching sources',requestedSuggestions:['What evidence supports the Big Bang theory?','What is cosmic inflation?','How did stars form after the Big Bang?']};
}
