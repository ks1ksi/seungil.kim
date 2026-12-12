// Live Web Audio score. All times below are in seconds on the audio clock.
'use strict';
(() => {
  const shell=document.getElementById('shell');
  const button=document.getElementById('sound');
  // Each partial is [frequency ratio, amplitude in thousandths, stereo pan].
  // Keep the bass centered and give each planet a different upper register.
  const worlds=[
    { // Caelum
      root:73.416, arrival:[4,6], scale:[4,4.5,5,6,7.5,8],
      partials:[[1,41,0],[2,49,0],[3,38,-.22],[3.005,17,.32],[4,37,.1],
        [4.5,12,-.4],[6,18,.46],[10,8,-.35],[12,5,.54]]
    },
    { // Ember
      root:65.406, arrival:[4.8,6], scale:[4,4.5,4.8,6,7.2,8],
      partials:[[1,49,0],[2,47,0],[3,43,-.12],[4,30,.21],[4.8,25,-.22],
        [6,16,.35],[7.2,10,.08],[9.6,6,.4],[12.02,4,-.26]]
    },
    { // Pelagos
      root:82.407, arrival:[4.5,9], scale:[3,4,4.5,6,8,9], ripple:true,
      partials:[[1,36,0],[2,46,0],[3,31,.29],[4,36,-.1],[4.5,29,.1],
        [6,20,-.3],[6.009,14,.34],[9,11,.5],[12,7,-.55]]
    },
    { // Vesper
      root:61.735, arrival:[3,8], scale:[2,3,4,6,8,9],
      partials:[[1,48,0],[2,35,0],[3,40,-.16],[4,44,.12],[6,29,.32],
        [6.008,15,-.36],[8,11,.48],[9,7,-.5],[12,5,.1]]
    }
  ];
  let world=worlds[0], motion={speed:0,zoom:1,immersive:false};

  function createMix(ctx){
    function gain(target,value){
      const node=ctx.createGain();
      node.gain.value=value;
      node.connect(target);
      return node;
    }
    function pan(target,position){
      if(!position||!ctx.createStereoPanner)return target;
      const node=ctx.createStereoPanner();
      node.pan.value=position;
      node.connect(target);
      return node;
    }
    const filter=ctx.createBiquadFilter();
    filter.type='lowpass';filter.frequency.value=2350;filter.Q.value=.1;
    filter.connect(ctx.destination);
    const master=gain(filter,.56);
    const bass=ctx.createBiquadFilter();
    bass.type='lowshelf';bass.frequency.value=165;bass.connect(master);
    const bed=gain(bass,1);
    const wet=gain(master,1),room=ctx.createGain();
    // A finite stereo tail. The short link sounds never enter this path.
    for(const [time,level,x] of [[.28,.74,-.42],[.462,.56,.44],[.773,.34,-.18],[1.295,.16,.16]]){
      const delay=ctx.createDelay(1.5);
      delay.delayTime.value=time;
      room.connect(delay);
      delay.connect(gain(pan(wet,x),level));
    }

    const sources=new Set();
    function play(source,target,t,end){
      sources.add(source);
      source.onended=()=>{sources.delete(source);source.disconnect()};
      source.connect(target);
      source.start(t);
      if(end!==undefined)source.stop(end);
      return source;
    }
    function tone(target,hz,t,end){
      const osc=ctx.createOscillator();
      osc.frequency.value=hz;
      return play(osc,target,t,end);
    }
    // Explicit ramp points can be interrupted partway through an attack even
    // on engines without cancelAndHoldAtTime. Curves cannot overlap in Web Audio.
    function hold(param,t){
      if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t);
      else{
        const value=param.value;
        param.cancelScheduledValues(t);
        param.setValueAtTime(value,t);
      }
    }
    function release(voice,seconds=.035){
      if(!voice)return;
      const t=ctx.currentTime;
      hold(voice.volume.gain,t);
      voice.volume.gain.linearRampToValueAtTime(0,t+seconds);
      for(const s of voice.nodes)if(sources.has(s))s.stop(t+seconds+.005);
    }
    function fade(param,t,duration,incoming){
      const from=param.value;
      param.cancelScheduledValues(t);
      param.setValueAtTime(from,t);
      for(let i=1;i<=12;i++){
        const angle=i*Math.PI/24;
        param.linearRampToValueAtTime(incoming?Math.sin(angle):from*Math.cos(angle),t+duration*i/12);
      }
    }
    let pad,retiring;
    function newPad(seconds){
      const t=ctx.currentTime;
      // Bound the number of sustained voices even when reduced motion makes
      // consecutive planet changes instantaneous.
      release(retiring);
      retiring=pad;
      if(retiring){
        fade(retiring.volume.gain,t,seconds,false);
        for(const s of retiring.nodes)s.stop(t+seconds+.01);
      }
      const volume=gain(bed,0),nodes=[];
      const halo=gain(volume,motion.immersive ? .009 : 0);
      pad={volume,nodes,halo};
      fade(volume.gain,t,seconds,true);
      world.partials.forEach(([ratio,level,x],i)=>{
        const amplitude=level*.001;
        const layer=gain(pan(volume,x),amplitude);
        const depth=i<2 ? .17 : i<6 ? .31 : .68;
        const rate=world.ripple ? .081+i*.032 : .026+i*.013;
        nodes.push(tone(layer,world.root*ratio,t));
        nodes.push(tone(gain(layer.gain,depth*amplitude),rate,t));
      });
      nodes.push(tone(pan(halo,-.48),world.root*world.arrival[1]*2.002,t));
    }

    let melody;
    function phrase(echo){
      const volume=gain(master,1);
      if(echo)volume.connect(gain(room,echo));
      return {volume,nodes:[]};
    }
    function chime(group,ratio,wait,level,length,x,attack){
      const t=ctx.currentTime+wait;
      const voice=pan(group.volume,x);
      for(const [partial,strength,tail] of [[1,1,1],[2.002,.116,.61],[3.003,.031,.32]]){
        const env=gain(voice,0);
        const end=t+attack+length*tail;
        env.gain.setValueAtTime(0,t);
        env.gain.linearRampToValueAtTime(level*strength,t+attack);
        env.gain.exponentialRampToValueAtTime(.00001,end);
        group.nodes.push(tone(env,world.root*ratio*partial,t,end+.02));
      }
    }
    function signature(){
      melody=phrase(.32);
      chime(melody,world.scale[2],.055,.022,2.3,-.24,.074);
      chime(melody,6,.39,.027,2.3,.22,.074);
      chime(melody,8,.805,.032,2.3,.04,.074);
    }
    function arrive(){
      release(melody);
      newPad(.8);
      melody=phrase(.28);
      const [first,last]=world.arrival;
      chime(melody,first,.1,.025,2,-.23,.115);
      chime(melody,last,.455,.018,2.5,.32,.15);
    }
    function note(index){
      chime(phrase(0),world.scale[index],0,.018,.46,.04,.018);
    }

    let sweep,charge;
    function charging(on){
      release(charge);charge=null;
      if(!on)return;
      const t=ctx.currentTime;
      const volume=gain(master,0),osc=tone(volume,world.root,t,t+.75);
      osc.frequency.setValueAtTime(world.root,t);
      osc.frequency.exponentialRampToValueAtTime(world.root*2,t+.45);
      volume.gain.setValueAtTime(0,t);
      volume.gain.linearRampToValueAtTime(.016,t+.42);
      volume.gain.linearRampToValueAtTime(0,t+.73);
      charge={volume,nodes:[osc]};
    }
    function cancel(){
      charging(false);
      release(sweep);sweep=null;
      const t=ctx.currentTime;
      hold(bed.gain,t);
      bed.gain.linearRampToValueAtTime(1,t+.065);
    }
    function jump({warp,crossing,duration}){
      cancel();
      release(melody);melody=null;
      const t=ctx.currentTime,peak=t+crossing;
      const volume=gain(master,0),osc=tone(volume,world.root,t,t+duration+.02);
      osc.frequency.setValueAtTime(world.root,t);
      osc.frequency.exponentialRampToValueAtTime(world.root*(warp?6:3),peak);
      osc.frequency.exponentialRampToValueAtTime(61,t+duration*.94);
      volume.gain.setValueAtTime(0,t);
      volume.gain.linearRampToValueAtTime(warp ? .022 : .013,Math.max(t+.005,peak-.055));
      volume.gain.exponentialRampToValueAtTime(.00001,t+duration);
      sweep={volume,nodes:[osc]};
      if(warp){
        // Dip the pad briefly at the visual crossing, then let the new chord bloom.
        hold(bed.gain,t);
        bed.gain.linearRampToValueAtTime(1,t+crossing*.7);
        bed.gain.linearRampToValueAtTime(.12,peak);
        bed.gain.linearRampToValueAtTime(1,peak+.17);
      }
    }

    let noise,wind;
    function updateView(previous){
      const {speed,zoom,immersive}=motion;
      const t=ctx.currentTime;
      if(zoom!==previous?.zoom||immersive!==previous?.immersive){
        bass.gain.setTargetAtTime(Math.min(3,3*(zoom-1)),t,.15);
        wet.gain.setTargetAtTime((immersive?1.4:1)+.18*(zoom-1),t,.2);
        pad.halo.gain.setTargetAtTime(immersive ? .009 : 0,t,.28);
      }
      if(speed===previous?.speed)return;
      if(!speed){
        release(wind,.12);wind=null;
        return;
      }
      if(!wind){
        if(!noise){
          noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
          const data=noise.getChannelData(0);
          for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
        }
        const source=ctx.createBufferSource();
        source.buffer=noise;source.loop=true;
        const band=ctx.createBiquadFilter(),volume=gain(master,0);
        band.type='bandpass';band.Q.value=.75;band.connect(volume);
        wind={volume,band,nodes:[play(source,band,t)]};
      }
      wind.band.frequency.setTargetAtTime(200+speed*530,t,.08);
      wind.volume.gain.setTargetAtTime(.04*speed,t,.06);
    }
    let nextStar=ctx.currentTime+12;
    function meteor(x){
      if(ctx.currentTime<nextStar||wind||charge)return;
      nextStar=ctx.currentTime+20;
      chime(phrase(.26),12,0,.007,1.15,x*.66,.09);
    }
    function dispose(){
      const t=ctx.currentTime;
      master.gain.setTargetAtTime(0,t,.012);
      for(const source of sources)source.stop(t+.08);
      // Drop the entire echo path as well as any future scheduled notes.
      if(ctx.state!=='running')filter.disconnect();
      else setTimeout(()=>filter.disconnect(),120);
    }
    newPad(1.6);
    updateView();
    return {signature,arrive,note,charging,cancel,jump,updateView,meteor,dispose};
  }

  let audio,mix,revision=0,shutdown,hoverTimer,enabled=false;
  function setButton(on){
    enabled=on;
    button.setAttribute('aria-pressed',String(on));
    document.getElementById('sound-label').textContent=on?'on':'off';
  }
  function silence(){
    ++revision;
    clearTimeout(hoverTimer);
    mix?.dispose();mix=null;
    clearTimeout(shutdown);
    if(audio)shutdown=setTimeout(()=>audio.suspend().catch(()=>{}),200);
  }
  async function start(intro){
    if(mix||document.hidden)return;
    const id=++revision;
    clearTimeout(shutdown);
    try{
      if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();
      await audio.resume();
      if(id!==revision||!enabled||document.hidden)return;
      mix=createMix(audio);
      if(intro)mix.signature();
    }catch{
      if(id!==revision)return;
      setButton(false);silence();
      audio?.close().catch(()=>{});audio=null;
      clearTimeout(shutdown);
      shell.dispatchEvent(new CustomEvent('orbit-sound-error'));
    }
  }
  button.addEventListener('click',()=>{
    setButton(!enabled);
    if(enabled)start(true);
    else silence();
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)silence();
    else if(enabled)start(false);
  });
  window.addEventListener('pagehide',silence);
  window.addEventListener('pageshow',e=>{
    if(e.persisted&&enabled&&!document.hidden&&!mix)start(false);
  });
  shell.addEventListener('orbit-hover',({detail})=>{
    clearTimeout(hoverTimer);
    if(mix&&detail>=0)hoverTimer=setTimeout(()=>mix?.note(detail),120);
  });
  shell.addEventListener('orbit-note',e=>mix?.note(e.detail));
  shell.addEventListener('orbit-world',e=>{
    clearTimeout(hoverTimer);
    world=worlds[e.detail];
    mix?.arrive();
  });
  shell.addEventListener('orbit-jump',e=>mix?.jump(e.detail));
  shell.addEventListener('orbit-cancel',()=>mix?.cancel());
  shell.addEventListener('orbit-charge',e=>mix?.charging(e.detail));
  shell.addEventListener('orbit-meteor',e=>mix?.meteor(e.detail));
  shell.addEventListener('orbit-motion',e=>{
    const previous=motion;
    motion=e.detail;
    mix?.updateView(previous);
  });
})();
