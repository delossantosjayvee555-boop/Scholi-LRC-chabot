import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMangaDex, normalizeAniList, normalizeJikan, normalizeOpenLibrary, normalizeGutendex, searchAll, buildRequest } from '../lib/read/sources.mjs';

// Payload shapes written from the public API docs; these are mocks, not live responses.
const md = { id:'11111111-2222-3333-4444-555555555555', type:'manga', attributes:{ title:{en:'Sample Quest'}, altTitles:[{ja:'サンプル'}], description:{en:'A <b>test</b> story.'}, originalLanguage:'ko', status:'ongoing', year:2019, contentRating:'safe',
  tags:[{attributes:{name:{en:'Long Strip'}}},{attributes:{name:{en:'Fantasy'}}}], links:{ engtl:'https://example.com/official', mal:'777' } },
  relationships:[{type:'author',attributes:{name:'Kim A'}},{type:'artist',attributes:{name:'Lee B'}},{type:'cover_art',attributes:{fileName:'c.jpg'}}] };

test('MangaDex', () => {
  const w = normalizeMangaDex(md);
  assert.equal(w.kind, 'webcomic'); assert.equal(w.originalLanguage, 'ko'); assert.equal(w.rating, 'general'); assert.equal(w.access, 'official-link');
  assert.equal(w.coverUrl, 'https://uploads.mangadex.org/covers/11111111-2222-3333-4444-555555555555/c.jpg.512.jpg');
  assert.equal(w.description, 'A test story.'); assert.deepEqual(w.creators.map(c => c.role), ['author','artist']);
  assert.ok(w.categories.includes('webcomics') && w.categories.includes('comics'));
  assert.equal(w.rights.status, 'copyrighted'); assert.equal(w.readable, null);
});
test('AniList drops adult, maps country to kind', () => {
  const base = { id:5, title:{romaji:'R',english:'E',native:'N'}, format:'MANGA', countryOfOrigin:'CN', genres:['Action'], tags:[{name:'Magic',isAdult:false}], coverImage:{large:'https://s4.anilist.co/x.jpg'}, siteUrl:'https://anilist.co/manga/5', staff:{edges:[{role:'Story & Art',node:{name:{full:'Zed'}}}]}, externalLinks:[{site:'Webtoon',url:'https://www.webtoons.com/x',type:'STREAMING'}] };
  const w = normalizeAniList(base);
  assert.equal(w.kind, 'manhua'); assert.equal(w.rating, 'unrated'); assert.equal(w.access, 'official-link'); assert.equal(w.title, 'E');
  assert.equal(normalizeAniList({ ...base, isAdult:true }), null);
  assert.equal(normalizeAniList({ ...base, genres:['Ecchi'] }).rating, 'mature');
  assert.equal(normalizeAniList({ ...base, format:'NOVEL', countryOfOrigin:'JP' }).kind, 'light-novel');
});
test('Jikan', () => {
  const w = normalizeJikan({ mal_id:9, url:'https://myanimelist.net/manga/9', title:'T', type:'Manhwa', authors:[{name:'Park, C.'}], genres:[{name:'Drama'}], explicit_genres:[], themes:[], demographics:[], images:{jpg:{image_url:'https://cdn.myanimelist.net/a.jpg'}}, published:{prop:{from:{year:2015}}}, status:'Finished' });
  assert.equal(w.kind, 'manhwa'); assert.equal(w.year, 2015); assert.equal(w.status, 'completed');
  assert.equal(normalizeJikan({ mal_id:1, url:'https://myanimelist.net/manga/1', title:'X', type:'Manga', explicit_genres:[{name:'Hentai'}] }).rating, 'mature');
});
test('Open Library: only public scans are read-here', () => {
  const free = normalizeOpenLibrary({ key:'/works/OL1W', title:'Old Book', author_name:['A B'], first_publish_year:1890, public_scan_b:true, ia:['oldbook00abxx'], isbn:['9780141439518'], subject:['Fiction'], language:['eng'] });
  assert.equal(free.access, 'read-here'); assert.equal(free.readable.type, 'ia-embed');
  const paid = normalizeOpenLibrary({ key:'/works/OL2W', title:'New Book', public_scan_b:false, ia:['x'] });
  assert.equal(paid.access, 'metadata-only'); assert.equal(paid.readable, null);
});
test('Gutendex: copyright=true excluded, filipiniana detected', () => {
  assert.equal(normalizeGutendex({ id:1, title:'X', copyright:true }), null);
  const w = normalizeGutendex({ id:6737, title:'The Social Cancer', authors:[{name:'Rizal, José',birth_year:1861,death_year:1896}], subjects:['Philippines -- Fiction'], bookshelves:[], languages:['en'], copyright:false, formats:{'image/jpeg':'https://www.gutenberg.org/cache/epub/6737/pg6737.cover.medium.jpg'} });
  assert.equal(w.kind, 'filipiniana'); assert.ok(w.categories.includes('filipiniana')); assert.equal(w.access, 'read-here'); assert.equal(w.creators[0].died, 1896);
});
test('searchAll: one failing source does not break others; school mode filters; dedupes', async () => {
  const fetchFn = async url => {
    if (url.includes('gutendex')) return { ok:true, json: async () => ({ results:[{ id:84, title:'Frankenstein', authors:[{name:'Shelley, Mary'}], subjects:['Science fiction'], languages:['en'], copyright:false, formats:{} }] }) };
    if (url.includes('mangadex')) return { ok:true, json: async () => ({ data:[md] }) };
    if (url.includes('openlibrary')) return { ok:false, status:503, json: async () => ({}) };
    throw new Error('network down');
  };
  const r = await searchAll(['gutenberg','mangadex','openlibrary','anilist'], { q:'x', schoolMode:true }, { fetchFn });
  assert.deepEqual(Object.keys(r.errors).sort(), ['anilist','openlibrary']);
  assert.deepEqual(r.works.map(w => w.id), ['mangadex:' + md.id]); // Gutenberg 'unrated' is hidden in school mode
  const r2 = await searchAll(['gutenberg','mangadex'], { q:'x', schoolMode:false }, { fetchFn });
  assert.equal(r2.works.length, 2);
});
test('request builders', () => {
  const u = new URL(buildRequest('mangadex', { q:'a b', kind:'manhwa' }).url);
  assert.equal(u.searchParams.get('title'), 'a b'); assert.deepEqual(u.searchParams.getAll('contentRating[]'), ['safe']); assert.equal(u.searchParams.get('originalLanguage[]'), 'ko');
  assert.equal(JSON.parse(buildRequest('anilist', { q:'z' }).init.body).variables.type, 'MANGA');
});

