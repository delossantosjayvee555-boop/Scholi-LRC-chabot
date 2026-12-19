(function () {
  'use strict';
  const LAB = { implemented: ['Searched by ScholiNexus', 'ok'], 'link-only': ['Link only', 'link'], planned: ['Planned', 'plan'], blocked: ['Needs credentials or permission', 'block'] };
  const SC = [['all', 'All'], ['philippines', '🇵🇭 Filipiniana'], ['international', 'International'], ['data', 'Data & statistics']];
  const requestedScope = new URLSearchParams(location.search).get('scope');
  let scope = SC.some(([key]) => key === requestedScope) ? requestedScope : 'all', data = [];
  const $ = (id) => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  function draw() {
    const q = $('hq').value.trim().toLowerCase(), g = $('hg'); g.replaceChildren();
    const list = data.filter((s) => (scope === 'all' || s.scope === scope) && (!q || (s.name + ' ' + s.note + ' ' + s.id).toLowerCase().includes(q)));
    $('hc').textContent = list.length + ' of ' + data.length + ' sources shown';
    if (!list.length) g.append(el('p', 'hub-empty', 'No sources match this filter.'));
    for (const s of list) {
      const c = el('article', 'hub-card'), l = LAB[s.adapter] || ['Unknown', 'plan'];
      c.append(el('span', 'hub-badge ' + l[1], l[0]), el('h3', '', s.name), el('p', 'hub-note2', s.note), el('p', 'hub-meta', s.scope === 'philippines' ? 'Philippines · ' + s.method : s.scope + ' · ' + s.method));
      if (s.disabledReason) c.append(el('p', 'hub-meta', s.disabledReason));
      const a = el('a', '', 'Open official site ↗'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; c.append(a); g.append(c);
    }
  }
  fetch('/research-registry.json').then((r) => r.json()).then((j) => { data = j.sources; const t = $('hs'); for (const [k, n] of SC) { const b = el('button', k === scope ? 'on' : '', n); b.type = 'button'; b.setAttribute('aria-pressed', String(k === scope)); b.onclick = () => { scope = k; t.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); draw(); }; t.append(b); } $('hq').addEventListener('input', draw); draw(); }).catch(() => { $('hc').textContent = 'The source list could not be loaded. Please try again.'; });
})();
