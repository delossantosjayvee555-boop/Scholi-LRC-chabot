import {guardedFetch} from '../security/safe-url.mjs';
import {together} from './discovery.mjs';

async function readXml(response){
 if(!response.ok||!response.headers.get('content-type')?.includes('xml'))throw Error('No article XML');
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let bytes=0,xml='';
 try{
   for(;;){
     const {done,value}=await reader.read();
     if(done)break;
     bytes+=value.length;
     if(bytes>2000000)throw Error('Article too large');
     xml+=decoder.decode(value,{stream:true});
   }
   return xml+decoder.decode();
 }finally{await reader.cancel().catch(()=>{});}
}

// Do not fetch provider-supplied PDF URLs. Require a matching article ID and
// an explicit public-domain or attribution licence in the JATS article metadata.
export async function expandArticle(record,terms,fetchImpl=globalThis.fetch){
 const id=record.pmcid;
 if(!/^PMC\d{1,10}$/.test(id)||!record.isOpenAccess||record.retracted)return record;
 try{
   const url='https://www.ebi.ac.uk/europepmc/webservices/rest/'+id+'/fullTextXML';
   const xml=await together(fetchImpl,url,async()=>{
     const signal=AbortSignal.timeout(5000);
     const get=(path,timeout)=>guardedFetch(path,{signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)]),redirect:'error'},{fetchImpl});
     const primary=await get(url,2600).catch(()=>null);
     if(primary&&primary.status<500)return readXml(primary);
     return readXml(await get('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id='+id.slice(3)+'&retmode=xml',2400));
   });
   const front=xml.match(/<front\b[^>]*>([\s\S]*?)<\/front>/i)?.[1]||'';
   if(!new RegExp('<article-id\\b[^>]*pub-id-type=["\\x27]pmc(?:id)?["\\x27][^>]*>\\s*(?:PMC)?'+id.slice(3)+'\\s*</article-id>','i').test(front))return record;
   if(/article-type=["'](?:retraction|retracted-article)|related-article-type=["']retracted-article|<article-title>\s*retracted/i.test(front+xml.slice(0,500)))return {...record,retracted:true,text:''};
   const doi=front.match(/<article-id\b[^>]*pub-id-type=["']doi["'][^>]*>([^<]+)</i)?.[1]?.trim();
   if(record.doi&&doi?.toLowerCase()!==record.doi.toLowerCase())return record;
   const rights=front.match(/<license(?:\s[^>]*)?>[\s\S]*?<\/license>/i)?.[0]||'';
   const license=rights.match(/(?:\bhref=["']|<ali:license_ref\b[^>]*>\s*)(https?:\/\/creativecommons\.org\/(?:licenses\/by|publicdomain\/zero)\/\d\.\d\/?)(?=["'<])/i)?.[1];
   if(!license)return record;
   const body=xml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]?.replace(/<(fig|table-wrap|boxed-text|supplementary-material)\b[^>]*>[\s\S]*?<\/\1>/gi,'')||'';
   const want=[...new Set(terms.map(t=>t.toLowerCase()))].slice(0,16);
   const passages=[...body.matchAll(/<p(?:\s[^>]*)?>([^]*?)<\/p>/g)]
    .map(m=>m[1].replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim())
    .filter(t=>t.length>=80&&t.length<=1600&&!/ignore (?:all|previous)|system prompt|password|https?:|[<>]/i.test(t))
    .map(text=>{
      const tokens=new Set(text.toLowerCase().split(/[^a-z0-9]+/));
      return {text,hits:want.filter(w=>tokens.has(w)).length};
    })
    .filter(p=>p.hits>0).sort((a,b)=>b.hits-a.hits).slice(0,4);
   return passages.length?{...record,text:passages.map(p=>p.text).join('\n'),license,evidenceLevel:'full_text',deep:true}:record;
 }catch{return record;}
}
