import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCover} from '../lib/read/cover-admin.mjs';
const record={workId:'mal:123',coverUrl:'https://example.org/cover.jpg',authorizer:'Example publisher',permissionReference:'example-1',attribution:'Example publisher',scope:'commercial-cover-display',grantedOn:'2020-01-01',expiresOn:''};
test('permission validation rejects invalid records',()=>{assert.ok(validateCover(record));for(const patch of [{coverUrl:'http://example.org/a'},{coverUrl:'https://user:pass@example.org/a'},{scope:'personal'},{grantedOn:'2020-02-30'},{expiresOn:'2019-01-01'},{authorizer:''}])assert.equal(validateCover({...record,...patch}),null);});
test('source and deployed cover engine retain integration hooks',()=>{for(const path of ['read-studio/src/app.js','public/scholi-read.html']){const s=readFileSync(new URL('../'+path,import.meta.url),'utf8');for(const marker of ['coverPermissionsReady','rememberCover','featuredRead','failedCoverUrls','/api/read/cover-admin','schemes.some'])assert.ok(s.includes(marker),path+': '+marker);}});
test('gateway retains borrowing and cover routes',()=>{const s=readFileSync(new URL('../api/gateway.mjs',import.meta.url),'utf8');assert.ok(s.includes("p.startsWith('/api/top/')"));assert.ok(s.includes("p==='/api/read/cover-admin'"));});
test('admin page has frame protection',()=>{const v=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));assert.ok(v.headers.some(h=>h.source.includes('read-cover-admin')&&h.headers.some(x=>x.key==='X-Frame-Options'&&x.value==='SAMEORIGIN')));});
