import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
await import('../public/scholi-export.js'); // classic UMD script; attaches to globalThis under "type":"module"
const X = globalThis.ScholiExport;
const recs=[{title:'Reading habits',authors:[{family:'Santos',given:'Maria'},{name:'Acme Org'}],year:2023,container_title:'J. Educ.',volume:'4',pages:'1-9',doi:'10.1/x'},{title:'=SUM(A1)',authors:[]}];

test('crc32 matches the standard check value',()=>{assert.equal(X.crc32(new TextEncoder().encode('123456789')),0xcbf43926)});
test('zipStore writes a readable archive (local header, names, central directory)',()=>{const z=Buffer.from(X.zipStore([['a.txt','hello']]));assert.equal(z.readUInt32LE(0),0x04034b50);assert.ok(z.includes('a.txt'));assert.equal(z.readUInt32LE(z.length-22),0x06054b50)});
test('BibTeX output has key, joined authors and en-dash pages',()=>{const b=X.toBibtex(recs);assert.match(b,/@article\{Santos2023a,/);assert.match(b,/author = \{Santos, Maria and Acme Org\}/);assert.match(b,/pages = \{1--9\}/)});
test('RIS output is well formed',()=>{const r=X.toRis(recs);assert.match(r,/^TY  - JOUR\nAU  - Santos, Maria\nAU  - Acme Org/);assert.equal((r.match(/ER  - /g)||[]).length,2)});
test('CSV neutralises spreadsheet formula injection and escapes quotes',()=>{const c=X.toCsv([{title:'=SUM(A1)',authors:[]},{title:'He said "hi"',authors:[]}]);assert.match(c,/"'=SUM\(A1\)"/);assert.match(c,/"He said ""hi"""/)});
