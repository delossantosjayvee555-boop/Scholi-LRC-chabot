(function () {
  'use strict';
  const LAB = { implemented: ['Searched by ScholiNexus', 'ok'], 'link-only': ['Link only', 'link'], planned: ['Planned', 'plan'], blocked: ['Needs credentials or permission', 'block'] };
  const SC = [['all', 'All'], ['philippines', '🇵🇭 Filipiniana'], ['international', 'International'], ['data', 'Data & statistics']];
  const SECTION = {
    philippines: ['🇵🇭 Filipiniana and Philippine sources', 'Works by Philippine institutions, journals and archives. Many have no public search service, so they open on the official site.'],
    international: ['🌍 International scholarly sources', 'Open indexes for articles, preprints, books and datasets from around the world.'],
    data: ['📊 Data and statistics', 'Official statistics and open datasets you can cite as evidence.']
  };
  const ACC = [['any', 'Any access'], ['implemented', 'Searched by ScholiNexus'], ['link-only', 'Link only'], ['other', 'Planned or restricted']];
  const METHOD = { api: 'Live search through an API', conditional: 'Searched only when a key or condition is met', harvest: 'Saved records, harvested in batches', link: 'Direct link to the official site' };
  const RANK = { implemented: 0, 'link-only': 1, planned: 2, blocked: 3 };
  const P = new URLSearchParams(location.search), pick = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
  let scope = pick(P.get('scope'), SC, 'all'), access = pick(P.get('access'), ACC, 'any'), sort = P.get('sort') === 'az' ? 'az' : 'status', data = [];
  const $ = (id) => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  function mark(text, q) {
    const out = document.createDocumentFragment(), i = q ? text.toLowerCase().indexOf(q) : -1;
    if (i < 0) { out.append(text); return out; }
    out.append(text.slice(0, i), el('mark', '', text.slice(i, i + q.length)), text.slice(i + q.length)); return out;
  }
  function chips(host, list, get, set, label) {
    host.setAttribute('aria-label', label);
    for (const [k, n] of list) {
      const b = el('button', get() === k ? 'on' : '', n); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(get() === k));
      b.onclick = () => { set(k); host.querySelectorAll('button').forEach((x) => { const on = x.dataset.k === k; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }); draw(); };
      host.append(b);
    }
  }
  function remember(q) {
    const p = new URLSearchParams();
    if (scope !== 'all') p.set('scope', scope); if (access !== 'any') p.set('access', access); if (sort !== 'status') p.set('sort', sort); if (q) p.set('q', q);
    try { history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch { /* ignore */ }
  }
  const inAccess = (s) => access === 'any' || (access === 'other' ? !['implemented', 'link-only'].includes(s.adapter) : s.adapter === access);
  function card(s, q) {
    const c = el('article', 'hub-card'), l = LAB[s.adapter] || ['Unknown', 'plan'], h = el('h3');
    h.append(mark(s.name, q));
    const note = el('p', 'hub-note2'); note.append(mark(s.note || '', q));
    c.append(el('span', 'hub-badge ' + l[1], l[0]), h, note, el('p', 'hub-meta', METHOD[s.method] || s.method));
    c.append(el('p', 'hub-meta hub-ver', s.verifiedLive ? 'Checked ' + (s.lastVerified || 'recently') : 'Terms and availability not verified live'));
    if (s.disabledReason) c.append(el('p', 'hub-meta', s.disabledReason));
    const a = el('a', '', 'Open official site ↗'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.append(a); return c;
  }
  function draw() {
    const raw = $('hq').value.trim(), q = raw.toLowerCase(), g = $('hg'); g.replaceChildren(); remember(raw);
    const list = data.filter((s) => (scope === 'all' || s.scope === scope) && inAccess(s) && (!q || (s.name + ' ' + s.note + ' ' + s.id + ' ' + (METHOD[s.method] || '')).toLowerCase().includes(q)));
    list.sort((a, b) => (sort === 'az' ? 0 : (RANK[a.adapter] ?? 4) - (RANK[b.adapter] ?? 4)) || a.name.localeCompare(b.name));
    const n = (k) => list.filter((s) => s.adapter === k).length;
    $('hc').textContent = list.length + ' of ' + data.length + ' sources shown. ' + n('implemented') + ' searched by ScholiNexus, ' + n('link-only') + ' link only, ' + (list.length - n('implemented') - n('link-only')) + ' planned or restricted.';
    if (!list.length) { g.append(el('p', 'hub-empty', 'No sources match this filter. Clear the search box or choose Any access.')); return; }
    for (const key of ['philippines', 'international', 'data']) {
      const rows = list.filter((s) => s.scope === key); if (!rows.length) continue;
      const sec = el('section', 'hub-sec'), grid = el('div', 'hub-grid');
      sec.append(el('h2', '', SECTION[key][0] + ' (' + rows.length + ')'), el('p', 'hub-lead', SECTION[key][1]));
      rows.forEach((s) => grid.append(card(s, q))); sec.append(grid); g.append(sec);
    }
  }
  fetch('/research-registry.json').then((r) => r.json()).then((j) => {
    data = j.sources || [];
    chips($('hs'), SC, () => scope, (k) => { scope = k; }, 'Scope'); chips($('ha'), ACC, () => access, (k) => { access = k; }, 'Access');
    $('hsort').value = sort; $('hsort').onchange = () => { sort = $('hsort').value === 'az' ? 'az' : 'status'; draw(); };
    $('hq').value = (P.get('q') || '').slice(0, 80); $('hq').addEventListener('input', draw);
    addEventListener('keydown', (e) => { if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); $('hq').focus(); } });
    draw();
  }).catch(() => { $('hc').textContent = 'The source list could not be loaded. Please try again.'; });
})();
