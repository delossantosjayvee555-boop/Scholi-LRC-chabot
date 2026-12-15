import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReadingImport,readingCapabilities} from '../lib/reading-studio.mjs';
test('authorized archive requires server inspection',()=>assert.deepEqual(validateReadingImport({name:'comic.cbz',bytes:1024,rights:'licensed'}),{ok:true,requiresServerInspection:true}));
test('reject unauthorized and oversized uploads',()=>{assert.equal(validateReadingImport({name:'comic.cbz',bytes:1024}).ok,false);assert.equal(validateReadingImport({name:'comic.cbz',bytes:60*1024*1024,rights:'owned'}).ok,false);});
test('reject traversal and executable formats',()=>{for(const name of ['../comic.cbz','script.exe'])assert.equal(validateReadingImport({name,bytes:1024,rights:'owned'}).ok,false);});
test('remote downloads and untrusted extensions remain disabled',()=>{assert.equal(readingCapabilities.remoteDownload,false);assert.equal(readingCapabilities.externalExtensions,false);assert.equal(readingCapabilities.translationWorker,false);});
