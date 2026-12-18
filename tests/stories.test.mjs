import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { safeCover, cleanRecord, cleanCatalog, cleanProgress, setRead, toggleSaved, stateOf, nextLink, arrange, safeHttps } from '../public/scholi-stories-core.mjs';

const base = { id: 'sample-story', title: 'Sample Story', author: 'A. Writer', formats: ['manhwa', 'webtoon'], platform: 'Example', url: 'https://example.com/series/1', approved: true };

test('only approved, https, well-formed records survive', () => {
  assert.ok(cleanRecord(base));
  assert.equal(cleanRecord({ ...base, approved: false }), null);
  assert.equal(cleanRecord({ ...base, approved: 'true' }), null);
  assert.equal(cleanRecord({ ...base, url: 'http://example.com/a' }), null);
  assert.equal(cleanRecord({ ...base, url: 'javascript:alert(1)' }), null);
  assert.equal(cleanRecord({ ...base, url: 'https://user:pw@example.com/a' }), null);
  assert.equal(cleanRecord({ ...base, id: 'Bad Id' }), null);
  assert.equal(cleanRecord({ ...base, formats: ['novel'] }), null);
  assert.equal(cleanRecord({ ...base, title: '  ' }), null);
  assert.equal(cleanRecord(null), null);
});

test('covers need explicit approval and an https address', () => {
  assert.equal(cleanRecord({ ...base, cover: 'https://img.example.com/c.jpg' }).cover, null);
  assert.equal(cleanRecord({ ...base, cover: 'https://img.example.com/c.jpg', coverApproved: true }).cover, 'https://img.example.com/c.jpg');
  assert.equal(cleanRecord({ ...base, cover: 'http://img.example.com/c.jpg', coverApproved: true }).cover, null);
});

test('chapter counts and age fields are validated, never guessed', () => {
  const r = cleanRecord({ ...base, chapters: 180, chaptersAsOf: '2026-12-01', minAge: 13 });
  assert.equal(r.chapters, 180);
  assert.equal(r.chaptersAsOf, '2026-12-01');
  assert.equal(r.minAge, 13);
  const bad = cleanRecord({ ...base, chapters: -4, chaptersAsOf: '2026-12-01', minAge: 'teen' });
  assert.equal(bad.chapters, null);
  assert.equal(bad.chaptersAsOf, '');
  assert.equal(bad.minAge, null);
  assert.equal(cleanRecord({ ...base, chapters: 2.5 }).chapters, null);
});

test('chapter link template needs {n} and https', () => {
  assert.equal(cleanRecord({ ...base, chapterUrlTemplate: 'https://example.com/read/{n}' }).chapterUrlTemplate, 'https://example.com/read/{n}');
  assert.equal(cleanRecord({ ...base, chapterUrlTemplate: 'https://example.com/read/' }).chapterUrlTemplate, null);
  assert.equal(cleanRecord({ ...base, chapterUrlTemplate: 'http://example.com/read/{n}' }).chapterUrlTemplate, null);
});

test('catalog drops duplicates and invalid entries', () => {
  const list = cleanCatalog([base, { ...base, title: 'Dupe' }, { ...base, id: 'other-one', approved: false }, 7, null]);
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Sample Story');
  assert.deepEqual(cleanCatalog('nope'), []);
});

test('progress is clamped, saved flag survives, and left/percent follow the chapter count', () => {
  const rec = cleanRecord({ ...base, chapters: 10 });
  const t = new Date('2026-12-16T00:00:00Z');
  let p = setRead({}, rec, 4, t);
  assert.deepEqual(stateOf(p, rec), { read: 4, saved: false, updated: t.toISOString(), left: 6, percent: 40, finished: false });
  p = toggleSaved(p, rec, t);
  p = setRead(p, rec, 99, t);
  assert.equal(stateOf(p, rec).read, 10);
  assert.equal(stateOf(p, rec).finished, true);
  assert.equal(stateOf(p, rec).saved, true);
  assert.equal(stateOf(setRead(p, rec, -3, t), rec).read, 0);
  assert.equal(stateOf(setRead(p, rec, 'abc', t), rec).read, 0);
  const open = cleanRecord(base);
  const s = stateOf(setRead({}, open, 7, t), open);
  assert.equal(s.left, null);
  assert.equal(s.percent, null);
  assert.equal(s.finished, false);
});

