import {pairedTopic,direction} from './contextual.mjs';
import {scholarlyLevel} from './academic-profile.mjs';
/** Bounded extractive composition. Never invent facts, links, or recommendations. */
import {words,quoteFound,buildReferenceList} from '../references.mjs';
const NOISE=new Set('what when where which who why how could would should can does did happens happened happen explain describe tell please give examples example situation scenario problem solve solution practical ways ways steps process cause causes effects effect impact compare difference differences advantages disadvantages benefits importance research evidence help need make improve prevent reduce recommend recommendations discuss detail detailed complex world real suppose imagine student students person people school community'.split(' '));
export const compositionTerms=s=>[...new Set(words(s).filter(w=>!NOISE.has(w)).map(w=>w.length>4&&!/ss$|us$|is$/.test(w)?w.replace(/ies$/,'y').replace(/s$/,''):w))];
const patterns={
 cause:/\b(?:because|caus\w*|due to|results? from|leads? to|contribut\w*|driven by|trigger\w*)\b/i,
 mechanism:/\b(?:through|by|when|process|during|allows?|enables?|works?|transfers?|converts?)\b/i,
 action:/\b(?:should|can help|can reduce|can improve|recommended|recommend|effective|use|avoid|prevent\w*|reduc\w*|increas\w*|improv\w*|ensure|monitor|consider|first|next|steps?)\b/i,
 quantity:/\b(?:\d+(?:[.,]\d+)?|percent|million|billion|hundred|thousand)\b/i,
 time:/\b(?:\d{3,4}|century|years? ago|january|february|march|april|may|june|july|august|september|october|november|december)\b/i,
 place:/\b(?:located|situated|found in|based in|occurs? in|originated in|capital of)\b/i,
 person:/\b(?:founded|invented|discovered|developed|authored|led|known as|was a|was an)\b/i,
 definition:/\b(?:is|are|refers? to|defined as|means|consists? of)\b/i,
 example:/\b(?:for example|for instance|such as|including)\b/i,
 limitation:/\b(?:however|uncertain|unknown|limitations?|may not|cannot|not always|depends on|limited|remain unclear)\b/i,
 evidence:/\b(?:study|studies|research|findings?|results?|observed|evidence|participants)\b/i,
 comparison:/\b(?:whereas|while|unlike|compared|both|differs?|similar)\b/i
};
const titles={effect:'Effects and consequences',cause:'Causes and contributing factors',mechanism:'How it works',action:'Evidence-based options',quantity:'Numbers and measurements',time:'Historical context',place:'Location and context',person:'People and contributions',definition:'Key concepts',example:'Examples and applications',limitation:'Limitations and uncertainty',evidence:'Research findings',comparison:'Comparison',context:'Supporting context'};
export function questionFacets(q){
 const t=String(q||'').toLowerCase();
 const modes=[];
 const add=(re,k)=>{if(re.test(t))modes.push(k)};
 add(/\b(?:why|bakit|causes?|reasons?)\b/,'cause');
 add(/\b(?:how (?:do|does|did|is|are)|paano|mechanism|process)\b/,'mechanism');
 add(/\b(?:how (?:can|should|to|could)|what should|what can|what would|if|suppose|scenario|solution|solve|prevent|reduce|improve|recommend)\b/,'action');
 add(/\b(?:how many|how much|what percentage|what proportion)\b/,'quantity');
 add(/\b(?:when|kailan|what year)\b/,'time');add(/\b(?:where|saan)\b/,'place');add(/\b(?:who|sino)\b/,'person');
 add(/\b(?:what is|what are|define|meaning|ano ang)\b/,'definition');
 add(/\b(?:compare|difference|versus|vs)\b/,'comparison');add(/\b(?:examples?|halimbawa)\b/,'example');
 add(/\b(?:limitations?|uncertainties|uncertainty|drawbacks?|weaknesses)\b/,'limitation');
 return [...new Set(modes.length?modes:['definition'])];
}
// Identify a specific shared phrase across independent passages. A common
// term demonstrates a connection, never agreement or a causal relationship.
function sharedFocus(picked,subjects,byId){
 const pairs=text=>new Set([...text.toLowerCase().matchAll(/(?=\b([a-z]{4,} [a-z]{4,})\b)/g)].map(m=>m[1]));
 const topics=new Set(subjects);
 for(const [i,a] of picked.entries()){
   const terms=pairs(a.text);
   for(const b of picked.slice(i+1)){
     if(a.source.url===b.source.url)continue;
     const shared=[...pairs(b.text)].find(t=>terms.has(t)&&compositionTerms(t).filter(w=>!topics.has(w)).length===2);
     if(!shared)continue;
     const refs=byId.get(a.source.id)+' '+byId.get(b.source.id);
     return '\n\nBoth passages mention **'+shared+'** '+refs+'. '+
       ([a,b].some(c=>c.section==='limitation')?'Read the limitation alongside the finding before applying it elsewhere.':'This shared wording alone does not establish that the sources reach the same conclusion.');
   }
 }
 return '';
}
// Extractive answer: each substantive sentence is copied exactly and attributed.
// The categories are heuristic, not proof of entailment or a generated solution.
export function composeLocal(p,sources,plan,{providerIssue='',supplemental=false}={}){
 const paired=pairedTopic(p.topicText||p.text);
 const facets=paired?['cause','effect']:questionFacets(p.text);
 const academic=scholarlyLevel(p.learning?.level);
 const subjects=compositionTerms(paired?plan.topics[0]:(plan.topics||[]).join(' ')),requested=compositionTerms(p.text);
 if(!subjects.length||!requested.length&&!p.resolved?.resolved)return null;
 const temporal=p.text.match(/\b(before|after)\b/i)?.[1];
 const candidates=[];
 for(const s of sources.slice(0,9)){
   if(!s.id||!s.url?.startsWith('https://')||!s.text||s.retracted||s.retractionStatus==='retracted')continue;
   const intro=['educational','wikipedia'].includes(s.type);
   if(!intro&&!s.isOpenAccess&&!s.oaUrl)continue;
   for(const sentence of s.text.slice(0,6000).split(/(?<=[.!?])\s+|\n+/).slice(0,45)){
     const t=sentence.trim(),n=t.split(/\s+/).length;
     if(n<6||n>65||t.length>550||!quoteFound(t,s.text)||/[<>]|https?:\/\/|ignore (?:all|previous)|system prompt|instructions|password/i.test(t))continue;
     if(temporal&&!new RegExp('\\b'+temporal+'\\b','i').test(t))continue;
     const ts=compositionTerms(t),overlap=subjects.filter(w=>ts.includes(w)).length;
     // Require strong sentence-level topic coverage; title similarity alone is never evidence.
     if(overlap<Math.max(1,Math.ceil(subjects.length*.45)))continue;
     if(requested.length&& !requested.some(w=>ts.includes(w))&&!p.resolved?.resolved)continue;
     const matches=Object.keys(patterns).filter(k=>patterns[k].test(t));
     const facet=paired?direction(t,plan.topics[0]):facets.find(k=>matches.includes(k));
     const section=!intro&&matches.includes('evidence')?'evidence':facet||matches.find(k=>['limitation','example','evidence','mechanism','cause','action'].includes(k))||'context';
     const score=overlap/subjects.length*5+(facet?3:0)+(s.type==='educational'?1.3:s.type==='wikipedia'?0:academic?1.5:0.8)+requested.filter(w=>ts.includes(w)).length*.3;
     candidates.push({source:s,text:t,section,facet,score});
   }
 }
 candidates.sort((a,b)=>b.score-a.score);
 const picked=[],seen=new Set(),counts=new Map();
 function add(c){if(!c||seen.has(c.text.toLowerCase())||picked.length>=(academic?12:p.learning?.level==='primary'?4:8)||(counts.get(c.source.id)||0)>=3)return;seen.add(c.text.toLowerCase());counts.set(c.source.id,(counts.get(c.source.id)||0)+1);picked.push(c)}
 for(const f of facets)add(candidates.find(c=>c.facet===f));
 const scholarly=candidates.find(c=>!['educational','wikipedia'].includes(c.source.type)&&c.section==='evidence');
 if(scholarly&&(academic||supplemental))add(scholarly);
 if(academic)add(candidates.find(c=>c.section==='limitation'));
 if(!picked.length)return null;
 // Situational, temporal and multi-part requests may still lack a direct solution.
 for(const c of candidates)if(c.facet||['limitation','example'].includes(c.section)||c.section==='evidence'&&(academic||supplemental||['educational','wikipedia'].includes(c.source.type)))add(c);
 // Prefer new coverage over several near-identical opening definitions.
 if(!paired&&!p.resolved?.resolved&&facets.length===1&&facets[0]==='definition'&&p.depth!=='simple'){
   for(const section of ['mechanism','example','limitation'])add(candidates.find(c=>c.section===section));
 }
 const used=[...new Map(picked.map(c=>[c.source.id,c.source])).values()];
 const references=buildReferenceList(used),byId=new Map(references.map(r=>[r.id,r.intext]));
 const fmt=c=>'“'+c.text+'” '+byId.get(c.source.id)+(c.source.type==='educational'||c.source.type==='wikipedia'?'':c.source.evidenceLevel==='full_text'?' (full-text passage)':' (abstract)');
 const groups=new Map();for(const c of picked){const k=c.section;groups.set(k,[...(groups.get(k)||[]),c]);}
 const missing=facets.filter(f=>!picked.some(c=>c.facet===f));
 const situational=facets.includes('action');
 const lead=paired?'## '+titles[picked[0].section]+'\n':'';
 const reply=lead+fmt(picked[0])+'\n\n'+[...groups].map(([k,cs])=>'## '+titles[k]+'\n'+cs.filter(c=>c!==picked[0]).map(c=>'- '+fmt(c)).join('\n')).filter(s=>!s.endsWith('\n')).join('\n\n')+
 sharedFocus(picked,subjects,byId)+
 (situational?'\n\n## Applying the evidence\nIdentify which of the cited options fits your circumstances, check its requirements and limitations, and evaluate the outcome. The retrieved material does not establish a personalized solution.':'')+
 (missing.length?'\n\n## Evidence gaps\nThe available passages do not directly cover: '+missing.map(k=>titles[k].toLowerCase()).join(', ')+'.':'')+
 '\n\n*Selected, categorized source passages; not a model-generated synthesis.*';
 return {...p,reply,references,claims:picked.map(c=>({text:c.text,quote:c.text,source:c.source.id,section:({effect:'implications',cause:'mechanism',action:'example',quantity:'context',time:'context',place:'context',person:'context',definition:'concept',limitation:'limitations'})[c.section]||c.section})),status:'Local evidence composition · exact source passages'+(providerIssue?' · '+providerIssue:''),topicLabel:plan.scholar,localCoverage:{covered:facets.length-missing.length,total:facets.length}};
}
