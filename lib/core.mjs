// Translation provider chain, reading-state store and text utilities. No DOM access except where noted,
// so everything here runs under node:test.

export const LANGS = [['en','English'],['tl','Filipino (Tagalog)'],['es','Spanish'],['ja','Japanese'],['ko','Korean'],['zh','Chinese (Simplified)'],['fr','French'],['de','German'],['id','Indonesian'],['vi','Vietnamese'],['th','Thai'],['hi','Hindi'],['ar','Arabic']];
export const OCR_LANG = { en:'eng', ja:'jpn', ko:'kor', zh:'chi_sim', es:'spa', fr:'fra', de:'deu', tl:'tgl', id:'ind', vi:'vie', th:'tha', hi:'hin', ar:'ara' };

/** Script-based language guess: good enough to pick a source language for a snippet. */
export function detectLang(text, fallback = 'en') {
  const t = String(text || '');
  const n = re => (t.match(re) || []).length;
  if (n(/[가-힯]/g) >= 2) return 'ko';
  if (n(/[぀-ヿ]/g) >= 2) return 'ja';
  if (n(/[一-鿿]/g) >= 2) return 'zh';
  if (n(/[฀-๿]/g) >= 2) return 'th';
  if (n(/[؀-ۿ]/g) >= 2) return 'ar';
  if (n(/[ऀ-ॿ]/g) >= 2) return 'hi';
  return fallback;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const withTimeout = (p, ms, name) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(name + ' timed out')), ms); })]).finally(() => clearTimeout(t)); };

/**
 * createTranslator({target, order, endpoint, fetchFn, chrome})
 * order: any of 'chrome' (on-device Translator API), 'server' (/api/read/translate), 'mymemory' (public fallback).
 * translate(texts, {source}) -> {texts, provider}. Results are cached per (source,target,text).
 */
export function createTranslator({ target = 'en', order = ['chrome', 'server', 'mymemory'], endpoint = '/api/read/translate', fetchFn = globalThis.fetch?.bind(globalThis), chrome = globalThis.Translator, timeoutMs = 20000 } = {}) {
  const cache = new Map(), instances = new Map(); let lastProvider = null; const dead = new Set();
  const key = (s, t, x) => s + '>' + t + ':' + x;
  const providers = {
    async chrome(texts, source) {
      if (!chrome) throw new Error('on-device translator unavailable');
      const k = source + '>' + target;
      let tr = instances.get(k);
      if (!tr) {
        const av = await chrome.availability({ sourceLanguage: source, targetLanguage: target });
        if (av === 'unavailable') throw new Error('language pair unavailable on-device');
        // Only use the on-device translator once its language model is already installed. Never block reading on a model download.
        if (av !== 'available') throw new Error('on-device model needs a download, so using another provider');
        tr = await chrome.create({ sourceLanguage: source, targetLanguage: target }); instances.set(k, tr);
      }
      const out = []; for (const t of texts) out.push(await tr.translate(t)); return out;
    },
    async server(texts, source) {
      if (!fetchFn) throw new Error('no fetch');
      const r = await fetchFn(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texts, source, target }) });
      if (!r.ok) throw new Error('server translator HTTP ' + r.status);
      const j = await r.json();
      if (!Array.isArray(j.translations) || j.translations.length !== texts.length) throw new Error('bad server response');
      return j.translations.map(String);
    },
    async mymemory(texts, source) {
      if (!fetchFn) throw new Error('no fetch');
      const out = [];
      for (const t of texts) {
        const parts = t.match(/[\s\S]{1,450}(?:\s|$)/g) || [t]; let acc = '';
        for (const p of parts) {
          const r = await fetchFn('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(p) + '&langpair=' + source + '|' + target);
          if (!r.ok) throw new Error('MyMemory HTTP ' + r.status);
          const j = await r.json(); if (j.responseStatus && +j.responseStatus !== 200) throw new Error('MyMemory: ' + (j.responseDetails || j.responseStatus));
          acc += j.responseData?.translatedText ?? p;
        }
        out.push(acc);
      }
      return out;
    }
  };
  async function translate(texts, { source = 'auto' } = {}) {
    const src = source === 'auto' ? detectLang(texts.join(' ')) : source;
    if (src === target) return { texts: texts.slice(), provider: 'none', source: src };
    const res = new Array(texts.length), todo = [];
    texts.forEach((t, i) => { const c = cache.get(key(src, target, t)); if (c !== undefined) res[i] = c; else if (!t.trim()) res[i] = t; else todo.push(i); });
    if (todo.length) {
      let err;
      for (const p of order) {
        if (dead.has(p)) continue;
        try { const got = await withTimeout(providers[p](todo.map(i => texts[i]), src), p === 'chrome' ? Math.min(timeoutMs, 4000) : timeoutMs, p); todo.forEach((i, j) => { res[i] = got[j]; cache.set(key(src, target, texts[i]), got[j]); }); lastProvider = p; err = null; break; }
        catch (e) { err = e; if (/HTTP (404|405|501)|unavailable|no fetch|needs a download|timed out/.test(e.message) && (p === 'chrome' || !/timed out/.test(e.message))) dead.add(p); }
      }
      if (err) throw new Error('Translation unavailable: ' + err.message);
    }
    return { texts: res, provider: lastProvider, source: src };
  }
  return { translate, get provider() { return lastProvider; }, get target() { return target; }, cacheSize: () => cache.size };
}

