import {readFileSync,writeFileSync} from 'node:fs';
const {intents,config}=JSON.parse(readFileSync(new URL('../public/knowledge_base.json',import.meta.url)));
const {catalog_url,hours,location,email}=config;
const cards=intents.filter(i=>/^[A-L]\d+$/.test(i.id)).map(({id,q,a,cat,aud,src,steps,fu,lab})=>({id,q,a,cat,aud,src,steps,fu,lab}));
writeFileSync(new URL('../public/library-data.mjs',import.meta.url),
 '// Generated from the public LRC guide by scripts/build-library.mjs\nexport const defaults='+JSON.stringify({catalog_url,hours,location,email})+';\nexport const cards='+JSON.stringify(cards,null,1)+';\n');
