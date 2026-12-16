import test from 'node:test';
import assert from 'node:assert/strict';
import {deepResearch,adapters} from '../lib/pipeline/deep-research.mjs';

const retrieveFn=async()=>({sources:[]});
const topic='plant growth';
const source={title:'Plants',url:'https://example.edu/',snippet:'Plants require water.'};

test('existing web evidence skips paid search',async()=>{
 let calls=0;
 await deepResearch(topic,{retrieveFn,web:{other:async()=>[source],firecrawl:async()=>{calls++;return []}}});
 assert.equal(calls,0);
});

test('missing key, v2 fallback and exhausted credits',async t=>{
 const old=process.env.FIRECRAWL_API_KEY;
 t.after(()=>{if(old===undefined)delete process.env.FIRECRAWL_API_KEY;else process.env.FIRECRAWL_API_KEY=old});
 delete process.env.FIRECRAWL_API_KEY;
 let status=200;
 const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({data:{web:[{...source,markdown:source.snippet}]}},{status}));
 const run=()=>deepResearch(topic,{retrieveFn,web:{firecrawl:adapters.firecrawl}});
 await run();
 assert.equal(mock.mock.callCount(),0);
 process.env.FIRECRAWL_API_KEY='test-only';
 const result=await run();
 assert.equal(result.sources[0].verified,false);
 const [url,opts]=mock.mock.calls[0].arguments;
 assert.equal(url,'https://api.firecrawl.dev/v2/search');
 assert.equal(JSON.parse(opts.body).limit,1);
 status=402;
 const empty=await run();
 assert.equal(empty.sources.length,0);
 assert.doesNotMatch(JSON.stringify(empty),/test-only/);
});
