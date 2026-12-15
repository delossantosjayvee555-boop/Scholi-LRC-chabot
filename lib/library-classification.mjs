export function classifyMetadata(record){
 const text=[record.title,...(record.subjects||[])].join(' ').normalize('NFKC').toLowerCase();
 const subjects=[];
 for(const [label,re] of Object.entries({education:/\b(education|pedagogy|teaching|learning|curriculum|school)\b/,science:/\b(science|physics|chemistry|biology)\b/,mathematics:/\b(mathematics|algebra|geometry|calculus)\b/,library:/\b(library|libraries|librarian|cataloging|information literacy)\b/,philippines:/\b(philippines|filipino|filipiniana)\b/})){if(re.test(text))subjects.push(label);}
 return {subjects,reviewRequired:record.audience!=='reviewed-child-safe'};
}
const fold=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function duplicateCandidateKey(record){
 const title=fold(record.title),author=fold(record.authors?.[0]);
 if(!title||!author)return null;
 return title+'|'+author;
}
export function findDuplicateCandidates(records){
 const groups=new Map();
 for(const r of records){const key=duplicateCandidateKey(r);if(!key)continue;const group=groups.get(key)||[];group.push(r);groups.set(key,group);}
 return [...groups.values()].filter(g=>new Set(g.map(r=>r.source)).size>1);
}
