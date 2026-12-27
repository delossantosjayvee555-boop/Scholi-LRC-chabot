/* Supplementary video learning. The Scholi Video Library (librarian-approved, Grades 1-6, stored metadata) comes first;
   unreviewed YouTube search only runs if the learner asks for it. Videos load in privacy-enhanced mode, and only after the learner presses play. */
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
  /** A grade named in the question: "grade 4", "g4", "baitang 3". 0 when none. */
  const gradeOf = (text) => { const m = /\b(?:grade|gr\.?|baitang|g)\s*-?\s*([1-6])\b/i.exec(String(text || '')); return m ? +m[1] : 0; };
  function match(list, topic, subject) {
    const want = words(topic).filter((w) => !STOP.has(w));
    return (list || []).map((v) => {
      const have = new Set(words([v.title, v.subject, ...(v.keywords || [])].join(' ')));
      return { id: idOf(v.url), title: v.title, subject: v.subject, score: want.filter((w) => have.has(w)).length };
    }).filter((v) => v.id && (!subject || v.subject === subject) && (want.length ? v.score * 2 >= want.length : subject))
      .sort((a, b) => b.score - a.score).slice(0, 8);
  }
  root.ScholiVideos = { idOf, match, topicOf, words, STOP, gradeOf };
  if (!root.document) return;

  const doc = root.document;
  const el = (tag, props, ...kids) => { const n = Object.assign(doc.createElement(tag), props || {}); n.append(...kids); return n; };
  const SUBJECTS = ['English', 'Filipino', 'Mathematics', 'Science', 'Araling Panlipunan', 'Christian Living', 'MAPEH', 'EPP / TLE', 'GMRC / Values', 'Computer', 'STEM / Robotics', 'Stories & Read-Aloud', 'Research', 'Library Skills'];
  const FACULTY = ['Lesson Planning', 'Differentiated Instruction', 'Classroom Management', 'Assessment', 'Inclusive Education', 'Professional Development', 'Teaching Strategies'];
  const PREFS = 'scholi.videos.prefs'; // kept on this device only
  const defaultRole = () => (/teacher|faculty|lesson/i.test(root.location?.pathname || '') ? 'faculty' : 'learner');
  const prefs = () => { let p = {}; try { p = JSON.parse(root.localStorage.getItem(PREFS) || '{}') || {}; } catch {} return { ...p, role: p.role === 'faculty' || p.role === 'learner' ? p.role : defaultRole() }; };
  const savePrefs = (p) => { try { root.localStorage.setItem(PREFS, JSON.stringify(p)); } catch {} };
  let dialog, input, subject, gradeSel, langSel, roleSel, list, status, outside, catalog, run = 0;

  const style = el('style', { textContent: `
.sv-open{position:fixed;left:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:40;border:0;border-radius:999px;padding:10px 16px;background:#0f2a4a;color:#fff;font:600 14px system-ui,sans-serif;box-shadow:0 4px 14px #0004;cursor:pointer}
.sv-inline{margin:8px 0 0;border:1px solid currentColor;border-radius:8px;padding:6px 12px;background:transparent;color:inherit;font:600 13px system-ui,sans-serif;cursor:pointer}
.sv-sug{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 0 10px;font:600 13px system-ui,sans-serif}.sv-sug button{max-width:100%;overflow-wrap:anywhere;white-space:normal}.sv-sug button{border:1px solid #c5cedb;border-radius:999px;padding:5px 12px;background:#f4f7fc;color:#14213d;font:600 12.5px system-ui,sans-serif;cursor:pointer;text-align:left}
.sv-dialog{box-sizing:border-box;width:min(1050px,96vw);max-height:94vh;border:0;border-radius:14px;padding:18px;background:#fff;color:#14213d;font:14px/1.5 system-ui,sans-serif}
.sv-dialog::backdrop{background:#0009}
.sv-dialog form{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.sv-dialog input{flex:1 1 220px}
.sv-dialog input,.sv-dialog select,.sv-dialog button{font:inherit;padding:8px 12px;border:1px solid #c5cedb;border-radius:8px;background:#fff;color:#14213d}
.sv-dialog h2{margin:0;font-size:19px}.sv-dialog h3{font-size:15px;margin:14px 0 4px}
.sv-card{display:grid;grid-template-columns:minmax(220px,42%) minmax(0,1fr);gap:12px;margin:12px 0;padding:10px;border:1px solid #dde3f0;border-radius:12px}
.sv-media{position:relative;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#0f2a4a}
.sv-media button{all:unset;display:block;width:100%;height:100%;cursor:pointer}.sv-media button:focus-visible{outline:3px solid #f2b705}
.sv-media img,.sv-media iframe{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border:0}
.sv-play{position:absolute;inset:0;display:grid;place-items:center}.sv-play i{width:46px;height:46px;border-radius:50%;background:#000a;color:#fff;display:grid;place-items:center;font-style:normal;font-size:20px}
.sv-dur{position:absolute;right:6px;bottom:6px;background:#000c;color:#fff;border-radius:4px;padding:1px 6px;font:600 12px system-ui,sans-serif}
.sv-card h4{margin:0 0 2px;font-size:15px}.sv-meta{font-size:12.5px;color:#4a5878}
.sv-tags{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}.sv-tags span{background:#eef2fb;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:600;color:#0b2a5b}.sv-tags .ok{background:#e3f6ea;color:#116a3a}.sv-tags .up{background:#fff3cd;color:#7a5600}
.sv-about{margin:4px 0;font-size:13px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sv-note{font-size:12.5px;font-style:italic;margin:2px 0}
.sv-small{font-size:12px;color:#4a5878}
@media(max-width:680px){.sv-card{grid-template-columns:minmax(0,1fr)}.sv-dialog{padding:10px}.sv-dialog input,.sv-dialog select{min-width:0;max-width:100%}}
.sv-card.sv-playing,.sv-dialog .sv-card:only-child{grid-template-columns:minmax(0,1fr)}
.sv-viewer{min-width:0;align-self:start}
.sv-media{width:100%}
.sv-viewer .sv-size{display:block;margin:6px auto 0;min-height:44px;padding:8px 16px;border:0;border-radius:9px;color:white;background:#103665;font:600 14px system-ui;cursor:pointer}
.sv-viewer .sv-size:focus-visible{outline:3px solid #f2b705;outline-offset:2px}
.sv-viewer.sv-wide{position:fixed;inset:0;z-index:2147483647;background:#060d18;display:grid;align-content:center;justify-items:center;align-self:stretch;padding:8px;box-sizing:border-box}
.sv-wide .sv-media{width:min(100%,calc((100vh - 76px)*16/9));width:min(100%,calc((100dvh - 76px)*16/9))}
.sv-wide .sv-size{background:white;color:#103665}
body:has(.sv-wide),.sv-dialog:has(.sv-wide){overflow:hidden}
@media(prefers-reduced-motion:no-preference){.sv-play i{transition:transform .15s}.sv-media button:hover .sv-play i{transform:scale(1.1)}}` });

  const tag = (text, cls) => el('span', { textContent: text, className: cls || '' });
  const ytLink = (v) => el('a', { href: v.watch, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open on YouTube' });

  /** One library video. The thumbnail is a button; the player is only created when it is pressed. */
  function card(v) {
    const media = el('div', { className: 'sv-media' });
    const pick = el('button', { type: 'button', ariaLabel: `Play: ${v.title}` },
      el('img', { src: v.thumb, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }),
      el('span', { className: 'sv-play' }, el('i', { textContent: '\u25B6', ariaHidden: 'true' })));
    if (v.durationText) pick.append(el('span', { className: 'sv-dur', textContent: v.durationText }));
    const size = el('button', { type: 'button', className: 'sv-size', textContent: 'Expand video' });
    const viewer = el('div', { className: 'sv-viewer' }, media, size);
    // Resize in place so the YouTube frame and playback position survive both changes.
    const resize = wide => {
      viewer.classList.toggle('sv-wide', wide);
      size.textContent = wide ? 'Return to page' : 'Expand video';
      size.setAttribute('aria-expanded', String(wide));
      size.focus({ preventScroll: true });
      if (!wide) viewer.scrollIntoView({ block: 'center' });
    };
    size.setAttribute('aria-expanded', 'false');
    size.onclick = () => resize(!viewer.classList.contains('sv-wide'));
    viewer.onkeydown = event => {
      if (!viewer.classList.contains('sv-wide')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        resize(false);
      } else if (event.key === 'Tab') {
        event.preventDefault();
        (event.target === size ? media.firstElementChild : size).focus();
      }
    };
    pick.onclick = () => {
      container.classList.add('sv-playing');
      media.replaceChildren(el('iframe', { src: v.embed, title: v.title, allow: 'encrypted-media; picture-in-picture; fullscreen', allowFullscreen: true, referrerPolicy: 'strict-origin-when-cross-origin' }));
      media.firstElementChild.focus({ preventScroll: true });
      if (!viewer.classList.contains('sv-wide')) viewer.scrollIntoView({ block: 'nearest' });
    };
    media.append(pick);
    const tags = el('div', { className: 'sv-tags' }, tag(v.grades), v.subject ? tag(v.subject) : '', v.kind && v.kind !== 'lesson' ? tag(v.kind) : '', tag({ en: 'English', fil: 'Filipino', both: 'English + Filipino' }[v.lang] || 'English'));
    for (const t of v.tags || []) tags.append(tag(t));
    if (v.audience === 'faculty') tags.append(tag('For teachers'));
    if (v.stretch) tags.append(tag('A bit advanced for your grade', 'up'));
    const body = el('div', {}, el('h4', { textContent: v.title }),
      el('div', { className: 'sv-meta' }, v.channel || 'YouTube', ' \u00B7 ', v.durationText || 'length not checked'),
      tags,
      v.about ? el('p', { className: 'sv-about', textContent: v.about }) : '',
      v.objectives && v.objectives.length ? el('div', { className: 'sv-small' }, el('strong', { textContent: 'Learning objectives' }), el('ul', { style: 'margin:2px 0 4px;padding-left:18px' }, ...v.objectives.map((o) => el('li', { textContent: o })))) : '',
      v.curriculum ? el('div', { className: 'sv-small', textContent: 'Curriculum: ' + v.curriculum }) : '',
      v.note ? el('p', { className: 'sv-note', textContent: 'Librarian\u2019s note: ' + v.note }) : '',
      el('div', { className: 'sv-small' }, v.trusted ? tag('Verified channel', 'ok') : tag('Approved by your librarian', 'ok'), ' ', ytLink(v)));
    const container = el('div', { className: 'sv-card' }, viewer, body);
    return container;
  }
  const showCards = (title, items) => { if (items.length) list.append(el('h3', { textContent: title }), ...items.map(card)); };

  async function fromLibrary(topic) {
    const q = new URLSearchParams({ q: topic, limit: '8' });
    if (gradeSel.value) q.set('grade', gradeSel.value);
    if (subject.value) q.set('subject', subject.value);
    if (langSel.value) q.set('lang', langSel.value);
    q.set('role', roleSel.value);
    const r = await fetch('/api/videolib/recommend?' + q, {signal:AbortSignal.timeout(6000)}).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    return r && !r.unavailable && Array.isArray(r.items) ? r : null;
  }

  async function search() {
    const topic = input.value.trim(), mine = ++run;
    savePrefs({ grade: gradeSel.value, lang: langSel.value, role: roleSel.value });
    list.replaceChildren(); outside.replaceChildren(); status.textContent = 'Looking in the library\u2026';
    if (topic.length < 3 && !subject.value) { status.textContent = 'Type a topic or choose a subject.'; return; }
    let items = [];
    const lib = await fromLibrary(topic);
    if (mine !== run) return;
    if (lib) items = lib.items;
    else { // the library service is unreachable: fall back to the static list the librarian publishes
      const snapshot = catalog || await fetch('/videos.json', {signal:AbortSignal.timeout(6000)})
        .then(r=>r.ok?r.json():null).then(j=>j?.videos).catch(()=>null);
      if (mine !== run) return;
      if (!Array.isArray(snapshot)) { status.textContent = 'The video library is unavailable. Please try again.'; return; }
      catalog = snapshot;
      items = match(catalog, topic, subject.value).map((v) => ({ id: v.id, title: v.title, channel: '', subject: v.subject, grades: '', embed: `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1&playsinline=1`, thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, watch: `https://www.youtube.com/watch?v=${v.id}` }));
    }
    status.textContent = '';
    showCards('From the Scholi Video Library', items);
    if (!items.length) status.textContent = 'The library has no approved video for this yet. Ask your librarian to add one, or look beyond the library below.';
    const more = el('button', { type: 'button', textContent: 'Look beyond the library (not reviewed by the librarian)' });
    more.onclick = async () => {
      more.disabled = true; status.textContent = 'Searching YouTube with SafeSearch\u2026';
      const found = await fetch('/api/videos?q=' + encodeURIComponent([subject.value, topic].filter(Boolean).join(' '))).then((r) => r.json()).catch(() => ({}));
      if (mine !== run) return;
      const seen = new Set(items.map((v) => v.id)), extra = (found.items || []).filter((v) => !seen.has(v.id)).map((v) => ({ ...v, grades: '', thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, embed: `https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1&playsinline=1`, watch: `https://www.youtube.com/watch?v=${v.id}` }));
      status.textContent = extra.length ? '' : found.configured === false ? 'Live YouTube search is not configured. Ask your librarian to enable it.' : found.unavailable ? 'YouTube search is temporarily unavailable. Please try again later.' : 'Nothing suitable found outside the library.';
      if (extra.length) { list.append(el('h3', { textContent: 'From YouTube, not yet reviewed by the library' }), el('p', { className: 'sv-small', textContent: 'Ask a teacher or parent before relying on these.' }), ...extra.map(card)); }
      if (extra.length) more.remove(); else more.disabled = false;
    };
    outside.append(more);
  }

  const link = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener noreferrer' });
  function build() {
    const p = prefs();
    input = el('input', { maxLength: 120, placeholder: 'Topic, for example: water cycle', ariaLabel: 'Video topic' });
    gradeSel = el('select', { ariaLabel: 'Grade' }, el('option', { value: '', textContent: 'Any grade' }), ...[1, 2, 3, 4, 5, 6].map((g) => el('option', { value: String(g), textContent: 'Grade ' + g })));
    subject = el('select', { ariaLabel: 'Subject' }, el('option', { value: '', textContent: 'All subjects' }), ...SUBJECTS.map((s) => el('option', { value: s, textContent: s })));
    langSel = el('select', { ariaLabel: 'Language' }, el('option', { value: '', textContent: 'Any language' }), el('option', { value: 'en', textContent: 'English' }), el('option', { value: 'fil', textContent: 'Filipino' }));
    roleSel = el('select', { ariaLabel: 'I am a' }, el('option', { value: 'learner', textContent: 'Learner' }), el('option', { value: 'faculty', textContent: 'Teacher / faculty' }));
    const fillSubjects = () => { const keep = subject.value; subject.replaceChildren(el('option', { value: '', textContent: 'All subjects' }), ...(roleSel.value === 'faculty' ? [...FACULTY, ...SUBJECTS] : SUBJECTS).map((s) => el('option', { value: s, textContent: s }))); subject.value = keep; };
    roleSel.value = p.role; fillSubjects(); roleSel.onchange = fillSubjects;
    gradeSel.value = p.grade || ''; langSel.value = p.lang || '';
    const close = el('button', { type: 'button', textContent: 'Close' });
    const form = el('form', {}, input, roleSel, gradeSel, subject, langSel, el('button', { type: 'submit', textContent: 'Find videos' }), close);
    status = el('p', { role: 'status' }); list = el('div'); outside = el('p');
    dialog = el('dialog', { className: 'sv-dialog' }, el('h2', { textContent: 'Watch and learn' }),
      el('p', {}, 'Videos chosen by your librarian to support your reading. Check facts against your cited sources. ', link('/video-library.html', 'Browse the whole library')), form, status, list, outside,
      el('small', {}, 'Videos play in privacy-enhanced mode and only start when you press play. Thumbnails and videos come from YouTube; by watching you agree to the ', link('https://www.youtube.com/t/terms', 'YouTube Terms of Service'), ' and ', link('https://policies.google.com/privacy', 'Google Privacy Policy'), '. Your grade and language choice stay on this device.'));
    form.onsubmit = (e) => { e.preventDefault(); search(); };
    close.onclick = () => dialog.close();
    dialog.addEventListener('close', () => { run++; list.replaceChildren(); }); // stops playback
    doc.body.append(dialog);
  }
  const videoQuery = text => {
    const topic = topicOf(text);
    return topic && /\b(how to|paano)\b/i.test(text) ? 'how to ' + topic : topic;
  };
  function open(topic, role, selected) {
    if (!dialog) build();
    const p = prefs();
    roleSel.value = role || p.role;
    roleSel.onchange();
    subject.value = '';
    langSel.value = p.lang || '';
    gradeSel.value = p.grade || '';
    input.value = videoQuery(topic).slice(0, 120);
    const g = gradeOf(topic); if (g) gradeSel.value = String(g); // "grade 4" in the question wins over the saved choice
    list.replaceChildren(); outside.replaceChildren(); status.textContent = '';
    dialog.showModal();
    if (selected) list.append(card(selected));
    else if (input.value) search(); // the person asked for a video, so look for it right away
  }
  root.ScholiVideos.open = open;
  root.ScholiVideos.card = card;
  root.ScholiVideos.prefs = prefs;

  /** Compact suggestions under a chat answer. Stored metadata only: no YouTube request until the learner presses play. */
  // Only share requests in flight. A failed or empty search should never stick for the session.
  const pending = new Map();
  async function lookup(q) {
    const url = '/api/videolib/recommend?' + q;
    if (!pending.has(url)) pending.set(url, fetch(url, {signal:AbortSignal.timeout(6000)})
      .then(r => r.ok ? r.json() : null)
      .then(data => !data?.unavailable && Array.isArray(data?.items) ? data.items : null)
      .catch(() => null)
      .finally(() => pending.delete(url)));
    return pending.get(url);
  }
  async function suggest(row, topic, anchor, role) {
    const key = videoQuery(topic).toLowerCase(); if (!key) return;
    const p = prefs(), g = gradeOf(topic) || +p.grade || 0;
    const q = new URLSearchParams({ q: key, limit: '2' });
    if (g) q.set('grade', String(g)); if (p.lang) q.set('lang', p.lang); q.set('role', role);
    const items = await lookup(q);
    if (!anchor.isConnected || !row.isConnected) return;
    const box = el('div', { className: 'sv-sug', role: 'group', ariaLabel: 'Suggested videos' });
    if (!items) {
      const retry = el('button', {type: 'button', textContent: 'Retry video suggestions'});
      retry.onclick = () => { box.remove(); suggest(row, topic, anchor, role); };
      box.append(retry);
    } else if (!items.length && p.lang) {
      const language = p.lang === 'fil' ? 'Filipino' : 'English';
      const all = el('button', {type: 'button', textContent: 'Check other languages'});
      all.onclick = () => {
        q.delete('lang');
        all.disabled = true;
        lookup(q).then(matches => {
          if (!matches) { all.disabled = false; all.textContent = 'Retry other languages'; return; }
          box.replaceChildren();
          if (matches.length) show(matches);
          else box.textContent = 'No matching library videos yet.';
        });
      };
      box.append('No matching videos in ' + language + '.', all);
    } else if (items.length) show(items);
    else return;
    // Keep matches above long answers and their copy, export and related-question controls.
    anchor.parentElement.prepend(box);
    // A mobile layout change can leave the start of the newest answer at the bottom edge.
    // Reveal the controls only if that answer is already in view. Never jump from older messages.
    const log = row.closest('#log');
    if (log && log.lastElementChild === row) {
      const bounds = log.getBoundingClientRect(), rect = box.getBoundingClientRect();
      if (rect.top >= bounds.top && rect.top < bounds.bottom && rect.bottom > bounds.bottom) {
        log.scrollTop += Math.min(rect.top - bounds.top, rect.bottom - bounds.bottom + 12);
      }
    }
    function show(items) {
      box.append('Recommended videos');
      for (const v of items) {
        const b = el('button', { type: 'button', textContent: `\u25B6 ${v.title}${v.durationText ? ' \u00B7 ' + v.durationText : ''} \u00B7 ${v.grades}` });
        b.title = v.channel; b.onclick = () => open(topic, role, v);
        box.append(b);
      }
    }
  }

  // Called only for a completed answer. Never infer questions from arbitrary chat DOM.
  root.ScholiVideos.attach = (row, text, { intent, audience, context } = {}) => {
    const bubble = row.querySelector('.bub');
    if (!bubble || bubble.querySelector('.sv-inline')) return;
    if (['catalog','library_info','greeting','conversation','safety'].includes(intent)) return;
    if (/@|https?:|\d{6}|\b(?:password|my name|my address|phone number|student id)\b/i.test(text)) return;
    const role = audience === 'teacher' ? 'faculty' : audience ? 'learner' : prefs().role;
    let topic = text;
    if (context || !topicOf(text) || /^(?:explain more|give (?:me )?(?:an? )?example|simpler|show (?:me )?a video)[.!? ]*$/i.test(text)) {
      let prev = row.previousElementSibling;
      while (prev && !prev.dataset.videoTopic) prev = prev.previousElementSibling;
      topic = prev?.dataset.videoTopic || '';
    }
    if (!topicOf(topic)) return;
    row.dataset.videoTopic = topic;
    const button = el('button', { type: 'button', className: 'sv-inline', textContent: 'Watch videos on this' });
    button.onclick = () => open(topic, role);
    bubble.append(button);
    suggest(row, topic, button, role);
  };

  function start() {
    doc.head.append(style);
    // Every tool: a launcher. Private text (writing, documents) is never prefilled.
    const launch = el('button', { type: 'button', className: 'sv-open', textContent: 'Videos' });
    launch.onclick = () => open((doc.getElementById('topic') || doc.getElementById('question'))?.value);
    doc.body.append(launch);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
