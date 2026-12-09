import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const rd = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');

test('arcade loads the FX layer once and the game code is untouched by it', () => {
  const h = rd('arcade.html');
  assert.equal(h.split('/arcade-fx.css').length - 1, 1);
  assert.equal(h.split('/arcade-fx.js').length - 1, 1);
  // original game mechanics still present
  for (const k of ['function tmove', 'flap()', 'hold(1)', "data-a=\"tm\"", 'scholi-arcade', 'startGame']) assert.ok(h.includes(k), k);
});

test('arcade-fx.js parses and never reaches into game internals', () => {
  execFileSync(process.execPath, ['--check', new URL('../public/arcade-fx.js', import.meta.url).pathname]);
  const js = rd('arcade-fx.js').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const internal of ['tmove(', 'startGame', 'wpick', 'localStorage', 'fetch(', 'XMLHttpRequest', 'eval(']) assert.ok(!js.includes(internal), internal);
  assert.ok(!/https?:\/\//.test(js), 'no remote resources');
});

test('motion is opt-out aware (reduced motion, data saver) in CSS and JS', () => {
  assert.match(rd('arcade-fx.css'), /@media \(prefers-reduced-motion:reduce\)/);
  const js = rd('arcade-fx.js');
  assert.match(js, /prefers-reduced-motion: reduce/);
  assert.match(js, /saveData/);
});

test('swipe/hold games opt out of page scroll gestures; controls get finger-sized targets', () => {
  const c = rd('arcade-fx.css');
  assert.match(c, /#bc,#fc,#pcv,#snc,#rv,canvas\.cv2\{touch-action:none/);
  assert.match(c, /@media \(pointer:coarse\)[\s\S]*min-height:48px/);
  assert.match(c, /touch-action:manipulation/);
});

test('animations avoid layout-triggering properties', () => {
  const c = rd('arcade-fx.css');
  const kf = [...c.matchAll(/@keyframes [\w-]+\{[\s\S]*?\}\s*(?=\n|\.|@|$)/g)].map((m) => m[0]).join('\n');
  assert.ok(!/(^|[{;\s])(width|height|top|left|margin|padding)\s*:/.test(kf.replace(/--[\w-]+:[^;}]+/g, '')), 'keyframes should only use transform/opacity/box-shadow');
});
