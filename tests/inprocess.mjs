// In-process load test: N simulated teachers hit the REAL route handlers at once, with fake Microsoft, Supabase and
// literature providers that answer after realistic delays. It measures OUR code (parsing, validation, sealing, queuing in
// the event loop) and memory. It does NOT measure Vercel, the real network, real providers, or Supabase. Admission control
// is stubbed open, so this is a worst case for the handlers. Usage: node tests/load/inprocess.mjs [teachers=300] [rounds=20]
import { teacherResources } from '../../lib/teacher-resources.mjs';
import { teacherMicrosoft, seal } from '../../lib/teacher-microsoft.mjs';
import { teacherWorkspace } from '../../lib/teacher-workspace.mjs';
import { supa } from '../helpers/fake-supabase.mjs';

const N = +process.argv[2] || 300, ROUNDS = +process.argv[3] || 20;
const TID = '11111111-1111-1111-1111-111111111111', TEAM = '33333333-3333-3333-3333-333333333333', CH = '19:abc123def@thread.tacv2', SECRET = 's'.repeat(40);
const ENV = { MS_TEAMS_EXPORT_ENABLED: 'true', MS_ENTRA_TENANT_ID: TID, MS_ENTRA_CLIENT_ID: '22222222-2222-2222-2222-222222222222', MS_ENTRA_CLIENT_SECRET: 'x', MS_ENTRA_REDIRECT_URI: 'https://x.test/api/teacher/microsoft', MS_SESSION_SECRET: SECRET, TEACHER_WORKSPACE_ENABLED: 'true', SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', OPENALEX_API_KEY: 'k', TEACHER_RESOURCE_PROVIDERS: 'crossref,openalex,eric,europepmc,internetarchive,commons', SCHOLI_CONTACT_EMAIL: 'lib@school.test' };
const getEnv = (k) => ENV[k] || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jit = (a, b) => a + Math.random() * (b - a);
const db = supa(15);
const CR = { message: { items: Array.from({ length: 6 }, (_, i) => ({ DOI: '10.1000/x' + i, title: ['Paper ' + i], author: [{ given: 'A', family: 'B' }], issued: { 'date-parts': [[2020]] } })) } };
const ok = (j, s = 200, h = {}) => new Response(JSON.stringify(j), { status: s, headers: { 'content-type': 'application/json', ...h } });
const fetchAll = async (url, o = {}) => {
  url = String(url);
  if (url.startsWith('https://proj.supabase.co')) return db.f(url, o);
  if (url.includes('login.microsoftonline.com')) { await sleep(jit(30, 120)); return ok({ access_token: 'AT', scope: 'x' }); }
  if (url.includes('graph.microsoft.com')) { await sleep(jit(60, 250)); if (url.includes('joinedTeams')) return ok({ value: [{ id: TEAM, displayName: 'T' }] }); if (url.includes('filesFolder')) return ok({ id: 'F', webUrl: 'https://sp.test', parentReference: { driveId: 'D' } }); return ok({ id: 'I', webUrl: 'https://sp.test/f' }, 201); }
  await sleep(jit(80, 700)); // literature providers
  if (url.includes('crossref')) return ok(CR);
  if (url.includes('unpaywall')) return ok({ is_oa: true, best_oa_location: { license: 'cc-by' } });
  return ok({});
};
const open = async () => ({ ok: true, release() {} });
const opts = { getEnv, fetchImpl: fetchAll, admission: open, sleep: async () => {} };
const cookie = (i) => 'scholi_ms=' + seal({ rt: 'RT', tid: TID, oid: '00000000-0000-4000-8000-' + String(i).padStart(12, '0'), name: 'T' + i, upn: `t${i}@ssam.test`, scope: 'openid profile offline_access User.Read Team.ReadBasic.All Channel.ReadBasic.All Files.ReadWrite.All', exp: Date.now() + 36e5 }, SECRET);
const R = (path, method, body, c) => new Request('https://x.test/api/teacher/' + path, { method, headers: { 'content-type': 'application/json', cookie: c }, body: body && JSON.stringify(body) });
const WS = { classes: [{ id: 'c1', days: [1] }], tasks: [], plans: [{ id: 'p', ai: [], versions: [], title: 'x'.repeat(2000) }], notes: Array.from({ length: 40 }, (_, i) => ({ id: 'n' + i, text: 'note '.repeat(60) })), bank: [] };
const docx = Buffer.alloc(120000, 7).toString('base64');

const lat = {}, errs = {};
async function timed(name, fn) {
  const t = performance.now();
  try { const r = await fn(); const good = r.status < 400 || r.status === 409 || r.status === 429 || (name === 'workspace.pull' && r.status === 404); (lat[name] ||= []).push(performance.now() - t); if (!good) errs[name + ' ' + r.status] = (errs[name + ' ' + r.status] || 0) + 1; }
  catch (e) { errs[name + ' threw'] = (errs[name + ' threw'] || 0) + 1; }
}
async function teacher(i) {
  const c = cookie(i); let ver = 0;
  await sleep(jit(0, 1000));
  for (let r = 0; r < ROUNDS; r++) {
    const pick = Math.random();
    if (pick < 0.35) await timed('resources.search', () => teacherResources(R('resources', 'POST', { q: 'reading comprehension ' + (i % 7), kind: ['all', 'article', 'book', 'image'][i % 4] }, c), opts));
    else if (pick < 0.65) await timed('workspace.push', async () => { const x = await teacherWorkspace(R('workspace', 'POST', { action: 'push', data: WS, baseVersion: ver }, c), opts); const j = await x.clone().json(); if (j.version) ver = j.version; return x; });
    else if (pick < 0.8) await timed('workspace.pull', () => teacherWorkspace(new Request('https://x.test/api/teacher/workspace?action=pull', { headers: { cookie: c } }), opts));
    else if (pick < 0.9) await timed('workspace.shared', () => teacherWorkspace(new Request('https://x.test/api/teacher/workspace?action=shared', { headers: { cookie: c } }), opts));
    else if (pick < 0.95) await timed('teams.list', () => teacherMicrosoft(R('microsoft', 'POST', { action: 'teams' }, c), opts));
    else await timed('teams.upload', () => teacherMicrosoft(R('microsoft', 'POST', { action: 'upload', confirm: true, kind: 'channel', teamId: TEAM, channelId: CH, files: [{ fileName: 'w.docx', contentBase64: docx }, { fileName: 'k.pptx', contentBase64: docx }] }, c), opts));
    await sleep(jit(50, 200));
  }
}
const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const rss0 = process.memoryUsage().rss; let peak = rss0; const iv = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 100);
const t0 = performance.now();
await Promise.all(Array.from({ length: N }, (_, i) => teacher(i)));
clearInterval(iv);
const secs = (performance.now() - t0) / 1000, total = Object.values(lat).reduce((a, b) => a + b.length, 0);
console.log(`\n${N} simulated teachers x ${ROUNDS} actions = ${total} requests in ${secs.toFixed(1)}s (${(total / secs).toFixed(0)} req/s)`);
console.log('route'.padEnd(20), 'n'.padStart(6), 'p50'.padStart(8), 'p95'.padStart(8), 'p99'.padStart(8), 'max'.padStart(8), ' (ms, includes the fake backend delay)');
for (const [k, v] of Object.entries(lat).sort()) console.log(k.padEnd(20), String(v.length).padStart(6), pct(v, .5).toFixed(0).padStart(8), pct(v, .95).toFixed(0).padStart(8), pct(v, .99).toFixed(0).padStart(8), Math.max(...v).toFixed(0).padStart(8));
console.log('errors:', Object.keys(errs).length ? errs : 'none');
console.log(`memory: start ${(rss0 / 1048576).toFixed(0)} MB, peak ${(peak / 1048576).toFixed(0)} MB, end ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB; workspaces stored ${db.t.teacher_workspaces.length}`);
const slow = Object.entries(lat).filter(([, v]) => pct(v, .95) > 2000).map(([k]) => k);
if (Object.keys(errs).length || slow.length) { console.log('FAILED thresholds (no errors, p95 < 2000 ms):', slow, errs); process.exit(1); }
console.log('PASSED in-process thresholds (no errors, p95 < 2000 ms). This is handler capacity only, not a statement about production.');
