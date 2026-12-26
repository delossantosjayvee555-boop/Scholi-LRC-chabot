#!/usr/bin/env node
/** Load test that behaves like a school computer lab: every virtual student shares ONE IP address (as they do behind a school router).
 *
 *  Simulation (no network, safe to run anywhere):   node scripts/load-test.mjs --users 20 --seconds 30
 *  Real preview deployment, from a lab computer:   node scripts/load-test.mjs --url https://YOUR-PREVIEW.vercel.app --users 20 --seconds 60 --think 8000
 *
 *  Options: --users N (default 20)  --seconds N (30)  --think MS average pause between a student's questions (8000; 0 = stress)
 *           --max-requests N stop after N requests in total (default 150 with --url, to cap AI spend)
 *           --ai-latency MS simulated AI provider delay (1800)  --legacy-limits  re-run with the old per-IP limits (60/min per IP, 180/min total, 24 in flight)
 *  Almost every question (catalog and library questions included) is answered through the AI provider when one is configured,
 *  so a --url run makes real AI calls: keep --max-requests small. Only a few curated topics are answered without the AI.
 *  The simulation mocks the AI provider and the Redis/research services; it measures this code, not Vercel, OpenAI or Upstash. */
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] === undefined || args[i + 1].startsWith('--') ? true : args[i + 1]); };
const URL_BASE = opt('url', ''), USERS = +opt('users', 20), SECONDS = +opt('seconds', 30), THINK = +opt('think', 8000);
const MAX_REQ = +opt('max-requests', URL_BASE ? 150 : Infinity), AI_LAT = +opt('ai-latency', 1800), LEGACY = !!opt('legacy-limits', false);
// Simulation only. Force one request per user even under event-loop saturation.
const burst = !URL_BASE && args.includes('--burst');
const SCHOOL_IP = '203.0.113.7';
const CATALOG = ['Do you have books about volcanoes?', 'Find Harry Potter books', 'books by Rick Riordan', 'Where is the reference section?', 'What are the library hours?', 'How many books can I borrow?', 'Do you have books about the Philippines?', 'books about dinosaurs for grade 3'];
const GENERAL = ['Explain photosynthesis for a grade 5 student', 'What is the difference between weather and climate?', 'Help me understand fractions with an example', 'How does the water cycle work?', 'Why do we have seasons?'];

let call;
if (URL_BASE) {
  call = async (q) => { const r = await fetch(URL_BASE.replace(/\/$/, '') + '/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: q }] }) }); await r.text(); return r.status; };
} else {
  if (LEGACY) Object.assign(process.env, { SCHOLI_IP_RATE_PER_MIN: '60', SCHOLI_GLOBAL_RATE_PER_MIN: '180', SCHOLI_INSTANCE_CONCURRENCY: '24' });
  Object.assign(process.env, { OPENAI_API_KEY: 'sim', OPENAI_MODEL: 'sim', SCHOLI_AI_PRIMARY: 'openai' });
  // Synthetic sessions exercise guardChat without touching any live datastore.
  Object.assign(process.env, {UPSTASH_REDIS_REST_URL:'https://redis.invalid', UPSTASH_REDIS_REST_TOKEN:'fixture', SCHOLI_PHASE9_PLATFORM:'off', SCHOLI_AI_ORDER:'openai'});

  globalThis.fetch = async (u, o) => {
    const s = String(u?.url || u);
    if (s.includes('api.openai.com')) { await new Promise((r) => setTimeout(r, AI_LAT * (0.6 + Math.random() * 0.8))); return Response.json({ output_text: 'Simulated answer. '.repeat(20) }); }
    if (s === 'https://redis.invalid/multi-exec') {
      return Response.json(JSON.parse(o.body).map(([cmd,key])=>({result:cmd==='GET'?key.slice(-16)+'@example.org':1})));
    }
    return new Response('{}', { status: 503 }); // research indexes etc. are not part of this measurement
  };
  const { POST } = await import('../api/gateway.mjs');
  call = async (q,id) => { const r = await POST(new Request('https://school.test/api/ask', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': SCHOOL_IP, cookie:'__Host-scholi-chat='+id.toString(16).padStart(64,'0') }, body: JSON.stringify({ messages: [{ role: 'user', content: q }] }) })); await r.text(); return r.status; };
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const lat = [], status = {}; let sent = 0; const end = Date.now() + SECONDS * 1000;
async function student(_,id) {
  let first = true;
  await new Promise((r) => setTimeout(r, Math.random() * Math.min(THINK, 3000)));
  while (burst ? first : Date.now() < end) {
    first = false;
    if (sent >= MAX_REQ) break;
    sent++;
    const q = burst ? (id%10<7 ? CATALOG[id%CATALOG.length] : GENERAL[Math.floor(id/10)%GENERAL.length]) : pick(Math.random() < 0.7 ? CATALOG : GENERAL), t0 = performance.now();
    let st; try { st = await call(q,id); } catch (e) { st = 'error:' + (e.cause?.code || e.name); }
    lat.push(performance.now() - t0); status[st] = (status[st] || 0) + 1;
    if (THINK && !burst) await new Promise((r) => setTimeout(r, THINK * (0.5 + Math.random())));
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: USERS }, student));
lat.sort((a, b) => a - b); const q = (p) => Math.round(lat[Math.min(lat.length - 1, Math.floor(p * lat.length))] || 0);
const elapsed = (Date.now() - t0) / 1000, ok = status[200] || 0;
console.log(`\nMode: ${URL_BASE ? 'real deployment ' + URL_BASE : 'in-process simulation' + (LEGACY ? ' (OLD limits)' : '')}   students: ${USERS} sharing one IP   think: ${THINK} ms`);
console.log(`Requests: ${sent} in ${elapsed.toFixed(0)} s (${(sent / elapsed * 60).toFixed(0)}/min)   success: ${ok} (${(100 * ok / Math.max(1, sent)).toFixed(1)}%)`);
console.log('Status codes:', JSON.stringify(status));
if (burst) console.log('Single wave, simulated sessions:', USERS);
if (!URL_BASE) console.log(`Process memory at end: ${Math.round(process.memoryUsage().rss / 1e6)} MB RSS (this machine, not Vercel)`);
console.log(`Latency ms  p50 ${q(.5)}  p95 ${q(.95)}  p99 ${q(.99)}  max ${Math.round(lat[lat.length - 1] || 0)}${URL_BASE ? '' : '   (simulated AI delay about ' + AI_LAT + ' ms is included for AI questions)'}`);
process.exit(sent > 0 && ok === sent ? 0 : 2);
