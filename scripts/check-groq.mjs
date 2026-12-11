#!/usr/bin/env node
/** Live check of your Groq keys and models. Run on a computer with internet and your keys in the environment:
 *      GROQ_API_KEYS="gsk_...,gsk_..." node scripts/check-groq.mjs          (lists which configured models each key can see)
 *      GROQ_API_KEYS="..." node scripts/check-groq.mjs --ping               (also sends one tiny request per key and prints the rate-limit headers)
 *  Keys are never printed (only "key 1", "key 2"). A --ping costs about 30 tokens per key. */
import { readKeys, parseModels } from '../lib/groq-pool.mjs';
const keys = readKeys(process.env), models = parseModels(process.env.GROQ_MODELS), ping = process.argv.includes('--ping');
if (!keys.length) { console.log('No Groq key found. Set GROQ_API_KEYS (comma separated) or GROQ_API_KEY.'); process.exit(1); }
let problems = 0;
for (const [i, key] of keys.entries()) {
  const label = 'key ' + (i + 1);
  try {
    const r = await fetch('https://api.groq.com/openai/v1/models', { headers: { authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(12000) });
    if (!r.ok) { console.log(`FAIL  ${label}: models list returned ${r.status} (${r.status === 401 ? 'key rejected' : 'check status.groq.com'})`); problems++; continue; }
    const ids = new Set(((await r.json()).data || []).map((m) => m.id));
    const missing = models.filter((m) => !ids.has(m.id)).map((m) => m.id);
    console.log(`${missing.length ? 'WARN' : 'PASS'}  ${label}: ${ids.size} models visible${missing.length ? '; NOT available: ' + missing.join(', ') + '  (remove them from GROQ_MODELS or replace)' : '; all configured models are available'}`);
    if (missing.length) problems++;
    if (ping) {
      const small = models.find((m) => m.tier === 'small' && ids.has(m.id)) || models.find((m) => ids.has(m.id));
      if (!small) continue;
      const p = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model: small.id, max_tokens: 8, messages: [{ role: 'user', content: 'Say OK.' }] }), signal: AbortSignal.timeout(15000) });
      const h = (n) => p.headers.get(n) ?? '-';
      console.log(`      ping ${small.id}: HTTP ${p.status}; remaining requests ${h('x-ratelimit-remaining-requests')}, remaining tokens ${h('x-ratelimit-remaining-tokens')}, limit requests ${h('x-ratelimit-limit-requests')}, limit tokens ${h('x-ratelimit-limit-tokens')}`);
      if (!p.ok) problems++;
    }
  } catch (e) { console.log(`NET   ${label}: ${e.message} (could not reach Groq; nothing concluded)`); }
}
console.log('\nReminder: Groq limits are per organization and per model. Keys from one organization share the same allowance.');
process.exit(problems ? 1 : 0);
