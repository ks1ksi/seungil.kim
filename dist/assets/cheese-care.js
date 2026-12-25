(()=>{var H={churu0:[0,0,264,367,-130,-194],churu1:[266,0,240,329,-107,-192],churu2:[508,0,209,279,-76,-191],tin1:[719,0,234,238,-118,-118],tin7:[955,0,234,238,-116,-118],tin3:[0,369,235,231,-118,-116],tin5:[237,369,235,231,-117,-116],churu3:[474,369,178,228,-45,-189],tin2:[654,369,186,224,-96,-111],tin6:[842,369,186,224,-90,-111],open:[1030,369,222,206,-111,-100],empty:[0,602,222,206,-111,-100],tin0:[224,602,222,203,-111,-99],fish0:[448,602,299,180,-130,-69],lid:[749,602,188,178,-97,-89],fish4:[939,602,302,168,-131,-113],churu4:[1243,602,147,167,-14,-177],tin4:[0,810,222,166,-111,-86],fish1:[224,810,299,144,-130,-61],fish3:[525,810,301,131,-131,-84],fish2:[828,810,300,111,-130,-56],bone:[1130,810,266,98,-116,-49],heart:[0,978,59,57,-30,-29],chunk:[61,978,54,39,-27,-21],cream:[117,978,28,36,-14,-22],scale:[147,978,28,30,-14,-15]};var Q="cheese-sound-v1",X="cheese-volume-v1";function Z(e){try{return localStorage.getItem(e)}catch{}}function C(){return window.cheeseMuted??(window.cheeseMuted=Z(Q)==="off")}function j(){if(window.cheeseVolume===void 0){let e=Number(Z(X));window.cheeseVolume=Number.isInteger(e)&&e>0&&e<=100?e:100}return window.cheeseVolume}function K(){try{localStorage.setItem(X,String(j())),localStorage.setItem(Q,C()?"off":"on")}catch{}}function J(e){window.cheeseMuted=e,K()}function W(e){if(!Number.isFinite(e))return;let w=Math.max(0,Math.min(100,Math.round(e)));window.cheeseMuted=!w,w&&(window.cheeseVolume=w)}var O=()=>window.AudioContext||window.webkitAudioContext;function _(e){let w=e.createGain();w.gain.value=0,w.connect(e.destination);let v,p=0;function n(x){p!==x&&(p=x,w.gain.setTargetAtTime(x,e.currentTime,.012))}function m(){n(C()?0:j()/100)}return{node:w,level:m,start(){return clearTimeout(v),m(),e.resume?.()??Promise.resolve()},stop(){clearTimeout(v),n(0),v=setTimeout(()=>e.suspend().catch(()=>{}),85)}}}var ee={hello:[0,.86],cheer:[.91,.73],ask:[1.69,.63],hey:[2.37,.74]};var Y=[.15,.15+6.0242],te={tuna:[.08,1.65],mackerel:[1.88,.85],churu:[2.88,2.15]},ne=e=>te[e][1]*1e3;function le(e){let w=window.document?.baseURI;w&&!e.startsWith("data:")&&(e=new URL(e,w).href);let v=window.cheeseAudioFiles??(window.cheeseAudioFiles=new Map);if(v.has(e))return v.get(e);let p=fetch(e).then(n=>{if(!n.ok)throw new Error(e);return n.arrayBuffer()});return v.set(e,p),p.catch(()=>v.delete(e)),p}var he=(e,w)=>new Promise((v,p)=>{e.decodeAudioData(w.slice(0),v,p)?.catch?.(p)});function me(e,w,v,{clip:p="hello",pitch:n=1,loud:m=1}={},x=e.destination){let g=e.createBufferSource(),o=e.createGain();return g.buffer=w,g.playbackRate.value=n*(.96+Math.random()*.08),o.gain.value=m,g.connect(o).connect(x),g.start(v,...ee[p]),g.onended=()=>o.disconnect(),o.gain}function oe(e,w=O()){let v={},p={},n,m,x,g,o,M=0,q=0;if(w)for(let u of["meow","purr","eats"])v[u]=le(e[u]),v[u].catch(()=>{});let E=u=>{clearTimeout(o),o=setTimeout(()=>n.suspend().catch(()=>{}),u*1e3+2500)},R=()=>!n||document.hidden||C()?!1:(n.state!=="running"&&m.start().catch(()=>{}),!0);function P(){if(M++,q++,!n)return;let u=n.currentTime;if(x?.setTargetAtTime(0,u,.015),x=null,g){let{source:L,gain:S,end:b}=g;clearTimeout(b),S.gain.cancelScheduledValues(u),S.gain.setTargetAtTime(0,u,.015),L.stop(u+.08),g=null}}return{interrupt:P,wake(){if(!(!w||C())){if(!n){try{n=new w,m=_(n)}catch{return}for(let u in v)p[u]=v[u].then(L=>he(n,L)).then(L=>p[u]=L).catch(()=>null)}m.start().catch(()=>{}),E(3)}},hush(){P(),clearTimeout(o),m?.stop()},async say(u){if(!R())return;let L=++M,S=performance.now(),b=await p.meow;!b||L!==M||performance.now()-S>600||!R()||(x?.setTargetAtTime(0,n.currentTime,.02),x=me(n,b,n.currentTime+.01,{loud:.5,...u},m.node),E(g?3:1))},async eat(u){if(!R())return;let L=++M,S=performance.now(),b=await p.eats;if(!b||L!==M||performance.now()-S>300||!R())return;x?.setTargetAtTime(0,n.currentTime,.02);let I=n.createBufferSource(),A=n.createGain();I.buffer=b,A.gain.value=.45,I.connect(A).connect(m.node),I.start(0,...te[u]),I.onended=()=>A.disconnect(),x=A.gain,E(3)},async purr(u){if(!R())return;let L=q,S=await p.purr;if(!S||L!==q||!R())return;let b=n.currentTime;if(!g){let l=n.createBufferSource(),T=n.createGain();l.buffer=S,l.loop=!0,l.loopStart=Y[0],l.loopEnd=Y[1],T.gain.value=0,l.connect(T).connect(m.node),l.onended=()=>T.disconnect(),l.start(b,Y[0]),g={source:l,gain:T}}let{source:I,gain:A}=g;A.gain.cancelScheduledValues(b),A.gain.setTargetAtTime(.42,b,.15),A.gain.setTargetAtTime(0,b+u,.2),clearTimeout(g.end),g.end=setTimeout(()=>{I.stop(),g=null},u*1e3+1100),E(u+1)}}}var D=440,fe=880;window.cheeseTreats=({home:e,url:w,cry:v,eat:p,say:n,perform:m,spot:x,look:g,lookAhead:o,glad:M,moving:q})=>{let E=new Image;E.src=w;let R=()=>E.complete&&E.naturalWidth>0,P=()=>x(1,0)[0]-x(0,0)[0],u=()=>P()/fe;function L(h,d=1){let r=document.createElement("canvas"),i=D*u()*d,a=Math.min(D,Math.ceil(i*(window.devicePixelRatio||1)));r.className="fx pic",r.width=r.height=a,r.style.setProperty("--fx",i+"px");let k=r.getContext("2d");k.imageSmoothingQuality="high";let s;return r.show=t=>{if(t===s)return;s=t;let[f,y,V,$,se,ce]=H[t],G=a/D;k.clearRect(0,0,a,a),k.drawImage(E,f,y,V,$,(se+D/2)*G,(ce+D/2)*G,V*G,$*G)},r.put=(t,f,y=0,V=1,$=V)=>r.style.transform=`translate(${t}px, ${f}px) rotate(${y}deg) scale(${V}, ${$})`,r.show(h),r.put(-D,-D),e.append(r),r}let S=[],b,I=[],A=()=>{for(let h of I)h();I=[]},l=(h,d)=>{let r=setTimeout(d,h);I.push(()=>clearTimeout(r))},T=(h,d,r)=>{cancelAnimationFrame(h.next);let i=performance.now(),a=k=>{let s=Math.min(1,Math.max(0,(k-i)/d));r(s),s<1&&(h.next=requestAnimationFrame(a))};h.next=requestAnimationFrame(a),I.push(()=>cancelAnimationFrame(h.next))},N=h=>{let d=L(h);return I.push(()=>d.remove()),d},B=(h,d,r,{x:i,y:a,time:k,spin:s=0,fall:t=0})=>{let f=N(h);T(f,k,y=>{let V=1-(1-y)**2;f.put(d+i*V,r+a*V+t*y*y,s*y,.5+.5*Math.min(1,y*5)),f.style.opacity=Math.min(1,(1-y)*2.5),y===1&&f.remove()})},z=(h,d,r)=>h+(d-h)*r;function c(h,[d,r],[i,a],k,s,t){let f=Math.min(r,a)-s-Math.abs(i-d)*.12;T(h,k,y=>{let V=[z(d,i,y),(1-y)**2*r+2*y*(1-y)*f+y*y*a];y<.9&&g(...V),t(y,...V)})}let F={tuna(h){let[d,r]=x(.6,.665),i=u(),a=N("tin0"),k=h[0]>d?1:-1;c(a,h,[d,r],760,40,(s,t,f)=>{let y=k*720*(1-s),V=Math.round(y/45);a.show("tin"+(V%8+8)%8),a.put(t,f,y-V*45)}),l(420,()=>{m(["want"],700),v({clip:"hello"})}),l(770,()=>T(a,260,s=>{let t=Math.sin(s*Math.PI*2)*(1-s);a.put(d,r+t*8*i,0,1+t*.16,1-t*.2)})),l(1050,()=>{a.show("open"),n("tuna!!",900),B("lid",d,r-90*i,{x:-200*i,y:-330*i,time:800,spin:-560,fall:120*i}),g(d,r+60)}),l(1350,()=>{m(["dip0","dip1"],150,1650),n("nom nom",1600),p("tuna"),T(a,1500,s=>a.put(d+Math.sin(s*31)*3*i,r,Math.sin(s*31)*3.5*(1-s*s)))});for(let s=0;s<7;s++)l(1450+s*210,()=>B("chunk",d,r-95*i,{x:(s%2?1:-1)*(100+s*14)*i,y:-70*i,time:520,spin:200,fall:130*i}));l(3e3,()=>{a.show("empty"),o(),M("so good!")}),l(3500,()=>T(a,300,s=>a.style.opacity=1-s)),l(3820,A)},mackerel(h){let[d,r]=x(.69,.475),i=u(),a=N("fish2"),k=t=>{let f=Math.sin(t*26);return a.show("fish"+Math.round((f+1)*2)),f},s=h[0]>d?30:-30;c(a,h,[d,r],640,90,(t,f,y)=>a.put(f,y,s*(1-t)+k(t*.64)*10)),l(330,()=>{m(["reach"],1100),v({clip:"hey",loud:.32})}),l(650,()=>{n("got it!",750),T(a,790,t=>{let f=k(t*.79);a.put(d+f*3*i,r-Math.abs(f)*8*i,f*14)});for(let t of[-1,0,1])B("scale",d,r,{x:t*130*i,y:(-120+40*Math.abs(t))*i,time:520,fall:90*i})}),l(1450,()=>{a.show("bone"),T(a,950,t=>{a.put(d+330*i*t,r-620*i*t+1150*i*t*t,560*t),a.style.opacity=Math.min(1,(1-t)*6)}),o(),m(["chew","smile"],120,950),n("crunch!",900),p("mackerel")}),l(2420,()=>{A(),M("yum!")})},churu(h){let[d,r]=x(.592,.462),i=u(),[a,k]=[d-88*i,r+150*i],s=N("churu0");T(s,720,t=>{let f=1-(1-t)**3;s.put(z(h[0],a,f),z(h[1],k,f),z(-50,0,f)),s.style.opacity=Math.min(1,t*5)}),g(d,r+30),l(160,()=>{m(["want"],570),v({clip:"ask",loud:.4})}),l(730,()=>{o(),m(["lick0","lick1"],250,2050),n("churu~",2e3),p("churu"),T(s,2050,t=>{s.show("churu"+Math.min(4,Math.floor(t*5)));let f=Math.sin(t*4%1*Math.PI);s.put(a+f*3*i,k-f*6*i,f*1.5)})});for(let t=0;t<6;t++)l(900+t*320,()=>{t%2?B("cream",d,r,{x:(t*16-46)*i,y:20*i,time:460,fall:90*i}):B("heart",...x(t%4?.88:.3,.24),{x:(t%4?60:-60)*i,y:-190*i,time:1e3})});l(2790,()=>{T(s,420,t=>{s.put(a-60*i*t,k-60*i*t+380*i*t*t,-200*t),s.style.opacity=1-t*t}),M("more?")}),l(3220,A)}},ae={tuna:["tuna!!","dip0"],mackerel:["crunch!","chew"],churu:["churu~","lick0"]};function U(h,d){S.length||(S=Object.keys(F).sort(()=>Math.random()-.5),S[0]===b&&S.push(S.shift())),b=S.shift(),A();let[r,i]=ae[b],a=()=>{let t=Math.max(1300,ne(b));n(r,t),p(b),m([i],t),l(t,()=>M("yum!"))};if(!q())return a();if(R())return F[b]([h,d]);let k=!0;I.push(()=>k=!1);let s=F[b];E.decode().then(()=>k&&s([h,d]),()=>k&&a())}return U.cancel=A,U.heart=h=>R()?L("heart",h):null,U};var ie=`.cheese-audio {
  position:relative;
  flex:none;
  pointer-events:auto;
  cursor:default;
  z-index:4;
}
.cheese-audio[hidden], .cheese-audio [hidden] {display:none!important}
.cheese-audio .volume-hint,
#skyline-cat .rk-hud .volume-hint,
.cheese-audio .volume-panel {
  position:absolute;
  box-sizing:border-box;
  top:calc(100% + 2px);
  right:0;
  display:flex;
  align-items:center;
  gap:10px;
  min-height:44px;
  padding:0 13px;
  color:#fff8dc;
  background:#24103f;
  font:650 13px/1.3 system-ui,sans-serif;
  font-variant-numeric:tabular-nums;
  border:1px solid #fff4;
  border-radius:14px;
  white-space:nowrap;
  box-shadow:0 5px 16px #1007242b;
  text-shadow:none;
  touch-action:manipulation;
}
.cheese-audio .volume-hint, #skyline-cat .rk-hud .volume-hint {
  cursor:pointer;
  min-height:32px;
  border-radius:30px;
}
.cheese-audio .volume-hint:after {
  content:"";
  width:0;height:0;border:5px solid transparent;
  border-bottom-color:#24103f;
  position:absolute;top:-10px;right:17px;
}
.cheese-audio input {
  width:clamp(120px,35vw,165px);
  height:44px;
  cursor:pointer;
  padding:0;
  margin:0;
  accent-color:#ffd33d;
  color-scheme:dark;
  touch-action:pan-y;
}
.cheese-audio .volume-panel span {min-width:4ch;text-align:right}
.cheese-audio input:focus-visible,.cheese-audio .volume-hint:focus-visible {outline:2px solid #ffd33d;outline-offset:-3px}
/* Keep the name and the Play button clear even on a short screen. */
@media (max-height:620px) {
  .home .volume-panel {top:calc(100% - 12px)}
}
@media (max-height:500px) and (orientation:landscape) {
  #skyline-cat .volume-panel {
    --track:min(50svh,155px);
    display:grid;
    grid-template:var(--track) auto / 44px;
    justify-items:center;
    overflow:hidden;
    right:-21px;
    padding:9px 1px;
    gap:4px;
  }
  /* WebKit can paint a vertical native range's fill from the opposite
     end to its thumb. Rotate the complete horizontal control together. */
  #skyline-cat .volume-panel input {width:var(--track);transform:rotate(-90deg);touch-action:none}
  #skyline-cat .volume-panel span {text-align:center}
}
@media (max-width:540px) and (max-height:500px) and (orientation:landscape) {
  #skyline-cat .rk-hud .volume-hint {
    right:-39px;width:68px;min-height:42px;white-space:normal;word-break:keep-all;font-size:12px;padding:0 5px;border-radius:13px
  }
  #skyline-cat .volume-hint:after {right:50px}
}
@media(prefers-reduced-motion:no-preference) {
  .cheese-audio .volume-hint,.cheese-audio .volume-panel {animation:volume-in .16s ease-out}
  @keyframes volume-in {from{opacity:0;transform:translateY(-3px)}}
}
`;function re(e,w,v){let p=e.classList.contains("rk-sound"),n=/^ko/i.test(navigator.language),m=(c,F)=>n?c:F,x=p?"game":"home",g="volume-"+x;if(!document.getElementById("cheese-volume-css")){let c=document.createElement("style");c.id="cheese-volume-css",c.textContent=ie,document.head.append(c)}let o=document.createElement("div");o.className="cheese-audio",o.lang=n?"ko":"en",o.innerHTML='<button type="button" class="volume-hint" hidden></button><div class="volume-panel" hidden><input type="range" min="0" max="100" step="1"><span aria-hidden="true"></span></div>',e.before(o),o.prepend(e),e.hidden=!1,e.setAttribute("aria-label",m("소리","Sound")),e.title=m("음소거 또는 음량 조절","Mute or adjust volume"),e.setAttribute("aria-controls",g);let M=o.querySelector(".volume-hint"),q=o.querySelector(".volume-panel"),E=q.querySelector("input"),R=q.querySelector("span");if(E.setAttribute("aria-label",m("음량","Volume")),q.id=g,p){let c=window.matchMedia("(max-height:500px) and (orientation:landscape)"),F=()=>E.setAttribute("aria-orientation",c.matches?"vertical":"horizontal");F(),c.addEventListener?.("change",F)}let P,u,L,S=-1/0,b=!1,I=!1;function A(){let c=C()?0:j();e.setAttribute("aria-pressed",String(c>0)),E.value=c,R.textContent=c+"%",E.setAttribute("aria-valuetext",R.textContent),C()&&(M.hidden=!0)}function l(){u&&K(),u=0,I=!1,clearTimeout(P),q.hidden=M.hidden=!0,e.setAttribute("aria-expanded","false")}function T(c=3200){clearTimeout(P),P=setTimeout(()=>{u||o.contains(document.activeElement)&&document.activeElement.matches(":focus-visible")||l()},c)}function N(){b||o.hidden||(M.hidden=!0,q.hidden=!1,e.setAttribute("aria-expanded","true"),T())}function B(){if(l(),A(),C()||o.hidden)return;if(document.hidden){I=!0;return}let c="cheese-notice-"+x;if(!window[c]){window[c]=!0;try{if(sessionStorage.getItem(c))return;sessionStorage.setItem(c,"1")}catch{}M.textContent=p?m("음악이 나와요","Music on"):m("소리가 나요","Sound on"),M.setAttribute("aria-label",M.textContent+m(". 음량 조절",". Adjust volume")),M.hidden=!1,T(3700)}}document.addEventListener("visibilitychange",()=>{I&&!document.hidden&&B()}),o.hidden=!O(),e.addEventListener("click",()=>{J(!C()),A(),w(!0),N()}),e.addEventListener("focus",()=>{e.matches(":focus-visible")&&N()}),e.addEventListener("pointerenter",c=>{c.pointerType==="mouse"&&N()}),o.addEventListener("pointerleave",()=>{q.hidden||T(750)}),M.addEventListener("click",()=>{N(),E.focus({preventScroll:!0})}),E.addEventListener("input",()=>{let c=E.valueAsNumber;if(!u){let F=performance.now();(c>(C()?0:j())||F-S>1500)&&(L=j()),c>L&&(L=c),S=F}c||W(u||L),W(c),A(),w(!1),T()}),E.addEventListener("change",K),E.addEventListener("pointerdown",()=>{u=j()});function z(){u&&(u=0,S=-1/0,T(),v&&setTimeout(v))}return window.addEventListener("pointerup",z),window.addEventListener("pointercancel",z),document.addEventListener("pointerdown",c=>{(!M.hidden||!q.hidden)&&!o.contains(c.target)&&l()},!0),o.addEventListener("keydown",c=>{c.key==="Tab"&&requestAnimationFrame(()=>{o.contains(document.activeElement)||l()})}),document.addEventListener("keydown",c=>{c.key!=="Escape"||q.hidden||(c.preventDefault(),o.contains(document.activeElement)&&(b=!0,e.focus({preventScroll:!0}),b=!1),l())},!0),A(),l(),{show:B,sync:A,close:l}}window.cheeseCare=(e,w,v)=>{let p=e.querySelector("header"),n,m=()=>{C()||(n??(n=oe(w)))},x=re(e.querySelector(".sound"),o=>{if(C())return n?.hush();m(),n.wake(),o&&n.say()});function g(o){o.type==="keydown"&&!["Enter","Space"].includes(o.code)||e.hidden||C()||o.target.closest?.(".cheese-audio")||!(v()||p.contains(o.target))||(m(),n.wake())}for(let o of["pointerup","keydown"])window.addEventListener(o,g,!0);return{stock:m,hear:g,show:x.show,interrupt(){x.close(),n?.interrupt()},purr:o=>n?.purr(o),say:o=>n?.say(o),eat:o=>n?.eat(o)}};})();