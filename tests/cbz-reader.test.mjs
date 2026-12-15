import test from 'node:test';
import assert from 'node:assert/strict';
import {readCbz} from '../public/scholi-cbz.mjs';
function archive(name='page1.png',data=Buffer.from([137,80,78,71,13,10,26,10])){
 const n=Buffer.from(name),h=Buffer.alloc(30),c=Buffer.alloc(46),e=Buffer.alloc(22);
 h.writeUInt32LE(0x04034b50);h.writeUInt32LE(data.length,18);h.writeUInt32LE(data.length,22);h.writeUInt16LE(n.length,26);
 c.writeUInt32LE(0x02014b50);c.writeUInt32LE(data.length,20);c.writeUInt32LE(data.length,24);c.writeUInt16LE(n.length,28);
 e.writeUInt32LE(0x06054b50);e.writeUInt16LE(1,8);e.writeUInt16LE(1,10);e.writeUInt32LE(c.length+n.length,12);e.writeUInt32LE(h.length+n.length+data.length,16);
 return new Blob([h,n,data,c,n,e]);
}
test('stored CBZ image is extracted locally',async()=>{const files=await readCbz(archive());assert.equal(files.length,1);assert.equal(files[0].name,'page1.png');assert.equal(files[0].type,'image/png')});
test('invalid image signature is rejected',async()=>{await assert.rejects(readCbz(archive('page.png',Buffer.from('not image'))),/signature/)});
test('truncated archive is rejected',async()=>{await assert.rejects(readCbz(new Blob(['bad'])),/ZIP/)});
test('non-image entries are not returned',async()=>{await assert.rejects(readCbz(archive('script.html')),/No supported images/)});
