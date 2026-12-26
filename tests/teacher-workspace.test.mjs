import test from 'node:test';
import assert from 'node:assert/strict';
import { teacherWorkspace, cleanWorkspace, checkShared, config } from '../lib/teacher-workspace.mjs';
import { seal } from '../lib/teacher-microsoft.mjs';
import { supa } from './helpers/fake-supabase.mjs';

const TID = '11111111-1111-1111-1111-111111111111', CID = '22222222-2222-2222-2222-222222222222', ANA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', BEN = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const SECRET = 's'.repeat(40);
const ENV = { MS_TEAMS_EXPORT_ENABLED: 'true', MS_ENTRA_TENANT_ID: TID, MS_ENTRA_CLIENT_ID: CID, MS_ENTRA_CLIENT_SECRET: 'cs', MS_ENTRA_REDIRECT_URI: 'https://x.test/api/teacher/microsoft', MS_SESSION_SECRET: SECRET, TEACHER_WORKSPACE_ENABLED: 'true', SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc-key', TEACHER_ADMIN_UPNS: 'admin@ssam.test' };
const env = (o = ENV) => (k) => o[k] || '';
const sess = (oid, upn = 'x@ssam.test', over = {}) => 'scholi_ms=' + seal({ rt: 'RT', tid: TID, oid, name: upn.split('@')[0], upn, scope: 'openid User.Read', exp: Date.now() + 3600000, ...over }, SECRET);
const get = (q, cookie) => new Request('https://x.test/api/teacher/workspace' + q, { headers: cookie ? { cookie } : {} });
const post = (body, cookie, headers = {}) => new Request('https://x.test/api/teacher/workspace', { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify(body) });
const open = async () => ({ ok: true, release() {} });

const run = (req, db = supa(), extra = {}) => teacherWorkspace(req, { getEnv: env(), fetchImpl: db.f, admission: open, ...extra });
const WS = (extra = {}) => ({ classes: [{ id: 'c1', days: [] }], tasks: [], plans: [], notes: [], bank: [], ...extra });

test('not switched on: status explains, nothing is stored, writes are refused', async () => {
  const j = await (await teacherWorkspace(get(''), { getEnv: env({}) })).json();
  assert.equal(j.configured, false); assert.ok(j.missing.includes('SUPABASE_URL'));
  assert.equal((await teacherWorkspace(post({ action: 'push', data: WS() }), { getEnv: env({}) })).status, 503);
  assert.equal(config(env({ ...ENV, SUPABASE_URL: 'http://insecure.test' })).ok, false);
  assert.equal(config(env({ ...ENV, TEACHER_WORKSPACE_ENABLED: 'no' })).ok, false);
});
test('identity comes only from the signed school session', async () => {
  const db = supa();
  assert.equal((await (await run(get(''), db)).json()).connected, false);
  assert.equal((await run(get('?action=pull'), db)).status, 401);
  assert.equal((await run(post({ action: 'push', data: WS() }), db)).status, 401);
  assert.equal((await run(get('?action=pull', sess(ANA, 'a@ssam.test', { tid: '99999999-9999-9999-9999-999999999999' })), db)).status, 401);
  assert.equal((await run(get('?action=pull', sess('not-a-guid')), db)).status, 401);
  assert.equal((await run(get('?action=pull', sess(ANA).slice(0, -3) + 'abc'), db)).status, 401);
  assert.equal(db.calls.length, 0, 'the database is never touched without a valid session');
});
test('save, update and detect a conflict without overwriting', async () => {
  const db = supa(), c = sess(ANA, 'ana@ssam.test');
  assert.equal((await (await run(get('', c), db)).json()).hasCloud, false);
  const a = await (await run(post({ action: 'push', data: WS({ notes: [{ id: 'n1', text: 'one' }] }) }, c), db)).json();
  assert.equal(a.ok, true); assert.equal(a.version, 1);
  assert.equal((await (await run(get('', c), db)).json()).version, 1);
  const b = await (await run(post({ action: 'push', baseVersion: 1, data: WS({ notes: [{ id: 'n1', text: 'two' }] }) }, c), db)).json();
  assert.equal(b.version, 2);
  const stale = await run(post({ action: 'push', baseVersion: 1, data: WS({ notes: [{ id: 'n1', text: 'STALE' }] }) }, c), db); const sj = await stale.json();
  assert.equal(stale.status, 409); assert.equal(sj.code, 'conflict'); assert.equal(sj.version, 2);
  assert.equal(db.t.teacher_workspaces[0].data.notes[0].text, 'two');
  const again = await run(post({ action: 'push', data: WS() }, c), db); assert.equal(again.status, 409, 'a fresh device with no base version cannot overwrite an existing cloud copy');
  const pull = await (await run(get('?action=pull', c), db)).json(); assert.equal(pull.data.notes[0].text, 'two'); assert.equal(pull.version, 2);
});
test('learner names, seating, drafts and device receipts never reach the database', async () => {
  const db = supa();
  const r = await (await run(post({ action: 'push', data: WS({ names: { c1: 'Juan Dela Cruz' }, seating: { c1: { seats: ['Juan'] } }, drafts: { pollText: 'Juan' }, exports: [{ id: 'e' }], reflections: [{ id: 'r', date: 'd', action: 'a' }] }) }, sess(ANA)), db)).json();
  assert.equal(r.ok, true);
  const stored = db.t.teacher_workspaces[0].data; assert.ok(!('names' in stored) && !('seating' in stored) && !('drafts' in stored) && !('exports' in stored));
  assert.ok(!JSON.stringify(db.t).includes('Juan')); assert.ok(r.kept.includes('reflections'));
  assert.match(cleanWorkspace('x').error, /Nothing/); assert.match(cleanWorkspace({ classes: 'x', plans: [] }).error, /shape/); assert.match(cleanWorkspace({ plans: [] }).error, /shape/);
  assert.match(cleanWorkspace(WS({ notes: [{ id: 'n', text: 'x'.repeat(1_600_000) }] })).error, /too large/);
});
test('each teacher sees only their own cloud copy, and every query is scoped to the tenant', async () => {
  const db = supa();
  await run(post({ action: 'push', data: WS({ notes: [{ id: 'n1', text: 'ana only' }] }) }, sess(ANA)), db);
  assert.equal((await run(get('?action=pull', sess(BEN)), db)).status, 404);
  assert.ok(db.calls.filter((c) => c.table !== 'teacher_audit').every((c) => c.url.includes('tenant_id=eq.' + TID) || c.body), 'tenant filter on every read');
  assert.ok(db.calls.every((c) => c.headers.apikey === 'svc-key' && c.headers.authorization === 'Bearer svc-key'));
});
const PLAN = { id: 'p1', ai: [], versions: [], title: 'Water' };
const RES = { name: 'Reading', items: [{ id: 'i1', title: 'T', citation: 'C', providers: ['crossref'] }] };
const BANK = { questions: [{ stem: 'Q?', options: ['a', 'b'], answer: 1 }] };
test('shared library: publish, list without leaking owners, fetch, copy-safe shapes', async () => {
  const db = supa(), ana = sess(ANA, 'ana@ssam.test'), ben = sess(BEN, 'ben@ssam.test');
  const p = await (await run(post({ action: 'publish', kind: 'plan', title: ' Water   cycle ', summary: 'Grade 5', body: PLAN }, ana), db)).json(); assert.equal(p.ok, true);
  await run(post({ action: 'publish', kind: 'resources', title: 'Reading list', body: RES }, ben), db);
  await run(post({ action: 'publish', kind: 'bank', title: 'Science Qs', body: BANK }, ben), db);
  const list = await (await run(get('?action=shared', ana), db)).json();
  assert.equal(list.items.length, 3); assert.equal(list.items.find((i) => i.title === 'Water cycle').mine, true); assert.equal(list.items.find((i) => i.title === 'Reading list').mine, false);
  assert.ok(!JSON.stringify(list).includes(ANA) && !JSON.stringify(list).includes(BEN) && !JSON.stringify(list).includes('"body"'), 'no ids or bodies in the list');
  assert.equal((await (await run(get('?action=shared&kind=bank', ana), db)).json()).items.length, 1);
  assert.equal((await (await run(get('?action=shared&q=water', ana), db)).json()).items.length, 1);
  const item = await (await run(get('?action=shared_get&id=' + p.id, ben), db)).json(); assert.deepEqual(item.item.body, PLAN); assert.equal(item.item.by, 'ana');
  assert.equal((await run(get('?action=shared_get&id=not-a-guid', ben), db)).status, 400);
  assert.equal((await run(get('?action=shared_get&id=dddddddd-dddd-dddd-dddd-dddddddddddd', ben), db)).status, 404);
});
test('search text cannot inject filters, and bad shapes or sizes are refused', async () => {
  const db = supa(), c = sess(ANA);
  await run(get('?action=shared&q=' + encodeURIComponent('x),tenant_id.neq.0,(title.ilike.*'), c), db);
  const u = decodeURIComponent(db.calls.find((x) => x.table === 'teacher_shared').url), terms = [...u.matchAll(/ilike\.\*([^*]*)\*/g)].map((m) => m[1]);
  assert.equal(terms.length, 2); assert.ok(terms.every((t) => /^[\p{L}\p{N} ]+$/u.test(t)), 'search terms are plain words only: ' + terms.join('|'));
  assert.equal((u.match(/tenant_id=/g) || []).length, 1, 'no second tenant filter smuggled in');
  for (const [b, re] of [[{ kind: 'video', title: 't', body: PLAN }, /Choose what/], [{ kind: 'plan', title: '  ', body: PLAN }, /title/], [{ kind: 'plan', title: 't', body: { x: 1 } }, /lesson plan/], [{ kind: 'resources', title: 't', body: { name: 'n', items: [{ title: 1 }] } }, /resource list/], [{ kind: 'bank', title: 't', body: { questions: [{ stem: 'q', options: ['a'], answer: 5 }] } }, /questions/], [{ kind: 'plan', title: 't', body: { ...PLAN, pad: 'x'.repeat(210000) } }, /too large/], [{ kind: 'plan', title: 't', body: [] }, /nothing/i]]) {
    const r = await run(post({ action: 'publish', ...b }, c), db); assert.equal(r.status, 400); assert.match((await r.json()).error, re);
  }
  assert.equal(db.t.teacher_shared.length, 0);
  assert.equal(checkShared({ kind: 'plan', title: 'x'.repeat(300), body: PLAN }).title.length, 120);
});
test('only the owner changes or removes their item; an admin can remove any; limit of 50', async () => {
  const db = supa(), ana = sess(ANA, 'ana@ssam.test'), ben = sess(BEN, 'ben@ssam.test'), admin = sess('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'admin@ssam.test');
  const id = (await (await run(post({ action: 'publish', kind: 'plan', title: 'Mine', body: PLAN }, ana), db)).json()).id;
  assert.equal((await run(post({ action: 'publish', id, kind: 'plan', title: 'Hijack', body: PLAN }, ben), db)).status, 403);
  assert.equal(db.t.teacher_shared[0].title, 'Mine');
  assert.equal((await run(post({ action: 'publish', id, kind: 'plan', title: 'Mine v2', body: PLAN }, ana), db)).status, 200); assert.equal(db.t.teacher_shared[0].title, 'Mine v2');
  assert.equal((await run(post({ action: 'unpublish', id }, ben), db)).status, 404); assert.equal(db.t.teacher_shared.length, 1);
  assert.equal((await run(post({ action: 'unpublish', id }, admin), db)).status, 200); assert.equal(db.t.teacher_shared.length, 0);
  assert.equal((await run(post({ action: 'unpublish', id: 'x' }, ana), db)).status, 400);
  for (let i = 0; i < 50; i++) db.t.teacher_shared.push({ id: 'f' + i, tenant_id: TID, owner_oid: BEN, kind: 'plan', title: 't', summary: '', owner_name: 'ben', updated_at: 'z', body: {} });
  const over = await run(post({ action: 'publish', kind: 'plan', title: 'one more', body: PLAN }, ben), db); assert.equal(over.status, 409);
});
test('erasure deletes my copy and my shared items only, and needs confirmation', async () => {
  const db = supa(), ana = sess(ANA), ben = sess(BEN);
  for (const c of [ana, ben]) { await run(post({ action: 'push', data: WS() }, c), db); await run(post({ action: 'publish', kind: 'plan', title: 't', body: PLAN }, c), db); }
  assert.equal((await run(post({ action: 'delete_cloud' }, ana), db)).status, 400); assert.equal(db.t.teacher_workspaces.length, 2);
  const r = await (await run(post({ action: 'delete_cloud', confirm: true }, ana), db)).json(); assert.equal(r.ok, true);
  assert.deepEqual(db.t.teacher_workspaces.map((x) => x.owner_oid), [BEN]); assert.deepEqual(db.t.teacher_shared.map((x) => x.owner_oid), [BEN]);
  assert.ok(db.t.teacher_audit.some((a) => a.action === 'workspace.erase' && a.actor_oid === ANA));
});
test('writes need the same origin, and database trouble is reported plainly', async () => {
  assert.equal((await run(post({ action: 'push', data: WS() }, sess(ANA), { origin: 'https://evil.test' }))).status, 403);
  assert.equal((await run(post({ action: 'nope' }, sess(ANA)))).status, 400);
  assert.equal((await teacherWorkspace(new Request('https://x.test/api/teacher/workspace', { method: 'PUT' }), { getEnv: env() })).status, 405);
  const down = { f: async () => { throw new Error('net'); }, calls: [] };
  const r = await run(get('', sess(ANA)), down); assert.equal(r.status, 502); const t = await r.text(); assert.match(t, /not reachable/); assert.ok(!t.includes('svc-key'));
  const busy = await run(get('', sess(ANA)), supa(), { admission: async () => ({ ok: false }) }); assert.equal(busy.status, 429);
});

test('a stale teacher tab cannot write to a different signed-in workspace',async()=>{
 const db=supa();
 const {workspace}=await (await run(get('',sess(ANA)),db)).json();
 assert.match(workspace,/^[0-9a-f]{64}$/);
 const header={'x-scholi-workspace':workspace};
 const payload={action:'push',data:WS(),baseVersion:0};
 const before=db.calls.length;
 const denied=await run(post(payload,sess(BEN),header),db);
 assert.equal(denied.status,409);
 assert.equal((await denied.json()).code,'account_changed');
 assert.equal(db.calls.length,before);
 assert.equal((await run(post(payload,sess(ANA),header),db)).status,200);
});
