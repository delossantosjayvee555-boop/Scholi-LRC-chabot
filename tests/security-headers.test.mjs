import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cfg = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const headersFor = (source) => Object.fromEntries((cfg.headers.find((h) => h.source === source)?.headers || []).map((h) => [h.key.toLowerCase(), h.value]));

test('every page gets the baseline browser-security headers', () => {
  const h = headersFor('/(.*)');
  assert.equal(h['x-content-type-options'], 'nosniff');
  assert.equal(h['referrer-policy'], 'strict-origin-when-cross-origin');
  assert.match(h['strict-transport-security'], /max-age=\d{7,}/);
  assert.equal(h['x-frame-options'], undefined, 'framing is governed per route by frame-ancestors, not a blanket SAMEORIGIN');
  assert.equal(h['cross-origin-opener-policy'], 'same-origin');
});

test('Permissions-Policy disables hardware features the app does not use and keeps the ones it does', () => {
  const pp = headersFor('/(.*)')['permissions-policy'];
  for (const f of ['camera', 'microphone', 'geolocation', 'payment']) assert.match(pp, new RegExp(`${f}=\\(\\)`));
  assert.match(pp, /clipboard-write=\(self\)/, 'copy buttons use navigator.clipboard');
  assert.match(pp, /fullscreen=\(self\)/, 'arcade uses requestFullscreen');
});

test('API responses are never cached by shared caches', () => {
  assert.equal(headersFor('/api/(.*)')['cache-control'], 'no-store');
});

test('the existing strict CSP on /writing.html is still present', () => {
  assert.match(headersFor('/writing.html')['content-security-policy'], /default-src 'self'/);
});
