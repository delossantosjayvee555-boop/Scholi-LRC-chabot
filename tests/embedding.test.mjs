import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { frameAncestorsValue, normalizeEmbedOrigin, MICROSOFT_HOSTS } from '../lib/security/embed-origins.mjs';

const cfg = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const rules = cfg.headers.map((h) => ({ ...h, re: new RegExp('^' + h.source.replace(/\\\\/g, '\\') + '$') }));
const csp = (path) => rules.filter((r) => r.re.test(path)).flatMap((r) => r.headers).filter((h) => h.key === 'Content-Security-Policy').map((h) => h.value);

test('public pages may be framed by Teams / Microsoft 365 and by self', () => {
  for (const path of ['/index.html', '/arcade.html', '/teacher.html', '/catalog.html']) {
    const v = csp(path).join(' ');
    assert.match(v, /frame-ancestors 'self'/, path);
    for (const host of ['https://teams.microsoft.com', 'https://*.teams.microsoft.com', 'https://*.cloud.microsoft']) assert.ok(v.includes(host), `${path} missing ${host}`);
  }
});

test('admin pages, the writing page and the API can NOT be embedded by third parties', () => {
  for (const path of ['/requests-admin.html', '/requests-admin', '/visual-admin.html']) {
    const v = csp(path);
    assert.deepEqual(v, ["frame-ancestors 'self'"], path);
  }
  assert.match(csp('/writing.html').join(' '), /frame-ancestors 'self'/);
  assert.ok(!csp('/writing.html').join(' ').includes('microsoft'));
  assert.ok(csp('/api/backup').includes("frame-ancestors 'none'"));
});

test('origin validation rejects anything that would widen framing unsafely', () => {
  assert.equal(normalizeEmbedOrigin('https://School.Example.edu'), 'https://school.example.edu');
  assert.equal(normalizeEmbedOrigin('https://*.partner.org'), 'https://*.partner.org');
  for (const bad of ['http://school.edu', '*', 'https://*', 'https://localhost', 'https://10.0.0.1', 'https://a.edu/path', 'https://u:p@a.edu', 'javascript:alert(1)', '', 'https://a.edu?x=1'])
    assert.throws(() => normalizeEmbedOrigin(bad), bad);
});

test('frameAncestorsValue always keeps self + Microsoft hosts and dedupes extras', () => {
  const v = frameAncestorsValue(['https://school.example.edu', 'https://school.example.edu']);
  assert.ok(v.startsWith("frame-ancestors 'self' "));
  for (const h of MICROSOFT_HOSTS) assert.ok(v.includes(h));
  assert.equal(v.split('https://school.example.edu').length - 1, 1);
});

test('every public page loads the embed helper; helper is inert outside frames and TeamsJS is vendored', () => {
  const dir = new URL('../public/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.html'))) assert.ok(readFileSync(new URL(f, dir), 'utf8').includes('/scholi-embed.js'), f);
  const js = readFileSync(new URL('scholi-embed.js', dir), 'utf8');
  assert.match(js, /window\.self !== window\.top/);
  assert.match(js, /if \(!framed\) return;/);
  assert.ok(!/https?:\/\//.test(js.replace(/\/\*[\s\S]*?\*\//g, '')), 'embed helper must not load remote code');
  assert.ok(readFileSync(new URL('vendor/teams-js/MicrosoftTeams.min.js', dir)).length > 100000);
});
