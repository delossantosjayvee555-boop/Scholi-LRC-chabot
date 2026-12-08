import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyLicense, apa, person, dedupe, PARSERS, search, teacherResources, enabledProviders, checkSearch, why } from '../lib/teacher-resources.mjs';
import { POST as gatewayPOST, GET as gatewayGET } from '../api/gateway.mjs';
await import('../public/scholi-export.js');
await import('../public/scholi-teacher-core.js');
const T = globalThis.ScholiTeacher;

/* ---------- curriculum ---------- */
test('BOW lines keep the old formats and add term and code only when typed', () => {
  const r = T.parseBow('1 | a\nWeek 4 | b\nT2 W3 | MATH-01 | c | with bar\njust text');
  assert.deepEqual(r.map((x) => [x.term, x.week, x.code, x.text]), [[0, 1, '', 'a'], [0, 4, '', 'b'], [2, 3, 'MATH-01', 'c | with bar'], [0, 0, '', 'just text']]);
});
test('BOW filters keep original indexes and pacing flags only earlier uncovered weeks', () => {
  const list = [{ week: 1, term: 1, text: 'Alpha', done: true }, { week: 2, term: 1, text: 'Beta', done: false }, { week: 5, term: 2, text: 'Gamma', code: 'G-1', done: false }, { week: 0, text: 'Loose', done: false }];
  assert.deepEqual(T.filterBow(list, { term: 2 }).map((x) => x.i), [2]);
  assert.deepEqual(T.filterBow(list, { state: 'todo', q: 'g-1' }).map((x) => x.i), [2]);
  const p = T.pacing(list, 4);
  assert.deepEqual(p.behind.map((b) => b.text), ['Beta']);
  assert.equal(p.unscheduled, 1); assert.equal(p.covered, 1);
  assert.deepEqual(T.pacing(list, 0).behind, []);
});
test('curriculum packs need a named source and are marked unreviewed without a reviewer', () => {
  assert.throws(() => T.checkPack({ format: 'x', entries: [] }), /not a Scholi/);
  assert.throws(() => T.checkPack({ format: 'scholi-bow-pack', entries: [{ text: 'a' }], source: {} }), /source title/);
  assert.throws(() => T.checkPack({ format: 'scholi-bow-pack', entries: [{ text: '' }], source: { title: 'T' } }), /no competency/);
  const ok = T.checkPack({ format: 'scholi-bow-pack', source: { title: 'Doc', revision: 'r1' }, entries: [{ text: 'a', week: 99, term: 9 }] });
  assert.equal(ok.reviewed, false); assert.equal(ok.entries[0].week, 52); assert.equal(ok.entries[0].term, 4);
  assert.equal(T.checkPack({ format: 'scholi-bow-pack', source: { title: 'Doc' }, entries: [{ text: 'a' }], reviewed: { by: 'Coordinator' } }).reviewed, true);
});
test('sha256 is stable', async () => { assert.equal(await T.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); });

/* ---------- rubric ---------- */
const LV = [{ name: 'Excellent', points: 4 }, { name: 'Good', points: 3 }, { name: 'Fair', points: 2 }, { name: 'Poor', points: 1 }];
test('rubric totals use weights and validate levels', () => {
  const rb = T.buildRubric(LV, 'Content (x2) | a | b | c | d\nStyle | a | b');
  assert.equal(rb.max, 12); assert.equal(rb.blank, true); assert.equal(rb.table[0].length, 6);
  assert.equal(rb.rows[0].criterion, 'Content'); assert.equal(rb.rows[0].weight, 2);
  assert.throws(() => T.buildRubric([{ name: 'a', points: 1 }, { name: 'b', points: 3 }], 'x | a | b'), /highest to lowest/);
  assert.throws(() => T.buildRubric(LV, 'x | 1 | 2 | 3 | 4 | 5'), /descriptors/);
  assert.throws(() => T.buildRubric(LV, ''), /at least one/);
  assert.throws(() => T.buildRubric([{ name: 'a', points: 1 }], 'x | a'), /two to six/);
});
test('rubric score adds weighted points and checks picks', () => {
  const rb = T.buildRubric(LV, 'Content (x2) | a | b | c | d\nStyle | a | b | c | d');
  assert.deepEqual(T.rubricScore(rb, [0, 2]), { score: 10, max: 12, percent: 83.33 });
  assert.throws(() => T.rubricScore(rb, [0]), /every criterion/);
  assert.throws(() => T.rubricScore(rb, [0, 9]), /every criterion/);
});

