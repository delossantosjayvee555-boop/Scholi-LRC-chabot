#!/usr/bin/env node
/**
 * Harvest open catalogue metadata into public/read-catalog.json (+ optional SQL for scholi_read.*).
 *   node scripts/harvest-read-catalog.mjs [--out public/read-catalog.json] [--sql harvest.sql] [--pages 2] [--all-ratings]
 * Metadata only. No chapter images or book text are downloaded. Run from your own machine or a scheduled job:
 * sources are rate-limited (Jikan: 3 requests/second), so requests are paced.
 */
import { writeFileSync } from 'node:fs';
import { searchSource } from '../lib/read/sources.mjs';
import { toSql } from '../lib/read/schema.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]); };
const out = arg('out', 'public/read-catalog.json'), sqlOut = arg('sql', ''), pages = +arg('pages', 2), school = !arg('all-ratings', false);
const UA = 'SCHOLI-READ-harvest/1.0 (+mailto:gslibrary@ssam.edu.ph)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plan = [['mangadex', 'manga'], ['mangadex', 'manhwa'], ['mangadex', 'manhua'], ['mangadex', 'webcomic'], ['mal', 'manga'], ['mal', 'manhwa'], ['mal', 'manhua'], ['mal', 'light-novel'], ['anilist', 'manga'], ['gutenberg', 'novel'], ['gutenberg', 'filipiniana'], ['openlibrary', 'graphic-novel'], ['openlibrary', 'filipiniana']];
const fetchFn = (url, init) => fetch(url, { ...init, headers: { ...(init?.headers || {}), 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
const byId = new Map(), problems = [];
for (const [source, kind] of plan) for (let page = 1; page <= pages; page++) {
  try { const ws = await searchSource(source, { kind, page, limit: 24, schoolMode: school }, { fetchFn }); for (const w of ws) if (!school || w.rating === 'general') byId.set(w.id, w); console.error(`${source}/${kind} p${page}: ${ws.length}`); }
  catch (e) { problems.push(`${source}/${kind} p${page}: ${e.message}`); console.error('FAILED', source, kind, page, e.message); }
  await sleep(450);
}
const works = [...byId.values()];
writeFileSync(out, JSON.stringify({ schema: 1, harvestedAt: new Date().toISOString(), schoolMode: school, works }));
if (sqlOut) writeFileSync(sqlOut, toSql(works));
console.error(`Wrote ${works.length} records to ${out}${sqlOut ? ' and ' + sqlOut : ''}. ${problems.length} request(s) failed.`);
process.exit(works.length ? 0 : 1);
