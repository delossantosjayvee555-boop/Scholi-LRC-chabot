import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewedPages, searchCuratedKnowledge } from '../lib/knowledge/search.mjs';
import { institutionalSearch, dedupeSources, apaRuns, runsText } from '../lib/references.mjs';

test('reviewed sources retain priority, topic aliases expand coverage without duplicates', () => {
  const water = {title:'Water cycle', topic:/water cycle/i};
  const cell = {title:'The cell cycle', topic:/mitosis/i};
  assert.deepEqual(reviewedPages([water,cell], 'mitosis hydrological cycle'), [cell,water]);
  assert.deepEqual(reviewedPages([water], 'water cycle siklo ng tubig'), [water]);
  assert.deepEqual(reviewedPages([cell], 'football'), []);
});

test('institutional search uses a fixed reviewed URL and real paragraph for a new subject', async t => {
  const passage = 'The hydrological cycle describes the movement of water between oceans, rivers, land and the atmosphere through evaporation and precipitation.';
  let url;
  t.mock.method(globalThis,'fetch',async u=>{
    url = String(u);
    return new Response('<main><p>'+passage+'</p></main>',{headers:{'Content-Type':'text/html'}});
  });
  const hits = await institutionalSearch('hydrological cycle',['hydrological','cycle']);
  assert.equal(url,'https://www.usgs.gov/special-topics/water-science-school/water-cycle');
  assert.equal(hits[0].text,passage);
});

const embed = async () => Array(1536).fill(0.02);
test('approved best-chunk search binds filters and feeds existing deduplication and APA', async () => {
  let sql, args;
  const record = {identifier:'doi:10.1234/test', creator:['NASA'], title:'Planet data', type:'Article',
    year:2023, excerpt:'Title: Planet data\nCreator: NASA\nDate: 2023\n\nObservations of Mars.'};
  const hits = await searchCuratedKnowledge('Mars',{creator:'A%',from:2020,to:2025},{
    embed, query:async (q,a)=>{sql=q;args=a;return [record,{...record,identifier:'javascript:bad'}];}
  });
  assert.match(sql,/WHERE r.is_approved/);
  assert.match(sql,/DISTINCT ON/);
  assert.deepEqual(args.slice(1),[null,'A\\%',null,2020,2025,0.65,5]);
  assert.equal(hits.length,1);
  assert.equal(hits[0].text,'Observations of Mars.');
  assert.equal(dedupeSources([...hits,...hits]).length,1);
  assert.match(runsText(apaRuns(hits[0])),/https:\/\/doi.org\/10.1234\/test/);
});

test('unavailable database, bad vector or no matches leaves external retrieval intact', async () => {
  for (const services of [{embed,query:async()=>{throw Error()}},{embed:async()=>[],query:async()=>[]},{embed,query:async()=>[]}])
    assert.deepEqual(await searchCuratedKnowledge('rain',{},services),[]);
});
