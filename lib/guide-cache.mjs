import {cards} from '../public/library-data.mjs';
import {guide} from '../public/library-guide.mjs';

// Only precompute published questions. No user-supplied cache keys or answers.
const answers=new Map();
for(const card of cards)for(const audience of card.aud)for(const question of card.q){
 const key=JSON.stringify([audience,question]);
 if(!answers.has(key))answers.set(key,guide(question,audience,{}));
}
export function publishedGuide(text,audience,settings,previous){
 if(!previous&&typeof text==='string'&&text.length<=220&&typeof audience==='string'&&!Object.keys(settings).length){
  const hit=answers.get(JSON.stringify([audience,text]));
  if(hit)return structuredClone(hit);
 }
 return guide(text,audience,settings,previous);
}

// A verified partner school must never inherit this site's borrowing rules or hours.
export function schoolGuide(tenant,card){
 const unavailable={intent:'library_info',reply:'Please check your school library portal or ask your librarian for the current information.',sources:[]};
 if(!card)return unavailable;
 try{
  const entries=JSON.parse(process.env.SCHOLI_SCHOOL_GUIDES_JSON||'{}');
  if(!Object.hasOwn(entries,tenant))return unavailable;
  const entry=entries[tenant]?.[card.guideId];
  if(typeof entry?.reply!=='string'||!entry.reply.trim()||entry.reply.length>2000||
     typeof entry.source!=='string'||!entry.source.trim()||entry.source.length>200)return unavailable;
  return {intent:'library_info',guideId:card.guideId,reply:entry.reply,sources:[entry.source]};
 }catch{return unavailable}
}
