// Generate a data migration for the reviewed public lesson collection.
import { lessonIndex } from '../lib/knowledge/lessons.mjs';
const rows=lessonIndex().map(([id,v])=>{
  if(!/^[a-z-]+$/.test(id)) throw Error('Invalid lesson identifier');
  return "('"+id+"','["+v.map(n=>n.toFixed(6)).join(',')+"]')";
});
console.log('insert into scholi_lessons.documents (lesson_id, embedding) values\n'+rows.join(',\n')+
  '\non conflict (lesson_id) do update set embedding=excluded.embedding;');
