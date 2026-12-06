/**
 * Librarian controls for visuals. The PIN is checked here on the server for every privileged action.
 * POST /api/visual-admin  { action }
 *   public (rate limited):  report { image_id, reason }
 *   PIN (x-admin-pin):      get | save { settings } | queue | review { image_id, decision: approve|reject } | usage
 */
import { send, limiter, readJson, pinMatches, clientIp } from '../images/http.mjs';
import * as store from '../images/store.mjs';
export const config = { maxDuration: 15 };
const reportLimit = limiter('report', 10); const fails = new Map();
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
  const pin = process.env.ADMIN_PIN || '';
  if (!pin) return send(res, 503, { ok: false, error: 'ADMIN_PIN is not set in Vercel.' });
  const ip = clientIp(req), now = Date.now(); const recent = (fails.get(ip) || []).filter((t) => now - t < 600000);
  if (recent.length >= 8) return send(res, 429, { ok: false, error: 'Too many wrong PINs. Try again in 10 minutes.' });
  if (!pinMatches(req.headers['x-admin-pin'], pin)) { recent.push(now); fails.set(ip, recent); return send(res, 401, { ok: false, error: 'Wrong PIN.' }); }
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
