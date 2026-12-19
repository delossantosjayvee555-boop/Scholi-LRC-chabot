/* "Browse all stories" panel, shown inside Scholinexus. Gets everything it needs through ctx, so it has no imports.
   ctx = { core, D, getProgress(), setProgress(next), onClose(), fetchImpl? } */
export function openDiscover(ctx) {
  const { core, D } = ctx;
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const FORMATS = [['manga', 'Manga'], ['manhwa', 'Manhwa'], ['manhua', 'Manhua'], ['webtoon', 'Webtoon']];
  const opener = document.activeElement;

  let format = 'manga', query = '', page = 1, items = [], hasNext = false, busy = false, ticket = 0, timer = 0, detail = null;

  const overlay = el('div', 'sd'); overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-labelledby', 'sdTitle');
  const top = el('div', 'sd-top');
  const h = el('h2', '', 'Browse all stories'); h.id = 'sdTitle';
  const closeBtn = el('button', 'sd-close', 'Close'); closeBtn.type = 'button';
  const search = el('input', 'sd-search'); search.type = 'search'; search.placeholder = 'Search title or author'; search.setAttribute('aria-label', 'Search stories'); search.maxLength = 80; search.autocomplete = 'off';
  const chips = el('div', 'ss-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Story categories');
  top.append(h, search, chips, closeBtn);
  const body = el('div', 'sd-body'); body.tabIndex = -1;
  const status = el('p', 'sd-status'); status.setAttribute('role', 'status');
  const foot = el('p', 'ss-note sd-foot', 'Titles, authors, chapter counts and covers come from AniList. Chapters are read on the publisher\u2019s own site, which opens in a new tab.');
  overlay.append(top, body, status, foot);
  document.body.appendChild(overlay);

  function close() {
    clearTimeout(timer); ticket++;
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
    try { if (opener && opener.focus) opener.focus(); } catch { /* ignore */ }
    if (ctx.onClose) ctx.onClose();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...overlay.querySelectorAll('button:not([disabled]),input,a[href],textarea')].filter((n) => !n.hidden);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  closeBtn.onclick = close;
  document.addEventListener('keydown', onKey, true);

  function renderChips() {
    chips.replaceChildren();
    for (const [key, label] of FORMATS) {
      const b = el('button', 'ss-chip', label); b.type = 'button'; b.setAttribute('aria-pressed', String(key === format));
      b.onclick = () => { if (format === key) return; format = key; renderChips(); reload(); };
      chips.append(b);
    }
  }

  function artFallback(box, item) {
    box.style.background = item.coverColor;
    box.replaceChildren(el('b', 'sd-fallback', item.title));
  }
  function coverBox(item, cls) {
    const box = el('span', cls);
    const img = el('img'); img.src = item.cover; img.alt = item.title + ' cover'; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => artFallback(box, item), { once: true });
    box.style.background = item.coverColor;
    box.append(img);
    return box;
  }

  function renderGrid() {
    detail = null;
    body.replaceChildren();
    if (!items.length && !busy) { body.append(el('p', 'ss-empty', query ? 'No stories matched your search.' : 'No stories found.')); return; }
    const grid = el('div', 'sd-grid');
    for (const item of items) {
      const b = el('button', 'sd-card'); b.type = 'button'; b.setAttribute('aria-label', item.title + (item.author ? ' by ' + item.author : ''));
      b.append(coverBox(item, 'sd-cover'), el('span', 'ss-title', item.title), el('span', 'ss-by', [item.author, item.status].filter(Boolean).join(' \u00b7 ')));
      b.onclick = () => renderDetail(item);
      grid.append(b);
    }
    body.append(grid);
    if (hasNext) {
      const more = el('button', 'ss-go sd-more', busy ? 'Loading\u2026' : 'Show more'); more.type = 'button'; more.disabled = busy;
      more.onclick = () => load(false);
      body.append(more);
    }
  }

  function renderDetail(item) {
    detail = item;
    body.replaceChildren();
    const back = el('button', 'ss-chip sd-back', '\u2039 Back to results'); back.type = 'button'; back.onclick = () => { renderGrid(); body.focus(); };
    const wrap = el('div', 'sd-detail');
    const info = el('div', 'sd-info');
    const meta = [item.status, item.chapters ? item.chapters + ' chapters' : (item.status === 'Ongoing' ? 'Chapter count not published yet' : '')].filter(Boolean).join(' \u00b7 ');
    info.append(el('h3', 'sd-name', item.title));
    if (item.author) info.append(el('p', 'ss-by', item.author));
    if (meta) info.append(el('p', 'ss-meta', meta));
    if (item.genres.length) info.append(el('p', 'ss-meta', item.genres.join(' \u00b7 ')));
    if (item.summary) info.append(el('p', 'sd-sum', item.summary));

    const read = el('p', 'ss-read');
    const bar = el('div', 'ss-bar'); const fill = el('i'); bar.append(fill);
    const ctl = el('div', 'ss-ctl');
    const minus = el('button', 'ss-step', '\u2212'); minus.type = 'button'; minus.setAttribute('aria-label', 'One chapter less');
    const out = el('output', 'ss-read'); out.setAttribute('aria-live', 'polite');
    const plus = el('button', 'ss-step', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Mark the next chapter as read');
    const saveBtn = el('button', 'ss-save'); saveBtn.type = 'button';
    ctl.append(minus, out, plus, saveBtn);
    const paint = () => {
      const s = core.stateOf(ctx.getProgress(), item);
      out.textContent = 'Ch ' + s.read;
      minus.disabled = s.read === 0;
      plus.disabled = !!item.chapters && s.read >= item.chapters;
      bar.hidden = s.percent == null; fill.style.width = (s.percent || 0) + '%';
      read.textContent = s.read === 0 ? 'Not started' : item.chapters ? 'Read ' + s.read + ' \u00b7 ' + s.left + ' left' : 'Read ' + s.read + (s.read === 1 ? ' chapter' : ' chapters');
      saveBtn.setAttribute('aria-pressed', String(s.saved)); saveBtn.textContent = s.saved ? 'Saved' : 'Save';
      if (chGo) chPaint(s.read);
    };
    let chGo = null, chList = null, chMod = null;
    const chPaint = (readNow) => {
      const hit = chMod.pickNext(chList, readNow), last = chList[chList.length - 1], c = hit || last;
      chGo.href = c.url; chGo.textContent = (hit ? (readNow ? 'Continue \u00b7 ch ' : 'Read chapter ') : 'Latest \u00b7 ch ') + chMod.fmtN(c.n) + ' \u00b7 ' + c.site + ' \u2197';
    };
    const apply = (next) => { ctx.setProgress(next); paint(); };
    minus.onclick = () => apply(core.setRead(ctx.getProgress(), item, core.stateOf(ctx.getProgress(), item).read - 1));
    plus.onclick = () => apply(core.setRead(ctx.getProgress(), item, core.stateOf(ctx.getProgress(), item).read + 1));
    saveBtn.onclick = () => apply(core.toggleSaved(ctx.getProgress(), item));
    paint();
    info.append(bar, read, ctl);

    const links = el('div', 'sd-links');
    for (const l of item.officialLinks) {
      const a = el('a', 'ss-go', 'Read on ' + l.site + ' \u2197'); a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a);
    }
    if (!item.officialLinks.length) links.append(el('p', 'ss-meta', 'No official reading site is listed for this title yet.'));
    const rec = el('a', 'sd-rec', 'View the AniList record \u2197'); rec.href = item.recordUrl; rec.target = '_blank'; rec.rel = 'noopener noreferrer';
    const add = el('button', 'ss-chip sd-add', 'Copy entry for the school shelf'); add.type = 'button';
    add.onclick = async () => {
      const text = D.shelfSnippet(item);
      try { await navigator.clipboard.writeText(text); status.textContent = 'Copied. Paste it into public/stories.json, then set the age and approval.'; }
      catch { status.textContent = 'Could not copy automatically.'; }
    };
    info.append(links, rec, add);
    // direct chapters: open the exact chapter on the publisher's own site (official links only); the title-page links stay if none are found
    import('/scholi-chapters.mjs').then(async (m) => {
      chMod = m; const r = await m.getChapters({ anilist: /^anilist-(\d+)$/.test(item.id) ? item.id.slice(8) : '', title: item.title, author: item.author });
      if (!r || !r.chapters.length || detail !== item || !links.isConnected) return;
      chList = r.chapters; chGo = el('a', 'ss-go'); chGo.target = '_blank'; chGo.rel = 'noopener noreferrer';
      const pick = el('select', 'sd-chsel'); pick.setAttribute('aria-label', 'Open a chapter on the publisher site');
      const first = el('option', '', 'All chapters (' + chList.length + ')'); first.value = ''; pick.append(first);
      for (const c of chList.slice(-300).reverse()) { const o = el('option', '', 'Chapter ' + m.fmtN(c.n) + (c.title ? ' \u00b7 ' + c.title : '')); o.value = c.url; pick.append(o); }
      pick.onchange = () => { if (pick.value) { window.open(pick.value, '_blank', 'noopener,noreferrer'); pick.value = ''; } };
      links.replaceChildren(chGo, pick); paint();
    }).catch(() => {});
    wrap.append(coverBox(item, 'sd-cover sd-big'), info);
    body.append(back, wrap);
    back.focus();
  }

  async function load(reset) {
    if (busy) return;
    if (reset) { page = 1; items = []; hasNext = false; }
    busy = true; const mine = ++ticket;
    status.textContent = 'Loading\u2026';
    try {
      let got = [], more = true, tries = 0;
      const maxTries = format === 'webtoon' ? 4 : 1;
      while (more && got.length < 12 && tries < maxTries) {
        const r = await D.searchMedia({ search: query, format, page }, ctx.fetchImpl || undefined);
        if (mine !== ticket) return;
        got = got.concat(r.items.filter((i) => i.formats.includes(format)));
        more = r.hasNext; page++; tries++;
      }
      const have = new Set(items.map((i) => i.id));
      items = items.concat(got.filter((i) => !have.has(i.id)));
      hasNext = more; status.textContent = '';
    } catch (e) {
      if (mine !== ticket) return;
      status.textContent = e && e.message === 'rate' ? 'Too many searches just now. Please wait a minute and try again.' : 'Could not reach the story database. Please check the connection and try again.';
    } finally {
      if (mine === ticket) { busy = false; if (!detail) renderGrid(); }
    }
  }
  function reload() { clearTimeout(timer); ticket++; busy = false; detail = null; load(true); }

  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { query = search.value.trim(); reload(); }, 450); });
  renderChips(); load(true); search.focus();
  return { close };
}
