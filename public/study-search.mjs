// Local vocabulary expansion. Unrelated queries must still have a lexical anchor.
const families=[
 'method methods methodology procedure procedures approach',
 'finding findings result results outcome outcomes',
 'limitations limitation constraints weaknesses',
 'participant participants respondent respondents subjects',
 'objective objectives aim aims purpose goals',
 'causes cause reasons reason', 'effects impact effect impacts',
 'student students pupil pupils learner learners',
 'education schooling', 'benefits advantages', 'risks hazards',
 'cost costs expenses', 'sunlight sunshine',
 'definition meaning means', 'research study studies', 'evidence proof'
];
const aliases=new Map();
for(const group of families){
 const words=group.split(' ');
 for(const word of words)aliases.set(word,words);
}
const stop=new Set('the a an and or is are was were this that these those for of in on at from to by with about what how why which when who where please tell me explain find summarize ang mga ng sa ay ano paano bakit tungkol does do did can could would should there their main key'.split(' '));
const tokens=text=>(text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(t=>t.length>1&&!stop.has(t));

export function searchIndex(passages){
 const postings=new Map(),lengths=[];
 for(const [i,{text}] of passages.entries()){
  const terms=tokens(text);
  lengths.push(terms.length);
  for(const word of terms){
   if(!postings.has(word))postings.set(word,new Map());
   const docs=postings.get(word);
   docs.set(i,(docs.get(i)||0)+1);
  }
 }
 const count=passages.length,average=lengths.reduce((a,b)=>a+b,0)/count||1;
 return (question,limit=5)=>{
  const query=[...new Set(tokens(question))].slice(0,24),scores=new Map();
  for(const term of query){
   const strongest=new Map();
   const variants=aliases.get(term)||[term,...(term.length>=4?[term.endsWith('s')?term.slice(0,-1):term+'s']:[])];
   for(const word of variants){
    const matches=postings.get(word);
    if(!matches)continue;
    const idf=Math.log(1+(count-matches.size+.5)/(matches.size+.5));
    for(const [i,tf] of matches){
     const score=idf*tf*2.2/(tf+1.2*(.25+.75*lengths[i]/average))*(term===word?1:.72);
     strongest.set(i,Math.max(strongest.get(i)||0,score));
    }
   }
   for(const [index,value] of strongest){
    const record=scores.get(index)||{index,score:0,hits:0};
    record.score+=value;record.hits++;scores.set(index,record);
   }
  }
  const ranked=[];
  for(const record of scores.values()){
   const cover=record.hits/query.length;
   if(cover<(query.length>3?.25:.5))continue;
   const passage=passages[record.index];
   const phrase=query.length>1&&tokens(passage.text).join(' ').includes(query.join(' '));
   ranked.push({...passage,...record,cover,score:record.score*cover*(phrase?1.6:1)});
  }
  return ranked.sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit);
 };
}
