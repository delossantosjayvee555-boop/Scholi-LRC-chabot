/* Stories shelf: a modern, cover-first row of manga, manhwa, manhua and webtoon titles on the homepage.
   Cards open the official site in a new tab. Reading place (chapters read, saved) stays on this device. */
(() => {
  'use strict';
  const stage = document.getElementById('stage');
  if (!stage || document.getElementById('storyShelf')) return;

  const PALETTE = [['#ff7a59', '#ffb347', 0], ['#7c5cff', '#3ec6ff', 0], ['#00c2a8', '#0b7a75', 0], ['#ff4d8d', '#8f3bff', 0], ['#ffd966', '#f2b705', 1], ['#4c83ff', '#1a49a8', 0]];
  const CATEGORIES = [['for-you', 'For you'], ['manga', 'Manga'], ['manhwa', 'Manhwa'], ['manhua', 'Manhua'], ['webtoon', 'Webtoon']];

  const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

  const root = el('section'); root.id = 'storyShelf'; root.setAttribute('aria-labelledby', 'ssTitle');
  const head = el('div', 'ss-head');
  const titles = el('div');
  const h2 = el('h2', '', 'Stories to read next'); h2.id = 'ssTitle';
  titles.append(h2, el('p', 'ss-sub', 'Manga, manhwa, manhua and webtoons. Tap a cover to read on the official site.'));
  const chips = el('div', 'ss-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Story categories');
  const browse = el('button', 'ss-chip ss-browse', 'Browse all stories'); browse.type = 'button';
  head.append(titles, chips, browse);
  const live = el('p', 'ss-note'); live.setAttribute('role', 'status');
  const row = el('div', 'ss-row'); row.setAttribute('aria-label', 'Story covers');
  const note = el('p', 'ss-note', 'Links open the official reading site in a new tab. Your reading place is kept on this device only.');
  root.append(head, row, note, live);
  stage.appendChild(root);

  let core = null, catalog = [], progress = {}, category = 'for-you';

  const save = () => { try { localStorage.setItem(core.PROGRESS_KEY, JSON.stringify(progress)); return true; } catch { return false; } };
  const load = () => { try { return core.cleanProgress(JSON.parse(localStorage.getItem(core.PROGRESS_KEY) || '{}')); } catch { return {}; } };

  function paint(card, rec) {
    const s = core.stateOf(progress, rec);
    card.out.textContent = s.read ? 'Ch ' + s.read : 'Ch 0';
    card.minus.disabled = s.read === 0;
    card.plus.disabled = !!rec.chapters && s.read >= rec.chapters;
    card.fill.style.width = (s.percent == null ? 0 : s.percent) + '%';
    card.bar.hidden = s.percent == null;
    card.read.textContent = s.read === 0 ? 'Not started' : rec.chapters ? 'Read ' + s.read + ' · ' + s.left + ' left' : 'Read ' + s.read + (s.read === 1 ? ' chapter' : ' chapters');
    card.saveBtn.setAttribute('aria-pressed', String(s.saved));
    card.saveBtn.textContent = s.saved ? 'Saved' : 'Save';
    card.go.href = core.nextLink(rec, s.read);
    card.go.textContent = s.finished ? 'Read again' : s.read ? 'Continue · ch ' + (s.read + 1) : 'Start reading';
    const arrow = el('span', '', ' ↗'); arrow.setAttribute('aria-hidden', 'true'); card.go.append(arrow);
  }

  function buildCard(rec) {
    const card = el('article', 'ss-card');
    const [c1, c2, dark] = PALETTE[hash(rec.id) % PALETTE.length];
    const cover = el('a', 'ss-cover'); cover.href = rec.url; cover.target = '_blank'; cover.rel = 'noopener noreferrer';
    cover.style.setProperty('--c1', c1); cover.style.setProperty('--c2', c2);
    cover.setAttribute('aria-label', 'Open ' + rec.title + ' on ' + (rec.platform || 'the official site') + ' (opens in a new tab)');
    const art = el('span', 'ss-art' + (dark ? ' dark' : '')); art.dataset.ch = Array.from(rec.title)[0].toUpperCase(); art.append(el('b', '', rec.title));
    cover.append(art);
    if (rec.cover) {
      const img = el('img'); img.src = rec.cover; img.alt = rec.title + ' cover'; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      if (rec.coverCredit) cover.title = rec.coverCredit;
      img.addEventListener('error', () => img.remove(), { once: true });
      cover.append(img);
    }
    cover.append(el('span', 'ss-badge', core.FORMAT_LABEL[rec.formats[0]]));

    const by = [rec.author, rec.platform].filter(Boolean).join(' · ');
    const meta = [rec.ageRating, rec.chapters ? rec.chapters + ' chapters' + (rec.chaptersAsOf ? ' (as of ' + rec.chaptersAsOf + ')' : '') : ''].filter(Boolean).join(' · ');
    const bar = el('div', 'ss-bar'); const fill = el('i'); bar.append(fill);
    const read = el('p', 'ss-read');
    const ctl = el('div', 'ss-ctl');
    const minus = el('button', 'ss-step', '−'); minus.type = 'button'; minus.setAttribute('aria-label', 'One chapter less for ' + rec.title);
    const out = el('output', 'ss-read'); out.setAttribute('aria-live', 'polite');
    const plus = el('button', 'ss-step', '+'); plus.type = 'button'; plus.setAttribute('aria-label', 'Mark the next chapter of ' + rec.title + ' as read');
    const saveBtn = el('button', 'ss-save'); saveBtn.type = 'button'; saveBtn.setAttribute('aria-label', 'Save ' + rec.title + ' to my list');
    ctl.append(minus, out, plus, saveBtn);
    const go = el('a', 'ss-go'); go.target = '_blank'; go.rel = 'noopener noreferrer';
    card.append(cover, el('h3', 'ss-title', rec.title));
    if (by) card.append(el('p', 'ss-by', by));
    if (meta) card.append(el('p', 'ss-meta', meta));
    card.append(bar, read, ctl, go);

    const parts = { out, minus, plus, fill, bar, read, saveBtn, go };
    const apply = (next) => { progress = next; if (!save()) live.textContent = 'Your place could not be saved on this device.'; paint(parts, rec); };
    minus.onclick = () => apply(core.setRead(progress, rec, core.stateOf(progress, rec).read - 1));
    plus.onclick = () => apply(core.setRead(progress, rec, core.stateOf(progress, rec).read + 1));
    saveBtn.onclick = () => apply(core.toggleSaved(progress, rec));
    paint(parts, rec);
    return card;
  }

  browse.onclick = async () => {
    try {
      const [D, ui] = await Promise.all([import('/scholi-stories-discover-core.mjs'), import('/scholi-stories-discover.mjs')]);
      ui.openDiscover({ core, D, getProgress: () => progress, setProgress: (next) => { progress = next; if (!save()) live.textContent = 'Your place could not be saved on this device.'; }, onClose: () => render() });
    } catch { live.textContent = 'Browse all is unavailable right now.'; }
  };

  function render() {
    chips.replaceChildren();
    for (const [key, label] of CATEGORIES) {
      const b = el('button', 'ss-chip', label); b.type = 'button'; b.setAttribute('aria-pressed', String(key === category));
      b.onclick = () => { category = key; render(); const again = [...chips.children].find((c) => c.textContent === label); if (again) again.focus(); };
      chips.append(b);
    }
    row.replaceChildren();
    const shown = core.arrange(catalog.filter((r) => category === 'for-you' || r.formats.includes(category)), progress);
    if (!shown.length) {
      row.append(el('p', 'ss-empty', 'No stories in this group yet. The librarian adds titles here after checking the official site.'));
      return;
    }
    for (const rec of shown) row.append(buildCard(rec));
  }

  window.addEventListener('storage', (e) => { if (core && e.key === core.PROGRESS_KEY) { progress = load(); render(); } });

  Promise.all([import('/scholi-stories-core.mjs'), fetch('/stories.json', { credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error('catalog'); return r.json(); })])
    .then(([mod, data]) => { core = mod; catalog = core.cleanCatalog(data); progress = load(); render(); })
    .catch(() => { row.replaceChildren(el('p', 'ss-empty', 'Story recommendations are temporarily unavailable.')); });
})();
