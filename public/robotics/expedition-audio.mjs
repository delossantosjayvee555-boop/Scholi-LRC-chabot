import {mechanismAudio} from './robot-audio.mjs';
// Synthesize effects locally. Nothing downloads or plays before user input.
export function soundscape(parts,mode){
  const ctx=new AudioContext(), out=ctx.createGain();
  out.gain.value=.32;out.connect(ctx.destination);
  const sea=mode==='sea';
  const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const robot=mechanismAudio(ctx,out,buffer,parts,mode);
  function channel(hz){
    const gain=ctx.createGain(),src=ctx.createBufferSource();
    gain.gain.value=0;gain.connect(out);
    src.buffer=buffer;src.loop=true;
    const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=hz;
    src.connect(filter);filter.connect(gain);src.start();return gain.gain;
  }
  function pulse(a,b,length,volume){
    const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;
    o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+length);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.012);
    g.gain.exponentialRampToValueAtTime(.0001,t+length);
    o.connect(g);g.connect(out);o.start();o.stop(t+length);
  }
  const wind=channel(sea?950:420),rainfall=channel(3200);
  let bird=1;
  return {update(p,moving,rain=0){
    const t=ctx.currentTime;
    robot(p,moving);
    rainfall.setTargetAtTime(.35*rain,t,.2);
    wind.setTargetAtTime(mode==='grid'?0:(sea?.32:.17)+.08*Math.sin(t*1.6)+.03*p.height,t,.09);
    if(t>bird&&mode!=='grid'){
      pulse(sea?1150:2200,sea?590:3700,sea?.56:.21,.09);
      bird=t+3+Math.random()*4;
    }
  },pause:()=>ctx.suspend(),resume:()=>ctx.resume(),close:()=>ctx.close()};
}
