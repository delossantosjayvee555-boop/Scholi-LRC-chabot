import test from 'node:test';
import assert from 'node:assert/strict';
import {classroom} from '../lib/robotics/classroom.mjs';
const env={ROBOTICS_SUPABASE_URL:'https://class.example.org',ROBOTICS_SUPABASE_PUBLISHABLE_KEY:'public-key'};
const signIn=()=>new Request('https://school.example.org/api/robotics/account/start',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'student@example.org'})});
test('classroom login never creates an account or reuses general project settings',async()=>{
  const missing=await classroom(signIn(),{SUPABASE_URL:'https://other.example.org',SUPABASE_ANON_KEY:'other'});
  assert.equal(missing.status,503);
  let sent;
  const result=await classroom(signIn(),env,async(url,init)=>{sent={url,init};return Response.json({});});
  assert.equal(result.status,200);
  assert.equal(sent.url.href,'https://class.example.org/auth/v1/otp');
  assert.equal(JSON.parse(sent.init.body).create_user,false);
  assert.equal(sent.init.headers.apikey,'public-key');
});
