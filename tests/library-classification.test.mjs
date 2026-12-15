import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyMetadata,findDuplicateCandidates} from '../lib/library-classification.mjs';
test('subject tags never approve child safety',()=>{const r=classifyMetadata({title:'School library mathematics',audience:'unclassified'});assert.deepEqual(r.subjects,['education','mathematics','library']);assert.equal(r.reviewRequired,true);});
test('cross-source candidates preserve both originals',()=>{const a={source:'crossref',title:'A Study!',authors:['Jane Doe']},b={source:'openalex',title:'a study',authors:['Jane Doe']};assert.deepEqual(findDuplicateCandidates([a,b]),[[a,b]]);});
test('missing authors and same-source records do not merge',()=>{assert.deepEqual(findDuplicateCandidates([{source:'crossref',title:'Study'},{source:'openalex',title:'Study'}]),[]);});
