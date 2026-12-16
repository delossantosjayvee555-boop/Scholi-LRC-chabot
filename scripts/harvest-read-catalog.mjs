#!/usr/bin/env node
/**
 * Harvest open catalogue metadata into public/read-catalog.json (+ optional SQL for scholi_read.*).
 *   node scripts/harvest-read-catalog.mjs [--out public/read-catalog.json] [--sql harvest.sql] [--pages 2] [--review public/read-reviewed.json] [--candidates review.csv] [--all-ratings]
 * Metadata only. No chapter images or book text are downloaded. Run from your own machine or a scheduled job:
 * sources are rate-limited (Jikan: 3 requests/second), so requests are paced.
 */
import { writeFileSync, renameSync } from 'node:fs';
import { searchSource, applyReview } from '../lib/read/sources.mjs';
import { toSql, normalizeWork } from '../lib/read/schema.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]); };
const out = arg('out', 'public/read-catalog.json'), sqlOut = arg('sql', ''), pages = Math.min(100,Math.max(1,+arg('pages', 25)||25)), school = !arg('all-ratings', false);
const reviewFile = arg('review', 'public/read-reviewed.json'), candOut = arg('candidates', '');
import { existsSync, readFileSync } from 'node:fs';
const reviewed = existsSync(reviewFile) ? JSON.parse(readFileSync(reviewFile, 'utf8')) : {};
const UA = 'SCHOLI-READ-harvest/2.0';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const allPlan = [['mangadex', 'manga'], ['mangadex', 'manhwa'], ['mangadex', 'manhua'], ['mangadex', 'webcomic'], ['mal', 'manga'], ['mal', 'manhwa'], ['mal', 'manhua'], ['mal', 'light-novel'], ['anilist', 'manga'], ['anilist', 'manhwa'], ['anilist', 'manhua'], ['gutenberg', 'novel'], ['gutenberg', 'filipiniana'], ['openlibrary', 'graphic-novel'], ['openlibrary', 'filipiniana']];
const policyFile=arg('policy','read-harvest-policy.json');
const policy=JSON.parse(readFileSync(policyFile,'utf8'));
const allowed=new Set(Object.entries(policy.sources||{}).filter(([k,v])=>v.enabled===true&&v.permissionReference&&k!=='anilist').map(([k])=>k));
const plan=allPlan.filter(([source])=>allowed.has(source));
if(!plan.length)throw Error('No approved bulk metadata providers configured');
const stateFile=arg('checkpoint','read-harvest-checkpoint.json');
const atomic=(path,value)=>{const tmp=path+'.tmp';writeFileSync(tmp,JSON.stringify(value));renameSync(tmp,path);};
const state=existsSync(stateFile)?JSON.parse(readFileSync(stateFile,'utf8')):{next:{}};
const cand=new Map(),byId=new Map(),problems=[];
if(existsSync(out)){const previous=JSON.parse(readFileSync(out,'utf8'));if(!Array.isArray(previous.works))throw Error('Invalid existing snapshot');for(const raw of previous.works){const w=normalizeWork(raw);if(w&&w.source!=='anilist')byId.set(w.id,w);}}
const snapshot=()=>atomic(out,{schema:1,harvestedAt:new Date().toISOString(),works:[...byId.values()]});
let retryAfter=0;
const fetchFn=async(url,init)=>{const r=await fetch(url,{...init,headers:{...(init?.headers||{}),'user-agent':UA},signal:AbortSignal.timeout(20000)});const raw=r.headers.get('retry-after');retryAfter=raw?Math.max(0,Number.isFinite(Number(raw))?Number(raw)*1000:Date.parse(raw)-Date.now()):0;return r;};
for(const [source,kind] of plan){
 const key=source+':'+kind;
 for(let n=0;n<pages;n++){
  const page=state.next[key]||1;retryAfter=0;
  try{
   const ws=applyReview(await searchSource(source,{kind,page,limit:24,schoolMode:false},{fetchFn}),reviewed);
   if(!ws.length){state.next[key]=1;atomic(stateFile,state);break;}
   for(const w of ws){if(w.rating!=='mature'&&w.access==='official-link')cand.set(w.id,w);if(w.rating!=='mature')byId.set(w.id,w);}
   snapshot();state.next[key]=page+1;atomic(stateFile,state);
   console.error(key,page,ws.length);
  }catch(e){problems.push(key+' p'+page+': '+e.message);console.error(problems.at(-1));if(e.status===429&&retryAfter<=60000)await sleep(Math.max(3000,retryAfter));break;}
  await sleep(3000);
 }
}
const works = [...byId.values()];
if (candOut) { const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'; writeFileSync(candOut, ['id,title,kind,rating,official_link,approve(general/teen/mature)', ...[...cand.values()].map(w => [w.id, w.title, w.kind, w.rating, w.links.find(l => l.kind === 'official')?.url].map(q).join(',') + ',')].join('\n')); console.error('Review candidates:', cand.size, '->', candOut); }
snapshot();
if (sqlOut) writeFileSync(sqlOut, toSql(works));
console.error(`Wrote ${works.length} records to ${out}${sqlOut ? ' and ' + sqlOut : ''}. ${problems.length} request(s) failed.`);
process.exit(problems.length || !works.length ? 1 : 0);
