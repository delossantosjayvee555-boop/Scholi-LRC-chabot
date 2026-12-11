/* ScholiNexus general-knowledge answer layout.
   Turns a Markdown-style reply into: badge -> summary -> numbered category cards -> key takeaway -> follow-up.
   All text is HTML-escaped first; links are limited to http(s). No dependencies. */
(function (root) {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function inline(s) {
    const hold = [];
    const keep = (h) => '\u0000' + (hold.push(h) - 1) + '\u0000';
    let h = esc(s);
    h = h.replace(/`([^`]+)`/g, (_, c) => keep('<code>' + c + '</code>'));
    h = h.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, u) => keep('<a href="' + u + '" target="_blank" rel="noopener">' + t + '</a>'));
    h = h.replace(/(https?:\/\/[^\s<)\u0000]+[^\s<).,;!?\u0000])/g, (u) => keep('<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>'));
    h = h.replace(/([\w.+-]+@[\w-]+\.[\w.-]+[A-Za-z])/g, (m) => keep('<a href="mailto:' + m + '">' + m + '</a>'));
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>');
    return h.replace(/\u0000(\d+)\u0000/g, (_, n) => hold[Number(n)]);
  }

  const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const isRule = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l || '');
  const LI = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/;
  const BOLDLINE = /^\s*\*\*([^*]{2,70}?)\*\*\s*:?\s*$/;
  const title = (s) => inline(String(s).replace(/\*\*/g, '').replace(/\s*#+\s*$/, '').replace(/:\s*$/, ''));

  function parse(text) {
    const lines = text.split('\n'), B = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; let m;
      if (!l.trim()) continue;
      if ((m = l.match(/^\s*#{1,3}\s+(.*)$/)) || (m = l.match(BOLDLINE))) { B.push({ t: 'h', x: title(m[1]) }); continue; }
      if (/^\s*#{4,6}\s+/.test(l)) { B.push({ t: 'sub', x: title(l.replace(/^\s*#+\s+/, '')) }); continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) continue;
      if (/^\s*>/.test(l)) { const q = []; i--; while (lines[i + 1] !== undefined && /^\s*>/.test(lines[i + 1])) q.push(lines[++i].replace(/^\s*>\s?/, '')); B.push({ t: 'q', x: inline(q.join(' ')) }); continue; }
      if (l.includes('|') && isRule(lines[i + 1])) {
        const head = cells(l), rows = []; i++;
        while (lines[i + 1] && lines[i + 1].includes('|')) rows.push(cells(lines[++i]));
        B.push({ t: 'tb', head, rows }); continue;
      }
      if ((m = l.match(LI))) {
        const ord = !!m[2], items = [inline(m[3])], start = Number(m[2]) || 1;
        while (lines[i + 1] !== undefined && (m = lines[i + 1].match(LI)) && !!m[2] === ord) { items.push(inline(m[3])); i++; }
        B.push({ t: ord ? 'ol' : 'ul', items, start }); continue;
      }
      const t = l.trim();
      B.push({ t: /^(Source|Pinagkunan)\s*:/i.test(t) ? 'src' : 'p', x: inline(t) });
    }
    return B;
  }

  const html = (b) => {
    switch (b.t) {
      case 'p': return '<p>' + b.x + '</p>';
      case 'sub': return '<h4>' + b.x + '</h4>';
      case 'src': return '<span class="src">' + b.x + '</span>';
      case 'ul': return '<ul>' + b.items.map((x) => '<li>' + x + '</li>').join('') + '</ul>';
      case 'ol': return '<ol' + (b.start > 1 ? ' start="' + b.start + '"' : '') + '>' + b.items.map((x) => '<li>' + x + '</li>').join('') + '</ol>';
      case 'tb': return '<div class="gk-table"><table><thead><tr>' + b.head.map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' + b.rows.map((r) => '<tr>' + b.head.map((_, i) => '<td>' + inline(r[i] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    }
    return '';
  };

  /* Answer labels the bot starts structured replies with (English and Filipino). type picks the colour theme. */
  const LABELS = [
    ['General knowledge', 'general', /General knowledge|Pangkalahatang kaalaman/i],
    ['Learning guide', 'guide', /Learning guide|Gabay sa pag-aaral/i],
    ['Research guide', 'list', /Research guide|Gabay sa pananaliksik/i],
    ['Library guide', 'guide', /Library guide|Gabay sa aklatan|Gabay sa library/i],
    ['Policy', 'policy', /Policy|Patakaran/i],
    ['Reading list', 'list', /Reading list|Listahan ng babasahin/i],
    ['Book picks', 'picks', /Book picks|Mga mungkahing aklat|Mga aklat para sa iyo/i]
  ];
  const LABEL_RE = new RegExp('^\\s*(?:\\*\\*)?(' + LABELS.map((l) => l[2].source).join('|') + ')(?:\\*\\*\\s*:|\\s*:\\s*\\*\\*|\\s*:)[ \\t]*', 'i');
  function labelOf(text) {
    const m = String(text || '').match(LABEL_RE);
    if (!m) return null;
    const hit = LABELS.find((l) => new RegExp('^(?:' + l[2].source + ')$', 'i').test(m[1].trim()));
    return { text: m[1].trim().replace(/^./, (c) => c.toUpperCase()), type: hit ? hit[1] : 'general', len: m[0].length };
  }

  /** True when a reply should use this layout (general-knowledge answers or any reply with headings/tables). */
  function wants(text) {
    const t = String(text || '');
    return !!labelOf(t) || /^\s*#{1,3}\s+\S/m.test(t) || /^\s*>\s*\*\*/m.test(t);
  }

  function render(src) {
    let text = String(src || '').replace(/\r/g, '');
    const lab = labelOf(text);
    if (lab) text = text.slice(lab.len);
    const blocks = parse(text);
    const intro = [], sections = [], follow = []; let take = '', cur = null, after = false;
    for (const b of blocks) {
      if (after) { follow.push(b); continue; }
      if (b.t === 'q') { take = b.x; after = true; continue; }
      if (b.t === 'h') { cur = { title: b.x, body: [] }; sections.push(cur); continue; }
      (cur ? cur.body : intro).push(b);
    }
    /* A closing question or note after the last list or table belongs below the cards, not inside the last card. */
    const lastSec = sections[sections.length - 1];
    if (lastSec && !take) {
      const moved = [];
      while (lastSec.body.length > 1 && (lastSec.body[lastSec.body.length - 1].t === 'p' || lastSec.body[lastSec.body.length - 1].t === 'src') && lastSec.body.slice(0, -1).some((b) => b.t !== 'p' && b.t !== 'src')) moved.unshift(lastSec.body.pop());
      follow.unshift(...moved);
    }
    let out = '';
    if (lab) out += '<div class="gk-badge"><i></i>' + esc(lab.text) + '</div>';
    const first = intro[0] && intro[0].t === 'p' ? intro.shift() : null;
    if (first) out += '<div class="gk-summary">' + first.x + '</div>';
    if (intro.length) out += '<div class="gk-body">' + intro.map(html).join('') + '</div>';
    out += sections.map((s) => '<section class="gk-card"><h3 class="gk-title" role="heading" aria-level="2">' + s.title + '</h3>' + s.body.map(html).join('') + '</section>').join('');
    if (take) out += '<div class="gk-take"><span>Key takeaway</span><p>' + take.replace(/^\s*<strong>\s*Key takeaway\s*:?\s*<\/strong>\s*:?\s*/i, '').replace(/^\s*Key takeaway\s*:\s*/i, '') + '</p></div>';
    if (follow.length) out += '<div class="gk-follow">' + follow.map(html).join('') + '</div>';
    return '<div class="gk' + (lab ? ' gk-' + lab.type : '') + '">' + out + '</div>';
  }

  const css = `
.bub .gk{--g1:#0b2a5b;--g2:#1a49a8;--g3:#0e9aa7;--grad:linear-gradient(135deg,#0b2a5b 0%,#1a49a8 55%,#0e9aa7 100%);display:grid;gap:11px;grid-template-columns:minmax(0,1fr);font-size:.96em;line-height:1.6;color:#10213f}
.bub .gk-badge{justify-self:start;display:inline-flex;align-items:center;gap:7px;padding:4px 13px 4px 10px;border-radius:999px;background:var(--grad);color:#fff;font-size:.66em;font-weight:800;letter-spacing:.09em;text-transform:uppercase;box-shadow:0 5px 12px -6px rgba(11,42,91,.6)}
.bub .gk-badge i{width:8px;height:8px;border-radius:50%;background:#f2b705;box-shadow:0 0 0 3px rgba(242,183,5,.28)}
.bub .gk-summary{position:relative;padding:13px 16px 13px 20px;border-radius:16px;background:linear-gradient(135deg,rgba(11,42,91,.08),rgba(26,73,168,.07) 55%,rgba(14,154,167,.10));border:1px solid #d3dcf1;font-weight:700;color:var(--g1)}
.bub .gk-summary::before{content:"";position:absolute;left:0;top:11px;bottom:11px;width:5px;border-radius:5px;background:linear-gradient(180deg,var(--g1),var(--g3))}
.bub .gk-guide{--g1:#1a49a8;--g2:#2f7de1;--g3:#0e9aa7;--grad:linear-gradient(135deg,#1a49a8 0%,#2f7de1 55%,#0e9aa7 100%)}
.bub .gk-policy{--g1:#0b2a5b;--g2:#3b3fa8;--g3:#6d4aa8;--grad:linear-gradient(135deg,#0b2a5b 0%,#3b3fa8 55%,#6d4aa8 100%)}
.bub .gk-list{--g1:#0b5d73;--g2:#0e9aa7;--g3:#2bb673;--grad:linear-gradient(135deg,#0b5d73 0%,#0e9aa7 55%,#1fa766 100%)}
.bub .gk-picks{--g1:#5b2a86;--g2:#8a3fa0;--g3:#d6336c;--grad:linear-gradient(135deg,#5b2a86 0%,#8a3fa0 55%,#d6336c 100%)}
.bub .gk-body p,.bub .gk-follow p{margin:0 0 .5em}
.bub .gk-card{position:relative;padding:15px 17px 12px;border-radius:16px;background:#fff;border:1px solid #dde3f0;box-shadow:0 8px 20px -16px rgba(11,42,91,.55);overflow:hidden;counter-increment:gk}
.bub .gk{counter-reset:gk}
.bub .gk-card::before{content:"";position:absolute;left:0;right:0;top:0;height:4px;background:var(--grad)}
.bub .gk-title{display:flex;align-items:center;gap:10px;margin:2px 0 8px;font-size:1.02em;font-weight:800;color:var(--g1);line-height:1.25}
.bub .gk-title::before{content:counter(gk);flex:none;display:grid;place-items:center;width:26px;height:26px;border-radius:9px;background:var(--grad);color:#fff;font-size:.78em;font-weight:800;box-shadow:0 4px 10px -4px rgba(11,42,91,.7)}
.bub .gk h4{margin:10px 0 4px;color:#1a49a8;font-size:.95em}
.bub .gk-card p{margin:0 0 .5em}.bub .gk-card p:last-child{margin-bottom:0}
.bub .gk ul,.bub .gk ol{list-style:none;margin:.3em 0 .5em;padding:0}
.bub .gk li{position:relative;margin:.38em 0;padding-left:22px}
.bub .gk ul>li::before{content:"";position:absolute;left:3px;top:.62em;width:8px;height:8px;border-radius:3px;background:linear-gradient(135deg,#1a49a8,#0e9aa7);transform:rotate(45deg)}
.bub .gk ol{counter-reset:gko}.bub .gk ol>li{counter-increment:gko;padding-left:30px}
.bub .gk ol>li::before{content:counter(gko);position:absolute;left:0;top:.12em;width:21px;height:21px;border-radius:50%;display:grid;place-items:center;background:#f2b705;color:#0b2a5b;font-size:.72em;font-weight:800}
.bub .gk strong{color:var(--g1);font-weight:800}
.bub .gk li>strong:first-child{font-weight:800}
.bub .gk code{padding:1px 6px;border-radius:6px;background:#e6edfa;color:#0b2a5b;font-size:.9em}
.bub .gk-take{position:relative;padding:13px 17px 13px 20px;border-radius:16px;background:var(--grad);color:#fff;box-shadow:0 10px 22px -14px rgba(11,42,91,.85)}
.bub .gk-take span{display:block;margin-bottom:3px;color:#ffd966;font-size:.66em;font-weight:800;letter-spacing:.1em;text-transform:uppercase}
.bub .gk-take p{margin:0;font-weight:700}
.bub .gk-take a,.bub .gk-take strong{color:#fff}
.bub .gk-follow{padding-top:9px;border-top:1px dashed #cdd7ee;color:#3d4c70}
.bub .gk-follow p:last-child{margin:0}
.bub .gk-table{overflow-x:auto;margin:.5em 0;border-radius:12px;border:1px solid #d3dcf1}
.bub .gk-table table{width:100%;border-collapse:collapse;font-size:.92em}
.bub .gk-table th{background:var(--grad);color:#fff;text-align:left;padding:8px 11px;font-weight:700}
.bub .gk-table td{padding:8px 11px;border-top:1px solid #e3e9f6;vertical-align:top}
.bub .gk-table tbody tr:nth-child(even){background:#f4f7fd}
@media print{.bub .gk-badge,.bub .gk-take,.bub .gk-card::before,.bub .gk-table th{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;
  if (root.document && root.document.head) { const st = root.document.createElement('style'); st.setAttribute('data-scholi-answer', ''); st.textContent = css; root.document.head.appendChild(st); }
  root.ScholiAnswer = { render, wants };
})(typeof self !== 'undefined' ? self : globalThis);
