import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../public/' + file, import.meta.url), 'utf8');
const script = read('chat-sphere.js');

test('the existing owl logo is centered in a visible, responsive canvas orb', () => {
  const html = read('index.html'), css = read('chat-access.css');
  assert.match(html, /id="chatOrbStage"><canvas id="chatSphere" aria-hidden="true"><\/canvas><img src="\/favicon.svg"/);
  assert.match(html, /src="\/chat-sphere\.js"/);
  assert.match(css, /#chatBrand #chatSphere\{display:block/);
  assert.doesNotMatch(css, /#chatBrand canvas\{display:none/);
  assert.match(css, /@media\(max-width:860px\)/);
});

function fixture({ open = false, reduced = false, hidden = false, mobile = false } = {}) {
  const callbacks = new Map(), events = {}, windowEvents = {};
  let next = 0, draws = 0, observeDialog, observeSize, motionChange, arcs = 0;
  const dialog = {open};
  const stage = { addEventListener(){}, getBoundingClientRect(){return {width:160,height:160,left:0,top:0}} };
  const noop = () => {};
  const ctx = {
    setTransform:noop, clearRect(){draws++}, createRadialGradient(){return {addColorStop:noop}},
    createLinearGradient(){return {addColorStop:noop}}, fillRect:noop, beginPath:noop, moveTo:noop,
    lineTo:noop, stroke:noop, fill:noop, arc(x,y,r){ assert.ok([x,y,r].every(Number.isFinite)); assert.ok(r>0); arcs++; }
  };
  const cv = { clientWidth:mobile?160:370, clientHeight:mobile?160:370, getContext:()=>ctx, closest:s=>s==='dialog'?dialog:stage };
  const motion = {matches:reduced, addEventListener(e,cb){motionChange=cb}};
  const document = {hidden, getElementById:()=>cv, addEventListener(e,cb){events[e]=cb}};
  vm.runInNewContext(script, {
    document, window:{devicePixelRatio:3,addEventListener(e,cb){windowEvents[e]=cb}},
    matchMedia:q=>q.includes('reduced-motion')?motion:{matches:mobile},
    requestAnimationFrame:cb=>{callbacks.set(++next,cb);return next},
    cancelAnimationFrame:id=>callbacks.delete(id),
    ResizeObserver:class {constructor(cb){observeSize=cb} observe(){}},
    MutationObserver:class {constructor(cb){observeDialog=cb} observe(){}}
  });
  return { dialog, cv, document, motion, callbacks,
    drawCount:()=>draws, arcCount:()=>arcs, changeDialog:()=>observeDialog(), resize:()=>observeSize(),
    visibility:()=>events.visibilitychange(), changeMotion:()=>motionChange(),
    tick(now){const [id,cb]=callbacks.entries().next().value; callbacks.delete(id);cb(now);}
  };
}
test('orb runs only while sign-in is open and visible, and stops after sign-in', () => {
  const f=fixture();
  assert.equal(f.callbacks.size,0);assert.equal(f.drawCount(),0);
  f.dialog.open=true;f.changeDialog();
  assert.equal(f.callbacks.size,1);assert.equal(f.cv.width,740);assert.ok(f.arcCount()>0);
  f.tick(40);f.tick(80);assert.ok(f.drawCount()>=3);
  f.document.hidden=true;f.visibility();assert.equal(f.callbacks.size,0);
  f.document.hidden=false;f.visibility();assert.equal(f.callbacks.size,1);
  f.dialog.open=false;f.changeDialog();assert.equal(f.callbacks.size,0);
});
test('mobile orb is rendered and reduced-motion mode uses a static frame', () => {
  const f=fixture({open:true,reduced:true,mobile:true});
  assert.equal(f.cv.width,320);assert.ok(f.arcCount()>0);assert.equal(f.callbacks.size,0);
  f.cv.clientWidth=f.cv.clientHeight=140;f.resize();assert.equal(f.cv.width,280);
  f.motion.matches=false;f.changeMotion();assert.equal(f.callbacks.size,1);
  f.motion.matches=true;f.changeMotion();assert.equal(f.callbacks.size,0);
});
