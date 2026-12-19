/* Term showcase film: CSS 3D and Web Animations only, no libraries. Text is set with textContent. */
(function () {
  'use strict';
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EFFECTS = { glass: 'Glass shatter', silk: 'Silk page', flashlight: 'Flashlight', pour: 'Pour scroll', ripple: 'Pond ripple', trail: 'Photo trail', sunset: 'Sunset scroll', flip: 'Book flip', liquid: 'Liquid glass', whirlpool: 'Whirlpool' };
  document.head.append(el('style', '', `
.sf{position:relative;margin:14px 0;color:#fff;border-radius:18px;overflow:hidden;background:#0b1438}
.sf>canvas{position:absolute;inset:0;width:100%;height:100%;opacity:.45}
.sf-stage{position:relative;display:grid;perspective:1200px;min-height:380px}
.sf-slide{grid-area:1/1;padding:18px;background:linear-gradient(160deg,#14235ccc,#0b1438e6);transform-style:preserve-3d}
.sf-slide h3{margin:0 0 14px;color:#f3d46b;text-align:center}
.sf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,130px));justify-content:center;gap:16px}
.sf-card{text-align:center;font-size:13px;animation:sf-float 5s ease-in-out infinite alternate}
.sf-card img,.sf-card i{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:50%;background:#2a3a7a;border:3px solid #d4af37;box-shadow:0 12px 20px #0008;margin-bottom:6px}
.sf-book img,.sf-book i{aspect-ratio:2/3;border-radius:3px 9px 9px 3px;border-width:0 0 0 5px}
.sf-card b,.sf-card small{display:block}
@keyframes sf-float{from{transform:rotateY(-12deg)}to{transform:rotateY(12deg) translateY(-5px)}}
.sf-bar{position:relative;display:flex;justify-content:center;gap:8px;padding:8px;flex-wrap:wrap}
.sf-bar button{background:#ffffff1f;color:#fff;border:1px solid #ffffff55;border-radius:999px;padding:6px 14px;cursor:pointer}
.sf-paused .sf-card{animation-play-state:paused}
@media(prefers-reduced-motion:reduce){.sf-card{animation:none}}`));

  const slideEl = (title, items, book) => {
    const s = el('div', 'sf-slide'), g = el('div', 'sf-grid'); s.append(el('h3', '', title), g);
    items.forEach((x, i) => {
      const c = el('div', 'sf-card' + (book ? ' sf-book' : '')), pic = el(x.image ? 'img' : 'i'); c.style.animationDelay = -i * .7 + 's';
      if (x.image) { pic.src = x.image; pic.alt = ''; }
      c.append(pic, el('small', '', book ? '№ ' + x.rank : x.grade), el('b', '', book ? x.title : x.name), el('small', '', x.count + (book ? ' loans' : ' books'))); g.append(c);
    });
    return s;
  };
  const run = (n, frames, o) => n.animate(frames, { duration: 900, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'both', ...o }).finished;
  /* Cut the outgoing slide into copies clipped to pieces, then move each piece. */
  const pieces = (stage, old, polys, move) => Promise.all(polys.map((p, i) => {
    const c = old.cloneNode(true); c.style.clipPath = `polygon(${p})`; c.style.zIndex = 2; stage.append(c);
    return run(c, [{ transform: 'none', opacity: 1 }, move(i)], { delay: (i % 8) * 45 }).then(() => c.remove());
  }));
  const strips = (n) => Array.from({ length: n }, (_, i) => { const a = i * 100 / n, b = (i + 1) * 100 / n + .2; return `${a}% 0,${b}% 0,${b}% 100%,${a}% 100%`; });
  const shards = () => { const out = []; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { const L = x * 25, R = L + 25, T = y * 33.33, B = T + 33.4; out.push(`${L}% ${T}%,${R}% ${T}%,${L}% ${B}%`, `${R}% ${T}%,${R}% ${B}%,${L}% ${B}%`); } return out; };
  const circle = (r, x, y) => ({ clipPath: `circle(${r}% at ${x}% ${y}%)` });

  function change(stage, old, next, fx) {
    stage.append(next);
    if (!old || still()) { old?.remove(); return Promise.resolve(); }
    if (fx === 'glass' || fx === 'silk' || fx === 'pour') {
      const done = fx === 'glass' ? pieces(stage, old, shards(), (i) => ({ transform: `translate3d(${(i % 8 - 3.5) * 45}px,${120 + i * 9}px,${200 - (i % 5) * 70}px) rotate3d(1,1,0,${i % 2 ? 110 : -110}deg)`, opacity: 0 }))
        : fx === 'silk' ? pieces(stage, old, strips(10), () => ({ transform: 'translateX(-60%) rotateY(-80deg) skewY(8deg)', opacity: 0 }))
          : pieces(stage, old, strips(8), () => ({ transform: 'translateY(110%)', opacity: .3 }));
      old.remove(); return done;
    }
    let a;
    if (fx === 'flashlight') a = run(next, [circle(14, 10, 20), circle(18, 80, 35), circle(18, 30, 75), circle(150, 50, 50)], { duration: 2400 });
    else if (fx === 'ripple') a = run(next, [circle(0, 50, 50), circle(150, 50, 50)], { duration: 1200 });
    else if (fx === 'trail') a = Promise.all([...next.querySelectorAll('.sf-card')].map((c, i) => run(c, [{ translate: '-320px 80px', opacity: 0, filter: 'drop-shadow(90px -20px 0 #f3d46b99)' }, { translate: '0 0', opacity: 1, filter: 'drop-shadow(0 0 0 transparent)' }], { delay: i * 90, fill: 'backwards' })));
    else if (fx === 'sunset') a = run(next, [{ transform: 'translateY(100%)', filter: 'sepia(1) saturate(5) hue-rotate(-25deg)' }, { transform: 'none', filter: 'none' }], { duration: 1500 });
    else if (fx === 'liquid') a = run(next, [{ filter: 'blur(22px) saturate(3) brightness(1.6)', transform: 'scale(1.15)', borderRadius: '45%', opacity: 0 }, { filter: 'none', transform: 'none', borderRadius: '0', opacity: 1 }]);
    else if (fx === 'whirlpool') a = Promise.all([run(old, [{ transform: 'none' }, { transform: 'rotate(540deg) scale(0)', opacity: 0 }]), run(next, [{ transform: 'rotate(-540deg) scale(0)' }, { transform: 'none' }])]);
    else { old.style.zIndex = 2; old.style.transformOrigin = 'left'; old.style.backfaceVisibility = 'hidden'; a = run(old, [{ transform: 'none' }, { transform: 'rotateY(-165deg)', opacity: 0 }], { duration: 1100 }); }
    return a.then(() => old.remove());
  }

  /* mode: 'readers' or 'books'. Each is its own looping film. */
  function play(host, data, mode) {
    const books = data.books.map((b, i) => ({ ...b, rank: i + 1 }));
    const slides = mode === 'readers' ? (data.readers.length ? [['Top borrowers per grade', data.readers]] : [])
      : [0, 5].filter((i) => books[i]).map((i) => ['Top 10 borrowed books', books.slice(i, i + 5)]);
    if (!slides.length) return null;
    const box = el('section', 'sf'), stage = el('div', 'sf-stage'), bar = el('div', 'sf-bar'), bg = el('canvas');
    box.append(bg, stage, bar); host.append(box);
    let i = 0, cur, timer, busy = false, paused = still(), seen = false;
    const backdrop = !still() && window.createHighlightBackdrop?.(bg);
    const next = async () => {
      if (busy) return; busy = true; clearTimeout(timer);
      const [t, items] = slides[i++ % slides.length], n = slideEl(`${t} · Term ${data.term}`, items, mode === 'books'), old = cur; cur = n;
      try { await change(stage, old, n, data.effect); } catch { old?.remove(); }
      busy = false; wait();
    };
    const wait = () => { clearTimeout(timer); const on = !paused && seen && !document.hidden; box.classList.toggle('sf-paused', !on); if (backdrop) backdrop(on); if (on) timer = setTimeout(next, 7000); };
    const btn = (label, fn) => { const b = el('button', '', label); b.type = 'button'; b.onclick = fn; bar.append(b); return b; };
    btn('Replay effect', next);
    const p = btn(paused ? 'Play' : 'Pause', () => { paused = !paused; p.textContent = paused ? 'Play' : 'Pause'; wait(); });
    btn('Full screen', () => box.requestFullscreen?.());
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; wait(); }).observe(box);
    document.addEventListener('visibilitychange', wait);
    next(); return box;
  }
  /* Student photos live only in this browser on this computer, matched by term, grade and first name. */
  const slot = (t) => 'scholi-film-photos-' + t;
  const who = (r) => (String(r.grade).replace(/\D/g, '') || String(r.grade).toLowerCase()) + '|' + String(r.name || '').trim().split(/[\s,]+/)[0].toLowerCase();
  const photos = {
    save(t, readers) { try { localStorage.setItem(slot(t), JSON.stringify(Object.fromEntries(readers.filter((r) => r.image && r.name && r.grade).map((r) => [who(r), r.image])))); return true; } catch { return false; } },
    merge(t, readers) { let m = {}; try { m = JSON.parse(localStorage.getItem(slot(t))) || {}; } catch { /* no saved photos */ } return readers.map((r) => ({ ...r, image: m[who(r)] || '' })); },
  };
  window.ScholiFilm = { play, EFFECTS, photos };

  const anchor = document.getElementById('readerFilm');
  if (anchor) fetch('/api/top/film').then((r) => r.json()).then((d) => {
    if (!d.readers?.length && !d.books?.length) return; /* keep the existing slides until a term is published */
    d.readers = photos.merge(d.term, d.readers || []);
    const host = el('div'); anchor.before(host); play(host, d, 'readers'); play(host, d, 'books');
    /* Hide only the old slides that this showcase replaces. */
    if (d.readers.length && d.books.length) anchor.style.display = 'none';
  }).catch(() => {});
})();
