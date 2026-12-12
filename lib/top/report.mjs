import {splitDelimited, parseBorrowTable, maskName, MAX_BOOKS} from '../../public/top-core.mjs';

export function totals(csv) {
  const [header,...rows] = splitDelimited(csv);
  if (!rows.length || rows.length >= 19999 || csv.split('"').length % 2 === 0)
    throw Error('Empty, incomplete or oversized export');
  const fields = header.map(h => h.trim().toLowerCase());
  const indices = ['name','grade','section','title'].map(k => fields.indexOf(k));
  if (indices.includes(-1) || fields.length !== 4 ||
      rows.some(row => row.length !== 4 || [0,1,3].some(i => !row[indices[i]].trim())))
    throw Error('Expected name,grade,section,title and one complete row per checkout');
  const {borrowers, books} = parseBorrowTable(csv);
  for (const group of [borrowers,books])
    if (group.reduce((n,r)=>n+r.count,0) !== rows.length) throw Error('Invalid loan data');
  const grades = new Map();
  const leaders = borrowers.filter(b => {
    const n = (grades.get(b.grade) || 0) + 1;
    grades.set(b.grade,n);
    return n <= 10;
  }).map(b => ({...b,name:maskName(b.name)}));
  return {borrowers:leaders, books:books.slice(0,MAX_BOOKS)};
}

export function secureURL(value){
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password && !url.hash;
  } catch {return false;}
}
export async function download(url,token){
  if(!secureURL(url)||!token?.trim())throw Error('Report configuration missing');
  const res=await fetch(url,{headers:{authorization:'Bearer '+token,accept:'text/csv'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(!res.ok||!res.body)throw Error('Report unavailable');
  const chunks=[];
  let size=0;
  for await(const chunk of res.body){
    size+=chunk.length;
    if(size>4000000)throw Error('Report too large');
    chunks.push(chunk);
  }
  return totals(Buffer.concat(chunks).toString('utf8'));
}
