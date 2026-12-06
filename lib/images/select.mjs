/** Verify, de-duplicate and rank image candidates. Nothing leaves here unless its license was positively recognised. */
import { createHash } from 'node:crypto';
import { normalizeLicense, isAllowed, attributionText } from './license.mjs';

export const IMAGE_HOSTS = ['upload.wikimedia.org', 'commons.wikimedia.org', 'api.openverse.org', 'images-assets.nasa.gov', 'images.nasa.gov', 'ids.si.edu', 'api.europeana.eu', 'www.europeana.eu'];
const SOURCE_HOSTS = [...IMAGE_HOSTS, 'wikimedia.org', 'nasa.gov', 'si.edu', 'europeana.eu', 'openverse.org', 'flickr.com', 'staticflickr.com', 'wikipedia.org', 'archive.org', 'loc.gov', 'rawpixel.com', 'si.edu', 'cooperhewitt.org', 'artic.edu', 'metmuseum.org', 'rijksmuseum.nl', 'nypl.org', 'britishmuseum.org'];
const hostOk = (u, list) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password && list.some((h) => x.hostname === h || x.hostname.endsWith('.' + h)); } catch { return false; } };
export const safeImageUrl = (u) => hostOk(u, IMAGE_HOSTS);
export const safeSourceUrl = (u) => hostOk(u, SOURCE_HOSTS);

const STOP = new Set('the and for with from that this into over under about diagram image photo picture file jpg png svg of in on a an to is are'.split(' '));
const toks = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 2 && !STOP.has(w));
const ADVANCED = /\b(electron transport|photosystem|photophosphorylation|calvin cycle|molecular structure|crystal structure|micrograph|ultrastructure|western blot|chromatogram|phylogenomic|immunohistochem)\b/i;
const BLOCK = /\b(nude|naked|porn|sex|gore|corpse|autopsy|bloody|weapon|gun|violent|swastika|cigarette|alcohol|beer|wine)\b/i;

export function imageId(c) { return 'img_' + createHash('sha256').update(`${c.source_repository}|${c.original_source_url || c.image_url}`).digest('hex').slice(0, 16); }

export function relevance(c, queries, label = '') {
  const hay = new Set(toks(`${c.title} ${c.description} ${(c.keywords || []).join(' ')}`));
  const titleSet = new Set(toks(c.title));
  let best = 0, titleHit = 0;
  for (const q of [...queries, label].filter(Boolean)) {
    const want = [...new Set(toks(q))]; if (!want.length) continue;
    best = Math.max(best, want.filter((w) => hay.has(w)).length / want.length);
    titleHit = Math.max(titleHit, want.filter((w) => titleSet.has(w)).length / want.length);
  }
  return Math.min(1, best * 0.7 + titleHit * 0.3);
}

/**
 * @returns accepted visuals (best first) with the full metadata record, plus rejection counts for the admin log.
 */
export function selectVisuals(candidates, plan, { max = 1, minRelevance = 0.45, flagged = new Set(), rejected = new Set(), now = new Date(), allowNc } = {}) {
  const stats = { seen: candidates.length, noLicense: 0, disallowedLicense: 0, badUrl: 0, lowRelevance: 0, flagged: 0, unsafe: 0, duplicate: 0, advanced: 0 };
  const seen = new Set(); const out = [];
  for (const c of candidates) {
    const id = imageId(c);
    if (flagged.has(id) || rejected.has(id)) { stats.flagged++; continue; }
    if (!safeImageUrl(c.image_url)) { stats.badUrl++; continue; }
    if (c.original_source_url && !safeSourceUrl(c.original_source_url)) { stats.badUrl++; continue; }
    if (BLOCK.test(`${c.title} ${c.description} ${(c.keywords || []).join(' ')}`)) { stats.unsafe++; continue; }
    if (plan.young && ADVANCED.test(String(c.title||'')+' '+String(c.description||''))) { stats.advanced++; continue; }
    if (plan.young && c.width && c.height && (c.width<260 || c.height<160)) {stats.lowRelevance++;continue;}
    const lic = normalizeLicense(c.license, c.license_version);
    if (!lic) { stats.noLicense++; continue; }
    if (!isAllowed(lic, { allowNc })) { stats.disallowedLicense++; continue; }
    const dupKey = toks(c.title).slice(0, 6).join(' ') || c.image_url;
    if (seen.has(dupKey) || seen.has(c.image_url)) { stats.duplicate++; continue; }
    const rel = relevance(c, plan.queries, plan.label);
    if (rel < minRelevance) { stats.lowRelevance++; continue; }
    seen.add(dupKey); seen.add(c.image_url);
    const creator = String(c.creator || '').slice(0, 160);
    out.push({
      rel:rel+(plan.young&&/\b(simple|labelled|labeled|diagram|illustration|schematic)\b/i.test(c.title||'')?0.10:0), rec: {
        image_id: id, title: String(c.title).slice(0, 200), creator, source_repository: c.source_repository, original_source_url: c.original_source_url || '', image_url: c.image_url,
        license: lic.name + (lic.version ? ` ${lic.version}` : ''), license_code: lic.code, license_url: lic.url, attribution_required: lic.attribution,
        attribution_text: attributionText({ title: c.title, creator, license: lic, source: c.source_repository }),
        description: String(c.description || '').slice(0, 400), subject: plan.subject, keywords: (c.keywords || []).slice(0, 8), date_retrieved: now.toISOString(),
        image_type: /svg|drawing/i.test(c.mime || '') ? 'diagram' : 'image', ai_generated: false, verification_status: 'license_verified',
        alt: `${plan.label}: ${String(c.title).slice(0, 120)}`,
      },
    });
  }
  out.sort((a, b) => b.rel - a.rel);
  return { visuals: out.slice(0, max).map((o) => o.rec), stats };
}
