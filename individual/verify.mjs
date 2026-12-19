import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import './api/service.mjs';
for(const file of ['knowledge_base.json','library-data.mjs'])assert(!existsSync('public/'+file));
for(const dir of ['public','lib','handlers','api']){
 for(const file of readdirSync(dir,{recursive:true})){
  if(!/\.(html|m?js|css|json|svg)$/.test(file)||file.startsWith('vendor/'))continue;
  const s=readFileSync(dir+'/'+file,'utf8');
  assert(!/\bssam\b|gslibrary|scholastica|121\.58\.237|professionalreadinglist|Gate 3|firebasedatabase\.app|script\.google\.com\/macros|BEGIN PRIVATE KEY/i.test(s),file);
  if(file.endsWith('.html'))for(const [,code] of s.matchAll(/<script(?![^>]*\b(?:src|type)=)[^>]*>([\s\S]*?)<\/script>/gi)){
   new Script(code,{filename:file});
  }
 }
}
const html=readFileSync('public/index.html','utf8');
for(const id of ['chatGate','chatExit','chatUsage','staffDesk','fbGrid','chatcard'])assert(html.includes('id="'+id+'"'),id);
