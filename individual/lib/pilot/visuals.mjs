/**
 * ScholiNexus visual learning (unified pipeline, step 8).
 * POST /api/visuals { text, history:[{role,content}] }
 * Returns license-verified open-access images (with attribution) and/or an offer to draw an original labelled diagram.
 * Answers never depend on this route: if it fails, the text answer stands.
 */
import { buildVisuals } from '../pipeline/visuals.mjs';
import { send, limiter, readJson } from '../images/http.mjs';
export const config = { maxDuration: 30 };
const limited = limiter('visuals', Number(process.env.VISUALS_RATE_PER_MIN) || 40);
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return send(res, 405, { ok: false, error: 'Use POST.' }); }
  if (limited(req)) return send(res, 429, { ok: false, error: 'Please wait a moment before asking for another visual.' });
  let body; try { body = await readJson(req); } catch (e) { return send(res, e.status || 400, { ok: false, error: e.message }); }
  const text = clean(body.text, 600);
  if (text.length < 3) return send(res, 400, { ok: false, error: 'Missing question.' });
  const history = (Array.isArray(body.history) ? body.history : []).slice(-8).map((m) => ({ role: m?.role === 'assistant' ? 'assistant' : 'user', content: clean(m?.content, 800) })).filter((m) => m.content);
  try {
    const r = await buildVisuals({ text, history, audience:body.audience==='teacher'?'teacher':'learner', noAI:body.noAI===true, preferOpen:body.preferOpen===true });
    return send(res, 200, { ok: true, ...r });
  } catch (e) {
    return send(res, 200, { ok: true, needed: false, visuals: [], generate: null, reason: 'visuals-unavailable' });
  }
}
