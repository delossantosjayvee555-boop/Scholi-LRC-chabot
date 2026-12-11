/* ScholiVoice: one read-aloud engine for every page. Works with the browser's built-in speech synthesis: no key, no server,
   nothing is uploaded by Scholi.
   Styles: "natural" (warm, slightly slower, longer pauses at paragraph breaks), "neutral" (steady, even pacing, no emphasis),
   "child" (child-like: higher pitch, a bit slower, a soft female/child voice when the device has one).
   Cross-device notes (each one is a real browser quirk this file works around):
   - Voices load late (Chrome, Android, Safari): we prefetch at load and listen for "voiceschanged"; a click never waits for them,
     because iOS Safari only allows speech started directly inside the tap.
   - Chrome stops long utterances after ~15 s and Android drops very long ones: text is read sentence by sentence (<= 170 chars).
   - Chrome can garbage-collect an utterance before it ends: active utterances are kept in a list.
   - pause()/resume() is unreliable on Android and some desktop engines: pause is implemented as stop-and-continue-from-this-sentence.
   - Some devices ignore pitch: the status line says so, and the child style still lowers the speed and picks a softer voice.
   - Devices with only network voices: used only if the person allows it (privacy: some browsers send the text to their maker);
     otherwise the system default voice is used.
   Tested with fake speech engines (tests/scholi-voice.test.mjs). Not tested on real phones from the build environment: see docs/VOICE-AND-GROQ-4.9.0.md. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ScholiVoice = api;
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';
  const KEY = 'scholi.voice.v1';
  const STYLES = {
    natural: { label: 'Natural voice', rate: 0.96, pitch: 1.0, pause: 150, paragraphPause: 420, expressive: true },
    neutral: { label: 'Neutral voice', rate: 1.0, pitch: 1.0, pause: 120, paragraphPause: 160, expressive: false },
    child: { label: 'Child-like voice', rate: 0.93, pitch: 1.45, pause: 260, paragraphPause: 520, expressive: true },
  };
  const DEFAULTS = { style: 'natural', rate: 1, allowOnline: false, voiceURI: '' };
  const MAX_CHARS = 6000, CHUNK = 170;

  const store = () => { try { return root.localStorage || null; } catch { return null; } };
  function loadSettings() {
    try { const o = JSON.parse(store()?.getItem(KEY) || '{}'); return { ...DEFAULTS, ...(STYLES[o.style] ? { style: o.style } : {}), rate: [0.8, 0.9, 1, 1.15].includes(o.rate) ? o.rate : 1, allowOnline: o.allowOnline === true, voiceURI: typeof o.voiceURI === 'string' ? o.voiceURI.slice(0, 200) : '' }; } catch { return { ...DEFAULTS }; }
  }
  function saveSettings(patch) { const s = { ...loadSettings(), ...patch }; try { store()?.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } return s; }

  /* ---------------------------------------------------------------- text preparation */
  /** Markdown / citation / link clean-up so the device does not read symbols aloud. */
  function cleanForSpeech(text, { dropCitations = true } = {}) {
    let t = String(text ?? '').slice(0, MAX_CHARS * 2);
    t = t.replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/g, ' ').replace(/\b(?:doi:|10\.\d{4,9}\/\S+)/gi, ' ')
      .replace(/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/gm, ' ')
      .replace(/^\s*\|(.+)\|\s*$/gm, (_, row) => row.split('|').map((c) => c.trim()).filter(Boolean).join(', ') + '.')
      .replace(/^#{1,6}\s+(.*)$/gm, '$1.').replace(/^>\s?/gm, '').replace(/^\s*[-*•]\s+/gm, '').replace(/^\s*(\d+)[.)]\s+/gm, '$1. ')
      .replace(/(\*\*|__|\*|_|~~)/g, '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, ', ')
      .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ').replace(/[☐☑✓✔■▶⏸]/g, ' ');
    if (dropCitations) t = t.replace(/\((?:[^()]*?\b(?:19|20)\d{2}[a-z]?(?:[;,][^()]*)?)\)/g, ' ').replace(/\[\d+(?:[,\u2013-]\s*\d+)*\]/g, ' ');
    return t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_CHARS);
  }
  const FIL = /\b(ang|ng|mga|sa|na|ay|ito|iyon|ako|ikaw|siya|kami|tayo|sila|para|dahil|kung|hindi|oo|po|opo|paano|bakit|ano|saan|kailan)\b/gi;
  /** 'fil' for Filipino/Taglish-heavy text, otherwise 'en'. */
  function detectLang(text) { const t = String(text || '').slice(0, 800); const hits = (t.match(FIL) || []).length; const words = (t.match(/\p{L}+/gu) || []).length || 1; return hits / words > 0.14 ? 'fil' : 'en'; }

  /** Split into sentence-sized chunks, remembering where paragraphs end. */
  function chunk(text, max = CHUNK) {
    const out = [];
    for (const para of String(text || '').split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
      const sentences = para.match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)/g) || [para];
      let buf = '';
      const flush = () => { if (buf.trim()) out.push({ text: buf.trim(), end: false }); buf = ''; };
      for (let s of sentences) {
        s = s.trim(); if (!s) continue;
        while (s.length > max) { // very long sentence: break at a comma/space
          let cut = Math.max(s.lastIndexOf(', ', max), s.lastIndexOf('; ', max), s.lastIndexOf(' ', max)); if (cut < max * 0.4) cut = max;
          if (buf) flush(); out.push({ text: s.slice(0, cut + 1).trim(), end: false }); s = s.slice(cut + 1).trim();
        }
        if (buf && (buf + ' ' + s).length > max) flush();
        buf = buf ? buf + ' ' + s : s;
      }
      flush();
      if (out.length) out[out.length - 1].end = true;
    }
    return out;
  }

  /* ---------------------------------------------------------------- voices */
  const FEMALE = /\b(female|zira|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|heera|jenny|aria|emma|ava|michelle|sonia|linda|catherine|joanna|kelsey|natalia|rosa|isabella|ligaya|blessica|libby|salli|kendra|ivy|allison|nicky|kathy|veena|serena|zoe|ellen|laura|amelie|samira)\b/i;
  const CHILD_NAME = /\b(ana|child|kid|kids|junior|young|girl|boy)\b/i;
  const QUALITY = /natural|neural|premium|enhanced|siri|studio|wavenet/i;
  const matchesLang = (v, lang) => { const l = String(v.lang || '').toLowerCase().replace('_', '-'); return lang === 'fil' ? /^(fil|tl)/.test(l) : /^en/.test(l); };
  function scoreVoice(v, { style, lang }) {
    const name = String(v.name || '');
    let s = 0;
    if (QUALITY.test(name)) s += 40;
    if (v.localService) s += 12;
    if (v.default) s += 3;
    if (/google|microsoft|apple|samsung/i.test(name)) s += 4;
    if (lang === 'en') { if (/en[-_](us|gb|ph|au|ca|in)\b/i.test(v.lang || '')) s += 4; if (/en[-_]ph/i.test(v.lang || '')) s += 3; }
    if (style === 'child') { if (CHILD_NAME.test(name)) s += 90; if (FEMALE.test(name)) s += 25; }
    else if (style === 'natural') { if (FEMALE.test(name)) s += 6; }
    return s;
  }
  /** Pick the best voice for a language and style. Returns {voice, online, note}; voice may be null (= use the system default). */
  function chooseVoice(voices, { style = 'natural', lang = 'en', allowOnline = false, voiceURI = '' } = {}) {
    const all = (voices || []).filter((v) => v && v.name);
    const pool = (l) => all.filter((v) => matchesLang(v, l));
    for (const l of lang === 'fil' ? ['fil', 'en'] : ['en']) {
      const found = pool(l);
      const chosenByUser = voiceURI && found.find((v) => v.voiceURI === voiceURI);
      if (chosenByUser && (allowOnline || chosenByUser.localService)) return { voice: chosenByUser, lang: l, online: !chosenByUser.localService, fellBack: l !== lang };
      const usable = found.filter((v) => allowOnline || v.localService);
      if (usable.length) { const best = usable.sort((a, b) => scoreVoice(b, { style, lang: l }) - scoreVoice(a, { style, lang: l }))[0]; return { voice: best, lang: l, online: !best.localService, fellBack: l !== lang }; }
    }
    return { voice: null, lang, online: false, fellBack: false };
  }

  /* ---------------------------------------------------------------- engine */
  const synth = () => root.speechSynthesis || null;
  const hasUtterance = () => typeof root.SpeechSynthesisUtterance === 'function';
  function platform() {
    const ua = String(root.navigator?.userAgent || '');
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (root.navigator?.maxTouchPoints || 0) > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    if (/FBAN|FBAV|Instagram|Line\/|MicroMessenger|; wv\)/i.test(ua)) return 'webview';
    return 'desktop';
  }
  function support() {
    const ok = !!synth() && hasUtterance();
    return { tts: ok, platform: platform(), reason: ok ? '' : 'This browser cannot read aloud. Try Chrome, Edge, Safari or Firefox, or open this page outside the app you are using.' };
  }
  const listeners = new Set();
  function prefetch() { try { const s = synth(); if (!s) return; s.getVoices(); const on = () => listeners.forEach((f) => f()); if (s.addEventListener) s.addEventListener('voiceschanged', on); else s.onvoiceschanged = on; } catch { /* ignore */ } }
  const voicesNow = () => { try { return synth()?.getVoices() || []; } catch { return []; } };
  function onVoices(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  let current = null; // controller of the reading in progress
  const keep = []; // strong references so engines do not drop utterances
  function stop() { if (current) { current.cancelled = true; current = null; } keep.length = 0; try { synth()?.cancel(); } catch { /* ignore */ } }

  /** Start reading. Must be called directly from a click/tap handler. Returns a controller. */
  function speak(text, opts = {}) {
    const sup = support();
    const set = { ...loadSettings(), ...Object.fromEntries(Object.entries(opts).filter(([k, v]) => v !== undefined && ['style', 'rate', 'allowOnline', 'voiceURI'].includes(k))) };
    const style = STYLES[set.style] ? set.style : 'natural';
    const prof = STYLES[style];
    const onstate = typeof opts.onstate === 'function' ? opts.onstate : () => {};
    if (!sup.tts) { onstate('unsupported', sup.reason); return null; }
    const clean = cleanForSpeech(text);
    const lang = opts.lang || detectLang(clean);
    const parts = chunk(clean);
    if (!parts.length) { onstate('error', 'There is nothing to read.'); return null; }
    stop();
    const picked = chooseVoice(voicesNow(), { style, lang, allowOnline: set.allowOnline, voiceURI: set.voiceURI });
    const ctl = { index: 0, cancelled: false, paused: false, style, parts, voice: picked.voice, picked };
    current = ctl;
    const rate = Math.min(2, Math.max(0.5, prof.rate * set.rate));
    let timer = null, startWatch = null, started = false;
    const describe = () => (picked.voice ? picked.voice.name.replace(/^Microsoft |\(.*$/g, '').trim() : 'the device’s default voice') + (picked.fellBack ? ' (no Filipino voice installed, reading in English)' : '');
    const pitchNote = style === 'child' ? ' Some devices ignore pitch; if the voice sounds normal, choose a softer voice in your device’s speech settings.' : '';
    const say = (state, detail) => { try { onstate(state, detail); } catch { /* ignore UI errors */ } };
    const next = () => {
      if (ctl.cancelled || current !== ctl) return;
      if (ctl.paused) return;
      if (ctl.index >= parts.length) { current = null; keep.length = 0; say('finished', 'Finished reading.'); return; }
      const part = parts[ctl.index];
      const u = new root.SpeechSynthesisUtterance(part.text);
      if (picked.voice) { u.voice = picked.voice; u.lang = picked.voice.lang || (lang === 'fil' && !picked.fellBack ? 'fil-PH' : 'en-US'); } else u.lang = lang === 'fil' ? 'fil-PH' : 'en-US';
      u.rate = rate;
      const realChild = picked.voice && CHILD_NAME.test(picked.voice.name);
      let pitch = prof.pitch;
      if (style === 'child' && realChild) pitch = 1.1;
      if (prof.expressive && /\?$/.test(part.text)) pitch = Math.min(2, pitch + 0.06);
      u.pitch = Math.min(2, Math.max(0, pitch));
      u.volume = 1;
      const advance = () => { if (ctl.cancelled || current !== ctl || ctl.paused) return; ctl.index++; const wait = part.end ? prof.paragraphPause : prof.pause; clearTimeout(timer); timer = setTimeout(next, wait); };
      u.onstart = () => { started = true; clearTimeout(startWatch); if (ctl.index === 0 || ctl.resumed) { ctl.resumed = false; say('speaking', 'Reading with ' + describe() + '.' + pitchNote); } };
      u.onend = advance;
      u.onerror = (e) => {
        const kind = e && e.error;
        if (ctl.cancelled || current !== ctl || kind === 'canceled' || kind === 'interrupted') return;
        if (kind === 'not-allowed') { current = null; say('error', 'Your browser blocked the sound. Tap Read aloud again.'); return; }
        if (!started && ctl.index === 0 && picked.voice && !ctl.retried) { ctl.retried = true; picked.voice = null; ctl.voice = null; say('speaking', 'Switching to the device’s default voice…'); next(); return; }
        current = null; say('error', 'This device could not read the text aloud.');
      };
      keep.push(u); if (keep.length > 6) keep.shift();
      try { synth().speak(u); } catch { say('error', 'This device could not read the text aloud.'); return; }
      if (ctl.index === 0 && !started) { clearTimeout(startWatch); startWatch = setTimeout(() => { if (!started && !ctl.cancelled && current === ctl) say('slow', 'If you hear nothing, check the volume and silent mode, or wait a moment: the voice may still be loading.'); }, 4000); }
    };
    say('loading', 'Starting…');
    next(); // synchronous, inside the user's tap
    ctl.pause = () => { if (current !== ctl || ctl.paused) return; ctl.paused = true; clearTimeout(timer); try { synth().cancel(); } catch { /* ignore */ } say('paused', 'Paused.'); };
    ctl.resume = () => { if (current !== ctl || !ctl.paused) return; ctl.paused = false; ctl.resumed = true; started = false; say('speaking', 'Reading…'); next(); };
    ctl.stop = () => { if (current === ctl) { stop(); say('stopped', 'Stopped.'); } };
    return ctl;
  }
  const state = () => ({ speaking: !!current && !current.paused, paused: !!current?.paused });
  function pause() { current?.pause?.(); }
  function resume() { current?.resume?.(); }

  /* ---------------------------------------------------------------- UI */
  const mk = (tag, text, cls) => { const n = root.document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  /** A ready-made control: Read aloud, Pause/Resume, Stop, voice style, speed. getText() supplies the text when pressed. */
  function control({ getText, language = '', level = '', className = 'scholi-study-settings scholi-reader', onchange } = {}) {
    const sup = support();
    const box = mk('div', '', className); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Read aloud');
    const status = mk('span', '', 'small'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    if (!sup.tts) { status.textContent = sup.reason; box.append(status); return box; }
    prefetch();
    const set = loadSettings();
    if (level === 'primary' && !store()?.getItem(KEY)) set.style = 'child';
    const play = mk('button', '🔊 Read aloud', 'chip'); play.type = 'button';
    const pauseBtn = mk('button', '⏸ Pause', 'chip'); pauseBtn.type = 'button'; pauseBtn.hidden = true;
    const stopBtn = mk('button', '■ Stop', 'chip'); stopBtn.type = 'button';
    const styleSel = mk('select'); styleSel.setAttribute('aria-label', 'Reading voice');
    for (const [k, v] of Object.entries(STYLES)) styleSel.add(new root.Option(v.label, k)); styleSel.value = set.style;
    const speedSel = mk('select'); speedSel.setAttribute('aria-label', 'Reading speed');
    for (const [v, l] of [[0.8, 'Slow'], [0.9, 'Relaxed'], [1, 'Normal'], [1.15, 'Fast']]) speedSel.add(new root.Option(l, String(v))); speedSel.value = String(set.rate);
    let ctl = null;
    const show = (state, detail) => { status.textContent = detail || ''; pauseBtn.hidden = !['speaking', 'paused', 'slow'].includes(state); pauseBtn.textContent = state === 'paused' ? '▶ Resume' : '⏸ Pause'; if (['finished', 'stopped', 'error', 'unsupported'].includes(state)) { pauseBtn.hidden = true; ctl = null; } if (onchange) onchange(state); };
    play.addEventListener('click', () => { const text = typeof getText === 'function' ? getText() : ''; ctl = speak(text, { style: styleSel.value, rate: Number(speedSel.value), lang: language === 'filipino' || language === 'taglish' ? 'fil' : undefined, onstate: show }); });
    pauseBtn.addEventListener('click', () => { if (!ctl) return; if (state().paused) ctl.resume(); else ctl.pause(); });
    stopBtn.addEventListener('click', () => { stop(); show('stopped', 'Stopped.'); });
    styleSel.addEventListener('change', () => { saveSettings({ style: styleSel.value }); if (ctl && current === ctl) { const text = typeof getText === 'function' ? getText() : ''; ctl = speak(text, { style: styleSel.value, rate: Number(speedSel.value), onstate: show }); } });
    speedSel.addEventListener('change', () => saveSettings({ rate: Number(speedSel.value) }));
    box.append(play, pauseBtn, stopBtn, styleSel, speedSel, status);
    return box;
  }

  if (root.document && root.addEventListener) { prefetch(); root.addEventListener('pagehide', stop); }
  return { STYLES, loadSettings, saveSettings, cleanForSpeech, detectLang, chunk, scoreVoice, chooseVoice, support, platform, speak, stop, pause, resume, state, control, onVoices };
});
