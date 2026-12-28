/** Account sync for SCHOLI READ. The server only relays to Supabase with the READER'S OWN token, so row-level security
 *  (user_id = auth.uid()) decides access; the service-role key is never used here. School mode is never synced. */
const SYNC_KEYS = ['progress', 'bookmarks', 'shelf', 'track'];
const MAX_STATE = 250000;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
function config(env) {
  try { const u = new URL(env.SUPABASE_URL || ''); const anon = String(env.SUPABASE_ANON_KEY || '');
    if (u.protocol !== 'https:' || u.username || u.pathname !== '/' || !anon) return null; return { origin: u.origin, anon }; } catch { return null; }
}
/** Keep only the syncable, well-formed parts of a backup document. */
export function sanitizeState(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const out = {};
  for (const k of SYNC_KEYS) {
    const v = d[k]; if (v == null) continue;
    if (k === 'bookmarks' ? !Array.isArray(v) : (typeof v !== 'object' || Array.isArray(v))) return null;
    out[k] = v;
  }
  const s = JSON.stringify(out); return s.length > MAX_STATE ? null : out;
}
export function createAccountApi({ allowSignup = true, admit, busyResponse, sameOrigin, boundedJson, fetchFn = globalThis.fetch, env = process.env } = {}) {
  const base = request => { if (!sameOrigin(request)) return json({ error: 'Cross-origin request denied' }, 403); return null; };
  const call = (cfg, path, init = {}) => fetchFn(new URL(path, cfg.origin), { redirect: 'error', signal: AbortSignal.timeout(8000), ...init, headers: { apikey: cfg.anon, 'content-type': 'application/json', ...(init.headers || {}) } });
  const guard = async (request, scope, fn) => { const a = await admit(request, scope); if (!a.ok) return busyResponse(a); try { return await fn(); } catch { return json({ error: 'Account service unavailable' }, 503); } finally { a.release?.(); } };

  async function start(request) {
    if (request.method !== 'POST') return json({ error: 'Use POST' }, 405); const bad = base(request); if (bad) return bad;
    const cfg = config(env); if (!cfg) return json({ error: 'Accounts are not configured' }, 503);
    let b; try { b = await boundedJson(request, 2000); } catch (e) { return json({ error: e.message }, e.status || 400); }
    if (typeof b.email !== 'string' || !EMAIL.test(b.email.trim())) return json({ error: 'Enter a valid email address' }, 400);
    return guard(request, 'read-account-start', async () => {
      const r = await call(cfg, '/auth/v1/otp', { method: 'POST', body: JSON.stringify({ email: b.email.trim().toLowerCase(), create_user: allowSignup }) });
      return r.ok ? json({ ok: true }) : json({ error: 'Could not send the sign-in code' }, r.status === 429 ? 429 : 502);
    });
  }
  async function verify(request) {
    if (request.method !== 'POST') return json({ error: 'Use POST' }, 405); const bad = base(request); if (bad) return bad;
    const cfg = config(env); if (!cfg) return json({ error: 'Accounts are not configured' }, 503);
    let b; try { b = await boundedJson(request, 2000); } catch (e) { return json({ error: e.message }, e.status || 400); }
    if (typeof b.email !== 'string' || !EMAIL.test(b.email.trim()) || typeof b.code !== 'string' || !/^\d{6,10}$/.test(b.code.trim())) return json({ error: 'Enter your email and the numeric code' }, 400);
    return guard(request, 'read-account-verify', async () => {
      const r = await call(cfg, '/auth/v1/verify', { method: 'POST', body: JSON.stringify({ type: 'email', email: b.email.trim().toLowerCase(), token: b.code.trim() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || typeof j.access_token !== 'string') return json({ error: 'That code was not accepted' }, 401);
      return json({ token: j.access_token, expiresIn: Number(j.expires_in) || 3600 });
    });
  }
  async function sync(request) {
    if (!['GET', 'PUT'].includes(request.method)) return json({ error: 'Use GET or PUT' }, 405); const bad = base(request); if (bad) return bad;
    const cfg = config(env); if (!cfg) return json({ error: 'Accounts are not configured' }, 503);
    const m = (request.headers.get('authorization') || '').match(/^Bearer\s+([^\s]{20,8192})$/i); if (!m) return json({ error: 'Sign in to sync' }, 401);
    const auth = { authorization: 'Bearer ' + m[1] };
    let body; if (request.method === 'PUT') { try { body = await boundedJson(request, 300000); } catch (e) { return json({ error: e.message }, e.status || 400); } }
    return guard(request, 'read-account-sync', async () => {
      const u = await call(cfg, '/auth/v1/user', { headers: auth }); const user = u.ok ? await u.json() : null;
      if (!/^[0-9a-f-]{36}$/i.test(String(user?.id || ''))) return json({ error: 'Session expired. Sign in again.' }, 401);
      if (request.method === 'GET') {
        const r = await call(cfg, '/rest/v1/user_state?select=state,updated_at&limit=1', { headers: { ...auth, 'accept-profile': 'scholi_read' } });
        if (!r.ok) return json({ error: 'Sync storage unavailable' }, 502);
        const rows = await r.json(); return json({ state: rows[0]?.state ? sanitizeState(rows[0].state) : null, updatedAt: rows[0]?.updated_at || null });
      }
      const state = sanitizeState(body?.state); if (!state) return json({ error: 'Invalid or too large sync data' }, 400);
      const r = await call(cfg, '/rest/v1/user_state?on_conflict=user_id', { method: 'POST', headers: { ...auth, 'content-profile': 'scholi_read', prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: user.id, state, updated_at: new Date().toISOString() }) });
      return r.ok ? json({ ok: true }) : json({ error: 'Sync storage unavailable' }, 502);
    });
  }
  return { start, verify, sync };
}

