import test from 'node:test';
import assert from 'node:assert/strict';
import { teacherMicrosoft, config, seal, unseal, checkUpload } from '../lib/teacher-microsoft.mjs';

const TID = '11111111-1111-1111-1111-111111111111', CID = '22222222-2222-2222-2222-222222222222', TEAM = '33333333-3333-3333-3333-333333333333', CLS = '44444444-4444-4444-4444-444444444444', ASG = '55555555-5555-5555-5555-555555555555';
const SECRET = 's'.repeat(40), REDIRECT = 'https://x.test/api/teacher/microsoft', CH = '19:abc123def@thread.tacv2';
const ENV = { MS_TEAMS_EXPORT_ENABLED: 'true', MS_ENTRA_TENANT_ID: TID, MS_ENTRA_CLIENT_ID: CID, MS_ENTRA_CLIENT_SECRET: 'cs', MS_ENTRA_REDIRECT_URI: REDIRECT, MS_SESSION_SECRET: SECRET };
const env = (o = ENV) => (k) => o[k] || '';
const FILES_SCOPE = 'openid profile offline_access User.Read Team.ReadBasic.All Channel.ReadBasic.All Files.ReadWrite.All';
const ASSIGN_SCOPE = 'openid profile offline_access User.Read EduRoster.ReadBasic EduAssignments.ReadWrite Files.ReadWrite.All';
const jwt = (c) => 'h.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.s';
const get = (path, cookie) => new Request('https://x.test/api/teacher/microsoft' + path, { headers: cookie ? { cookie } : {} });
const postReq = (body, cookie, headers = {}) => new Request('https://x.test/api/teacher/microsoft', { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...headers }, body: JSON.stringify(body) });
const ck = (res, name) => { const c = res.headers.getSetCookie().find((x) => x.startsWith(name + '=')); return c ? c.split(';')[0] : ''; };
const session = (over = {}, scope = FILES_SCOPE) => 'scholi_ms=' + seal({ rt: 'RT1', name: 'Ana Reyes', upn: 'ana@ssam.test', oid: 'o', scope, exp: Date.now() + 3600000, ...over }, SECRET);
const b64 = (s) => Buffer.from(s).toString('base64');
const OK = (json, status = 200, headers = {}) => new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json', ...headers } });
const noSleep = async () => {};
const open = async () => ({ ok: true, release() {} });

/** A tiny pretend Microsoft: records every call and answers like the documented APIs. */
function mock(over = {}) {
  const calls = [];
  const f = async (url, o = {}) => {
    url = String(url); const method = o.method || 'GET'; calls.push({ url, method, o });
    if (over.route) { const r = await over.route(url, method, o, calls); if (r) return r; }
    if (url.includes('/oauth2/v2.0/token')) {
      const p = new URLSearchParams(o.body);
      if (p.get('grant_type') === 'refresh_token') return OK({ access_token: 'AT', refresh_token: over.rotate ? 'RT2' : undefined, scope: p.get('scope') });
      return OK({ refresh_token: 'RT1', id_token: jwt(over.claims ? over.claims(p) : {}), scope: FILES_SCOPE });
    }
    if (url.includes('/me/joinedTeams')) return OK({ value: [{ id: TEAM, displayName: 'Grade 5 Science' }] });
    if (url.includes('/channels?')) return OK({ value: [{ id: CH, displayName: 'General', membershipType: 'standard' }] });
    if (url.includes('/filesFolder')) return OK({ id: 'FOLDER1', webUrl: 'https://sp.test/General', parentReference: { driveId: 'DRIVE1' } });
    if (method === 'PUT' && url.includes('/content')) return OK({ id: 'ITEM-' + calls.length, name: 'f', webUrl: 'https://sp.test/f' + calls.length }, 201);
    if (url.includes('/education/me/classes')) return OK({ value: [{ id: CLS, displayName: 'Science 5-A' }] });
    if (method === 'POST' && /\/assignments$/.test(url)) return OK({ id: ASG, status: 'draft' }, 201);
    if (url.endsWith('/setUpResourcesFolder')) return OK({ id: ASG, resourcesFolderUrl: 'https://sp.test/Assignments/Science' });
    if (url.includes('/shares/')) return OK({ id: 'RFOLDER', webUrl: 'https://sp.test/Assignments/Science', parentReference: { driveId: 'RDRIVE' } });
    if (url.endsWith('/resources')) return OK({ id: 'RES' }, 201);
    return OK({}, 404);
  };
  return { f, calls };
}
const run = (req, m = mock(), extra = {}) => teacherMicrosoft(req, { getEnv: env(), fetchImpl: m.f, admission: open, sleep: noSleep, ...extra });

