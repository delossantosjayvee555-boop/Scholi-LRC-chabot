// Public OpenAlex bibliographic metadata only. Never persist search terms from users.
import {writeFile} from 'node:fs/promises';
import {harvestMetadata,HARVEST_TOPICS} from '../lib/research/metadata-harvest.mjs';
import {suspect} from '../lib/research/discovery.mjs';
const works=new Map();
for(const topic of Object.keys(HARVEST_TOPICS)){
 for(const scope of ['ph','global']){
   const {records}=await harvestMetadata({topic,scope,page:1},{seed:true});
   for(const r of records){
     if(!r.doi||suspect(r)||!r.year||!r.authors.length||r.authors.length>=20)continue;
     const {doi,title,year,authors,venue}=r;
     works.set(doi,{doi,title,year,authors,venue});
   }
 }
}
if(works.size<50)throw Error('Incomplete seed. Retain previous snapshot.');
await writeFile(new URL('../lib/knowledge/search-seed.json',import.meta.url),JSON.stringify([...works.values()],null,1)+'\n');
console.log(works.size,'OpenAlex records');
