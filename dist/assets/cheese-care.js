(()=>{var H={churu0:[0,0,264,367,-130,-194],churu1:[266,0,240,329,-107,-192],churu2:[508,0,209,279,-76,-191],tin1:[719,0,234,238,-118,-118],tin7:[955,0,234,238,-116,-118],tin3:[0,369,235,231,-118,-116],tin5:[237,369,235,231,-117,-116],churu3:[474,369,178,228,-45,-189],tin2:[654,369,186,224,-96,-111],tin6:[842,369,186,224,-90,-111],open:[1030,369,222,206,-111,-100],empty:[0,602,222,206,-111,-100],tin0:[224,602,222,203,-111,-99],fish0:[448,602,299,180,-130,-69],lid:[749,602,188,178,-97,-89],fish4:[939,602,302,168,-131,-113],churu4:[1243,602,147,167,-14,-177],tin4:[0,810,222,166,-111,-86],fish1:[224,810,299,144,-130,-61],fish3:[525,810,301,131,-131,-84],fish2:[828,810,300,111,-130,-56],bone:[1130,810,266,98,-116,-49],heart:[0,978,59,57,-30,-29],chunk:[61,978,54,39,-27,-21],cream:[117,978,28,36,-14,-22],scale:[147,978,28,30,-14,-15]};var Q="cheese-sound-v1",X="cheese-volume-v1";function Z(e){try{return localStorage.getItem(e)}catch{}}function I(){return window.cheeseMuted??(window.cheeseMuted=Z(Q)==="off")}function B(){if(window.cheeseVolume===void 0){let e=Number(Z(X));window.cheeseVolume=Number.isInteger(e)&&e>0&&e<=100?e:100}return window.cheeseVolume}function $(){try{localStorage.setItem(X,String(B())),localStorage.setItem(Q,I()?"off":"on")}catch{}}function J(e){window.cheeseMuted=e,$()}function U(e){if(!Number.isFinite(e))return;let x=Math.max(0,Math.min(100,Math.round(e)));window.cheeseMuted=!x,x&&(window.cheeseVolume=x)}var G=()=>window.AudioContext||window.webkitAudioContext;function _(e){let x=e.createGain();x.gain.value=0,x.connect(e.destination);let w,v=0;function n(y){v!==y&&(v=y,x.gain.setTargetAtTime(y,e.currentTime,.012))}function g(){n(I()?0:B()/100)}return{node:x,level:g,start(){return clearTimeout(w),g(),e.resume?.()??Promise.resolve()},stop(){clearTimeout(w),n(0),w=setTimeout(()=>e.suspend().catch(()=>{}),85)}}}var ee={hello:[0,.86],cheer:[.91,.73],ask:[1.69,.63],hey:[2.37,.74]};var W=[.15,.15+6.0242],te={tuna:[.08,1.65],mackerel:[1.88,.85],churu:[2.88,2.15]},ne=e=>te[e][1]*1e3;function le(e){let x=window.document?.baseURI;x&&!e.startsWith("data:")&&(e=new URL(e,x).href);let w=window.cheeseAudioFiles??(window.cheeseAudioFiles=new Map);if(w.has(e))return w.get(e);let v=fetch(e).then(n=>{if(!n.ok)throw new Error(e);return n.arrayBuffer()});return w.set(e,v),v.catch(()=>w.delete(e)),v}var he=(e,x)=>new Promise((w,v)=>{e.decodeAudioData(x.slice(0),w,v)?.catch?.(v)});function me(e,x,w,{clip:v="hello",pitch:n=1,loud:g=1}={},y=e.destination){let s=e.createBufferSource(),c=e.createGain();return s.buffer=x,s.playbackRate.value=n*(.96+Math.random()*.08),c.gain.value=g,s.connect(c).connect(y),s.start(w,...ee[v]),s.onended=()=>c.disconnect(),c.gain}function oe(e,x=G()){let w={},v={},n,g,y,s,c,M=0,C=0;if(x)for(let h of["meow","purr","eats"])w[h]=le(e[h]),w[h].catch(()=>{});let V=h=>{clearTimeout(c),c=setTimeout(()=>n.suspend().catch(()=>{}),h*1e3+2500)},R=()=>!n||document.hidden||I()?!1:(n.state!=="running"&&g.start().catch(()=>{}),!0);function F(){if(M++,C++,!n)return;let h=n.currentTime;if(y?.setTargetAtTime(0,h,.015),y=null,s){let{source:A,gain:k,end:f}=s;clearTimeout(f),k.gain.cancelScheduledValues(h),k.gain.setTargetAtTime(0,h,.015),A.stop(h+.08),s=null}}return{interrupt:F,wake(){if(!(!x||I())){if(!n){try{n=new x,g=_(n)}catch{return}for(let h in w)v[h]=w[h].then(A=>he(n,A)).then(A=>v[h]=A).catch(()=>null)}g.start().catch(()=>{}),V(3)}},hush(){F(),clearTimeout(c),g?.stop()},async say(h){if(!R())return;let A=++M,k=performance.now(),f=await v.meow;!f||A!==M||performance.now()-k>600||!R()||(y?.setTargetAtTime(0,n.currentTime,.02),y=me(n,f,n.currentTime+.01,{loud:.5,...h},g.node),V(s?3:1))},async eat(h){if(!R())return;let A=++M,k=performance.now(),f=await v.eats;if(!f||A!==M||performance.now()-k>300||!R())return;y?.setTargetAtTime(0,n.currentTime,.02);let E=n.createBufferSource(),S=n.createGain();E.buffer=f,S.gain.value=.45,E.connect(S).connect(g.node),E.start(0,...te[h]),E.onended=()=>S.disconnect(),y=S.gain,V(3)},async purr(h){if(!R())return;let A=C,k=await v.purr;if(!k||A!==C||!R())return;let f=n.currentTime;if(!s){let m=n.createBufferSource(),L=n.createGain();m.buffer=k,m.loop=!0,m.loopStart=W[0],m.loopEnd=W[1],L.gain.value=0,m.connect(L).connect(g.node),m.onended=()=>L.disconnect(),m.start(f,W[0]),s={source:m,gain:L}}let{source:E,gain:S}=s;S.gain.cancelScheduledValues(f),S.gain.setTargetAtTime(.42,f,.15),S.gain.setTargetAtTime(0,f+h,.2),clearTimeout(s.end),s.end=setTimeout(()=>{E.stop(),s=null},h*1e3+1100),V(h+1)}}}var P=440,pe=880;window.cheeseTreats=({home:e,url:x,cry:w,eat:v,say:n,perform:g,spot:y,look:s,lookAhead:c,glad:M,moving:C})=>{let V=new Image;V.src=x;let R=()=>V.complete&&V.naturalWidth>0,F=()=>y(1,0)[0]-y(0,0)[0],h=()=>F()/pe;function A(l,u=1){let i=document.createElement("canvas"),o=P*h()*u,a=Math.min(P,Math.ceil(o*(window.devicePixelRatio||1)));i.className="fx pic",i.width=i.height=a,i.style.setProperty("--fx",o+"px");let T=i.getContext("2d");T.imageSmoothingQuality="high";let r;return i.show=t=>{if(t===r)return;r=t;let[p,b,q,z,se,ce]=H[t],D=a/P;T.clearRect(0,0,a,a),T.drawImage(V,p,b,q,z,(se+P/2)*D,(ce+P/2)*D,q*D,z*D)},i.put=(t,p,b=0,q=1,z=q)=>i.style.transform=`translate(${t}px, ${p}px) rotate(${b}deg) scale(${q}, ${z})`,i.show(l),i.put(-P,-P),e.append(i),i}let k=[],f,E=[],S=()=>{for(let l of E)l();E=[]},m=(l,u)=>{let i=setTimeout(u,l);E.push(()=>clearTimeout(i))},L=(l,u,i)=>{cancelAnimationFrame(l.next);let o=performance.now(),a=T=>{let r=Math.min(1,Math.max(0,(T-o)/u));i(r),r<1&&(l.next=requestAnimationFrame(a))};l.next=requestAnimationFrame(a),E.push(()=>cancelAnimationFrame(l.next))},d=l=>{let u=A(l);return E.push(()=>u.remove()),u},N=(l,u,i,{x:o,y:a,time:T,spin:r=0,fall:t=0})=>{let p=d(l);L(p,T,b=>{let q=1-(1-b)**2;p.put(u+o*q,i+a*q+t*b*b,r*b,.5+.5*Math.min(1,b*5)),p.style.opacity=Math.min(1,(1-b)*2.5),b===1&&p.remove()})},j=(l,u,i)=>l+(u-l)*i;function Y(l,[u,i],[o,a],T,r,t){let p=Math.min(i,a)-r-Math.abs(o-u)*.12;L(l,T,b=>{let q=[j(u,o,b),(1-b)**2*i+2*b*(1-b)*p+b*b*a];b<.9&&s(...q),t(b,...q)})}let K={tuna(l){let[u,i]=y(.6,.665),o=h(),a=d("tin0"),T=l[0]>u?1:-1;Y(a,l,[u,i],760,40,(r,t,p)=>{let b=T*720*(1-r),q=Math.round(b/45);a.show("tin"+(q%8+8)%8),a.put(t,p,b-q*45)}),m(420,()=>{g(["want"],700),w({clip:"hello"})}),m(770,()=>L(a,260,r=>{let t=Math.sin(r*Math.PI*2)*(1-r);a.put(u,i+t*8*o,0,1+t*.16,1-t*.2)})),m(1050,()=>{a.show("open"),n("tuna!!",900),N("lid",u,i-90*o,{x:-200*o,y:-330*o,time:800,spin:-560,fall:120*o}),s(u,i+60)}),m(1350,()=>{g(["dip0","dip1"],150,1650),n("nom nom",1600),v("tuna"),L(a,1500,r=>a.put(u+Math.sin(r*31)*3*o,i,Math.sin(r*31)*3.5*(1-r*r)))});for(let r=0;r<7;r++)m(1450+r*210,()=>N("chunk",u,i-95*o,{x:(r%2?1:-1)*(100+r*14)*o,y:-70*o,time:520,spin:200,fall:130*o}));m(3e3,()=>{a.show("empty"),c(),M("so good!")}),m(3500,()=>L(a,300,r=>a.style.opacity=1-r)),m(3820,S)},mackerel(l){let[u,i]=y(.69,.475),o=h(),a=d("fish2"),T=t=>{let p=Math.sin(t*26);return a.show("fish"+Math.round((p+1)*2)),p},r=l[0]>u?30:-30;Y(a,l,[u,i],640,90,(t,p,b)=>a.put(p,b,r*(1-t)+T(t*.64)*10)),m(330,()=>{g(["reach"],1100),w({clip:"hey",loud:.32})}),m(650,()=>{n("got it!",750),L(a,790,t=>{let p=T(t*.79);a.put(u+p*3*o,i-Math.abs(p)*8*o,p*14)});for(let t of[-1,0,1])N("scale",u,i,{x:t*130*o,y:(-120+40*Math.abs(t))*o,time:520,fall:90*o})}),m(1450,()=>{a.show("bone"),L(a,950,t=>{a.put(u+330*o*t,i-620*o*t+1150*o*t*t,560*t),a.style.opacity=Math.min(1,(1-t)*6)}),c(),g(["chew","smile"],120,950),n("crunch!",900),v("mackerel")}),m(2420,()=>{S(),M("yum!")})},churu(l){let[u,i]=y(.592,.462),o=h(),[a,T]=[u-88*o,i+150*o],r=d("churu0");L(r,720,t=>{let p=1-(1-t)**3;r.put(j(l[0],a,p),j(l[1],T,p),j(-50,0,p)),r.style.opacity=Math.min(1,t*5)}),s(u,i+30),m(160,()=>{g(["want"],570),w({clip:"ask",loud:.4})}),m(730,()=>{c(),g(["lick0","lick1"],250,2050),n("churu~",2e3),v("churu"),L(r,2050,t=>{r.show("churu"+Math.min(4,Math.floor(t*5)));let p=Math.sin(t*4%1*Math.PI);r.put(a+p*3*o,T-p*6*o,p*1.5)})});for(let t=0;t<6;t++)m(900+t*320,()=>{t%2?N("cream",u,i,{x:(t*16-46)*o,y:20*o,time:460,fall:90*o}):N("heart",...y(t%4?.88:.3,.24),{x:(t%4?60:-60)*o,y:-190*o,time:1e3})});m(2790,()=>{L(r,420,t=>{r.put(a-60*o*t,T-60*o*t+380*o*t*t,-200*t),r.style.opacity=1-t*t}),M("more?")}),m(3220,S)}},re={tuna:["tuna!!","dip0"],mackerel:["crunch!","chew"],churu:["churu~","lick0"]};function O(l,u){k.length||(k=Object.keys(K).sort(()=>Math.random()-.5),k[0]===f&&k.push(k.shift())),f=k.shift(),S();let[i,o]=re[f],a=()=>{let t=Math.max(1300,ne(f));n(i,t),v(f),g([o],t),m(t,()=>M("yum!"))};if(!C())return a();if(R())return K[f]([l,u]);let T=!0;E.push(()=>T=!1);let r=K[f];V.decode().then(()=>T&&r([l,u]),()=>T&&a())}return O.cancel=S,O.heart=l=>R()?A("heart",l):null,O};var ie=`.cheese-audio {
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
`;function ae(e,x){let w=e.classList.contains("rk-sound"),v=/^ko/i.test(navigator.language),n=(d,N)=>v?d:N,g=w?"game":"home",y="volume-"+g;if(!document.getElementById("cheese-volume-css")){let d=document.createElement("style");d.id="cheese-volume-css",d.textContent=ie,document.head.append(d)}let s=document.createElement("div");s.className="cheese-audio",s.lang=v?"ko":"en",s.innerHTML='<button type="button" class="volume-hint" hidden></button><div class="volume-panel" hidden><input type="range" min="0" max="100" step="1"><span aria-hidden="true"></span></div>',e.before(s),s.prepend(e),e.hidden=!1,e.setAttribute("aria-label",n("소리","Sound")),e.title=n("음소거 또는 음량 조절","Mute or adjust volume"),e.setAttribute("aria-controls",y);let c=s.querySelector(".volume-hint"),M=s.querySelector(".volume-panel"),C=M.querySelector("input"),V=M.querySelector("span");if(C.setAttribute("aria-label",n("음량","Volume")),M.id=y,w){let d=window.matchMedia("(max-height:500px) and (orientation:landscape)"),N=()=>C.setAttribute("aria-orientation",d.matches?"vertical":"horizontal");N(),d.addEventListener?.("change",N)}let R,F,h=!1,A=!1;function k(){let d=I()?0:B();e.setAttribute("aria-pressed",String(d>0)),C.value=d,V.textContent=d+"%",C.setAttribute("aria-valuetext",V.textContent),I()&&(c.hidden=!0)}function f(){F&&$(),F=0,A=!1,clearTimeout(R),M.hidden=c.hidden=!0,e.setAttribute("aria-expanded","false")}function E(d=3200){clearTimeout(R),R=setTimeout(()=>{F||s.contains(document.activeElement)&&document.activeElement.matches(":focus-visible")||f()},d)}function S(){h||s.hidden||(c.hidden=!0,M.hidden=!1,e.setAttribute("aria-expanded","true"),E())}function m(){if(f(),k(),I()||s.hidden)return;if(document.hidden){A=!0;return}let d="cheese-notice-"+g;if(!window[d]){window[d]=!0;try{if(sessionStorage.getItem(d))return;sessionStorage.setItem(d,"1")}catch{}c.textContent=w?n("음악이 나와요","Music on"):n("소리가 나요","Sound on"),c.setAttribute("aria-label",c.textContent+n(". 음량 조절",". Adjust volume")),c.hidden=!1,E(3700)}}document.addEventListener("visibilitychange",()=>{A&&!document.hidden&&m()}),s.hidden=!G(),e.addEventListener("click",()=>{J(!I()),k(),x(!0),S()}),e.addEventListener("focus",()=>{e.matches(":focus-visible")&&S()}),e.addEventListener("pointerenter",d=>{d.pointerType==="mouse"&&S()}),s.addEventListener("pointerleave",()=>{M.hidden||E(750)}),c.addEventListener("click",()=>{S(),C.focus({preventScroll:!0})}),C.addEventListener("input",()=>{!C.valueAsNumber&&F&&U(F),U(C.valueAsNumber),k(),x(!1),E()}),C.addEventListener("change",$),C.addEventListener("pointerdown",()=>{F=B()});function L(){F&&(F=0,E())}return window.addEventListener("pointerup",L),window.addEventListener("pointercancel",L),document.addEventListener("pointerdown",d=>{(!c.hidden||!M.hidden)&&!s.contains(d.target)&&f()},!0),s.addEventListener("keydown",d=>{d.key==="Tab"&&requestAnimationFrame(()=>{s.contains(document.activeElement)||f()})}),document.addEventListener("keydown",d=>{d.key!=="Escape"||M.hidden||(d.preventDefault(),s.contains(document.activeElement)&&(h=!0,e.focus({preventScroll:!0}),h=!1),f())},!0),k(),f(),{show:m,sync:k,close:f}}window.cheeseCare=(e,x,w)=>{let v=e.querySelector("header"),n,g=()=>{I()||(n??(n=oe(x)))},y=ae(e.querySelector(".sound"),c=>{if(I())return n?.hush();g(),n.wake(),c&&n.say()});function s(c){c.type==="keydown"&&!["Enter","Space"].includes(c.code)||e.hidden||I()||c.target.closest?.(".cheese-audio")||!(w()||v.contains(c.target))||(g(),n.wake())}for(let c of["pointerup","keydown"])window.addEventListener(c,s,!0);return{stock:g,hear:s,show:y.show,interrupt(){y.close(),n?.interrupt()},purr:c=>n?.purr(c),say:c=>n?.say(c),eat:c=>n?.eat(c)}};})();