import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { normalizeWork, validateWork, toSql, toCsv, toJson, isbnValid, apaReference, callNumber, categorize } from '../lib/read/schema.mjs';

const pd = normalizeWork({ source:'gutenberg', sourceId:'1342', title:"Pride and Prejudice", creators:[{name:'Austen, Jane',born:1775,died:1817}],
  kind:'novel', language:'en', year:1813, access:'read-here', rights:{status:'public-domain',statement:'PD in the US'}, readable:{type:'gutenberg',id:'1342'},
  subjects:['Domestic fiction','England -- Fiction'], identifiers:{isbn:['9780141439518','1234567890'], gutenberg:'1342'},
  links:[{label:'Project Gutenberg',url:'https://www.gutenberg.org/ebooks/1342',kind:'read'},{label:'bad',url:'javascript:alert(1)'}], rating:'general' });

test('normalize: categories, links and isbn are cleaned', () => {
  assert.equal(pd.id, 'gutenberg:1342');
  assert.deepEqual(pd.identifiers.isbn, ['9780141439518']);
  assert.equal(pd.links.length, 1);
  assert.ok(pd.categories.includes('novels') && pd.categories.includes('classics') && pd.categories.includes('fiction'));
  assert.equal(validateWork(pd).filter(i => i.level === 'error').length, 0);
});
test('rights rule: copyrighted work can never be read-here', () => {
  const w = normalizeWork({ source:'mangadex', sourceId:'x', title:'T', kind:'manga', access:'read-here', rights:{status:'copyrighted'}, readable:{type:'mangadex',id:'x'} });
  assert.equal(w.access, 'metadata-only'); assert.equal(w.readable, null);
});
test('rejects junk', () => { assert.equal(normalizeWork(null), null); assert.equal(normalizeWork({source:'X!',sourceId:'1',title:'a'}), null); assert.equal(normalizeWork({source:'ok',sourceId:'',title:'a'}), null); });
test('isbn checksum', () => { assert.ok(isbnValid('978-0-14-143951-8')); assert.ok(isbnValid('0306406152')); assert.ok(!isbnValid('9780141439519')); });
test('comics categorise by kind', () => { const w = normalizeWork({source:'anilist',sourceId:'1',title:'X',kind:'manhwa'}); assert.deepEqual(w.categories.sort(), ['comics','manhwa']); assert.match(callNumber(w), /^COM /); });
test('APA reference', () => { assert.match(apaReference(pd), /^Austen, J\. \(1813\)\. Pride and Prejudice\. Project Gutenberg\./); });
test('csv/json exporters', () => { assert.match(toCsv([pd]), /gutenberg:1342,Pride and Prejudice,"Austen, Jane"/); assert.equal(JSON.parse(toJson([pd])).works[0].id, 'gutenberg:1342'); });

test('SQL migrations and generated inserts run on real Postgres (pglite)', async () => {
  const db = new PGlite();
  await db.exec("create schema auth; create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;");
  await db.exec(readFileSync(new URL('../supabase/scholi_read/001_scholi_read.sql', import.meta.url), 'utf8'));
  await db.exec(readFileSync(new URL('../supabase/scholi_read/002_reader_user_data.sql', import.meta.url), 'utf8'));
  const evil = normalizeWork({ source:'mangadex', sourceId:"o'brien", title:"It's; drop table x;--", kind:'manga', rating:'general', creators:['A'], tags:["q'"] });
  const sql = toSql([pd, evil]);
  await db.exec(sql); await db.exec(sql); // idempotent
  assert.equal((await db.query('select count(*)::int n from scholi_read.works')).rows[0].n, 2);
  assert.equal((await db.query("select title from scholi_read.works where source_id=$1", ["o'brien"])).rows[0].title, "It's; drop table x;--");
  assert.equal((await db.query("select count(*)::int n from scholi_read.work_categories where work_id='gutenberg:1342'")).rows[0].n, pd.categories.length);
  assert.equal((await db.query("select count(*)::int n from scholi_read.works_school")).rows[0].n, 2);
  await assert.rejects(db.exec("insert into scholi_read.works(id,source,source_id,title,kind,access,rights_status) values('a:1','a1','1','t','manga','read-here','copyrighted')"));
});
