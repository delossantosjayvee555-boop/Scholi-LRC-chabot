import {createReadStream,createWriteStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {normalizeRecord} from '../lib/universal-library.mjs';
const [input,output]=process.argv.slice(2);
if(!input||!output||input===output) throw Error('Usage: node scripts/import-universal-library.mjs works.txt.gz output.jsonl');
const stream=createReadStream(input);
const lines=createInterface({input:input.endsWith('.gz')?stream.pipe(createGunzip()):stream,crlfDelay:Infinity});
const out=createWriteStream(output,{flags:'wx'});
let count=0,skipped=0;
for await(const line of lines){
 let raw;try{raw=JSON.parse(line.split('\t').at(-1));}catch{skipped++;continue;}
 const subjects=Array.isArray(raw.subjects)?raw.subjects.filter(x=>typeof x==='string'):[];
 const s=subjects.join(' ').toLowerCase();
 const kind=['manhua','manhwa','manga','graphic novel','light novel','web novel','comic','filipiniana','nonfiction','fiction'].find(k=>new RegExp('\\b'+k+'s?\\b').test(s))||'unknown';
 const r=normalizeRecord({source:'openlibrary',id:raw.key,title:raw.title,subjects,kind});
 if(!r){skipped++;continue;}
 if(!out.write(JSON.stringify(r)+'\n')) await once(out,'drain');
 count++;
}
out.end();await once(out,'finish');
console.log(JSON.stringify({count,skipped,output}));
