/* ScholiNexus answer layout: safe Markdown to sectioned HTML, plus small charts. Text is escaped before formatting. */
(function (root) {
  'use strict';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }
  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const isRule = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l || '');
  const table = (head, rows) => `<div class="sc-table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, i) => `<td>${inline(r[i] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

  function markdown(src) {
    const lines = String(src || '').replace(/\r/g, '').split('\n');
    const sections = [{ title: '', html: [] }];
    let list = null;
    const out = (h) => sections[sections.length - 1].html.push(h);
    const close = () => { if (list) { out(`<${list.tag}${list.start > 1 ? ` start="${list.start}"` : ''}>${list.items.map((t) => `<li>${t}</li>`).join('')}</${list.tag}>`); list = null; } };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; let m;
      if (!l.trim()) { continue; }
      if (/^\s*```/.test(l)) { close(); const code = []; while (++i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i]); out(`<pre>${esc(code.join('\n'))}</pre>`); continue; }
      if ((m = l.match(/^\s*(#{1,6})\s+(.*)$/))) {
        close(); const title = m[2].replace(/\s*#+\s*$/, '');
        if (m[1].length <= 2) sections.push({ title, html: [] }); else out(`<h4>${inline(title)}</h4>`);
        continue;
      }
      if (l.includes('|') && isRule(lines[i + 1])) { close(); const head = cells(l); const rows = []; i++; while (lines[i + 1] && lines[i + 1].includes('|')) rows.push(cells(lines[++i])); out(table(head, rows)); continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { close(); continue; }
      if ((m = l.match(/^\s*>\s?(.*)$/))) { close(); out(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
      if ((m = l.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/))) {
        const tag = m[2] ? 'ol' : 'ul';
        if (!list || list.tag !== tag) { close(); list = { tag, start: Number(m[2]) || 1, items: [] }; }
        list.items.push(inline(m[3].replace(/^\[[ xX]?\]\s*/, '☐ '))); continue;
      }
      close(); out(`<p>${inline(l.trim())}</p>`);
    }
    close();
    return `<div class="sc-answer">${sections.filter((s) => s.title || s.html.length).map((s, n) => `<section class="sc-sec sc-c${n % 4}">${s.title ? `<h3>${inline(s.title)}</h3>` : ''}${s.html.join('')}</section>`).join('')}</div>`;
  }

  /** Bar chart drawn as a table so it stays readable in copies and exports. */
  function barChart(title, label, pairs) {
    const max = Math.max(1, ...pairs.map((p) => p[1]));
    return `<section class="sc-sec sc-c1"><h3>${esc(title)}</h3><div class="sc-table sc-chart"><table><thead><tr><th>${esc(label)}</th><th>Sources</th><th aria-hidden="true"></th></tr></thead><tbody>${pairs.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${Number(v)}</td><td aria-hidden="true"><span class="sc-bar" style="width:${Math.round((v / max) * 100)}%"></span></td></tr>`).join('')}</tbody></table></div></section>`;
  }

  function countBy(items, fn) {
    const m = new Map();
    for (const x of items) { const k = String(fn(x)); m.set(k, (m.get(k) || 0) + 1); }
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }

  function sourceTable(items) {
    if (!items.length) return '';
    const who = (x) => { const a = x.authors || []; const n = a[0] ? a[0].family || a[0].name || '' : ''; return n ? n + (a.length > 1 ? ' et al.' : '') : 'Not listed'; };
    return `<section class="sc-sec sc-c2"><h3>📋 Sources at a glance</h3><div class="sc-table"><table><thead><tr><th>#</th><th>Title</th><th>Author</th><th>Year</th></tr></thead><tbody>${items.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.title)}</td><td>${esc(who(x))}</td><td>${esc(x.year || 'n.d.')}</td></tr>`).join('')}</tbody></table></div></section>`;
  }

  function indexing(r, notice) {
    const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
    const text = (v) => esc(Array.isArray(v) ? v.join('; ') : v || 'Not provided');
    const ddc = String(r.possible_ddc || '').match(/\d{3}/);
    const names = ['Computer science & general', 'Philosophy & psychology', 'Religion', 'Social sciences', 'Language', 'Science', 'Technology', 'Arts & recreation', 'Literature', 'History & geography'];
    const sec = (n, title, body) => `<section class="sc-sec sc-c${n}"><h3>${title}</h3>${body}</section>`;
    return '<div class="sc-answer">'
      + sec(0, '🌟 Plain-language summary', `<p>${text(r.plain_language_summary)}</p>`)
      + sec(1, '📝 Suggested abstract', `<p>${text(r.abstract)}</p>`)
      + sec(2, '🔑 Keywords', `<p>${list(r.keywords).map((k) => `<span class="sc-chip">${esc(k)}</span>`).join(' ')}</p>`)
      + sec(3, '🗂️ Catalog details', `<div class="sc-table"><table><thead><tr><th>Field</th><th>Suggestion</th></tr></thead><tbody><tr><td>Subject headings</td><td><ul>${list(r.subject_headings).map((k) => `<li>${esc(k)}</li>`).join('')}</ul></td></tr><tr><td>Audience level</td><td>${text(r.audience_level)}</td></tr><tr><td>Preliminary DDC</td><td>${text(r.possible_ddc || 'Not suggested')}</td></tr></tbody></table></div>`)
      + (ddc ? sec(0, '📚 Where it sits in Dewey', `<div class="sc-ddc">${names.map((n, i) => `<div${i === Number(ddc[0][0]) ? ' class="on"' : ''}><b>${i}00</b>${esc(n)}${i === Number(ddc[0][0]) ? ' ✔' : ''}</div>`).join('')}</div>`) : '')
      + sec(1, '⚠️ Check before using', `<blockquote>${esc(r.evidence_notes ? [].concat(r.evidence_notes).join('; ') : '')} ${esc(notice || '')}</blockquote>`)
      + '</div>';
  }

  const css = `.sc-answer{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}.sc-sec{background:#fff;color:#1d2a44;border:1px solid #dce4f2;border-left:6px solid #1a49a8;border-radius:14px;padding:14px 18px;min-width:0;overflow-wrap:anywhere}.sc-c1{border-left-color:#d99a00}.sc-c2{border-left-color:#1f8a70}.sc-c3{border-left-color:#7b52ab}.sc-sec h3{margin:0 0 8px;font-size:1.08rem;color:#0b2a5b}.sc-sec{position:relative}.sc-sec>h3{padding-right:112px}.sc-sec>.copysec{position:absolute;top:11px;right:12px;margin:0}.copysec{padding:3px 9px!important;font:600 .74rem system-ui,sans-serif!important;border:1px solid #dce4f2!important;border-radius:999px!important;background:#f4f7fd!important;color:#0b2a5b!important;cursor:pointer}.sc-sec h4{margin:12px 0 4px;color:#1a49a8}.sc-sec p{margin:7px 0}.sc-sec ul,.sc-sec ol{margin:6px 0;padding-left:22px}.sc-sec li{margin:4px 0}.sc-sec li::marker{color:#d99a00;font-weight:700}.sc-sec blockquote{margin:8px 0;padding:10px 12px;background:#fff7df;border-radius:10px}.sc-table{overflow-x:auto;margin:8px 0}.sc-table table{width:100%;border-collapse:collapse;font-size:.93rem}.sc-table th{background:#0b2a5b;color:#fff;text-align:left}.sc-table th,.sc-table td{padding:8px 10px;border:1px solid #dce4f2;vertical-align:top;overflow-wrap:normal;word-break:normal}.sc-table tbody tr:nth-child(even){background:#f4f7fd}.sc-table ul{margin:0}.sc-chart td:last-child{width:60%}.sc-bar{display:block;height:16px;border-radius:6px;background:linear-gradient(90deg,#1a49a8,#f2b705);-webkit-print-color-adjust:exact;print-color-adjust:exact}.sc-chip{display:inline-block;background:#e6edfa;color:#0b2a5b;border-radius:999px;padding:5px 12px;margin:3px;font-weight:650;font-size:.9rem}.sc-ddc{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px}.sc-ddc div{border:1px solid #dce4f2;border-radius:10px;padding:8px;font-size:.82rem}.sc-ddc b{display:block}.sc-ddc .on{background:#0b2a5b;color:#fff;border-color:#f2b705;box-shadow:0 0 0 2px #f2b705}`;
  if (root.document) { const st = root.document.createElement('style'); st.textContent = css; root.document.head.appendChild(st); }
  root.ScholiRender = { markdown, barChart, countBy, sourceTable, indexing };
})(typeof self !== 'undefined' ? self : globalThis);
