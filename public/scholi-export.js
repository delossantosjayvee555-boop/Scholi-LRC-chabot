/* ScholiNexus shared export toolkit. No dependencies.
 * Provides: copy, TXT, Markdown, native .docx, HTML, print-to-PDF, plus BibTeX / RIS / CSV for source records.
 * Browser: window.ScholiExport.  Node (tests): module.exports. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ScholiExport = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  const enc = new TextEncoder();
  const escXml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const stamp = () => new Date().toISOString().slice(0, 10);

  /* ---------- DOM helpers ---------- */
  function stripped(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('.exportbar, button, script, style, input, textarea, select').forEach((n) => n.remove());
    return c;
  }
  const BLOCK = /^(H[1-6]|P|DIV|SECTION|ARTICLE|UL|OL|LI|PRE|TABLE|THEAD|TBODY|TR|BLOCKQUOTE|HEADER|FOOTER|NAV)$/;

  /** Walk the DOM into a flat list of blocks: {type:'h1'..'h4'|'p'|'li', runs:[{t,b,i}]}. */
  function toBlocks(el) {
    const blocks = [];
    function inline(node, st, runs) {
      if (node.nodeType === 3) { const t = node.nodeValue.replace(/\s+/g, ' '); if (t) runs.push({ t, b: st.b, i: st.i }); return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'BR') { runs.push({ t: '\n', b: false, i: false }); return; }
      const s2 = { b: st.b || tag === 'B' || tag === 'STRONG' || /^H[1-6]$/.test(tag), i: st.i || tag === 'I' || tag === 'EM' };
      for (const ch of node.childNodes) inline(ch, s2, runs);
      if (tag === 'A' && node.getAttribute('href') && /^https?:/i.test(node.getAttribute('href')) && node.textContent.trim() !== node.getAttribute('href')) runs.push({ t: ` (${node.getAttribute('href')})`, b: false, i: false });
    }
    function walk(node, listDepth) {
      let runs = [];
      const flush = (type) => {
        const t = runs.map((r) => r.t).join('').trim();
        if (t) {
          while (runs.length && !runs[0].t.trim()) runs.shift();
          blocks.push({ type: type || 'p', runs, depth: listDepth });
        }
        runs = [];
      };
      for (const ch of node.childNodes) {
        if (ch.nodeType === 1 && BLOCK.test(ch.tagName)) {
          flush();
          const tag = ch.tagName;
          if (/^H[1-6]$/.test(tag)) { const r = []; inline(ch, { b: false, i: false }, r); blocks.push({ type: 'h' + Math.min(4, +tag[1]), runs: r, depth: 0 }); }
          else if (tag === 'LI') { const r = []; for (const c of ch.childNodes) if (!(c.nodeType === 1 && /^(UL|OL)$/.test(c.tagName))) inline(c, { b: false, i: false }, r); blocks.push({ type: 'li', runs: r, depth: listDepth }); for (const c of ch.childNodes) if (c.nodeType === 1 && /^(UL|OL)$/.test(c.tagName)) walk(c, listDepth + 1); }
          else if (tag === 'UL' || tag === 'OL') walk(ch, listDepth + 1);
          else if (ch.classList && ch.classList.contains('apa-ref')) { const r = []; inline(ch, { b: false, i: false }, r); blocks.push({ type: 'ref', runs: r, depth: 0 }); }
          else if (tag === 'TR') { const r = []; for (const c of ch.children) { const part = []; inline(c, { b: c.tagName === 'TH', i: false }, part); if (!part.map((x) => x.t).join('').trim()) continue; if (r.length) r.push({ t: ' | ', b: false, i: false }); r.push(...part); } if (r.length) blocks.push({ type: 'p', runs: r, depth: 0 }); }
          else if (tag === 'PRE') { const r = [{ t: ch.textContent, b: false, i: false }]; blocks.push({ type: 'p', runs: r, depth: 0 }); }
          else walk(ch, listDepth);
        } else inline(ch, { b: false, i: false }, runs);
      }
      flush();
    }
    walk(el, 0);
    return blocks;
  }

  const plain = (b) => b.runs.map((r) => r.t).join('').replace(/[ \t]+\n/g, '\n').trim();

  function toText(el) {
    return toBlocks(stripped(el)).map((b) => (b.type === 'li' ? '  '.repeat(Math.max(0, b.depth - 1)) + '• ' : '') + plain(b)).join('\n\n').replace(/\n\n(\s*•)/g, '\n$1').trim();
  }

  function toMarkdown(el, title) {
    const out = title ? [`# ${title}`] : [];
    for (const b of toBlocks(stripped(el))) {
      const wrap = (r, m) => { const lead = r.t.match(/^\s*/)[0], trail = r.t.match(/\s*$/)[0]; return `${lead}${m}${r.t.trim()}${m}${trail}`; };
      const t = b.runs.map((r) => (r.b && !b.type.startsWith('h') && r.t.trim() ? wrap(r, '**') : r.i && r.t.trim() ? wrap(r, '*') : r.t)).join('').replace(/\s+/g, ' ').trim();
      if (!t) continue;
      if (b.type === 'h1') out.push(`## ${t}`);
      else if (b.type === 'h2') out.push(`### ${t}`);
      else if (b.type === 'h3' || b.type === 'h4') out.push(`#### ${t}`);
      else if (b.type === 'li') out.push(`${'  '.repeat(Math.max(0, b.depth - 1))}- ${t}`);
      else out.push(t);
    }
    return out.join('\n\n').replace(/\n\n(\s*- )/g, '\n$1') + '\n';
  }

  function toHtmlDoc(el, title) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escXml(title)}</title><style>body{font:16px/1.6 'Times New Roman',Tinos,Times,serif;max-width:850px;margin:30px auto;padding:0 20px;color:#15233d}h1,h2,h3{color:#0b2a5b}a{color:#164b77}.pill{border:1px solid #ccd;border-radius:99px;padding:1px 8px;font-size:.8em}.apa-ref{padding-left:.5in;text-indent:-.5in;line-height:2;overflow-wrap:anywhere}table{border-collapse:collapse}th,td{border:1px solid #ccd;padding:6px 9px;text-align:left}@page{size:letter;margin:1in}@media print{body{margin:0;padding:0;font:12pt/1.5 'Times New Roman',Times,serif;overflow-wrap:anywhere}p{margin:0 0 6pt}h1,h2,h3,h4{break-after:avoid;margin:12pt 0 6pt}h1{font-size:18pt}h2{font-size:15pt}h3{font-size:13pt}h4{font-size:12pt}}</style></head><body><h1>${escXml(title)}</h1><p><small>Exported from ScholiNexus on ${stamp()}. AI-assisted content must be verified against original sources.</small></p>${stripped(el).innerHTML}</body></html>`;
  }

  /* ---------- Native .docx (OOXML in a store-only ZIP) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function zipStore(files) {
    const chunks = [], central = [];
    let offset = 0;
    const u16 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255]);
    const u32 = (n) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
    const cat = (...a) => { const len = a.reduce((s, x) => s + x.length, 0), o = new Uint8Array(len); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
    for (const [name, text] of files) {
      const nameB = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const local = cat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nameB.length), u16(0), nameB, data);
      central.push(cat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(nameB.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nameB));
      chunks.push(local); offset += local.length;
    }
    const cd = cat(...central);
    return cat(...chunks, cd, u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cd.length), u32(offset), u16(0));
  }

  function docxParagraph(b) {
    const style = /^h[1-4]$/.test(b.type) ? `<w:pStyle w:val="Heading${b.type[1]}"/>` : '';
    const num = b.type === 'li' ? `<w:ind w:left="${360 * Math.max(1, b.depth)}" w:hanging="260"/>` : '';
    const runs = (b.type === 'li' ? [{ t: '• ', b: false, i: false }] : []).concat(b.runs).map((r) => {
      const props = (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '');
      return String(r.t).split('\n').map((line, k) => `${k ? '<w:r><w:br/></w:r>' : ''}<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${escXml(line)}</w:t></w:r>`).join('');
    }).join('');
    const spacing = b.type === 'ref' ? '<w:spacing w:after="0" w:line="480" w:lineRule="auto"/><w:ind w:left="720" w:hanging="720"/>' : `<w:spacing w:after="120" w:line="360" w:lineRule="auto"/>${num}`;
    return `<w:p><w:pPr>${style}${spacing}</w:pPr>${runs}</w:p>`;
  }

  function toDocxBytes(el, title) {
    const blocks = [{ type: 'h1', runs: [{ t: title, b: true, i: false }], depth: 0 }, { type: 'p', runs: [{ t: `Exported from ScholiNexus on ${stamp()}. AI-assisted content must be verified against original sources.`, b: false, i: true }], depth: 0 }, ...toBlocks(stripped(el))];
    const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const heading = (n, sz) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="0B2A5B"/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
    return zipStore([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${ns}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${heading(1, 36)}${heading(2, 30)}${heading(3, 26)}${heading(4, 24)}</w:styles>`],
      ['word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${ns}><w:body>${blocks.map(docxParagraph).join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ]);
  }

  /* ---------- Bibliographic formats ---------- */
  const authorList = (r) => (r.authors || []).map((a) => (a.family ? `${a.family}${a.given ? ', ' + a.given : ''}` : a.name || '')).filter(Boolean);
  const bibKey = (r, i) => { const a = authorList(r)[0] || 'unknown', fam = a.split(',')[0].replace(/[^A-Za-z]/g, '') || 'source'; return `${fam}${r.year || 'nd'}${String.fromCharCode(97 + (i % 26))}`; };
  const bibEsc = (s) => String(s ?? '').replace(/[{}\\]/g, ' ').replace(/\s+/g, ' ').trim();

  function toBibtex(records) {
    return records.map((r, i) => {
      const f = [['author', authorList(r).join(' and ')], ['title', r.title], ['journal', r.container_title || r.journal], ['year', r.year], ['volume', r.volume], ['number', r.issue], ['pages', String(r.pages || '').replace('-', '--')], ['publisher', r.publisher], ['doi', r.doi], ['url', r.url]].filter(([, v]) => v);
      return `@${r.container_title || r.journal ? 'article' : 'misc'}{${bibKey(r, i)},\n${f.map(([k, v]) => `  ${k} = {${bibEsc(v)}}`).join(',\n')}\n}`;
    }).join('\n\n') + '\n';
  }

  function toRis(records) {
    return records.map((r) => {
      const lines = [`TY  - ${r.container_title || r.journal ? 'JOUR' : 'GEN'}`];
      authorList(r).forEach((a) => lines.push(`AU  - ${bibEsc(a)}`));
      const add = (tag, v) => { if (v) lines.push(`${tag}  - ${bibEsc(v)}`); };
      add('TI', r.title); add('T2', r.container_title || r.journal); add('PY', r.year); add('VL', r.volume); add('IS', r.issue);
      const [sp, ep] = String(r.pages || '').split('-'); add('SP', sp); add('EP', ep); add('PB', r.publisher); add('DO', r.doi); add('UR', r.url); add('AB', r.abstract);
      lines.push('ER  - ');
      return lines.join('\n');
    }).join('\n') + '\n';
  }

  function toCsv(records) {
    const cols = ['title', 'authors', 'year', 'container_title', 'publisher', 'volume', 'issue', 'pages', 'doi', 'url', 'type', 'source', 'open_access'];
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    return [cols.join(',')].concat(records.map((r) => cols.map((c) => cell(c === 'authors' ? authorList(r).join('; ') : r[c])).join(','))).join('\r\n') + '\r\n';
  }

  /* ---------- Browser actions ---------- */
  function download(name, data, type) {
    const blob = new Blob([data], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  async function copy(text, btn) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select();
      try { ok = document.execCommand('copy'); } catch (e2) { /* ignore */ } t.remove();
    }
    if (btn) { const o = btn.dataset.label || btn.textContent; btn.dataset.label = o; btn.textContent = ok ? 'Copied ✓' : 'Copy failed'; setTimeout(() => { btn.textContent = o; }, 1600); }
    return ok;
  }
  function printPdf(el, title) {
    const w = window.open('', '_blank'); if (!w) { alert('Allow pop-ups to print or save as PDF.'); return; }
    w.document.write(toHtmlDoc(el, title)); w.document.close(); w.focus(); setTimeout(() => w.print(), 250);
  }

  /** Adds a toolbar to a result panel. opts: {name, title, records, label} */
  function attach(el, opts = {}) {
    if (!el || el.querySelector(':scope > .exportbar')) return;
    const name = opts.name || 'scholi-output', title = opts.title || 'ScholiNexus Output';
    const bar = document.createElement('div'); bar.className = 'exportbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Copy and export results');
    const acts = [
      ['Copy all', (b) => copy(toText(el), b)],
      ['TXT', () => download(`${name}.txt`, toText(el), 'text/plain;charset=utf-8')],
      ['Markdown', () => download(`${name}.md`, toMarkdown(el, title), 'text/markdown;charset=utf-8')],
      ['Word (.docx)', () => download(`${name}.docx`, toDocxBytes(el, title), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')],
      ['HTML', () => download(`${name}.html`, toHtmlDoc(el, title), 'text/html;charset=utf-8')],
      ['Print / PDF', () => printPdf(el, title)],
    ];
    if (opts.records && opts.records.length) acts.push(['BibTeX', () => download(`${name}.bib`, toBibtex(opts.records), 'application/x-bibtex')], ['RIS', () => download(`${name}.ris`, toRis(opts.records), 'application/x-research-info-systems')], ['CSV', () => download(`${name}.csv`, '\ufeff' + toCsv(opts.records), 'text/csv;charset=utf-8')]);
    acts.forEach(([label, fn]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary'; b.textContent = label; b.onclick = () => fn(b); bar.appendChild(b); });
    el.prepend(bar);
  }

  /** Per-section copy buttons: any element matching selector (default h3/h2 sections) gets a Copy section button. */
  function addSectionCopy(el, selector = 'h2, h3') {
    el.querySelectorAll(selector).forEach((h) => {
      if (h.dataset.copyReady) return; h.dataset.copyReady = '1';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'secondary copysec'; b.textContent = 'Copy section';
      b.onclick = () => { const parts = [h.textContent.trim()]; let n = h.nextElementSibling; while (n && !n.matches(selector) && !n.classList.contains('exportbar')) { if (!n.classList.contains('copysec')) parts.push(n.innerText.trim()); n = n.nextElementSibling; } copy(parts.join('\n\n'), b); };
      h.after(b);
    });
  }

  return { toText, toMarkdown, toHtmlDoc, toDocxBytes, toBibtex, toRis, toCsv, toBlocks, crc32, zipStore, attach, addSectionCopy, copy, download, printPdf };
});
