import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
test('owners submit privately and only teachers can publish to their class',async()=>{
 const db=new PGlite();
 const id=n=>'11111111-1111-4111-8111-11111111111'+n;
 try {
  await db.exec(`create schema auth; create schema scholi_read; create role authenticated; create role anon;
    create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;
    grant usage on schema auth to authenticated;`);
  await db.exec(readFileSync('supabase/migrations/004_robotics.sql','utf8'));
  await db.exec(`insert into public.robot_members values
    ('${id(1)}','${id(8)}',false),('${id(2)}','${id(8)}',false),
    ('${id(3)}','${id(8)}',true),('${id(4)}','${id(9)}',true); set role authenticated;`);
  const as=n=>db.exec("set app.uid='"+id(n)+"'");
  const count=async()=> (await db.query('select id from public.robot_projects')).rows.length;
  await as(1);
  await db.exec(`insert into public.robot_projects(id,classroom,project) values ('${id(5)}','${id(8)}','{}')`);
  assert.equal(await count(),1);
  await db.exec('update public.robot_projects set visible=true');
  await as(2); assert.equal(await count(),0);
  await as(3); assert.equal(await count(),1);
  await db.exec('update public.robot_projects set visible=true');
  await as(2); assert.equal(await count(),1);
  await as(4); assert.equal(await count(),0);
  await as(3); await db.exec('update public.robot_projects set visible=false');
  await as(2); assert.equal(await count(),0);
  await assert.rejects(db.exec('select owner_id from public.robot_projects'));
  await assert.rejects(db.exec('update public.robot_members set teacher=true'));
  await db.exec('reset role; delete from public.robot_members; set role authenticated');
  await as(1); assert.equal(await count(),0);
 } finally {await db.close();}
});
