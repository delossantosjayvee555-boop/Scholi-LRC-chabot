// School-wide "most read" counts for the homepage shelf. Only a title key and a number are stored.
import { readFileSync } from 'node:fs';
import { redis, secureStorage } from './top/store.mjs';
import { admit, busyResponse, sameOrigin, boundedJson } from './admission.mjs';

const KEY = 'scholi:shelf:opens';
const NS = { 'cache-control': 'no-store' };
let known;
// Only titles on the recommended list can be counted, so nobody can fill storage with made-up keys.
const keys = () => known ||= new Set(JSON.parse(readFileSync(new URL('../public/shelf-picks.json', import.meta.url), 'utf8')).picks.map(p => p.key));

export function createShelfApi({ command = redis, enabled = secureStorage, gate = admit } = {}) {
  return async function shelf(request) {
    if (!['GET', 'POST'].includes(request.method)) return Response.json({ ok: false }, { status: 405, headers: NS });
    if (!sameOrigin(request)) return Response.json({ ok: false }, { status: 403, headers: NS });
    if (!enabled()) return Response.json({ ok: false, error: 'Counting storage is not set up.' }, { status: 503, headers: NS });
    const pass = await gate(request, 'shelf');
    if (!pass.ok) return busyResponse(pass);
    try {
      if (request.method === 'POST') {
        const { key } = await boundedJson(request, 500);
        if (!keys().has(key)) return Response.json({ ok: false }, { status: 400, headers: NS });
        await command(['HINCRBY', KEY, key, 1]);
        return Response.json({ ok: true }, { headers: NS });
      }
      const flat = await command(['HGETALL', KEY]) || [], counts = {};
      for (let i = 0; i < flat.length; i += 2) if (keys().has(flat[i])) counts[flat[i]] = Number(flat[i + 1]) || 0;
      return Response.json({ ok: true, counts }, { headers: NS });
    } catch (e) {
      return Response.json({ ok: false }, { status: e.status || 502, headers: NS });
    } finally { pass.release(); }
  };
}
export const shelf = createShelfApi();
