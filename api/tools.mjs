import {protectNodeRoute} from '../lib/feature-routes.mjs';
/**
 * ScholiNexus discovery, research and cataloging tools.
 * Route: POST /api/tools  { action, ... }
 */
import { hasAI } from '../lib/ai.mjs';
import { aiText } from '../lib/ai-text.mjs';
import { runTool } from '../lib/tools.mjs';

export const config = { maxDuration: 60 };
const MAX_BODY = 60_000;
const buckets = new Map();

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(JSON.stringify(data));
}
/* A whole school often shares one network address, so the limit is generous. */
function rateLimited(req, max = Number(process.env.TOOLS_RATE_PER_MIN) || 300) {
  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const recent = (buckets.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= max) return true;
  recent.push(now); buckets.set(ip, recent);
  if (buckets.size > 2000) for (const [k, v] of buckets) if (!v.length || now - v.at(-1) > 120000) buckets.delete(k);
  return false;
}

async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' });
  if (rateLimited(req)) return send(res, 429, { ok: false, error: 'ScholiNexus is busy. Please wait a minute and try again.' });
  let body;
  try {
    let raw = '';
    if (typeof req.body === 'object' && req.body) raw = JSON.stringify(req.body);
    else if (typeof req.body === 'string') raw = req.body;
    else for await (const c of req) { raw += c.toString(); if (raw.length > MAX_BODY) break; }
    if (raw.length > MAX_BODY) return send(res, 413, { ok: false, error: 'The text is too long. Please shorten it.' });
    body = JSON.parse(raw || '{}');
  } catch { return send(res, 400, { ok: false, error: 'The request was not readable.' }); }
  try { return send(res, 200, { ok: true, ...(await runTool(String(body.action || ''), body, hasAI() ? aiText : null)) }); }
  catch (e) {
    const known = e instanceof Error && !/^(TypeError|ReferenceError|SyntaxError|AbortError|TimeoutError)$/.test(e.name);
    if (!known) console.error('tools', e);
    return send(res, known ? 400 : 502, { ok: false, error: known ? e.message.slice(0, 300) : 'The tool did not finish. Please try again.' });
  }
}


export default function protectedHandler(req,res){return protectNodeRoute('/api/tools',handler,req,res);}
