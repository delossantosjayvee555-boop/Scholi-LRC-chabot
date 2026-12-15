// Public bibliographic metadata only; no full-text or cover redistribution.
export const sources = Object.freeze({
  openlibrary: {url:'https://openlibrary.org/developers/dumps', license:'CC0 metadata', mode:'bulk'},
  datacite:{url:'https://support.datacite.org/docs/harvesting-datacite-doi-metadata',license:'CC0 metadata',mode:'bulk'},
  crossref:{url:'https://www.crossref.org/documentation/retrieve-metadata/',license:'Public domain bibliographic facts',mode:'bulk'},
 openalex:{url:'https://openalex.org',license:'CC0 metadata',mode:'bulk'},
 doaj:{url:'https://doaj.org/terms/',license:'CC0 metadata',mode:'bulk'},
 wikidata: {url:'https://www.wikidata.org/wiki/Wikidata:Database_download',license:'CC0 structured data',mode:'bulk'}
});
const clean = v => typeof v === 'string' ? v.trim().slice(0,500) : '';
const fold = v => clean(v).normalize('NFKC').toLowerCase();
const kinds = new Set(['fiction','nonfiction','manga','manhua','manhwa','comic','graphic novel','light novel','web novel','academic','filipiniana','unknown']);
export function normalizeRecord(raw) {
 if (!raw || !Object.hasOwn(sources,raw.source)) return null;
 const title=clean(raw.title), id=clean(raw.id);
 if (!title || !id) return null;
 if(raw.source==='openlibrary' && !/^\/works\/OL\d+W$/.test(id)) return null;
 if(raw.source==='wikidata' && !/^Q\d+$/.test(id)) return null;
 if(['crossref','datacite'].includes(raw.source) && !/^10\.\d{4,9}\/\S+$/.test(id))return null;
 if(raw.source==='openalex' && !/^W\d+$/.test(id))return null;
 if(raw.source==='doaj' && !/^[a-f0-9]{32}$/.test(id))return null;
 return {source:raw.source,id,title,authors:Array.isArray(raw.authors)?raw.authors.map(clean).filter(Boolean).slice(0,20):[],
 kind:kinds.has(raw.kind)?raw.kind:'unknown',subjects:Array.isArray(raw.subjects)?raw.subjects.map(clean).filter(Boolean).slice(0,50):[],
 audience:raw.audience==='reviewed-child-safe'?'reviewed-child-safe':'unclassified',
 url:raw.source==='openlibrary'?'https://openlibrary.org'+id:raw.source==='wikidata'?'https://www.wikidata.org/wiki/'+id:['crossref','datacite'].includes(raw.source)?'https://doi.org/'+id.split('/').map(encodeURIComponent).join('/'):raw.source==='openalex'?'https://openalex.org/'+id:'https://doaj.org/article/'+id,
 access:'metadata-only',license:sources[raw.source].license};
}
export function searchLibrary(records,query,{kind,childSafe=true,limit=20}={}) {
 const terms=fold(query).split(/\s+/).filter(Boolean).slice(0,20);
 if(!terms.length || !Array.isArray(records)) return [];
 const seen=new Set(), hits=[];
 for(const raw of records){
 const r=normalizeRecord(raw); if(!r || (childSafe && r.audience!=='reviewed-child-safe') || (kind && r.kind!==kind)) continue;
 const key=r.source+':'+r.id; if(seen.has(key)) continue; seen.add(key);
 const title=fold(r.title), hay=fold([r.title,...r.authors,...r.subjects,r.kind].join(' '));
 const score=terms.reduce((s,t)=>s+(title.includes(t)?3:hay.includes(t)?1:0),0);
 if(score) hits.push({...r,score});
 }
 return hits.sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title)).slice(0,Math.max(1,Math.min(50,Number(limit)||20)));
}