/* ---------- question checks ---------- */
test('item checks catch repeated questions, repeated options and answer streaks', () => {
  const mk = (stem, options, answer) => ({ stem, options, answer });
  const w = T.checkItems([mk('What is the capital of the Philippines?', ['Manila', 'Cebu', 'Manila'], 0), mk('What is the capital of the Philippines?', ['x1', 'y1'], 0), ...Array.from({ length: 5 }, (_, i) => mk('Question number ' + i + '?', ['aa', 'bb', 'cc'], 1))]);
  assert.ok(w.some((m) => /same wording/.test(m))); assert.ok(w.some((m) => /repeats the question/.test(m))); assert.ok(w.some((m) => /same answer letter/.test(m)));
  assert.deepEqual(T.checkItems([mk('A clear question here?', ['one', 'two', 'three'], 2)]), []);
});
test('a bank question goes back to the Test Maker format and parses again', () => {
  const q = { stem: 'What is 2+2?', options: ['3', '4', '5'], answer: 1 };
  const back = T.parseQuestions(T.questionText(q));
  assert.deepEqual(back.errors, []); assert.deepEqual(back.items[0], q);
});

/* ---------- classroom ---------- */
test('seating plan keeps every name once, rejects overflow, and swaps', () => {
  const names = ['a', 'b', 'c', 'd', 'e'], p = T.seatPlan(names, 2, 3, T.rng(7));
  assert.equal(p.seats.length, 6); assert.deepEqual(p.seats.filter(Boolean).sort(), names);
  assert.throws(() => T.seatPlan(names, 1, 4, Math.random), /do not fit/);
  assert.throws(() => T.seatPlan(names, 0, 4, Math.random), /1 to 12/);
  const s = T.swapSeats(p, 0, 5); assert.equal(s.seats[0], p.seats[5]); assert.equal(s.seats[5], p.seats[0]); assert.equal(p.seats.length, 6);
});
test('exit tickets need one to five prompts and print in pairs', () => {
  assert.throws(() => T.exitTickets([], 6), /one to five/); assert.throws(() => T.exitTickets(['1', '2', '3', '4', '5', '6'], 6), /one to five/);
  const t = T.exitTickets(['What did I learn?'], 5);
  assert.equal(t.slips, 6); assert.equal(t.table.length, 3); assert.match(t.table[0][0], /What did I learn/);
});

/* ---------- exports ---------- */
test('PowerPoint file has every required part, real slides and escaped text', () => {
  const zip = globalThis.ScholiExport.zipStore, bytes = T.pptx([{ title: 'A <b> & B', lines: ['one', 'two'] }, { title: 'Second', lines: [] }], zip, 'Deck');
  const text = Buffer.from(bytes).toString('latin1');
  for (const part of ['[Content_Types].xml', 'ppt/presentation.xml', 'ppt/slideMasters/slideMaster1.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/theme/theme1.xml', 'ppt/slides/slide1.xml', 'ppt/slides/slide3.xml']) assert.ok(text.includes(part), part);
  assert.ok(!text.includes('ppt/slides/slide4.xml'));
  assert.ok(text.includes('A &lt;b&gt; &amp; B'));
});
test('Markdown and HTML exports escape markup and keep tables', () => {
  const blocks = [{ h: 'T <x>', center: true }, { table: [['a|b', 'c'], ['1', '2']], head: true }, { p: 'note', italic: true }];
  const md = T.toMarkdown(blocks); assert.match(md, /a\\\|b/); assert.match(md, /\| --- \| --- \|/);
  const html = T.toHtmlPage(blocks, '<script>'); assert.ok(!html.includes('<script>')); assert.ok(html.includes('&lt;x&gt;')); assert.ok(!/<script|onerror/i.test(html));
});

