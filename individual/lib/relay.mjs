import {isbnForms,teaching,draftMarc} from './marc-draft.mjs';
export const config={maxDuration:60};
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store'}});
const tools={...teaching,abstract:'Make a descriptive and informative abstract using only the supplied text.',index:'Suggest controlled vocabulary candidates and keywords, identify terms requiring authority checks.',ddc:'Suggest a DDC classification with reasoning and alternatives. Mark it provisional and require edition checks.',cataloging:'Draft original bibliographic fields. Separate verified details, missing fields and suggestions. Do not fabricate metadata.',collection:'Use the supplied anonymized summary to identify gaps, priorities, and a reasoned acquisitions plan.',research:'Discuss the evidence. Cite only relevant provided sources using [1] style identifiers. If there are no records, explain the limitation and propose search terms.'};
export async function service(req,route,body){
 const cookie=(req.headers.get('cookie')||'').split(/;\s*/).filter(s=>/^__Host-scholi-(chat|owner)=[a-f0-9]{64}$/.test(s)).join('; ');
 const headers={'x-scholi-endpoint':route,'content-type':'application/json',cookie};
 if(req.headers.get('x-scholi-view')==='owner')headers['x-scholi-view']='owner';
 return fetch('https://scholi-nexus.vercel.app/api/individual',{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(51000),redirect:'error',cache:'no-store'});
}
async function external(url){
 const res=await fetch(url,{signal:AbortSignal.timeout(6000),redirect:'error',headers:{accept:'application/json'}});
 if(!res.ok)throw Error('No result');
 return res.json();
}
async function book(value){
 const isbn=isbnForms(value)[0];
 if(!isbn)throw Error('Missing ISBN');
 const key='ISBN:'+isbn;
 const data=await external('https://openlibrary.org/api/books?bibkeys='+key+'&format=json&jscmd=data');
 const b=data[key];
 if(!b?.title)return reply({error:'No matching Open Library record. Verify the ISBN or try a different edition.'},404);
 const list=a=>(a||[]).slice(0,10).map(x=>x.name).join('; ');
 const record={title:b.title,author:list(b.authors),subject:list(b.subjects),isbn,metadata:{source:'Open Library',identifier:isbn,publisher:list(b.publishers),date:b.publish_date,url:'https://openlibrary.org/isbn/'+isbn}};
 return reply({record,marc:draftMarc(record)});
}
async function sources(q){
 const d=await external('https://api.crossref.org/works?rows=5&select=title,DOI,issued,author&query.bibliographic='+encodeURIComponent(q.slice(0,260)));
 return d.message.items.filter(i=>i.title?.[0]&&i.DOI).map(i=>({title:i.title[0].slice(0,300),author:(i.author||[]).slice(0,3).map(a=>a.family).filter(Boolean).join(', '),year:i.issued?.['date-parts']?.[0]?.[0],url:'https://doi.org/'+i.DOI}));
}
export async function handle(req){
 const u=new URL(req.url),origin=req.headers.get('origin'),route=u.searchParams.get('route');
 if(origin&&origin!==u.origin&&origin!=='https://chat.scholinexus.com')return reply({error:'Please use the app directly.'},403);
 if(!['account','chat','research','vision','book'].includes(route))return reply({error:'Unavailable.'},404);
 if(req.method!=='POST'&&route!=='account')return reply({error:'Use POST.'},405);
 try{
  const raw=req.method==='POST'?await req.text():'';
  if(raw.length>(route==='vision'?1900000:48000))return reply({error:'Request too large.'},413);
  const b=raw?JSON.parse(raw):undefined;
  if(req.method==='POST'&&(!b||typeof b!=='object'))return reply({error:'Enter a request.'},400);
  let refs=[];
  if(route==='research'){
   const session=await service(req,'account');
   if(!session.ok||!(await session.json()).email)return reply({error:'Please sign in.'},401);
   refs=await sources(String(b.question||'')).catch(()=>[]);
  }
  const body=['account','vision'].includes(route)?b:{question:b.question,history:b.history,mode:route==='research'?tools.research:Object.hasOwn(tools,b.tool)?tools[b.tool]:'',references:refs.map((x,i)=>'['+(i+1)+'] '+[x.title,x.author,x.year].join(' · ')).join('\n')};
  const result=await service(req,route,body);
  const j=await result.json();
  if(!result.ok)return reply(j,result.status);
  if(route==='book')return await book(b.question);
  if(route==='research')j.sources=refs;
  const res=reply(j);
  if(route==='account'&&result.headers.has('set-cookie'))res.headers.set('set-cookie',result.headers.get('set-cookie'));
  return res;
 }catch(e){return reply({error:e.status===400?e.message:'The service is unavailable. Please retry in a moment.'},e.status===400?400:503)}
}
export const GET=handle,POST=handle;