// ---------- reading state store -------------------------------------------------------------
const DEFAULTS = { theme: 'auto', brightness: 100, warmth: 0, mode: 'page', dir: 'ltr', fit: 'height', transition: 'slide', fontSize: 19, lineHeight: 1.7, font: 'serif', width: 680, textLayout: 'pages',
  autoTranslate: true, target: 'en', transView: 'translated', school: true, order: ['chrome', 'server', 'mymemory'], strip: 900 };
export function createStore(storage, onError = () => {}) {
  const mem = new Map();
  const get = k => { try { const v = storage?.getItem(k); if (v != null) return JSON.parse(v); } catch (e) { onError(e); } return mem.has(k) ? mem.get(k) : undefined; };
  const set = (k, v) => { mem.set(k, v); try { storage?.setItem(k, JSON.stringify(v)); } catch (e) { onError(e); } };
  const P = 'scholi-read:v1:';
  const api = {
    prefs: () => ({ ...DEFAULTS, ...(get(P + 'prefs') || {}) }),
    setPrefs(p) { set(P + 'prefs', { ...api.prefs(), ...p }); },
    progress: id => (get(P + 'progress') || {})[id] || null,
    allProgress: () => Object.entries(get(P + 'progress') || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.at - a.at),
    saveProgress(id, p) { const all = get(P + 'progress') || {}; all[id] = { chapter: p.chapter | 0, page: p.page | 0, ratio: Math.min(1, Math.max(0, +p.ratio || 0)), mode: p.mode || null, title: String(p.title || '').slice(0, 300), cover: p.cover || '', at: Date.now() }; set(P + 'progress', all); },
    clearProgress(id) { const all = get(P + 'progress') || {}; delete all[id]; set(P + 'progress', all); },
    bookmarks: id => (get(P + 'bookmarks') || []).filter(b => !id || b.work === id),
    addBookmark(b) { const all = get(P + 'bookmarks') || []; const bm = { id: Math.random().toString(36).slice(2, 10), work: b.work, chapter: b.chapter | 0, page: b.page | 0, ratio: +b.ratio || 0, note: String(b.note || '').slice(0, 500), label: String(b.label || '').slice(0, 200), at: Date.now() }; all.push(bm); set(P + 'bookmarks', all); return bm; },
    removeBookmark(bid) { set(P + 'bookmarks', (get(P + 'bookmarks') || []).filter(b => b.id !== bid)); },
    shelf: () => get(P + 'shelf') || {},
    setShelf(work, shelf, meta) { const s = get(P + 'shelf') || {}; if (!shelf) delete s[work.id || work]; else s[work.id] = { shelf, at: Date.now(), work: meta || work }; set(P + 'shelf', s); },
    track: id => (get(P + 'track') || {})[id] || null,
    allTracks: () => Object.entries(get(P + 'track') || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.at - a.at),
    setTrack(id, t) { const all = get(P + 'track') || {}; if (!t) delete all[id]; else all[id] = { status: ['plan', 'reading', 'completed', 'hold'].includes(t.status) ? t.status : 'reading', chapter: Math.max(0, Math.min(99999, +t.chapter | 0)), at: Date.now() }; set(P + 'track', all); },
    works: () => get(P + 'works') || {},
    rememberWork(w) { const all = get(P + 'works') || {}; all[w.id] = w; const keys = Object.keys(all); if (keys.length > 300) delete all[keys[0]]; set(P + 'works', all); },
    export: () => JSON.stringify({ app: 'scholi-read', v: 1, at: new Date().toISOString(), prefs: api.prefs(), progress: get(P + 'progress') || {}, bookmarks: get(P + 'bookmarks') || [], shelf: get(P + 'shelf') || {}, track: get(P + 'track') || {} }, null, 2),
    import(json) {
      let d; try { d = JSON.parse(json); } catch { throw new Error('Not valid JSON'); }
      if (d?.app !== 'scholi-read' || d.v !== 1) throw new Error('Not a SCHOLI READ backup');
      const prog = get(P + 'progress') || {}; for (const [id, v] of Object.entries(d.progress || {})) if (!prog[id] || prog[id].at < v.at) prog[id] = v; set(P + 'progress', prog);
      const have = new Set((get(P + 'bookmarks') || []).map(b => b.id)); set(P + 'bookmarks', [...(get(P + 'bookmarks') || []), ...(d.bookmarks || []).filter(b => b && !have.has(b.id))]);
      set(P + 'shelf', { ...(d.shelf || {}), ...(get(P + 'shelf') || {}) }); { const tr = get(P + 'track') || {}; for (const [id, v] of Object.entries(d.track || {})) if (!tr[id] || tr[id].at < v.at) tr[id] = v; set(P + 'track', tr); } if (d.prefs) api.setPrefs(d.prefs);
      return { progress: Object.keys(d.progress || {}).length, bookmarks: (d.bookmarks || []).length };
    }
  };
  return api;
}

