import test from 'node:test';
import assert from 'node:assert/strict';
import {challenges} from '../public/anatomy/manual.mjs';
import {chapters} from '../public/anatomy/lesson.mjs';
import {guide} from '../public/anatomy/guide.mjs';

test('Every grade group can jump from each quiz answer to a structure in its own model',()=>{
  assert.deepEqual(Object.keys(challenges).sort(),Object.keys(chapters).sort());
  for(const [name,items] of Object.entries(challenges)){
    assert.equal(items.length,3);
    for(const [prompt,id,note] of items){
      assert.ok(chapters[name].includes(id),name+' '+id);
      assert.ok(guide[id][0] && prompt.endsWith('?') && note.length>15);
    }
  }
});
