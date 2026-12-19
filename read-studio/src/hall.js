// SCHOLI Collection Hall: a 3D, animated digital library shelf for SCHOLI READ.
// Each book is a catalogue record. The side panel shows its schema (record, JSON, SQL), translates it to English
// automatically, and adds or exports it to the SCHOLI Nexus collection without leaving the page.
import { createTranslator, detectLang, LANGS } from '../../lib/read/core.mjs';
import { createNexusCollection } from '../../lib/read/nexus-collection.mjs';
import { loadStories } from '../../lib/read/anilist-stories.mjs';
import { hasChapters, loadChaptersFor, nextLabel, chapterPicker } from './chapters.js';
import { toJson, toCsv, toSql, callNumber } from '../../lib/read/schema.mjs';

const MAX_BOOKS = 12;
const TABS = [['record', 'Schema'], ['json', 'JSON'], ['sql', 'SQL'], ['en', 'English']];

/**
 * ctx: { el, reg, store, toast, cover, openWork, showDetail, prefs, download, copy, nexus, KIND_LABEL, ACCESS_LABEL, CATS, CATEGORIES, catalogReady }
 * Returns { node, refresh, destroy }.
 */
export function createHall(ctx) {
  const { el, reg, toast, cover, openWork, showDetail, prefs, download, copy, nexus, KIND_LABEL, ACCESS_LABEL, CATS, CATEGORIES } = ctx;
  const remember = ctx.remember || (w => { reg.set(w.id, w); return w; });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const translator = createTranslator({ target: 'en', order: prefs().order });
  const tcache = new Map(); // work id -> translation block | 'same' | 'error'
  let sync = { state: 'idle', n: 0, at: 0, failed: [] }, filter = 'all', items = [], at = 0, angle = 0, tab = 'record', held = false, drag = null, dead = false, visible = true, lastAuto = performance.now(), trTimer = 0, raf = 0;

  // ---------- DOM ----------
  const node = el('section', 'hall'); node.setAttribute('aria-label', 'SCHOLI Collection Hall');
  const head = el('header', 'hall-head');
  const flag = el('span', 'hall-new', 'New');
  const h = el('h2', 'sec hall-title'); h.setAttribute('aria-label', 'Collection Hall');
  [...'Collection Hall'].forEach((c, i) => { const s = el('span', 'k', c === ' ' ? '\u00a0' : c); s.style.setProperty('--i', i); s.setAttribute('aria-hidden', 'true'); h.append(s); });
  head.append(flag, h, el('p', 'sub', 'Turn the shelf. Every book and story is a catalogue record with its own schema, an automatic English translation, and a one-tap save to the SCHOLI Nexus collection. Stories sync from AniList.'));
  const syncRow = el('p', 'hall-sync'); syncRow.setAttribute('role', 'status');
  const chips = el('div', 'chips hall-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Filter the hall');
  const body = el('div', 'hall-body');
  const stage = el('div', 'hall-stage'); stage.tabIndex = 0; stage.setAttribute('role', 'group'); stage.setAttribute('aria-roledescription', 'carousel'); stage.setAttribute('aria-label', 'Books on the shelf. Use the left and right arrow keys to turn it.');
  const dust = el('div', 'hall-dust'); dust.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 26; i++) { const d = el('i'); d.style.cssText = `--x:${(i * 37) % 100}%;--s:${(2 + (i * 7) % 5) / 2}px;--d:${6 + (i * 5) % 9}s;--o:${-((i * 3) % 11)}s;--a:${.25 + ((i * 13) % 6) / 10}`; dust.append(d); }
  const beam = el('div', 'hall-beam'); beam.setAttribute('aria-hidden', 'true');
  const floor = el('div', 'hall-floor'); floor.setAttribute('aria-hidden', 'true');
  floor.innerHTML = '<svg viewBox="0 0 400 120" preserveAspectRatio="none"><ellipse class="r1" cx="200" cy="60" rx="190" ry="48"/><ellipse class="r2" cx="200" cy="60" rx="140" ry="34"/><ellipse class="r3" cx="200" cy="60" rx="90" ry="20"/></svg>';
  const scene = el('div', 'hall-scene'); const ring = el('div', 'hall-ring'); scene.append(ring);
  const nav = el('div', 'hall-nav'); const prev = el('button', 'ib', '‹'), next = el('button', 'ib', '›'); prev.type = next.type = 'button'; prev.setAttribute('aria-label', 'Previous book'); next.setAttribute('aria-label', 'Next book');
  const counter = el('span', 'hall-count'); counter.setAttribute('aria-live', 'polite'); nav.append(prev, counter, next);
  stage.append(dust, beam, floor, scene, nav);
  const panel = el('aside', 'hall-panel glass'); panel.setAttribute('aria-label', 'Selected record');
  body.append(stage, panel);
  const coll = el('div', 'hall-coll glass'); coll.setAttribute('aria-label', 'SCHOLI Nexus collection');
  node.append(head, syncRow, chips, body, coll);

  // ---------- data ----------
  const pool = () => [...reg.values()].filter(w => w && w.title && (!prefs().school || w.rating === 'general'));
  const inFilter = w => filter === 'all' || (filter === 'stories' ? w.source === 'anilist' : w.categories.includes(filter));
  const score = w => (w.access === 'read-here' ? 4 : 0) + (w.coverUrl ? 2 : 0) + (w.description ? 1 : 0);
  function pickItems() {
    const all = pool().filter(inFilter).sort((a, b) => score(b) - score(a));
    // spread kinds so the ring is not twelve novels in a row
    const byKind = new Map(); all.forEach(w => { (byKind.get(w.kind) || byKind.set(w.kind, []).get(w.kind)).push(w); });
    const out = []; for (let i = 0; out.length < MAX_BOOKS && out.length < all.length; i++) { let added = false; for (const list of byKind.values()) if (list[i] && out.length < MAX_BOOKS) { out.push(list[i]); added = true; } if (!added) break; }
    return out;
  }
  const step = () => 360 / Math.max(items.length, 1);
  const radius = () => Math.max(260, Math.round(items.length * 62));
  const cur = () => items[at] || null;

  // ---------- chips ----------
  function drawChips() {
    chips.textContent = '';
    const have = new Set(pool().flatMap(w => w.categories));
    const hasStories = pool().some(w => w.source === 'anilist');
    [['all', 'All'], ...(hasStories ? [['stories', 'Stories · AniList']] : []), ...CATS.filter(c => have.has(c[0])).map(c => [c[0], c[1]])].forEach(([slug, label]) => {
      const b = el('button', 'chip', label); b.type = 'button'; b.setAttribute('aria-pressed', String(slug === filter));
      b.onclick = () => { filter = slug; at = 0; build(); drawChips(); }; chips.append(b);
    });
  }

  // ---------- the ring ----------
  function build() {
    ring.textContent = ''; items = pickItems();
    const R = radius(); stage.style.setProperty('--R', R + 'px');
    items.forEach((w, i) => {
      const b = el('button', 'hb'); b.type = 'button'; b.dataset.i = i;
      b.setAttribute('aria-label', `${w.title}${w.creators[0] ? ' by ' + w.creators[0].name : ''}, ${KIND_LABEL[w.kind] || ''}`);
      b.style.transform = `rotateY(${i * step()}deg) translateZ(${R}px)`;
      const face = el('div', 'hb-face'); face.append(cover(w));
      const spine = el('span', 'hb-spine'); spine.append(el('b', null, w.title.slice(0, 48)));
      const hue = [...w.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360; b.style.setProperty('--hue', hue);
      const shine = el('span', 'hb-shine'); shine.setAttribute('aria-hidden', 'true');
      b.append(face, spine, shine);
      b.onclick = () => { if (drag?.moved) return; if (i === at) panel.scrollIntoView?.({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }); else go(i); };
      ring.append(b);
    });
    at = Math.min(at, Math.max(items.length - 1, 0)); angle = target = -at * step();
    place(); drawPanel();
  }
  function place() {
    ring.style.transform = `translateZ(${-radius()}px) rotateY(${angle}deg)`;
    const f = items.length ? ((Math.round(-angle / step()) % items.length) + items.length) % items.length : 0;
    ring.querySelectorAll('.hb').forEach((b, i) => { b.classList.toggle('front', i === f); b.tabIndex = i === f ? 0 : -1; b.setAttribute('aria-current', String(i === f)); });
    counter.textContent = items.length ? `${f + 1} / ${items.length}` : '';
    if (f !== at) { at = f; drawPanel(); }
  }
  let target = 0;
  function go(i) { // shortest way round
    const n = items.length; if (!n) return; let d = i - at; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
    target = Math.round(angle / step()) * step() - d * step(); lastAuto = performance.now(); if (still.matches) { angle = target; place(); }
  }
  const move = d => go((at + d + items.length) % items.length);
  prev.onclick = () => move(-1); next.onclick = () => move(1);
  stage.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); move(1); } else if (e.key === 'Home') { e.preventDefault(); go(0); } else if (e.key === 'End') { e.preventDefault(); go(items.length - 1); } });
  for (const [on, off] of [['pointerenter', 'pointerleave'], ['focusin', 'focusout']]) { node.addEventListener(on, () => { held = true; }); node.addEventListener(off, () => { held = false; }); }
  // drag / swipe to spin; pointer position tilts the whole scene
  scene.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, a: angle, moved: false, id: e.pointerId }; });
  addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) { drag.moved = true; stage.classList.add('dragging'); } if (drag.moved) { angle = drag.a + dx * .32; target = angle; place(); } });
  const endDrag = () => { if (!drag) return; const moved = drag.moved; drag.up = true; stage.classList.remove('dragging'); if (moved) target = Math.round(angle / step()) * step(); setTimeout(() => { drag = null; }, 0); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointermove', e => { if (still.matches) return; const r = stage.getBoundingClientRect(); stage.style.setProperty('--tx', (((e.clientX - r.left) / r.width) - .5).toFixed(3)); stage.style.setProperty('--ty', (((e.clientY - r.top) / r.height) - .5).toFixed(3)); });
  stage.addEventListener('pointerleave', () => { stage.style.setProperty('--tx', 0); stage.style.setProperty('--ty', 0); });

  // one rAF loop: ease toward the target angle, advance on a timer, stop when off screen or removed
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es.some(x => x.isIntersecting); }) : null; io?.observe(node);
  function frame(t) {
    if (dead || !node.isConnected) { dead = true; io?.disconnect(); return; }
    raf = requestAnimationFrame(frame);
    if (!visible || document.hidden || !items.length) return;
    const paused = still.matches || window.__userPaused || window.__readerPaused || document.body.dataset.view === 'reader';
    node.classList.toggle('still', !!paused);
    if (!paused && !held && !drag && t - lastAuto > 4800) { target -= step(); lastAuto = t; }
    if (!drag?.moved && Math.abs(target - angle) > .02) { angle += (target - angle) * .085; place(); }
  }
  raf = requestAnimationFrame(frame);

  // ---------- translation (automatic, English) ----------
  const sourceLang = w => (w.language || detectLang([w.title, w.description].join(' '), 'en') || 'en').toLowerCase().slice(0, 2);
  const needsEnglish = w => sourceLang(w) !== 'en' || detectLang([w.title, w.subtitle, w.description].join(' '), 'en') !== 'en';
  async function ensureTranslation(w) {
    if (tcache.has(w.id)) return tcache.get(w.id);
    if (!needsEnglish(w)) { tcache.set(w.id, 'same'); return 'same'; }
    const saved = nexus.get(w.id)?.translation; if (saved) { tcache.set(w.id, saved); return saved; }
    tcache.set(w.id, 'pending');
    try {
      const src = sourceLang(w) === 'en' ? detectLang([w.title, w.description].join(' '), 'en') : sourceLang(w);
      const r = await translator.translate([w.title, w.subtitle || '', (w.description || '').slice(0, 900)], { source: src });
      const t = { lang: 'en', title: r.texts[0], subtitle: r.texts[1], description: r.texts[2], provider: r.provider || 'none', sourceLang: r.source, at: new Date().toISOString() };
      tcache.set(w.id, t); if (nexus.has(w.id)) nexus.setTranslation(w.id, t); return t;
    } catch (e) { tcache.set(w.id, { error: e.message }); return tcache.get(w.id); }
  }
  const tr = w => { const t = tcache.get(w.id); return t && typeof t === 'object' && !t.error ? t : null; };
  const withTr = w => { const t = tr(w); return t ? { ...w, translations: { en: t } } : w; };
  function queueTranslation(w) {
    clearTimeout(trTimer);
    if (tcache.has(w.id)) return;
    if (prefs().autoTranslate === false && tab !== 'en') return;
    trTimer = setTimeout(async () => { await ensureTranslation(w); if (cur()?.id === w.id && !dead) drawPanel(true); }, 350);
  }

  // ---------- side panel ----------
  const providerLabel = p => ({ chrome: 'on-device translator', server: 'library translation server', mymemory: 'public translation service' }[p] || p || 'translator');
  function exportMenu(w) {
    const box = el('div', 'hall-export'); box.append(el('span', 'k2', 'Export this record'));
    const file = w.id.replace(/[^\w.-]/g, '_');
    const tmp = () => { const t = createNexusCollection(null); t.add(w, { translation: tr(w) }); return t; };
    [['JSON', () => download(file + '.json', toJson([withTr(w)]), 'application/json')], ['CSV', () => download(file + '.csv', toCsv([w]), 'text/csv')], ['SQL', () => download(file + '.sql', toSql([w]))], ['Nexus file', () => download(file + '.nexus.json', tmp().toBundle(), 'application/json')]]
      .forEach(([l, fn]) => { const b = el('button', 'btn ghost sm', l); b.type = 'button'; b.onclick = fn; box.append(b); });
    return box;
  }
  function drawPanel(keepTab) {
    const w = cur(); panel.textContent = '';
    if (!w) { panel.append(el('p', 'sub', 'Nothing to show here yet. Records appear as the catalogue loads.')); return; }
    const t = tr(w), pend = tcache.get(w.id) === 'pending';
    const top = el('div', 'hall-top');
    top.append(el('div', 'hall-badges'));
    const bd = top.firstChild; [ACCESS_LABEL[w.access], [KIND_LABEL[w.kind] || w.kind, '']].forEach(([txt, cls]) => bd.append(el('span', 'badge ' + (cls || ''), txt)));
    top.append(el('h3', 'hall-name', t?.title && tab !== 'json' ? t.title : w.title));
    if (t?.title && t.title !== w.title) top.append(el('div', 'hall-orig', 'Original: ' + w.title));
    top.append(el('div', 'by', w.creators.map(c => c.name).join(', ') || 'Unknown creator'));
    panel.append(top);

    const tabs = el('div', 'ptabs hall-tabs'); tabs.setAttribute('role', 'tablist');
    TABS.forEach(([k, label]) => { const b = el('button', null, k === 'en' && pend ? 'English …' : label); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === tab)); b.onclick = () => { tab = k; if (k === 'en') ensureTranslation(w).then(() => { if (cur()?.id === w.id) drawPanel(true); }); drawPanel(true); }; tabs.append(b); });
    panel.append(tabs);

    const content = el('div', 'hall-content'); content.setAttribute('role', 'tabpanel');
    if (tab === 'record') {
      const rows = [['id', w.id, 'works.id'], ['kind', KIND_LABEL[w.kind] || w.kind, 'works.kind'], ['categories', w.categories.map(c => CATEGORIES.find(x => x.slug === c)?.label || c).join(', '), 'work_categories'], ['language', [w.language, w.originalLanguage && w.originalLanguage !== w.language ? 'orig. ' + w.originalLanguage : ''].filter(Boolean).join(' · '), 'works.language'], ['year', w.year, 'works.year'], ['access', w.access, 'works.access'], ['rights', w.rights.status, 'works.rights_status'], ['rating', w.rating, 'works.rating'], ['call number', callNumber(w), 'suggested'], ['identifiers', Object.entries(w.identifiers).map(([k, v]) => k + ' ' + v[0]).join(' · '), 'work_identifiers']].filter(r => r[1] != null && r[1] !== '');
      const tbl = el('div', 'hall-schema'); rows.forEach(([k, v, col], i) => { const r = el('div', 'hs-row'); r.style.setProperty('--i', i); r.append(el('span', 'hs-k', k), el('span', 'hs-v', String(v)), el('code', 'hs-c', col)); tbl.append(r); });
      content.append(tbl, el('p', 'hall-note', 'Custom JSON + SQL schema (scholi_read), not MARC 21. Call numbers are suggestions for a cataloguer to confirm.'));
    } else if (tab === 'json') {
      content.append(Object.assign(el('pre', 'rec'), { textContent: JSON.stringify(withTr(w), null, 2) }));
      const b = el('button', 'btn ghost sm', 'Copy JSON'); b.type = 'button'; b.onclick = () => copy(JSON.stringify(withTr(w), null, 2)); content.append(b);
    } else if (tab === 'sql') {
      content.append(Object.assign(el('pre', 'rec'), { textContent: toSql([w]) }));
      const b = el('button', 'btn ghost sm', 'Copy SQL'); b.type = 'button'; b.onclick = () => copy(toSql([w])); content.append(b);
    } else {
      const st = tcache.get(w.id);
      if (st === 'same') content.append(el('p', 'sub', 'This record is already in English. Titles in other languages are translated automatically.'));
      else if (st === 'pending' || !st) content.append(el('p', 'sub hall-pulse', 'Translating to English…'));
      else if (st.error) { content.append(el('p', 'notice err', 'Translation unavailable right now: ' + st.error)); const rb = el('button', 'btn ghost sm', 'Try again'); rb.type = 'button'; rb.onclick = () => { tcache.delete(w.id); ensureTranslation(w).then(() => drawPanel(true)); drawPanel(true); }; content.append(rb); }
      else { content.append(el('h4', 'hall-h4', st.title)); if (st.subtitle) content.append(el('p', 'by', st.subtitle)); if (st.description) content.append(el('p', 'hall-desc', st.description)); content.append(el('p', 'hall-note', `Translated from ${(LANGS.find(l => l[0] === st.sourceLang) || [])[1] || st.sourceLang || 'the original language'} by the ${providerLabel(st.provider)}. Treat it as a reading aid.`)); }
    }
    if (tab === 'record' && !t && w.description) content.append(el('p', 'hall-desc', w.description.slice(0, 280) + (w.description.length > 280 ? '…' : '')));
    if (tab === 'record' && t?.description) content.append(el('p', 'hall-desc', t.description.slice(0, 280) + (t.description.length > 280 ? '…' : '')));
    panel.append(content);

    const acts = el('div', 'actions hall-actions');
    const saved = nexus.has(w.id);
    const add = el('button', 'btn', saved ? 'In Nexus collection ✓' : 'Add to SCHOLI Nexus collection'); add.type = 'button';
    add.onclick = () => { try { if (saved) { nexus.remove(w.id); toast('Removed from the Nexus collection'); } else { nexus.add(w, { translation: tr(w) }); toast('Added to the SCHOLI Nexus collection'); } } catch (e) { toast(e.message); } drawPanel(true); drawColl(); };
    acts.append(add);
    if (w.access === 'read-here') { const r = el('button', 'btn ghost', ctx.store.progress(w.id) ? 'Continue reading' : 'Read now'); r.type = 'button'; r.onclick = () => openWork(w); acts.append(r); }
    const offs = [];
    for (const l of (w.links || []).filter(x => x.kind === 'official').slice(0, 2)) { const a = el('a', 'btn ghost', l.label); a.href = l.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; acts.append(a); offs.push(a); }
    // direct chapters: the publisher's own chapter page, not the series page (official links only, nothing hosted here)
    if (hasChapters(w)) loadChaptersFor(w).then(list => {
      if (!list.length || !acts.isConnected || cur()?.id !== w.id) return;
      const nl = nextLabel(list, ctx.store.track(w.id)?.chapter || 0);
      const go = el('a', 'btn', nl.text); go.href = nl.c.url; go.target = '_blank'; go.rel = 'noopener noreferrer';
      go.onclick = () => { if (!ctx.store.track(w.id)) { ctx.store.setTrack(w.id, { status: 'reading', chapter: 0 }); ctx.store.rememberWork?.(w); } };
      offs.forEach(a => a.remove()); acts.prepend(go); acts.insertBefore(chapterPicker(el, list), go.nextSibling);
    });
    const d = el('button', 'btn ghost', 'Full details'); d.type = 'button'; d.onclick = () => showDetail(w.id); acts.append(d);
    panel.append(acts, exportMenu(w));
    if (!keepTab) panel.classList.remove('swap'), void panel.offsetWidth, panel.classList.add('swap');
    if (tab !== 'en') queueTranslation(w);
  }

  // ---------- Nexus collection strip ----------
  function drawColl() {
    coll.textContent = '';
    const list = nexus.list();
    const top = el('div', 'hall-coll-top'); top.append(el('h3', null, 'SCHOLI Nexus collection'), el('span', 'badge', list.length + (list.length === 1 ? ' record' : ' records')));
    coll.append(top);
    if (!list.length) coll.append(el('p', 'sub', 'Nothing saved yet. Add a book from the shelf and it appears here, ready to export for the Nexus site. No new tab needed.'));
    else {
      const row = el('div', 'hall-saved'); list.slice(0, 24).forEach(r => { const b = el('button', 'chip', r.work.title.slice(0, 40)); b.type = 'button'; b.title = r.callNumber; b.onclick = () => { const i = items.findIndex(x => x.id === r.work.id); if (i >= 0) { go(i); stage.scrollIntoView?.({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' }); } else showDetail(r.work.id); }; row.append(b); }); coll.append(row);
    }
    const bar = el('div', 'actions');
    [['Export all · Nexus file', () => download('scholi-nexus-collection.json', nexus.toBundle(), 'application/json')], ['JSON', () => download('scholi-nexus-collection.records.json', nexus.toJson(), 'application/json')], ['CSV', () => download('scholi-nexus-collection.csv', nexus.toCsv(), 'text/csv')], ['SQL', () => download('scholi-nexus-collection.sql', nexus.toSql())]]
      .forEach(([l, fn]) => { const b = el('button', 'btn ghost sm', l); b.type = 'button'; b.disabled = !list.length; b.onclick = fn; bar.append(b); });
    const impL = el('label', 'btn ghost sm', 'Import file'); const imp = el('input'); imp.type = 'file'; imp.accept = 'application/json'; imp.className = 'hall-file'; imp.setAttribute('aria-label', 'Import a Nexus collection file'); impL.append(imp);
    imp.onchange = async () => { try { const r = nexus.importBundle(await imp.files[0].text()); toast(`Imported ${r.added} record${r.added === 1 ? '' : 's'}${r.skipped ? ', ' + r.skipped + ' already here' : ''}`); drawColl(); drawPanel(true); } catch (e) { toast(e.message); } };
    const clr = el('button', 'btn ghost sm', 'Clear'); clr.type = 'button'; clr.disabled = !list.length; clr.onclick = () => { if (confirm('Remove every record from the SCHOLI Nexus collection on this device?')) { nexus.clear(); drawColl(); drawPanel(true); } };
    bar.append(impL, clr); coll.append(bar);
  }

  // ---------- AniList stories (same source and filters as "Browse all stories") ----------
  function drawSync() {
    syncRow.textContent = '';
    const msg = sync.state === 'loading' ? 'Syncing stories from AniList…'
      : sync.state === 'ok' && prefs().school ? `${sync.n} stories from AniList are synced but hidden while School mode is on, because AniList titles have no age rating checked by the library. Turn School mode off with the School mode button to show them.`
      : sync.state === 'ok' ? `${sync.n} stories from AniList are on the shelf (manga, manhwa, manhua)${sync.failed.length ? '; ' + sync.failed.join(', ') + ' could not load' : ''}.`
      : sync.state === 'error' ? 'AniList stories could not load right now. The rest of the hall is unaffected.' : '';
    if (!msg) return;
    syncRow.append(el('span', null, msg));
    if (sync.state !== 'loading') { const b = el('button', 'btn ghost sm', sync.state === 'error' ? 'Try again' : 'Sync again'); b.type = 'button'; b.onclick = () => syncStories(true); syncRow.append(b); }
  }
  async function syncStories(force) {
    if (sync.state === 'loading') return; sync = { ...sync, state: 'loading' }; drawSync();
    try {
      let st = null; try { st = window.localStorage; } catch { /* blocked */ }
      const r = await loadStories({ storage: st, force: !!force });
      if (dead) return;
      r.works.forEach(remember);
      sync = { state: r.works.length ? 'ok' : 'error', n: r.works.length, at: r.at, failed: r.failed };
      if (force) toast(r.works.length ? 'Stories synced from AniList' : 'AniList is not reachable right now');
      refresh();
    } catch { if (!dead) { sync = { ...sync, state: 'error' }; drawSync(); } }
  }

  function refresh() { drawSync(); drawChips(); const keep = cur()?.id; build(); const i = items.findIndex(w => w.id === keep); if (i > 0) { at = i; angle = target = -i * step(); place(); drawPanel(); } drawColl(); }
  ctx.catalogReady?.then(() => { if (!dead && node.isConnected) refresh(); });
  drawChips(); build(); drawColl(); syncStories(false);
  const onChange = () => { if (!dead) { drawColl(); drawPanel(true); } };
  addEventListener('scholi-nexus-collection', onChange);
  return { node, refresh, destroy() { dead = true; cancelAnimationFrame(raf); io?.disconnect(); removeEventListener('scholi-nexus-collection', onChange); } };
}
