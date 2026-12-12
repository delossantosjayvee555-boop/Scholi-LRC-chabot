import test from 'node:test';
import assert from 'node:assert/strict';
import { fracture } from '../public/ranking-glass.mjs';

for (const [width, height, count] of [[375, 800, 108], [960, 540, 162]]) {
  test(`Glass at ${width}px forms nonempty triangles around the impact point`, () => {
    const shards = fracture(width, height, () => .5);
    assert.equal(shards.length, count);
    for (const {points:[a,b,c],dx,dy} of shards) {
      assert.ok(Number.isFinite(dx) && Number.isFinite(dy));
      assert.ok(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])) > 0);
    }
    const {x,y,points} = shards[0];
    assert.deepEqual([x+points[0][0],y+points[0][1]], [width/2,height/2]);
  });
}
