import test from 'node:test';
import assert from 'node:assert/strict';
import {totals} from '../scripts/sync-circulation.mjs';
import {mergeTotals} from '../lib/top/sync.mjs';
import {cleanBoard,publicBoard} from '../public/top-core.mjs';
const csv='name,grade,section,title\n"Able, Eva",6,A,Sun\nEva Able,6,A,Moon\nLee Bee,5,B,Sun';
test('masked totals, hidden first import, repeat sync preserves covers and settings',()=>{
 const data=totals(csv);
 assert.equal(data.borrowers[0].name,'Eva A.');
 assert.equal(data.borrowers[0].count,2);
 const first=mergeTotals(cleanBoard(),data);
 assert.deepEqual(publicBoard(first).grades,[]);
 first.updated='saved';
 first.settings.showBorrowers=true;
 first.books[0].cover=45;
 const next=mergeTotals(first,data);
 assert.deepEqual(next.books,first.books);
 assert.equal(next.books[0].borrowed,2);
 assert.equal(publicBoard(next).grades.length,2);
});
test('bad input cannot clear a board',()=>{
 for(const bad of ['',csv+',extra',csv+'\nA,2,A,']) assert.throws(()=>totals(bad));
 assert.equal(mergeTotals(cleanBoard(),{books:[],borrowers:[]}),null);
});
