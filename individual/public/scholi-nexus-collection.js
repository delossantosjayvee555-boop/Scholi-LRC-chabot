// SCHOLI Nexus collection reader for Nexus pages.
// Records saved in SCHOLI READ ("Add to SCHOLI Nexus collection") are kept in this browser under one key,
// so any Nexus page on the same origin can use them without opening SCHOLI READ in another tab.
//   ScholiNexusCollection.list()   -> [{ work, callNumber, translation, note, addedAt }]
//   ScholiNexusCollection.count()  -> number
//   ScholiNexusCollection.has(id)  -> boolean
//   ScholiNexusCollection.exportJson() -> string (records only)
// Listen for changes: addEventListener('scholi-nexus-collection', e => ...)
(() => {
  const KEY = 'scholi-nexus:collection:v1', EVENT = 'scholi-nexus-collection';
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
  window.ScholiNexusCollection = {
    list: () => read().sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt))),
    count: () => read().length,
    has: id => read().some(r => r.work && r.work.id === id),
    exportJson: () => JSON.stringify({ schema: 1, exportedAt: new Date().toISOString(), works: read().map(r => r.work) }, null, 2)
  };
  const ping = () => { try { dispatchEvent(new CustomEvent(EVENT, { detail: { count: read().length } })); } catch { /* optional */ } };
  addEventListener('storage', e => { if (e.key === KEY) ping(); });
  try { const ch = new BroadcastChannel('scholi-nexus'); ch.onmessage = e => { if (e.data && e.data.type === EVENT) ping(); }; } catch { /* optional */ }
})();
