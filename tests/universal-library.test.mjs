import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRecord,searchLibrary} from '../lib/universal-library.mjs';
const record={source:'wikidata',id:'Q123',title:'Adventure manga',kind:'manga',audience:'reviewed-child-safe'};
test('reject unknown providers and unsafe identifiers',()=>{
 assert.equal(normalizeRecord({...record,source:'unknown'}),null);
 assert.equal(normalizeRecord({...record,id:'https://evil.example'}),null);
});
test('search and deduplicate',()=>{
 assert.equal(searchLibrary([record,record],'adventure',{kind:'manga'}).length,1);
 assert.equal(searchLibrary([record],'adventure',{kind:'manhua'}).length,0);
});
test('exclude unclassified material by default',()=>{
 assert.equal(searchLibrary([{...record,audience:'unknown'}],'manga').length,0);
});
test('never imply reading rights',()=>{
 assert.equal(normalizeRecord(record).access,'metadata-only');
});
