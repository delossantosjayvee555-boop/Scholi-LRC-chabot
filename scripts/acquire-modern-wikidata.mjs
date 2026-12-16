import {writeFileSync,readFileSync,existsSync,renameSync} from 'node:fs';
import {importBindings,mergeCatalog} from './import-wikidata-catalog.mjs';
const out=process.argv[2]||'public/read-modern-catalog.json';
const prior=existsSync(out)?JSON.parse(readFileSync(out,'utf8')).works:[];
let works=prior;const counts={};let failed=0;
for(const [kind,term,target] of [['manga','manga',4000],['manhwa','manhwa',3000],['manhua','manhua',3000]]){
 try{
 const q='SELECT DISTINCT ?item ?itemLabel ?authorLabel WHERE { ?class rdfs:label "'+term+'"@en. { ?item wdt:P31 ?class. } UNION { ?item wdt:P136 ?class. } OPTIONAL { ?item wdt:P50 ?author. } SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". } } LIMIT '+target;
 const u=new URL('https://query.wikidata.org/sparql');u.searchParams.set('query',q);u.searchParams.set('format','json');
 const r=await fetch(u,{headers:{accept:'application/sparql-results+json','user-agent':'SCHOLI-Nexus/1.0 (https://scholinexus.com)'},signal:AbortSignal.timeout(90000)});
 if(!r.ok)throw Error('HTTP '+r.status);
 const incoming=importBindings(await r.json(),kind);if(!incoming.length)throw Error('No records');
 works=mergeCatalog(works,incoming).map(w=>{const fresh=incoming.find(x=>x.id===w.id);return fresh&&fresh.creators.length&&!w.creators.length?{...w,creators:fresh.creators}:w;});counts[kind]=incoming.length;
 }catch(e){failed++;console.error(kind,e.message);}
}
if(!works.length)throw Error('No modern records acquired');
writeFileSync(out+'.tmp',JSON.stringify({schema:1,works}));renameSync(out+'.tmp',out);
console.log(JSON.stringify({counts,total:works.length,failed}));
if(failed)process.exitCode=1;
