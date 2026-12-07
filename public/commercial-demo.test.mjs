import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('commercial demo page exposes independent demo and similarity content', () => {
  const html = fs.readFileSync(new URL('./commercial-demo.html', import.meta.url), 'utf8');
  assert.match(html, /Commercial edition preview/);
  assert.match(html, /RapidFuzz/);
  assert.match(html, /Datasketch/);
  assert.match(html, /Textreuse/);
  assert.match(html, /No institution or SSAM data is connected/);
});

test('commercial demo assets are linked and demo script exists', () => {
  const html = fs.readFileSync(new URL('./commercial-demo.html', import.meta.url), 'utf8');
  assert.match(html, /commercial-demo\.css/);
  assert.match(html, /commercial-demo\.js/);
  assert.ok(fs.existsSync(new URL('./commercial-demo.css', import.meta.url)));
  assert.ok(fs.existsSync(new URL('./commercial-demo.js', import.meta.url)));
});