// ---------- text utilities ---------------------------------------------------------------------
/** Strip Project Gutenberg licence wrapper and split into chapters + paragraphs. */
export function parseBookText(raw) {
  let t = String(raw).replace(/\r\n?/g, '\n').replace(/^﻿/, '');
  const s = t.search(/\*\*\* ?START OF (THE|THIS) PROJECT GUTENBERG[^\n]*\n/i);
  if (s >= 0) t = t.slice(t.indexOf('\n', s) + 1);
  const e = t.search(/\*\*\* ?END OF (THE|THIS) PROJECT GUTENBERG/i); if (e >= 0) t = t.slice(0, e);
  const lines = t.split('\n'), heads = [];
  const H = /^\s*((CHAPTER|BOOK|PART|ACT|LETTER|STAVE|CANTO|VOLUME|Chapter|Book|Part|Letter)\s+([IVXLCDM]+|\d+|[A-Z][a-z]+)\b[.:]?.*|(CAPÍTULO|Capítulo|KABANATA|Kabanata)\s+(\w+).*)$/;
  lines.forEach((l, i) => { if (l.length < 80 && H.test(l) && (i === 0 || lines[i - 1].trim() === '')) heads.push(i); });
  const toParas = ls => ls.join('\n').split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  let chapters = [];
  if (heads.length >= 3) {
    if (heads[0] > 0) { const pre = toParas(lines.slice(0, heads[0])); if (pre.join('').length > 400) chapters.push({ title: 'Front matter', paras: pre }); }
    heads.forEach((h, i) => { const title = lines[h].trim().slice(0, 100); const body = toParas(lines.slice(h + 1, heads[i + 1] ?? lines.length)); if (body.length) chapters.push({ title, paras: body }); });
  } else {
    const paras = toParas(lines); let cur = [], n = 0, idx = 1;
    for (const p of paras) { cur.push(p); n += p.length; if (n > 12000) { chapters.push({ title: 'Part ' + idx++, paras: cur }); cur = []; n = 0; } }
    if (cur.length) chapters.push({ title: chapters.length ? 'Part ' + idx : 'Text', paras: cur });
  }
  return chapters;
}
export const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Is it night by the local clock? (19:00 to 06:00). */
export const isNight = (d = new Date()) => d.getHours() >= 19 || d.getHours() < 6;
export const sleepMs = sleep;
