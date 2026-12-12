/* Supplementary video learning: librarian-approved videos first, then optional YouTube search. Nothing is sent until the learner asks. */
(function (root) {
  'use strict';
  const idOf = (url) => {
    try {
      const u = new URL(url), h = u.hostname.replace(/^(www|m)\./, '');
      const id = h === 'youtu.be' ? u.pathname.slice(1) : h === 'youtube.com' ? (u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/) || [])[1]) : '';
      return /^[\w-]{11}$/.test(id || '') ? id : '';
    } catch { return ''; }
  };
  const words = (s) => (String(s || '').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) || []).map((w) => (w.length > 4 ? w.replace(/(?<![su])s$/, '') : w));
  const STOP = new Set(words('a an the and or of in on to is it for what how why who when where are was were do does did about explain define describe discuss give tell me us please with from this that these those can could would you your my some any more example examples simple terms meaning video videos lesson grade ano ang ng sa mga ay si ni na po ba paano bakit sino kailan saan ipaliwanag'));
  /** The subject of a question, without the asking words. Empty for follow-ups such as "explain more". */
  const topicOf = (question) => (String(question || '').match(/[\p{L}\p{N}'-]+/gu) || []).filter((w) => words(w).some((x) => !STOP.has(x))).slice(0, 10).join(' ');
  function match(list, topic, subject) {
    const want = words(topic).filter((w) => !STOP.has(w));
    return (list || []).map((v) => {
      const have = new Set(words([v.title, v.subject, ...(v.keywords || [])].join(' ')));
      return { id: idOf(v.url), title: v.title, subject: v.subject, score: want.filter((w) => have.has(w)).length };
    }).filter((v) => v.id && (!subject || v.subject === subject) && (want.length ? v.score * 2 >= want.length : subject))
      .sort((a, b) => b.score - a.score).slice(0, 8);
  }
  root.ScholiVideos = { idOf, match, topicOf };
  if (!root.document) return;

  const doc = root.document;
  const el = (tag, props, ...kids) => { const n = Object.assign(doc.createElement(tag), props || {}); n.append(...kids); return n; };
  const SUBJECTS = ['English', 'Filipino', 'Mathematics', 'Science', 'Araling Panlipunan', 'Christian Living', 'MAPEH', 'EPP / TLE', 'GMRC / Values', 'Computer', 'Research', 'Library Skills'];
  let dialog, input, subject, list, status, outside, catalog;

  const style = el('style', { textContent: `
.sv-open{position:fixed;left:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:40;border:0;border-radius:999px;padding:10px 16px;background:#0f2a4a;color:#fff;font:600 14px system-ui,sans-serif;box-shadow:0 4px 14px #0004;cursor:pointer}
.sv-inline{margin:8px 0 0;border:1px solid currentColor;border-radius:8px;padding:6px 12px;background:transparent;color:inherit;font:600 13px system-ui,sans-serif;cursor:pointer}
.sv-dialog{width:min(680px,94vw);max-height:88vh;border:0;border-radius:14px;padding:18px;background:#fff;color:#14213d;font:14px/1.5 system-ui,sans-serif}
.sv-dialog::backdrop{background:#0009}
.sv-dialog form{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.sv-dialog input{flex:1 1 220px}
.sv-dialog input,.sv-dialog select,.sv-dialog button{font:inherit;padding:8px 12px;border:1px solid #c5cedb;border-radius:8px;background:#fff;color:#14213d}
.sv-dialog h2{margin:0;font-size:19px}.sv-dialog h3{font-size:15px;margin:14px 0 4px}
.sv-item{margin:10px 0}.sv-item button{display:flex;gap:12px;align-items:center;width:100%;text-align:left;cursor:pointer}
.sv-item img{width:112px;aspect-ratio:16/9;object-fit:cover;border-radius:6px}
.sv-item iframe{width:100%;aspect-ratio:16/9;border:0;border-radius:10px}` });

  function card(v, best) {
    const box = el('div', { className: 'sv-item' });
    const pick = el('button', { type: 'button' },
      el('img', { src: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, alt: '', loading: 'lazy' }),
      el('span', {}, el('strong', { textContent: v.title }), el('br'), el('small', { textContent: v.channel || v.subject || '' })));
    const play = (auto) => box.replaceChildren(
      el('iframe', { src: `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&autoplay=${auto}`, title: v.title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin' }),
      el('a', { href: `https://www.youtube.com/watch?v=${v.id}`, target: '_blank', rel: 'noopener noreferrer', textContent: v.title + ' (open on YouTube)' }));
    pick.onclick = () => play(1);
    if (best) play(0); else box.append(pick); // the closest match is ready to play, without autoplay
    return box;
  }
  const section = (title, items) => { if (!items.length) return; const first = !list.firstChild; list.append(el('h3', { textContent: title }), ...items.map((v, i) => card(v, first && i === 0))); };

  async function search() {
    const topic = input.value.trim();
    list.replaceChildren(); outside.replaceChildren(); status.textContent = 'Looking for videos…';
    catalog ||= await fetch('/videos.json').then((r) => r.json()).then((j) => j.videos).catch(() => null);
    const approved = match(catalog, topic, subject.value);
    section('Approved by your librarian', approved);
    const q = [subject.value, topic].filter(Boolean).join(' ');
    if (q.length < 3) { status.textContent = 'Type a topic or choose a subject.'; return; }
    const found = await fetch('/api/videos?q=' + encodeURIComponent(q)).then((r) => r.json()).catch(() => ({}));
    const seen = new Set(approved.map((v) => v.id)), more = (found.items || []).filter((v) => !seen.has(v.id));
    section('From YouTube, not yet reviewed by the library', more);
    status.textContent = approved.length || more.length ? '' : 'No videos to show here for this topic yet.';
    outside.append(el('a', { href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q + ' lesson'), target: '_blank', rel: 'noopener noreferrer', textContent: 'Search this topic on YouTube' }));
  }

  const link = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener noreferrer' });
  function build() {
    input = el('input', { maxLength: 120, placeholder: 'Topic, for example: water cycle', ariaLabel: 'Video topic' });
    subject = el('select', { ariaLabel: 'Subject' }, el('option', { value: '', textContent: 'All subjects' }), ...SUBJECTS.map((s) => el('option', { value: s, textContent: s })));
    const close = el('button', { type: 'button', textContent: 'Close' });
    const form = el('form', {}, input, subject, el('button', { type: 'submit', textContent: 'Find videos' }), close);
    status = el('p', { role: 'status' }); list = el('div'); outside = el('p');
    dialog = el('dialog', { className: 'sv-dialog' }, el('h2', { textContent: 'Watch and learn' }), el('p', { textContent: 'Videos support your reading. Check facts against your cited sources.' }), form, status, list, outside,
      el('small', {}, 'Videos come from YouTube. By using them you agree to the ', link('https://www.youtube.com/t/terms', 'YouTube Terms of Service'), ' and ', link('https://policies.google.com/privacy', 'Google Privacy Policy'), '.'));
    form.onsubmit = (e) => { e.preventDefault(); search(); };
    close.onclick = () => dialog.close();
    dialog.addEventListener('close', () => list.replaceChildren()); // stops playback
    doc.body.append(dialog);
  }
  function open(topic) {
    if (!dialog) build();
    input.value = topicOf(topic).slice(0, 120);
    list.replaceChildren(); outside.replaceChildren(); status.textContent = '';
    dialog.showModal();
    if (input.value) search(); // the person asked for a video, so look for it right away
  }
  root.ScholiVideos.open = open;

  function start() {
    doc.head.append(style);
    const log = doc.getElementById('log');
    if (log) { // chat: one button under each answer, prefilled with the question it answers
      const decorate = () => log.querySelectorAll('.row.bot:not([data-sv])').forEach((row) => {
        let prev = row.previousElementSibling;
        while (prev && !prev.classList.contains('user')) prev = prev.previousElementSibling;
        if (!prev) return; // greeting
        row.dataset.sv = '1';
        const b = el('button', { type: 'button', className: 'sv-inline', textContent: 'Watch videos on this' });
        let ask = prev; // a follow-up like "explain more" takes its topic from the earlier question
        while (ask && !(ask.classList.contains('user') && topicOf(ask.textContent))) ask = ask.previousElementSibling;
        const topic = ask ? ask.textContent : '';
        b.onclick = () => open(topic);
        (row.querySelector('.bubble') || row).after(b);
      });
      new MutationObserver(decorate).observe(log, { childList: true });
      decorate();
    }
    // Every tool: a launcher. Private text (writing, documents) is never prefilled.
    const launch = el('button', { type: 'button', className: 'sv-open', textContent: 'Videos' });
    launch.onclick = () => open((doc.getElementById('topic') || doc.getElementById('question'))?.value);
    doc.body.append(launch);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
