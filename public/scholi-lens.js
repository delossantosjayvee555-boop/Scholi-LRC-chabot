/* Scholi Lens: photograph a book cover, a page or a diagram and let ScholiNexus read it.
 * Adds a camera button to the chat box. The photo is shrunk and re-encoded in the browser (this also removes
 * location data), sent to /api/vision only on explicit request. Runs only when the chat page's helpers exist. */
(function () {
  'use strict';
  var MAX_SIDE = 1280, MAX_BYTES = 1200000, busy = false;

  /** Scale (w,h) down so the longer side is at most max; never scale up. */
  function fitSize(w, h, max) {
    var s = Math.min(1, max / Math.max(w, h, 1));
    return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
  }
  function dataUrlBytes(u) { var b = u.length - u.indexOf(',') - 1; return Math.floor(b * 3 / 4); }

  function loadBitmap(file) {
    if (window.createImageBitmap) return createImageBitmap(file).catch(function () { return viaReader(file); });
    return viaReader(file);
  }
  function viaReader(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onerror = function () { reject(new Error('read')); };
      fr.onload = function () { var im = new Image(); im.onload = function () { resolve(im); }; im.onerror = function () { reject(new Error('decode')); }; im.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }
  /** Returns a JPEG data URL of at most MAX_BYTES, or throws. */
  async function shrink(file) {
    var src = await loadBitmap(file), w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
    if (!w || !h) throw new Error('size');
    var out = '', side = MAX_SIDE, q = 0.82;
    for (var i = 0; i < 4; i++) {
      var d = fitSize(w, h, side), c = document.createElement('canvas');
      c.width = d.w; c.height = d.h;
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.w, d.h); g.drawImage(src, 0, 0, d.w, d.h);
      out = c.toDataURL('image/jpeg', q);
      if (dataUrlBytes(out) <= MAX_BYTES) return out;
      side = Math.round(side * 0.8); q = Math.max(0.6, q - 0.08);
    }
    throw new Error('big');
  }

  function ready() {
    return typeof addBot === 'function' && typeof fmt === 'function' && document.getElementById('log') && document.getElementById('catBtn');
  }
  function note(text) { var p = document.createElement('p'); p.className = 'small'; p.textContent = text; return p; }
  function chips(items) {
    if (typeof chipRow === 'function') return chipRow(items);
    var d = document.createElement('div'); d.className = 'chips';
    items.forEach(function (it) { var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = it.label; b.onclick = function () { d.remove(); it.run(); }; d.appendChild(b); });
    return d;
  }

  function researchPanel() {
    var panel = document.createElement('div');
    var content = document.createElement('div');
    content.hidden = true;
    var summary = document.createElement('button');
    summary.type = 'button';
    summary.className = 'chip';
    summary.setAttribute('aria-expanded', 'false');
    summary.onclick = function () {
      content.hidden = !content.hidden;
      summary.setAttribute('aria-expanded', String(!content.hidden));
      if (!content.hidden) input.focus();
    };
    summary.textContent = 'Find related research';
    var form = document.createElement('form');
    var input = document.createElement('input');
    input.placeholder = 'Enter public topic keywords';
    input.setAttribute('aria-label', input.placeholder);
    input.maxLength = 100;
    input.required = true;
    input.style.maxWidth = '100%';
    var button = document.createElement('button');
    button.className = 'chip';
    button.textContent = 'Search scholarly indexes';
    var results = document.createElement('div');
    results.setAttribute('aria-live', 'polite');
    form.append(input, button);
    panel.append(summary, content);
    content.append(note('Only the keywords you enter here go to external indexes. Leave out names, IDs and personal details.'), form, results);
    form.onsubmit = async function (event) {
      event.preventDefault();
      if (button.disabled) return;
      var query = input.value.trim().replace(/\s+/g, ' ');
      if (!/^[\p{L}\p{M} -]{3,100}$/u.test(query) || query.split(' ').length > 8) {
        results.replaceChildren(note('Enter up to eight topic words using letters and hyphens.'));
        return;
      }
      button.disabled = true;
      results.replaceChildren(note('Looking up publications…'));
      try {
        var response = await fetch('/api/academic', {
          method: 'POST', headers: {'content-type':'application/json'},
          body: JSON.stringify({action:'search', query:query, limit:4}),
          signal: AbortSignal.timeout(16000)
        });
        if (!response.ok) throw Error();
        var data = await response.json();
        if (!Array.isArray(data.results)) throw Error();
        results.replaceChildren();
        data.results.slice(0, 6).forEach(function (item) {
          var url;
          try { url = new URL(item.url); } catch { return; }
          if (url.protocol !== 'https:' || url.username || url.password || !item.title) return;
          var link = document.createElement('a');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = item.title;
          results.append(link, note(item.apa7 || item.source || 'Publication metadata'));
        });
        if (!results.childElementCount) results.append(note('No records available. Try different keywords or search again later.'));
      } catch {
        results.replaceChildren(note('Search unavailable. Check your access or try again later.'));
      } finally { button.disabled = false; }
    };
    return panel;
  }

  async function analyse(mode, image) {
    if (busy) return;
    if (!navigator.onLine) { addBot('<p>Reading a photo needs an internet connection. Please try again when you are online.</p>'); return; }
    busy = true;
    var qEl = document.getElementById('q'), question = mode === 'explain' && qEl ? qEl.value.trim().slice(0, 300) : '';
    if (question && qEl) qEl.value = '';
    var typing = addBot('<span class="typing" aria-label="ScholiNexus is reading your photo"><i></i><i></i><i></i></span>');
    var ac = new AbortController(), to = setTimeout(function () { ac.abort(); }, 58000);
    try {
      var res = await fetch('/api/vision', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: mode, image: image, question: question }), signal: ac.signal });
      var j = await res.json().catch(function () { return {}; });
      typing.remove();
      if (!res.ok || !j.ok) { addBot('<p>' + esc(j.error || 'I could not read that photo right now.') + '</p>'); return; }
      var row = addBot(fmt(j.reply)), bub = row.querySelector('.bub');
      if (j.notice) bub.appendChild(note(j.notice));
      if (j.catalogQuery) {
        bub.appendChild(chips([{ label: 'Search the library catalog for this', run: function () { var q = document.getElementById('q'); if (q) q.value = j.catalogQuery; document.getElementById('catBtn').click(); } }]));
      }
      bub.appendChild(researchPanel());
    } catch (e) {
      typing.remove();
      addBot('<p>' + (e && e.name === 'AbortError' ? 'That took too long. Try a smaller or clearer photo.' : 'I cannot connect right now. Please check the internet.') + '</p>');
    } finally { clearTimeout(to); busy = false; }
  }

  async function onFile(file) {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { addBot('<p>Please choose a photo (JPEG, PNG or WebP).</p>'); return; }
    if (file.size > 15 * 1024 * 1024) { addBot('<p>Choose a photo smaller than 15 MB.</p>'); return; }
    var image;
    try { image = await shrink(file); } catch (e) { addBot('<p>I could not prepare that photo. Try a different one.</p>'); return; }
    var me = document.createElement('div'); me.className = 'row me';
    var bub = document.createElement('div'); bub.className = 'bub';
    var img = document.createElement('img'); img.src = image; img.alt = 'The photo you chose'; img.style.cssText = 'max-width:220px;max-height:220px;border-radius:10px;display:block';
    bub.appendChild(img); me.appendChild(bub); document.getElementById('log').appendChild(me);
    var row = addBot('<p>What should I do with this photo?</p>'), b = row.querySelector('.bub');
    function clearPhoto(sent = false) {
      image = null;
      img.removeAttribute('src');
      if (sent === true) bub.textContent = 'Photo submitted for analysis';
      else me.remove();
      row.remove();
      document.getElementById('lensBtn')?.focus();
    }
    function sendPhoto(mode) {
      if (!image) return;
      var selected = image;
      clearPhoto(true);
      analyse(mode, selected);
    }
    b.appendChild(note('Review the photo first. Choosing an analysis sends it to the AI provider. Remove faces, names, IDs and private information. Explain also sends your typed question.'));
    b.appendChild(chips([
      { label: '📖 Identify this book', run: function () { sendPhoto('book'); } },
      { label: '📝 Read the text', run: function () { sendPhoto('read'); } },
      { label: '💡 Explain it', alt: true, run: function () { sendPhoto('explain'); } },
      { label: 'Discard photo', run: clearPhoto }
    ]));
    var log = document.getElementById('log'); log.scrollTop = log.scrollHeight;
  }

  function mount() {
    if (!ready() || document.getElementById('lensBtn')) return;
    var st = document.createElement('style');
    st.textContent = '#lensBtn{flex:none;border:0;border-radius:999px;background:var(--navy);color:#fff;padding:0 14px;min-height:42px;font:inherit;font-size:14px;font-weight:700;cursor:pointer}@media(max-width:700px){#lensBtn span{display:none}#lensBtn{min-height:48px}}';
    document.head.appendChild(st);
    var btn = document.createElement('button');
    btn.id = 'lensBtn'; btn.type = 'button'; btn.title = 'Read a photo: book cover, page or diagram'; btn.setAttribute('aria-label', 'Read a photo');
    btn.innerHTML = '📷<span> Photo</span>';
    var input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/jpeg,image/png,image/webp'; input.hidden = true; input.setAttribute('aria-hidden', 'true'); input.tabIndex = -1;
    input.onchange = function () { var f = input.files && input.files[0]; input.value = ''; onFile(f); };
    btn.onclick = function () { input.click(); };
    var cat = document.getElementById('catBtn');
    cat.parentNode.insertBefore(btn, cat); cat.parentNode.appendChild(input);
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { fitSize: fitSize, dataUrlBytes: dataUrlBytes };
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount(); }
})();
