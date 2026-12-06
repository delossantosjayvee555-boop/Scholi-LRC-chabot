/**
 * Open-access image providers, each through its documented public API (no scraping).
 * Each returns normalized candidates: { source_repository, title, creator, description, keywords[], original_source_url,
 * image_url, license (raw text/url), license_version, width, height, mime }.
 * Keyed providers (Smithsonian, Europeana) stay off until their key is set in Vercel.
 */
const env = (k, d = '') => process.env[k] || d;
const UA = 'ScholiLibraryAssistant/1.0 (educational; contact: librarian)';
const strip = (h) => String(h ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

async function getJson(url, { fetchImpl = globalThis.fetch, timeout = 6000, headers = {} } = {}) {
  const r = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': UA, ...headers }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) { const e = new Error(`HTTP ${r.status}`); e.status = r.status; throw e; }
  return r.json();
}

export const PROVIDERS = {
  /** Wikimedia Commons: MediaWiki Action API. License lives in imageinfo.extmetadata. */
  wikimedia: {
    id: 'wikimedia', label: 'Wikimedia Commons', needsKey: false,
    async search(q, opts = {}) {
      const u = new URL('https://commons.wikimedia.org/w/api.php');
      Object.entries({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '10', gsrsearch: `${q} filetype:bitmap|drawing`, prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: '900' }).forEach(([k, v]) => u.searchParams.set(k, v));
      const j = await getJson(u.toString(), opts);
      return Object.values(j?.query?.pages || {}).map((p) => {
        const ii = p.imageinfo?.[0]; if (!ii) return null;
        const md = ii.extmetadata || {}; const v = (k) => strip(md[k]?.value);
        if (v('NonFree').toLowerCase() === 'true') return null;
        const lic = v('LicenseUrl') || v('LicenseShortName') || v('License');
        return {
          source_repository: 'Wikimedia Commons', title: strip(p.title).replace(/^File:/, '').replace(/\.[a-z]+$/i, ''),
          creator: v('Artist') || v('Credit'), description: v('ImageDescription'), keywords: v('Categories').split('|').filter(Boolean).slice(0, 12),
          original_source_url: ii.descriptionurl, image_url: ii.thumburl || ii.url, license: lic, license_version: '',
          width: ii.thumbwidth || ii.width, height: ii.thumbheight || ii.height, mime: ii.mime,
        };
      }).filter(Boolean);
    },
  },
  /** Openverse: aggregates CC and public-domain media; anonymous use is rate limited. */
  openverse: {
    id: 'openverse', label: 'Openverse', needsKey: false,
    async search(q, opts = {}) {
      const u = new URL('https://api.openverse.org/v1/images/');
      u.searchParams.set('q', q); u.searchParams.set('page_size', '10'); u.searchParams.set('mature', 'false'); u.searchParams.set('license', 'cc0,pdm,by,by-sa'); u.searchParams.set('filter_dead', 'true');
      const j = await getJson(u.toString(), opts);
      return (j.results || []).map((r) => ({
        source_repository: `Openverse (${r.source || r.provider || 'various'})`, title: strip(r.title), creator: strip(r.creator), description: '',
        keywords: (r.tags || []).map((t) => t.name).slice(0, 12), original_source_url: r.foreign_landing_url, image_url: r.thumbnail || `https://api.openverse.org/v1/images/${r.id}/thumb/`,
        license: r.license_url || r.license, license_version: r.license_version || '', width: r.width, height: r.height, mime: 'image/jpeg',
      }));
    },
  },
  /** NASA Image and Video Library. Astronomy topics only; some items carry third-party credit, which is preserved. */
  nasa: {
    id: 'nasa', label: 'NASA Images', needsKey: false,
    async search(q, opts = {}) {
      const u = new URL('https://images-api.nasa.gov/search'); u.searchParams.set('q', q); u.searchParams.set('media_type', 'image');
      const j = await getJson(u.toString(), opts);
      return (j?.collection?.items || []).slice(0, 10).map((it) => {
        const d = it.data?.[0] || {}; const l = it.links?.find((x) => x.render === 'image') || it.links?.[0]; if (!l?.href) return null;
        return {
          source_repository: 'NASA Image and Video Library', title: strip(d.title), creator: strip(d.photographer || d.secondary_creator || d.center || 'NASA'),
          description: strip(d.description).slice(0, 400), keywords: d.keywords || [], original_source_url: `https://images.nasa.gov/details/${encodeURIComponent(d.nasa_id)}`,
          image_url: l.href, license: 'NASA media usage guidelines', license_version: '', width: 0, height: 0, mime: 'image/jpeg',
        };
      }).filter(Boolean);
    },
  },
  /** Smithsonian Open Access: needs a free api.data.gov key. Only CC0 media is kept. */
  smithsonian: {
    id: 'smithsonian', label: 'Smithsonian Open Access', needsKey: true, enabled: () => !!env('SMITHSONIAN_API_KEY'),
    async search(q, opts = {}) {
      const u = new URL('https://api.si.edu/openaccess/api/v1.0/search'); u.searchParams.set('q', `${q} AND online_media_type:"Images"`); u.searchParams.set('rows', '10'); u.searchParams.set('api_key', env('SMITHSONIAN_API_KEY'));
      const j = await getJson(u.toString(), opts);
      return (j?.response?.rows || []).map((row) => {
        const dnr = row.content?.descriptiveNonRepeating || {}; const m = dnr.online_media?.media?.find((x) => x.type === 'Images' && x.usage?.access === 'CC0'); if (!m) return null;
        return {
          source_repository: 'Smithsonian Open Access', title: strip(row.title), creator: strip(row.content?.freetext?.name?.[0]?.content || dnr.data_source || 'Smithsonian Institution'),
          description: strip(row.content?.freetext?.notes?.[0]?.content || '').slice(0, 400), keywords: row.content?.indexedStructured?.topic || [],
          original_source_url: dnr.record_link || '', image_url: m.content, license: 'CC0', license_version: '1.0', width: 0, height: 0, mime: 'image/jpeg',
        };
      }).filter(Boolean);
    },
  },
  /** Europeana: needs a free API key. Only items with open rights statements are kept. */
  europeana: {
    id: 'europeana', label: 'Europeana', needsKey: true, enabled: () => !!env('EUROPEANA_API_KEY'),
    async search(q, opts = {}) {
      const u = new URL('https://api.europeana.eu/record/v2/search.json'); u.searchParams.set('wskey', env('EUROPEANA_API_KEY')); u.searchParams.set('query', q); u.searchParams.set('media', 'true'); u.searchParams.set('thumbnail', 'true'); u.searchParams.set('reusability', 'open'); u.searchParams.set('qf', 'TYPE:IMAGE'); u.searchParams.set('rows', '10');
      const j = await getJson(u.toString(), opts);
      return (j.items || []).map((it) => it.edmPreview?.[0] ? {
        source_repository: 'Europeana', title: strip(it.title?.[0]), creator: strip(it.dcCreator?.[0] || it.dataProvider?.[0] || ''), description: strip(it.dcDescription?.[0] || '').slice(0, 400), keywords: [],
        original_source_url: it.guid, image_url: it.edmPreview[0], license: it.rights?.[0] || '', license_version: '', width: 0, height: 0, mime: 'image/jpeg',
      } : null).filter(Boolean);
    },
  },
};

export const isEnabled = (p) => (p.needsKey ? !!p.enabled?.() : true);
/** Which providers to ask for a topic: the smallest useful set, never every provider for every question. */
export function providersFor(plan, settings = {}) {
  const off = new Set(settings.disabledProviders || []);
  const order = plan.provider === 'nasa' ? ['nasa', 'wikimedia', 'openverse']
    : plan.provider === 'history' ? ['wikimedia', 'smithsonian', 'europeana', 'openverse']
    : ['wikimedia', 'openverse'];
  return order.filter((id) => PROVIDERS[id] && isEnabled(PROVIDERS[id]) && !off.has(id));
}
