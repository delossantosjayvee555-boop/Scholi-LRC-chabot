// SCHOLI Nexus collection: the library's own saved set of SCHOLI READ records.
// Lives in this browser's storage under one key, shared by every SCHOLI Nexus page on the same origin,
// so a record added in SCHOLI READ is available on the Nexus site without opening another tab.
// Pure module (no DOM): the storage object is passed in, which keeps it testable in Node.
import { SCHEMA_VERSION, toJson, toCsv, toSql, callNumber, apaReference } from './schema.mjs';

export const COLLECTION_KEY = 'scholi-nexus:collection:v1';
export const COLLECTION_EVENT = 'scholi-nexus-collection';
const MAX_ITEMS = 500;

const clean = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 6000);

/** Keep only a plain, bounded English translation block. */
export function translationBlock(t) {
  if (!t || typeof t !== 'object') return null;
  const out = { lang: 'en', title: clean(t.title).slice(0, 300), subtitle: clean(t.subtitle).slice(0, 300), description: clean(t.description).slice(0, 2000), provider: clean(t.provider).slice(0, 40), sourceLang: clean(t.sourceLang).slice(0, 12), at: clean(t.at).slice(0, 40) };
  return out.title || out.description ? out : null;
}

export function createNexusCollection(storage, { now = () => new Date().toISOString(), notify = () => {} } = {}) {
  const mem = { v: [] };
  const read = () => { try { const raw = storage?.getItem(COLLECTION_KEY); if (raw != null) { const v = JSON.parse(raw); if (Array.isArray(v)) return v; } } catch { /* corrupt or blocked storage: fall back to memory */ } return mem.v; };
  const write = list => { mem.v = list; try { storage?.setItem(COLLECTION_KEY, JSON.stringify(list)); } catch { /* quota or blocked: kept in memory for this visit */ } notify(list); };
  const api = {
    list: () => read().slice().sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt))),
    count: () => read().length,
    has: id => read().some(r => r.work?.id === id),
    get: id => read().find(r => r.work?.id === id) || null,
    /** Add or refresh a record. `work` must already be a normalized SCHOLI READ work. */
    add(work, { translation = null, note = '' } = {}) {
      if (!work || typeof work.id !== 'string' || !work.title) throw new Error('Not a SCHOLI READ record');
      const list = read().filter(r => r.work?.id !== work.id);
      if (list.length >= MAX_ITEMS) throw new Error('The Nexus collection is full (' + MAX_ITEMS + ' records). Export and clear it first.');
      list.push({ work, callNumber: callNumber(work), translation: translationBlock(translation), note: clean(note).slice(0, 500), addedAt: now() });
      write(list); return api.get(work.id);
    },
    setTranslation(id, translation) { const list = read(); const r = list.find(x => x.work?.id === id); if (!r) return false; r.translation = translationBlock(translation); write(list); return true; },
    remove(id) { const list = read(), next = list.filter(r => r.work?.id !== id); write(next); return next.length !== list.length; },
    clear() { write([]); },
    toJson: ids => toJson(pick(api.list(), ids).map(r => r.work)),
    toCsv: ids => toCsv(pick(api.list(), ids).map(r => r.work)),
    toSql: ids => toSql(pick(api.list(), ids).map(r => r.work)),
    /** One file with everything a Nexus import needs: records, call numbers, APA references, English translations. */
    toBundle(ids) {
      const items = pick(api.list(), ids);
      return JSON.stringify({ app: 'scholi-nexus-collection', schema: SCHEMA_VERSION, exportedAt: now(), count: items.length,
        items: items.map(r => ({ id: r.work.id, callNumber: r.callNumber, apa: apaReference(r.work), addedAt: r.addedAt, note: r.note || undefined, translations: r.translation ? { en: r.translation } : undefined, work: r.work })) }, null, 2);
    },
    /** Merge a bundle produced by toBundle (e.g. moving a collection to another computer). */
    importBundle(text) {
      let d; try { d = JSON.parse(text); } catch { throw new Error('That file is not valid JSON'); }
      if (d?.app !== 'scholi-nexus-collection' || !Array.isArray(d.items)) throw new Error('That file is not a SCHOLI Nexus collection export');
      let added = 0;
      for (const it of d.items) { if (!it?.work?.id || !it.work.title || api.has(it.work.id)) continue; try { api.add(it.work, { translation: it.translations?.en, note: it.note }); added++; } catch { break; } }
      return { added, skipped: d.items.length - added };
    }
  };
  return api;
}
const pick = (list, ids) => Array.isArray(ids) && ids.length ? list.filter(r => ids.includes(r.work.id)) : list;
