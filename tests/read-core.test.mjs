import test from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator, createStore, parseBookText, detectLang, isNight } from '../lib/read/core.mjs';

test('detectLang by script', () => { assert.equal(detectLang('안녕하세요 세계'), 'ko'); assert.equal(detectLang('こんにちは'), 'ja'); assert.equal(detectLang('你好世界'), 'zh'); assert.equal(detectLang('hello'), 'en'); });
test('translator: falls through providers, caches, skips same-language', async () => {
  let serverCalls = 0;
  const fetchFn = async (url, init) => { if (url === '/api/read/translate') { serverCalls++; const b = JSON.parse(init.body); return { ok: true, json: async () => ({ translations: b.texts.map(t => '[tl] ' + t) }) }; } throw new Error('unexpected ' + url); };
  const tr = createTranslator({ target: 'tl', fetchFn, chrome: undefined });
  const r = await tr.translate(['안녕', '세계']);
  assert.deepEqual(r.texts, ['[tl] 안녕', '[tl] 세계']); assert.equal(r.provider, 'server'); assert.equal(r.source, 'ko');
  await tr.translate(['안녕']); assert.equal(serverCalls, 1);
  const same = await createTranslator({ target: 'en', fetchFn }).translate(['hello']); assert.equal(same.provider, 'none');
});
test('translator: on-device provider first, then fallback when pair unavailable', async () => {
  const chrome = { availability: async ({ sourceLanguage }) => sourceLanguage === 'ja' ? 'available' : 'unavailable', create: async () => ({ translate: async t => 'EN:' + t }) };
  const fetchFn = async (_u, init) => ({ ok: true, json: async () => ({ translations: JSON.parse(init.body).texts.map(t => 'SRV:' + t) }) });
  const tr = createTranslator({ target: 'en', chrome, fetchFn });
  assert.equal((await tr.translate(['こんにちは'])).texts[0], 'EN:こんにちは');
  const k = await tr.translate(['안녕']); assert.equal(k.texts[0], 'SRV:안녕'); assert.equal(k.provider, 'server');
});
test('translator: reports failure clearly', async () => {
  const fetchFn = async () => ({ ok: false, status: 500, json: async () => ({}) });
  await assert.rejects(createTranslator({ target: 'tl', fetchFn, chrome: undefined }).translate(['你好']), /Translation unavailable/);
});
test('store: progress, bookmarks, export/import merge, survives broken storage', () => {
  const mem = {}; const ls = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  const s = createStore(ls);
  s.saveProgress('a:1', { chapter: 2, page: 7, ratio: 1.7, title: 'T' });
  assert.equal(s.progress('a:1').ratio, 1); assert.equal(s.progress('a:1').page, 7);
  const bm = s.addBookmark({ work: 'a:1', chapter: 2, page: 7, note: 'x'.repeat(900) }); assert.equal(bm.note.length, 500);
  const backup = s.export(); const s2 = createStore({ getItem: () => null, setItem: () => {} });
  assert.deepEqual(s2.import(backup), { progress: 1, bookmarks: 1 });
  assert.throws(() => s2.import('{"app":"other"}'), /Not a SCHOLI READ backup/);
  const broken = createStore({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } });
  broken.saveProgress('b:1', { page: 3 }); assert.equal(broken.progress('b:1').page, 3);
  assert.equal(s.prefs().theme, 'auto');
});
test('parseBookText: strips PG wrapper, finds chapters', () => {
  const body = ['Junk header', '*** START OF THE PROJECT GUTENBERG EBOOK X ***', '', 'CHAPTER I', '', 'First para line one', 'line two.', '', 'Second para.', '', 'CHAPTER II', '', 'Next.', '', 'CHAPTER III', '', 'Last.', '*** END OF THE PROJECT GUTENBERG EBOOK X ***', 'licence'].join('\n');
  const ch = parseBookText(body);
  assert.deepEqual(ch.map(c => c.title), ['CHAPTER I', 'CHAPTER II', 'CHAPTER III']); assert.equal(ch[0].paras[0], 'First para line one line two.'); assert.ok(!JSON.stringify(ch).includes('licence'));
  const chunks = parseBookText(Array.from({ length: 300 }, (_, i) => 'Paragraph ' + i + ' ' + 'word '.repeat(30)).join('\n\n')); assert.ok(chunks.length >= 2);
});
test('isNight', () => { assert.ok(isNight(new Date('2026-01-01T22:00:00'))); assert.ok(!isNight(new Date('2026-01-01T12:00:00'))); });

test('translator: a hanging on-device provider times out and falls through', async () => {
  const chrome = { availability: async () => 'available', create: () => new Promise(() => {}) };
  const fetchFn = async (_u, init) => ({ ok: true, json: async () => ({ translations: JSON.parse(init.body).texts.map(t => 'SRV:' + t) }) });
  const r = await createTranslator({ target: 'en', chrome, fetchFn, timeoutMs: 50 }).translate(['안녕']); assert.equal(r.provider, 'server');
});
