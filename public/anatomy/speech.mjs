// Only speak the fixed lesson scripts. Never send chat or account data to a voice.
export function englishVoices(voices){
  const score=v=>/natural|neural|enhanced|premium/i.test(v.name)?3:/google|samantha|ava|serena/i.test(v.name)?2:v.default?1:0;
  return voices.filter(v=>/^en(-|_|$)/i.test(v.lang)).sort((a,b)=>score(b)-score(a));
}
export function speaker($,env=window){
  const synth=env.speechSynthesis, Utterance=env.SpeechSynthesisUtterance;
  const menu=$('#voice'),speed=$('#rate'),notice=$('#notice');
  let voices=[],active=null,token=0,timer;
  function refresh(){
    if(!synth||!Utterance)return;
    const previous=menu.value;
    voices=englishVoices(synth.getVoices());
    menu.replaceChildren();
    for(const v of [null,...voices]){
      const opt=env.document.createElement('option');
      opt.value=v?.voiceURI||'';
      opt.textContent=v?v.name+' · '+v.lang:'Automatic · English';
      menu.append(opt);
    }
    if(voices.some(v=>v.voiceURI===previous))menu.value=previous;
  }
  refresh();
  synth?.addEventListener?.('voiceschanged',refresh);
  function stop(){
    token++;clearTimeout(timer);
    // Some speech engines report cancellation synchronously.
    const pending=active;active=null;
    if(pending)synth.cancel();
  }
  function read(lines,audio,highlight,done){
    stop(); const run=token;
    let index=0;
    notice.textContent='';
    function next(){
      if(token!==run)return;
      if(index===lines.length){done();return}
      const line=lines[index],rate=Number(speed.value)||1;
      highlight(index++);
      const duration=Math.max(2100,line.split(/\s+/).length*420/rate);
      function timed(){
        if(audio)notice.textContent='Voice unavailable. Following the text instead.';
        audio=false;
        timer=setTimeout(next,duration);
      }
      if(!audio||!synth||!Utterance){timed();return}
      const u=new Utterance(line);
      active=u;
      const voice=voices.find(v=>v.voiceURI===menu.value)||voices[0];
      if(voice)u.voice=voice;
      u.lang=voice?.lang||'en-US';u.rate=rate;
      const current=()=>run===token&&active===u;
      function fail(){
        if(!current())return;
        active=null;clearTimeout(timer);synth.cancel();timed();
      }
      u.onend=()=>{
        if(!current())return;
        active=null;clearTimeout(timer);timer=setTimeout(next,230);
      };
      u.onerror=fail;
      u.onstart=()=>{
        if(!current())return;
        clearTimeout(timer);timer=setTimeout(fail,duration*2+6500);
      };
      timer=setTimeout(fail,6500);
      try{synth.speak(u)}catch{fail()}
    }
    next();
  }
  return {read,stop,dispose(){stop();synth?.removeEventListener?.('voiceschanged',refresh)}};
}
