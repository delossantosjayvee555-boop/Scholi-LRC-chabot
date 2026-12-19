/* ScholiNexus APA 7th edition references for "General knowledge" answers, with copy and export.
   Needs scholi-answer.js (layout) and scholi-export.js (files). No other dependencies. */
(function (root) {
  'use strict';
  const doc = root.document;
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const SELECT = '.gk-summary, .gk-body p, .gk-body li, .gk-card:not(.apa-card) p, .gk-card:not(.apa-card) li, .gk-card:not(.apa-card) tbody tr, .gk-take p';

  /** The factual statements in an answer, each with the element its citation belongs to. */
  function statementsOf(gk) {
    const out = [];
    gk.querySelectorAll(SELECT).forEach((n) => {
      let text, target = n;
      if (n.tagName === 'TR') {
        const heads = [...n.closest('table').querySelectorAll('th')].map((h) => h.textContent.trim());
        text = [...n.children].map((c, i) => (heads[i] ? heads[i] + ': ' : '') + c.textContent.trim()).join('; ');
        target = n.lastElementChild;
      } else text = n.textContent.trim();
      if (target && text.length >= 8 && !/\?$/.test(text)) out.push({ text: text.slice(0, 400), target });
    });
    return out.slice(0, 30);
  }

  const runsNode = (runs, cls) => {
    const p = el('p', cls);
    runs.forEach((r) => {
      String(r.t).split(/(https?:\/\/\S+)/).forEach((part) => {
        if (!part) return;
        let node;
        if (/^https?:\/\//.test(part)) { node = el('a', '', part); node.href = part; node.target = '_blank'; node.rel = 'noopener'; }
        else node = doc.createTextNode(part);
        if (r.i) { const em = el('em'); em.appendChild(node); node = em; }
        p.appendChild(node);
      });
    });
    return p;
  };

  function cite(statements, data) {
    const byId = new Map(data.references.map((r) => [r.id, r]));
    statements.forEach((s, i) => {
      const list = (data.citations[i] || []).map((c) => byId.get(c.source)).filter(Boolean);
      if (!list.length) return;
      const mark = el('span', 'apa-cite', ' (' + list.map((r) => r.intext.slice(1, -1)).join('; ') + ')');
      // APA puts the citation before the closing period.
      let last = s.target; while (last.lastChild) last = last.lastChild;
      const stop = last.nodeType === 3 && /\.\s*$/.test(last.nodeValue);
      if (stop) last.nodeValue = last.nodeValue.replace(/\.\s*$/, '');
      s.target.appendChild(mark);
      if (stop) s.target.appendChild(doc.createTextNode('.'));
    });
  }

  /** A clean copy of the answer for copying and exporting: no buttons, follow-up question or on-screen extras. */
  function exportNode(gk) {
    const c = gk.cloneNode(true);
    c.querySelectorAll('.apa-noexport, .gk-follow, .gk-badge, button, details').forEach((n) => n.remove());
    // Numbered steps keep their numbers in every export format.
    c.querySelectorAll('ol').forEach((ol) => {
      const start = ol.start || 1, group = el('div');
      [...ol.children].forEach((li, i) => { const p = el('p'); p.append(start + i + '. ', ...li.childNodes); group.appendChild(p); });
      ol.replaceWith(group);
    });
    const box = el('div'); box.appendChild(c); return box;
  }
  const richHtml = (node) => {
    const c = node.cloneNode(true);
    c.querySelectorAll('.apa-ref').forEach((p) => p.setAttribute('style', 'margin:0 0 0 .5in;text-indent:-.5in;line-height:2'));
    c.querySelectorAll('table').forEach((t) => { t.setAttribute('border', '1'); t.setAttribute('style', 'border-collapse:collapse'); });
    c.querySelectorAll('[class]').forEach((n) => n.removeAttribute('class'));
    return '<div style="font-family:\'Times New Roman\',serif;font-size:12pt">' + c.innerHTML + '</div>';
  };

  /** Copies with italics and hanging indent where the browser allows it, plain text otherwise. */
  async function copyRich(node, btn) {
    const X = root.ScholiExport, text = X.toText(node);
    try {
      await root.navigator.clipboard.write([new root.ClipboardItem({ 'text/html': new Blob([richHtml(node)], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      const old = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => { btn.textContent = old; }, 1600);
    } catch (e) { await X.copy(text, btn); }
  }

  function toolbar(gk, card, data, question) {
    const X = root.ScholiExport; if (!X) return null;
    const bar = el('div', 'apa-bar apa-noexport'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Copy and export the answer with references');
    const title = (question || 'ScholiNexus answer').slice(0, 120);
    const name = 'scholi-' + (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'answer');
    const records = data.references.map((r) => r.record);
    const refsOnly = () => { const box = el('div'); box.appendChild(el('h2', '', 'References')); data.references.forEach((r) => box.appendChild(runsNode(r.runs, 'apa-ref'))); return box; };
    const acts = [
      ['📋 Copy answer + references', (b) => copyRich(exportNode(gk), b), 'main'],
      ['Copy references', (b) => copyRich(refsOnly(), b), 'main'],
      ['Word (.docx)', () => X.download(name + '.docx', X.toDocxBytes(exportNode(gk), title), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')],
      ['PDF / Print', () => X.printPdf(exportNode(gk), title)],
      ['TXT', () => X.download(name + '.txt', title + '\n\n' + X.toText(exportNode(gk)), 'text/plain;charset=utf-8')],
      ['Markdown', () => X.download(name + '.md', X.toMarkdown(exportNode(gk), title), 'text/markdown;charset=utf-8')],
      ['HTML', () => X.download(name + '.html', X.toHtmlDoc(exportNode(gk), title), 'text/html;charset=utf-8')],
      ['RIS (Zotero)', () => X.download(name + '.ris', X.toRis(records), 'application/x-research-info-systems')],
      ['BibTeX', () => X.download(name + '.bib', X.toBibtex(records), 'application/x-bibtex')],
    ];
    acts.forEach(([label, fn, cls]) => { const b = el('button', cls || '', label); b.type = 'button'; b.onclick = () => fn(b); bar.appendChild(b); });
    return bar;
  }

  function evidence(statements, data) {
    const byId = new Map(data.references.map((r) => [r.id, r]));
    const d = el('details', 'apa-noexport'); d.appendChild(el('summary', '', 'Show the supporting sentence for each citation'));
    statements.forEach((s, i) => (data.citations[i] || []).forEach((c) => {
      const box = el('div', 'apa-ev');
      box.appendChild(el('strong', '', s.text));
      box.appendChild(el('q', '', c.quote));
      box.appendChild(el('span', '', byId.get(c.source).intext));
      d.appendChild(box);
    }));
    return d;
  }

  function further(data) {
    const d = el('details', 'apa-noexport'); d.appendChild(el('summary', '', 'Related reading found (not cited: it did not clearly support a statement)'));
    data.consulted.forEach((r) => d.appendChild(runsNode(r.runs, 'apa-ref')));
    return d;
  }

  function show(gk, card, body, statements, data, question) {
    body.textContent = '';
    if (!data.references.length) {
      body.appendChild(el('p', '', data.message || 'No source was found.'));
      if (data.consulted && data.consulted.length) body.appendChild(further(data));
      return false;
    }
    cite(statements, data);
    data.references.forEach((r) => {
      body.appendChild(el('span', 'apa-kind apa-noexport', r.kind === 'scholarly' ? 'Scholarly source' : 'Encyclopedia (background)'));
      body.appendChild(runsNode(r.runs, 'apa-ref'));
    });
    body.appendChild(el('p', 'apa-note', 'For assignments: use these references for the statements that show a citation. Open and read each source first, and check whether your teacher accepts encyclopedia entries.'));
    body.appendChild(evidence(statements, data));
    if (data.consulted && data.consulted.length) body.appendChild(further(data));
    const bar = toolbar(gk, card, data, question); if (bar) body.appendChild(bar);
    return true;
  }

  /** Adds the references card to a chat row. Does nothing for answers that are not general knowledge. */
  function attach(row, question) {
    const gk = row && row.querySelector('.gk.gk-general');
    if (!gk || gk.querySelector('.apa-card')) return;
    const statements = statementsOf(gk); if (!statements.length) return;
    const card = el('section', 'gk-card apa-card');
    {const h=el('h3', 'gk-title', 'References (APA 7th Edition)');h.setAttribute('aria-level','2');card.appendChild(h);}
    const body = el('div'); body.setAttribute('aria-live', 'polite'); card.appendChild(body);
    gk.insertBefore(card, gk.querySelector('.gk-follow'));
    async function load() {
      body.textContent = ''; body.appendChild(el('p', 'apa-wait', 'Searching sources and checking each statement… this can take up to a minute.'));
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 65000);
      let data, error = '';
      try {
        const r = await fetch('/api/references', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, statements: statements.map((s) => s.text) }), signal: ac.signal });
        data = await r.json().catch(() => ({}));
        if (!r.ok || !data.ok) error = data.error || 'References could not be prepared.';
      } catch (e) { error = e.name === 'AbortError' ? 'The search took too long.' : 'Cannot reach the reference service. Please check the internet.'; }
      clearTimeout(timer);
      const done = !error && show(gk, card, body, statements, data, question);
      if (!done) {
        if (error) { body.textContent = ''; body.appendChild(el('p', '', error)); }
        const b = el('button', 'apa-retry apa-noexport', 'Try again'); b.type = 'button'; b.onclick = load; body.appendChild(b);
      }
    }
    load();
  }

  const css = `
.bub .gk .apa-cite{color:#1a49a8;font-size:.84em;font-weight:600}
.bub .gk .gk-take p .apa-cite{display:inline;margin:0;color:#ffd966;font-size:.84em;font-weight:600;letter-spacing:0;text-transform:none}
.bub .gk .gk-table th,.bub .gk .gk-table td{overflow-wrap:normal;word-break:normal}
.bub .gk .apa-card .apa-ref{margin:.15em 0 .8em;padding-left:2.2em;text-indent:-2.2em;font-weight:500;font-size:.9em;overflow-wrap:anywhere}
.bub .gk .apa-kind{display:inline-block;padding:1px 9px;border-radius:999px;background:#e6edfa;color:#0b2a5b;font-size:.62em;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.bub .gk .apa-note,.bub .gk .apa-wait{font-size:.78em;color:#5a6788}
.bub .gk .apa-card details{margin:.5em 0;font-size:.82em}
.bub .gk .apa-card summary{cursor:pointer;font-weight:800;color:#1a49a8;padding:4px 0}
.bub .gk .apa-ev{display:grid;gap:2px;margin:8px 0;padding:8px 11px;border-left:3px solid #f2b705;background:#f4f7fd;border-radius:0 10px 10px 0}
.bub .gk .apa-ev span{color:#5a6788}
.bub .gk .apa-bar{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px;padding-top:11px;border-top:1px dashed #cdd7ee}
.bub .gk .apa-bar button,.bub .gk .apa-retry{min-height:38px;padding:6px 13px;border-radius:999px;border:1.5px solid #cdd7ee;background:#fff;color:#0b2a5b;font:800 .72em "Nunito",system-ui,sans-serif;cursor:pointer}
.bub .gk .apa-bar button.main{background:#0b2a5b;border-color:#0b2a5b;color:#fff}
.bub .gk .apa-bar button:hover,.bub .gk .apa-retry:hover{background:#f2b705;border-color:#f2b705;color:#0b2a5b}
`;
  if (doc && doc.head) { const st = el('style'); st.setAttribute('data-scholi-references', ''); st.textContent = css; doc.head.appendChild(st); }
  root.ScholiRefs = { attach, statementsOf };
})(typeof self !== 'undefined' ? self : globalThis);
