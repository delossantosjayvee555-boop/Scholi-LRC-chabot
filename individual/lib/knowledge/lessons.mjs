import { readFileSync } from 'node:fs';
import { CLASSROOM } from '../pipeline/classroom.mjs';
import { CURRICULUM } from '../pipeline/curriculum.mjs';

export const lessons = new Map(Object.entries({...CLASSROOM,...CURRICULUM})
  .filter(([,lesson])=>lesson.text && lesson.source?.url?.startsWith('https://')));
let model;
function loadModel() {
  const file = readFileSync(new URL('./potion.safetensors', import.meta.url));
  const start = 8 + Number(file.readBigUInt64LE());
  const vocab = JSON.parse(readFileSync(new URL('./vocab.json', import.meta.url),'utf8'));
  return { vocab, weights:new Float32Array(file.buffer,file.byteOffset+start,29528*64) };
}

// Potion-base-2M uses WordPiece and mean pooling followed by L2 normalization.
export function embedLesson(input) {
  const {vocab,weights} = model ??= loadModel();
  const vector = Array(64).fill(0);
  const words = input.slice(0,1200).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z0-9]+/g) || [];
  for (const word of words) {
    if(word.length>64) continue;
    const tokens = [];
    for(let i=0;i<word.length;) {
      let j=word.length;
      while(j>i && !Object.hasOwn(vocab,(i?'##':'')+word.slice(i,j))) j--;
      if(i===j) {tokens.length=0;break;}
      tokens.push(vocab[(i?'##':'')+word.slice(i,j)]);
      i=j;
    }
    for(const token of tokens) for(let i=0;i<64;i++) vector[i]+=weights[token*64+i];
  }
  const norm = Math.hypot(...vector);
  return norm ? vector.map(x=>x/norm) : null;
}

export function lessonIndex() {
  return [...lessons].map(([id,l])=>[id,embedLesson([l.title,l.title,l.simple,l.text].join(' '))]);
}

export async function semanticLesson(text, env=process.env, request=fetch) {
  const {SCHOLI_LESSON_URL:url,SCHOLI_LESSON_KEY:key}=env;
  if(!key || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || text.length>180) return;
  const topic=text.replace(/^(?:what (?:is|are)|explain|describe|define|tell me about|teach me about)\s+/i,'');
  if((topic.match(/[a-z]{3,}/gi)||[]).length<2) return;
  try {
    const embedding=embedLesson(topic);
    if(!embedding) return;
    const response=await request(url+'/rest/v1/rpc/scholi_match_lesson',{
      method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
      body:JSON.stringify({embedding}),redirect:'error',signal:AbortSignal.timeout(2300)
    });
    if(!response.ok) return;
    const [first,second]=await response.json();
    if(first?.score>=0.67 && first.score-(second?.score??0)>=0.09) return lessons.get(first.lesson_id);
  } catch { /* Keep the existing answer path during an outage. */ }
}
