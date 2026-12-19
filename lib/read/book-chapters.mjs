// Direct chapter links for BOOKS in SCHOLI READ, built from public bibliographic metadata (Crossref chapter records).
// Each chapter links to its DOI (https://doi.org/...), which resolves to the publisher's own chapter page, so the
// publisher keeps the visit and any access control. Nothing is hosted or copied. Pure module: fetch is injected.
import { isbnValid } from './schema.mjs';

const API = 'https://api.crossref.org';
const DOI_RE = /^10\.\d{4,9}\/\S+$/;
const ROWS = 200;

const clean = s => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const isbnDigits = raw => String(raw || '').replace(/[-\s]/g, '').toUpperCase();

export const normalizeDoi = raw => {
  const d = clean(raw).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  return DOI_RE.test(d) ? d : null;
};

/** A chapter link is only ever the DOI resolver. Returns the https URL or null. */
export function chapterDoiUrl(doi) {
  const d = normalizeDoi(doi);
  return d ? 'https://doi.org/' + d.split('/').map(encodeURIComponent).join('/') : null;
}

const pageStart = p => { const m = /^[a-z]?(\d{1,6})/i.exec(clean(p)); return m ? Number(m[1]) : null; };
const pageEnd = p => { const m = /[-\u2013](?:[a-z]?)(\d{1,6})\s*$/i.exec(clean(p)); return m ? Number(m[1]) : null; };
const nameOf = a => clean([a?.given, a?.family].filter(Boolean).join(' ') || a?.name);

/**
 * Crossref "works" items of type book-chapter -> ordered chapter list [{ n, title, url, site, doi, authors, pageFirst, pageLast }].
 * Order is by first page; chapters without pages follow in the order Crossref returned them. One entry per DOI.
 */
export function chaptersFromCrossref(items) {
  const seen = new Set(), rows = [];
  (items || []).forEach((it, i) => {
    const doi = normalizeDoi(it?.DOI), url = doi && chapterDoiUrl(doi), title = clean(Array.isArray(it?.title) ? it.title[0] : it?.title).slice(0, 160);
    if (!doi || !url || !title || seen.has(doi.toLowerCase())) return;
    seen.add(doi.toLowerCase());
    const first = pageStart(it.page), last = pageEnd(it.page);
    rows.push({ i, first, last: last != null && first != null && last >= first ? last : null, doi, url, title, site: clean(it.publisher).slice(0, 80) || 'the publisher', authors: (it.author || []).map(nameOf).filter(Boolean).slice(0, 8) });
  });
  rows.sort((a, b) => (a.first ?? Infinity) - (b.first ?? Infinity) || a.i - b.i);
  return rows.map((r, k) => ({ n: k + 1, title: r.title, url: r.url, site: r.site, doi: r.doi, authors: r.authors, pageFirst: r.first, pageLast: r.last }));
}

const getJson = async (fetchFn, url) => { const r = await fetchFn(url, { headers: { accept: 'application/json' } }); if (r.status === 404) return null; if (!r.ok) throw Object.assign(new Error('Crossref ' + r.status), { status: 502 }); return r.json(); };

/** ISBN for a book DOI, taken from its Crossref record (null when there is none). */
export async function isbnForDoi(doi, { fetchFn = globalThis.fetch } = {}) {
  const d = normalizeDoi(doi); if (!d) return null;
  const j = await getJson(fetchFn, `${API}/works/${d.split('/').map(encodeURIComponent).join('/')}?select=ISBN`);
  return (j?.message?.ISBN || []).map(isbnDigits).find(isbnValid) || null;
}

/**
 * { isbn?, doi? } -> { isbn, chapters:[...], first, latest, total, source:'crossref' }
 * Coverage depends on what the publisher deposited: a book without chapter DOIs returns an empty list
 * (the caller then keeps showing the book's own page).
 */
export async function findBookChapters(q, { fetchFn = globalThis.fetch, maxPages = 2 } = {}) {
  let isbn = isbnDigits(q.isbn); if (!isbnValid(isbn)) isbn = '';
  if (!isbn && q.doi) isbn = (await isbnForDoi(q.doi, { fetchFn })) || '';
  if (!isbn) return { isbn: null, chapters: [], first: null, latest: null, total: 0, source: 'crossref' };
  const items = [];
  for (let page = 0; page < maxPages; page++) {
    const url = `${API}/works?` + new URLSearchParams({ filter: `type:book-chapter,isbn:${isbn}`, rows: String(ROWS), offset: String(page * ROWS), select: 'DOI,title,page,author,publisher' });
    const j = await getJson(fetchFn, url); const got = j?.message?.items || []; items.push(...got);
    if (got.length < ROWS) break;
  }
  const chapters = chaptersFromCrossref(items);
  return { isbn, chapters, first: chapters[0] || null, latest: chapters[chapters.length - 1] || null, total: chapters.length, source: 'crossref' };
}
