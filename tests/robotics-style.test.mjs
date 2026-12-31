import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {TEMPLATES,check} from '../public/robotics/design.mjs';
import {partGeometry,finishPart} from '../public/robotics/robot-style.mjs';

test('robot detailing preserves editable geometry, saved data and run copies',()=>{
  for(const [name,build] of Object.entries(TEMPLATES)){
    const parts=build(),saved=JSON.stringify(parts);
    for(const p of parts){
      const mesh=new T.Mesh(partGeometry(T,p),new T.MeshStandardMaterial({color:p.color}));
      const geometry=mesh.geometry.attributes.position.array.slice();
      finishPart(T,mesh,p,parts);
      assert.deepEqual(mesh.geometry.attributes.position.array,geometry,name);
      assert.ok(mesh.children.length>0&&mesh.children.length<=3,name);
      assert.equal(mesh.clone(true).children.length,mesh.children.length);
      for(const child of mesh.children){
        assert.ok(child.geometry.attributes.position.array.every(Number.isFinite),name);
        const hits=[];
        child.raycast(new T.Raycaster(),hits);
        assert.equal(hits.length,0);
      }
    }
    assert.equal(JSON.stringify(parts),saved,name);
    if(parts.length)assert.deepEqual(check(parts),[],name);
  }
});
