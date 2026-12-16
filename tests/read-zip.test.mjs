import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openZip, openCbz, imageSize, pageBlob } from '../lib/read/zip.mjs';

const dir = mkdtempSync(join(tmpdir(), 'zt-'));
// build real PNG/JPEG via python so header parsing is checked against real encoders
const mk = `
import zipfile, struct, zlib, sys, io
def png(w,h):
    raw=b''.join(b'\\x00'+b'\\xff\\x00\\x00'*w for _ in range(h))
    def ch(t,d): c=struct.pack('>I',len(d))+t+d; return c+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\\x89PNG\\r\\n\\x1a\\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
d=sys.argv[1]
with zipfile.ZipFile(d+'/ok.cbz','w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('p10.png',png(8,6)); z.writestr('p2.png',png(4,4)); z.writestr('ComicInfo.xml','<ComicInfo/>'); z.writestr('__MACOSX/x.png',b'junk')
with zipfile.ZipFile(d+'/stored.cbz','w',zipfile.ZIP_STORED) as z: z.writestr('a.png',png(2,2))
with zipfile.ZipFile(d+'/fake.cbz','w') as z: z.writestr('a.png',b'not an image')
big=png(2,2)[:16]+struct.pack('>II',20000,20000)+png(2,2)[24:]
with zipfile.ZipFile(d+'/huge.cbz','w') as z: z.writestr('a.png',big)
with zipfile.ZipFile(d+'/bomb.cbz','w',zipfile.ZIP_DEFLATED) as z: z.writestr('a.png',b'\\x00'*(40*1024*1024))
open(d+'/notzip.cbz','wb').write(b'hello world, definitely not a zip file at all')
`;
execFileSync('python3', ['-c', mk, dir]);
const f = n => new Blob([readFileSync(join(dir, n))]);

test('opens CBZ lazily, natural sort, ignores junk, reads ComicInfo', async () => {
  const c = await openCbz(f('ok.cbz'));
  assert.deepEqual(c.names, ['p2.png', 'p10.png']); assert.equal(c.comicInfo, '<ComicInfo/>');
  const b = await c.page(1); assert.equal(b.type, 'image/png'); assert.deepEqual(imageSize(new Uint8Array(await b.arrayBuffer())), { w: 8, h: 6 });
});
test('stored entries work', async () => { const c = await openCbz(f('stored.cbz')); assert.equal((await c.page(0)).type, 'image/png'); });
test('rejects fake image, pixel bombs, expansion bombs, non-zips', async () => {
  await assert.rejects(async () => (await openCbz(f('fake.cbz'))).page(0), /signature/);
  await assert.rejects(async () => (await openCbz(f('huge.cbz'))).page(0), /dimensions/);
  await assert.rejects(openCbz(f('bomb.cbz')), /expands too large/);
  await assert.rejects(openCbz(f('notzip.cbz')), /Unsupported ZIP|Not a ZIP/);
});
test('declared size lies are caught while inflating', async () => {
  const buf = new Uint8Array(readFileSync(join(dir, 'ok.cbz')));
  const dv = new DataView(buf.buffer); // shrink declared uncompressed size of first central entry
  for (let i = 0; i < buf.length - 4; i++) if (dv.getUint32(i, true) === 0x02014b50) { dv.setUint32(i + 24, 5, true); break; }
  const z = await openZip(new Blob([buf]));
  await assert.rejects(z.read(z.entries[0]), /Expanded size exceeded|Invalid entry size/);
});
test('pageBlob signature', () => assert.throws(() => pageBlob(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])), /signature/));
