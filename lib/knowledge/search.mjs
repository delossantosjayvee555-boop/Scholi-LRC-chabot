const escapeLike = (s) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

const SQL = `
SELECT * FROM (
  SELECT DISTINCT ON (r.id)
    r.identifier, r.title, r.creator, r.subject, r.year, r.type, r.publisher, r.source, r.relation,
    c.content AS excerpt,
    1 - (c.embedding <=> $1::vector) AS similarity
  FROM dc_chunks c
  JOIN dc_records r ON r.id = c.record_id
  WHERE r.is_approved
    AND ($2::text IS NULL OR r.subject @> ARRAY[lower($2)])
    AND ($3::text IS NULL OR EXISTS (SELECT 1 FROM unnest(r.creator) a WHERE a ILIKE '%' || $3 || '%'))
    AND ($4::text IS NULL OR lower(r.type) = lower($4))
    AND ($5::int IS NULL OR r.year >= $5)
    AND ($6::int IS NULL OR r.year <= $6)
  ORDER BY r.id, c.embedding <=> $1::vector
) best
WHERE similarity >= $7
ORDER BY similarity DESC
LIMIT $8`;

let pool;
async function queryDatabase(sql, params) {
  const { Pool } = await import('pg');
  pool ??= new Pool({
    connectionString: process.env.SCHOLI_KNOWLEDGE_DATABASE_URL,
    max: 2, connectionTimeoutMillis: 900, statement_timeout: 1200,
    idleTimeoutMillis: 10000, allowExitOnIdle: true
  }).on('error', () => console.warn('Knowledge connection closed'));
  return (await pool.query(sql, params)).rows;
}

export async function embed(input) {
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(1500),
    headers: { Authorization: 'Bearer ' + process.env.SCHOLI_KNOWLEDGE_OPENAI_KEY,
      'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'text-embedding-3-small', input })
  });
  if (!response.ok) throw Error('Embedding unavailable');
  return (await response.json()).data[0].embedding;
}

export function configured() {
  return Boolean(process.env.SCHOLI_KNOWLEDGE_DATABASE_URL && process.env.SCHOLI_KNOWLEDGE_OPENAI_KEY);
}

// Adapt the module's best approved chunk per record to Scholi's citation pipeline.
export async function searchCuratedKnowledge(query, filters = {}, services = {}) {
  if (!query?.trim() || (!services.query && !configured())) return [];
  try {
    const vector = await (services.embed ?? embed)(query.trim().slice(0, 500));
    if (vector.length !== 1536 || !vector.every(Number.isFinite)) return [];
    const rows = await (services.query ?? queryDatabase)(SQL, [
      '[' + vector.join(',') + ']', filters.subject?.trim() || null,
      escapeLike(filters.creator?.trim() || '') || null, filters.type?.trim() || null,
      filters.from ?? null, filters.to ?? null, 0.65, 5
    ]);
    return rows.flatMap(r => {
      const doi = r.identifier.match(/^(?:https:\/\/doi\.org\/|doi:)?(10\.\d{4,9}\/\S+)$/i)?.[1];
      const url = doi ? 'https://doi.org/' + doi : [r.source, r.identifier].find(v => /^https:\/\//i.test(v));
      if (!url || !URL.canParse(url) || new URL(url).username || new URL(url).password) return [];
      const text = r.excerpt.replace(/^Title:.*\nCreator:.*\nDate:.*\n\n/, '').trim().slice(0, 600);
      if (!text || !r.title.trim()) return [];
      return [{ provider: 'Curated library', type: doi && /article|journal|paper/i.test(r.type) ? 'article' : 'educational',
        title: r.title, year: r.year, authors: r.creator.map(name => ({name})),
        publisher: r.publisher, journal: r.relation, doi, url, text }];
    });
  } catch {
    console.warn('Curated search unavailable, continuing with existing providers');
    return [];
  }
}

// Additional subject headings for the existing editorially approved pages.
// Keep the original topic matches first and the same three-page fetch budget.
const headings = new Map([
  ['The science of earthquakes', /\b(seismic waves?|tectonic faults?|lindol)\b/i],
  ['Water cycle', /\b(hydrologic(?:al)? cycle|evaporation and condensation|siklo ng tubig)\b/i],
  ['About planets', /\b(mercury planet|venus|mars|jupiter|saturn|uranus|neptune)\b/i],
  ['The cell cycle', /\b(cell cycle|interphase|cytokinesis)\b/i],
  ['Overview of photosynthesis', /\b(chlorophyll|light dependent reactions?)\b/i],
  ['What is the greenhouse effect?', /\bgreenhouse gases\b/i]
]);

export function reviewedPages(pages, query) {
  const direct = pages.filter(p => p.topic.test(query));
  const related = pages.filter(p => headings.get(p.title)?.test(query));
  return [...new Set([...direct, ...related])].slice(0, 3);
}
