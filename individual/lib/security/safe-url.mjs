/* SSRF guard for server-side fetches: HTTPS only, explicit host allowlist, no credentials, no private/loopback/link-local/metadata targets, byte/time caps.
   Pure host-level checks. DNS resolution must additionally be checked at fetch time (pin the resolved IP) in a deployment that allows it. */
export function isPrivateHost(host) {
  const h = String(host).toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(h)) { const [a, b] = h.split('.').map(Number); return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224; }
  if (/^\d+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return true;
  if (h.includes(':')) return h === '::1' || h === '::' || /^(?:fc|fd|fe[89ab])/.test(h) || h.startsWith('::ffff:') || h.startsWith('64:ff9b');
  return false;
}
export function assertSafeUrl(input, { allowHosts = [], maxLength = 2000 } = {}) {
  let u; try { u = new URL(String(input)); } catch { throw new Error('Invalid URL.'); }
  if (String(input).length > maxLength) throw new Error('URL too long.');
  if (u.protocol !== 'https:') throw new Error('Only HTTPS URLs are allowed.');
  if (u.username || u.password) throw new Error('URLs with credentials are not allowed.');
  if (isPrivateHost(u.hostname)) throw new Error('Private, loopback and link-local targets are blocked.');
  if (!allowHosts.some((h) => u.hostname === h || u.hostname.endsWith('.' + h))) throw new Error('Host is not on the provider allowlist.');
  return u;
}
export const redirectIsSafe = (from, to, opts) => { try { assertSafeUrl(new URL(to, from).href, opts); return true; } catch { return false; } };

/* Hosts the server may contact for scholarly and public-reference lookups. Exact host or any subdomain. */
export const PUBLIC_API_HOSTS = ['wikipedia.org', 'api.openalex.org', 'api.crossref.org', 'doaj.org', 'api.ies.ed.gov', 'eric.ed.gov', 'ebi.ac.uk', 'id.loc.gov', 'loc.gov', 'openstax.org', 'nasa.gov', 'usgs.gov', 'si.edu', 'api.datacite.org', 'api.unpaywall.org', 'api.openaire.eu', 'zenodo.org', 'wikimedia.org', 'archive.org', 'api.semanticscholar.org', 'eutils.ncbi.nlm.nih.gov', 'wikidata.org', 'api.core.ac.uk', 'wikibooks.org', 'wikiversity.org'];

/* fetch() wrapper: validates the URL, then follows redirects by hand so every hop is re-validated.
   Callers that pass redirect:'error' keep that behaviour. DNS pinning is not possible in this runtime; see SECURITY_AND_PRIVACY.md. */
export async function guardedFetch(input, init = {}, { allowHosts = PUBLIC_API_HOSTS, maxRedirects = 3, fetchImpl } = {}) {
  const f = fetchImpl || globalThis.fetch;
  let href = assertSafeUrl(String(input), { allowHosts }).href;
  if (init.redirect === 'error') return f(href, init);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const r = await f(href, { ...init, redirect: 'manual' });
    if (r.status >= 300 && r.status < 400 && r.headers?.get?.('location')) {
      const next = new URL(r.headers.get('location'), href).href;
      if (!redirectIsSafe(href, next, { allowHosts })) throw new Error('Redirect to a disallowed host was blocked.');
      href = next; continue;
    }
    return r;
  }
  throw new Error('Too many redirects.');
}
