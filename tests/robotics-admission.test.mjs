import test from 'node:test';
import assert from 'node:assert/strict';
import {gallery} from '../lib/robotics/gallery.mjs';
import {tutor} from '../lib/robotics/tutor.mjs';

test('sequential robotics requests release shared capacity after success and error',async()=>{
  const env={SUPABASE_URL:'https://example.org',SUPABASE_ANON_KEY:'test'};
  for(let n=0;n<60;n++){
    const r=await gallery(new Request('https://example.org/api/robotics/gallery',{
      headers:{authorization:'Bearer '+'a'.repeat(40)}
    }),env,async()=>Response.json([]));
    assert.equal(r.status,403,'unrostered visitor '+n);
    const hint=await tutor(new Request('https://example.org/api/robotics/tutor',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:'first',grade:1})
    }),async()=> 'Count the squares.');
    assert.equal(hint.status,200,'hint '+n);
  }
});
