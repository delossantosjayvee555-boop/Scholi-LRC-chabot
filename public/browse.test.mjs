import test from 'node:test';
import assert from 'node:assert/strict';
import { browse } from '../api/browse.mjs';
const get = (q) => browse(new URLSearchParams(q));
test('browses by title letter', () => { const r = get('by=title&key=V'); assert.ok(r.total > 0); assert.ok(r.items.every((i) => i.group === 'V')); });
test('browses by author search', () => assert.ok(get('by=author&q=king').items.every((i) => /king/i.test(i.a))));
test('browses by Dewey class', () => assert.ok(get('by=call&key=5').items.every((i) => i.group.startsWith('500'))));
test('never returns prices', () => assert.ok(!/price/i.test(JSON.stringify(get('by=call')))));
