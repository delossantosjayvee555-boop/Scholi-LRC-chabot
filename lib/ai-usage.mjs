/** Librarian view of the AI allowances (Groq pool and provider order). The PIN is checked on the server for every request.
 *  POST /api/ai-usage  { action: 'status' }   header x-admin-pin
 *  Returns counts, health and the provider order. Never returns key material. */
import { send, readJson } from '../images/http.mjs';
import { createAdminGate } from '../security/admin-gate.mjs';
import { groqStatus } from '../groq-pool.mjs';
import { providerOrder } from '../ai-text.mjs';
export const config = { maxDuration: 10 };
const fails = new Map();
const gate = createAdminGate({ local: fails, maxFails: 8, scope: 'ai-usage' });
export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return send(res, 405, { ok: false, error: 'Use POST.' }); }
  let body; try { body = await readJson(req, 2000); } catch (e) { return send(res, e.status || 400, { ok: false, error: e.message }); }
  const auth = await gate(req, process.env.ADMIN_PIN || '');
  if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
  if (String(body.action || 'status') !== 'status') return send(res, 400, { ok: false, error: 'Unknown action.' });
  return send(res, 200, {
    ok: true, order: providerOrder(), groq: groqStatus(),
    notes: [
      'Groq limits apply per organization and per model: keys from one organization share an allowance.',
      'Counters are per server instance unless Redis (Upstash/KV) is connected; the provider’s own 429 answers are always honoured.',
    ],
  });
}
