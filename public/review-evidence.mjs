// Shared by the RRL endpoint, the matrix and the in-browser screening controls.
// Exact sentences only. A classification is a review suggestion, not a verified fact.
export const fields=['aim','method','participants','findings','limitations'];
const cues={
 aim:/\b(?:aim(?:s|ed)?|objective|purpose|examin(?:ed|es)|investigat(?:ed|es)|sought to|explored|layunin)\b/i,
 method:/\b(?:mixed[- ]methods?|qualitative|quantitative|cross[- ]sectional|longitudinal|randomi[sz]ed|quasi[- ]experimental|survey(?:ed|s)?|interview(?:ed|s)?|questionnaires?|focus groups?|thematic analysis|regression|case stud(?:y|ies)|meta-analysis|systematic review|experimental design|pamamaraan)\b/i,
 participants:/\b(?:n\s*=\s*\d+|sample (?:of|included|comprised)|participants? (?:were|included|comprised)|\d[\d,]*\s+(?:(?:grade\s*\d+|adult|female|male|college|university|high school|elementary|senior high school)\s+){0,3}(?:students?|learners?|pupils?|participants?|respondents?|teachers?|children|patients?|parents?|adults?|schools?|households?|mag-aaral))\b/i,
 findings:/\b(?:results? (?:show|indicat|suggest|reveal)|findings? (?:show|indicat|suggest|reveal)|(?:we|study|analysis|researchers) (?:found|observed|identified|revealed)|(?:positively |negatively |significantly )?(?:associated|correlated) with|significant (?:difference|effect|association|relationship)|improved|increased|decreased|declined|emerged|significant improvement|did not improve|lumitaw|natuklasan)/i,
 limitations:/\b(?:limitations?|limited (?:by|to)|limits? general|small sample|selection bias|recall bias|cannot (?:infer|establish|determine|general)|may not general|further research|future (?:studies|research)|single[- ]site|limitasyon)\b/i
};
const headings=/^(aims?|objectives?|purpose|methods?|methodology|participants?|sample|results?|findings?|limitations?)\s*[:.—-]\s*/i;
const headingField=v=>/method/i.test(v)?'method':/participant|sample/i.test(v)?'participants':/result|finding/i.test(v)?'findings':/limitation/i.test(v)?'limitations':'aim';
export function extract(text=''){
 const out={};
 const source=String(text).slice(0,24000);
 const pieces=source.matchAll(/[^\n]+?(?:[.!?](?=\s+(?:[A-Z\d“]|$))|(?=\n|$))/gu);
 for(const m of pieces){
   const quote=m[0].trim();
   if(quote.length<15||quote.length>650||/<\/?[a-z][^>]*>|ignore (?:all|previous)|system prompt|https?:\/\//i.test(quote))continue;
   const heading=quote.match(headings);
   const start=m.index+m[0].indexOf(quote);
   for(const field of fields){
     const explicit=heading&&headingField(heading[1])===field;
     if(!explicit&&!cues[field].test(quote))continue;
     if(field==='findings'&&heading&&!explicit)continue;
     if(field==='findings'&&(/\b(?:hypothesi[sz](?:e|ed|es)|hypothesis|expected to|will |may |might |could |future research|aim(?:ed|s)? to|to determine whether)\b/i.test(quote)||quote.endsWith('?')))continue;
     if(!out[field]||(explicit&&!out[field].explicit))out[field]={quote,start,end:start+quote.length,explicit:!!explicit};
   }
 }
 return out;
}
const stop=new Set('this that have from with were their among study studies students participants reported results showed found indicated findings revealed significant significantly improvement improved increased decreased scores higher lower there difference association relationship positive negative positively negatively correlated associated effect effects both between group groups observed after before than more less these those learners pupils intervention sample research analysis data related'.split(' '));
const terms=s=>[...new Set((String(s).toLowerCase().match(/[\p{L}]{4,}/gu)||[]).filter(w=>!stop.has(w)))];
function design(row){
 const quote=row.fields.method?.quote||'';
 return quote.match(/\b(?:mixed[- ]methods?|cross[- ]sectional|longitudinal|quasi[- ]experimental|thematic analysis|systematic review|meta-analysis|randomi[sz]ed (?:controlled )?trial|case study|interviews?|survey)\b/i)?.[0]?.toLowerCase();
}
function direction(s){
 if(/\b(?:no (?:statistically )?significant|not (?:statistically )?significant|no (?:difference|association|change)|did not (?:improve|increase|decrease)|non[- ]?significant)\b/i.test(s))return 'null';
 if(/\b(?:not|never|without|no)\b/i.test(s))return '';
 const up=/\b(?:increased|higher|improved|improvement|rose|positive(?:ly)?)\b/i.test(s);
 const down=/\b(?:decreased|lower|declined|decline|fell|negative(?:ly)?)\b/i.test(s);
 return up===down?'':up?'up':'down';
}
export function studyRow(record,index){
 const text=record.text||record.abstract||'';
 return {id:record.id||'R'+(index+1),index,title:record.title,year:record.year,doi:record.doi,url:record.url,
   citation:record.citation||record.reference?.intext||'',kind:!text?'Metadata only':record.evidenceLevel==='full_text'?'Full-text passage':'Abstract',
   fields:extract(text),license:record.license};
}
export function compare(rows,focus=''){
 const usable=rows.filter(r=>r.fields.findings);
 const cited=r=>'['+r.id+']'+(r.citation?' '+r.citation:'');
 const themes=[],agreements=[],contradictions=[],paired=new Set();
 const subjects=terms(focus);
 const sets=usable.map(r=>terms(r.fields.findings.quote));
 const pairs=[];
 for(let i=0;i<usable.length;i++)for(let j=i+1;j<usable.length;j++){
   const common=sets[i].filter(w=>sets[j].includes(w)).sort((a,b)=>Number(subjects.includes(b))-Number(subjects.includes(a)));
   if(common.length<2)continue;
   pairs.push({i,j,common});
 }
 // Prefer the most specific overlap and connect additional studies without repeating every pair.
 for(const {i,j,common} of pairs.sort((a,b)=>b.common.length-a.common.length)){
   const a=usable[i],b=usable[j];
   if(paired.has(a)&&paired.has(b))continue;
   const x=a.fields.findings.quote,y=b.fields.findings.quote;
   const dx=direction(x),dy=direction(y),name=common.slice(0,3).join(' ');
   const wording={up:'an upward or positive pattern',down:'a downward or negative pattern',null:'a null or nonsignificant result'};
   const label=cited(a)+' and '+cited(b);
   let summary=label+' both address '+name+'. ';
   if(dx||dy)summary+=cited(dx?a:b)+' describes '+wording[dx||dy]+'. The direction in '+cited(dx?b:a)+' is unclear from this excerpt.';
   else summary+='The excerpts do not establish whether the results point in the same direction.';
   if(x===y)summary=label+' repeat the same wording. Check for duplicate reports before counting independent studies.';
   else if(dx&&dy){
     if(dx===dy){
       summary='On '+name+', '+label+' both describe '+wording[dx]+'. '+(dx==='null'?'Check the precision of the estimates before concluding there is no effect.':'Check that both studies use the same outcome coding and reference groups.');
       agreements.push(summary);
     }else{
       summary='For '+name+', '+cited(a)+' reports '+wording[dx]+', whereas '+cited(b)+' reports '+wording[dy]+'. '+([dx,dy].includes('null')?'A nonsignificant result does not establish the absence of an effect.':'Check whether the studies reverse the comparison groups or measure different outcomes.');
       contradictions.push(summary);
     }
   }
   const methods=[a,b].map(design);
   const caveat=[a,b].find(r=>r.fields.limitations);
   const context=methods.every(Boolean)&&methods[0]!==methods[1]?' '+cited(a)+' mentions '+methods[0]+', while '+cited(b)+' mentions '+methods[1]+'. Check whether these methods support the same inference.':'';
   const limit=caveat?' One reported qualification is “'+caveat.fields.limitations.quote+'” '+cited(caveat)+'.':'';
   themes.push({name,indices:[a.index,b.index],summary,paragraph:summary+context+limit+'\n\n'+cited(a)+' “'+x+'”\n'+cited(b)+' “'+y+'”'});
   paired.add(a);paired.add(b);
 }
 const separate=usable.filter(r=>!paired.has(r)).map(r=>cited(r)+' reports “'+r.fields.findings.quote+'”');
 const missing=rows.filter(r=>!r.fields.findings).map(cited);
 const gap=contradictions.length?contradictions[0]+' Compare follow-up periods, participant selection and effect estimates in the original papers.':
   themes.length?'Check whether the populations and methods in '+themes[0].indices.map(i=>cited(rows.find(r=>r.index===i))).join(' and ')+' cover the target setting. This selection alone cannot establish a literature gap.':
   'Too few comparable findings to infer a gap. Seek independent studies measuring the same outcome in comparable populations.';
 const draft=[...themes.map(t=>t.paragraph),...separate].join('\n\n')||'No explicit findings were identified in the available text.';
 return {themes,agreements,contradictions,research_gap:gap,draft_paragraph:draft,missing,count:usable.length};
}
