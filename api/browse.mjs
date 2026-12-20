import {protectNodeRoute} from '../lib/feature-routes.mjs';
/** Browse the library catalog by title, author or call number. Prices are never returned. */
import { readFileSync } from 'node:fs';

const STATUS = ['Available', 'Checked out', 'Lost', 'In processing', 'Out for repair'];
export const CLASSES = ['Computer science & general', 'Philosophy & psychology', 'Religion', 'Social sciences', 'Language', 'Science', 'Technology', 'Arts & recreation', 'Literature', 'History & geography'];
let cache;
const fold = (s) => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
const sortText = (s) => fold(s).replace(/^[^a-z0-9]+/, '').replace(/^(the|an|a) /, '');
const initial = (s) => (/^[a-z]/.test(s) ? s[0].toUpperCase() : '#');
const dewey = (cn) => (String(cn || '').match(/(?:^|\s)(\d{3})(?:\.\d+)?(?=\s|$)/) || [])[1];

function load() {
  if (cache) return cache;
  const kb = JSON.parse(readFileSync(new URL('../public/knowledge_base.json', import.meta.url), 'utf8'));
  const books = kb.collection.filter((b) => (b.lib || 'GS') === 'GS').map((b) => {
    const ts = sortText(b.t); const as = b.a ? sortText(b.a) : ''; const d = dewey(b.cn);
    return { b, ts, as, tl: initial(ts), al: b.a ? initial(as) : 'None', cl: d ? d[0] : 'None', num: d ? Number((String(b.cn).match(/\d{3}(\.\d+)?/) || [0])[0]) : 9999 };
  });
  const cmp = new Intl.Collator('en', { numeric: true }).compare;
  const sorted = {
    title: [...books].sort((x, y) => cmp(x.ts, y.ts)),
    author: [...books].sort((x, y) => !x.as - !y.as || cmp(x.as, y.as) || cmp(x.ts, y.ts)),
    call: [...books].sort((x, y) => x.num - y.num || cmp(x.b.cn || '', y.b.cn || '')),
  };
  return (cache = { sorted, asof: kb.meta?.catalog_asof || '' });
}

export function browse(params) {
  const by = ['title', 'author', 'call'].includes(params.get('by')) ? params.get('by') : 'title';
  const data = load();
  const coll = params.get('coll') || '';
  const q = fold((params.get('q') || '').slice(0, 100)).trim();
  const field = (x) => fold(by === 'title' ? x.b.t : by === 'author' ? x.b.a : x.b.cn);
  let list = data.sorted[by].filter((x) => !q || field(x).includes(q));
  const collections = {};
  for (const x of list) collections[x.b.c] = (collections[x.b.c] || 0) + 1;
  if (coll) list = list.filter((x) => x.b.c === coll);
  const keyOf = (x) => (by === 'title' ? x.tl : by === 'author' ? x.al : x.cl);
  const keys = {};
  for (const x of list) keys[keyOf(x)] = (keys[keyOf(x)] || 0) + 1;
  const key = params.get('key') || '';
  if (key) list = list.filter((x) => keyOf(x) === key);
  const size = 25; const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(pages, Math.max(1, parseInt(params.get('page'), 10) || 1));
  const items = list.slice((page - 1) * size, page * size).map(({ b, cl }) => ({
    id: b.id, t: b.t, a: b.a || '', y: b.y || '', cn: b.cn || '', c: b.c, n: b.n, av: b.av,
    group: by === 'title' ? initial(sortText(b.t)) : by === 'author' ? b.a || 'No author listed' : cl === 'None' ? 'No Dewey number' : `${cl}00 · ${CLASSES[cl]}`,
    copies: (b.cp || []).slice(0, 40).map((c) => ({ barcode: c[0], call: c[1] ? `${b.cn} ${c[1]}` : b.cn, status: STATUS[c[2]] || 'Available' })),
  }));
  return { ok: true, by, total: list.length, page, pages, keys, collections, items, asof: data.asof };
}

function handler(req, res) {
  const send = (status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', status === 200 ? 'public, s-maxage=300' : 'no-store'); res.end(JSON.stringify(body)); };
  if (req.method !== 'GET') return send(405, { ok: false, error: 'Use GET.' });
  try { return send(200, browse(new URL(req.url, 'http://localhost').searchParams)); } catch { return send(500, { ok: false, error: 'The catalog could not be loaded.' }); }
}


export default function protectedHandler(req,res){return protectNodeRoute('/api/browse',handler,req,res);}
