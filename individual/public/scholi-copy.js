/* Adds copy buttons (DOI, DOI link, record details) to open-access metadata results. Metadata only; nothing is sent anywhere. */
(function () {
  'use strict';
  const DOI = /10\.\d{4,9}\/[^\s"<>)\]]+/;
  const btn = (label, value) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = async () => { try { await navigator.clipboard.writeText(value()); b.textContent = 'Copied ✓'; } catch (e) { b.textContent = 'Copy unavailable'; } setTimeout(() => { b.textContent = label; }, 1600); }; return b; };
  function add(a) {
    if (a.dataset.scCopy) return;
    const l = a.querySelector('a[href*="doi.org/"]'), m = (a.textContent || '').match(DOI);
    const doi = l ? l.href.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : (m ? m[0].replace(/[.,;:]+$/, '') : '');
    if (!doi) return; a.dataset.scCopy = '1';
    const row = document.createElement('div'); row.className = 'sc-copy';
    row.append(btn('Copy DOI', () => decodeURIComponent(doi)), btn('Copy DOI link', () => 'https://doi.org/' + decodeURIComponent(doi)), btn('Copy details', () => { const c = a.cloneNode(true); c.querySelectorAll('.sc-copy,button').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); }));
    a.appendChild(row);
  }
  let t; const scan = () => document.querySelectorAll('article,.book,.item').forEach(add);
  const start = () => { scan(); new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 250); }).observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
