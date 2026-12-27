/* DataCite, Zenodo and Unpaywall adapters. Written from the providers' public documentation and tested ONLY against
   hand-made fixtures: no live request has been made, so response shapes are unverified until run against the real services.
   Records come back in the same shape as lib/references.mjs sources (title, authors, year, doi, url, text, provider). */
import { guardedFetch } from '../security/safe-url.mjs';
import { normalizeDoi } from './normalize.mjs';
const UA = 'ScholiResearch/1.0 (school library research discovery)';
const plain = (v, n) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const https = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
async function getJson(url, label, fetchImpl) {
  const r = await guardedFetch(url, { redirect:'error', headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(label==='Unpaywall'?1200:6500) }, { fetchImpl });
  if (!r.ok) throw new Error(`${label} returned ${r.status}`);
  return r.json();
}
export function fromDataCite(item) {
  const a = item?.attributes || {}, doi = normalizeDoi(a.doi);
  const title = plain(a.titles?.[0]?.title, 400), text = plain((a.descriptions || []).find((d) => d.descriptionType === 'Abstract')?.description || a.descriptions?.[0]?.description, 2400);
  const kind = String(a.types?.resourceTypeGeneral || '').toLowerCase();
  return { title, authors: (a.creators || []).map((c) => ({ name: plain(c.name, 200) })).filter((c) => c.name).slice(0, 12), year: Number(a.publicationYear) || null, doi,
    url: https(a.url) || (doi ? 'https://doi.org/' + doi : ''), text, type: kind === 'preprint' ? 'preprint' : kind === 'dataset' ? 'dataset' : kind || 'other',
    publisher: plain(a.publisher?.name || a.publisher, 200), license: a.rightsList?.[0]?.rights || null, provider: 'DataCite' };
}
export async function dataciteSearch(query, { fetchImpl } = {}) {
  const u = new URL('https://api.datacite.org/dois'); u.searchParams.set('query', plain(query, 200)); u.searchParams.set('page[size]', '6');
  return ((await getJson(u, 'DataCite', fetchImpl)).data || []).map(fromDataCite).filter((x) => x.title && x.text.length >= 100);
}
export function fromZenodo(hit) {
  const m = hit?.metadata || {}, doi = normalizeDoi(hit.doi || m.doi), kind = String(m.resource_type?.type || '').toLowerCase();
  return { title: plain(m.title, 400), authors: (m.creators || []).map((c) => ({ name: plain(c.name, 200) })).filter((c) => c.name).slice(0, 12), year: Number(String(m.publication_date || '').slice(0, 4)) || null, doi,
    url: https(hit.links?.self_html) || (doi ? 'https://doi.org/' + doi : ''), text: plain(m.description, 2400), type: kind === 'publication' ? 'article' : kind || 'other',
    license: m.license?.id || null, isOpenAccess: m.access_right === 'open', oaUrl: m.access_right === 'open' ? https(hit.links?.self_html) : '', provider: 'Zenodo' };
}
export async function zenodoSearch(query, { fetchImpl } = {}) {
  const u = new URL('https://zenodo.org/api/records'); u.searchParams.set('q', plain(query, 200)); u.searchParams.set('size', '6'); u.searchParams.set('sort', 'bestmatch');
  return ((await getJson(u, 'Zenodo', fetchImpl)).hits?.hits || []).map(fromZenodo).filter((x) => x.title && x.text.length >= 100);
}
/** Open-access location for one DOI. Needs a contact email (UNPAYWALL_EMAIL). Returns null when none is configured or known. */
export function fromUnpaywall(j) {
  if (!j || j.is_oa !== true) return { isOpenAccess: j ? false : null, oaUrl: '', oaStatus: j?.oa_status || 'closed' };
  const loc = j.best_oa_location || {};
  return { isOpenAccess: true, oaUrl: https(loc.url_for_pdf) || https(loc.url_for_landing_page) || https(loc.url), oaStatus: j.oa_status || 'open', license: loc.license || null };
}
export async function unpaywallLookup(doi, { email = process.env.UNPAYWALL_EMAIL, fetchImpl } = {}) {
  const d = normalizeDoi(doi); if (!d || !email) return null;
  const u = new URL('https://api.unpaywall.org/v2/' + encodeURIComponent(d)); u.searchParams.set('email', email);
  try { return fromUnpaywall(await getJson(u, 'Unpaywall', fetchImpl)); } catch { return null; }
}
