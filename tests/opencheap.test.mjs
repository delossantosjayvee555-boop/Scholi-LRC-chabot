import test from 'node:test';
import assert from 'node:assert/strict';
import images, { safeSvg } from '../api/images.mjs';
import metadata from '../api/metadata.mjs';
import academic from '../api/academic.mjs';
import * as chat from '../api/[...path].mjs';

const mk = () => ({ headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b); } });
async function withAI(reply, fn) {
  const real = globalThis.fetch, calls = [];
  delete process.env.OPENAI_API_KEY;
  process.env.OPENCHEAP_API_KEY = 'test-key';
  globalThis.fetch = async (u, o) => { calls.push({ url: String(u), body: o?.body && JSON.parse(o.body) }); return new Response(JSON.stringify({ choices: [{ message: { content: reply } }] }), { status: 200 }); };
  try { await fn(calls); } finally { globalThis.fetch = real; delete process.env.OPENCHEAP_API_KEY; }
}
const run = async (h, body) => { const res = mk(); await h({ method: 'POST', headers: { 'x-forwarded-for': String(Math.random()) }, body }, res); return res; };

test('subject help uses OpenCheap', () => withAI('Plants make food.', async (calls) => {
  const r = await run(academic, { action: 'curriculum', question: 'What is photosynthesis?' });
  assert.equal(r.body.answer, 'Plants make food.');
  assert.equal(calls[0].url, 'https://api.opencheap.si/v1/chat/completions');
  assert.equal(calls[0].body.model, 'opencheap/claude-sonnet-5');
}));
test('indexing and abstracting parses JSON', () => withAI('Here: {"abstract":"ok"}', async () => {
  const r = await run(metadata, { action: 'abstract-index', title: 't', abstract: 'some text' });
  assert.equal(r.body.result.abstract, 'ok');
}));
test('visual learning returns a safe SVG', () => withAI(JSON.stringify({title:'Water cycle',layout:'cycle',items:[{label:'Evaporation',detail:'Water becomes vapor.'},{label:'Rain',detail:'Water falls to Earth.'}]} ), async () => {
  const r = await run(images, { prompt: 'water cycle diagram' });
  assert.equal(r.body.mime, 'image/svg+xml');
}));
test('unsafe SVG is rejected', () => {
  assert.equal(safeSvg('<svg><script>x()</script></svg>'), null);
  assert.equal(safeSvg('<svg onload="x()"></svg>'), null);
  assert.equal(safeSvg('<svg><image href="https://x.test/a.png"/></svg>'), null);
  assert.equal(safeSvg('<svg><animate attributeName="href"/></svg>'),null);
  assert.equal(safeSvg('<svg><rect fill="url(https://evil.test/a)"/></svg>'),null);
  assert.equal(safeSvg('<svg><g style="background:red"/></svg>'),null);
  assert.equal(safeSvg('<svg><rect x="1" y="2" width="8" height="8" fill="#abc"/></svg>').includes('xmlns'),true);
});
test('main chatbot reports library knowledge', async () => {
  const j = await (await chat.GET(new Request('http://x/api/health'))).json();
  assert.ok(j.ok && j.cards > 0);
});

test('structured AI illustration renderer validates content and escapes markup',async()=>{
 const {renderGeneratedDiagram}=await import('../lib/images/generated-diagram.mjs');
 const valid={title:'Water cycle',layout:'flow',items:[{label:'Sun',detail:'Warms the water.'},{label:'Clouds',detail:'Water vapor cools.'}]};
 const svg=renderGeneratedDiagram(JSON.stringify(valid));assert.match(svg,/<svg/);assert.match(svg,/Water cycle/);
 assert.equal(renderGeneratedDiagram('<svg><script>evil</script></svg>'),null);
 assert.equal(renderGeneratedDiagram(JSON.stringify({...valid,items:[valid.items[0]]})),null);
 const escaped=renderGeneratedDiagram(JSON.stringify({...valid,title:'<script>bad</script>'}));assert.doesNotMatch(escaped,/<script>/);assert.match(escaped,/&lt;script&gt;/);
});
