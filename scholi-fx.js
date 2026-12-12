/* Ten 3D slide transitions, plus student photos kept only on this computer. No libraries, no requests. */
(function () {
  'use strict';
  const el = (t, p = {}, ...kids) => { const e = Object.assign(document.createElement(t), p); e.append(...kids); return e; };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.head.append(el('style', { textContent: '.fx-stage{display:grid!important;position:relative;perspective:1100px;overflow:hidden}.fx-stage>*{grid-area:1/1;min-width:0;backface-visibility:hidden}.fx-face{width:110px;height:110px;border-radius:50%;object-fit:cover;border:4px solid #d4af37;box-shadow:0 18px 30px #0009;transform:rotateY(-14deg)}.fx-layer{position:absolute;inset:0;pointer-events:none;z-index:5}' }));

  const run = (n, frames, duration = 1200, delay = 0, fill = 'backwards') => n.animate(frames, { duration, delay, easing: 'cubic-bezier(.22,.8,.2,1)', fill }).finished;
  const layer = (stage, style) => { const d = el('div', { className: 'fx-layer' }); d.style.cssText = style; stage.append(d); return d; };
  const gone = (n, p) => p.then(() => n.remove(), () => n.remove());
  /* Copies of the old slide, each clipped to one piece, fly away. */
  const pieces = (stage, old, polys, move, stagger) => {
    polys.forEach((poly, i) => {
      const c = old.cloneNode(true); c.style.clipPath = `polygon(${poly})`; c.style.zIndex = 4; c.style.background ||= '#0b1438'; stage.append(c);
      gone(c, run(c, [{ transform: 'none', opacity: 1, filter: 'brightness(1)' }, move(i)], 1300, i * stagger, 'both'));
    });
    old.remove();
  };
  const strips = (n) => Array.from({ length: n }, (_, i) => { const a = i * 100 / n, b = (i + 1) * 100 / n + .3; return `${a}% 0,${b}% 0,${b}% 100%,${a}% 100%`; });
  const shards = () => { const out = []; for (let y = 0; y < 100; y += 25) for (let x = 0; x < 100; x += 25) out.push(`${x}% ${y}%,${x + 25}% ${y}%,${x}% ${y + 25}%`, `${x + 25}% ${y}%,${x + 25}% ${y + 25}%,${x}% ${y + 25}%`); return out; };
  const hole = (r, x = 50, y = 50) => ({ clipPath: `circle(${r}% at ${x}% ${y}%)` });
  const over = (n) => { n.style.zIndex = 3; return n; };

  const FX = {
    glass: (s, o) => { pieces(s, o, shards(), (i) => ({ transform: `translate3d(${(i % 8 - 3.5) * 60}px,${90 + (i % 5) * 60}px,${260 - (i % 7) * 90}px) rotate3d(1,${i % 3 - 1},.4,${i % 2 ? 150 : -150}deg)`, opacity: 0, filter: 'brightness(1.9)' }), 12);
      const glint = layer(s, 'background:linear-gradient(115deg,transparent 40%,#fffc 50%,transparent 60%)'); gone(glint, run(glint, [{ transform: 'translateX(-100%)' }, { transform: 'translateX(100%)' }], 600)); },
    silk: (s, o) => pieces(s, o, strips(14), (i) => ({ transform: `translate3d(-45%,${Math.sin(i) * 25}px,90px) rotateY(-85deg)`, opacity: 0, filter: 'brightness(1.5)' }), 40),
    pour: (s, o) => pieces(s, o, strips(11), (i) => ({ transform: `translateY(115%) scaleY(${1.5 + (i % 3) * .3})`, opacity: .2, filter: 'brightness(1.3)' }), 55),
    flashlight: (s, o, n) => { o.style.filter = 'brightness(.12)'; return run(over(n), [hole(12, 12, 25), hole(17, 82, 35), hole(17, 30, 75), hole(20, 65, 55), hole(150)], 2800); },
    ripple: (s, o, n) => { for (let i = 0; i < 3; i++) { const r = layer(s, 'margin:auto;width:60px;height:60px;border-radius:50%;border:3px solid #9fdcff;box-shadow:0 0 18px #9fdcff'); gone(r, run(r, [{ transform: 'scale(0)', opacity: 1 }, { transform: 'scale(14)', opacity: 0 }], 1500, i * 220)); } return run(over(n), [hole(0), hole(150)], 1500); },
    trail: (s, o, n) => { over(n); const from = { transform: 'translate3d(-90%,40px,-300px) rotateY(45deg)', opacity: 0 }; for (let k = 3; k > 0; k--) { const c = n.cloneNode(true); s.append(c); gone(c, run(c, [from, { transform: 'none', opacity: .2 }], 1100, k * 100, 'both')); } return run(n, [from, { transform: 'none', opacity: 1 }], 1100); },
    sunset: (s, o, n) => { const sun = layer(s, 'background:linear-gradient(#3b1d6e00,#ff7a3dcc 55%,#ffd36b)'); gone(sun, run(sun, [{ transform: 'translateY(100%)' }, { transform: 'translateY(-100%)' }], 2000)); run(o, [{ transform: 'none' }, { transform: 'translateY(-35%) rotateX(20deg)', opacity: 0 }], 1600, 0, 'both'); return run(over(n), [{ transform: 'translateY(100%) rotateX(-30deg)', filter: 'sepia(1) saturate(4)' }, { transform: 'none', filter: 'none' }], 1600); },
    flip: (s, o) => { o.style.zIndex = 4; o.style.transformOrigin = 'left center'; return run(o, [{ transform: 'none', filter: 'brightness(1)' }, { transform: 'rotateY(-70deg) translateZ(40px)', filter: 'brightness(1.35)', offset: .45 }, { transform: 'rotateY(-175deg)', filter: 'brightness(.5)', opacity: 0 }], 1400, 0, 'both'); },
    liquid: (s, o, n) => run(over(n), [{ clipPath: 'inset(45% 45% round 50%)', filter: 'blur(18px) saturate(3) brightness(1.7)', transform: 'scale(1.25)' }, { clipPath: 'inset(12% 8% round 40%)', filter: 'blur(7px) saturate(2)', transform: 'scale(.94)', offset: .55 }, { clipPath: 'inset(0% 0% round 0%)', filter: 'none', transform: 'none' }], 1500),
    whirlpool: (s, o, n) => { run(o, [{ transform: 'none' }, { transform: 'translateZ(-700px) rotate(720deg) scale(.1)', opacity: 0, filter: 'blur(6px)' }], 1100, 0, 'both'); return run(n, [{ transform: 'translateZ(-700px) rotate(-720deg) scale(.1)', opacity: 0 }, { transform: 'none', opacity: 1 }], 1100, 700); },
  };

  FX.cube = (s, o, n) => { const z = s.clientWidth / 2; o.style.transformOrigin = n.style.transformOrigin = `50% 50% -${z}px`; run(o, [{ transform: 'none' }, { transform: 'rotateY(-90deg)' }], 1300, 0, 'both'); return run(n, [{ transform: 'rotateY(90deg)' }, { transform: 'none' }], 1300); };
  FX.doors = (s, o) => { ['0 0,50% 0,50% 100%,0 100%', '50% 0,100% 0,100% 100%,50% 100%'].forEach((poly, i) => { const c = o.cloneNode(true); c.style.cssText += `;clip-path:polygon(${poly});z-index:4;transform-origin:${i ? 'right' : 'left'};background:#0b1438`; s.append(c); gone(c, run(c, [{ transform: 'none' }, { transform: `rotateY(${i ? 105 : -105}deg)`, opacity: .2 }], 1400, 0, 'both')); }); o.remove(); };
  const NAMES = { glass: 'Glass shatter', silk: 'Silk page', flashlight: 'Flashlight', pour: 'Pour scroll', ripple: 'Pond ripple', trail: 'Photo trail', sunset: 'Sunset scroll', flip: 'Book flip', liquid: 'Liquid glass', whirlpool: 'Whirlpool', cube: 'Cube turn', doors: 'Opening doors' };
  let mixed = 0;

  function change(stage, next, name) {
    stage.classList.add('fx-stage');
    const old = [...stage.children].filter((c) => !c.classList.contains('fx-layer')).shift();
    const live = old && stage.querySelector(':scope > [data-live]') || old;
    next.dataset.live = '1';
    stage.replaceChildren(...(live ? [live, next] : [next]));
    if (!live) return;
    delete live.dataset.live; live.getAnimations().forEach((a) => a.cancel());
    if (still() || !next.animate) return live.remove();
    gone(live, Promise.resolve((FX[name === 'mix' ? Object.keys(NAMES)[mixed++ % Object.keys(NAMES).length] : name] || FX.flip)(stage, live, next)));
  }

  const key = (term, grade, name) => `scholi-face|${term || 1}|${String(grade).replace(/^Grade /i, '')}|${String(name).trim().split(/[\s,]+/)[0]}`.toLowerCase();
  const photo = (t, g, n) => { try { return localStorage.getItem(key(t, g, n)) || ''; } catch { return ''; } };
  let chosen = {};
  const picks = new Map();
  window.ScholiFX = { change, photo, slideFx: () => ({ ...chosen }), setSlideFx: (v) => { chosen = { ...v }; picks.forEach((s, k) => { s.value = chosen[k] || ''; }); } };

  /* Librarian dashboard: animation preview and drag-and-drop student photos. */
  const box = document.getElementById('fxPreview'); if (!box) return;
  const $ = (id) => document.getElementById(id);
  const stage = el('div'); stage.style.cssText = 'height:150px;border-radius:14px;color:#fff;margin:10px 0';
  let turn = 0;
  const demo = () => { turn++; const card = el('div', { textContent: `★ Term ${$('term').value} highlight ${turn % 2 ? 'A' : 'B'}` }); card.style.cssText = `display:grid;place-content:center;font:700 22px serif;background:${turn % 2 ? '#14235c' : '#6b1f4f'}`; change(stage, card, $('effect').value); };
  const grade = el('select', {}, ...['Kindergarten', ...Array.from({ length: 12 }, (_, i) => 'Grade ' + (i + 1))].map((g) => new Option(g)));
  const first = el('input', { placeholder: 'Student first name' }), msg = el('p', { className: 'msg' });
  const file = el('input', { type: 'file', accept: 'image/*' });
  const drop = el('label', {}, 'Drag a student photo here, or choose one. It stays on this computer. ', file); drop.style.cssText = 'display:block;border:2px dashed #b9c5e0;border-radius:10px;padding:12px';
  async function attach(f) {
    if (!f) return;
    if (!first.value.trim()) { msg.textContent = 'Type the first name before adding the photo.'; file.value = ''; return; }
    try {
      const b = await createImageBitmap(f), k = Math.min(1, 240 / Math.max(b.width, b.height));
      const c = el('canvas', { width: Math.round(b.width * k), height: Math.round(b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
      localStorage.setItem(key($('term').value, grade.value, first.value), c.toDataURL('image/jpeg', .8));
      msg.textContent = `Photo saved for ${first.value.trim()}, ${grade.value}, Term ${$('term').value}.`;
    } catch { msg.textContent = 'That photo could not be saved. Use a JPEG or PNG.'; }
    file.value = '';
  }
  file.onchange = () => attach(file.files[0]);
  drop.ondragover = (e) => e.preventDefault();
  drop.ondrop = (e) => { e.preventDefault(); attach(e.dataTransfer.files[0]); };
  /* One effect per slide: each grade's reader and each ranked book. */
  const list = el('details', {}, el('summary', { textContent: 'Choose an animation for each slide' }));
  const slides = [...['Kindergarten', ...Array.from({ length: 12 }, (_, i) => 'Grade ' + (i + 1))].map((g) => ['g:' + g, g + ' reader']), ...Array.from({ length: 10 }, (_, i) => ['b:' + (i + 1), 'Book ' + (i + 1)])];
  for (const [k, label] of slides) {
    const s = el('select', {}, new Option('Same as main choice', ''), ...Object.entries(NAMES).map(([v, t]) => new Option(t, v)));
    s.onchange = () => { if (s.value) chosen[k] = s.value; else delete chosen[k]; turn++; const card = el('div', { textContent: label }); card.style.cssText = `display:grid;place-content:center;font:700 22px serif;background:${turn % 2 ? '#14235c' : '#6b1f4f'}`; change(stage, card, s.value || $('effect').value); };
    picks.set(k, s); list.append(el('label', {}, label, s));
  }
  let playing = 0;
  const playAll = el('button', { type: 'button', className: 'ghost', textContent: 'Play all 12 effects', onclick: () => { clearInterval(playing); let i = 0; const ids = Object.keys(NAMES); playing = setInterval(() => { if (i >= ids.length) return clearInterval(playing); turn++; const card = el('div', { textContent: NAMES[ids[i]] }); card.style.cssText = `display:grid;place-content:center;font:700 22px serif;background:${turn % 2 ? '#14235c' : '#6b1f4f'}`; change(stage, card, ids[i++]); }, 2600); } });
  box.append(playAll, list, stage, el('button', { type: 'button', className: 'ghost', textContent: 'Preview animation', onclick: demo }), el('div', { className: 'row' }, grade, first), drop, msg);
  $('effect').addEventListener('change', demo); demo();
})();
