/* IL Arcade — motion and touch enhancements. Additive: reads the DOM, never calls game functions.
   The only way it influences gameplay is by re-dispatching a normal click on a control the player is
   already holding, so the game's own delegated handlers stay the single source of truth. */
(() => {
  'use strict';
  const root = document.documentElement;
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mqCoarse = matchMedia('(pointer: coarse)');
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const calm = () => mqReduce.matches || saveData;

  /* ambient background layer */
  if (!calm()) {
    const bg = document.createElement('div');
    bg.id = 'fx-bg'; bg.setAttribute('aria-hidden', 'true'); bg.innerHTML = '<i></i><i></i><i></i>';
    document.body.prepend(bg);
  }

  /* pause decorative motion while a canvas game owns the frame budget, or the tab is hidden */
  const app = document.getElementById('app');
  let raf = 0;
  const syncStill = () => {
    raf = 0;
    root.classList.toggle('fx-still', document.hidden || !!(app && app.querySelector('canvas')));
  };
  const queueSync = () => { if (!raf) raf = requestAnimationFrame(syncStill); };
  document.addEventListener('visibilitychange', queueSync);

  /* screen-change transition (only on navigation, never on in-game re-renders) */
  addEventListener('hashchange', () => {
    if (!app || calm()) return;
    app.classList.remove('fx-route'); void app.offsetWidth; app.classList.add('fx-route');
    setTimeout(() => app.classList.remove('fx-route'), 320);
  });

  /* ripple on press */
  document.addEventListener('pointerdown', (e) => {
    if (calm() || e.button > 0) return;
    const el = e.target.closest && e.target.closest('.btn,.opt,.tile,.rt');
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 1.4;
    const s = document.createElement('span');
    s.className = 'fx-rp';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    el.appendChild(s);
    s.addEventListener('animationend', () => s.remove(), { once: true });
  }, { passive: true });

  /* sparks + haptics on correct / wrong answers, score bump on HUD changes */
  const COLORS = ['#ffd23f', '#39ff88', '#00e5ff', '#ff3ea5'];
  let live = 0;
  const burst = (el) => {
    if (calm() || live > 14) return;
    const r = el.getBoundingClientRect(), x0 = r.left + r.width / 2, y0 = r.top + r.height / 2;
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.5, dist = 40 + Math.random() * 60;
      const s = document.createElement('i');
      s.className = 'fx-spark';
      s.style.cssText = `--x0:${x0}px;--y0:${y0}px;--dx:${Math.cos(a) * dist}px;--dy:${Math.sin(a) * dist - 20}px;` +
        `--rot:${(Math.random() * 360) | 0}deg;background:${COLORS[i % COLORS.length]}`;
      live++;
      s.addEventListener('animationend', () => { s.remove(); live--; }, { once: true });
      document.body.appendChild(s);
    }
  };
  const buzz = (ms) => { if (mqCoarse.matches && !mqReduce.matches && navigator.vibrate) { try { navigator.vibrate(ms); } catch (_) {} } };

  if (app) {
    new MutationObserver((muts) => {
      queueSync();
      for (const m of muts) {
        if (m.type === 'attributes' && m.attributeName === 'class') {
          const t = m.target;
          if (t.classList.contains('opt') && !String(m.oldValue || '').includes('ok') && t.classList.contains('ok')) { burst(t); buzz(18); }
          else if (t.classList.contains('opt') && !String(m.oldValue || '').includes('no') && t.classList.contains('no')) buzz([30, 40, 30]);
        } else if (m.type === 'characterData') {
          const p = m.target.parentElement;
          if (p && p.matches('.hud span') && !calm()) { p.classList.remove('fx-bump'); void p.offsetWidth; p.classList.add('fx-bump'); }
        }
      }
    }).observe(app, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['class'], characterData: true });
  }
  queueSync();

  /* hold-to-repeat for the Block Stacker D-pad (left / right / down). The first press behaves exactly as before. */
  let timer = 0, rep = 0, held = null, repeated = false;
  const stop = () => { clearTimeout(timer); clearInterval(rep); timer = rep = 0; held = null; };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('button[data-a="tm"]');
    if (!b || !/^[LRD]$/.test(b.dataset.v || '')) return;
    stop(); held = b; repeated = false;
    timer = setTimeout(() => {
      rep = setInterval(() => { if (held && held.isConnected) { repeated = true; held.click(); } else stop(); }, 85);
    }, 260);
  });
  ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach((ev) => addEventListener(ev, stop, ev === 'pointerleave' ? { capture: true } : undefined));
  /* the click that ends a long press must not add one extra move */
  document.addEventListener('click', (e) => {
    if (repeated && e.isTrusted && e.target.closest && e.target.closest('button[data-a="tm"]')) { e.stopImmediatePropagation(); e.preventDefault(); repeated = false; }
  }, true);

  /* keep the screen awake during play on supporting phones/tablets (best effort, silent on failure) */
  let lock = null;
  const wake = async () => { try { if (!document.hidden && app && app.querySelector('canvas') && navigator.wakeLock && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (_) { lock = null; } };
  document.addEventListener('visibilitychange', wake);
  addEventListener('hashchange', () => setTimeout(wake, 400));
})();
