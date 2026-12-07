import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const sql=fs.readFileSync(new URL('./202612070002_tenant_foundation.sql',import.meta.url),'utf8');
test('tenant foundation schema includes tenant identity, verified domains, roles, subscription metadata and RLS',()=>{for(const text of ['create table if not exists public.tenants','create table if not exists public.tenant_domains','verified_at timestamptz','create table if not exists public.tenant_memberships','auth.users(id)','create table if not exists public.tenant_subscriptions','enable row level security','tenant_member_read_tenant','No client write policies'])assert.ok(sql.includes(text),`missing schema requirement: ${text}`);assert.match(sql,/revoke all on public\.tenants,public\.tenant_domains,public\.tenant_memberships,public\.tenant_subscriptions from anon,authenticated/);});
