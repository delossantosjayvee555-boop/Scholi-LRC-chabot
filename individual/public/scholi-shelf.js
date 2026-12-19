// Homepage reading shelf. Bookmarks stay in this browser; opening a title adds one anonymous school-wide count.
(() => {
  const dock = document.getElementById('dock'); if (!dock) return;
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off */ } };
  const KINDS = { '': 'All', manga: 'Manga', manhwa: 'Manhwa', manhua: 'Manhua', webtoon: 'Webtoon', webcomic: 'Webcomic', novel: 'Novel', 'graphic-novel': 'Graphic novel' };
  const TABS = { rec: 'Recommended', read: 'Most read', marks: 'Bookmarked' };
  const EMPTY = { rec: 'No picks in this category yet.', read: 'Open a title and it will be counted here.', marks: 'Tap ♡ Bookmark to save a title here.' };
  let picks = [], covers = {}, school = null, tab = 'rec', kind = '', at = 0, held = false, paused = false;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const root = el('section'); root.id = 'shelf'; root.setAttribute('aria-label', 'Reading shelf');
  const tabs = el('div', 'row'), chips = el('div', 'row'), stage = el('div', 'stage3d'), cap = el('div', 'cap'), tools = el('div', 'row');
  cap.setAttribute('aria-live', 'off');
  root.append(el('h2', null, '✦ Reading Shelf'), tabs, chips, stage, cap, tools);
  const url = p => p.url || '/scholi-read.html#/search/' + encodeURIComponent(p.title);
  const list = () => {
    const opens = get('scholi-shelf:opens', {}), marks = get('scholi-shelf:marks', {});
    let l = tab === 'rec' ? picks : tab === 'marks' ? Object.values(marks) : (school ? picks.filter(p => school[p.key]).map(p => ({ ...p, count: school[p.key] })) : Object.values(opens)).sort((a, b) => b.count - a.count);
    return l.filter(p => !kind || p.kind === kind || p.also === kind).slice(0, 20);
  };
  function place() {
    const books = [...stage.querySelectorAll('.bk')], n = books.length, l = list();
    books.forEach((b, i) => {
      let d = i - at; if (d > n / 2) d -= n; if (d < -n / 2) d += n;
      const a = Math.abs(d);
      b.style.transform = `translateX(${d * 68}%) translateZ(${-a * 110}px) rotateY(${Math.max(-1, Math.min(1, -d)) * 38}deg)`;
      b.style.opacity = a > 3 ? 0 : 1 - a * .18; b.style.zIndex = 20 - Math.round(a);
      b.style.pointerEvents = a > 3 ? 'none' : ''; b.tabIndex = a ? -1 : 0; b.classList.toggle('front', !a);
    });
    const p = l[at]; cap.textContent = ''; tools.textContent = '';
    if (!p) { cap.textContent = EMPTY[tab]; return; }
    cap.append(el('b', null, p.title), el('small', null, [KINDS[p.kind], p.author, tab === 'read' && `${p.count} ${p.count === 1 ? 'open' : 'opens'}${school ? '' : ' on this computer'}`].filter(Boolean).join(' · ')));
    const button = (label, fn) => { const b = el('button', null, label); b.type = 'button'; b.onclick = fn; tools.append(b); return b; };
    const move = s => { at = (at + s + n) % n; place(); };
    button('‹', () => move(-1)).setAttribute('aria-label', 'Previous title');
    const marks = get('scholi-shelf:marks', {});
    button(marks[p.key] ? '♥ Bookmarked' : '♡ Bookmark', () => { if (marks[p.key]) delete marks[p.key]; else marks[p.key] = p; set('scholi-shelf:marks', marks); if (tab === 'marks') draw(); else place(); });
    button(paused ? 'Play' : 'Pause', () => { paused = !paused; place(); });
    button('›', () => move(1)).setAttribute('aria-label', 'Next title');
  }
  function draw() {
    const row = (box, items, current, pick) => { box.textContent = ''; for (const [k, label] of Object.entries(items)) { const b = el('button', null, label); b.type = 'button'; b.setAttribute('aria-pressed', k === current); b.onclick = () => { pick(k); at = 0; draw(); }; box.append(b); } };
    row(tabs, TABS, tab, k => { tab = k; }); row(chips, KINDS, kind, k => { kind = k; });
    stage.textContent = '';
    list().forEach((p, i) => {
      const a = el('a', 'bk'); a.href = url(p); if (a.href.startsWith('http') && new URL(a.href).origin !== location.origin) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } a.style.setProperty('--h', (i * 47 + 210) % 360); a.setAttribute('aria-label', p.title);
      a.append(el('span', null, p.title));
      const src = p.cover || covers[p.key]?.url;
      if (src) { const img = el('img'); img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); img.src = src; a.append(img); }
      a.onclick = e => {
        if (i !== at) { e.preventDefault(); at = i; place(); return; }
        const opens = get('scholi-shelf:opens', {}); opens[p.key] = { ...p, count: (opens[p.key]?.count || 0) + 1 }; set('scholi-shelf:opens', opens);
        if (school && picks.some(x => x.key === p.key)) {
          school[p.key] = (school[p.key] || 0) + 1;
          fetch('/api/shelf', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: p.key }) }).catch(() => {});
        }
      };
      stage.append(a);
    });
    place();
  }
  for (const [on, off] of [['pointerenter', 'pointerleave'], ['focusin', 'focusout']]) { root.addEventListener(on, () => { held = true; }); root.addEventListener(off, () => { held = false; }); }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  setInterval(() => { const n = stage.childElementCount; if (n > 1 && !held && !paused && !still.matches && !document.hidden && !document.body.classList.contains('chatting')) { at = (at + 1) % n; place(); } }, 3500);
  const json = p => fetch(p).then(r => r.ok ? r.json() : null).catch(() => null);
  Promise.all([json('/shelf-picks.json'), json('/read-covers.json'), json('/api/shelf')]).then(([p, c, s]) => {
    school = s?.counts || null;
    if (!p) return; picks = p.picks; covers = c?.enabled ? c.covers : {}; dock.after(root); draw();
  });
})();
