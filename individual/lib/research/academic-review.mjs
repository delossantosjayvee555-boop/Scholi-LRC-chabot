import {studyRow,compare,extract} from '../../public/review-evidence.mjs';
import {published,field} from './bibliography.mjs';

export function review(hits,refs,topic){
 const sources=hits.map((r,i)=>{
   const reference=refs.get(r.id);
   const row=studyRow({...r,text:reference?r.text:'',abstract:'',reference},i);
   if(reference&&r.originalAbstract){
     for(const [key,value] of Object.entries(extract(r.originalAbstract))){
       if(!row.fields[key])row.fields[key]={...value,origin:'Abstract'};
     }
   }
   return {...row,authors:r.authors,source:r.provider,metadata_source:r.provider,journal:r.journal,publisher:r.publisher,volume:r.volume,issue:r.issue,pages:r.pages,type:r.type,
     apa7:reference?.text||'',metadata_warning:reference?'':'Verify author metadata before inclusion.',
     full_text_accessed:r.evidenceLevel==='full_text',evidence:row.kind,open_access:r.isOpenAccess};
 });
 const result=compare(sources,topic);
 return {sources,synthesis:result.draft_paragraph,gap:result.research_gap,coverage:result.count};
}

export function validateReference(input,format){
 const r=input&&typeof input==='object'?input:{};
 const warnings=[];
 const authors=(Array.isArray(r.authors)?r.authors:[]).map(a=>typeof a==='string'?{name:field(a)}:
   {family:field(a?.family),given:field(a?.given),name:field(a?.name)}).filter(a=>/\p{L}/u.test(a.family||a.name)&&!/\d{4}|https?:|@/i.test(a.family||a.name));
 if(authors.some(a=>/[0-9@]|https?:/i.test(a.given||'')||/[\d@]/.test(a.family||a.name)))warnings.push('Check initials, numbers and author boundaries.');
 if(!authors.length||authors.length!==r.authors?.length)warnings.push('Check missing or malformed author names.');
 if(authors.some(a=>a.name&&!a.family))warnings.push('Confirm whether each unsplit name is a group author or a personal name.');
 const title=field(r.title);
 if(!title)warnings.push('Supply the work title.');
 const date=published({publication_date:r.publicationDate||r.date||r.year});
 if(!date.year||date.year>new Date().getFullYear()||r.year&&Number(r.year)!==date.year)warnings.push('Verify the publication year and date.');
 const value=field(r.doi).replace(/^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i,'');
 const doi=/^10\.\d{4,9}\/[^\s<>"']+$/i.test(value)&&!/[.,;]$/.test(value)?value.toLowerCase():'';
 if(value&&!doi)warnings.push('Invalid DOI omitted. Check the original publication.');
 const journal=field(r.journal||r.container_title),publisher=field(r.publisher);
 if(!journal&&!publisher)warnings.push('Add the publication venue or publisher.');
 const volume=field(r.volume),issue=field(r.issue),pages=field(r.pages);
 if(issue&&!volume)warnings.push('Check the issue without a volume.');
 const range=pages.match(/^(\d+)\s*[-–]\s*(\d+)$/);
 if(range&&Number(range[1])>Number(range[2]))warnings.push('Page range appears reversed.');
 const metadata={title,authors,year:date.year,journal,publisher,volume,issue,pages,doi,url:/^https?:\/\//i.test(r.url)?field(r.url):''};
 return {metadata,apa7:format(metadata),verified_fields:{title:!!title,authors:!!authors.length,year:!!date.year,doi:!!doi,publication:!!(journal||publisher)},
   warning:[...warnings,'Format checks only. Confirm publication details against the original record.'].join(' ')};
}
