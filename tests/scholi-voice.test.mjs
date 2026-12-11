import test, {mock} from 'node:test';
import assert from 'node:assert/strict';
import '../public/scholi-voice.js';

class Utter{constructor(t){this.text=t;}}
function fakeEngine(voices=[]){
  const e={voices,spoken:[],cancelled:0,
    getVoices(){return this.voices;},speak(u){this.spoken.push(u);},cancel(){this.cancelled++;},addEventListener(){},
    fire(kind,extra={}){const u=this.spoken.at(-1);u?.['on'+kind]?.(extra);return u;}};
  return e;
}
const v=(name,lang,local=true,extra={})=>({name,lang,localService:local,voiceURI:name,...extra});
function setup(voices){const e=fakeEngine(voices);globalThis.speechSynthesis=e;globalThis.SpeechSynthesisUtterance=Utter;return e;}
const V=globalThis.ScholiVoice;

test('speech text is cleaned of markdown, links, tables, emoji and in-text citations',()=>{
  const out=V.cleanForSpeech('## Title\n**Bold** and _it_ with [a link](https://x.org/a) 🔊\n| A | B |\n| --- | --- |\n| one | two |\n- item (Smith & Jones, 2020)\nSee https://doi.org/10.1/x and [1].');
  assert.doesNotMatch(out,/[#*_|]|https?:|🔊|\[1\]|Smith/);assert.match(out,/Title\./);assert.match(out,/a link/);assert.match(out,/one, two\./);
});
test('text is split into short sentences and long sentences are broken at commas',()=>{
  const parts=V.chunk('First sentence. Second sentence here!\n\nNew paragraph? Yes.');
  assert.deepEqual(parts.map(p=>p.text),['First sentence. Second sentence here!','New paragraph? Yes.']);assert.deepEqual(parts.map(p=>p.end),[true,true]);
  const long=V.chunk(('word '.repeat(30)+'comma, ').repeat(4)+'end.');assert.ok(long.length>=4);assert.ok(long.every(p=>p.text.length<=175));
});
test('Filipino text is detected, English is not',()=>{
  assert.equal(V.detectLang('Ang photosynthesis ay ang proseso kung paano gumagawa ng pagkain ang mga halaman.'),'fil');
  assert.equal(V.detectLang('Photosynthesis is how plants make food from light.'),'en');
});
test('voice choice: child style prefers a child or soft female voice, natural prefers quality voices, online voices need permission',()=>{
  const voices=[v('Microsoft David','en-US'),v('Microsoft Zira','en-US'),v('Samantha (Enhanced)','en-US'),v('Microsoft Ana Online (Natural)','en-US',false),v('Rosa','fil-PH')];
  assert.equal(V.chooseVoice(voices,{style:'child',lang:'en'}).voice.name,'Samantha (Enhanced)');
  assert.equal(V.chooseVoice(voices,{style:'child',lang:'en',allowOnline:true}).voice.name,'Microsoft Ana Online (Natural)');
  assert.equal(V.chooseVoice(voices,{style:'natural',lang:'en'}).voice.name,'Samantha (Enhanced)');
  assert.equal(V.chooseVoice(voices,{style:'neutral',lang:'fil'}).voice.name,'Rosa');
  const noFil=V.chooseVoice(voices.slice(0,3),{lang:'fil'});assert.equal(noFil.fellBack,true);assert.equal(noFil.voice.lang,'en-US');
  assert.equal(V.chooseVoice([v('Google US English','en-US',false)],{lang:'en'}).voice,null);
  assert.equal(V.chooseVoice([],{lang:'en'}).voice,null);
  assert.equal(V.chooseVoice(voices,{lang:'en',voiceURI:'Microsoft David'}).voice.name,'Microsoft David');
});
test('unsupported browsers get a clear message and no crash',()=>{
  delete globalThis.speechSynthesis;let seen='';
  assert.equal(V.speak('Hello there friend.',{onstate:(s,d)=>{seen=s+':'+d;}}),null);assert.match(seen,/^unsupported:.*cannot read aloud/);assert.equal(V.support().tts,false);
});
test('the first sentence is spoken synchronously (inside the tap), with the chosen style settings',()=>{
  const e=setup([v('Samantha','en-US'),v('Microsoft David','en-US')]);
  V.speak('Hello there. How are you today?',{style:'child',rate:1});
  assert.equal(e.spoken.length,1);const u=e.spoken[0];assert.equal(u.voice.name,'Samantha');assert.ok(u.pitch>1.3&&u.pitch<=2);assert.ok(u.rate<1);assert.equal(u.lang,'en-US');
  V.stop();
  V.speak('Hello there.',{style:'neutral',rate:1});const n=e.spoken.at(-1);assert.equal(n.pitch,1);assert.equal(n.rate,1);V.stop();
});
test('speech has no voices yet (late loading): reading still starts with the default voice',()=>{
  const e=setup([]);V.speak('Hello there.',{style:'natural'});assert.equal(e.spoken.length,1);assert.equal(e.spoken[0].voice,undefined);assert.equal(e.spoken[0].lang,'en-US');V.stop();
});
test('a reading proceeds sentence by sentence with style pauses, then reports finished',()=>{
  mock.timers.enable({apis:['setTimeout']});
  try{
    const e=setup([v('Samantha','en-US')]);const states=[];
    V.speak('One. Two.\n\nThree.',{style:'natural',onstate:(s)=>states.push(s)});
    assert.equal(e.spoken.length,1);e.fire('start');e.fire('end');assert.equal(e.spoken.length,1);
    mock.timers.tick(100);assert.equal(e.spoken.length,1);mock.timers.tick(500);assert.equal(e.spoken.length,2);
    e.fire('start');e.fire('end');mock.timers.tick(1000);
    assert.deepEqual(states,['loading','speaking','finished']);assert.equal(V.state().speaking,false);
  }finally{mock.timers.reset();V.stop();}
});
test('pause stops the engine and resume continues from the same sentence; stop ends everything; errors are friendly',()=>{
  mock.timers.enable({apis:['setTimeout']});
  try{
    const e=setup([v('Samantha','en-US')]);const states=[];
    const c=V.speak('Alpha one. Beta two.\n\nGamma three.',{onstate:(s)=>states.push(s)});
    e.fire('start');e.fire('end');mock.timers.tick(600);assert.match(e.spoken.at(-1).text,/Gamma/);
    c.pause();assert.ok(e.cancelled>=1);e.fire('end');mock.timers.tick(2000);assert.equal(e.spoken.length,2,'a late end event after pause must not skip ahead');
    c.resume();assert.equal(e.spoken.length,3);assert.match(e.spoken.at(-1).text,/Gamma/);
    c.stop();mock.timers.tick(2000);assert.equal(e.spoken.length,3);assert.ok(states.includes('paused')&&states.includes('stopped'));
    const e2=setup([]);const s2=[];V.speak('Hello there.',{onstate:(s,d)=>s2.push(s+':'+d)});e2.fire('error',{error:'not-allowed'});assert.match(s2.at(-1),/error:.*blocked the sound/);
  }finally{mock.timers.reset();V.stop();}
});
test('an engine that rejects a chosen voice falls back to the default voice once',()=>{
  const e=setup([v('Samantha','en-US')]);const s=[];V.speak('Hello there.',{onstate:(x)=>s.push(x)});
  assert.equal(e.spoken[0].voice.name,'Samantha');e.fire('error',{error:'synthesis-failed'});assert.equal(e.spoken.length,2);assert.equal(e.spoken[1].voice,undefined);V.stop();
});
test('settings are validated and persisted',()=>{
  const mem={};globalThis.localStorage={getItem:k=>mem[k]??null,setItem:(k,x)=>{mem[k]=x;}};
  assert.equal(V.loadSettings().style,'natural');V.saveSettings({style:'child',rate:0.9});assert.deepEqual([V.loadSettings().style,V.loadSettings().rate],['child',0.9]);
  mem['scholi.voice.v1']=JSON.stringify({style:'evil',rate:99,allowOnline:'yes'});const s=V.loadSettings();assert.deepEqual([s.style,s.rate,s.allowOnline],['natural',1,false]);
  delete globalThis.localStorage;
});
test('platform detection recognises iOS, Android and in-app browsers',()=>{
  const saved=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const set=(ua,pts=0)=>Object.defineProperty(globalThis,'navigator',{value:{userAgent:ua,maxTouchPoints:pts},configurable:true});
  set('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');assert.equal(V.platform(),'ios');
  set('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',5);assert.equal(V.platform(),'ios');
  set('Mozilla/5.0 (Linux; Android 14; Pixel 8)');assert.equal(V.platform(),'android');
  set('Mozilla/5.0 (Linux; Android 14) FBAN/FB4A');assert.equal(V.platform(),'android');
  set('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');assert.equal(V.platform(),'desktop');
  if(saved)Object.defineProperty(globalThis,'navigator',saved);else delete globalThis.navigator;
});
