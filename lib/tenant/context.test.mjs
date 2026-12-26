import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveTenant,tenantContext} from './context.mjs';

const config={SUPABASE_URL:'https://tenant-test.supabase.co',SUPABASE_ANON_KEY:'anon-test',SUPABASE_SERVICE_ROLE_KEY:'service-test'};
const uid='11111111-1111-4111-8111-111111111111',tid='22222222-2222-4222-8222-222222222222';
function fakeFetch({member=true,subscription=true,domain=true}={}){
 const calls=[];
 const fn=async(input,init={})=>{const url=new URL(input);calls.push({url,init});if(url.pathname==='/auth/v1/user')return Response.json({id:uid});if(url.pathname==='/rest/v1/tenant_domains')return Response.json(domain?[{tenant_id:tid}]:[]);if(url.pathname==='/rest/v1/tenant_memberships')return Response.json(member?[{role:'librarian',status:'active'}]:[]);if(url.pathname==='/rest/v1/tenants')return Response.json([{id:tid,slug:'ssam',name:'Sample Academy',status:'active'}]);if(url.pathname==='/rest/v1/tenant_subscriptions')return Response.json(subscription?[{plan:'starter',status:'active',period_ends_at:null}]:[]);throw Error('unexpected URL');};fn.calls=calls;return fn;
}
const req=(headers={})=>new Request('https://ssam.example.test/api/tenant/context',{headers:{authorization:'Bearer '+'x'.repeat(32),...headers}});
test('tenant resolver requires valid server configuration and a bearer session',async()=>{assert.equal((await resolveTenant(req(),{env:{}})).status,503);assert.equal((await resolveTenant(new Request('https://ssam.example.test/'),{env:config})).status,401);});
test('tenant resolver uses verified hostname, auth identity, membership and active subscription',async()=>{const fetchFn=fakeFetch();const r=await resolveTenant(req(),{env:config,fetchFn});assert.equal(r.ok,true);assert.equal(r.context.tenant.slug,'ssam');assert.equal(r.context.role,'librarian');assert.equal(r.context.subscription.plan,'starter');assert.ok(fetchFn.calls.some(c=>c.url.pathname==='/rest/v1/tenant_domains'&&c.url.searchParams.get('hostname')==='eq.ssam.example.test'));});
test('unverified host, missing membership and inactive subscription fail closed',async()=>{assert.equal((await resolveTenant(req(),{env:config,fetchFn:fakeFetch({domain:false})})).status,404);assert.equal((await resolveTenant(req(),{env:config,fetchFn:fakeFetch({member:false})})).status,403);assert.equal((await resolveTenant(req(),{env:config,fetchFn:fakeFetch({subscription:false})})).status,402);});
test('tenant context endpoint is GET-only and denies cross-origin browser requests',async()=>{assert.equal((await tenantContext(new Request('https://ssam.example.test/api/tenant/context',{method:'POST'}),{env:config})).status,405);const cross=new Request('https://ssam.example.test/api/tenant/context',{headers:{origin:'https://other.example.test'}});assert.equal((await tenantContext(cross,{env:config})).status,403);});

test('a future or malformed subscription start cannot unlock a school',async()=>{
 for(const period_starts_at of ['2030-01-01T00:00:00Z','invalid']){
  const fallback=fakeFetch();
  const fetchFn=(url,init)=>String(url).includes('/tenant_subscriptions?')
   ? Response.json([{plan:'starter',status:'active',period_starts_at}]) : fallback(url,init);
  assert.equal((await resolveTenant(req(),{env:config,fetchFn,now:()=>0})).status,402);
 }
});
