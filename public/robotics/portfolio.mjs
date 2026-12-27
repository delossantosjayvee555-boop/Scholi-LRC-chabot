import {preview,startGallery} from './gallery.mjs';
// Phases 9-10: inventions saved in this browser (IndexedDB), with export, report and rubric.
const $ = (s) => document.querySelector(s);
const db = () => new Promise((ok, no) => { const q = indexedDB.open('scholi-robotics', 1); q.onupgradeneeded = () => q.result.createObjectStore('projects', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('projects', mode), q = fn(t.objectStore('projects')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = () => no(t.error); }); };
const json = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
export const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function report(p) {
  const e = escapeHtml, parts = (p.design?.parts ?? []).map((x) => x.type).join(', ');
  return `<!doctype html><meta charset="utf-8"><title>Invention report</title><style>body{font:16px sans-serif;max-width:700px;margin:auto;padding:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #555;padding:8px;text-align:left}</style><h1>${e(p.name)}</h1><p><b>Purpose:</b> ${e(p.design?.purpose)}</p><p><b>Parts:</b> ${e(parts)}</p><p><b>Missions completed:</b> ${e((p.done ?? []).join(', '))}</p><p><b>Experiment notes:</b> ${e(p.notes)}</p><h2>Teacher rubric</h2><table><tr><th>Criterion</th><th>Score (1–4)</th><th>Comment</th></tr>${['Creativity','Functionality','Programming','Problem-solving','Understanding'].map((c) => `<tr><td>${c}</td><td></td><td></td></tr>`).join('')}</table>`;
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
export async function startPortfolio() {
  const say = (t) => { $('#saveNote').textContent = t; };
  const button = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => Promise.resolve(fn()).catch(() => say('That did not work. Try again.')); return b; };
  const submit=startGallery(button,async project=>{
    await tx('readwrite',s=>s.put(project)); await list();
  });
  async function list() {
    const all = await tx('readonly', (s) => s.getAll());
    $('#projects').replaceChildren(...all.map((p) => {
      const li = document.createElement('li'); li.append(preview(p),`${p.name} `,submit(p),
        button('Open', () => { localStorage.setItem('rlab-design', JSON.stringify(p.design)); localStorage.setItem('rlab-blocks', JSON.stringify(p.blocks)); localStorage.setItem('rlab-notes', p.notes ?? ''); location.reload(); }),
        button('Duplicate', async () => { await tx('readwrite', (s) => s.put({ ...p, id: crypto.randomUUID(), name: p.name + ' copy' })); await list(); }),
        button('Report', () => download('invention-report.html', report(p), 'text/html')),
        button('Export', () => download('invention.json', JSON.stringify(p, null, 2), 'application/json')),
        button('Delete', async () => { if (confirm(`Delete ${p.name}?`)) { await tx('readwrite', (s) => s.delete(p.id)); await list(); } }));
      return li;
    }));
  }
  $('#save').onclick = async () => {
    const design = json('rlab-design', null);
    if (!design?.parts?.length) return say('Build a robot in Construct first.');
    try { await tx('readwrite', (s) => s.put({ id: crypto.randomUUID(), image: $('#studio').snapshot?.(), name: design.name?.trim() || 'My robot', design, blocks: json('rlab-blocks', {}), done: json('rlab-done', []), notes: $('#notes').value })); await list(); say('Saved on this device.'); } catch { say('This browser could not save.'); }
  };
  try { $('#notes').value = localStorage.getItem('rlab-notes') ?? ''; } catch {}
  $('#notes').oninput = (e) => { try { localStorage.setItem('rlab-notes', e.target.value); } catch {} };
  await list();
}
