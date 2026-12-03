import test from 'node:test';
import assert from 'node:assert/strict';
import { __test } from '../api/academic.mjs';

test('DDC main classes include all ten classes',()=>{assert.equal(__test.DDC.length,10);assert.equal(__test.DDC[0][0],'000');assert.equal(__test.DDC[9][0],'900')});
test('DDC subject keyword mapping gives a preliminary number',()=>{assert.equal(__test.classify('Philippine history').suggested_number,'959.9');assert.equal(__test.classify('robotics').suggested_number,'620')});
test('unknown DDC subject is not falsely assigned',()=>{assert.equal(__test.classify('a very unusual mixed topic xyz').suggested_number,null)});
test('APA formats a journal reference and DOI',()=>{const x=__test.apaReference({authors:[{family:'Santos',given:'Maria L.'},{family:'Reyes',given:'Juan'}],year:2024,title:'A study of reading habits',journal:'Journal of Education',volume:'12',issue:'2',pages:'10-22',doi:'10.1234/example'});assert.match(x,/Santos, M\. L\., & Reyes, J\./);assert.match(x,/\(2024\)\./);assert.match(x,/https:\/\/doi\.org\/10\.1234\/example/)});
test('APA labels absent author data rather than inventing',()=>{assert.match(__test.apaReference({title:'Untitled record'}),/Author unknown/)});
test('URL allowlist blocks arbitrary hosts and permits Crossref',()=>{assert.equal(__test.safeUrl('https://example.com'),null);assert.equal(__test.safeUrl('https://api.crossref.org/works').hostname,'api.crossref.org');assert.equal(__test.safeUrl('http://api.crossref.org'),null)});
