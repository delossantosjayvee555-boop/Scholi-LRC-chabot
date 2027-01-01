/* Homepage local-first routing. Bibliographic metadata is discovery, never answer evidence. */
(function(root){
 'use strict';
 const explicit=/^(?:please\s+)?(?:find|search(?: for)?|locate|list|show(?: me)?|give(?: me)?)\s+(?:some\s+)?(?:scholarly |academic |research |peer[- ]reviewed )?(?:papers|articles|studies|references|sources|journals)\s+(?:on|about|for|regarding)\s+(.+)$/i;
 const excluded=/\b(?:philippines?|philippine|filipiniana|local (?:research|studies|journals|literature)|open[- ]access|latest|recent|newest|current|published|since|between|from\s+\d{4}|20\d{2}|19\d{2}|synthesi[sz]e|review|summary|summari[sz]e|full text|peer[- ]reviewed)\b/i;
 function plan(text){const q=String(text||'').trim();const local=/^\/local(?:\s+(.+))?$/i.exec(q),live=/^\/live\s+(.+)$/i.exec(q);if(local)return {mode:'local',query:(local[1]||'').trim(),original:q};if(live)return {mode:'live',query:explicit.exec(live[1])?.[1]||live[1],original:live[1]};const m=explicit.exec(q);return {mode:m&&!excluded.test(q)?'lookup':'normal',query:m?m[1].trim():q,original:q};}
 function create({lesson,search}){
  async function metadata(query){if(!query||query.length>300)return null;try{
   const [exact,sem]=await Promise.all([search('exact',query),search('semantic',query)]);
   const records=new Map();for(const r of [...(exact.records||[]),...(sem.matches||[]).map(m=>m.record)]){if(r?.id&&!records.has(r.id))records.set(r.id,r);if(records.size>=6)break;}
   const savedMetadata=[...records.values()];if(!savedMetadata.length)return null;
   return {reply:'I found '+savedMetadata.length+' matching saved scholarly record'+(savedMetadata.length===1?'':'s')+'. These are bibliographic discovery results, not evidence for factual claims or a literature synthesis. Open the original publications to verify their content, access and retraction status.',answerStatus:'Local scholarly metadata · not checked live',local:true,references:[],savedMetadata,conceptRelationships:(sem.relationships||[]).slice(0,5),chips:[{label:'Search live scholarly sources',q:'/live Find research papers on '+query}]};
  }catch{return null;}}
  async function localResult(p,{level='standard',language='english',subject='auto',approach='auto',online=true,noAI=false,fallback=false}={}){
   if(p.mode==='live'&&!fallback&&online)return null;
   const academic=['undergraduate','faculty','masters','doctoral'].includes(level);
   if((academic||['junior-high','senior-high'].includes(level)||subject!=='auto'||approach!=='auto')&&online&&!fallback&&p.mode==='normal'&&!root.ScholiHomePresentation?.supplied(p.original))return null;
   const review=(q,l)=>{const r=lesson(q,l);return academic&&r?.references?.length?{...r,reply:r.reply+'\n\nThis is a reviewed introductory guide; advanced scholarly analysis requires relevant evidence.',answerStatus:r.answerStatus+' · introductory coverage'}:r;};
   if(p.contextTopic&&online&&!fallback)return null;
   if(p.contextTopic&&(!online||fallback)){const reviewed=review(p.contextTopic,level);if(reviewed?.references?.length)return {...reviewed,reply:'The downloaded guide covers the earlier topic, but cannot verify this specific follow-up. Here is the reviewed background:\n\n'+reviewed.reply};}
   if(p.mode==='normal'){const chart=root.ScholiHomePresentation?.supplied(p.original);if(chart)return chart;if(online&&!noAI&&!fallback)return null;}
   if(p.mode==='local'||p.mode==='lookup'){const found=await metadata(p.query);if(found)return found;if(p.mode==='local')return {reply:'No matching saved scholarly metadata. Search live or save records from the Research Toolkit.',answerStatus:'Local scholarly metadata · no match',local:true,references:[],chips:p.query?[{label:'Search live scholarly sources',q:'/live Find research papers on '+p.query}]:[]};}
   if(!(online&&!fallback&&/^(?:please\s+)?(?:what|why|how|who|when|where|which|explain|describe|define|compare|tell me about|discuss|elaborate|expand|summari[sz]e|enumerate|narrate|identify|list|give(?: me)?|name|is|are|do|does|can|should)\b/i.test(p.query)&&/\b(?:with|and|include|provide|add|supported by|backed by|support(?:ed)? (?:it )?with)\s+(?:(?:a|some|relevant|supporting|scholarly|academic|credible|open[- ]access|related)\s+)*(?:rrl|evidence|references|sources|research (?:studies|papers|articles)|literature|studies)\b/i.test(p.query))&&(p.mode==='normal'||p.mode==='live'&&fallback)&&(!online||language==='english'&&(!/\b(?:research|studies|compare|difference|why|how|causes?|effects?)\b/i.test(p.query)||noAI||fallback))){const reviewed=review(p.query,level);if(reviewed?.references?.length)return reviewed;}
   if(!online||fallback){const found=await metadata(p.query);if(found)return {...found,reply:'Live evidence is unavailable. '+found.reply};if(!online){const reviewed=review(p.query,level);return reviewed||{reply:'No downloaded material matches this question. Reconnect for live research.',local:true,references:[],answerStatus:'Offline · no match'};}}
   return null;
  }
  return {localResult};
 }
 root.ScholiHomeRetrieval={plan,create};
})(typeof window==='undefined'?globalThis:window);
