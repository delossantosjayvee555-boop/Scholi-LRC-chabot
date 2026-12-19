/* ScholiNexus Research Basket: save sources while researching, add notes, export a bibliography.
 * No dependencies. Browser: window.ScholiBasket. Node (tests): module.exports.
 * Data stays in this browser (localStorage). Nothing is sent to the server. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScholiBasket = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const STORE_KEY = 'scholi.basket.v1';
  const MAX_ITEMS = 200;
  const MAX_NOTE = 1200;
  /** CRAAP source-evaluation criteria (Currency, Relevance, Authority, Accuracy, Purpose). */
  const CRITERIA = [
    ['Currency', 'Is it recent enough for my topic?'],
    ['Relevance', 'Does it help answer my research question?'],
    ['Authority', 'Are the authors and the journal or publisher credible?'],
    ['Accuracy', 'Is it supported by evidence and references?'],
    ['Purpose', 'Is it meant to inform, not to sell or persuade?']
  ];
  const cut = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

  /** Stable identity for a source: DOI first, then URL, then title + year. */
  function keyOf(r) {
    const link = cut(r && (r.url || r.full_text_url), 600);
    const doi = cut(r && r.doi || (/^https?:\/\/(dx\.)?doi\.org\//i.test(link) ? link.split(/[?#]/)[0] : ''), 300).replace(/^doi:\s*/i,'').toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '');
    if (doi) return 'doi:' + doi;
    const url = link.replace(/([?&])(?:utm_\w+|fbclid|gclid)=[^&#]*/gi,'$1').replace(/[?&]+$/,'').replace(/\?&+/,'?').replace(/&+/g,'&').toLowerCase().replace(/\/+$/, '');
    if (url) return 'url:' + url;
    const t = cut(r && r.title, 300).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    return 'title:' + t + '|' + cut(r && r.year, 8);
  }

  /** Keep only the fields we store, with length limits. */
  function normalize(r) {
    const authors = (Array.isArray(r && r.authors) ? r.authors : []).slice(0, 30).map((a) => ({
      family: cut(a && a.family, 80), given: cut(a && a.given, 80), name: cut(a && a.name, 160)
    })).filter((a) => a.family || a.name);
    const out = {
      title: cut(r && r.title, 400) || 'Untitled record',
      authors,
      year: cut(r && r.year, 8),
      journal: cut(r && (r.journal || r.container_title), 300),
      publisher: cut(r && r.publisher, 200),
      type: cut(r && r.type, 60),
      volume: cut(r && r.volume, 20),
      issue: cut(r && r.issue, 20),
      pages: cut(r && r.pages, 40),
      doi: cut(r && r.doi, 300).replace(/^doi:\s*/i,'').replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''),
      url: /^https?:\/\//i.test(cut(r && (r.url || r.full_text_url), 600)) ? cut(r.url || r.full_text_url, 600) : '',
      apa7: cut(r && r.apa7, 1500),
      note: cut(r && r.note, MAX_NOTE),
      checks: [...new Set((Array.isArray(r && r.checks) ? r.checks : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < CRITERIA.length))].sort()
    };
    out.key = keyOf(out);
    return out;
  }

  function add(list, rec, now) {
    const item = normalize(rec);
    if (list.some((x) => x.key === item.key)) return { list, added: false, key: item.key };
    if (list.length >= MAX_ITEMS) return { list, added: false, key: item.key, full: true };
    item.added = now || new Date().toISOString();
    return { list: list.concat(item), added: true, key: item.key };
  }
  const remove = (list, key) => list.filter((x) => x.key !== key);
  const setNote = (list, key, note) => list.map((x) => (x.key === key ? Object.assign({}, x, { note: cut(note, MAX_NOTE) }) : x));
  const toggleCheck = (list, key, i) => list.map((x) => {
    if (x.key !== key || !(i >= 0 && i < CRITERIA.length)) return x;
    const on = x.checks.includes(i);
    return Object.assign({}, x, { checks: (on ? x.checks.filter((c) => c !== i) : x.checks.concat(i)).sort() });
  });
  const evalScore = (x) => x.checks.length;
  const evalText = (x) => (x.checks.length ? `${x.checks.length}/${CRITERIA.length} (${x.checks.map((i) => CRITERIA[i][0]).join(', ')})` : '');
  const has = (list, key) => list.some((x) => x.key === key);

  /** The reference text. Falls back to a basic APA-like line when the server gave no apa7. */
  function referenceOf(x) {
    if (x.apa7) return x.apa7;
    const who = x.authors.map((a) => a.name || (a.family + (a.given ? ', ' + a.given : ''))).join('; ') || 'Author unknown';
    const tail = x.doi ? ' https://doi.org/' + x.doi : (x.url ? ' ' + x.url : '');
    return `${who} (${x.year || 'n.d.'}). ${x.title}.${x.journal ? ' *' + x.journal + '*.' : ''}${tail}`;
  }
  const plain = (s) => String(s).replace(/\*/g, '');

  /** APA lists are alphabetical by first author (or title when there is no author). */
  function sortApa(list) {
    const k = (x) => plain(referenceOf(x)).toLowerCase().replace(/^[^a-z0-9]+/, '');
    return list.slice().sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0));
  }

  /** Bibliography as text. opts.annotated adds each note under its reference; opts.markdown keeps *italics*. */
  function bibliography(list, opts) {
    const o = opts || {};
    const items = sortApa(list);
    return items.map((x) => {
      const ref = o.markdown ? referenceOf(x) : plain(referenceOf(x));
      if (!o.annotated) return ref;
      const extra = [x.checks.length ? `    Evaluation: ${evalText(x)}` : '', x.note ? `    Annotation: ${x.note}` : ''].filter(Boolean);
      return extra.length ? `${ref}\n${extra.join('\n')}` : ref;
    }).join('\n\n');
  }

  function load(storage) {
    try {
      const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!s) return [];
      const raw = JSON.parse(s.getItem(STORE_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      const seen = new Set();
      return raw.slice(0, MAX_ITEMS).map((r) => Object.assign(normalize(r), { added: cut(r && r.added, 40) })).filter((x) => !seen.has(x.key) && seen.add(x.key));
    } catch (e) { return []; }
  }
  function save(list, storage) {
    try {
      const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!s) return false;
      s.setItem(STORE_KEY, JSON.stringify(list));
      return true;
    } catch (e) { return false; }
  }

  return { STORE_KEY, MAX_ITEMS, CRITERIA, toggleCheck, evalScore, evalText, keyOf, normalize, add, remove, setNote, has, sortApa, referenceOf, bibliography, load, save };
});
