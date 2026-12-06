/** Private, extractive document search. No API, tracking, model, or storage. */
export const MAX_CHARS=250000,MAX_PAGES=60,MAX_BYTES=5*1024*1024;
const stop=new Set('the a an and or is are was were this that these those for of in on at from to by with about what how why which when who please tell me explain find summarize ang mga ng sa ay ano paano bakit tungkol'.split(' '));
export const terms=s=>[...new Set(String(s||'').toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu)||[])].filter(x=>x.length>1&&!stop.has(x));
const cleaned=s=>String(s||'').replace(/\r\n?/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,' ').trim();
export function textPassages(text,page=null){
 const normalized=cleaned(text);const pieces=normalized.split(/\n\s*\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean);
 const result=[];
 for(let index=0;index<pieces.length;index++){
  const p=pieces[index];
  let rem=p,part=0;
  while(rem.length){let end=Math.min(700,rem.length);if(end<rem.length){const cut=rem.lastIndexOf(' ',end);if(cut>300)end=cut;}
   const text=rem.slice(0,end).trim();if(text)result.push({text,locator:(page?'Page '+page:'Paragraph '+(index+1))+(p.length>700?' · part '+(++part):'')});rem=rem.slice(end).trim();
  }
 }
 return result;
}
export function makeDocument(pages){
 let chars=0,passages=[],truncated=false;
 for(const [i,p] of pages.entries()){
  if(i>=MAX_PAGES||chars>=MAX_CHARS){truncated=true;break;}
  const text=cleaned(p.text);const remaining=MAX_CHARS-chars;
  if(text.length>remaining)truncated=true;
  const clipped=text.slice(0,remaining);chars+=clipped.length;
  passages.push(...textPassages(clipped,p.page||null));
 }
 return {passages,chars,truncated};
}
export function findPassages(doc,question,limit=5){
 const query=terms(question);if(!query.length)return [];
 return (doc?.passages||[]).map((p,i)=>{
  const ts=new Set(terms(p.text));const hit=query.filter(w=>ts.has(w));return {...p,score:hit.length/query.length,index:i};
 }).filter(p=>p.score>=Math.min(1,query.length>3?.25:.5)).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,limit);
}
export function overview(doc){
 // Original excerpts in document order, not generated factual claims or study conclusions.
 return (doc?.passages||[]).filter(p=>p.text.length>=35).slice(0,4);
}
export function csvCell(value){
 let v=String(value??'');
 if(/^[\s\u0000-\u001f]*[=+\-@]/.test(v)||/^[\t\r\n]/.test(v))v="'"+v;
 return '"'+v.replaceAll('"','""')+'"';
}
export function csvRows(rows){return rows.map(r=>r.map(csvCell).join(',')).join('\r\n');}
