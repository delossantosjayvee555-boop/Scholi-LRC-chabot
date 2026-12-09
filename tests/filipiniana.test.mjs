import test from 'node:test';
import assert from 'node:assert/strict';
import { licenseLabel, fromOpenAlex, fromCommons, fromArchive, fromDoaj, dedupe, browseFilipiniana, diagnostics } from '../lib/research/filipiniana.mjs';
import { filipiniana } from '../lib/research/rtk-api.mjs';
import { POST } from '../api/gateway.mjs';

const WORK = { id: 'https://openalex.org/W1', title: 'Dengue vaccine acceptance in Marikina', publication_year: 2021, doi: 'https://doi.org/10.1234/ABC',
  open_access: { oa_url: 'https://example.ph/p.pdf' }, primary_location: { source: { display_name: 'Acta Medica Philippina' }, landing_page_url: 'https://example.ph/p', license: 'cc-by' },
  authorships: [{ author: { display_name: 'Maria Santos' }, institutions: [{ display_name: 'University of the Philippines', country_code: 'PH' }] }, { author: { display_name: 'Juan dela Cruz' }, institutions: [{ display_name: 'Elsewhere U', country_code: 'US' }] }],
  abstract_inverted_index: { Parents: [0], accepted: [1], the: [2], vaccine: [3] } };
const PAGE = (lic, mime = 'image/jpeg') => ({ title: 'File:Map_of_Manila_1899.jpg', index: 1, imageinfo: [{ mime, thumburl: 'https://upload.wikimedia.org/x.jpg', url: 'https://upload.wikimedia.org/full.jpg', descriptionshorturl: 'https://commons.wikimedia.org/w/index.php?curid=1',
  extmetadata: { LicenseShortName: { value: lic }, Artist: { value: '<a href="x">US Army</a>' }, DateTimeOriginal: { value: '1899' }, ImageDescription: { value: 'A map' } } }] });

test('licence filter accepts CC0, public domain and CC BY only; BY-SA needs the opt-in', () => {
  assert.equal(licenseLabel('CC BY 4.0'), 'CC BY 4.0'); assert.equal(licenseLabel('Public domain'), 'Public domain'); assert.equal(licenseLabel('CC0'), 'CC0');
  for (const bad of ['CC BY-SA 4.0', 'CC BY-NC 4.0', 'CC BY-ND 2.0', 'All rights reserved', '']) assert.equal(licenseLabel(bad), null, bad);
  process.env.ALLOW_SHARE_ALIKE = 'true';
  try { assert.equal(licenseLabel('CC BY-SA 4.0'), 'CC BY-SA 4.0'); assert.equal(licenseLabel('CC BY-NC-SA 4.0'), null); } finally { delete process.env.ALLOW_SHARE_ALIKE; }
});
test('OpenAlex work becomes a record with PH institutions, rebuilt abstract and an APA 7 reference', () => {
  const r = fromOpenAlex(WORK, 'tag');
  assert.equal(r.abstract, 'Parents accepted the vaccine'); assert.deepEqual(r.phInstitutions, ['University of the Philippines']); assert.equal(r.doi, '10.1234/abc');
  assert.match(r.apa7, /Santos, M\./); assert.match(r.apa7, /doi\.org\/10\.1234\/abc/); assert.match(r.intext, /Santos & dela Cruz|Santos/); assert.equal(r.evidence, 'abstract');
});
test('Commons images need an allowed licence and a real image type; the credit is kept as written', () => {
  assert.equal(fromCommons(PAGE('CC BY-SA 4.0')), null); assert.equal(fromCommons(PAGE('CC BY 4.0', 'application/pdf')), null);
  const r = fromCommons(PAGE('Public domain')); assert.equal(r.kind, 'image'); assert.equal(r.title, 'Map of Manila 1899'); assert.deepEqual(r.authors, [{ name: 'US Army' }]); assert.match(r.apa7, /\[Image\]/);
});
test('Internet Archive items need a CC0, public-domain or CC BY licence URL', () => {
  const doc = (u) => ({ identifier: 'abc', title: 'Old Manila', licenseurl: u, year: '1910' });
  assert.equal(fromArchive(doc('https://creativecommons.org/licenses/by-nc/4.0/')), null);
  assert.equal(fromArchive(doc('https://creativecommons.org/licenses/by-sa/4.0/')), null);
  assert.equal(fromArchive(doc('https://creativecommons.org/publicdomain/mark/1.0/')).license, 'Public Domain');
  assert.equal(fromArchive(doc('https://creativecommons.org/licenses/by/4.0/')).license, 'CC BY');
});
test('DOAJ records show a licence only when DOAJ supplies one', () => {
  const rec = { bibjson: { title: 'T', link: [{ type: 'fulltext', url: 'https://j.ph/a' }], journal: { title: 'J' }, year: '2020', author: [{ name: 'A B' }] } };
  assert.equal(fromDoaj(rec).license, null);
});
test('the same work from two sources is listed once', () => {
  const a = fromOpenAlex(WORK, 't'); const b = { ...a, url: 'https://other.example/x' };
  assert.equal(dedupe([a, b]).length, 1);
});

