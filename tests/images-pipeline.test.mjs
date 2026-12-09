import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLicense, isAllowed } from '../lib/images/license.mjs';
import { selectVisuals, safeImageUrl, imageId } from '../lib/images/select.mjs';
import { PROVIDERS, providersFor } from '../lib/images/providers.mjs';
import { buildVisuals } from '../lib/pipeline/visuals.mjs';
import { saveSettings, reportImage, DEFAULTS } from '../lib/images/store.mjs';

const plan = { queries: ['photosynthesis diagram'], label: 'photosynthesis diagram', subject: 'Science', provider: 'general' };
const good = { source_repository: 'Wikimedia Commons', title: 'Photosynthesis diagram', creator: 'A. Cruz', description: 'Diagram of photosynthesis in a leaf', keywords: ['photosynthesis'], original_source_url: 'https://commons.wikimedia.org/wiki/File:Photosynthesis.svg', image_url: 'https://upload.wikimedia.org/x/Photosynthesis.svg.png', license: 'CC BY-SA 4.0', license_version: '4.0', mime: 'image/svg+xml' };

test('licenses: recognises open ones, rejects unknown and NC/ND by default', () => {
  assert.equal(normalizeLicense('https://creativecommons.org/publicdomain/zero/1.0/').code, 'cc0');
  assert.equal(normalizeLicense('CC BY-SA 4.0').code, 'by-sa');
  assert.equal(normalizeLicense('https://creativecommons.org/licenses/by/4.0/').code, 'by');
  assert.equal(normalizeLicense('All rights reserved'), null);
  assert.equal(normalizeLicense(''), null);
  assert.equal(isAllowed(normalizeLicense('CC BY-NC 4.0')), false);
  assert.equal(isAllowed(normalizeLicense('CC BY-NC 4.0'), { allowNc: true }), true);
  assert.equal(isAllowed(normalizeLicense('CC BY-ND 2.0')), false);
});
test('selection keeps only verified, relevant, safe images and keeps attribution', () => {
  const bad = [
    { ...good, title: 'No licence photosynthesis diagram', license: '', image_url: 'https://upload.wikimedia.org/a.png' },
    { ...good, title: 'NC photosynthesis diagram', license: 'CC BY-NC 4.0', image_url: 'https://upload.wikimedia.org/b.png' },
    { ...good, title: 'Evil host photosynthesis diagram', image_url: 'https://evil.example.com/c.png' },
    { ...good, title: 'Plain http photosynthesis diagram', image_url: 'http://upload.wikimedia.org/d.png' },
    { ...good, title: 'Unrelated cat', description: 'cat', keywords: [], image_url: 'https://upload.wikimedia.org/e.png' },
  ];
  const r = selectVisuals([...bad, good, { ...good }], plan, { max: 2 });
  assert.equal(r.visuals.length, 1);
  const v = r.visuals[0];
  assert.equal(v.license_code, 'by-sa'); assert.match(v.attribution_text, /A\. Cruz/); assert.equal(v.ai_generated, false); assert.equal(v.verification_status, 'license_verified'); assert.match(v.image_id, /^img_[a-f0-9]{16}$/);
  assert.deepEqual([r.stats.noLicense, r.stats.disallowedLicense, r.stats.badUrl, r.stats.lowRelevance, r.stats.duplicate], [1, 1, 2, 1, 1]);
});
test('flagged and rejected images are excluded', () => {
  const id = imageId(good);
  assert.equal(selectVisuals([good], plan, { flagged: new Set([id]) }).visuals.length, 0);
  assert.equal(selectVisuals([good], plan, { rejected: new Set([id]) }).visuals.length, 0);
});
test('url safety', () => { assert.equal(safeImageUrl('https://upload.wikimedia.org/a.png'), true); assert.equal(safeImageUrl('https://user:pw@upload.wikimedia.org/a.png'), false); assert.equal(safeImageUrl('https://upload.wikimedia.org.evil.com/a.png'), false); assert.equal(safeImageUrl('javascript:alert(1)'), false); });

