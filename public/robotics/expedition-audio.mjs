// Synthesize effects locally. Nothing downloads or plays before user input.
export function soundscape(types,mode){
  const ctx=new AudioContext(), out=ctx.createGain();
  out.gain.value=.32;out.connect(ctx.destination);
  const sea=mode==='sea', rotor=types.has('propeller'), legs=types.has('leg');
  const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  function channel(hz,noise=false){
    const gain=ctx.createGain(),src=noise?ctx.createBufferSource():ctx.createOscillator();
    gain.gain.value=0;gain.connect(out);
    if(noise){
      src.buffer=buffer;src.loop=true;
      const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=hz;
      src.connect(filter);filter.connect(gain);
    }else{src.type='triangle';src.frequency.value=hz;src.connect(gain);}
    src.start();return gain.gain;
  }
  function pulse(a,b,length,volume){
    const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;
    o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+length);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.012);
    g.gain.exponentialRampToValueAtTime(.0001,t+length);
    o.connect(g);g.connect(out);o.start();o.stop(t+length);
  }
  const wind=channel(sea?950:420,true),motor=channel(rotor?96:types.has('wheel')?135:255);
  const rainfall=channel(3200,true),friction=channel(sea?1600:780,true);
  let bird=1,step=0;
  return {update(p,moving,rain=0){
    const t=ctx.currentTime, flight=p.height>.01, running=moving||flight;
    rainfall.setTargetAtTime(.35*rain,t,.2);
    wind.setTargetAtTime(mode==='grid'?0:(sea?.32:.17)+.08*Math.sin(t*1.6)+.03*p.height,t,.09);
    if(t>bird&&mode!=='grid'){
      pulse(sea?1150:2200,sea?590:3700,sea?.56:.21,.09);
      bird=t+3+Math.random()*4;
    }
    if(legs&&moving&&Math.abs(p.travel-step)>=.63){
      step=p.travel;pulse(158,42,.145,.48);pulse(920,420,.05,.07);
    }
    const spin=rotor&&running;
    motor.setTargetAtTime(spin?.115+.055*Math.sin(t*65):moving&&!legs?.067:0,t,.035);
    friction.setTargetAtTime(running?(sea?.47:spin?.24:flight?.19*(1+Math.sin(t*6)):legs?0:.125):0,t,.04);
  },pause:()=>ctx.suspend(),resume:()=>ctx.resume(),close:()=>ctx.close()};
}
