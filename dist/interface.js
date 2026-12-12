'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const clock=$('clock');
  const kst=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  function updateClock(){
    const date=new Date();
    clock.dateTime=date.toISOString();
    clock.textContent=kst.format(date)+' KST';
  }
  let clockTimer;
  function syncClock(){
    const visible=!document.hidden&&clock.parentElement.getClientRects().length>0;
    if(!visible){
      clearInterval(clockTimer);clockTimer=null;
    }else if(!clockTimer){
      updateClock();
      clockTimer=setInterval(updateClock,1000);
    }
  }
  syncClock();
  document.addEventListener('visibilitychange',syncClock);
  if(window.ResizeObserver)new ResizeObserver(syncClock).observe(clock.parentElement);
  else window.addEventListener('resize',syncClock);

  let dismiss;
  function toast(message,delay=2000){
    const notice=$('notice');
    notice.textContent=message;
    notice.classList.add('show');
    clearTimeout(dismiss);
    dismiss=setTimeout(()=>{notice.classList.remove('show')},delay);
  }
  $('copy').addEventListener('click',async()=>{
    const address=$('email').getAttribute('href').slice(7);
    let copied=false;
    try{
      await navigator.clipboard.writeText(address);copied=true;
    }catch{
      const tmp=document.createElement('textarea');
      tmp.value=address;tmp.readOnly=true;
      tmp.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none';
      document.body.appendChild(tmp);
      tmp.focus();tmp.select();tmp.setSelectionRange(0,address.length);
      try{copied=document.execCommand('copy')}catch{}
      tmp.remove();$('copy').focus({preventScroll:true});
    }
    if(copied)toast('Email copied');
    else window.prompt('Copy this email address',address);
  });

  // An original, gently detuned synth pad. No audio context exists until consent.
  const button=$('sound');
  let audio,bus,delay,feedback,enabled=false,starting=false,shutdown,world=0;
  const pads=[],voices=new Set();
  const roots=[73.416,65.406,82.407,61.735];
  function buildAudio(){
    audio=new (window.AudioContext||window.webkitAudioContext)();
    bus=audio.createGain();bus.gain.value=0;
    const filter=audio.createBiquadFilter();
    filter.type='lowpass';filter.frequency.value=1650;filter.Q.value=.23;
    bus.connect(filter);filter.connect(audio.destination);
    const ratios=[1,1.5,2,3,3.004,4.5,5];
    ratios.forEach((ratio,i)=>{
      const osc=audio.createOscillator(),gain=audio.createGain();
      const lfo=audio.createOscillator(),sweep=audio.createGain();
      const base=[.087,.046,.053,.028,.022,.013,.008][i];
      osc.frequency.value=roots[world]*ratio;
      gain.gain.value=base;lfo.frequency.value=.023+i*.017;sweep.gain.value=base*.62;
      lfo.connect(sweep);sweep.connect(gain.gain);
      osc.connect(gain);gain.connect(bus);
      osc.start();lfo.start();
      pads.push({osc,ratio});
    });
  }
  // Keep the ambient pad separate from one-shots scheduled beyond suspension.
  function play(osc,gain,start,end,echo=false){
    const voice={osc,gain,start};
    voices.add(voice);
    osc.connect(gain);gain.connect(bus);
    if(echo){
      if(!delay){
        delay=audio.createDelay(2);delay.delayTime.value=.483;
        feedback=audio.createGain();feedback.gain.value=.38;
        delay.connect(feedback);feedback.connect(delay);feedback.connect(bus);
      }
      gain.connect(delay);
    }
    osc.onended=()=>{
      gain.disconnect();osc.disconnect();voices.delete(voice);
    };
    osc.start(start);osc.stop(end);
  }
  function clearVoices(t){
    for(const {osc,gain,start} of voices){
      if(start>=t){osc.stop(t);continue}
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0,t,.005);
      osc.stop(t+.04);
    }
    voices.clear();
    delay?.disconnect();feedback?.disconnect();
    delay=feedback=null;
  }
  function note(i,offset=0,volume=.036){
    if(!enabled||document.hidden)return;
    const a=audio.createOscillator(),g=audio.createGain();
    const t=audio.currentTime+offset;
    a.frequency.value=roots[world]*[4,4.5,5,6,7.5,8][i%6];
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.043);
    g.gain.exponentialRampToValueAtTime(.0001,t+1.8);
    play(a,g,t,t+1.9,true);
  }
  function volume(){
    if(!audio)return;
    clearTimeout(shutdown);
    const loud=enabled&&!document.hidden;
    const t=audio.currentTime;
    if(loud&&audio.state==='suspended')audio.resume().catch(()=>{});
    bus.gain.cancelScheduledValues(t);
    bus.gain.setTargetAtTime(loud ? .38 : 0,t,loud ? .54 : .075);
    if(!loud){
      clearVoices(t);
      shutdown=setTimeout(()=>{if(!enabled||document.hidden)audio.suspend().catch(()=>{})},540);
    }
  }
  button.addEventListener('click',async()=>{
    if(starting)return;
    try{
      if(!audio)buildAudio();
      if(!enabled){starting=true;await audio.resume()}
      enabled=!enabled;volume();
      if(enabled){note(2,.03);note(3,.36);note(5,.75)}
    }catch{
      enabled=false;
      toast('Sound unavailable on this device');
    }finally{
      starting=false;
    }
    button.setAttribute('aria-pressed',String(enabled));
    $('sound-label').textContent=enabled?'on':'off';
  });
  document.addEventListener('visibilitychange',volume);
  $('shell').addEventListener('orbit-note',e=>note(e.detail));
  $('shell').addEventListener('orbit-world',e=>{
    world=e.detail;
    if(!audio)return;
    for(const p of pads)p.osc.frequency.setTargetAtTime(roots[world]*p.ratio,audio.currentTime,.37);
    note(0,.16,.06);note(3,.48,.045);
  });
  $('shell').addEventListener('orbit-jump',e=>{
    if(!enabled||document.hidden)return;
    const a=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;
    a.frequency.setValueAtTime(68,t);
    a.frequency.exponentialRampToValueAtTime(e.detail?560:280,t+.45);
    a.frequency.exponentialRampToValueAtTime(43,t+1.22);
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(.055,t+.27);
    g.gain.exponentialRampToValueAtTime(.0001,t+1.18);
    play(a,g,t,t+1.3);
  });
})();
