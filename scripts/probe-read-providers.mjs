// Connectivity diagnostic for Read Studio providers. A 2xx alone is NOT success: each probe also verifies the payload identity.
const UA={'user-agent':'SCHOLI-Nexus connectivity diagnostic/1.0'};
export const PROBES={
  mangadex:{url:'https://api.mangadex.org/manga?limit=1&contentRating[]=safe',ok:j=>j?.result==='ok'&&Array.isArray(j.data)&&j.data.length===1&&j.data[0].type==='manga'},
  jikan:{url:'https://api.jikan.moe/v4/manga/1',ok:j=>j?.data?.mal_id===1},
  anilist:{url:'https://graphql.anilist.co',init:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'{Media(id:30002,type:MANGA){id}}'})},ok:j=>j?.data?.Media?.id===30002},
  wikidata:{url:'https://www.wikidata.org/wiki/Special:EntityData/Q8274.json',ok:j=>!!j?.entities?.Q8274}
};
export async function probe(name,{url,init={},ok},fetchImpl=fetch){
  const start=Date.now();
  try{
    const r=await fetchImpl(url,{...init,headers:{...UA,...(init.headers||{})},signal:AbortSignal.timeout(12000)});
    let body=null;try{body=await r.json();}catch{}
    return{provider:name,status:r.status,reachable:true,identityVerified:r.ok&&ok(body),ms:Date.now()-start};
  }catch(e){return{provider:name,reachable:false,identityVerified:false,error:e.name,cause:e.cause?.code||e.cause?.message||String(e.message).slice(0,120),ms:Date.now()-start};}
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
  const results=await Promise.all(Object.entries(PROBES).map(([n,p])=>probe(n,p)));
  for(const r of results)console.log(JSON.stringify(r));
  process.exitCode=results.every(r=>r.identityVerified)?0:1;
}
