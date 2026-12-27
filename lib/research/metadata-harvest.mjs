/** Bounded public metadata batches. No abstracts, arbitrary queries, or paid AI. */
import { guardedFetch } from '../security/safe-url.mjs';
import { fromOpenAlex } from './filipiniana.mjs';
export const HARVEST_TOPICS = Object.freeze({literacy:'reading literacy',education:'education',biodiversity:'biodiversity',agriculture:'sustainable agriculture',history:'Philippine history',climate:'climate change'});
export const MAX_PAGE=10;
export async function harvestMetadata({topic,scope,page},{fetchImpl,seed=false}={}){
 if(!Object.hasOwn(HARVEST_TOPICS,topic)||!['ph','global'].includes(scope)||!Number.isInteger(page)||page<1||page>MAX_PAGE)throw Object.assign(Error('Invalid public collection or page.'),{status:400});
 const url=new URL('https://api.openalex.org/works');
 url.search=new URLSearchParams({search:HARVEST_TOPICS[topic],filter:'is_oa:true,is_retracted:false'+(seed?',type:article,has_doi:true,from_publication_date:2019-01-01':'')+(scope==='ph'?',authorships.institutions.country_code:PH':''),select:'id,title,publication_year,doi,open_access,authorships,primary_location,is_retracted',sort:seed?'cited_by_count:desc':'publication_date:desc',per_page:'15',page:String(page)});
 if(process.env.OPENALEX_API_KEY)url.searchParams.set('api_key',process.env.OPENALEX_API_KEY);
 if(process.env.OPENALEX_MAILTO)url.searchParams.set('mailto',process.env.OPENALEX_MAILTO);
 const response=await guardedFetch(url,{redirect:'error',headers:{accept:'application/json','user-agent':'ScholiMetadataHarvest/1.0'},signal:AbortSignal.timeout(5500)},{fetchImpl});
 if(!response.ok)throw Error('Provider unavailable');
 const j=await response.json();
 if(!Array.isArray(j.results)||j.results.length>15)throw Error('Invalid provider data');
 const records=j.results.filter(w=>w?.is_retracted===false&&w.open_access?.is_oa===true).map(w=>fromOpenAlex(w,scope==='ph'?'Philippine institution':'International discovery')).filter(Boolean).map(({title,authors,year,venue,doi,url,landing,license,provider,apa7})=>({kind:'paper',title,authors,year,venue,doi,url,landing,license,provider,apa7}));
 const done=page===MAX_PAGE||j.results.length<15||(Number.isFinite(j.meta?.count)&&page*15>=j.meta.count);
 return {ok:true,topic,scope,page,records,done};
}
