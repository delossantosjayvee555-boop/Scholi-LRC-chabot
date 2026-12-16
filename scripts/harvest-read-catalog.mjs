#!/usr/bin/env node
/**
 * Harvest open catalogue metadata into public/read-catalog.json (+ optional SQL for scholi_read.*).
 *   node scripts/harvest-read-catalog.mjs [--out public/read-catalog.json] [--sql harvest.sql] [--pages 2] [--review public/read-reviewed.json] [--candidates review.csv] [--all-ratings]
 * Metadata only. No chapter images or book text are downloaded. Run from your own machine or a scheduled job:
 * sources are rate-limited (Jikan: 3 requests/second), so requests are paced.
 */
import { writeFileSync } from 'node:fs';
import { searchSource, applyReview } from '../lib/read/sources.mjs';
import { toSql } from '../lib/read/schema.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || i + 1 >= process.argv.length ? true : process.argv[i + 1]); };
const out = arg('out', 'public/read-catalog.json'), sqlOut = arg('sql', ''), pages = Math.min(100,Math.max(1,+arg('pages', 25)||25)), school = !arg('all-ratings', false);
const reviewFile = arg('review', 'public/read-reviewed.json'), candOut = arg('candidates', '');
import { existsSync, readFileSync } from 'node:fs';
const reviewed = existsSync(reviewFile) ? JSON.parse(readFileSync(reviewFile, 'utf8')) : {};
const UA = 'SCHOLI-READ-harvest/1.0 (+mailto:gslibrary@ssam.edu.ph)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plan = [['mangadex', 'manga'], ['mangadex', 'manhwa'], ['mangadex', 'manhua'], ['mangadex', 'webcomic'], ['mal', 'manga'], ['mal', 'manhwa'], ['mal', 'manhua'], ['mal', 'light-novel'], ['anilist', 'manga'], ['anilist', 'manhwa'], ['anilist', 'manhua'], ['gutenberg', 'novel'], ['gutenberg', 'filipiniana'], ['openlibrary', 'graphic-novel'], ['openlibrary', 'filipiniana']];
const fetchFn = (url, init) => fetch(url, { ...init, headers: { ...(init?.headers || {}), 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
const cand = new Map(), byId = new Map(), problems = [];
if(existsSync(out)){try{for(const w of JSON.parse(readFileSync(out,'utf8')).works||[])if(w.id&&(!school||w.rating==='general'))byId.set(w.id,w);}catch{}}
for (const [source, kind] of plan) for (let page = 1; page <= pages; page++) {
  try { const ws = await searchSource(source, { kind, page, limit: 24, schoolMode: school }, { fetchFn }); for (const w of applyReview(ws, reviewed)) { if (w.rating !== 'mature' && w.access === 'official-link') cand.set(w.id, w); } for (const w of applyReview(ws, reviewed)) if (!school || w.rating === 'general') byId.set(w.id, w); console.error(`${source}/${kind} p${page}: ${ws.length}`); }
  catch (e) { problems.push(`${source}/${kind} p${page}: ${e.message}`); console.error('FAILED', source, kind, page, e.message); }
  await sleep(1500);
}
const works = [...byId.values()];
if (candOut) { const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"'; writeFileSync(candOut, ['id,title,kind,rating,official_link,approve(general/teen/mature)', ...[...cand.values()].map(w => [w.id, w.title, w.kind, w.rating, w.links.find(l => l.kind === 'official')?.url].map(q).join(',') + ',')].join('\n')); console.error('Review candidates:', cand.size, '->', candOut); }
writeFileSync(out, JSON.stringify({ schema: 1, harvestedAt: new Date().toISOString(), schoolMode: school, works }));
if (sqlOut) writeFileSync(sqlOut, toSql(works));
console.error(`Wrote ${works.length} records to ${out}${sqlOut ? ' and ' + sqlOut : ''}. ${problems.length} request(s) failed.`);
process.exit(works.length ? 0 : 1);
