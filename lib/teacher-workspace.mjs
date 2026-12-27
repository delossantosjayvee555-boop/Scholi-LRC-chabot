import {createHash} from 'node:crypto';
/**
 * Faculty workspace: /api/teacher/workspace (one two-part path).
 * Identity is the school Microsoft sign-in (see teacher-microsoft.mjs): the tenant and the teacher's object id come from the
 * sealed cookie, never from the request body. The database is Supabase PostgREST reached ONLY from here with the service key;
 * the tables have RLS on and no policies, so browsers and anon keys can read nothing.
 *   GET                         status
 *   GET ?action=pull            my cloud copy
 *   GET ?action=shared[&kind=&q=]   school shared library list    GET ?action=shared_get&id=
 *   POST {action: push | publish | unpublish | delete_cloud}
 * Learner names, seating plans and device drafts are never accepted.
 */
import { admit, boundedJson, busyResponse, sameOrigin } from './admission.mjs';
import { readSession, config as msConfig } from './teacher-microsoft.mjs';

const env = (k) => (typeof process !== 'undefined' && process.env && process.env[k]) || '';
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (error, status = 400, extra = {}) => json({ ok: false, error, ...extra }, status);
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ALLOWED = ['classes', 'tasks', 'plans', 'bow', 'notes', 'bank', 'reflections', 'resLists', 'bowMeta', 'bowHistory'];
export const KINDS = ['plan', 'resources', 'bank'];
const MAX_WORKSPACE = 1_500_000, MAX_SHARED = 200_000, MAX_MINE = 50, TIMEOUT = 8000;

export function config(getEnv = env) {
  const c = { enabled: getEnv('TEACHER_WORKSPACE_ENABLED') === 'true', url: getEnv('SUPABASE_URL').replace(/\/+$/, ''), key: getEnv('SUPABASE_SERVICE_ROLE_KEY'), admins: getEnv('TEACHER_ADMIN_UPNS').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean) };
  const missing = ['TEACHER_WORKSPACE_ENABLED', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].filter((k) => !getEnv(k));
  const problems = [];
  if (c.url && !/^https:\/\/[\w.-]+$/.test(c.url)) problems.push('SUPABASE_URL must be an https address.');
  return { ...c, missing, problems, ok: c.enabled && !missing.length && !problems.length };
}

