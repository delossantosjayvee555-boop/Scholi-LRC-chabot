/* Canonical academic record, DOI normalisation and conservative de-duplication with provenance. Pure functions; no network. */
export function normalizeDoi(value){
  const match=String(value||'').trim().match(/10\.\d{4,9}\/[^\s"<>]+/i);
  if(!match)return null;
  let doi=match[0].toLowerCase().replace(/[.,;:\]]+$/,'');
  while(doi.endsWith(')')&&doi.split(')').length>doi.split('(').length)doi=doi.slice(0,-1);
  return doi;
}
const key = (s) => String(s || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ACCESS = { open: 'open', gold: 'open', green: 'open', hybrid: 'free_to_read', bronze: 'free_to_read', 'free_to_read': 'free_to_read', closed: 'restricted', restricted: 'restricted' };
export function canonicalRecord(raw, sourceId, now = new Date().toISOString()) {
  const doi = normalizeDoi(raw.doi || raw.DOI || raw.url);
  const type = ['article', 'book', 'chapter', 'thesis', 'dataset', 'preprint', 'report'].includes(raw.resourceType) ? raw.resourceType : 'other';
  const year = Number(raw.year || String(raw.publicationDate || '').slice(0, 4)) || null;
  return {
    id: doi ? 'doi:' + doi : `${sourceId}:${raw.sourceRecordId || key(raw.title).slice(0, 60)}`, title: String(raw.title || '').trim(), authors: (raw.authors || []).map((a) => (typeof a === 'string' ? { name: a } : a)).filter((a) => a.name),
    year, doi, resourceType: type, journalTitle: raw.journalTitle || null, abstract: raw.abstract || null, canonicalUrl: raw.canonicalUrl || (doi ? 'https://doi.org/' + doi : raw.url || ''),
    accessStatus: ACCESS[String(raw.accessStatus || '').toLowerCase()] || 'unknown', license: raw.license || null, fullTextUrl: raw.fullTextUrl || null,
    peerReviewed: type === 'preprint' ? false : raw.peerReviewed === true ? true : raw.peerReviewed === false ? false : 'unknown',
    evidenceLevel: raw.fullText ? 'full_text' : raw.abstract ? 'abstract' : 'metadata', retractionStatus: raw.retracted === true ? 'retracted' : raw.retracted === false ? 'not_flagged' : 'unknown',
    provenance: [{ sourceId, sourceRecordId: raw.sourceRecordId || null, sourceUrl: raw.sourceUrl || raw.url || '', retrievedAt: now }]
  };
}
const surname = (a) => key((a && a.name || '').split(',')[0].split(' ').pop());
/** Merge equal records: same DOI, or same normalised title + first-author surname + year. A preprint and a published version are never merged. */
export function mergeRecords(records) {
  const out = [], byDoi = new Map(), byTitle = new Map();
  for (const r of records) {
    const tk = key(r.title) + '|' + surname(r.authors[0]) + '|' + (r.year || ''), hit = (r.doi && byDoi.get(r.doi)) || byTitle.get(tk);
    if (hit && (hit.resourceType === 'preprint') === (r.resourceType === 'preprint')) {
      hit.provenance.push(...r.provenance);
      for (const f of ['abstract', 'journalTitle', 'license', 'fullTextUrl', 'doi']) if (!hit[f] && r[f]) hit[f] = r[f];
      if (hit.accessStatus === 'unknown') hit.accessStatus = r.accessStatus;
      if (r.evidenceLevel === 'full_text' || (r.evidenceLevel === 'abstract' && hit.evidenceLevel === 'metadata')) hit.evidenceLevel = r.evidenceLevel;
      if (r.retractionStatus === 'retracted') hit.retractionStatus = 'retracted';
      if (hit.doi) byDoi.set(hit.doi, hit); continue;
    }
    const c = { ...r, provenance: [...r.provenance] }; out.push(c); if (c.doi) byDoi.set(c.doi, c); byTitle.set(tk, c);
  }
  return out;
}
