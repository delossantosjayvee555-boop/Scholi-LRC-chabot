/**
 * Librarian controls for visuals. The PIN is checked here on the server for every privileged action.
 * POST /api/visual-admin  { action }
 *   public (rate limited):  report { image_id, reason }
 *   PIN (x-admin-pin):      get | save { settings } | queue | review { image_id, decision: approve|reject } | usage
 */
import { send, limiter, readJson } from '../images/http.mjs';
import { createAdminGate } from '../security/admin-gate.mjs';
import * as store from '../images/store.mjs';
export const config = { maxDuration: 15 };
const reportLimit = limiter('report', 10); const fails = new Map();
const gate = createAdminGate({ local: fails, maxFails: 8, scope: 'visual-admin' });
const ID = /^img_[a-f0-9]{16}$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return send(res, 405, { ok: false, error: 'Use POST.' }); }
  let body; try { body = await readJson(req, 8000); } catch (e) { return send(res, e.status || 400, { ok: false, error: e.message }); }
  const action = String(body.action || '');
  if (action === 'report') {
    if (reportLimit(req)) return send(res, 429, { ok: false, error: 'Too many reports. Please try again later.' });
    if (!ID.test(String(body.image_id))) return send(res, 400, { ok: false, error: 'Unknown image.' });
    const settings = await store.getSettings();
    const n = await store.reportImage(body.image_id, String(body.reason || 'flagged').replace(/[\u0000-\u001f]/g, ' ').slice(0, 200), settings.reportsToHide);
    return send(res, 200, { ok: true, reports: n, hidden: n >= settings.reportsToHide });
  }
  const auth = await gate(req, process.env.ADMIN_PIN || '');
  if (!auth.ok) return send(res, auth.status, { ok: false, error: auth.error });
  if (action === 'get') return send(res, 200, { ok: true, settings: await store.getSettings(), persistent: store.hasRedis() });
  if (action === 'save') return send(res, 200, { ok: true, settings: await store.saveSettings(body.settings || {}) });
  if (action === 'usage') return send(res, 200, { ok: true, usage: await store.usage() });
  if (action === 'queue') return send(res, 200, { ok: true, queue: await store.reportedQueue() });
  if (action === 'review') {
    if (!ID.test(String(body.image_id)) || !['approve', 'reject'].includes(body.decision)) return send(res, 400, { ok: false, error: 'Bad request.' });
    await store.reviewImage(body.image_id, body.decision); return send(res, 200, { ok: true });
  }
  return send(res, 400, { ok: false, error: 'Unknown action.' });
}