async function db(f, cfg, method, path, { body, prefer } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), TIMEOUT);
  try {
    const r = await f(cfg.url + '/rest/v1/' + path, { method, headers: { apikey: cfg.key, authorization: 'Bearer ' + cfg.key, accept: 'application/json', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(prefer ? { prefer } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'error', signal: ac.signal });
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { /* not json */ }
    return { ok: r.ok, status: r.status, json: j };
  } catch { return { ok: false, status: 0, json: null }; } finally { clearTimeout(t); }
}
const audit = (f, cfg, me, action) => db(f, cfg, 'POST', 'teacher_audit', { body: [{ tenant_id: me.tid, actor_oid: me.oid, action }] }).catch(() => null);

/** Strip anything that must not leave the device, then check size. */
export function cleanWorkspace(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'Nothing to save.' };
  const out = {};
  for (const k of ALLOWED) if (data[k] !== undefined) out[k] = data[k];
  for (const k of ['classes', 'tasks', 'plans', 'notes', 'bank', 'reflections', 'resLists']) if (out[k] !== undefined && !Array.isArray(out[k])) return { error: 'The data is not in the expected shape.' };
  if (!Array.isArray(out.classes) || !Array.isArray(out.plans)) return { error: 'The data is not in the expected shape.' };
  const size = JSON.stringify(out).length;
  if (size > MAX_WORKSPACE) return { error: 'Your workspace is too large to save (limit about 1.5 MB). Export a backup file instead.' };
  return { data: out, size };
}
const text = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
export function checkShared(body) {
  const kind = body.kind, title = text(body.title, 120), summary = text(body.summary, 300), b = body.body;
  if (!KINDS.includes(kind)) return { error: 'Choose what to share.' };
  if (!title) return { error: 'Give it a title.' };
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: 'There is nothing to share.' };
  if (kind === 'plan' && !(Array.isArray(b.ai) && Array.isArray(b.versions))) return { error: 'That is not a lesson plan.' };
  if (kind === 'resources' && !(typeof b.name === 'string' && Array.isArray(b.items) && b.items.every((i) => i && typeof i.title === 'string' && typeof i.citation === 'string' && Array.isArray(i.providers)))) return { error: 'That is not a resource list.' };
  if (kind === 'bank' && !(Array.isArray(b.questions) && b.questions.length && b.questions.every((q) => q && typeof q.stem === 'string' && Array.isArray(q.options) && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length))) return { error: 'That is not a set of questions.' };
  if (JSON.stringify(b).length > MAX_SHARED) return { error: 'That is too large to share (limit about 200 KB).' };
  return { kind, title, summary, body: b, id: body.id };
}
const safeQ = (q) => String(q || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const unavailable = (r) => fail(r.status === 0 ? 'The shared workspace is not reachable right now. Try again in a moment.' : 'The shared workspace could not complete that (' + r.status + ').', 502);

export async function teacherWorkspace(request, { getEnv = env, fetchImpl = fetch, admission = admit, now = Date.now } = {}) {
  const url = new URL(request.url), cfg = config(getEnv), ms = msConfig(getEnv);
  const me = readSession(request, getEnv, now);
  // Detect another tab changing accounts. This marker never grants access.
  const workspace = me ? createHash('sha256').update(me.tid + '/' + me.oid).digest('hex') : null;
  const expected = request.headers.get('x-scholi-workspace');
  if (expected && expected !== workspace) return fail('Your school sign-in changed. Reload before continuing.', 409, {code:'account_changed'});
  const base = { workspace, configured: cfg.ok && ms.ok, connected: !!me, account: me ? { name: me.name, upn: me.upn } : null };
  if (request.method === 'GET') {
    const action = url.searchParams.get('action') || 'status';
    if (!cfg.ok || !ms.ok) return json({ ok: true, ...base, configured: false, message: 'Cloud saving and the shared library are not switched on for this site yet. Your work is still saved on this device and in backup files.', missing: [...(ms.ok ? [] : ms.missing), ...cfg.missing], problems: [...ms.problems, ...cfg.problems] });
    if (!me) return action === 'status' ? json({ ok: true, ...base, message: 'Sign in with your school account to save to the cloud and use the shared library.' }) : fail('Sign in with your school account first.', 401, { code: 'needs_login' });
    const slot = await admission(request, 'teacher'); if (!slot.ok) return busyResponse(slot);
    try {
      const mine = `tenant_id=eq.${me.tid}&owner_oid=eq.${me.oid}`;
      if (action === 'status') {
        const r = await db(fetchImpl, cfg, 'GET', `teacher_workspaces?${mine}&select=version,updated_at`);
        if (!r.ok) return unavailable(r);
        const row = (r.json || [])[0];
        return json({ ok: true, ...base, hasCloud: !!row, version: row ? row.version : 0, updatedAt: row ? row.updated_at : null, admin: cfg.admins.includes(me.upn.toLowerCase()) });
      }
      if (action === 'pull') {
        const r = await db(fetchImpl, cfg, 'GET', `teacher_workspaces?${mine}&select=data,version,updated_at`);
        if (!r.ok) return unavailable(r);
        const row = (r.json || [])[0];
        return row ? json({ ok: true, data: row.data, version: row.version, updatedAt: row.updated_at }) : fail('Nothing has been saved to the cloud yet.', 404);
      }
      if (action === 'shared') {
        const kind = KINDS.includes(url.searchParams.get('kind')) ? '&kind=eq.' + url.searchParams.get('kind') : '', q = safeQ(url.searchParams.get('q'));
        const r = await db(fetchImpl, cfg, 'GET', `teacher_shared?tenant_id=eq.${me.tid}${kind}${q ? `&or=(title.ilike.*${encodeURIComponent(q)}*,summary.ilike.*${encodeURIComponent(q)}*)` : ''}&select=id,kind,title,summary,owner_name,owner_oid,updated_at&order=updated_at.desc&limit=100`);
        if (!r.ok) return unavailable(r);
        return json({ ok: true, items: (r.json || []).map((x) => ({ id: x.id, kind: x.kind, title: x.title, summary: x.summary, by: x.owner_name, updatedAt: x.updated_at, mine: x.owner_oid === me.oid })) });
      }
      if (action === 'shared_get') {
        const id = url.searchParams.get('id');
        if (!GUID.test(String(id))) return fail('Choose an item.');
        const r = await db(fetchImpl, cfg, 'GET', `teacher_shared?id=eq.${id}&tenant_id=eq.${me.tid}&select=id,kind,title,summary,owner_name,body,updated_at`);
        if (!r.ok) return unavailable(r);
        const row = (r.json || [])[0];
        return row ? json({ ok: true, item: { id: row.id, kind: row.kind, title: row.title, summary: row.summary, by: row.owner_name, updatedAt: row.updated_at, body: row.body } }) : fail('That item was not found.', 404);
      }
      return fail('Unknown action.');
    } finally { slot.release(); }
  }
  if (request.method !== 'POST') return fail('Use GET or POST.', 405);
  if (!sameOrigin(request)) return fail('Cross-site requests are not allowed.', 403);
  if (!cfg.ok || !ms.ok) return fail('Cloud saving is not switched on for this site.', 503);
  if (!me) return fail('Sign in with your school account first.', 401, { code: 'needs_login' });
  let body;
  try { body = await boundedJson(request, 1_800_000); } catch (e) { return fail(e.message, e.status); }
  const slot = await admission(request, 'teacher'); if (!slot.ok) return busyResponse(slot);
  try {
    const mine = `tenant_id=eq.${me.tid}&owner_oid=eq.${me.oid}`;
    if (body.action === 'push') {
      const c = cleanWorkspace(body.data); if (c.error) return fail(c.error);
      const base0 = Number.isInteger(body.baseVersion) && body.baseVersion > 0 ? body.baseVersion : 0;
      const conflict = async () => { const r = await db(fetchImpl, cfg, 'GET', `teacher_workspaces?${mine}&select=version,updated_at`); const row = (r.json || [])[0] || {}; return fail('The cloud copy changed since you last synced (for example on another computer). Nothing was overwritten.', 409, { code: 'conflict', version: row.version, updatedAt: row.updated_at }); };
      let row;
      if (!base0) {
        const r = await db(fetchImpl, cfg, 'POST', 'teacher_workspaces', { body: [{ tenant_id: me.tid, owner_oid: me.oid, owner_name: me.name, data: c.data, version: 1 }], prefer: 'return=representation' });
        if (r.status === 409) return conflict();
        if (!r.ok) return unavailable(r); row = (r.json || [])[0];
      } else {
        const r = await db(fetchImpl, cfg, 'PATCH', `teacher_workspaces?${mine}&version=eq.${base0}`, { body: { data: c.data, version: base0 + 1, owner_name: me.name, updated_at: new Date(now()).toISOString() }, prefer: 'return=representation' });
        if (!r.ok) return unavailable(r);
        if (!(r.json || []).length) return conflict(); row = r.json[0];
      }
      await audit(fetchImpl, cfg, me, 'workspace.push');
      return json({ ok: true, version: row.version, updatedAt: row.updated_at, bytes: c.size, kept: ALLOWED.filter((k) => c.data[k] !== undefined) });
    }
    if (body.action === 'publish') {
      const c = checkShared(body); if (c.error) return fail(c.error);
      if (c.id !== undefined && !GUID.test(String(c.id))) return fail('Bad item.');
      if (c.id) {
        const r = await db(fetchImpl, cfg, 'PATCH', `teacher_shared?id=eq.${c.id}&${mine}`, { body: { title: c.title, summary: c.summary, body: c.body, owner_name: me.name, updated_at: new Date(now()).toISOString() }, prefer: 'return=representation' });
        if (!r.ok) return unavailable(r); if (!(r.json || []).length) return fail('You can only change items you shared.', 403);
        await audit(fetchImpl, cfg, me, 'shared.update'); return json({ ok: true, id: c.id });
      }
      const n = await db(fetchImpl, cfg, 'GET', `teacher_shared?${mine}&select=id`);
      if (!n.ok) return unavailable(n);
      if ((n.json || []).length >= MAX_MINE) return fail('You have shared ' + MAX_MINE + ' items already. Remove one first.', 409);
      const r = await db(fetchImpl, cfg, 'POST', 'teacher_shared', { body: [{ tenant_id: me.tid, owner_oid: me.oid, owner_name: me.name, kind: c.kind, title: c.title, summary: c.summary, body: c.body }], prefer: 'return=representation' });
      if (!r.ok) return unavailable(r);
      await audit(fetchImpl, cfg, me, 'shared.publish'); return json({ ok: true, id: (r.json || [])[0].id });
    }
    if (body.action === 'unpublish') {
      if (!GUID.test(String(body.id))) return fail('Choose an item.');
      const admin = cfg.admins.includes(me.upn.toLowerCase());
      const r = await db(fetchImpl, cfg, 'DELETE', `teacher_shared?id=eq.${body.id}&tenant_id=eq.${me.tid}${admin ? '' : '&owner_oid=eq.' + me.oid}`, { prefer: 'return=representation' });
      if (!r.ok) return unavailable(r); if (!(r.json || []).length) return fail('That item was not found, or it is not yours to remove.', 404);
      await audit(fetchImpl, cfg, me, admin ? 'shared.remove.admin' : 'shared.remove'); return json({ ok: true });
    }
    if (body.action === 'delete_cloud') {
      if (body.confirm !== true) return fail('Confirm that you want to delete your cloud copy.');
      const a = await db(fetchImpl, cfg, 'DELETE', `teacher_workspaces?${mine}`), b = await db(fetchImpl, cfg, 'DELETE', `teacher_shared?${mine}`);
      if (!a.ok || !b.ok) return unavailable(a.ok ? b : a);
      await audit(fetchImpl, cfg, me, 'workspace.erase'); return json({ ok: true, message: 'Your cloud copy and everything you shared were deleted. Work on this device is untouched.' });
    }
    return fail('Unknown action.');
  } finally { slot.release(); }
}