test('stored progress is sanitised on load', () => {
  const clean = cleanProgress({ 'ok-id': { read: 5, saved: true, updated: '2026-12-01T00:00:00Z' }, 'Bad Id': { read: 1 }, 'neg-id': { read: -2, saved: 'yes', updated: 'nope' }, 'arr-id': 'x' });
  assert.deepEqual(Object.keys(clean).sort(), ['neg-id', 'ok-id']);
  assert.equal(clean['neg-id'].read, 0);
  assert.equal(clean['neg-id'].saved, false);
  assert.equal(clean['neg-id'].updated, '');
  assert.deepEqual(cleanProgress(null), {});
  assert.deepEqual(cleanProgress([1, 2]), {});
});

test('main button goes to the next chapter only when the publisher pattern is known', () => {
  const withTpl = cleanRecord({ ...base, chapters: 10, chapterUrlTemplate: 'https://example.com/read/{n}' });
  assert.equal(nextLink(withTpl, 0), 'https://example.com/series/1');
  assert.equal(nextLink(withTpl, 3), 'https://example.com/read/4');
  assert.equal(nextLink(withTpl, 10), 'https://example.com/read/10');
  const plain = cleanRecord(base);
  assert.equal(nextLink(plain, 5), 'https://example.com/series/1');
});

test('shelf order: in progress (latest first), then saved, then the rest', () => {
  const mk = (id) => cleanRecord({ ...base, id, title: id });
  const [a, b, c, d] = ['aa', 'bb', 'cc', 'dd'].map(mk);
  const progress = {
    bb: { read: 2, saved: false, updated: '2026-12-10T00:00:00.000Z' },
    dd: { read: 1, saved: false, updated: '2026-12-12T00:00:00.000Z' },
    cc: { read: 0, saved: true, updated: '2026-12-11T00:00:00.000Z' }
  };
  assert.deepEqual(arrange([a, b, c, d], progress).map((x) => x.id), ['dd', 'bb', 'cc', 'aa']);
  assert.deepEqual(arrange([a, b], {}).map((x) => x.id), ['aa', 'bb']);
});

test('safeHttps rejects non-https and credentials', () => {
  assert.equal(safeHttps('https://example.com/x'), 'https://example.com/x');
  for (const v of ['http://example.com', 'ftp://example.com', 'data:text/html,hi', '//example.com', 'not a url', '', null, undefined]) assert.equal(safeHttps(v), null);
});

test('shipped catalog is valid, official-site only, and never invents covers or chapter counts', () => {
  const raw = JSON.parse(readFileSync(new URL('../public/stories.json', import.meta.url), 'utf8'));
  const list = cleanCatalog(raw);
  assert.equal(list.length, raw.length, 'every shipped entry must pass validation');
  for (const r of list) {
    assert.ok(/^https:\/\/(www\.)?(viz\.com|webtoons\.com|mangaplus\.shueisha\.co\.jp|tappytoon\.com|tapas\.io|comikey\.com)\//.test(r.url), r.id + ' must point to a known official site');
    assert.equal(r.cover, null, r.id + ' cover needs librarian approval first');
    assert.equal(r.chapters, null, r.id + ' chapter count must be added by the librarian with a date');
  }
});

test('schema is isolated, locked down, and matches the catalog shape', () => {
  const sql = readFileSync(new URL('../supabase/migrations/202612160001_story_catalog.sql', import.meta.url), 'utf8');
  assert.match(sql, /create schema if not exists scholi_stories/);
  assert.match(sql, /revoke all on schema scholi_stories from public, anon, authenticated/);
  for (const t of ['stories', 'story_sources', 'story_covers']) assert.match(sql, new RegExp('alter table scholi_stories\\.' + t + ' enable row level security'));
  assert.doesNotMatch(sql, /grant\s/i);
  assert.doesNotMatch(sql, /reading_progress|auth\.users/i);
});

test('school-hosted covers under /covers/ are allowed, path tricks are not', () => {
  assert.equal(safeCover('/covers/one-piece.webp'), '/covers/one-piece.webp');
  for (const v of ['/covers/../secret.png', '//evil.com/a.png', '/other/a.png', '/covers/a.svg', '/covers/A B.png', 'javascript:alert(1)', 'http://x.com/a.png']) assert.equal(safeCover(v), null, v);
  assert.equal(cleanRecord({ ...base, cover: '/covers/sample-story.jpg', coverApproved: true }).cover, '/covers/sample-story.jpg');
  assert.equal(cleanRecord({ ...base, cover: '/covers/sample-story.jpg' }).cover, null);
});
