// Bibliographic lookup by ISBN: Library of Congress (SRU, MARCXML) first, Open Library as backup. No keys.
import {admit,busyResponse} from './admission.mjs';
const dec=s=>s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(x?)([0-9a-f]+);/gi,(_,x,n)=>String.fromCodePoint(parseInt(n,x?16:10))).replace(/&amp;/g,'&');
export function parseMarcXml(xml){
  const rec=/<(?:\w+:)?record [^>]*MARC21[^>]*>([\s\S]*?)<\/(?:\w+:)?record>|<(?:\w+:)?record(?: [^>]*)?>\s*(<(?:\w+:)?leader>[\s\S]*?)<\/(?:\w+:)?record>/.exec(xml);
  if(!rec)return null;const body=rec[1]||rec[2],f=[];
  for(const m of body.matchAll(/<(?:\w+:)?controlfield tag="(\d{3})">([\s\S]*?)<\//g))f.push([m[1],dec(m[2])]);
  for(const m of body.matchAll(/<(?:\w+:)?datafield ([^>]*)>([\s\S]*?)<\/(?:\w+:)?datafield>/g)){
    const a=k=>new RegExp(k+'="([^"]*)"').exec(m[1])?.[1]||' ';
    f.push([a('tag'),a('ind1')+a('ind2'),[...m[2].matchAll(/<(?:\w+:)?subfield code="(.)">([\s\S]*?)<\//g)].map(s=>[s[1],dec(s[2])])]);
  }
  return f.some(x=>x[0]==='245')?f:null;
}
const get=u=>fetch(u,{signal:AbortSignal.timeout(7000),redirect:'error',headers:{'user-agent':'ScholiNexus library lookup'}}).then(r=>{if(!r.ok)throw new Error(r.status);return r;});
async function loc(isbn){return parseMarcXml(await (await get('https://lx2.loc.gov:210/LCDB?version=1.1&operation=searchRetrieve&maximumRecords=1&recordSchema=marcxml&query=bath.isbn='+isbn)).text());}
async function openLibrary(isbn){
  const b=(await (await get('https://openlibrary.org/api/books?format=json&jscmd=data&bibkeys=ISBN:'+isbn)).json())['ISBN:'+isbn];
  if(!b)return null;const f=[['020','  ',[['a',isbn]]]];
  (b.authors||[]).forEach((a,i)=>f.push([i?'700':'100','0 ',[['a',a.name]]]));
  f.push(['245',(b.authors?'1':'0')+'0',[['a',b.title],...(b.subtitle?[['b',b.subtitle]]:[])]]);
  f.push(['264',' 1',[['b',b.publishers?.[0]?.name||''],['c',b.publish_date||'']].filter(s=>s[1])]);
  if(b.number_of_pages)f.push(['300','  ',[['a',b.number_of_pages+' pages']]]);
  (b.subjects||[]).slice(0,6).forEach(s=>f.push(['650',' 4',[['a',s.name]]]));
  if(b.classifications?.dewey_decimal_class)f.push(['082','04',[['a',b.classifications.dewey_decimal_class[0]]]]);
  return f;
}
export async function GET(request){
  const isbn=(new URL(request.url).searchParams.get('isbn')||'').replace(/[^0-9Xx]/g,'').toUpperCase();
  if(!/^(\d{9}[\dX]|97[89]\d{10})$/.test(isbn))return Response.json({error:'Enter a 10 or 13 digit ISBN.'},{status:400});
  const lease=await admit(request,'lookup');if(!lease.ok)return busyResponse(lease);
  try{
    let failed=0;
    for(const [source,fn] of [['Library of Congress',loc],['Open Library',openLibrary]]){
      try{const fields=await fn(isbn);if(fields)return Response.json({isbn,source,fields},{headers:{'cache-control':'public, s-maxage=604800, stale-while-revalidate=86400'}});}catch{failed++;}
    }
    return Response.json({error:failed?'A catalog service did not respond. Try again.':'No record found.'},{status:failed?502:404,headers:{'cache-control':'no-store'}});
  }finally{lease.release();}
}