import { normalizeCommons, normalizeArchiveComic, normalizeCreatorFeed, PORTALS, searchSource } from '../lib/read/sources.mjs';
test('commons: free licence is open-license, never read-here; no licence is dropped', () => {
  const pg = { pageid: 7, title: 'File:Ink drawing.jpg', imageinfo: [{ thumburl: 'https://upload.wikimedia.org/x.jpg', extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' }, Artist: { value: '<a>Ana</a>' } } }] };
  const w = normalizeCommons(pg);
  assert.equal(w.rights.status, 'open-license'); assert.equal(w.access, 'official-link'); assert.equal(w.creators[0].name, 'Ana');
  assert.equal(normalizeCommons({ ...pg, imageinfo: [{ extmetadata: {} }] }), null);
  assert.equal(normalizeCommons({ ...pg, imageinfo: [{ extmetadata: { LicenseShortName: { value: 'All rights reserved' } } }] }).rights.status, 'unknown');
});
test('archive comics: link-out only, unsafe identifiers rejected', () => {
  const w = normalizeArchiveComic({ identifier: 'comic_1', title: 'Old Comic', year: '1948' });
  assert.equal(w.access, 'official-link'); assert.equal(w.year, 1948);
  assert.equal(normalizeArchiveComic({ identifier: '../x', title: 'bad' }), null);
});
test('creator feed requires a named authoriser, date and scope', () => {
  const feed = { format: 'scholi-creator-feed/1', creator: { name: 'Mika' }, authorization: { grantedBy: 'Mika', date: '2026-12-01', scope: 'listing' }, works: [{ id: '1', title: 'Moon Notes', url: 'https://example.com/moon', rating: 'general' }, { id: '2', title: 'Bad', url: 'http://x' }] };
  const out = normalizeCreatorFeed(feed); assert.equal(out.length, 1); assert.equal(out[0].rights.status, 'institutional'); assert.equal(out[0].access, 'official-link');
  assert.deepEqual(normalizeCreatorFeed({ ...feed, authorization: { grantedBy: 'x' } }), []);
});
test('requests and portals', async () => {
  assert.match(buildRequest('commons', { q: 'comic' }).url, /commons\.wikimedia\.org.*generator=search/);
  assert.match(decodeURIComponent(buildRequest('iacomics', { q: 'hero' }).url), /collection:comicbookplus/);
  assert.equal(PORTALS.length, 5); assert.match(PORTALS[0].search('x men'), /^https:\/\/digitalcomicmuseum\.com/);
  const r = await searchSource('iacomics', {}, { fetchFn: async () => ({ ok: true, json: async () => ({ response: { docs: [{ identifier: 'a1b', title: 'T' }] } }) }) });
  assert.equal(r.length, 1);
});

import { applyReview } from '../lib/read/sources.mjs';
import { createStore } from '../lib/read/core.mjs';
test('review list can approve but never override mature; AniList request is by country and popularity', () => {
  const mk = id => ({ id, rating: 'unrated' });
  assert.equal(applyReview([mk('anilist:1')], { 'anilist:1': 'general' })[0].rating, 'general');
  assert.equal(applyReview([{ id: 'a:2', rating: 'mature' }], { 'a:2': 'general' })[0].rating, 'mature');
  assert.equal(applyReview([mk('a:3')], {})[0].rating, 'unrated');
  const body = JSON.parse(buildRequest('anilist', { kind: 'manhwa', page: 2 }).init.body);
  assert.equal(body.variables.c, 'KR'); assert.deepEqual(body.variables.s, ['POPULARITY_DESC']); assert.equal(body.variables.pp, 24);
});
test('chapter tracker persists, clamps and merges on import', () => {
  const mem = {}; const st = createStore({ getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: k => delete mem[k] });
  st.setTrack('anilist:9', { status: 'reading', chapter: 45 }); assert.equal(st.track('anilist:9').chapter, 45);
  st.setTrack('anilist:9', { status: 'bogus', chapter: -3 }); assert.deepEqual([st.track('anilist:9').status, st.track('anilist:9').chapter], ['reading', 0]);
  st.setTrack('anilist:9', { status: 'reading', chapter: 12 }); const dump = st.export();
  const mem2 = {}; const st2 = createStore({ getItem: k => mem2[k] ?? null, setItem: (k, v) => { mem2[k] = v; }, removeItem: k => delete mem2[k] }); st2.import(dump); assert.equal(st2.track('anilist:9').chapter, 12);
});
