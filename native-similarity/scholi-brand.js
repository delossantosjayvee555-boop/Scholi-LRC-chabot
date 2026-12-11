/* SCHOLINEXUS shared layer: brand, page motion, teaching owl, read aloud, concept map, open images. No keys. */
(function () {
  'use strict';
  if (window.__snBrand) return; window.__snBrand = true;
  const NAME = 'SCHOLINEXUS';
  const pref = (k) => { try { return localStorage.getItem(k) !== 'off'; } catch { return true; } };
  const ONLINE_VOICES = false; // natural voices may send the ANSWER text to the browser maker; false = device voices only
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x) n.textContent = x; return n; };
  document.head.append(Object.assign(el('link'), { rel: 'stylesheet', href: '/scholi-brand.css' }));

  const LOGO = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="58" fill="#0e2240"/><g fill="none" stroke="#d4a62a" stroke-width="4" stroke-linejoin="round"><path d="M22 17L43 35Q60 30 77 35L98 17L99 62Q97 84 60 104Q23 84 21 62Z"/><circle cx="44" cy="58" r="12"/><circle cx="76" cy="58" r="12"/><path d="M54 76H66L60 87Z" fill="#d4a62a"/></g><g fill="#38bdf8"><circle cx="44" cy="58" r="5.5"/><circle cx="76" cy="58" r="5.5"/></g></svg>';
  const OWL = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="58" fill="#eef3ff"/><path d="M30 44L26 24L48 36ZM90 44L94 24L72 36Z" fill="#1b3f8b"/><ellipse cx="60" cy="72" rx="36" ry="38" fill="#1b3f8b"/><g fill="#fff" stroke="#f2b705" stroke-width="4"><circle cx="45" cy="56" r="17"/><circle cx="75" cy="56" r="17"/></g><g fill="#0b2a5b"><circle cx="47" cy="57" r="7"/><circle cx="73" cy="57" r="7"/></g><path d="M53 68H67L60 80Z" fill="#f2b705"/><ellipse cx="60" cy="96" rx="22" ry="12" fill="#fff3c4"/><g class="owl-pointer"><path d="M96 82L111 36" stroke="#c98f00" stroke-width="4" stroke-linecap="round"/><ellipse cx="97" cy="81" rx="8" ry="6" fill="#14397d"/></g></svg>';

  /* ---------- ride out busy moments: retry a refused question twice, spread out ---------- */
  const raw = window.fetch.bind(window);
  window.fetch = async (url, opt) => {
    let r = await raw(url, opt);
    for (let i = 0; url === '/api/ask' && (r.status === 429 || r.status === 503) && i < 2; i++) {
      await new Promise((done) => setTimeout(done, Math.min(+r.headers.get('retry-after') || 5, 12) * 1000 + Math.random() * 3000));
      if (opt?.signal?.aborted) break;
      r = await raw(url, opt);
    }
    return r;
  };
  function links() {
    const add = (box, href, text, cls) => { if (box && !box.querySelector('a[href="' + href + '"]')) box.append(Object.assign(el('a', cls, text), { href })); };
    add($('#pan-teach .cards'), '/teacher-toolkit.html', 'Curriculum map and open resources', 'card');
    add($('#pan-teach .cards'), '/librarian-catalog.html', 'Copy cataloging (MARC)', 'card');
    add($('footer'), '/privacy.html', 'Privacy notice');
  }

  /* ---------- one name and logo everywhere ---------- */
  const RE = /\bschol[i](?: ?nexus)?\b(?! study studio)/gi;
  const SKIP = 'script,style,textarea,input,code,.row.me,.scholi-ref-list,a[href^="http"]';
  function rename(root) {
    const fix = (t) => { if (!t.parentElement || t.parentElement.closest(SKIP)) return; const v = t.nodeValue.replace(RE, NAME); if (v !== t.nodeValue) t.nodeValue = v; };
    if (root.nodeType === 3) return fix(root);
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) fix(t);
    [root, ...root.querySelectorAll('[placeholder],[aria-label],[title]')].forEach((n) => ['placeholder', 'aria-label', 'title'].forEach((a) => { const v = n.getAttribute(a); if (v && v.replace(RE, NAME) !== v) n.setAttribute(a, v.replace(RE, NAME)); }));
  }
  function brand() {
    document.title = document.title.replace(RE, NAME);
    if (!document.title.includes(NAME)) document.title += ' | ' + NAME;
    let icon = $('link[rel="icon"]'); if (!icon) { icon = el('link'); icon.rel = 'icon'; document.head.append(icon); } icon.href = '/favicon.svg';
    const home = $('header nav a[href="/"]');
    if (home) { home.innerHTML = '<img class="sn-logo" src="/favicon.svg" width="30" height="30" alt="">' + NAME; }
    else if (!$('header .logo')) { const h = $('header') || document.body; const a = el('a'); a.href = '/'; a.innerHTML = '<img class="sn-logo" src="/favicon.svg" width="30" height="30" alt="">' + NAME; h.prepend(a); }
    rename(document.body);
  }

  /* ---------- page change motion (browsers without view transitions) ---------- */
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a || 'CSSViewTransitionRule' in window || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || u.pathname === location.pathname || !/^https?:$/.test(u.protocol)) return;
    e.preventDefault(); document.documentElement.classList.add('sn-leave'); setTimeout(() => location.assign(u.href), 160);
  });
  addEventListener('pageshow', () => document.documentElement.classList.remove('sn-leave'));

  /* ---------- answer text ---------- */
  const NOISE = '.fb,.chips,.src,.small,figure,details,button,select,table,.scholi-visual-rail,.scholi-ref-list,.scholi-learning-card,.scholi-response-actions,.scholi-study-settings,.bks,.sn-box,.sn-reader,.sn-tutor,.live';
  function prose(bub) { const c = bub.cloneNode(true); c.querySelectorAll(NOISE).forEach((n) => n.remove()); return c; }
  function textOf(bub) {
    const c = prose(bub); c.querySelectorAll('p,li,h1,h2,h3,h4,br,div').forEach((n) => n.append('. '));
    return c.textContent.replace(/https?:\/\/\S+/g, '').replace(/\[\d+\]/g, '').replace(/[*_#`>|]|\p{Extended_Pictographic}/gu, '').replace(/([.!?:;])\s*\./g, '$1').replace(/\s+/g, ' ').trim();
  }
  function points(bub, max) {
    const c = prose(bub); let items = [...c.querySelectorAll('li,h2,h3,h4')];
    if (items.length < 2) items = [...c.querySelectorAll('p')].flatMap((p) => p.textContent.split(/(?<=[.!?])\s+(?=[A-Z])/)).map((s) => ({ textContent: s }));
    return items.map((n) => n.textContent.trim()).filter((s) => s.length > 18).slice(0, max);
  }
  const short = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;

  /* ---------- read aloud ---------- */
  let run = 0;
  const stop = () => { run++; if (window.ScholiVoice) window.ScholiVoice.stop(); else if (window.speechSynthesis) speechSynthesis.cancel(); };
  function pickVoice(lang, child) {
    const score = (v) => (child && /\b(ana|child|kid|junior)\b/i.test(v.name) ? 100 : 0) + (/natural|neural|premium|enhanced/i.test(v.name) ? 40 : 0) + (/google|siri/i.test(v.name) ? 20 : 0) + (/aria|jenny|ava|samantha|blessica|rosa|female|zira|karen/i.test(v.name) ? 10 : 0) + (/en[-_]PH|fil[-_]PH/i.test(v.lang) ? 5 : 0);
    return speechSynthesis.getVoices().filter((v) => ((ONLINE_VOICES && pref('sn_online_voice')) || v.localService) && (lang === 'fil' ? /^(fil|tl)/i : /^en/i).test(v.lang)).sort((a, b) => score(b) - score(a))[0];
  }
  function speak(text, child, status) {
    stop(); const mine = run;
    const sel = $('#study-language'); const lang = sel && sel.value !== 'english' ? 'fil' : 'en';
    const voice = pickVoice(lang, child) || pickVoice('en', child);
    const realChild = voice && /\b(ana|child|kid|junior)\b/i.test(voice.name);
    const parts = text.slice(0, 6000).match(/[^.!?]+[.!?]*/g) || [text]; let i = 0;
    const next = () => {
      if (mine !== run) return; if (i >= parts.length) { status.textContent = 'Finished.'; return; }
      const u = new SpeechSynthesisUtterance(parts[i++].trim());
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = child ? 0.92 : 0.98; u.pitch = child && !realChild ? 1.5 : 1;
      u.onend = () => setTimeout(next, child ? 260 : 140); u.onerror = () => { if (mine === run) status.textContent = 'Voice unavailable on this device.'; };
      speechSynthesis.speak(u);
    };
    status.textContent = voice ? voice.name.replace(/^Microsoft |\(.*$/g, '') : 'Default voice'; next();
  }
  function reader(bub) {
    if (window.ScholiVoice) { const sel0 = $('#study-language'), lvl0 = $('#study-level'); bub.append(window.ScholiVoice.control({ getText: () => textOf(bub), language: sel0 && sel0.value !== 'english' ? 'filipino' : '', level: lvl0 ? lvl0.value : '', className: 'sn-reader' })); return; }
    if (!window.speechSynthesis) return;
    const box = el('div', 'sn-reader'), sel = el('select'), status = el('span'); status.setAttribute('role', 'status');
    sel.setAttribute('aria-label', 'Reading voice'); sel.add(new Option('Natural voice', 'adult')); sel.add(new Option('Child-like voice', 'child'));
    const lvl = $('#study-level'); if (lvl && lvl.value === 'primary') sel.value = 'child';
    const play = el('button', '', '🔊 Read aloud'), end = el('button', '', '■ Stop'); play.type = end.type = 'button';
    play.onclick = () => speak(textOf(bub), sel.value === 'child', status); end.onclick = () => { stop(); status.textContent = 'Stopped.'; };
    box.append(play, sel, end, status); bub.append(box);
  }

  /* ---------- teaching owl ---------- */
  function tutor(bub, topic) {
    const pts = points(bub, 3); if (!pts.length) return;
    const card = el('aside', 'sn-tutor'); card.setAttribute('aria-label', 'Owl teacher'); card.innerHTML = OWL;
    const body = el('div'); body.append(el('b', '', 'Let’s learn: ' + short(topic, 48)));
    const ul = el('ul'); pts.forEach((p) => ul.append(el('li', '', short(p, 90)))); body.append(ul); card.append(body);
    const side = $('main .side.right');
    document.querySelectorAll('.sn-tutor').forEach((n) => n.remove());
    if (side && innerWidth >= 900) { side.prepend(card); side.scrollTop = 0; } else bub.prepend(card);
  }

  /* ---------- concept map ---------- */
  function conceptMap(bub, topic) {
    if ($('.scholi-concept-map,.scholi-line-chart,.scholi-bars', bub)) return;
    const pts = points(bub, 6); if (pts.length < 2) return;
    const box = el('section', 'sn-box'), nodes = el('div', 'sn-nodes');
    pts.forEach((p) => nodes.append(el('div', '', short(p, 110))));
    box.append(el('h3', '', 'Concept map'), el('div', 'sn-root', short(topic, 60)), nodes, el('small', '', 'Built from the answer above.'));
    bub.append(box);
  }

  /* ---------- open images: CC0 / public domain, no key, no sign-up ---------- */
  const BLOCK = /\b(sex\w*|nude|nudity|naked|porn\w*|erotic\w*|genital\w*|breasts?|suicide|self.?harm|gore|corpse|execution|torture|massacre|drugs?)\b/i;
  const LIBRARY = /\b(hours?|open|borrow\w*|return|fines?|reserv\w*|librarian|library card|catalog|do you have|call number|apa|cit(e|ation))\b/i;
  const ART = /\b(art|artist|paint\w*|sculpt\w*|ancient|histor\w*|culture|dynasty|empire|museum|pottery|renaissance|artifacts?)\b/i;
  const STOP = new Set('what whats who why how when where which is are was were do does did can could would you your me my the a an of in on at to for and or about explain define tell give show please example examples meaning between difference ano ang ng sa mga bakit paano sino'.split(' '));
  const keywords = (q) => q.replace(/\S+@\S+|\d{7,}|^\/\S+/g, ' ').toLowerCase().split(/[^\p{L}\d]+/u).filter((w) => w.length > 2 && !STOP.has(w)).slice(0, 4);
  const get = (u) => { const ac = new AbortController(); setTimeout(() => ac.abort(), 9000); return fetch(u, { signal: ac.signal, referrerPolicy: 'no-referrer' }).then((r) => r.ok ? r.json() : Promise.reject()); };
  const SOURCES = {
    commons: (q) => get('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=' + encodeURIComponent('filetype:bitmap|drawing ' + q) + '&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=640').then((j) => Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map((p) => { const i = p.imageinfo?.[0], lic = i?.extmetadata?.LicenseShortName?.value || ''; return i && i.width >= 1000 && /^(cc0|public domain)/i.test(lic) && { title: p.title.replace(/^File:|\.\w+$/g, ''), thumb: i.thumburl, full: i.url, page: i.descriptionurl, lic, from: 'Wikimedia Commons' }; })),
    openverse: (q) => get('https://api.openverse.org/v1/images/?license=cc0,pdm&mature=false&page_size=8&q=' + encodeURIComponent(q)).then((j) => (j.results || []).map((r) => ({ title: r.title || q, thumb: r.thumbnail || r.url, full: r.url, page: r.foreign_landing_url, lic: r.license === 'pdm' ? 'Public domain' : 'CC0', from: 'Openverse / ' + r.source }))),
    cleveland: (q) => get('https://openaccess-api.clevelandart.org/api/artworks/?cc0=1&has_image=1&limit=8&q=' + encodeURIComponent(q)).then((j) => (j.data || []).map((r) => r.images?.web && { title: r.title, thumb: r.images.web.url, full: (r.images.print || r.images.web).url, page: r.url, lic: 'CC0', from: 'Cleveland Museum of Art' })),
    chicago: (q) => get('https://api.artic.edu/api/v1/artworks/search?query[term][is_public_domain]=true&limit=8&fields=id,title,image_id&q=' + encodeURIComponent(q)).then((j) => (j.data || []).map((r) => { const iiif = (j.config?.iiif_url || 'https://www.artic.edu/iiif/2') + '/' + r.image_id; return r.image_id && { title: r.title, thumb: iiif + '/full/400,/0/default.jpg', full: iiif + '/full/1686,/0/default.jpg', page: 'https://www.artic.edu/artworks/' + r.id, lic: 'Public domain (IIIF)', from: 'Art Institute of Chicago' }; }))
  };
  const https = (u) => typeof u === 'string' && u.startsWith('https://');
  async function images(bub, question) {
    const words = keywords(question); if (!pref('sn_images') || !words.length || BLOCK.test(question) || LIBRARY.test(question)) return;
    const names = ART.test(question) ? ['cleveland', 'chicago', 'commons'] : ['commons', 'openverse'];
    const found = await Promise.allSettled(names.map((n) => SOURCES[n](words.join(' '))));
    const lists = found.map((r) => (r.value || []).filter((i) => i && https(i.thumb) && https(i.page) && https(i.full) && !BLOCK.test(i.title) && words.some((w) => i.title.toLowerCase().includes(w.replace(/s$/, '')))));
    const pick = []; for (let k = 0; k < 4; k++) lists.forEach((l) => { if (l[k] && pick.length < 4) pick.push(l[k]); });
    if (!pick.length || !bub.isConnected) return;
    const box = el('section', 'sn-box'), grid = el('div', 'sn-imgs');
    const link = (href, text) => Object.assign(el('a', '', text), { href, target: '_blank', rel: 'noopener noreferrer' });
    pick.forEach((i) => {
      const fig = el('figure'), a = link(i.full, ''), img = el('img'), cap = el('small');
      Object.assign(img, { src: i.thumb, alt: i.title, loading: 'lazy', referrerPolicy: 'no-referrer' }); img.onerror = () => fig.remove();
      a.append(img); cap.append(short(i.title, 60) + ' · ' + i.lic + ' · ', link(i.page, i.from)); fig.append(a, cap); grid.append(fig);
    });
    box.append(el('h3', '', 'Open images to explore'), grid, el('small', '', 'Matched by keyword. Check that each picture fits before citing it.')); bub.append(box);
  }

  /* ---------- watch answers and tool results ---------- */
  function enhance(row) {
    const bub = $('.bub', row); if (!bub || row.dataset.sn || $('.typing', row)) return;
    let me = row.previousElementSibling; while (me && !me.classList.contains('me')) me = me.previousElementSibling;
    if (!me || textOf(bub).length < 220 || $('.bks,.live', bub)) return;
    row.dataset.sn = '1';
    const q = me.textContent.trim(), topic = q.replace(/^\/\S+\s*/, '').replace(/[?.!]+$/, '');
    tutor(bub, topic); conceptMap(bub, topic); reader(bub); images(bub, q);
  }
  function start() {
    brand(); links();
    new MutationObserver((ms) => ms.forEach((m) => { if (m.type === 'characterData') rename(m.target); else m.addedNodes.forEach(rename); })).observe(document.body, { childList: true, subtree: true, characterData: true });
    const avatars = () => document.querySelectorAll('#log svg.av:not(.sn-av)').forEach((s) => { s.classList.add('sn-av'); s.innerHTML = LOGO.replace(/<\/?svg[^>]*>/g, ''); });
    const log = $('#log');
    if (log) {
      let timer;
      new MutationObserver(() => { avatars(); clearTimeout(timer); timer = setTimeout(() => log.querySelectorAll('.row.bot').forEach(enhance), 900); }).observe(log, { childList: true, subtree: true });
      avatars();
      $('#reset')?.addEventListener('click', () => { stop(); document.querySelectorAll('.sn-tutor').forEach((n) => n.remove()); });
    }
    /* other pages: the owl sits above each tool's results */
    document.querySelectorAll('.result,#fbGrid').forEach((r) => new MutationObserver(() => {
      const has = r.textContent.trim().length > 60, prev = r.previousElementSibling, own = prev && prev.classList.contains('sn-tutor');
      if (has && !own) { const c = el('aside', 'sn-tutor'); c.innerHTML = OWL + '<div><b>Your results are ready.</b><br>Check who wrote each source and when before you use it.</div>'; r.before(c); }
      else if (!has && own) prev.remove();
    }).observe(r, { childList: true }));
  }
  addEventListener('pagehide', stop);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
