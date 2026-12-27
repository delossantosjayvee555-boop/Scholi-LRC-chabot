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
