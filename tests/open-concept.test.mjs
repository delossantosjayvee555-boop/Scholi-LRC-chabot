import test from 'node:test';
import assert from 'node:assert/strict';
import {facetQueries,pickRelevant,searchFull,relatedPages,crawlTopic,deepenRecords} from '../lib/research/open-concept.mjs';
import {guardedFetch,PUBLIC_API_HOSTS} from '../lib/security/safe-url.mjs';

const long=(t)=>t+' '+'This sentence adds enough length to be treated as a real paragraph of the article. ';
function wikiFake(log=[]){
  return async(input,init)=>{
    const u=new URL(String(input));log.push(u.hostname+' '+(u.searchParams.get('gsrsearch')||u.searchParams.get('titles')||''));
    assert.equal(init.redirect,'manual');assert.match(init.headers['user-agent'],/Scholi/);
    const page=(title,extract,revid=7)=>({title,extract,revisions:[{revid,timestamp:'2026-01-02T00:00:00Z'}],index:1});
    const q=u.searchParams.get('gsrsearch')||'';
    if(u.hostname==='en.wikipedia.org'&&q.startsWith('morelike:'))return Response.json({query:{pages:[page('Related thing',long('Related thing is connected to volcano research and eruption monitoring.'),8),page('Volcano',long('self'))]}});
    if(u.hostname==='en.wikipedia.org')return Response.json({query:{pages:[page('Volcano',long('A volcano is an opening in the crust.')+'\n\n'+long('Volcanoes are classified into shield volcanoes, stratovolcanoes and cinder cones.')+'\n\nReferences\n\n'+long('Not wanted'))]}});
    if(u.hostname==='en.wikibooks.org')return Response.json({query:{pages:[page('Geology/Volcanoes',long('Volcanoes in geology textbooks are studied by type and eruption style.'),9)]}});
    if(u.hostname==='en.wikiversity.org')return new Response('',{status:503});
    return new Response('',{status:404});
  };
}
test('facet queries widen a broad subject by answer shape, never exceed three, and never return the bare subject',()=>{
  assert.deepEqual(facetQueries('volcanoes','list'),['volcanoes types','volcanoes classification','volcanoes categories']);
  assert.ok(facetQueries('online learning','pros_cons').includes('online learning advantages'));
  assert.ok(facetQueries('reading','examples',{filipino:true}).length<=3);
  assert.deepEqual(facetQueries('','list'),[]);assert.deepEqual(facetQueries('a very long subject with way too many words in it to expand sensibly','list'),[]);
  for(const shape of ['list','examples','comparison','pros_cons','timeline','steps','details','synthesis','opinion','scenario','why','how','summary','what','quantity'])assert.ok(facetQueries('topic',shape).every(q=>q.toLowerCase()!=='topic'));
});
test('pickRelevant keeps relevant paragraphs and drops reference sections',()=>{
  const out=pickRelevant(long('Intro about volcanoes.')+'\n'+long('Unrelated cooking paragraph.')+'\n'+long('Shield volcanoes are broad.')+'\nReferences\n'+long('Bibliography junk here.'),['shield volcanoes']);
  assert.match(out,/Shield volcanoes/);assert.doesNotMatch(out,/Bibliography/);
});
test('searchFull reads the whole article and returns records in the retrieve() shape',async()=>{
  const r=await searchFull('en.wikipedia.org','Wikipedia','wikipedia','volcano',['volcano','types'],{fetchImpl:wikiFake()});
  assert.equal(r.length,1);assert.equal(r[0].type,'wikipedia');assert.match(r[0].url,/^https:\/\/en\.wikipedia\.org\/w\/index\.php\?title=Volcano&oldid=7$/);assert.match(r[0].text,/shield volcanoes/);assert.doesNotMatch(r[0].text,/Not wanted/);assert.equal(r[0].deep,true);
});
test('crawlTopic reads the article, one hop of related pages and open textbooks, within a page cap, and survives a failing host',async()=>{
  const log=[];
  const r=await crawlTopic('volcano',['volcano'],{fetchImpl:wikiFake(log),maxPages:6,budgetMs:3000});
  assert.deepEqual(r.records.map(x=>x.title).sort(),['Geology/Volcanoes','Related thing','Volcano'].sort());
  assert.ok(r.failed.includes('Wikiversity'));assert.ok(log.some(l=>l.includes('morelike:Volcano')));
  assert.ok(log.every(l=>/^(en\.wikipedia\.org|en\.wikibooks\.org|en\.wikiversity\.org) /.test(l)));
  const capped=await crawlTopic('volcano',['volcano'],{fetchImpl:wikiFake(),maxPages:2,budgetMs:3000});assert.equal(capped.records.length,2);
  const noHop=await crawlTopic('volcano',['volcano'],{fetchImpl:wikiFake(log),hops:0,textbooks:false});assert.deepEqual(noHop.records.map(x=>x.title),['Volcano']);
});
test('crawlTopic respects its time budget and returns what it has',async()=>{
  const slow=async()=>{await new Promise(r=>setTimeout(r,2500));return Response.json({query:{pages:[]}});};
  const t=Date.now();const r=await crawlTopic('volcano',['volcano'],{fetchImpl:slow,budgetMs:600});
  assert.ok(Date.now()-t<2000);assert.deepEqual(r.records,[]);
});
test('deepenRecords replaces a lead paragraph with the longer relevant article text and keeps the lead on failure',async()=>{
  const lead=[{type:'wikipedia',provider:'Wikipedia',title:'Volcano',url:'https://en.wikipedia.org/x',text:'A volcano is an opening in the crust.'}];
  const out=await deepenRecords(lead,['volcano'],{fetchImpl:wikiFake()});assert.match(out[0].text,/shield volcanoes/);assert.equal(out[0].deep,true);
  const kept=await deepenRecords(lead,['volcano'],{fetchImpl:async()=>{throw new Error('down');}});assert.equal(kept[0].text,lead[0].text);
});
test('the crawler can only reach allowlisted HTTPS hosts and every redirect is re-checked',async()=>{
  assert.ok(PUBLIC_API_HOSTS.includes('wikibooks.org')&&PUBLIC_API_HOSTS.includes('wikiversity.org'));
  await assert.rejects(()=>guardedFetch('http://en.wikipedia.org/w/api.php',{}, {fetchImpl:async()=>new Response('')}),/HTTPS/);
  await assert.rejects(()=>guardedFetch('https://evil.example/x',{}, {fetchImpl:async()=>new Response('')}),/allowlist/);
  await assert.rejects(()=>guardedFetch('https://en.wikipedia.org/w',{}, {fetchImpl:async()=>new Response('',{status:302,headers:{location:'https://169.254.169.254/latest'}})}),/disallowed host/);
});
test('relatedPages excludes the page itself',async()=>{
  const r=await relatedPages('Volcano',['volcano'],{fetchImpl:wikiFake()});assert.deepEqual(r.map(x=>x.title),['Related thing']);
});
