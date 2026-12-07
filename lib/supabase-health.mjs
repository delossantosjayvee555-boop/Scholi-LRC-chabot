// Read-only capability probe. Never return credentials, records or database errors.
let cached;
let pending;
export async function supabaseHealth(request, {env = process.env, fetchFn = fetch} = {}) {
 const respond = (status, connected) => Response.json({connected, status}, {
  headers: {'cache-control': 'no-store'}
 });
 if (request.method !== 'GET') return new Response(null, {status: 405});
 const key = env.SUPABASE_SERVICE_ROLE_KEY;
 if (!env.SUPABASE_URL || !key) return respond('unconfigured', false);
 let url;
 try {
  url = new URL(env.SUPABASE_URL);
  if (url.protocol !== 'https:' || url.username || url.password) throw Error();
 } catch { return respond('invalid_configuration', false); }
 const probe = async () => {
  try {
   const endpoint = new URL('/rest/v1/library_resources', url.origin);
   endpoint.searchParams.set('select', 'title,doi,review_status');
   endpoint.searchParams.set('limit', '0');
   const result = await fetchFn(endpoint, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(6000),
    headers: {apikey: key, authorization: 'Bearer ' + key}
   });
   await result.body?.cancel();
   return result.ok;
  } catch { return false; }
 };
 // Reuse briefly across public health requests; only the production environment is cached.
 if (env !== process.env || fetchFn !== fetch) {
  const connected = await probe();
  return respond(connected ? 'ready' : 'unavailable', connected);
 }
 if (!cached || cached.until < Date.now()) {
  pending ||= probe().then(connected => {
   cached = {connected, until: Date.now() + 30000};
  }).finally(() => {pending = undefined;});
  await pending;
 }
 return respond(cached.connected ? 'ready' : 'unavailable', cached.connected);
}