const ok = (data) => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
function mockFetch({ fail = [] } = {}) {
  const calls = [];
  const f = async (url) => {
    const u = new URL(url); calls.push(u.hostname + u.pathname);
    if (fail.includes(u.hostname)) return new Response('no', { status: 503 });
    if (u.hostname === 'api.openalex.org') {
      if (u.searchParams.get('group_by')) return ok({ group_by: u.searchParams.get('group_by') === 'publication_year' ? [{ key: '2021', key_display_name: '2021', count: 3 }] : [{ key: 'https://openalex.org/fields/27', key_display_name: 'Medicine', count: 9 }] });
      const filter = u.searchParams.get('filter') || '';
      if (u.searchParams.get('select') === 'id') return ok({ meta: { count: 21000 }, results: [] });
      return ok({ meta: { count: filter.includes('source.country_code') ? 5 : 42 }, results: [WORK] });
    }
    if (u.hostname === 'doaj.org') return ok({ results: [{ bibjson: { title: 'DOAJ article', link: [{ type: 'fulltext', url: 'https://j.ph/a' }], journal: { title: 'J' }, year: '2020', author: [{ name: 'Ana Reyes' }] } }] });
    if (u.hostname === 'commons.wikimedia.org') return ok({ query: { pages: [PAGE('CC BY 4.0')] } });
    if (u.hostname === 'archive.org') return ok({ response: { docs: [{ identifier: 'abc', title: 'Old Manila', licenseurl: 'https://creativecommons.org/publicdomain/mark/1.0/', year: '1910' }] } });
    throw new Error('unexpected host ' + u.hostname);
  };
  return { f, calls };
}
test('browse merges all sources, computes the knowledge-gap meter and facets', async () => {
  const { f, calls } = mockFetch();
  const r = await browseFilipiniana({ query: 'dengue' }, { fetchImpl: f });
  assert.equal(r.ok, true); assert.equal(r.totalScholarship, 42); assert.equal(r.coverage.globalOpenAccess, 21000); assert.equal(r.coverage.gapLevel, 'wide');
  assert.equal(r.coverage.sharePercent, 0.2); assert.equal(r.papers.length, 2); assert.equal(r.heritage.length, 2); assert.deepEqual(r.facets.fields, [{ key: '27', label: 'Medicine', count: 9 }]);
  assert.ok(calls.every((c) => /^(api\.openalex\.org|doaj\.org|commons\.wikimedia\.org|archive\.org)\//.test(c)), calls.join());
  assert.ok(r.links.some((l) => /herdin/.test(l.url)));
});
test('one failing source is reported but does not hide the rest; all failing is an error', async () => {
  const one = await browseFilipiniana({ query: 'dengue' }, { fetchImpl: mockFetch({ fail: ['doaj.org'] }).f });
  assert.equal(one.ok, true); assert.ok(one.warnings.some((w) => /journals/.test(w))); assert.ok(one.papers.length);
  const all = await browseFilipiniana({ query: 'dengue' }, { fetchImpl: mockFetch({ fail: ['api.openalex.org', 'doaj.org', 'commons.wikimedia.org', 'archive.org'] }).f });
  assert.equal(all.ok, false);
});
test('collection and filters shape the OpenAlex request; user text cannot add filters', async () => {
  const urls = []; const f = async (url) => { urls.push(new URL(url)); return ok({ meta: { count: 1 }, results: [], group_by: [], response: { docs: [] }, query: { pages: [] } }); };
  await browseFilipiniana({ query: 'x,filter:evil', collection: 'health_herdin', yearFrom: 2015, yearTo: 2020, field: '27' }, { fetchImpl: f });
  const works = urls.find((u) => u.hostname === 'api.openalex.org' && u.searchParams.get('per_page') === '12');
  const flt = works.searchParams.get('filter'); assert.match(flt, /country_code:PH/); assert.match(flt, /from_publication_date:2015-01-01/); assert.match(flt, /to_publication_date:2020-12-31/); assert.match(flt, /primary_topic\.field\.id:27/);
  assert.equal(flt.split(',').filter((x) => x.startsWith('evil')).length, 0); assert.ok(!urls.some((u) => u.hostname === 'doaj.org'), 'health focus uses OpenAlex only');
});
test('diagnostics reports each source without record content', async () => {
  const d = await diagnostics({ fetchImpl: mockFetch({ fail: ['archive.org'] }).f });
  assert.equal(d.ok, false); assert.equal(d.sources.find((s) => s.name === 'internet_archive').ok, false); assert.ok(d.sources.find((s) => s.name === 'commons').ok);
});
test('the repository route is GET only and returns cacheable JSON for good searches', async () => {
  const admission = async () => ({ ok: true, release() {} });
  assert.equal((await filipiniana(new Request('https://x.test/api/research/filipiniana', { method: 'POST' }), { admission })).status, 405);
  const r = await filipiniana(new Request('https://x.test/api/research/filipiniana?q=dengue&collection=all'), { admission, browse: async (o) => ({ ok: true, echo: o, papers: [], heritage: [] }) });
  assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /s-maxage/); assert.equal((await r.json()).echo.query, 'dengue');
});
test('gateway serves the outline route (template without an AI provider) and denies cross-origin posts', async () => {
  const mk = (extra = {}) => new Request('https://x.test/api/gateway?__p=research/outline', { method: 'POST', headers: { 'content-type': 'application/json', ...extra }, body: JSON.stringify({ topic: 'peer tutoring and numeracy', level: 'undergraduate', design: 'quantitative' }) });
  const r = await POST(mk()); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.mode, 'template'); assert.equal(j.chapters.length, 5);
  assert.equal((await POST(mk({ origin: 'https://evil.test' }))).status, 403);
});
