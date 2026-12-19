import {readdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
for(const dir of ['public','lib','api']){
 for(const name of await readdir(dir)){
  const data=await readFile(dir+'/'+name,'utf8');
  assert.doesNotMatch(data,/ssam|scholastica|library-guide|catalog\.html|api\/catalog|SUPABASE_SERVICE_ROLE|SCHOLI_LIBRARY_DATABASE|\.\.\/\.\.\//i,name);
 }
}
