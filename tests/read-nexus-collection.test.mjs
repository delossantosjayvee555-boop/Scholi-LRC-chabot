import test from 'node:test';
import assert from 'node:assert/strict';
import { createNexusCollection, translationBlock, COLLECTION_KEY } from '../lib/read/nexus-collection.mjs';
import { normalizeWork } from '../lib/read/schema.mjs';

const work = (id, extra = {}) => normalizeWork({ source: 'gutenberg', sourceId: id, title: 'Title ' + id, creators: [{ name: 'Rizal, Jose' }], kind: 'novel', language: 'es', rating: 'general', access: 'read-here', rights: { status: 'public-domain' }, ...extra });
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), raw: m }; };

test('add, has, remove and list persist in the shared storage key', () => {
  const st = mem(), c = createNexusCollection(st, { now: (() => { let n = 0; return () => '2026-12-18T00:00:0' + n++ + 'Z'; })() });
  c.add(work('1')); c.add(work('2'));
  assert.equal(c.count(), 2); assert.ok(c.has('gutenberg:1'));
  assert.equal(c.list()[0].work.id, 'gutenberg:2', 'newest first');
  assert.ok(JSON.parse(st.raw.get(COLLECTION_KEY)).length === 2);
  assert.equal(createNexusCollection(st).count(), 2, 'a second page on the same origin sees the same records');
  assert.equal(c.remove('gutenberg:1'), true); assert.equal(c.count(), 1);
});
test('adding the same record twice keeps one copy and refreshes it', () => {
  const c = createNexusCollection(mem()); c.add(work('1')); c.add(work('1'), { translation: { title: 'English title' } });
  assert.equal(c.count(), 1); assert.equal(c.get('gutenberg:1').translation.title, 'English title');
});
test('rejects things that are not SCHOLI READ records', () => {
  const c = createNexusCollection(mem()); assert.throws(() => c.add({ title: 'x' })); assert.throws(() => c.add(null));
});
test('exports: JSON, CSV, SQL and the Nexus bundle (with call number, APA and English translation)', () => {
  const c = createNexusCollection(mem()); c.add(work('1'), { translation: { title: 'Touch Me Not', description: 'A novel.', provider: 'server', sourceLang: 'es' } }); c.add(work('2'));
  assert.equal(JSON.parse(c.toJson()).works.length, 2);
  assert.match(c.toCsv(), /gutenberg:1/); assert.match(c.toSql(['gutenberg:2']), /insert into scholi_read\.works/); assert.doesNotMatch(c.toSql(['gutenberg:2']), /gutenberg:1/);
  const b = JSON.parse(c.toBundle(['gutenberg:1']));
  assert.equal(b.app, 'scholi-nexus-collection'); assert.equal(b.count, 1);
  assert.equal(b.items[0].translations.en.title, 'Touch Me Not'); assert.match(b.items[0].callNumber, /^FIC RIZ$/); assert.ok(b.items[0].apa.includes('Title 1'));
});
test('a bundle imports into another collection without duplicating records', () => {
  const a = createNexusCollection(mem()); a.add(work('1'), { translation: { title: 'T' } }); a.add(work('2'));
  const b = createNexusCollection(mem()); b.add(work('2'));
  assert.deepEqual(b.importBundle(a.toBundle()), { added: 1, skipped: 1 }); assert.equal(b.count(), 2); assert.equal(b.get('gutenberg:1').translation.title, 'T');
  assert.throws(() => b.importBundle('{"app":"other"}'), /not a SCHOLI Nexus/); assert.throws(() => b.importBundle('nope'), /valid JSON/);
});
test('blocked or corrupt storage falls back to memory instead of throwing', () => {
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const c = createNexusCollection(bad); c.add(work('1')); assert.equal(c.count(), 1);
  const junk = mem(); junk.setItem(COLLECTION_KEY, '{not json'); assert.equal(createNexusCollection(junk).count(), 0);
});
test('translation blocks are bounded plain text', () => {
  assert.equal(translationBlock(null), null); assert.equal(translationBlock({}), null);
  assert.equal(translationBlock({ title: 'x'.repeat(900) }).title.length, 300); assert.equal(translationBlock({ title: 'a\u0000b' }).title, 'ab');
});
test('notify fires on every change so other pages can react', () => {
  let n = 0; const c = createNexusCollection(mem(), { notify: () => n++ }); c.add(work('1')); c.remove('gutenberg:1'); c.clear(); assert.equal(n, 3);
});
