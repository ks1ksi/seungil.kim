/* A procedural star field in two depth planes, surrounding a ray-cast planet. */
'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const root=document.documentElement, shell=$('shell'), system=$('system'), planet=$('planet');
  const sky=$('sky'), still=$('still'), canvas=$('globe'), target=$('gesture');
  const major=$('major'), minor=$('minor'), meter=$('meter'), charge=$('charge');
  const selectButtons=Array.from(document.querySelectorAll('.picker button'));
  const mot=window.matchMedia('(prefers-reduced-motion: reduce)');
  const small=window.matchMedia('(max-width: 760px), (max-aspect-ratio: 4/5)');
  const worlds=[
    {name:'Caelum', incline:.275, roll:.391, sun:.87, rgb:'158,204,255'},
    {name:'Ember', incline:.155, roll:-.24, sun:.97, rgb:'255,163,112'},
    {name:'Pelagos', incline:.289, roll:.15, sun:.83, rgb:'112,248,236'},
    {name:'Vesper', incline:.41, roll:-.42, sun:1.05, rgb:'215,168,255'}
  ];
  const pi=Math.PI, tau=pi*2;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const mix=(a,b,k)=>a+(b-a)*k;
  const easing=(t)=>t*t*(3-2*t);
  const trigger=(type,detail)=>shell.dispatchEvent(new CustomEvent(type,{detail}));
  const images=new Map();
  const seeds=[$('photo'),...$('reserves').querySelectorAll('img')];
  const photos=$('photos');
  const reducedData=navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||'');
  // All layouts use the same source maps. Only the canvas dimensions vary.
  const cover=i=>'assets/hd/'+selectButtons[i].dataset.world+'-cover.webp';
  const atlas=i=>'assets/hd/'+selectButtons[i].dataset.world+'.webp';
  const beltURL='assets/rings.webp';
  const ringed=i=>i===0||i===3;
  let revision=0;
  function load(url,priority='auto'){
    // One decoded image can be used by the poster, GPU and CPU renderer.
    const cached=images.get(url);
    if(cached){
      if(priority==='high')cached.image.fetchPriority='high';
      return cached.ready;
    }
    const image=new Image();
    image.fetchPriority=priority;
    image.decoding='async';
    image.draggable=false;
    image.alt='';
    const record={image,decoded:false};
    record.ready=new Promise((resolve,reject)=>{
      image.onload=async()=>{
        try{await image.decode()}catch{}
        record.decoded=true;
        resolve(image);
      };
      image.onerror=()=>{images.delete(url);reject(new Error('Image missing: '+url))};
      image.src=url;
    });
    images.set(url,record);
    return record.ready;
  }
  function showPoster(i,fullImage=mode==='software'||mot.matches){
    const generation=++revision;
    const path=cover(i), cached=images.get(path);
    const replacement=cached?.decoded?cached.image:seeds[i];
    if(photos.firstElementChild!==replacement)photos.replaceChildren(replacement);
    // A WebGL frame comes straight from the texture. It does not need a
    // second, pre-rendered image unless the renderer is unavailable.
    if(!fullImage)return;
    const resolved=load(path,'high');
    resolved.then(image=>{
      if(generation!==revision)return;
      if(photos.firstElementChild!==image)photos.replaceChildren(image);
      revealSurface();
    }).catch(()=>{
      // Keep the embedded image at full brightness if the download fails.
      if(generation===revision)revealSurface();
    });
  }
  function prepare(i,selected=false){
    if(i===idx)return;
    const priority=selected?'high':'low';
    if(mode==='software'||mot.matches)load(cover(i),priority).catch(()=>{});
    if((selected||!reducedData)&&!mot.matches)load(atlas(i),priority).catch(()=>{});
  }
  let gl,shader,loc={},glID=-1,requested=0,glEpoch=0;
  const textures=new Map();
  let screenW=0,screenH=0,radius=0,baseX=0,baseY=0,fitX=0,fitY=0;
  let idx=0, spin=0, velocity=0, pitch=0, roll=0, rollVelocity=0;
  let mx=0,my=0,px=0,py=0,time=0,renderedAt=0,zoom=1,zoomTarget=1,full=0,focused=false;
  let dragging=false,ride=null,press=null,keyHold=false,needPaint=true,charging=0,hover=0,hTarget=0,hovered=-1;
  let renderScale=1, gpuReady=false, mode='initial';
  let returned=null,worker=null,swBusy=false,swLast=0,swLayer=null,swToken=0,swActive=false;
  let softwareBitmaps=typeof createImageBitmap==='function'&&typeof OffscreenCanvas==='function';
  function detachSoftware(keepFrame=false){
    swToken++;
    if(!keepFrame)still.querySelector('.software')?.remove();
    swLayer=null;swActive=false;swBusy=false;returned=null;
  }
  function stopSoftware(){
    detachSoftware();
    worker?.terminate();worker=null;
  }
  function extract(image,w,h,s){
    const scratch=document.createElement('canvas');
    scratch.width=w;scratch.height=h;
    const ctx=scratch.getContext('2d',{willReadFrequently:true});
    if(!s)ctx.drawImage(image,0,0);
    else ctx.drawImage(image,(image.naturalWidth-s)/2,(image.naturalHeight-s)/2,s,s,0,0,w,h);
    return ctx.getImageData(0,0,w,h);
  }
  // Keep one worker across planet changes. Bitmap decoding and surface sampling
  // are isolated from the link/gesture event loop.
  async function startSoftware(i,keepFrame=false){
    showPoster(i,true);
    detachSoftware(keepFrame);
    const id=swToken;
    if(!window.Worker||gpuReady)return;
    try{
      if(!worker){
        worker=new Worker('software.js');
        worker.onerror=stopSoftware;
        worker.onmessage=({data})=>{
          if(data.id!==swToken||!swLayer)return;
          if(data.failed){
            if(softwareBitmaps){softwareBitmaps=false;startSoftware(idx)}
            else stopSoftware();
            return;
          }
          if(data.result){
            const ctx=swLayer.getContext('2d');
            ctx.putImageData(new ImageData(data.result,swLayer.width,swLayer.height),0,0);
            if(!swLayer.isConnected){
              // Retain the last orientation while resizing or zooming.
              const last=still.querySelector('.software');
              if(last)last.replaceWith(swLayer);
              else still.appendChild(swLayer);
            }
            returned=data.result;
            swBusy=false;
            if(needPaint)wake();
          }
        };
      }
      const size=softwareSize();
      const key=atlas(i)+'|'+size;
      const [im,ref,ring]=await Promise.all([load(atlas(i)),load(cover(i)),load(beltURL)]);
      if(id!==swToken||i!==idx||gpuReady)return;
      const sheet=document.createElement('canvas');
      sheet.className='software';sheet.width=sheet.height=size;
      swLayer=sheet;
      const fields={id,key,world:i,size,params:worlds[i],angle:spin};
      if(softwareBitmaps){
        const assets=await Promise.all([im,ref,ring].map(image=>createImageBitmap(image)));
        if(id!==swToken){assets.forEach(bitmap=>bitmap.close());return}
        worker.postMessage({...fields,assets},assets);
      }else{
        const atlasImage=extract(im,im.width,im.height);
        const rings=extract(ring,ring.width,ring.height);
        const ground=extract(ref,size,size,ref.naturalWidth*(ringed(i) ? .4 : .625));
        worker.postMessage({...fields,atlas:atlasImage,belt:rings,background:ground},
          [atlasImage.data.buffer,rings.data.buffer,ground.data.buffer]);
      }
      swBusy=true;swActive=true;
    }catch{
      if(id!==swToken)return;
      if(softwareBitmaps){softwareBitmaps=false;startSoftware(i)}
      else stopSoftware();
    }
  }
  function renderSoftware(now){
    if(!worker||swBusy||!swActive)return;
    const rate=dragging||Math.abs(velocity)>.01?31:96;
    if(now-swLast<rate&&!needPaint)return;
    needPaint=false;swBusy=true;swLast=now;
    worker.postMessage({angle:spin,id:swToken,reuse:returned},returned?[returned.buffer]:[]);
    returned=null;
  }

  let lastTime=0,frameID=0,lastActivity=0,slow=0;
  // Sample the visible disc in physical pixels, including zoom and the expanded
  // view. Reallocate only after the gesture settles, never on every pointer event.
  const pixelRadius=()=>{
    const r=focused?Math.min(screenH*.339,screenW*.325):radius;
    return r*zoomTarget*clamp(devicePixelRatio||1,1,3.5);
  };
  const softwareSize=()=>2*Math.ceil(clamp(pixelRadius()*1.12,148,332));
  let resolutionTimer;
  function settleResolution(){
    clearTimeout(resolutionTimer);
    resolutionTimer=setTimeout(()=>{
      if(gpuReady){sizeGL();wake()}
      else if(mode==='software'&&swLayer&&Math.abs(swLayer.width-softwareSize())>16){
        startSoftware(idx,true);
      }
    },180);
  }
  const sizeGL=()=>{
    if(!gl||gl.isContextLost())return;
    const r=Math.round(Math.min(512,pixelRadius())*renderScale);
    // The two rocky/ocean worlds have no rings. Allocate just the atmosphere.
    const side=Math.round((ringed(idx)?5:3.2)*r);
    if(r<=0||canvas.width===side&&canvas.height===side)return;
    canvas.width=side;canvas.height=side;
    gl.viewport(0,0,side,side);
    needPaint=true;
  };
  function compile(type,code){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,code);
    gl.compileShader(sh);
    gl.attachShader(shader,sh);
    gl.deleteShader(sh);
  }
  function texture(unit,source,uniform){
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,unit===0?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,unit===0?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    if(unit===0)gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(gl.getUniformLocation(shader,uniform),unit);
    return t;
  }
  function loadSurface(i){
    if(!gpuReady)return;
    const v=++requested;
    const path=atlas(i);
    load(path,'high').then(im=>{
      if(v!==requested||i!==idx||!gpuReady)return;
      let tex=textures.get(path);
      if(tex){
        textures.delete(path);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D,tex);
      }else{
        tex=texture(0,im,'uSurface');
      }
      textures.set(path,tex);
      if(textures.size>2){
        const first=textures.keys().next().value;
        gl.deleteTexture(textures.get(first));textures.delete(first);
      }
      glID=i;needPaint=true;wake();
    }).catch(()=>{
      if(v===requested&&i===idx){
        glID=-1;
        planet.classList.remove('live');
        showPoster(i,true);
      }
    });
  }
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  async function initGL(){
    const epoch=++glEpoch;
    try{
      gl=canvas.getContext('webgl',{antialias:false,preserveDrawingBuffer:false,alpha:true,premultipliedAlpha:true,depth:false,powerPreference:'low-power'});
      if(!gl){mode='software';startSoftware(idx);return}
      sizeGL();
      const asyncCompile=gl.getExtension('KHR_parallel_shader_compile');
      const [code,belt]=await Promise.all([
        fetch('planet.frag').then(r=>{if(!r.ok)throw new Error('No shader');return r.text()}),
        load(beltURL)
      ]);
      if(epoch!==glEpoch)return;
      shader=gl.createProgram();
      compile(gl.VERTEX_SHADER,'attribute vec2 point;void main(){gl_Position=vec4(point,0.,1.);}');
      compile(gl.FRAGMENT_SHADER,code);
      gl.bindAttribLocation(shader,0,'point');
      gl.linkProgram(shader);
      while(asyncCompile&&!gl.getProgramParameter(shader,asyncCompile.COMPLETION_STATUS_KHR)){
        await nextFrame();
        if(epoch!==glEpoch)return;
      }
      if(!gl.getProgramParameter(shader,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(shader));
      gl.useProgram(shader);
      const vb=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,vb);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      for(const key of ['Center','Radius','Rotation','Incline','Roll','Sun','World','Clock']){
        loc[key]=gl.getUniformLocation(shader,'u'+key);
      }
      texture(1,belt,'uRings');
      mode='webgl';gpuReady=true;stopSoftware();sizeGL();loadSurface(idx);
    }catch{
      if(epoch!==glEpoch)return;
      mode='software';gpuReady=false;planet.classList.remove('live');startSoftware(idx);
    }
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();glEpoch++;requested++;textures.clear();mode='software';
    gpuReady=false;glID=-1;planet.classList.remove('live');startSoftware(idx);wake();
  });
  canvas.addEventListener('webglcontextrestored',initGL);
  function drawPlanet(now){
    const w=worlds[idx], ambient=mot.matches?0:Math.sin(time*.16)*.006;
    const angle=w.roll+roll+px*.017+ambient;
    const tilt=clamp(w.incline+pitch+py*.023+ambient,.065,.99);
    if(!gpuReady||glID!==idx){
      const turn=(-angle+w.roll)*180/pi;
      still.style.transform='translateY(-50%) rotate('+turn+'deg)';
      renderSoftware(now);
      return;
    }
    // Restrict material updates while idle. The star field and camera run independently.
    if(!needPaint && now-renderedAt<(dragging||Math.abs(velocity)>.012?14:45))return;
    renderedAt=now;
    gl.uniform2f(loc.Center,canvas.width*.5,canvas.height*.5);
    gl.uniform1f(loc.Radius,canvas.width/(ringed(idx)?5:3.2));
    gl.uniform1f(loc.Rotation,spin%1);
    gl.uniform1f(loc.Incline,tilt);
    gl.uniform1f(loc.Roll,angle);
    gl.uniform1f(loc.Sun,w.sun-px*.025+py*.05-hover*.065);
    gl.uniform1i(loc.World,idx);
    gl.uniform1f(loc.Clock,time);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(needPaint){
      planet.classList.add('live');
      revealSurface();
    }
    needPaint=false;
  }
  const far=$('stars').getContext('2d'), front=$('dust').getContext('2d');
  const stars=[],rockets=[],particles=[],lines=[],warpStars=[];
  let seed=1983;
  function rng(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  let priorRatio=0,priorTier=small.matches;
  function resize(){
    const w=shell.clientWidth,h=shell.clientHeight,ratio=devicePixelRatio||1;
    if(screenW===w&&screenH===h&&priorRatio===ratio&&priorTier===small.matches)return;
    screenW=w;screenH=h;priorRatio=ratio;priorTier=small.matches;
    radius=planet.offsetWidth/5; baseX=planet.offsetLeft; baseY=planet.offsetTop;
    fitX=baseX; fitY=baseY;
    const dpr=Math.min(1.5,devicePixelRatio||1,Math.sqrt(2400000/(w*h)));
    for(const c of [far,front]){
      c.canvas.width=screenW*dpr;c.canvas.height=screenH*dpr;
      c.setTransform(dpr,0,0,dpr,0,0);
    }
    if(gpuReady||mode==='software')settleResolution();
    stars.length=0; seed=518811;
    const count=clamp(Math.round(screenW*screenH/3200),151,720);
    for(let i=0;i<count;i++)stars.push({
      x:rng()*1.08-.04,y:rng()*1.08-.04,depth:rng(),phase:rng()*tau,s:.35+rng()*.95
    });
    for(let i=0; i<620 && warpStars.length<620;i++){
      const a=rng()*tau;
      warpStars.push({x:Math.cos(a),y:Math.sin(a),p:rng(),z:.5+rng()*.5,w:.4+rng()*1.2});
    }
    needPaint=true;wake();
  }
  let nextMeteor=3.2,frontDirty=false,lastStars=-1;
  function background(dt){
    if(!needPaint&&!rockets.length&&time-lastStars<.064&&Math.abs(px-mx)+Math.abs(py-my)<.01)return;
    lastStars=time;
    far.clearRect(0,0,screenW,screenH);
    far.fillStyle='#d7ebff';
    for(const star of stars){
      const z=star.depth,s=star.s,dx=13*z*px,dy=13*z*py;
      const x=star.x*screenW+dx+Math.sin(star.phase+time*.13)*z*6;
      const y=star.y*screenH+dy+Math.cos(star.phase+time*.08)*z*4;
      const b=.41+.31*Math.sin(time*(z+.6)+star.phase);
      far.globalAlpha=b*(.5+.54*z);
      far.fillRect(x,y,s,s);
      if(s>1.17&&z>.77){
        far.globalAlpha=b*.51;
        far.fillRect(x-3,y+.36,7.2,.57);far.fillRect(x+.32,y-3,.57,7.2);
      }
    }
    far.globalAlpha=1;
    if(!mot.matches&&time>=nextMeteor){
      const speed=240+rng()*210;
      rockets.push({x:(.25+.78*rng())*screenW,y:(.05+.57*rng())*screenH,
        sx:-speed,sy:speed*(.39+rng()*.49),t:0});
      nextMeteor=time+6+rng()*9;
    }
    for(let i=rockets.length-1;i>=0;i--){
      const m=rockets[i];m.t+=dt;
      if(m.t>1.1){rockets.splice(i,1);continue}
      const x=m.x+m.t*m.sx,y=m.y+m.t*m.sy,x2=x-m.sx*.35,y2=y-m.sy*.35;
      const g=far.createLinearGradient(x,y,x2,y2);
      g.addColorStop(0,'#eeffff');g.addColorStop(.09,'#b4d9ffcc');g.addColorStop(1,'#679eff00');
      far.strokeStyle=g;far.globalAlpha=Math.sin(m.t*pi/1.1)*.74;
      far.lineWidth=1.05;far.beginPath();far.moveTo(x,y);far.lineTo(x2,y2);far.stroke();
      far.globalAlpha=1;
    }
  }
  function burst(x,y,n=18,v=1){
    if(mot.matches)return;
    for(let i=0;i<n;i++){
      const a=rng()*tau, s=(26+rng()*108)*v;
      particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,size:rng()*1.5+.54,age:0,life:.42+rng()*.81});
    }
    if(particles.length>200)particles.splice(0,particles.length-200);
    wake();
  }
  function trail(x,y){
    if(mot.matches||time-lastActivity<.017)return;
    lastActivity=time; lines.push({x,y,t:time});
    if(lines.length>19)lines.shift();
    if(rng()<.61)burst(x,y,1,.28);
  }
  // The opening light has its own timeline. The HD image can appear on
  // the very first frame without cutting the star trails short.
  const GATHER_MS=650, FADE_MS=700;
  let starlight=null;
  function beginStarlight(){
    if(mot.matches){clearStarlight();return}
    const {sun}=worlds[idx];
    starlight={x:-Math.cos(sun),y:-Math.sin(sun),start:performance.now(),end:null};
  }
  function clearStarlight(){
    starlight=null;
    planet.classList.remove('forming','glowing');
  }
  function revealSurface(){
    if(!starlight||starlight.end!==null)return;
    planet.classList.remove('forming');
    starlight.end=Math.max(performance.now(),starlight.start+GATHER_MS);
  }
  function streamStars(now,r,color){
    const light=starlight;
    const age=Math.max(0,now-light.start);
    // If loading stalls, restore the inline image and settle the light.
    if(age>3600&&light.end===null)revealSurface();
    const fading=light.end!==null&&now>=light.end;
    const end=fading?clamp((now-light.end)/FADE_MS,0,1):0;
    if(fading&&planet.classList.contains('glowing'))planet.classList.remove('glowing');
    if(end===1){starlight=null;return}
    const x=fitX+light.x*r,y=fitY+light.y*r;
    const span=Math.min(r*2.9,Math.hypot(screenW,screenH)*.62);
    if(span<=0)return;
    const falloff=front.createRadialGradient(x,y,0,x,y,span);
    falloff.addColorStop(0,'rgba('+color+',0)');
    falloff.addColorStop(.075,'#f4fdff');
    falloff.addColorStop(.33,'rgba('+color+',.8)');
    falloff.addColorStop(1,'rgba('+color+',0)');
    front.strokeStyle=front.fillStyle=falloff;
    front.lineCap='round';
    const count=small.matches?100:196;
    const travel=span*(1-.54*end);
    const flight=fading?Math.max(0,light.end-light.start):age;
    for(let layer=0;layer<4;layer++){
      front.globalAlpha=(.29+layer*.15)*(1-easing(end));
      front.lineWidth=.55+layer*.27;
      front.beginPath();
      for(let j=layer;j<count;j+=4){
        const s=warpStars[j];
        const speed=.00046+s.z*.00051;
        // Stop emitting new streaks during the fade.
        const phase=(s.p+flight*speed)%1+(age-flight)*speed;
        if(phase>=1)continue;
        const head=travel*(1-phase*phase);
        const length=span*(.009+.103*s.z*s.z)*(.42+phase)*(.57+s.w*.46);
        const tail=head+Math.min(length,head*.9);
        const hx=x+s.x*head,hy=y+s.y*head;
        if(layer>1)front.fillRect(hx-.85,hy-.85,1.7,1.7);
        front.moveTo(hx,hy);
        front.lineTo(x+s.x*tail,y+s.y*tail);
      }
      front.stroke();
    }
    front.globalAlpha=1;
  }
  const warpPaths=Array.from({length:18},()=>[]);
  function foreground(dt,strength,stage,now,r){
    const color=worlds[idx].rgb;
    const active=(starlight||lines.length||particles.length||strength>0)&&!mot.matches;
    if(!active&&!frontDirty)return;
    front.clearRect(0,0,screenW,screenH);
    frontDirty=Boolean(active);
    if(!active)return;
    front.globalCompositeOperation='lighter';
    if(starlight)streamStars(now,r,color);
    while(lines.length&&time-lines[0].t>.35)lines.shift();
    for(let i=1;i<lines.length;i++){
      const a=lines[i-1],b=lines[i],k=1-(time-b.t)/.35;
      if((b.x-a.x)**2+(b.y-a.y)**2>10000)continue;
      front.strokeStyle='rgba('+color+','+.5*k*k+')';
      front.lineWidth=.32+k*1.14;
      front.beginPath();front.moveTo(a.x,a.y);front.lineTo(b.x,b.y);front.stroke();
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];p.age+=dt;
      if(p.age>=p.life){particles.splice(i,1);continue}
      const k=1-p.age/p.life;
      p.x+=p.vx*dt*k;p.y+=p.vy*dt*k;
      front.fillStyle='rgba('+color+','+k+')';
      const dim=p.size*k;
      front.fillRect(p.x-dim/2,p.y-dim/2,dim,dim);
      if(p.size>1.55){
        front.fillRect(p.x-dim*1.8,p.y-.31,dim*3.6,.62);
        front.fillRect(p.x-.31,p.y-dim*1.8,.62,dim*3.6);
      }
    }
    if(strength>0){
      const reach=Math.hypot(screenW,screenH)*.88;
      front.lineCap='round';
      const source=front.createRadialGradient(fitX,fitY,.1,fitX,fitY,reach*.67);
      source.addColorStop(0,'rgba('+color+','+.68*strength*strength+')');
      source.addColorStop(.4,'rgba('+color+','+.1*strength+')');
      source.addColorStop(1,'rgba('+color+',0)');
      front.fillStyle=source;front.fillRect(0,0,screenW,screenH);
      // Batch trails by width and brightness instead of making hundreds of draws.
      const total=small.matches?300:warpStars.length;
      for(let j=0;j<total;j++){
        const s=warpStars[j],f=(s.p+stage*s.z*1.6)%1;
        const z=reach*f*f;
        const b=z*(1-.39*strength*s.z);
        const bucket=Math.min(5,Math.floor(6*s.z*clamp(4*f,0,1)))*3+Math.min(2,Math.floor(s.w*(.3+f)*1.6));
        warpPaths[bucket].push(fitX+b*s.x,fitY+b*s.y,fitX+z*s.x,fitY+z*s.y);
      }
      for(let j=0;j<warpPaths.length;j++){
        const points=warpPaths[j];if(!points.length)continue;
        front.strokeStyle='rgba('+color+','+strength*(Math.floor(j/3)+.5)*.13+')';
        front.lineWidth=.42+.58*(j%3);
        front.beginPath();
        for(let k=0;k<points.length;k+=4){
          front.moveTo(points[k],points[k+1]);front.lineTo(points[k+2],points[k+3]);
        }
        front.stroke();points.length=0;
      }
    }
  }
  function selectDestination(i){
    $('planetName').textContent=worlds[i].name;
    selectButtons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  }
  function commit(i){
    idx=i;
    pitch=0;roll=0;spin=0;velocity=0;rollVelocity=0;zoomTarget=1;zoom=1;
    root.dataset.world=selectButtons[i].dataset.world;
    // Swap at the darkest frame, even if only the inline preview is ready.
    if(glID!==i)planet.classList.remove('live');
    still.style.transform='translateY(-50%)';
    if(starlight)clearStarlight();
    if(mode==='software')startSoftware(i);
    else{
      showPoster(i);
      if(gpuReady){sizeGL();loadSurface(i)}
      else if(!mot.matches)load(atlas(i),'high').catch(()=>{});
    }
    trigger('orbit-world',i);
    needPaint=true;
  }
  const SWITCH_MS=1030, WARP_MS=1440, CROSSING=.43;
  const progress=(flight,now)=>clamp((now-flight.start)/flight.duration,0,1);
  function travel(n,warp=false){
    const i=(n+worlds.length)%worlds.length;
    releaseCharge();
    if(i===idx&&!ride){
      resetView();
      burst(fitX-radius*.58,fitY-radius*.8,22,1.6);return;
    }
    if(ride?.to===i)return;
    selectDestination(i);
    if(mot.matches){ride=null;commit(i);wake();return}
    // The picker responds and the selected map starts loading on this event.
    prepare(i,true);
    const now=performance.now();
    if(starlight){
      revealSurface();
      starlight.end=Math.min(starlight.end,now);
    }
    if(ride&&!ride.switched){
      // More taps before the crossing just change the destination.
      ride.to=i;return;
    }
    // If interrupted on arrival, depart from the current apparent size.
    const t=ride?progress(ride,now):1;
    const rewind=(1-t)*CROSSING/(1-CROSSING);
    const offset=ride?ride.offset+t-rewind:0;
    const duration=warp?WARP_MS:SWITCH_MS;
    ride={start:now-rewind*duration,to:i,switched:false,duration,offset,force:warp?1:.64};
    trigger('orbit-jump',warp);wake();
  }
  function tick(now){
    frameID=0;
    if(document.hidden)return;
    const delta=lastTime?now-lastTime:16;
    // On 90/120 Hz phones, conserve battery while the scene is at rest.
    const interactive=dragging||ride||starlight||press?.eligible||lines.length||particles.length||Math.abs(velocity)>.01||Math.abs(full-(focused?1:0))>.001||Math.abs(zoom-zoomTarget)>.001;
    if(!mot.matches&&!needPaint&&delta<(interactive?13:31)){wake();return}
    const dt=Math.min(delta,54)*.001;
    lastTime=now;
    const quiet=mot.matches;
    if(!quiet)time+=dt;
    const ease=quiet?1:1-Math.exp(-dt*5.7);
    px=mix(px,quiet?0:mx,ease);py=mix(py,quiet?0:my,ease);
    hover=mix(hover,hTarget,ease);zoom=mix(zoom,zoomTarget,ease);
    const before=full;
    full=mix(full,focused?1:0,ease);
    if(Math.abs(before-full)<.0006&&Math.abs(full-(focused?1:0))<.01)full=focused?1:0;
    if((full===0||full===1)&&before!==full)settleResolution();
    if(!dragging&&!quiet){
      spin+=dt*(.0045+velocity+.008*hover);
      roll+=dt*rollVelocity;
      velocity*=Math.exp(-dt*2.84);
      rollVelocity*=Math.exp(-dt*3.52);
    }
    if(delta>57&&delta<220&&gpuReady&&!quiet){
      if(++slow>18&&renderScale>.78){
        renderScale=Math.max(.78,renderScale*.9);sizeGL();slow=0;
      }
    }else if(slow>0)slow-=.1;
    if(press&&press.eligible&&!ride){
      const t=clamp((now-press.at-105)/600,0,1);
      if(t>.24&&!press.primed){press.primed=true;prepare((idx+1)%4)}
      charging=t;
      charge.style.opacity=String(Math.min(1,t*8));
      meter.style.strokeDashoffset=String(1-t);
      if(t>=1){
        press.fired=true;
        travel(idx+1,true);
      }
    }
    let strength=charging*.40,stage=charging*.18,shrink=1;
    if(ride){
      const t=progress(ride,now);
      if(t>=CROSSING&&!ride.switched){
        commit(ride.to);ride.switched=true;
      }
      shrink=t<CROSSING?1-easing(t/CROSSING):easing((t-CROSSING)/(1-CROSSING));
      stage=t+ride.offset;
      strength=Math.pow(Math.sin(t*pi),1.42)*ride.force;
      if(t===1)ride=null;
    }
    const fieldScale=1+strength*.25;
    sky.style.transform='translate3d('+px*7+'px,'+py*7+'px,0) scale('+fieldScale+')';
    const rFull=Math.min(screenH*.339,screenW*.325);
    const tight=small.matches && screenH>540;
    const wideRing=idx===3&&!tight;
    const safeOffset=wideRing ? .028*screenW : 0;
    const wideScale=wideRing ? .86 : 1;
    fitX=mix(baseX+safeOffset,screenW*.5,full)+px*radius*.055;
    fitY=mix(baseY,screenH*.49,full)+py*radius*.042;
    const zoomScale=zoom*(1+hover*.012+charging*.043)*mix(wideScale,rFull/radius,full);
    const journey=quiet?1:.38+.62*shrink;
    system.style.opacity=String(Math.min(1,shrink*1.25));
    system.style.transform='translate3d('+(fitX-baseX)+'px,'+(fitY-baseY)+'px,0) scale('+zoomScale*journey+')';
    const off=quiet?0:time;
    major.style.transform='translate(-50%,-50%) translate3d('+radius*(px*.074+.064*Math.sin(off*.12))+'px,'+radius*(py*.081+.069*Math.sin(off*.08))+'px,0) rotate('+(-4+px*6)+'deg)';
    minor.style.transform='translate(-50%,-50%) translate3d('+radius*(-px*.056-.079*Math.sin(off*.071))+'px,'+radius*(-py*.051+.094*Math.sin(off*.14))+'px,0) rotate(-18deg)';
    background(dt);drawPlanet(now);foreground(dt,strength,stage,now,radius*zoomScale*journey);
    if(!quiet||ride||press?.eligible||keyHold||dragging)wake();
  }
  function wake(){if(!frameID&&!document.hidden)frameID=requestAnimationFrame(tick)}
  function beginCharge(x,y,kind){
    if(ride)return;
    press={x,y,at:performance.now(),eligible:true,kind,fired:false};
    const rect=shell.getBoundingClientRect();
    charge.style.left=(x-rect.x)+'px';charge.style.top=(y-rect.y)+'px';
    wake();
  }
  function releaseCharge(){
    charging=0;
    if(press)press.eligible=false;
    charge.style.opacity='0';meter.style.strokeDashoffset='1';
  }
  function resetView(){
    velocity=0;rollVelocity=0;roll=0;pitch=0;spin=0;zoomTarget=1;settleResolution();
    needPaint=true;wake();
  }
  function magnify(value){
    zoomTarget=clamp(value,.67,focused?2.2:small.matches?1.32:1.31);
    settleResolution();
    needPaint=true;wake();
  }
  function immersive(on){
    focused=on;
    shell.classList.toggle('immersive',on);
    $('identity').inert=on;
    const label=on?'Return to links':'Enter immersive view';
    $('expand').title=label;$('expand').setAttribute('aria-label',label);
    $('expand').setAttribute('aria-pressed',String(on));
    if(!on)zoomTarget=1;
    if(on&&scrollY>0)window.scrollTo(0,0);
    needPaint=true;wake();
  }
  const fingers=new Map();
  let pinch=0,initial=0,previous=0,grabbed=false,wasPinch=false;
  function distance(){
    const [a,b]=fingers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  target.addEventListener('pointerdown',e=>{
    if(e.button!==0||ride||keyHold)return;
    const x=e.clientX,y=e.clientY;
    target.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x,y});
    if(fingers.size===1){
      previous=performance.now();grabbed=false;wasPinch=false;
      dragging=true;velocity=rollVelocity=0;
      beginCharge(x,y,'planet');
      shell.classList.add('is-dragging');
    }else if(fingers.size===2){
      releaseCharge();wasPinch=true;pinch=Math.max(1,distance());initial=zoomTarget;
    }
  });
  target.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId)||!press||press.fired)return;
    const x=e.clientX,y=e.clientY,p=fingers.get(e.pointerId);
    const dx=x-p.x,dy=y-p.y;
    p.x=x;p.y=y;
    if(fingers.size>1){magnify(initial*distance()/pinch);return}
    if(!grabbed&&Math.hypot(x-press.x,y-press.y)<5)return;
    releaseCharge();grabbed=true;
    const now=performance.now(),elapsed=clamp((now-previous)/1000,.008,.066);
    previous=now;
    const u=dx/(radius*zoom);
    const v=dy/(radius*zoom);
    const amount=-u*.226;
    const deflect=(gpuReady && glID===idx ? -.136 : -.26)*u-v*(gpuReady ? .24 : .62);
    pitch=clamp(pitch+v*.50,.07-worlds[idx].incline,.89-worlds[idx].incline);
    spin+=amount;
    roll+=deflect;
    velocity=mix(velocity,clamp(amount/elapsed,-.68,.68),.48);
    rollVelocity=mix(rollVelocity,clamp(deflect/elapsed,-1.6,1.6),.48);
    needPaint=true;wake();
  });
  function drop(e){
    if(!fingers.delete(e.pointerId))return;
    if(fingers.size)return;
    if(performance.now()-previous>90)velocity=rollVelocity=0;
    if(press&&!grabbed&&!wasPinch&&!press.fired&&e.type==='pointerup'){
      burst(e.clientX,e.clientY-shell.getBoundingClientRect().top,29,1.35);
      if(!mot.matches){rollVelocity=.26;velocity=-.084}
      trigger('orbit-note',idx+1);
    }
    releaseCharge();press=null;dragging=false;
    shell.classList.remove('is-dragging');
    if(e.pointerType==='touch')mx=my=0;
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>target.addEventListener(type,drop));
  target.addEventListener('contextmenu',e=>e.preventDefault());
  target.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||(!focused&&shell.offsetHeight>innerHeight+4))return;
    e.preventDefault();
    magnify(zoomTarget*Math.exp(-clamp(e.deltaY,-130,130)*.0014));
  },{passive:false});
  window.addEventListener('pointermove',e=>{
    if(mot.matches||(!dragging&&e.pointerType==='touch'))return;
    const y=e.clientY+window.scrollY;
    mx=clamp(2*e.clientX/screenW-1,-1,1);
    my=clamp(2*y/screenH-1,-1,1);
    trail(e.clientX,y);
  },{passive:true});
  document.addEventListener('pointerleave',()=>{mx=my=0});
  $('warp').addEventListener('pointerdown',e=>{
    if(e.button||ride||dragging)return;
    $('warp').setPointerCapture(e.pointerId);
    beginCharge(e.clientX,e.clientY-45,'button');
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    $('warp').addEventListener(type,e=>{
      if(press?.kind!=='button')return;
      if(e.type==='pointerup'&&!press.fired&&performance.now()-press.at<385)travel(idx+1,true);
      releaseCharge();press=null;
    });
  }
  $('warp').addEventListener('click',e=>{if(!e.detail&&!ride)travel(idx+1,true)});
  $('expand').addEventListener('click',()=>immersive(!focused));
  $('home').addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    e.preventDefault();immersive(false);travel(0);
  });
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||dragging||e.target?.matches('input,textarea,[contenteditable]'))return;
    if(e.code==='Space'&&!e.target?.closest('button, a')){
      e.preventDefault();
      if(!e.repeat&&!ride){keyHold=true;beginCharge(fitX,fitY-window.scrollY,'key')}
    }else if(e.key==='Escape'){immersive(false);resetView();releaseCharge();keyHold=false}
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      if(!e.repeat){
        const n=((ride?.to??idx)+(e.key==='ArrowLeft'?3:1))%4;
        travel(n);
        if(e.target.closest('.picker'))selectButtons[n].focus();
      }
    }else if(e.key==='+'||e.key==='=')magnify(zoomTarget+.15);
    else if(e.key==='-')magnify(zoomTarget-.15);
    else if(e.key==='0')resetView();
    else if(/^[1-4]$/.test(e.key))travel(Number(e.key)-1);
  });
  window.addEventListener('keyup',e=>{
    if(e.code==='Space'&&keyHold){releaseCharge();press=null;keyHold=false}
  });
  selectButtons.forEach((btn,i)=>{
    btn.addEventListener('click',()=>travel(i));
    btn.addEventListener('pointerenter',e=>{
      if(e.pointerType!=='mouse')return;
      $('planetName').textContent=worlds[i].name;
      prepare(i);
    });
    btn.addEventListener('pointerdown',()=>{if(i!==idx)prepare(i)},{passive:true});
    btn.addEventListener('focus',()=>{if(btn.matches(':focus-visible'))prepare(i)});
    btn.addEventListener('pointerleave',()=>{$('planetName').textContent=worlds[ride?.to??idx].name});
  });
  document.querySelectorAll('.entry').forEach((a,i)=>{
    function light(){
      if(hovered===i)return;
      hovered=i;hTarget=1;
      const icon=a.querySelector('svg').getBoundingClientRect();
      burst(icon.x+icon.width*.5,icon.y+scrollY+icon.height*.5,9,.42);
      trigger('orbit-note',i);
    }
    function dim(){hovered=-1;hTarget=0}
    a.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')light()});
    a.addEventListener('pointerleave',dim);
    a.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))light()});
    a.addEventListener('focusout',dim);
  });
  function cancel(){
    releaseCharge();press=null;keyHold=false;
    dragging=false;fingers.clear();mx=my=0;
    shell.classList.remove('is-dragging');
  }
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancel();cancelAnimationFrame(frameID);frameID=0}
    else{lastTime=0;needPaint=true;wake()}
  });
  mot.addEventListener('change',()=>{
    if(mot.matches){
      clearStarlight();
      if(ride&&!ride.switched)commit(ride.to);
      ride=null;
      if(mode==='initial'&&!starting)showPoster(idx,true);
    }
    needPaint=true;wake();
  });
  window.addEventListener('resize',resize);
  if(window.ResizeObserver)new ResizeObserver(resize).observe(shell);
  beginStarlight();
  showPoster(0);
  resize();
  // Launch asset requests concurrently. Give the browser a paint before GPU setup.
  if(!mot.matches){
    load(atlas(0),'high').catch(()=>{});
    load(beltURL).catch(()=>{});
  }
  let starting=false;
  function start(){
    if(starting)return;
    starting=true;
    initGL();
  }
  nextFrame().then(nextFrame).then(()=>{
    if(!mot.matches)start();
  });
  target.addEventListener('pointerdown',start,{once:true});
  mot.addEventListener('change',()=>{if(!mot.matches)start()});
})();
