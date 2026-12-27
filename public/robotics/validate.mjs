import {TYPES, SHAPES, MATERIALS, PATTERNS} from './design.mjs';
import {DEFS} from './blocks.mjs';
const allowed=new Set(DEFS.map(d=>d.type));
export function validProject(p) {
  const parts=p?.design?.parts;
  if(typeof p?.name!=='string'||!Array.isArray(parts)||!parts.length||parts.length>60) return false;
  if(!parts.every(q=>q&&Object.hasOwn(TYPES,q.type)&&SHAPES.includes(q.shape)&&
    MATERIALS.includes(q.material)&&PATTERNS.includes(q.pattern)&&/^#[0-9a-f]{6}$/i.test(q.color)&&
    ['x','y','z','sx','sy','sz'].every(k=>Number.isFinite(q[k])))) return false;
  let count=0;
  function safe(value,depth) {
    if(depth>300 || ++count>15000) return false;
    if(!value || typeof value!=='object') return true;
    if(Object.hasOwn(value,'type') && value.type!=='' && !allowed.has(value.type)) return false;
    return Object.entries(value).every(([key,v])=> !['__proto__','constructor','prototype','extraState','mutation'].includes(key)&&safe(v,depth+1));
  }
  return safe(p.blocks,0);
}
