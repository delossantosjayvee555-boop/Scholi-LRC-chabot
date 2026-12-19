// Keep evidence attached to its source. Never join two sources into one claim.
export function noteGroups(rows){
 const groups=new Map();
 for(const row of rows){
  const category=/\b(limitations?|however|uncertain|caution|bias)\b/i.test(row.s)?'Limits and caveats':
   /\b(results?|found|findings?|concluded|showed|increased|decreased)\b/i.test(row.s)?'Findings':
   /\b(methods?|sample|participants?|survey|experiment|interviews?)\b/i.test(row.s)?'Methods and evidence':
   /\b(is|means|refers to|defined as|are)\b/i.test(row.s)?'Definitions and concepts':'Key ideas';
  if(!groups.has(category))groups.set(category,[]);
  const examples=groups.get(category);
  if(examples.length<2)examples.push(row);
 }
 return groups;
}
export function relations(rows){
 const links=[];
 for(const row of rows){
  const match=row.s.match(/^(.{2,65}?)\s+(is defined as|refers to|means|requires?|causes?|reduces?|increases?|produces?|absorbs?|depends on|leads to|converts?|is|are)\s+(.{2,140}?)\.?$/i);
  if(!match)continue;
  links.push({...row,label:match.slice(1).join(' → ')});
  if(links.length===10)break;
 }
 return links;
}
export function studyCards(groups,n,words){
 const cards=[],used=new Set();
 // Round robin keeps a longer chapter from displacing the other files.
 for(let i=0;i<30&&cards.length<n;i++){
  for(const rows of groups){
   const row=rows[i];
   if(!row)continue;
   const options=[...new Set(words(row.s))].filter(w=>w.length>=4&&!used.has(w));
   const w=options.sort((a,b)=>b.length-a.length)[0];
   if(!w)continue;
   const q=row.s.replace(new RegExp('(?<![\\p{L}\\p{N}])'+w+'(?![\\p{L}\\p{N}])','giu'),'_____');
   if(q===row.s)continue;
   used.add(w);
   cards.push({...row,w,q});
   if(cards.length===n)break;
  }
 }
 return cards;
}

export function explainCard(card, guided){
 const [link]=relations([card]);
 if(link){
  const [subject,verb,object]=link.label.split(' → ');
  if(guided)return 'Read the source in three parts. Start with “'+subject+'”, then follow “'+verb+'” to “'+object+'”.';
  return 'The source connects “'+subject+'” to “'+object+'” through “'+verb+'”. Try explaining that relationship without looking.';
 }
 const [left,right]=card.q.split('_____'),before=left.trim().split(/\s+/).slice(-4).join(' '),after=right.trim().split(/\s+/).slice(0,4).join(' ');
 return 'The source uses “'+card.w+'” '+(before?'after “'+before+'”':'before “'+after+'”')+'. '+(guided?'Read that phrase aloud, then cover the word and recall it.':'What would change if you substituted a different term?');
}
