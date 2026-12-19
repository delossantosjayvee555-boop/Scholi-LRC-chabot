import {together} from './discovery.mjs';
export const field=v=>String(v??'').normalize('NFC').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,240);
export function names(authors=[]){
 const seen=new Set(),result=[];
 for(const a of authors||[]){
   const family=field(a?.family),given=field(a?.given),name=field(a?.name||a?.author?.display_name);
   const key=(family?family+', '+given:name).toLowerCase();
   if(!key||seen.has(key))continue;
   seen.add(key);
   result.push({family,given,name:family?'':name});
   if(result.length===30)break;
 }
 return result;
}
export function published(x){
 for(const source of [x.published,x['published-print'],x['published-online'],x.issued,x.publication_date,x.publication_year]){
   const parts=source?.['date-parts']?.[0]||String(source||'').split('-');
   if(parts.length>3||!parts.every(n=>/^\d+$/.test(n)))continue;
   const [year,month=1,day=1]=parts.map(Number);
   const iso=new Date(Date.UTC(year,month-1,day));
   if(year<1000||year>new Date().getFullYear()+1||iso.getUTCFullYear()!==year||iso.getUTCMonth()+1!==month||iso.getUTCDate()!==day)continue;
   return {year,publicationDate:iso.toISOString().slice(0,[0,4,7,10][parts.length])};
 }
 return {year:null,publicationDate:null};
}
export function crossrefWarning(x){
 return [...(x['updated-by']||[]),...(x['update-to']||[])].some(u=>/retract|withdraw/i.test(u.type))||
   !!x.relation?.['is-retracted-by']?.length;
}
// Inspect only the DOI resolver's own response. Never dereference arbitrary publisher links.
export async function resolveDoi(doi,fetchImpl=globalThis.fetch){
 if(!/^10\.\d{4,9}\/[^\s<>"]+$/i.test(doi))return 'invalid';
 const url='https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/');
 return together(fetchImpl,url,async()=>{
   try{
     const r=await fetchImpl(url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(4000)});
     if([404,410].includes(r.status))return 'broken';
     if([301,302,303,307,308].includes(r.status)){
       const target=new URL(r.headers.get('location'));
       if(/^https?:$/.test(target.protocol)&&target.hostname!=='doi.org')return 'resolved';
     }
   }catch{/* Rate limits and outages are inconclusive. */}
   return 'unconfirmed';
 });
}
