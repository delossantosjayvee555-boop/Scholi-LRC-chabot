// The controller and the automatic run share this mechanism model.
// Use the audio clock for blade pulses and gear mesh, independent of frame rate.
export function mechanisms(parts,mode){
  const has=type=>parts.some(p=>p.type===type);
  const props=parts.filter(p=>p.type==='propeller');
  const radius=props.reduce((n,p)=>n+p.sx,0)/(props.length||1);
  return {
    rotors:props.length, pitch:1/Math.sqrt(radius||1),
    marine:mode==='sea'||(mode==='grid'&&props.length===1&&!has('wheel')&&!has('wing')),
    wheels:has('wheel'), legs:has('leg'), arms:has('arm'), wings:has('wing'),
    motor:has('motor'), powered:has('battery'), board:has('board'),sensor:has('sensor')
  };
}

export function mechanismAudio(ctx,out,buffer,parts,mode){
  const model=mechanisms(parts,mode);
  const {marine,rotors,legs,wheels,arms,wings}=model;
  function voice(hz,noise=false,modulation=0){
    const level=ctx.createGain();
    level.gain.value=0;level.connect(out);
    let frequency,rate,depth;
    if(noise){
      const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
      src.buffer=buffer;src.loop=true;
      filter.type='bandpass';filter.Q.value=1.1;
      frequency=filter.frequency;src.connect(filter).connect(level);src.start(0,Math.random());
    }else{
      const src=ctx.createOscillator();
      src.type='triangle';frequency=src.frequency;src.connect(level);src.start();
    }
    frequency.value=hz;
    if(modulation){
      const lfo=ctx.createOscillator(),gain=ctx.createGain();
      depth=gain.gain;depth.value=0;rate=lfo.frequency;
      lfo.connect(gain).connect(level.gain);lfo.start();
    }
    let last=-1,previousPitch,previousRate;
    return (volume,pitch=hz,hzMod=0)=>{
      if(last===volume&&(!volume||(previousPitch===pitch&&previousRate===hzMod)))return;
      previousPitch=pitch;previousRate=hzMod;
      const now=ctx.currentTime,tau=volume? .085 : .065;
      if(last!==volume){
        level.gain.setTargetAtTime(volume,now,tau);
        depth?.setTargetAtTime(volume*modulation,now,tau);
        last=volume;
      }
      if(!volume){
        frequency.setTargetAtTime(hz*.67,now,.09);
      }else{
        frequency.setTargetAtTime(pitch,now,.135);
        rate?.setTargetAtTime(hzMod,now,.12);
      }
    };
  }
  function hit(hz,volume,duration,delay=0,noise=false){
    const start=ctx.currentTime+delay,env=ctx.createGain();
    const src=noise?ctx.createBufferSource():ctx.createOscillator();
    if(noise){
      const filter=ctx.createBiquadFilter();
      filter.type='bandpass';filter.frequency.value=hz;
      src.buffer=buffer;src.connect(filter).connect(env);
    }else{
      src.frequency.setValueAtTime(hz,start);
      src.frequency.exponentialRampToValueAtTime(hz*.45,start+duration);
      src.connect(env);
    }
    env.gain.setValueAtTime(0,start);
    env.gain.linearRampToValueAtTime(volume,start+.004);
    env.gain.exponentialRampToValueAtTime(.0001,start+duration);
    env.connect(out);src.start(start);src.stop(start+duration);
  }
  const blades=Array.from({length:Math.min(4,rotors)},(_,i)=>({
    hum:voice(48,false,.23),wash:voice(500,true,.76),whine:voice(180),
    ratio:1+i*.017
  }));
  const drive=voice(70,false,.16),gear=voice(260,false,.18);
  const tread=wheels&&voice(480,true,.42),joint=(arms||legs)&&voice(380,false,.28);
  const flap=wings&&voice(820,true,.96);
  let active=false,step=0,wing=0,lastHeight=0,lastTravel=0;
  return (p,moving)=>{
    const flying=p.height>.01,working=moving||flying;
    const climbing=p.height>lastHeight+.001,reverse=p.travel<lastTravel;
    if(working&&!active){
      if(model.powered)hit(2600,.24,.045,0,true);
      if(model.board)hit(780,.048,.066,.021);
      if(model.sensor)hit(3300,.08,.028,.085,true);
    }
    if(!working&&active){
      hit(230,.12,.07,.065);hit(1500,.12,.046,.075,true);
    }
    const load=climbing?1.24:moving?1.09:.88;
    for(const b of blades){
      const hz=(marine?53:106)*load*model.pitch*b.ratio;
      const level=working?1/Math.sqrt(blades.length):0;
      b.hum(.108*level,working?hz:32,hz*.51);
      b.whine((marine?.02:.038)*level,hz*3.02);
      b.wash((marine?.52:.27)*level,marine?640:1350*load,hz*.5);
    }
    if(model.motor||(!legs&&!arms&&!wings&&!rotors)){
      drive(working?(rotors?.039:.088):0,118*load,14*load);
      gear(working?.028:0,(reverse?620:445)*load,28);
    }
    if(wheels)tread(moving&&!marine?.26:0,mode==='land'?540:880,16);
    if(arms||legs){
      const swing=Math.abs(Math.cos(p.travel*5));
      joint(moving?.025+.043*swing:0,305+295*swing,32);
      if(moving&&Math.abs(p.travel-step)>=Math.PI/5){
        step=p.travel;
        if(legs){
          hit(161,.46,.155);hit(660,.48,.098,0,true);
          hit(2700,.17,.055,.033,true);
        }
        if(arms)hit(1220,.14,.064,.018,true);
      }
    }
    if(wings){
      flap(flying?.24:0,760,.955);
      if(flying&&Math.abs(p.phase-wing)>1.04){
        wing=p.phase;hit(420,.22,.24,0,true);
      }
    }
    active=working;lastHeight=p.height;lastTravel=p.travel;
  };
}
