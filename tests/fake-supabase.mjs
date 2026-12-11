// In-memory stand-in for the Supabase REST API, for tests and the in-process load test.
/** In-memory PostgREST: just enough of the filter syntax this server uses, so conflicts and scoping are really exercised. */
export function supa(delay = 0) {
  const t = { teacher_workspaces: [], teacher_shared: [], teacher_audit: [] }, calls = []; let n = 0;
  const match = (row, params) => {
    for (const [k, v] of params) {
      if (['select', 'order', 'limit'].includes(k)) continue;
      if (k === 'or') { const m = [...v.matchAll(/(\w+)\.ilike\.\*([^*]*)\*/g)]; if (!m.some(([, c, term]) => String(row[c] || '').toLowerCase().includes(decodeURIComponent(term).toLowerCase()))) return false; continue; }
      const [op, val] = [v.slice(0, v.indexOf('.')), v.slice(v.indexOf('.') + 1)];
      if (op !== 'eq' || String(row[k]) !== val) return false;
    }
    return true;
  };
  const f = async (url, o = {}) => {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    const u = new URL(url), table = u.pathname.split('/').pop(), method = o.method || 'GET', body = o.body ? JSON.parse(o.body) : undefined;
    calls.push({ url: String(url), method, table, headers: o.headers, body });
    const rows = t[table]; if (!rows || !String(url).startsWith('https://proj.supabase.co/rest/v1/')) return new Response('{}', { status: 404 });
    const ok = (j, s = 200) => new Response(JSON.stringify(j), { status: s, headers: { 'content-type': 'application/json' } });
    const params = [...u.searchParams.entries()];
    if (method === 'GET') { let r = rows.filter((x) => match(x, params)); if (u.searchParams.get('order')) r = r.slice().sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))); return ok(r); }
    if (method === 'POST') {
      const out = [];
      for (const b of body) {
        if (table === 'teacher_workspaces' && rows.some((x) => x.tenant_id === b.tenant_id && x.owner_oid === b.owner_oid)) return ok({ code: '23505' }, 409);
        const row = { id: 'cccccccc-cccc-cccc-cccc-' + String(++n).padStart(12, '0'), updated_at: new Date(1e12 + n * 1000).toISOString(), ...b }; rows.push(row); out.push(row);
      }
      return ok(out, 201);
    }
    if (method === 'PATCH') { const hit = rows.filter((x) => match(x, params)); hit.forEach((x) => Object.assign(x, body, { updated_at: body.updated_at || x.updated_at })); return ok(hit); }
    if (method === 'DELETE') { const hit = rows.filter((x) => match(x, params)); t[table] = rows.filter((x) => !hit.includes(x)); return ok(hit); }
  };
  return { f, t, calls };
}
