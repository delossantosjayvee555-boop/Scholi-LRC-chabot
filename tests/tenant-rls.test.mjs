import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import '../lib/tenant/context.test.mjs';
import '../lib/tenant/context.api.test.mjs';

test('two schools in local Postgres isolate metadata, subscriptions and writes',async t=>{
 const db=new PGlite({extensions:{pgcrypto}});
 t.after(()=>db.close());
 await db.exec(`create role anon; create role authenticated;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;`);
 await db.exec(await readFile(new URL('../supabase/migrations/202612070002_tenant_foundation.sql',import.meta.url),'utf8'));
 await db.exec(`insert into tenants(slug,name,status) values ('alpha','Alpha','active'),('beta','Beta','active');
 insert into auth.users select id from tenants;
 insert into tenant_memberships(tenant_id,user_id,role,status) select id,id,'member','active' from tenants;
 select set_config('app.uid',id::text,false) from tenants where slug='alpha';
 set role authenticated;`);
 assert.deepEqual((await db.query('select slug from tenants')).rows,[{slug:'alpha'}]);
 assert.equal((await db.query('select * from tenant_memberships')).rows.length,1);
 for(const sql of ['select * from tenant_subscriptions','select * from tenant_domains',"update tenants set name='changed'"])
   await assert.rejects(db.exec(sql),{code:'42501'});
 await db.exec("reset role; update tenant_memberships set status='suspended'; set role authenticated");
 assert.equal((await db.query('select * from tenants')).rows.length,0);
});