// Fixtures follow each provider's documented response shape. They are NOT recordings of live responses.
const wikiFixture = { query: { pages: { 1: { title: 'File:Photosynthesis diagram.svg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/t.png', url: 'https://upload.wikimedia.org/o.svg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Photosynthesis_diagram.svg', mime: 'image/svg+xml', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: '<a href="x">Jane</a> &amp; Co' }, ImageDescription: { value: '<b>Photosynthesis</b> in a leaf' } } }] }, 2: { title: 'File:Logo.png', imageinfo: [{ url: 'https://upload.wikimedia.org/l.png', extmetadata: { NonFree: { value: 'true' } } }] } } } };
const openverseFixture = { results: [{ id: 'abc', title: 'Photosynthesis', creator: 'Bob', license: 'by', license_version: '2.0', license_url: 'https://creativecommons.org/licenses/by/2.0/', foreign_landing_url: 'https://www.flickr.com/photos/1', thumbnail: 'https://api.openverse.org/v1/images/abc/thumb/', source: 'flickr', tags: [{ name: 'photosynthesis' }] }] };
const nasaFixture = { collection: { items: [{ data: [{ nasa_id: 'PIA1', title: 'Solar system planets', description: 'planets of the solar system', center: 'JPL', keywords: ['planets'] }], links: [{ href: 'https://images-assets.nasa.gov/image/PIA1/PIA1~thumb.jpg', render: 'image' }] }] } };
const fakeFetch = (map) => async (url) => { const u = String(url); const hit = Object.entries(map).find(([k]) => u.includes(k)); if (!hit) return { ok: false, status: 404, json: async () => ({}) }; if (hit[1] instanceof Error) throw hit[1]; return { ok: true, status: 200, json: async () => hit[1] }; };

test('providers parse documented response shapes', async () => {
  const w = await PROVIDERS.wikimedia.search('photosynthesis', { fetchImpl: fakeFetch({ 'commons.wikimedia.org': wikiFixture }) });
  assert.equal(w.length, 1); assert.equal(w[0].creator, 'Jane & Co'); assert.equal(w[0].description, 'Photosynthesis in a leaf');
  const o = await PROVIDERS.openverse.search('photosynthesis', { fetchImpl: fakeFetch({ 'openverse.org': openverseFixture }) });
  assert.equal(o[0].license_version, '2.0');
  const n = await PROVIDERS.nasa.search('solar system', { fetchImpl: fakeFetch({ 'images-api.nasa.gov': nasaFixture }) });
  assert.match(n[0].original_source_url, /images\.nasa\.gov\/details\/PIA1/);
});
test('keyed providers stay off without keys; nasa leads for astronomy', () => {
  delete process.env.SMITHSONIAN_API_KEY; delete process.env.EUROPEANA_API_KEY;
  assert.deepEqual(providersFor({ provider: 'history' }), ['wikimedia', 'openverse']);
  assert.equal(providersFor({ provider: 'nasa' })[0], 'nasa');
  process.env.SMITHSONIAN_API_KEY = 'k'; assert.ok(providersFor({ provider: 'history' }).includes('smithsonian')); delete process.env.SMITHSONIAN_API_KEY;
  assert.deepEqual(providersFor({ provider: 'general' }, { disabledProviders: ['openverse'] }), ['wikimedia']);
});
test('pipeline: finds a verified image for photosynthesis', async () => {
  await saveSettings({ ...DEFAULTS });
  const r = await buildVisuals({ text: 'How does photosynthesis work?', audience:'teacher', fetchImpl: fakeFetch({ 'commons.wikimedia.org': wikiFixture, 'openverse.org': openverseFixture }) });
  assert.equal(r.needed, true); assert.ok(r.visuals.length >= 1); assert.equal(r.generate, null);
  assert.ok(r.visuals.every((v) => v.license && v.attribution_text && v.ai_generated === false));
});
test('pipeline: follow-up "show me a diagram" uses earlier topic', async () => {
  const H = [{ role: 'user', content: 'How does photosynthesis work?' }, { role: 'assistant', content: 'Plants make sugar.' }];
  const r = await buildVisuals({ text: 'Can you show me a diagram?', audience:'teacher', history: H, fetchImpl: fakeFetch({ 'commons.wikimedia.org': wikiFixture }) });
  assert.equal(r.followup, true); assert.equal(r.plan.topicId, 'photosynthesis'); assert.ok(r.visuals.length >= 1);
});
test('pipeline: no visual for hours; offline providers fall back to a diagram offer, never an error', async () => {
  assert.equal((await buildVisuals({ text: 'What are your library hours?' })).needed, false);
  const down = fakeFetch({ 'commons.wikimedia.org': new Error('network'), 'openverse.org': new Error('network') });
  const r = await buildVisuals({ text: 'Show me the plant cell', audience:'teacher', generationStatusFn:async s=>({available:s.generationEnabled}), fetchImpl: down });
  assert.deepEqual(r.visuals, []); assert.equal(r.generate.available, true); assert.equal(r.generate.auto, false);
});
test('pipeline: Dewey goes straight to an original diagram offer; generation can be switched off', async () => {
  await saveSettings({ ...DEFAULTS });
  const r = await buildVisuals({ text: 'How does the Dewey Decimal Classification organize books?', audience:'teacher', generationStatusFn:async s=>({available:s.generationEnabled}), fetchImpl: async () => { throw new Error('should not search'); } });
  assert.equal(r.generate.reason, 'diagram-topic');
  await saveSettings({ ...DEFAULTS, generationEnabled: false });
  assert.equal((await buildVisuals({ text: 'How does the Dewey Decimal Classification organize books?', audience:'teacher', generationStatusFn:async s=>({available:s.generationEnabled}) })).generate, null);
  await saveSettings({ ...DEFAULTS });
});
test('pipeline: reported images get hidden after the threshold', async () => {
  await saveSettings({ ...DEFAULTS, reportsToHide: 1 });
  const id = selectVisuals([good], plan).visuals[0].image_id;
  await reportImage(id, 'wrong', 1);
  assert.equal(selectVisuals([good], plan, { flagged: new Set([id]) }).visuals.length, 0);
  await saveSettings({ ...DEFAULTS });
});

