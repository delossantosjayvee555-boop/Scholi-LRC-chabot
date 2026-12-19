/**
 * Microsoft Teams export for the Teacher's Toolkit: /api/teacher/microsoft (one two-part path).
 *   GET                         status (never calls Microsoft)
 *   GET ?action=login&workflow=files|assignment[&mode=popup]   starts Entra sign-in (authorization code + PKCE)
 *   GET ?code=&state=           sign-in callback
 *   POST {action: teams|channels|classes|upload|disconnect}   needs the signed-in cookie; same-origin only
 * Tokens never reach the browser: the refresh token lives in an AES-256-GCM sealed, HttpOnly cookie. No database.
 * Nothing is published, posted or shared: files go to a channel's Files folder, or into a DRAFT assignment.
 * Uses Microsoft Graph v1.0 only, delegated permissions only, a single school tenant (tid is checked).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { admit, boundedJson, busyResponse, sameOrigin } from './admission.mjs';

const env = (k) => (typeof process !== 'undefined' && process.env && process.env[k]) || '';
export const REQUIRED_ENV = ['MS_TEAMS_EXPORT_ENABLED', 'MS_ENTRA_TENANT_ID', 'MS_ENTRA_CLIENT_ID', 'MS_ENTRA_CLIENT_SECRET', 'MS_ENTRA_REDIRECT_URI', 'MS_SESSION_SECRET'];
const BASE = ['openid', 'profile', 'offline_access'];
export const SCOPES = {
  workspace: ['User.Read'],
  files: ['User.Read', 'Team.ReadBasic.All', 'Channel.ReadBasic.All', 'Files.ReadWrite.All'],
  assignment: ['User.Read', 'EduRoster.ReadBasic', 'EduAssignments.ReadWrite', 'Files.ReadWrite.All']
};
const TABS = ['today', 'plan', 'bow', 'finder', 'materials', 'tests', 'check', 'reflect', 'room', 'notes', 'cloud'];
const EXT = { docx: 'educationWordResource', pptx: 'educationPowerPointResource', xlsx: 'educationExcelResource', pdf: 'educationFileResource', zip: 'educationFileResource', md: 'educationFileResource', html: 'educationFileResource', txt: 'educationFileResource', csv: 'educationFileResource' };
const MAX_TOTAL = 3_000_000, MAX_FILES = 6, TIMEOUT = 20000;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHANNEL = /^19:[\w.@-]{4,200}$/;
const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (error, status = 400, extra = {}) => json({ ok: false, error, ...extra }, status);
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function config(getEnv = env) {
  const c = { enabled: getEnv('MS_TEAMS_EXPORT_ENABLED') === 'true', tenant: getEnv('MS_ENTRA_TENANT_ID'), clientId: getEnv('MS_ENTRA_CLIENT_ID'), secret: getEnv('MS_ENTRA_CLIENT_SECRET'), redirect: getEnv('MS_ENTRA_REDIRECT_URI'), session: getEnv('MS_SESSION_SECRET'), domain: getEnv('MS_ALLOWED_EMAIL_DOMAIN').toLowerCase().replace(/^@/, '') };
  const missing = REQUIRED_ENV.filter((k) => !getEnv(k));
  const problems = [];
  if (c.tenant && !GUID.test(c.tenant)) problems.push('MS_ENTRA_TENANT_ID must be the school tenant GUID (not "common" or "organizations").');
  if (c.session && c.session.length < 32) problems.push('MS_SESSION_SECRET must be at least 32 characters.');
  if (c.redirect && !/^https:\/\/[^/]+\/api\/teacher\/microsoft$/.test(c.redirect)) problems.push('MS_ENTRA_REDIRECT_URI must be https://<your-site>/api/teacher/microsoft.');
  return { ...c, missing, problems, ok: c.enabled && !missing.length && !problems.length };
}

/* ---------- sealed cookies ---------- */
const keyOf = (secret) => createHash('sha256').update('scholi-ms|' + secret).digest();
export function seal(obj, secret) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64url');
}
export function unseal(text, secret) {
  try {
    const b = Buffer.from(String(text || ''), 'base64url');
    if (b.length < 30) return null;
    const d = createDecipheriv('aes-256-gcm', keyOf(secret), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}
const cookieOf = (request, name) => { const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? m[1] : ''; };
const setCookie = (name, value, maxAge) => `${name}=${value}; Path=/api/teacher; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const SESSION = 'scholi_ms', TX = 'scholi_ms_tx';

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const claims = (jwt) => { try { return JSON.parse(Buffer.from(String(jwt).split('.')[1], 'base64url').toString('utf8')); } catch { return null; } };
const scopeText = (wf) => [...BASE, ...SCOPES[wf]].join(' ');
const covers = (granted, wf) => SCOPES[wf].every((s) => String(granted || '').toLowerCase().split(/\s+/).includes(s.toLowerCase()));

/* ---------- Entra ---------- */
async function tokenCall(cfg, params, f) {
  const body = new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.secret, ...params });
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), TIMEOUT);
  try {
    const r = await f(`https://login.microsoftonline.com/${cfg.tenant}/oauth2/v2.0/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body, redirect: 'error', signal: ac.signal });
    return { ok: r.ok, j: await r.json().catch(() => ({})) };
  } catch { return { ok: false, j: { error: 'network' } }; } finally { clearTimeout(t); }
}
function startLogin(request, cfg, url) {
  const workflow = SCOPES[url.searchParams.get('workflow')] ? url.searchParams.get('workflow') : 'files';
  const tab = TABS.includes(url.searchParams.get('tab')) ? url.searchParams.get('tab') : 'today';
  const verifier = b64url(randomBytes(48)), state = b64url(randomBytes(24)), nonce = b64url(randomBytes(24));
  const q = new URLSearchParams({ client_id: cfg.clientId, response_type: 'code', redirect_uri: cfg.redirect, response_mode: 'query', scope: scopeText(workflow), state, nonce, code_challenge: b64url(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', prompt: 'select_account' });
  const headers = new Headers({ location: `https://login.microsoftonline.com/${cfg.tenant}/oauth2/v2.0/authorize?${q}`, 'cache-control': 'no-store' });
  headers.append('set-cookie', setCookie(TX, seal({ state, verifier, nonce, workflow, tab, popup: url.searchParams.get('mode') === 'popup', exp: Date.now() + 600000 }, cfg.session), 600));
  return new Response(null, { status: 302, headers });
}
async function callback(request, cfg, url, f, now) {
  const tx = unseal(cookieOf(request, TX), cfg.session);
  const done = (qs, tab, popup, cookies) => { const h = new Headers({ location: `/teacher.html?${qs}${popup ? '&mode=popup' : ''}#${tab || 'today'}`, 'cache-control': 'no-store' }); for (const c of cookies) h.append('set-cookie', c); return new Response(null, { status: 302, headers: h }); };
  const clearTx = setCookie(TX, '', 0);
  if (!tx || tx.exp < now() || tx.state !== url.searchParams.get('state')) return done('ms=error&why=state', tx && tx.tab, tx && tx.popup, [clearTx]);
  if (url.searchParams.get('error')) return done('ms=error&why=' + (/consent|access_denied/i.test(url.searchParams.get('error') + url.searchParams.get('error_description')) ? 'consent' : 'denied'), tx.tab, tx.popup, [clearTx]);
  const code = url.searchParams.get('code');
  if (!code) return done('ms=error&why=denied', tx.tab, tx.popup, [clearTx]);
  const t = await tokenCall(cfg, { grant_type: 'authorization_code', code, redirect_uri: cfg.redirect, code_verifier: tx.verifier, scope: scopeText(tx.workflow) }, f);
  if (!t.ok || !t.j.refresh_token || !t.j.id_token) return done('ms=error&why=token', tx.tab, tx.popup, [clearTx]);
  const c = claims(t.j.id_token);
  if (!c || c.aud !== cfg.clientId || c.tid !== cfg.tenant || c.nonce !== tx.nonce || !(c.exp * 1000 > now()) || !String(c.iss || '').includes(cfg.tenant)) return done('ms=error&why=tenant', tx.tab, tx.popup, [clearTx]);
  const upn = String(c.preferred_username || c.upn || c.email || '');
  if (cfg.domain && !upn.toLowerCase().endsWith('@' + cfg.domain)) return done('ms=error&why=domain', tx.tab, tx.popup, [clearTx]);
  const value = seal({ rt: t.j.refresh_token, tid: c.tid, name: String(c.name || '').slice(0, 80), upn: upn.slice(0, 120), oid: c.oid, scope: t.j.scope || '', exp: now() + 8 * 3600000 }, cfg.session);
  if (value.length > 3800) return done('ms=error&why=token', tx.tab, tx.popup, [clearTx]);
  return done('ms=connected', tx.tab, tx.popup, [clearTx, setCookie(SESSION, value, 8 * 3600)]);
}

/* ---------- Graph ---------- */
const safeName = (n) => String(n || '').replace(/[\\/:*?"<>|#%\u0000-\u001f]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 120);
const extOf = (n) => (String(n).toLowerCase().match(/\.([a-z0-9]{2,5})$/) || [])[1] || '';
const friendly = (status, j) => {
  const code = j && j.error && j.error.code;
  if (status === 401) return 'Your Microsoft sign-in expired. Connect again.';
  if (status === 403) return 'Microsoft did not allow this. Your school may need to approve the app, or you may not have rights in this team or class.';
  if (status === 404) return 'That team, channel or class was not found.';
  if (status === 409 || code === 'nameAlreadyExists') return 'A file with that name already exists there. Nothing was changed.';
  if (status === 429 || status === 503) return 'Microsoft is busy. Try again in a minute.';
  return 'Microsoft returned an error (' + status + ').';
};
function makeGraph(f, access, sleep) {
  return async function graph(method, path, { body, raw, query = '', type } = {}) {
    for (let attempt = 0; ; attempt++) {
      const ac = new AbortController(), t = setTimeout(() => ac.abort(), TIMEOUT);
      let res;
      try {
        res = await f('https://graph.microsoft.com/v1.0' + path + query, { method, headers: { authorization: 'Bearer ' + access, accept: 'application/json', ...(body !== undefined || raw ? { 'content-type': raw ? (type || 'application/octet-stream') : 'application/json' } : {}) }, body: raw ? raw : body !== undefined ? JSON.stringify(body) : undefined, redirect: 'error', signal: ac.signal });
      } catch { return { ok: false, status: 0, json: null }; } finally { clearTimeout(t); }
      if ((res.status === 429 || res.status === 503) && attempt < 2) { await sleep(Math.min(5, Number(res.headers.get('retry-after')) || 1 + attempt * 2) * 1000); continue; }
      return { ok: res.ok, status: res.status, json: await res.json().catch(() => null) };
    }
  };
}
async function access(cfg, session, wf, f) {
  if (!covers(session.scope, wf)) return { code: 'needs_login', error: 'Connect your school account for this kind of export first.' };
  const t = await tokenCall(cfg, { grant_type: 'refresh_token', refresh_token: session.rt, scope: scopeText(wf) }, f);
  if (!t.ok) return { code: 'needs_login', error: /consent/i.test(t.j.error_description || '') ? 'Your school has not approved this permission yet. Ask your IT administrator to grant consent.' : 'Your Microsoft sign-in expired. Connect again.' };
  return { token: t.j.access_token, rt: t.j.refresh_token || session.rt };
}

export function checkUpload(body) {
  if (!body || body.confirm !== true) return { error: 'Confirm the destination before uploading.' };
  const kind = body.kind === 'assignment' ? 'assignment' : body.kind === 'channel' ? 'channel' : '';
  if (!kind) return { error: 'Choose a channel or a draft assignment.' };
  const list = Array.isArray(body.files) ? body.files : [];
  if (!list.length || list.length > MAX_FILES) return { error: 'Send one to ' + MAX_FILES + ' files.' };
  let total = 0;
  const files = [];
  for (const x of list) {
    const name = safeName(x && x.fileName), ext = extOf(name), data = String((x && x.contentBase64) || '');
    if (!name || !EXT[ext]) return { error: 'File type not allowed: ' + (name || 'no name') + '. Use ' + Object.keys(EXT).join(', ') + '.' };
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return { error: name + ' is not valid file data.' };
    const bytes = Buffer.from(data, 'base64'); total += bytes.length;
    files.push({ name, ext, bytes });
  }
  if (total > MAX_TOTAL) return { error: 'Files are too large to send together (limit 3 MB). Send fewer files or download and upload them in Teams.' };
  const answers = !!body.containsAnswers || files.some((x) => /answer[-_ ]?key|teacher[-_ ]only/i.test(x.name));
  if (kind === 'assignment' && answers) return { error: 'Answer keys cannot be attached to an assignment: learners can open them once it is published.' };
  if (answers && body.confirmAnswers !== true) return { error: 'These files contain answers. Confirm that the channel is visible to teachers only.' };
  if (kind === 'channel') {
    if (!GUID.test(String(body.teamId))) return { error: 'Choose a team.' };
    if (!CHANNEL.test(String(body.channelId))) return { error: 'Choose a channel.' };
    return { kind, files, teamId: body.teamId, channelId: body.channelId, conflict: ['fail', 'replace', 'rename'].includes(body.conflict) ? body.conflict : 'fail' };
  }
  if (!GUID.test(String(body.classId))) return { error: 'Choose a class.' };
  const title = String(body.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!title) return { error: 'Give the draft assignment a title.' };
  if (body.assignmentId !== undefined && !GUID.test(String(body.assignmentId))) return { error: 'Bad assignment id.' };
  return { kind, files, classId: body.classId, title, assignmentId: body.assignmentId, instructions: String(body.instructions || '').slice(0, 2000) };
}

async function uploadFile(graph, driveId, parentId, file, conflict) {
  const r = await graph('PUT', `/drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(parentId)}:/${encodeURIComponent(file.name)}:/content`, { raw: file.bytes, query: '?@microsoft.graph.conflictBehavior=' + conflict });
  return r;
}
async function toChannel(graph, job) {
  const folder = await graph('GET', `/teams/${job.teamId}/channels/${encodeURIComponent(job.channelId)}/filesFolder`);
  if (!folder.ok || !folder.json || !folder.json.id || !(folder.json.parentReference || {}).driveId) return { error: friendly(folder.status, folder.json), status: folder.status };
  const results = [];
  for (const file of job.files) {
    const r = await uploadFile(graph, folder.json.parentReference.driveId, folder.json.id, file, job.conflict);
    if (r.ok && r.json && r.json.webUrl) results.push({ name: file.name, ok: true, webUrl: r.json.webUrl, id: r.json.id });
    else results.push({ name: file.name, ok: false, error: friendly(r.status, r.json) });
  }
  return { results, folderUrl: folder.json.webUrl || '' };
}
const sharesId = (url) => 'u!' + Buffer.from(url).toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
async function toAssignment(graph, job) {
  const cid = job.classId;
  let aid = job.assignmentId;
  if (!aid) {
    const a = await graph('POST', `/education/classes/${cid}/assignments`, { body: { displayName: job.title, instructions: { content: job.instructions, contentType: 'text' }, status: 'draft', assignTo: { '@odata.type': '#microsoft.graph.educationAssignmentClassRecipient' }, allowStudentsToAddResourcesToSubmission: false } });
    if (!a.ok || !a.json || !a.json.id) return { error: friendly(a.status, a.json), status: a.status };
    aid = a.json.id;
  }
  const part = { assignmentId: aid };
  const setup = await graph('POST', `/education/classes/${cid}/assignments/${aid}/setUpResourcesFolder`, { body: {} });
  let folderUrl = setup.ok && setup.json && setup.json.resourcesFolderUrl;
  if (!folderUrl) { const g = await graph('GET', `/education/classes/${cid}/assignments/${aid}`); folderUrl = g.ok && g.json && g.json.resourcesFolderUrl; }
  if (!folderUrl) return { error: 'The draft assignment was created, but Teams did not give a files folder. Open it in Teams and attach the files yourself.', ...part };
  const item = await graph('GET', `/shares/${sharesId(folderUrl)}/driveItem`);
  if (!item.ok || !item.json || !item.json.id || !(item.json.parentReference || {}).driveId) return { error: 'The draft assignment exists, but its files folder could not be opened. ' + friendly(item.status, item.json), ...part, status: item.status };
  const driveId = item.json.parentReference.driveId, results = [];
  for (const file of job.files) {
    const up = await uploadFile(graph, driveId, item.json.id, file, 'rename');
    if (!(up.ok && up.json && up.json.id)) { results.push({ name: file.name, ok: false, error: friendly(up.status, up.json) }); continue; }
    const res = await graph('POST', `/education/classes/${cid}/assignments/${aid}/resources`, { body: { distributeForStudentWork: false, resource: { '@odata.type': '#microsoft.graph.' + EXT[file.ext], displayName: file.name, fileUrl: `https://graph.microsoft.com/v1.0/drives/${driveId}/items/${up.json.id}` } } });
    results.push(res.ok ? { name: file.name, ok: true, webUrl: up.json.webUrl, id: up.json.id } : { name: file.name, ok: false, error: 'Uploaded, but could not attach to the assignment. ' + friendly(res.status, res.json) });
  }
  return { results, ...part, folderUrl: item.json.webUrl || '' };
}

/** The signed-in school teacher for other teacher routes: tenant-checked identity from the sealed cookie, or null. */
export function readSession(request, getEnv = env, now = Date.now) {
  const cfg = config(getEnv);
  if (!cfg.ok) return null;
  const s = unseal(cookieOf(request, SESSION), cfg.session);
  if (!s || !(s.exp > now()) || s.tid !== cfg.tenant || !GUID.test(String(s.oid || ''))) return null;
  return { tid: s.tid, oid: s.oid, name: s.name || '', upn: s.upn || '' };
}

export async function teacherMicrosoft(request, { getEnv = env, fetchImpl = fetch, admission = admit, sleep = defaultSleep, now = Date.now } = {}) {
  const url = new URL(request.url), cfg = config(getEnv);
  if (request.method === 'GET') {
    if (!cfg.ok) {
      if (url.searchParams.get('action') === 'login') return fail('Teams export is not set up on this site.', 503);
      return json({ ok: true, configured: false, connected: false, missing: cfg.enabled ? cfg.missing : REQUIRED_ENV.filter((k) => !getEnv(k)), problems: cfg.problems, message: 'Teams export is not switched on for this site yet. Download the file, then upload it in Teams under the class channel > Files, or attach it to a draft assignment yourself.' });
    }
    if (url.searchParams.get('action') === 'login') return startLogin(request, cfg, url);
    if (url.searchParams.get('state') && (url.searchParams.get('code') || url.searchParams.get('error'))) return callback(request, cfg, url, fetchImpl, now);
    const s = unseal(cookieOf(request, SESSION), cfg.session);
    const live = s && s.exp > now() ? s : null;
    return json({ ok: true, configured: true, connected: !!live, account: live ? { name: live.name, upn: live.upn } : null, workflows: live ? { files: covers(live.scope, 'files'), assignment: covers(live.scope, 'assignment'), workspace: covers(live.scope, 'workspace') } : { files: false, assignment: false, workspace: false }, message: live ? 'Connected.' : 'Connect your school Microsoft account to export.' });
  }
  if (request.method !== 'POST') return fail('Use GET or POST.', 405);
  if (!sameOrigin(request)) return fail('Cross-site requests are not allowed.', 403);
  if (!cfg.ok) return fail('Teams export is not set up on this site.', 503);
  let body;
  try { body = await boundedJson(request, 4_300_000); } catch (e) { return fail(e.message, e.status); }
  const session = unseal(cookieOf(request, SESSION), cfg.session);
  if (body.action === 'disconnect') return json({ ok: true }, 200, { 'set-cookie': setCookie(SESSION, '', 0) });
  if (!session || session.exp <= now()) return fail('Connect your school account first.', 401, { code: 'needs_login' });
  const wf = body.action === 'classes' || body.kind === 'assignment' ? 'assignment' : 'files';
  const slot = await admission(request, 'teacher');
  if (!slot.ok) return busyResponse(slot);
  try {
    let job = null;
    if (body.action === 'upload') { job = checkUpload(body); if (job.error) return fail(job.error); }
    else if (!['teams', 'channels', 'classes'].includes(body.action)) return fail('Unknown action.');
    const a = await access(cfg, session, wf, fetchImpl);
    if (a.error) return fail(a.error, 401, { code: a.code });
    const graph = makeGraph(fetchImpl, a.token, sleep);
    const cookie = a.rt !== session.rt ? { 'set-cookie': setCookie(SESSION, seal({ ...session, rt: a.rt }, cfg.session), 8 * 3600) } : {};
    if (body.action === 'teams') { const r = await graph('GET', '/me/joinedTeams?$select=id,displayName'); return r.ok ? json({ ok: true, teams: (r.json.value || []).slice(0, 200).map((t) => ({ id: t.id, name: t.displayName })) }, 200, cookie) : fail(friendly(r.status, r.json), r.status || 502); }
    if (body.action === 'channels') {
      if (!GUID.test(String(body.teamId))) return fail('Choose a team.');
      const r = await graph('GET', `/teams/${body.teamId}/channels?$select=id,displayName,membershipType`);
      return r.ok ? json({ ok: true, channels: (r.json.value || []).slice(0, 200).map((c) => ({ id: c.id, name: c.displayName, type: c.membershipType })) }, 200, cookie) : fail(friendly(r.status, r.json), r.status || 502);
    }
    if (body.action === 'classes') { const r = await graph('GET', '/education/me/classes?$select=id,displayName'); return r.ok ? json({ ok: true, classes: (r.json.value || []).slice(0, 200).map((c) => ({ id: c.id, name: c.displayName })) }, 200, cookie) : fail(friendly(r.status, r.json), r.status || 502); }
    const out = job.kind === 'channel' ? await toChannel(graph, job) : await toAssignment(graph, job);
    if (out.error) return fail(out.error, out.status && out.status >= 400 ? out.status : 502, { assignmentId: out.assignmentId, code: out.status === 401 ? 'needs_login' : undefined });
    const okAll = out.results.every((x) => x.ok);
    return json({ ok: okAll, partial: !okAll && out.results.some((x) => x.ok), kind: job.kind, status: job.kind === 'assignment' ? 'draft' : 'uploaded', assignmentId: out.assignmentId, folderUrl: out.folderUrl, results: out.results, message: job.kind === 'assignment' ? 'Draft assignment saved. Open Teams, Assignments, Drafts, to review and publish it yourself.' : 'Uploaded to the channel Files folder. Nothing was posted to the channel.' }, okAll ? 200 : out.results.some((x) => x.ok) ? 207 : 422, cookie);
  } finally { slot.release(); }
}