test('setup problems are reported and nothing runs until configured', async () => {
  const j = await (await teacherMicrosoft(get(''), { getEnv: env({}) })).json();
  assert.equal(j.configured, false); assert.equal(j.connected, false);
  assert.equal((await teacherMicrosoft(get('?action=login'), { getEnv: env({}) })).status, 503);
  assert.equal((await teacherMicrosoft(postReq({ action: 'teams' }), { getEnv: env({}) })).status, 503);
  assert.equal(config(env({ ...ENV, MS_ENTRA_TENANT_ID: 'common' })).ok, false);
  assert.equal(config(env({ ...ENV, MS_SESSION_SECRET: 'short' })).ok, false);
  assert.equal(config(env({ ...ENV, MS_ENTRA_REDIRECT_URI: 'http://x.test/cb' })).ok, false);
  assert.equal(config(env({ ...ENV, MS_TEAMS_EXPORT_ENABLED: 'false' })).ok, false);
  assert.equal(config(env()).ok, true);
});
test('sealed cookies round-trip and reject tampering or the wrong secret', () => {
  const v = seal({ a: 1 }, SECRET);
  assert.deepEqual(unseal(v, SECRET), { a: 1 });
  assert.equal(unseal(v, 'x'.repeat(40)), null); assert.equal(unseal(v.slice(0, -2) + 'AA', SECRET), null); assert.equal(unseal('', SECRET), null);
  assert.ok(!v.includes('RT1'));
});
test('sign-in starts with PKCE, the school tenant and only the permissions for the chosen workflow', async () => {
  const res = await run(get('?action=login&workflow=files&mode=popup&tab=finder'));
  assert.equal(res.status, 302);
  const loc = new URL(res.headers.get('location'));
  assert.equal(loc.origin + loc.pathname, `https://login.microsoftonline.com/${TID}/oauth2/v2.0/authorize`);
  const q = loc.searchParams;
  assert.equal(q.get('code_challenge_method'), 'S256'); assert.equal(q.get('response_type'), 'code'); assert.equal(q.get('redirect_uri'), REDIRECT);
  assert.ok(q.get('scope').includes('Files.ReadWrite.All') && !q.get('scope').includes('Edu')); assert.ok(!loc.href.includes('client_secret'));
  const c = res.headers.getSetCookie()[0]; assert.match(c, /HttpOnly/); assert.match(c, /Secure/); assert.match(c, /SameSite=Lax/);
  const a = new URL((await run(get('?action=login&workflow=assignment'))).headers.get('location')).searchParams.get('scope');
  assert.ok(a.includes('EduAssignments.ReadWrite') && !a.includes('Team.ReadBasic'));
  assert.ok(!/Grade|Edu.*Grading/.test(a));
});
async function signIn(over = {}, tabQ = '') {
  const m = mock(over);
  const login = await run(get('?action=login&workflow=files&mode=popup&tab=finder' + tabQ), m);
  const q = new URL(login.headers.get('location')).searchParams, tx = ck(login, 'scholi_ms_tx');
  const cb = await run(get('?code=CODE&state=' + (over.badState ? 'nope' : q.get('state')), over.noTx ? '' : tx), m);
  return { cb, m, q };
}
test('callback stores a sealed session only after tenant, audience, nonce and state all check out', async () => {
  const claims = (nonceHolder) => (p) => ({ aud: CID, tid: TID, iss: `https://login.microsoftonline.com/${TID}/v2.0`, exp: Math.floor(Date.now() / 1000) + 3600, name: 'Ana Reyes', preferred_username: 'ana@ssam.test', oid: 'o', nonce: nonceHolder.n });
  const nonce = { n: '' };
  const m = mock({ claims: claims(nonce) });
  const login = await run(get('?action=login&workflow=files&mode=popup&tab=finder'), m);
  const q = new URL(login.headers.get('location')).searchParams; nonce.n = q.get('nonce');
  const cb = await run(get('?code=CODE&state=' + q.get('state'), ck(login, 'scholi_ms_tx')), m);
  assert.equal(cb.status, 302); assert.equal(cb.headers.get('location'), '/teacher.html?ms=connected&mode=popup#finder');
  const s = ck(cb, 'scholi_ms'); assert.ok(s); assert.ok(!s.includes('RT1'));
  assert.equal(unseal(s.split('=')[1], SECRET).rt, 'RT1');
  const tokenCall = m.calls.find((c) => c.url.includes('/token')); const p = new URLSearchParams(tokenCall.o.body);
  assert.ok(p.get('code_verifier')); assert.equal(p.get('client_secret'), 'cs');
  const st = await (await run(get('', s), m)).json();
  assert.equal(st.connected, true); assert.equal(st.account.name, 'Ana Reyes'); assert.equal(st.workflows.files, true); assert.equal(st.workflows.assignment, false);
  assert.ok(!JSON.stringify(st).includes('RT1'));
});
test('callback refuses another tenant, bad state, missing cookie, a foreign audience or a non-school address', async () => {
  const good = (nonce, extra) => ({ aud: CID, tid: TID, iss: `https://login.microsoftonline.com/${TID}/v2.0`, exp: Math.floor(Date.now() / 1000) + 3600, name: 'A', preferred_username: 'a@ssam.test', nonce, ...extra });
  const attempt = async (extra, o = {}, e = ENV) => {
    const m = mock({ claims: (p) => good(nonceNow, extra) });
    let nonceNow = ''; const login = await run(get('?action=login&workflow=files'), m, { getEnv: env(e) });
    const q = new URL(login.headers.get('location')).searchParams; nonceNow = o.badNonce ? 'zzz' : q.get('nonce');
    const cb = await run(get('?code=C&state=' + (o.badState ? 'x' : q.get('state')), o.noTx ? '' : ck(login, 'scholi_ms_tx')), m, { getEnv: env(e) });
    return { loc: cb.headers.get('location'), cookie: ck(cb, 'scholi_ms') };
  };
  const ok = await attempt({}); assert.match(ok.loc, /ms=connected/);
  for (const [extra, o] of [[{ tid: '99999999-9999-9999-9999-999999999999' }, {}], [{ aud: 'other' }, {}], [{}, { badNonce: true }], [{}, { badState: true }], [{}, { noTx: true }], [{ exp: 1 }, {}]]) {
    const r = await attempt(extra, o); assert.match(r.loc, /ms=error/); assert.equal(r.cookie.replace(/=.*/, ''), r.cookie.startsWith('scholi_ms=') && r.cookie !== 'scholi_ms=' ? 'x' : r.cookie.replace(/=.*/, '')); assert.ok(!/ms=connected/.test(r.loc));
  }
  const dom = await attempt({}, {}, { ...ENV, MS_ALLOWED_EMAIL_DOMAIN: '@other.edu' }); assert.match(dom.loc, /why=domain/);
  const denied = await run(get('?state=x&error=access_denied')); assert.match(denied.headers.get('location'), /ms=error/);
});
test('status ignores tampered, expired or missing sessions', async () => {
  assert.equal((await (await run(get('', session()))).json()).connected, true);
  assert.equal((await (await run(get('', session().slice(0, -3) + 'abc'))).json()).connected, false);
  assert.equal((await (await run(get('', session({ exp: 1 })))).json()).connected, false);
  assert.equal((await (await run(get(''))).json()).connected, false);
});
test('lists teams and channels, refreshes the token with the right scope, and rotates the cookie', async () => {
  const m = mock({ rotate: true });
  const t = await (await run(postReq({ action: 'teams' }, session()), m)).json();
  assert.deepEqual(t.teams, [{ id: TEAM, name: 'Grade 5 Science' }]);
  const refresh = new URLSearchParams(m.calls.find((c) => c.url.includes('/token')).o.body);
  assert.equal(refresh.get('grant_type'), 'refresh_token'); assert.ok(refresh.get('scope').includes('Team.ReadBasic.All'));
  const res = await run(postReq({ action: 'channels', teamId: TEAM }, session()), mock({ rotate: true }));
  assert.equal((await res.json()).channels[0].id, CH); assert.equal(unseal(ck(res, 'scholi_ms').split('=')[1], SECRET).rt, 'RT2');
  assert.equal((await run(postReq({ action: 'channels', teamId: 'bad' }, session()))).status, 400);
  const g = m.calls.filter((c) => c.url.startsWith('https://graph.microsoft.com/v1.0/')); assert.ok(g.every((c) => c.o.headers.authorization === 'Bearer AT'));
});
test('POST needs a session, the same origin, and a known action; disconnect clears the cookie', async () => {
  assert.equal((await run(postReq({ action: 'teams' }))).status, 401);
  assert.equal((await run(postReq({ action: 'teams' }, session(), { origin: 'https://evil.test' }))).status, 403);
  assert.equal((await run(postReq({ action: 'nope' }, session()))).status, 400);
  const d = await run(postReq({ action: 'disconnect' }, session())); assert.match(d.headers.getSetCookie()[0], /Max-Age=0/);
  const noScope = await run(postReq({ action: 'classes' }, session({}, FILES_SCOPE))); assert.equal(noScope.status, 401); assert.equal((await noScope.json()).code, 'needs_login');
});
const FILE = (name = 'worksheet.docx', body = 'hello') => ({ fileName: name, contentBase64: b64(body) });
const UP = (o = {}) => ({ action: 'upload', confirm: true, kind: 'channel', teamId: TEAM, channelId: CH, files: [FILE()], ...o });
test('channel upload: finds the Files folder, uploads the exact bytes, never overwrites by default, returns the real link', async () => {
  const m = mock();
  const res = await run(postReq(UP(), session()), m); const j = await res.json();
  assert.equal(res.status, 200); assert.equal(j.ok, true); assert.equal(j.results[0].ok, true); assert.match(j.results[0].webUrl, /^https:\/\/sp\.test\//);
  const calls = m.calls.filter((c) => c.url.startsWith('https://graph'));
  assert.match(calls[0].url, new RegExp(`/teams/${TEAM}/channels/19%3Aabc123def%40thread\\.tacv2/filesFolder$`));
  const put = calls[1]; assert.equal(put.method, 'PUT');
  assert.match(put.url, /\/drives\/DRIVE1\/items\/FOLDER1:\/worksheet\.docx:\/content\?@microsoft\.graph\.conflictBehavior=fail$/);
  assert.equal(Buffer.from(put.o.body).toString(), 'hello');
  assert.ok(!calls.some((c) => /\/messages|\/shares|\/assignments/.test(c.url)), 'no message, share link or assignment is created');
});
test('channel upload reports a name clash as a failure, and a partial result as partial', async () => {
  const clash = mock({ route: (u, me) => (me === 'PUT' ? OK({ error: { code: 'nameAlreadyExists' } }, 409) : null) });
  const r = await run(postReq(UP(), session()), clash); assert.equal(r.status, 422); const j = await r.json();
  assert.equal(j.ok, false); assert.match(j.results[0].error, /already exists/);
  let n = 0; const half = mock({ route: (u, me) => (me === 'PUT' ? (++n === 2 ? OK({ error: {} }, 500) : null) : null) });
  const r2 = await run(postReq(UP({ files: [FILE('a.docx'), FILE('b.pptx')] }), session()), half); assert.equal(r2.status, 207); const j2 = await r2.json();
  assert.equal(j2.partial, true); assert.equal(j2.results[0].ok, true); assert.equal(j2.results[1].ok, false);
  const conflicts = []; await run(postReq(UP({ conflict: 'replace' }), session()), mock({ route: (u, me) => { if (me === 'PUT') conflicts.push(u); return null; } }));
  assert.match(conflicts[0], /conflictBehavior=replace/);
});
test('answer keys never reach an assignment, and need an explicit teachers-only confirmation for a channel', async () => {
  const asg = { kind: 'assignment', classId: CLS, title: 'Quiz', files: [FILE('test.docx')] };
  assert.match((await (await run(postReq(UP({ ...asg, containsAnswers: true }), session({}, ASSIGN_SCOPE)))).json()).error, /Answer keys cannot/);
  assert.match((await (await run(postReq(UP({ ...asg, files: [FILE('Quiz-Answer-Key.docx')] }), session({}, ASSIGN_SCOPE)))).json()).error, /Answer keys cannot/);
  assert.match((await (await run(postReq(UP({ containsAnswers: true }), session()))).json()).error, /teachers only/);
  assert.equal((await run(postReq(UP({ containsAnswers: true, confirmAnswers: true }), session()))).status, 200);
});
test('uploads are limited to known types, valid data, the size cap and an explicit confirmation', () => {
  assert.match(checkUpload({ ...UP(), confirm: false }).error, /Confirm/);
  assert.match(checkUpload(UP({ files: [FILE('virus.exe')] })).error, /not allowed/);
  assert.match(checkUpload(UP({ files: [FILE('data.json')] })).error, /not allowed/);
  assert.match(checkUpload(UP({ files: [{ fileName: 'a.docx', contentBase64: '***' }] })).error, /valid file data/);
  assert.match(checkUpload(UP({ files: [] })).error, /one to/i);
  assert.match(checkUpload(UP({ files: Array(7).fill(FILE()) })).error, /one to 6/i);
  assert.match(checkUpload(UP({ files: [FILE('big.zip', 'x'.repeat(3_100_000))] })).error, /too large/);
  assert.match(checkUpload(UP({ teamId: 'x' })).error, /team/i); assert.match(checkUpload(UP({ channelId: 'x' })).error, /channel/i);
  const evil = checkUpload(UP({ files: [FILE('../../evil name?.docx')] })).files[0].name; assert.ok(!/[\\/:*?"<>|]/.test(evil) && evil.endsWith('.docx') && !evil.startsWith('.'));
  assert.ok(!/[\\/:*?"<>|]/.test(checkUpload(UP({ files: [FILE('a/b:c?.docx')] })).files[0].name));
});
test('draft assignment: create as DRAFT, set up its folder, upload there, attach each file as a resource', async () => {
  const m = mock();
  const body = { action: 'upload', confirm: true, kind: 'assignment', classId: CLS, title: 'Water cycle worksheet', instructions: 'Do it', files: [FILE('ws.docx'), FILE('slides.pptx'), FILE('list.csv', 'a,b')] };
  const r = await run(postReq(body, session({}, ASSIGN_SCOPE)), m); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.status, 'draft'); assert.equal(j.assignmentId, ASG); assert.match(j.message, /Drafts/);
  const g = m.calls.filter((c) => c.url.startsWith('https://graph'));
  assert.deepEqual(g.map((c) => c.method + ' ' + c.url.replace('https://graph.microsoft.com/v1.0', '').replace(/\/shares\/.*\/driveItem/, '/shares/X/driveItem').replace(/ITEM-\d+/, 'ITEM')).slice(0, 3), [`POST /education/classes/${CLS}/assignments`, `POST /education/classes/${CLS}/assignments/${ASG}/setUpResourcesFolder`, 'GET /shares/X/driveItem']);
  const create = JSON.parse(g[0].o.body); assert.equal(create.status, 'draft'); assert.equal(create.allowStudentsToAddResourcesToSubmission, false); assert.equal(create.displayName, 'Water cycle worksheet');
  assert.ok(g[2].url.includes('/shares/u!' + Buffer.from('https://sp.test/Assignments/Science').toString('base64').replace(/=+$/, '')));
  const puts = g.filter((c) => c.method === 'PUT'); assert.equal(puts.length, 3); assert.ok(puts.every((c) => c.url.includes('/drives/RDRIVE/items/RFOLDER:/') && c.url.includes('conflictBehavior=rename')));
  const res = g.filter((c) => c.url.endsWith('/resources')).map((c) => JSON.parse(c.o.body));
  assert.deepEqual(res.map((x) => x.resource['@odata.type']), ['#microsoft.graph.educationWordResource', '#microsoft.graph.educationPowerPointResource', '#microsoft.graph.educationFileResource']);
  assert.ok(res.every((x) => x.distributeForStudentWork === false && /^https:\/\/graph\.microsoft\.com\/v1\.0\/drives\/RDRIVE\/items\/ITEM-\d+$/.test(x.resource.fileUrl)));
  assert.ok(!g.some((c) => /publish|\/assign$|\/messages/.test(c.url)), 'never publishes');
});
test('a failed assignment run can resume on the same draft instead of creating another', async () => {
  const m = mock({ route: (u) => (u.includes('/shares/') ? OK({ error: {} }, 403) : null) });
  const r = await run(postReq({ action: 'upload', confirm: true, kind: 'assignment', classId: CLS, title: 'T', files: [FILE()] }, session({}, ASSIGN_SCOPE)), m); const j = await r.json();
  assert.equal(j.ok, false); assert.equal(j.assignmentId, ASG);
  const m2 = mock();
  await run(postReq({ action: 'upload', confirm: true, kind: 'assignment', classId: CLS, title: 'T', assignmentId: ASG, files: [FILE()] }, session({}, ASSIGN_SCOPE)), m2);
  assert.ok(!m2.calls.some((c) => c.method === 'POST' && /\/assignments$/.test(c.url)), 'no second assignment');
});
test('throttling: waits for Retry-After and retries a bounded number of times', async () => {
  let n = 0; const waits = [];
  const m = mock({ route: (u) => (u.includes('/me/joinedTeams') ? (++n < 3 ? OK({}, 429, { 'retry-after': '2' }) : null) : null) });
  const r = await run(postReq({ action: 'teams' }, session()), m, { sleep: async (ms) => { waits.push(ms); } });
  assert.equal((await r.json()).ok, true); assert.deepEqual(waits, [2000, 2000]);
  let k = 0; const always = mock({ route: (u) => (u.includes('/me/joinedTeams') ? (k++, OK({}, 429)) : null) });
  const r2 = await run(postReq({ action: 'teams' }, session()), always); assert.equal(r2.status, 429); assert.equal(k, 3); assert.match((await r2.json()).error, /busy/i);
});
test('Microsoft errors are shown in plain words and never leak tokens', async () => {
  for (const [st, re] of [[403, /did not allow|approve/], [404, /not found/], [401, /expired/]]) {
    const m = mock({ route: (u) => (u.includes('/me/joinedTeams') ? OK({ error: { code: 'x', message: 'secret AT token' } }, st) : null) });
    const r = await run(postReq({ action: 'teams' }, session()), m); const t = await r.text(); assert.match(t, re); assert.ok(!/secret|AT token|RT1/.test(t));
  }
  const expired = mock({ route: (u) => (u.includes('/oauth2/v2.0/token') ? OK({ error: 'invalid_grant', error_description: 'AADSTS65001 consent required' }, 400) : null) });
  const r = await run(postReq({ action: 'teams' }, session()), expired); assert.equal(r.status, 401); assert.match((await r.json()).error, /administrator|expired/);
});
test('admission queue is applied to every Graph action', async () => {
  const busy = async () => ({ ok: false });
  const r = await run(postReq({ action: 'teams' }, session()), mock(), { admission: busy }); assert.equal(r.status, 429);
});