test('learners get original clear labelled classroom diagram instead of advanced imagery',async()=>{
 const r=await buildVisuals({text:'Explain photosynthesis and show me a labeled diagram.',fetchImpl:async()=>{throw Error('No external retrieval expected')},generationStatusFn:async()=>({available:false})});
 assert.equal(r.diagram.kind,'classroom-diagram');assert.match(r.diagram.alt,/Sunlight.*Water.*Carbon dioxide/);
 assert.match(Buffer.from(r.diagram.image_data,'base64').toString(),/<svg/);assert.match(r.diagram.source_url,/openstax/);assert.equal(r.generate,null);
 const advanced={...good,title:'Photosynthesis electron transport chain',description:'Photosystem II photosynthesis diagram'};
 assert.equal(selectVisuals([advanced],{...plan,young:true}).visuals.length,0);
 assert.equal(selectVisuals([advanced],{...plan,young:false}).visuals.length,1);
});
test('all classroom diagram templates are labelled and self-contained',async()=>{
 const {classroomDiagram}=await import('../lib/pipeline/classroom.mjs');
 for(const id of ['photosynthesis','water-cycle','solar-system','plant-cell','dewey']){
  const d=classroomDiagram(id);assert.ok(d.alt.length>20);assert.match(d.source_url,/^https:/);
  const svg=Buffer.from(d.image_data,'base64').toString();assert.match(svg,/<svg.*<\/svg>/s);assert.doesNotMatch(svg,/<script|<foreignObject|<image/i);
 }
});
test('explicit open image requests retrieve attributed external visuals without paid AI', async () => {
  await saveSettings({...DEFAULTS});
  let generationCalls=0;
  const r=await buildVisuals({text:'Show photos of photosynthesis',noAI:true,preferOpen:true,fetchImpl:fakeFetch({'commons.wikimedia.org':wikiFixture,'openverse.org':openverseFixture}),generationStatusFn:async()=>{generationCalls++;return {available:true}}});
  assert.ok(r.visuals.length>=1);assert.equal(r.diagram,undefined);assert.equal(r.generate,null);assert.equal(generationCalls,0);
  assert.ok(r.visuals.every(v=>v.attribution_text&&v.verification_status==='license_verified'));
});