/* ---------- resource finder ---------- */
test('license classifier follows the rights rules in the specification', () => {
  const c = (s) => classifyLicense(s);
  assert.equal(c('https://creativecommons.org/licenses/by/4.0/').tier, 'attribution');
  assert.equal(c('cc-by-sa').tier, 'sharealike');
  assert.equal(c('https://creativecommons.org/licenses/by-nc/4.0/').reuse, false);
  assert.equal(c('cc-by-nc-nd').tier, 'noncommercial');
  const nd = c('https://creativecommons.org/licenses/by-nd/4.0/'); assert.equal(nd.reuse, true); assert.equal(nd.adapt, false);
  assert.equal(c('https://creativecommons.org/publicdomain/zero/1.0/').tier, 'public-domain'); assert.equal(c('cc0').tier, 'public-domain');
  assert.equal(c('').tier, 'unknown'); assert.equal(c('').reuse, false);
  assert.equal(c('https://publisher.example/terms').tier, 'restricted'); assert.equal(c('publisher terms').reuse, false);
});
test('APA 7 citations: authors, et al. rule, missing date and DOI links', () => {
  assert.equal(apa({ title: 'Learning to read', authors: [{ family: 'Reyes', given: 'Maria Luisa' }, { family: 'Cruz', given: 'Juan' }], year: '2021', source: 'Journal of Reading', volume: '12', issue: '3', pages: '10-20', doi: '10.1000/abc' }), 'Reyes, M. L., & Cruz, J. (2021). Learning to read. Journal of Reading, 12(3), 10-20. https://doi.org/10.1000/abc');
  assert.equal(apa({ title: 'No author', authors: [], year: '', url: 'https://x.test/a' }), 'No author. (n.d.). https://x.test/a');
  assert.deepEqual(person('Santos, Ana B.'), { family: 'Santos', given: 'Ana B.' }); assert.deepEqual(person('Ana B. Santos'), { family: 'Santos', given: 'Ana B.' });
  const many = apa({ title: 'T', authors: Array.from({ length: 22 }, (_, i) => ({ family: 'F' + i, given: 'G' })), year: '2020' });
  assert.ok(many.includes(', . . . F21, G. (2020)')); assert.ok(!many.includes('F19,'));
});
const CR = { message: { items: [{ DOI: '10.1000/ABC', title: ['Reading <i>aloud</i>'], author: [{ given: 'Maria', family: 'Reyes' }], issued: { 'date-parts': [[2021]] }, 'container-title': ['J Read'], publisher: 'P', type: 'journal-article', license: [{ URL: 'https://creativecommons.org/licenses/by/4.0/' }], URL: 'https://doi.org/10.1000/abc' }, { DOI: '10.1000/ret', title: ['Retraction: bad paper'], author: [], issued: { 'date-parts': [[2020]] } }, { title: [], DOI: '10.1/x' }] } };
const OA = { results: [{ doi: 'https://doi.org/10.1000/abc', title: 'Reading aloud', authorships: [{ author: { display_name: 'Maria Reyes' } }], publication_year: 2021, best_oa_location: { license: 'cc-by', landing_page_url: 'https://oa.test/1' }, open_access: { is_oa: true }, primary_location: { source: { display_name: 'J Read' } }, topics: [{ display_name: 'Literacy' }], is_retracted: false }] };
test('provider records are normalised, sanitised and flagged', () => {
  const cr = PARSERS.crossref(CR).filter(Boolean);
  assert.equal(cr.length, 2); assert.equal(cr[0].title, 'Reading aloud'); assert.equal(cr[0].doi, '10.1000/abc'); assert.equal(cr[0].license.tier, 'attribution'); assert.equal(cr[1].retracted, true); assert.equal(cr[1].license.tier, 'unknown');
  const oa = PARSERS.openalex(OA)[0]; assert.equal(oa.oa, true); assert.equal(oa.doi, '10.1000/abc'); assert.equal(oa.rights.fullText, 'reuse-with-credit');
  const eric = PARSERS.eric({ response: { docs: [{ id: 'EJ1', title: 'ERIC item', author: ['Cruz, Juan'], publicationdateyear: 2019, peerreviewed: 'T' }] } })[0];
  assert.equal(eric.peerReviewed, true); assert.equal(eric.url, 'https://eric.ed.gov/?id=EJ1'); assert.equal(eric.rights.fullText, 'link-only');
  const doaj = PARSERS.doaj({ results: [{ bibjson: { title: 'D', author: [{ name: 'A B' }], year: '2020', identifier: [{ type: 'doi', id: '10.1234/z' }], link: [{ url: 'javascript:alert(1)' }], journal: { title: 'J', license: [{ type: 'CC BY' }] } } }] })[0];
  assert.equal(doaj.url, 'https://doi.org/10.1234/z'); assert.equal(doaj.license.tier, 'attribution');
});
test('duplicates merge by DOI and are marked cross-checked; titles match without a DOI', () => {
  const m = dedupe([...PARSERS.crossref(CR).filter(Boolean), ...PARSERS.openalex(OA)]);
  assert.equal(m.length, 2); const a = m.find((r) => r.doi === '10.1000/abc'); assert.deepEqual(a.providers.sort(), ['crossref', 'openalex']); assert.equal(a.verification, 'cross-checked');
  const e = (t) => PARSERS.eric({ response: { docs: [{ id: 'x', title: t, author: ['Cruz, Juan'], publicationdateyear: 2019 }] } })[0];
  assert.equal(dedupe([e('Same Title!'), e('same title')]).length, 1);
  assert.match(why('reading aloud', a), /reading/);
  assert.equal(dedupe([e('Pag-aaral ng Wikang Filipino'), e('pag aaral ng wikang filipino')]).length, 1);
  assert.equal(dedupe([e('Café éducation'), e('Cafe education')]).length, 2);
});
const env = (o) => (k) => o[k] || '';
test('OpenAlex stays off until the server has its key; other sources still answer', async () => {
  assert.equal(enabledProviders(env({})).find((p) => p.id === 'openalex').ready, false);
  const seen = [];
  const fetchImpl = async (url, o) => { seen.push([url, o]); return { ok: true, status: 200, json: async () => (url.includes('crossref') ? CR : { response: { docs: [] } }) }; };
  const out = await search('reading aloud', { fetchImpl, getEnv: env({}) });
  assert.match(out.status.openalex.reason, /OPENALEX_API_KEY/); assert.equal(out.status.crossref.ok, true);
  assert.ok(seen.every(([u]) => !u.includes('openalex')));
  assert.ok(seen.every(([, o]) => o.redirect === 'error' && o.signal));
  const withKey = []; await search('x y z', { fetchImpl: async (u, o) => { withKey.push([u, o]); return { ok: true, status: 200, json: async () => ({}) }; }, getEnv: env({ OPENALEX_API_KEY: 'k', SCHOLI_CONTACT_EMAIL: 'lib@school.test' }) });
  const oa = withKey.find(([u]) => u.includes('openalex')); assert.equal(oa[1].headers.authorization, 'Bearer k'); assert.ok(!oa[0].includes('k&') && !oa[0].includes('api_key'));
  assert.ok(withKey.find(([u]) => u.includes('crossref'))[0].includes('mailto=lib%40school.test'));
});
test('provider failures, throttling and slow answers are reported, not thrown', async () => {
  const fetchImpl = async (url, o) => {
    if (url.includes('crossref')) return { ok: false, status: 429 };
    if (url.includes('ies.ed.gov')) return new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' }))));
    return { ok: true, status: 200, json: async () => OA };
  };
  const t0 = Date.now(); const out = await search('reading', { fetchImpl, getEnv: env({ OPENALEX_API_KEY: 'k' }) });
  assert.ok(Date.now() - t0 < 9000);
  assert.match(out.status.crossref.reason, /limit|Busy/); assert.match(out.status.eric.reason, /too long/); assert.equal(out.status.openalex.ok, true); assert.equal(out.results.length, 1);
});
const req = (method, body, headers = {}) => new Request('https://x.test/api/teacher/resources', { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
const okFetch = async () => ({ ok: true, status: 200, json: async () => CR });
test('resource route validates input, blocks cross-site calls, filters reusable and lists adapters', async () => {
  assert.equal((await teacherResources(req('POST', { q: 'a' }), { fetchImpl: okFetch, getEnv: env({}) })).status, 400);
  assert.equal((await teacherResources(req('POST', { q: 'reading' }, { origin: 'https://evil.test' }), { fetchImpl: okFetch, getEnv: env({}) })).status, 403);
  assert.equal((await teacherResources(req('PUT'), {})).status, 405);
  const all = await (await teacherResources(req('POST', { q: 'reading aloud' }), { fetchImpl: okFetch, getEnv: env({}) })).json();
  assert.equal(all.ok, true); assert.ok(all.results.length >= 2);
  const reuse = await (await teacherResources(req('POST', { q: 'reading aloud', license: 'reusable', providers: ['crossref'] }), { fetchImpl: okFetch, getEnv: env({}) })).json();
  assert.ok(reuse.results.length >= 1 && reuse.results.every((r) => r.license.reuse));
  const reg = await (await teacherResources(req('GET'), { getEnv: env({}) })).json();
  assert.ok(reg.adapters.every((a) => a.terms.startsWith('https://') && a.termsVerifiedInThisBuild === false));
  assert.ok(!JSON.stringify(reg).includes('secret'));
  assert.equal(checkSearch({ q: 'x'.repeat(201) }).error != null, true);
});
test('queries are bounded and cannot reach a host that is not in the registry', async () => {
  const urls = []; await search('hello world', { fetchImpl: async (u) => { urls.push(u); return { ok: true, status: 200, json: async () => ({}) }; }, getEnv: env({ OPENALEX_API_KEY: 'k', TEACHER_RESOURCE_PROVIDERS: 'crossref,openalex,eric,doaj,evil' }) });
  assert.ok(urls.length <= 4); assert.ok(urls.every((u) => /^https:\/\/(api\.crossref\.org|api\.openalex\.org|api\.ies\.ed\.gov|doaj\.org)\//.test(u)));
});


/* ---------- built-in open-access e-resources (second set of sources) ---------- */
test('Europe PMC records carry open-access status, license and an age-appropriateness flag', () => {
  const r = PARSERS.europepmc({ resultList: { result: [{ id: 'PMC1', source: 'PMC', doi: '10.1234/epmc', title: 'Sleep and learning', authorList: { author: [{ lastName: 'Cruz', firstName: 'Juan', fullName: 'Cruz J' }] }, journalInfo: { journal: { title: 'J Sleep' }, volume: '4', issue: '2' }, pubYear: '2022', isOpenAccess: 'Y', license: 'cc by-nc' }, { id: '2', source: 'MED', title: 'Closed', isOpenAccess: 'N' }] } });
  assert.equal(r[0].oa, true); assert.equal(r[0].ageCheck, true); assert.equal(r[0].license.tier, 'noncommercial'); assert.equal(r[0].url, 'https://europepmc.org/article/PMC/PMC1'); assert.equal(r[1].oa, false); assert.equal(r[1].license.tier, 'unknown');
  assert.match(r[0].citation, /^Cruz, J\. \(2022\)\. Sleep and learning\. J Sleep, 4\(2\)\./);
});
test('Internet Archive and Library of Congress records are link-only unless an open license is reported', () => {
  const ia = PARSERS.internetarchive({ response: { docs: [{ identifier: 'old-book_1', title: 'Noli Me Tangere', creator: ['Rizal, Jose'], year: '1887', licenseurl: 'https://creativecommons.org/publicdomain/mark/1.0/' }, { identifier: 'bad id/with slash', title: 'x' }, { identifier: 'plain', title: 'Plain', creator: 'A B' }] } });
  assert.equal(ia.length, 2); assert.equal(ia[0].url, 'https://archive.org/details/old-book_1'); assert.equal(ia[0].license.tier, 'public-domain'); assert.equal(ia[1].rights.fullText, 'link-only'); assert.equal(ia[1].oa, null);
  const loc = PARSERS.loc({ results: [{ title: 'Map of Manila', url: 'https://www.loc.gov/item/123/', contributor: ['smith, john'], date: '1899-01-01' }, { title: 'Bad link', url: 'https://evil.test/x' }] });
  assert.equal(loc[0].rights.fullText, 'link-only'); assert.equal(loc[0].year, '1899'); assert.equal(loc[1].url, 'https://doi.org/'.slice(0, 0) || ''); 
});
test('Wikimedia Commons images keep their license and a ready credit line, and thumbnails only from Wikimedia', () => {
  const page = (thumb) => ({ query: { pages: { 1: { title: 'File:Water_cycle.png', imageinfo: [{ thumburl: thumb, descriptionurl: 'https://commons.wikimedia.org/wiki/File:Water_cycle.png', extmetadata: { Artist: { value: '<a href="x">Jane <b>Doe</b></a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, DateTimeOriginal: { value: '2015-03-02' } } }] } } } });
  const ok = PARSERS.commons(page('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Water_cycle.png/360px-Water_cycle.png'))[0];
  assert.equal(ok.kind, 'image'); assert.equal(ok.title, 'Water cycle'); assert.equal(ok.license.tier, 'sharealike'); assert.equal(ok.year, '2015'); assert.ok(ok.imageUrl.startsWith('https://upload.wikimedia.org/'));
  assert.equal(ok.attribution, '“Water cycle” by Jane Doe, via Wikimedia Commons, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Water_cycle.png.'); assert.ok(!/[<>]/.test(ok.attribution));
  assert.equal(PARSERS.commons(page('https://evil.test/x.png'))[0].imageUrl, ''); assert.equal(PARSERS.commons(page('javascript:alert(1)'))[0].imageUrl, '');
});
test('type filter picks only matching sources; images never mix into article searches', async () => {
  const urls = []; const f = async (u) => { urls.push(String(u)); return { ok: true, status: 200, json: async () => ({}) }; };
  const e = env({ OPENALEX_API_KEY: 'k', TEACHER_RESOURCE_PROVIDERS: 'crossref,openalex,eric,europepmc,internetarchive,commons,loc' });
  await search('water cycle', { fetchImpl: f, getEnv: e, kind: 'image' }); assert.deepEqual(urls.map((u) => new URL(u).host), ['commons.wikimedia.org']);
  urls.length = 0; await search('water cycle', { fetchImpl: f, getEnv: e, kind: 'book' }); assert.deepEqual(urls.map((u) => new URL(u).host).sort(), ['archive.org', 'www.loc.gov']);
  urls.length = 0; await search('water cycle', { fetchImpl: f, getEnv: e, kind: 'article' }); assert.ok(!urls.some((u) => /commons|archive|loc\.gov/.test(u)) && urls.length === 4);
  urls.length = 0; await search('water cycle', { fetchImpl: f, getEnv: e }); assert.equal(urls.length, 7);
  assert.equal(checkSearch({ q: 'abc', kind: 'image' }).kind, 'image'); assert.equal(checkSearch({ q: 'abc', kind: 'weird' }).kind, 'all');
});
test('Unpaywall fills in missing licenses for DOI records, bounded and only when a contact email is set', async () => {
  const items = { message: { items: Array.from({ length: 8 }, (_, i) => ({ DOI: '10.1000/x' + i, title: ['Paper ' + i], author: [], issued: { 'date-parts': [[2020]] } })) } };
  const calls = [];
  const f = async (u) => { u = String(u); calls.push(u); if (u.includes('unpaywall')) return { ok: true, status: 200, json: async () => ({ is_oa: true, best_oa_location: { license: 'cc-by' } }) }; return { ok: true, status: 200, json: async () => items }; };
  const out = await search('paper', { fetchImpl: f, getEnv: env({ TEACHER_RESOURCE_PROVIDERS: 'crossref', SCHOLI_CONTACT_EMAIL: 'lib@school.test' }), kind: 'article' });
  assert.equal(calls.filter((u) => u.includes('unpaywall')).length, 5); assert.equal(out.results.filter((r) => r.license.tier === 'attribution' && r.providers.includes('unpaywall')).length, 5); assert.equal(out.status.unpaywall.ok, true);
  const none = await search('paper', { fetchImpl: f, getEnv: env({ TEACHER_RESOURCE_PROVIDERS: 'crossref' }) }); assert.match(none.status.unpaywall.reason, /SCHOLI_CONTACT_EMAIL/);
  assert.ok(calls.filter((u) => u.includes('unpaywall')).every((u) => u.includes('api.unpaywall.org/v2/10.1000/x')));
});
test('registry lists the built-in directory with official links and every default source', async () => {
  const reg = await (await teacherResources(req('GET'), { getEnv: env({}) })).json();
  assert.ok(reg.directory.some((d) => d.url === 'https://lrmds.deped.gov.ph')); assert.ok(reg.directory.every((d) => d.url.startsWith('https://')));
  const ids = reg.adapters.map((a) => a.id); for (const id of ['crossref', 'openalex', 'eric', 'europepmc', 'internetarchive', 'commons']) assert.ok(ids.includes(id), id);
  assert.ok(!ids.includes('loc') && !ids.includes('doaj')); assert.equal(reg.enrichment.ready, false);
  assert.ok(reg.adapters.every((a) => ['article', 'book', 'image'].includes(a.kind)));
});

test('request shapes follow the providers\' documented parameters', async () => {
  const urls = []; const f = async (u) => { urls.push(String(u)); return { ok: true, status: 200, json: async () => ({}) }; };
  await search('water cycle', { fetchImpl: f, getEnv: env({ OPENALEX_API_KEY: 'k', TEACHER_RESOURCE_PROVIDERS: 'crossref,openalex,eric,europepmc,internetarchive,commons' }) });
  const by = (h) => new URL(urls.find((u) => u.includes(h)));
  const cr = by('api.crossref.org'); assert.equal(cr.searchParams.get('query.bibliographic'), 'water cycle'); assert.ok(!cr.searchParams.get('select').includes('updated-by')); assert.ok(cr.searchParams.get('select').split(',').includes('DOI'));
  assert.equal(by('ies.ed.gov').searchParams.get('format'), 'json'); assert.equal(by('ies.ed.gov').searchParams.get('search'), 'water cycle');
  const ep = by('europepmc'); assert.equal(ep.searchParams.get('resultType'), 'core'); assert.equal(ep.searchParams.get('format'), 'json');
  assert.equal(by('archive.org').searchParams.get('output'), 'json'); assert.match(by('archive.org').searchParams.get('q'), /mediatype:\(texts\)/);
  assert.equal(by('commons.wikimedia').searchParams.get('gsrnamespace'), '6');
  assert.equal(PARSERS.eric({ response: { docs: [{ id: 'EJ9', title: 'T', descriptor: ['Reading', 'Literacy'] }] } })[0].subjects.join(), 'Reading,Literacy');
});
/* ---------- gateway + page wiring ---------- */
test('new routes are reachable through the gateway', async () => {
  const r = await gatewayGET(new Request('https://x.test/api/gateway?__p=teacher/resources'));
  assert.equal(r.status, 200); assert.equal((await r.json()).ok, true);
  const m = await gatewayGET(new Request('https://x.test/api/gateway?__p=teacher/microsoft'));
  const mj = await m.json(); assert.equal(mj.connected, false); assert.equal(mj.configured, false);
  const w = await (await gatewayGET(new Request('https://x.test/api/gateway?__p=teacher/workspace'))).json(); assert.equal(w.configured, false); assert.equal(w.connected, false);
  assert.equal((await gatewayPOST(new Request('https://x.test/api/gateway?__p=teacher/resources', { method: 'POST', body: '{}' }))).status, 400);
});
test('page: every handler attribute has a handler and nothing else collides', () => {
  const html = readFileSync('public/teacher.html', 'utf8'), main = readFileSync('public/scholi-teacher.js', 'utf8'), studio = readFileSync('public/scholi-teacher-studio.js', 'utf8');
  assert.ok(html.includes('scholi-teacher-teams.js'));
  for (const t of ['finder', 'reflect']) assert.ok(html.includes('data-tab="' + t + '"') && html.includes('id="' + t + '" role="tabpanel"'), t);
  const tabs = [...html.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]), panes = [...html.matchAll(/<section class="pane" id="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs.sort(), panes.sort());
  const mainActs = new Set([...main.matchAll(/^    (\w+)[(:,]/gm)].map((m) => m[1])), studioActs = [...studio.matchAll(/K\.act\('(\w+)'/g)].map((m) => m[1]);
  for (const a of studioActs) assert.ok(!mainActs.has(a) || a === 'toReflect', 'collision ' + a);
  assert.ok(html.indexOf('scholi-teacher.js') < html.indexOf('scholi-teacher-studio.js'));
  assert.ok(!/innerHTML\s*=\s*[^;]*\b(r|it)\.(url|title)\b(?![^;]*esc)/.test(studio), 'unescaped record field');
});
