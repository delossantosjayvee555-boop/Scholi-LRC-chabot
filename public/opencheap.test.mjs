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
test('visual learning renders model JSON into a safe SVG', () => withAI(JSON.stringify({ title: 'Water cycle', layout: 'cycle', items: [{ label: 'Evaporation', detail: 'Heat turns water into vapour.' }, { label: 'Condensation', detail: 'Vapour cools into clouds.' }, { label: 'Precipitation', detail: 'Water falls as rain or snow.' }] }), async () => {
  const r = await run(images, { prompt: 'water cycle diagram' });
  assert.equal(r.body.mime, 'image/svg+xml');
  const svg = Buffer.from(r.body.image_data, 'base64').toString();
  assert.match(svg, /^<svg /); assert.doesNotMatch(svg, /<script|onload|https?:\/\/(?!www\.w3\.org)/i);
}));
test('visual learning refuses raw model-written SVG', () => withAI('```svg\n<svg viewBox="0 0 9 9"><text>Hi</text></svg>\n```', async () => {
  const r = await run(images, { prompt: 'water cycle diagram' });
  assert.equal(r.body.ok, false);
}));
test('unsafe SVG is rejected', () => {
  assert.equal(safeSvg('<svg><script>x()</script></svg>'), null);
  assert.equal(safeSvg('<svg onload="x()"></svg>'), null);
  assert.equal(safeSvg('<svg><image href="https://x.test/a.png"/></svg>'), null);
});
test('main chatbot reports library knowledge', async () => {
  const j = await (await chat.GET(new Request('http://x/api/health'))).json();
  assert.ok(j.ok && j.cards > 0);
});
