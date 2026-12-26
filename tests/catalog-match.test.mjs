import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogMatch} from '../read-studio/src/catalog-match.mjs';
test('catalog combines multilingual metadata and identifiers without guessing missing fields',()=>{
 const work={title:'El Filibusterismo',creators:[{name:'José Rizal'}],year:1891,subjects:['Fiction'],identifiers:{isbn:['978-1-234']},altTitles:['小説']};
 for(const term of ['Rizal Jose','1891 fiction','9781234','小説','El Filibusterismo'])assert.ok(catalogMatch(work,term));
 for(const term of ['1892','Rizal science','!!!'])assert.equal(catalogMatch(work,term),false);
});
