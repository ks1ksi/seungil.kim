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
  let paused=mot.matches;
  const standalone=!!$('orbit-shader');
  // The offline exporter embeds assets in the document, with no runtime code rewriting.
  const asset=path=>standalone?$('asset:'+path).textContent.trim():path;
  const worlds=[
    {name:'Caelum', incline:.275, roll:.391, sun:.87, rgb:'158,204,255'},
    {name:'Ember', incline:.155, roll:-.24, sun:.97, rgb:'255,163,112'},
    {name:'Pelagos', incline:.289, roll:.15, sun:.83, rgb:'112,248,236'},
    {name:'Vesper', incline:.41, roll:-.42, sun:1.05, rgb:'215,168,255'}
  ];
  const pi=Math.PI, tau=pi*2;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const mix=(a,b,k)=>a+(b-a)*k;
  const approach=(a,b,k)=>Math.abs(a-b)<.0001?b:mix(a,b,k);
  const easing=(t)=>t*t*(3-2*t);
  const trigger=(type,detail)=>shell.dispatchEvent(new CustomEvent(type,{detail}));
  const images=new Map();
  const seeds=[$('photo'),...$('reserves').querySelectorAll('img')];
  const photos=$('photos');
  const reducedData=navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||'');
  const lowMemory=reducedData||navigator.deviceMemory<=4;
  let skyPath;
  function updateSky(w,h){
    const path=standalone?'assets/hd/deep-sky.webp':reducedData?'assets/sky-lite.webp':
      w/h<=.8?'assets/sky-portrait.webp':w*(devicePixelRatio||1)<=1600?'assets/sky-medium.webp':'assets/hd/deep-sky.webp';
    if(path!==skyPath){
      skyPath=path;
      sky.style.setProperty('--sky-image','url("'+asset(path)+'")');
    }
  }
  const cover=i=>'assets/hd/'+selectButtons[i].dataset.world+'-cover.webp';
  const atlas=i=>'assets/hd/'+selectButtons[i].dataset.world+'.webp';
  const beltURL='assets/rings.webp';
  const ringed=i=>i===0||i===3;
  let revision=0;
  function pruneImages(){
    const limit=lowMemory?3:6;
    for(const [key,entry] of images){
      if(images.size<=limit)break;
      if(entry.decoded&&key!==beltURL&&key!==atlas(idx)&&key!==cover(idx))images.delete(key);
    }
  }
  function load(url,priority='auto'){
    // One decoded image can be used by the poster, GPU and CPU renderer.
    const cached=images.get(url);
    if(cached){
      images.delete(url);images.set(url,cached);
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
        record.decoded=true;pruneImages();
        resolve(image);
      };
      image.onerror=()=>{images.delete(url);reject(new Error('Image missing: '+url))};
      image.src=asset(url);
    });
    images.set(url,record);
    return record.ready;
  }
  function showPoster(i,fullImage=mode==='software'||(paused&&!gpuReady&&!reducedData)){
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
    if(i===idx||(!selected&&(reducedData||lowMemory)))return;
    const priority=selected?'high':'low';
    if(mode==='software'||(paused&&!gpuReady&&!reducedData))load(cover(i),priority).catch(()=>{});
    // Software checks its projection cache before requesting a map. On a slow
    // connection only fetch the map the visitor actually selected.
    if((gpuReady||(mode==='initial'&&!paused&&(starting||selected)))&&!textures.has(atlas(i))){
      load(atlas(i),priority).catch(()=>{});
    }
  }
  let gl,shader,maxTexture=0,maxBuffer=0,verifyDraw=false,loc={},glID=-1,requested=0,glEpoch=0;
  const textures=new Map();
  let screenW=0,screenH=0,radius=0,visibleRadius=0,baseX=0,baseY=0,fitX=0,fitY=0;
  let idx=0, spin=0, velocity=0, pitch=0, roll=0, rollVelocity=0;
  let mx=0,my=0,px=0,py=0,time=0,zoom=1,zoomTarget=1,full=0,focused=false;
  let dragging=false,ride=null,press=null,needPaint=true,charging=0,hover=0,hTarget=0,hovered=-1;
  // Spin is in turns/second, roll is in radians/second.
  const turning=now=>dragging ? grabbed&&now-previous<90 :
    Math.abs(velocity)>.01||Math.abs(rollVelocity)>.01*tau;
  let renderScale=1, gpuReady=false, mode='initial';
  let returned=null,worker=null,workerURL=null,swBusy=false,swNext=0,swLayer=null,swContext=null,swToken=0,swActive=false;
  let softwareBitmaps=typeof createImageBitmap==='function'&&typeof OffscreenCanvas==='function';
  function detachSoftware(keepFrame=false){
    swToken++;
    if(!keepFrame)still.querySelector('.software')?.remove();
    swLayer=swContext=null;swActive=false;swBusy=false;returned=null;swNext=0;
  }
  function releaseWorkerURL(){
    if(workerURL){URL.revokeObjectURL(workerURL);workerURL=null}
  }
  function stopSoftware(){
    detachSoftware();
    worker?.terminate();worker=null;
    releaseWorkerURL();
  }
  function extract(image,limit=image.naturalWidth){
    const scratch=document.createElement('canvas');
    scratch.width=Math.min(limit,image.naturalWidth);
    scratch.height=image.naturalHeight*scratch.width/image.naturalWidth;
    const ctx=scratch.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingQuality='medium';
    ctx.drawImage(image,0,0,scratch.width,scratch.height);
    return ctx.getImageData(0,0,scratch.width,scratch.height);
  }
  function createWorker(){
    if(!standalone)return new Worker('software.js');
    // WebKit can defer fetching a Blob worker until after its constructor returns.
    workerURL=URL.createObjectURL(new Blob([$('orbit-worker').textContent],{type:'text/javascript'}));
    return new Worker(workerURL);
  }
  function softwareFailed(id){
    if(id!==swToken)return;
    if(softwareBitmaps){softwareBitmaps=false;startSoftware(idx)}
    else stopSoftware();
  }
  async function sendMaps(id){
    const i=idx,size=swLayer.width;
    const fields={id,key:atlas(i)+'|'+size,world:i,size,params:worlds[i],lowMemory};
    try{
      const urls=ringed(i)?[atlas(i),beltURL]:[atlas(i)];
      const maps=await Promise.all(urls.map(url=>load(url,'high')));
      if(id!==swToken)return;
      if(softwareBitmaps){
        const assets=[];
        try{
          for(const map of maps){
            assets.push(await createImageBitmap(map));
            if(id!==swToken)return;
          }
          worker.postMessage({...fields,assets,angle:spin},assets);
          assets.length=0; // Ownership transferred to the worker.
        }finally{assets.forEach(image=>image.close())}
      }else{
        const atlas=extract(maps[0],lowMemory?512:1024);
        const belt=maps[1]&&extract(maps[1]);
        const buffers=[atlas.data.buffer];
        if(belt)buffers.push(belt.data.buffer);
        worker.postMessage({...fields,atlas,belt,angle:spin},buffers);
      }
    }catch{softwareFailed(id)}
  }
  function softwareMessage({data}){
    releaseWorkerURL();
    if(data.id!==swToken||!swLayer)return;
    if(data.miss){sendMaps(data.id);return}
    if(data.failed){softwareFailed(data.id);return}
    if(!data.result)return;
    swContext??=swLayer.getContext('2d');
    if(!swContext){stopSoftware();return}
    swContext.putImageData(new ImageData(data.result,swLayer.width,swLayer.height),0,0);
    if(!swLayer.isConnected){
      const last=still.querySelector('.software');
      if(last)last.replaceWith(swLayer);
      else still.appendChild(swLayer);
    }
    returned=data.result;swBusy=false;swActive=true;
    if(needPaint)wake();
  }
  function startSoftware(i,keepFrame=false){
    showPoster(i,true);
    detachSoftware(keepFrame);
    if(!window.Worker||gpuReady)return;
    try{
      if(!worker){
        worker=createWorker();
        worker.onerror=stopSoftware;
        worker.onmessage=softwareMessage;
      }
      const size=softwareSize();
      swLayer=document.createElement('canvas');
      swLayer.className='software';swLayer.width=swLayer.height=size;
      // Check the worker's projection cache before decoding or copying textures.
      swBusy=true;
      worker.postMessage({id:swToken,key:atlas(i)+'|'+size,world:i,size,params:worlds[i],probe:true,angle:spin,lowMemory});
    }catch{stopSoftware()}
  }
  function renderSoftware(now){
    // A static poster consumes this update. Renderer readiness invalidates it again.
    if(!worker||!swLayer){needPaint=false;return}
    if(swBusy)return;
    if(!swActive)return;
    const period=1000/(turning(now)?30:10);
    if(!needPaint&&(paused||early(swNext,now,period)))return;
    swNext=advance(swNext,now,period);
    needPaint=false;swBusy=true;
    worker.postMessage({angle:spin,id:swToken,reuse:returned},returned?[returned.buffer]:[]);
    returned=null;
  }

  let lastTime=0,frameID=0,lastActivity=0;
  let nextTick=0,nextDraw=0,lateMs=0,stableMs=0;
  // Keep the phase on displays whose refresh interval does not divide the target.
  const early=(deadline,now,step)=>now+1<deadline&&deadline-now<=step;
  const advance=(deadline,now,step)=>now-deadline>=step||deadline>now+1?now+step:deadline+step;
  let priorFrame=0,frameBudget=1000/60,fastFrames=0,priorTurn=0;
  function observeRefresh(now){
    const gap=now-priorFrame;
    priorFrame=now;
    if(!lastTime){frameBudget=1000/60;fastFrames=priorTurn=0;return}
    // Require a run of short intervals before assuming a fast panel.
    if(gap>=4&&gap<14){
      if(++fastFrames>=6)frameBudget+=.1*(gap-frameBudget);
    }else{
      fastFrames=0;
      if(!priorTurn&&gap>=14&&gap<19)frameBudget+=.12*(1000/60-frameBudget);
    }
  }
  function adaptResolution(now,active){
    const delta=now-priorTurn;
    const continuous=priorTurn&&active&&delta>0&&delta<150;
    priorTurn=active?now:0;
    if(!active){
      lateMs=stableMs=0;
      // Restore full detail as soon as the view comes to rest.
      if(renderScale!==1||expandedBuffer){renderScale=1;sizeGL()}
      return;
    }
    if(!continuous||paused)return;
    // Only consecutive, requested GPU frames indicate rendering pressure.
    // Idle frames, texture downloads and background tabs must not reduce detail.
    const budget=Math.max(frameBudget,1000/144);
    if(delta>budget*1.25){
      lateMs+=delta;stableMs=0;
    }else{
      lateMs=Math.max(0,lateMs-delta*.7);stableMs+=delta;
    }
    if(lateMs>300&&renderScale>.6){
      renderScale=Math.max(.6,renderScale-.1);
    }else if(stableMs>1800&&renderScale<1){
      renderScale=Math.min(1,renderScale+.05);
    }else return;
    lateMs=stableMs=0;sizeGL(expandedBuffer);
  }
  // Sample the visible disc in physical pixels, including zoom and the expanded
  // view. Reallocate only after the gesture settles, never on every pointer event.
  const pixelRadius=()=>{
    const r=focused?Math.min(screenH*.339,screenW*.325):radius;
    return r*zoomTarget*clamp(devicePixelRatio||1,1,3.5);
  };
  const softwareSize=()=>2*Math.ceil(clamp(pixelRadius()*1.12,148,lowMemory?208:300));
  let resolutionTimer,resizePending=false;
  function settleResolution(){
    clearTimeout(resolutionTimer);
    resolutionTimer=setTimeout(()=>{
      // Setting canvas.width clears the drawing buffer immediately. Defer
      // that change to the same animation frame as the replacement draw.
      if(gpuReady){resizePending=true;needPaint=true;wake()}
      else if(mode==='software'&&swLayer&&Math.abs(swLayer.width-softwareSize())>16){
        startSoftware(idx,true);
      }
    },180);
  }
  // Keep the whole atmosphere. For a tilted ring, the squared projected
  // extents on both axes are 1 - cos²(incline) * sin²/cos²(roll).
  let glRadius=0,halfWidth=0,halfHeight=0,expandedBuffer=0;
  function sizeGL(expand=0){
    if(!gl||gl.isContextLost())return;
    const belt=ringed(idx),w=worlds[idx];
    const r=Math.floor(Math.min(lowMemory?360:512,pixelRadius(),maxBuffer/(belt?5:3.2))*renderScale);
    if(r<=0)return;
    expandedBuffer=belt?expand:0;
    let x=1.6,y=1.6;
    if(belt){
      const c=Math.cos(clamp(w.incline+pitch,.065,.99)),angle=w.roll+roll;
      // Quantize to tenths of a radius and leave space for parallax.
      const extent=n=>clamp(Math.ceil(24.7*Math.sqrt(1-n*n)+1)/10,1.6,2.5);
      x=(expand&1)?2.5:extent(c*Math.sin(angle));
      y=(expand&2)?2.5:extent(c*Math.cos(angle));
    }
    const width=Math.round(2*x*r),height=Math.round(2*y*r);
    if(glRadius===r&&canvas.width===width&&canvas.height===height)return;
    glRadius=r;halfWidth=x;halfHeight=y;
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    canvas.style.width=x*40+'%';canvas.style.left=(50-x*20)+'%';
    canvas.style.height=y*40+'%';canvas.style.top=(50-y*20)+'%';
    gl.viewport(0,0,width,height);
    needPaint=true;verifyDraw=true;
  }
  // Intersect adjacent tangent lines of a circle and a projected ellipse.
  // Taking the larger support in each direction encloses their union even
  // at a grazing angle. Only the resulting polygon runs the fragment shader.
  const sides=32;
  const vertexSource=`
    precision highp float;
    precision mediump int;
    attribute vec2 point;
    uniform vec2 uCenter;
    uniform float uRadius, uRoll, uIncline;
    uniform int uWorld;
    const float halfStep = 3.14159265359 / ${sides}.0;
    float support(vec2 n, float tilt) {
      if (uWorld == 1 || uWorld == 2) return 1.54;
      return max(1.54, 2.47 * length(vec2(n.x, n.y * tilt)));
    }
    void main() {
      float c = cos(halfStep), s = sin(halfStep);
      vec2 tangent = vec2(-point.y, point.x);
      float a = support(point*c - tangent*s, sin(uIncline));
      float b = support(point*c + tangent*s, sin(uIncline));
      vec2 v = point*((a+b)/(2.*c)) + tangent*((b-a)/(2.*s));
      vec2 pos = v*cos(uRoll) + vec2(-v.y, v.x)*sin(uRoll);
      gl_Position = vec4(pos*uRadius/uCenter, 0., 1.);
    }`;
  function compile(type,code){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,code);
    gl.compileShader(sh);
    gl.attachShader(shader,sh);
    gl.deleteShader(sh);
  }
  function texture(unit,source,uniform){
    if(Math.max(source.naturalWidth,source.naturalHeight)>maxTexture)throw Error('Texture too large');
    const t=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,unit===0?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.generateMipmap(gl.TEXTURE_2D);
    if(gl.getError()!==gl.NO_ERROR){gl.deleteTexture(t);throw Error('Texture upload failed')}
    gl.uniform1i(gl.getUniformLocation(shader,uniform),unit);
    return t;
  }
  function loadSurface(i){
    if(!gpuReady)return;
    const v=++requested;
    const path=atlas(i);
    const source=textures.has(path)?Promise.resolve(null):load(path,'high');
    source.then(im=>{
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
      if(textures.size>(lowMemory?1:2)){
        const first=textures.keys().next().value;
        gl.deleteTexture(textures.get(first));textures.delete(first);
      }
      glID=i;verifyDraw=true;needPaint=true;wake();
    },()=>{
      if(v===requested&&i===idx){
        glID=-1;
        planet.classList.remove('live');
        showPoster(i,true);
      }
    }).catch(err=>{
      if(v===requested&&i===idx&&gpuReady)fallback(err);
    });
  }
  function fallback(err){
    if(err)console.warn('Using software planet renderer:',err.message);
    requested++;glID=-1;gpuReady=false;mode='software';
    planet.classList.remove('live');
    textures.clear();
    startSoftware(idx);wake();
  }
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  async function initGL(){
    const epoch=++glEpoch;
    try{
      gl=canvas.getContext('webgl',{antialias:false,preserveDrawingBuffer:false,alpha:true,premultipliedAlpha:true,depth:false,powerPreference:lowMemory?'low-power':'high-performance'});
      if(!gl){fallback();return}
      maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);
      maxBuffer=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      sizeGL();
      const asyncCompile=gl.getExtension('KHR_parallel_shader_compile');
      const [code,belt]=await Promise.all([
        standalone?$('orbit-shader').textContent:fetch('planet.frag').then(r=>{if(!r.ok)throw new Error('No shader');return r.text()}),
        load(beltURL)
      ]);
      if(epoch!==glEpoch)return;
      shader=gl.createProgram();
      compile(gl.VERTEX_SHADER,vertexSource);
      const gradients=gl.getExtension('OES_standard_derivatives')&&gl.getExtension('EXT_shader_texture_lod');
      const extensions=gradients?'#extension GL_OES_standard_derivatives : enable\n#extension GL_EXT_shader_texture_lod : enable\n#define PERIODIC_LOD 1\n':'';
      compile(gl.FRAGMENT_SHADER,extensions+code);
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
      const fan=new Float32Array((sides+2)*2);
      for(let i=0;i<=sides;i++){
        const radians=tau*i/sides;
        fan[2*i+2]=Math.cos(radians);
        fan[2*i+3]=Math.sin(radians);
      }
      gl.bufferData(gl.ARRAY_BUFFER,fan,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      for(const key of ['Center','Radius','Rotation','Incline','Roll','Sun','World','Clock']){
        loc[key]=gl.getUniformLocation(shader,'u'+key);
      }
      texture(1,belt,'uRings');
      mode='webgl';gpuReady=true;stopSoftware();sizeGL();loadSurface(idx);
    }catch(err){
      if(epoch===glEpoch)fallback(err);
    }
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();glEpoch++;fallback();
  });
  canvas.addEventListener('webglcontextrestored',initGL);
  let croppedZoom=0;
  function drawPlanet(now){
    const w=worlds[idx], ambient=paused?0:Math.sin(time*.16)*.006;
    const angle=w.roll+roll+px*.017+ambient;
    const tilt=clamp(w.incline+pitch+py*.023+ambient,.065,.99);
    if(!gpuReady||glID!==idx){
      const turn=(-angle+w.roll)*180/pi;
      still.style.transform='translateY(-50%) rotate('+turn+'deg)';
      renderSoftware(now);
      return;
    }
    if(resizePending){resizePending=false;sizeGL()}
    const active=turning(now)&&!paused;
    const crop=focused&&full===1&&!ride&&zoom>1.05&&Math.abs(zoom-zoomTarget)<.02;
    // Redraw the missing margins before leaving a zoomed view, even when paused.
    const expose=croppedZoom>0&&(!crop||zoomTarget<croppedZoom);
    if(!needPaint&&!expose&&(paused||(!active&&early(nextDraw,now,1000/15))))return;
    nextDraw=active?now:advance(nextDraw,now,1000/15);
    adaptResolution(now,active);
    if(ringed(idx)&&expandedBuffer!==3){
      const c=Math.cos(tilt),sx=c*Math.sin(angle),sy=c*Math.cos(angle);
      // During rotation grow only the axis that would clip the ring.
      let expand=expandedBuffer;
      if(2.47**2*(1-sx*sx)>halfWidth**2)expand|=1;
      if(2.47**2*(1-sy*sy)>halfHeight**2)expand|=2;
      if(expand!==expandedBuffer)sizeGL(expand);
    }
    if(verifyDraw){
      gl.uniform2f(loc.Center,canvas.width*.5,canvas.height*.5);
      gl.uniform1f(loc.Radius,glRadius);
      gl.uniform1i(loc.World,idx);
    }
    gl.uniform1f(loc.Rotation,spin%1);
    gl.uniform1f(loc.Incline,tilt);
    gl.uniform1f(loc.Roll,angle);
    gl.uniform1f(loc.Sun,w.sun-px*.025+py*.05-hover*.065);
    gl.uniform1f(loc.Clock,time);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if(crop){
      // Zoom can push most of the disc offscreen. Leave a generous border
      // for parallax, slight scale changes and CSS rounding between frames.
      const scale=glRadius/visibleRadius,pad=Math.max(24,.075*visibleRadius);
      const x=Math.floor(canvas.width*.5-(fitX+pad)*scale);
      const y=Math.floor(canvas.height*.5-(screenH-fitY+pad)*scale);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x,y,Math.ceil((screenW+2*pad)*scale),Math.ceil((screenH+2*pad)*scale));
    }
    gl.drawArrays(gl.TRIANGLE_FAN,0,sides+2);
    if(crop)gl.disable(gl.SCISSOR_TEST);
    croppedZoom=crop?zoomTarget:0;
    if(verifyDraw){
      verifyDraw=false;
      if(gl.getError()!==gl.NO_ERROR){fallback(Error('WebGL frame failed'));return}
    }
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
    updateSky(w,h);
    for(const c of [far,front]){
      if(!c)continue;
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
    starsDirty=true;needPaint=true;wake();
  }
  let nextMeteor=3.2,starsDirty=true,lastStars=-1;
  let starX=0,starY=0;
  function background(dt){
    if(!far)return;
    // Subpixel parallax does not need a full repaint on every pointer event.
    if(!starsDirty&&!rockets.length&&time-lastStars<.064&&
       Math.abs(px-starX)+Math.abs(py-starY)<.035)return;
    starsDirty=false;lastStars=time;starX=px;starY=py;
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
    if(!paused&&time>=nextMeteor){
      const speed=240+rng()*210,x=.25+.78*rng();
      rockets.push({x:x*screenW,y:(.05+.57*rng())*screenH,
        sx:-speed,sy:speed*(.39+rng()*.49),t:0});
      trigger('orbit-meteor',clamp(2*x-1,-1,1));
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
    if(paused||!front)return;
    for(let i=0;i<n;i++){
      const a=rng()*tau, s=(26+rng()*108)*v;
      particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,size:rng()*1.5+.54,age:0,life:.42+rng()*.81});
    }
    if(particles.length>200)particles.splice(0,particles.length-200);
    wake();
  }
  function trail(x,y){
    if(!front||paused||time-lastActivity<.017)return;
    lastActivity=time; lines.push({x,y,t:time});
    if(lines.length>19)lines.shift();
    if(rng()<.61)burst(x,y,1,.28);
  }
  // The opening light has its own timeline. The HD image can appear on
  // the very first frame without cutting the star trails short.
  const GATHER_MS=650, FADE_MS=700;
  let starlight=null;
  function beginStarlight(){
    if(paused||!front||reducedData){clearStarlight();return}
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
    const count=priorTier?100:196;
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
  // Keep bounds in CSS pixels. Cursor trails typically touch just a small
  // patch of the foreground canvas. Warp and debut light cover the viewport.
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  function includeParticle(x,y){
    left=Math.min(left,x);top=Math.min(top,y);
    right=Math.max(right,x);bottom=Math.max(bottom,y);
  }
  function foreground(dt,strength,stage,now,r){
    if(!front)return;
    const color=worlds[idx].rgb;
    const active=(starlight||lines.length||particles.length||strength>0)&&!paused;
    if(right>=left){
      // Pad for the longest sparkle arm, antialiasing and fractional DPR.
      front.clearRect(left-8,top-8,right-left+16,bottom-top+16);
      left=top=Infinity;right=bottom=-Infinity;
    }
    if(!active)return;
    if(starlight||strength>0){
      left=top=0;right=screenW;bottom=screenH;
    }
    front.globalCompositeOperation='lighter';
    if(starlight)streamStars(now,r,color);
    while(lines.length&&time-lines[0].t>.35)lines.shift();
    for(let i=1;i<lines.length;i++){
      const a=lines[i-1],b=lines[i],k=1-(time-b.t)/.35;
      if((b.x-a.x)**2+(b.y-a.y)**2>10000)continue;
      includeParticle(a.x,a.y);includeParticle(b.x,b.y);
      front.strokeStyle='rgba('+color+','+.5*k*k+')';
      front.lineWidth=.32+k*1.14;
      front.beginPath();front.moveTo(a.x,a.y);front.lineTo(b.x,b.y);front.stroke();
    }
    for(let i=particles.length-1;i>=0;i--){
      const p=particles[i];p.age+=dt;
      if(p.age>=p.life){particles.splice(i,1);continue}
      const k=1-p.age/p.life;
      p.x+=p.vx*dt*k;p.y+=p.vy*dt*k;
      includeParticle(p.x,p.y);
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
      const total=priorTier?300:warpStars.length;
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
      if(!starting&&reducedData&&!paused)start();
      if(gpuReady){sizeGL();loadSurface(i)}
      else if(mode==='initial'&&!paused&&starting)load(atlas(i),'high').catch(()=>{});
    }
    $('current-world').textContent='Selected planet '+worlds[i].name;
    trigger('orbit-world',i);
    needPaint=true;
  }
  const SWITCH_MS=1030, WARP_MS=1440, CROSSING=.43;
  const progress=(flight,now)=>clamp((now-flight.start)/flight.duration,0,1);
  function travel(n,warp=false){
    const i=(n+worlds.length)%worlds.length;
    const launchCharge=warp?charging:0;
    // A new selection consumes the hold or drag. The old pointer/key release
    // must not produce another tap or keep the next planet in drag mode.
    if(press)cancelGesture();
    if(i===idx&&!ride){
      if(gpuReady&&glID!==idx)loadSurface(i);
      if(mode==='software'&&!swLayer)startSoftware(i);
      if(!starting&&reducedData)start();
      resetView();
      burst(fitX-radius*.58,fitY-radius*.8,22,1.6);return;
    }
    if(ride?.to===i)return;
    selectDestination(i);
    if(paused){ride=null;commit(i);wake();return}
    // The picker responds and the selected map starts loading on this event.
    prepare(i,true);
    const now=performance.now();
    if(starlight){
      revealSurface();
      starlight.end=Math.min(starlight.end,now);
    }
    if(ride&&!ride.switched){
      // Reversing before the crossing keeps the current view and its textures.
      if(i===idx){
        trigger('orbit-cancel');
        const t=progress(ride,now);
        const back=1-Math.min(1,t/CROSSING)*(1-CROSSING);
        ride.offset+=t-back;
        ride.start=now-back*ride.duration;
        ride.switched=true;
      }
      ride.to=i;return;
    }
    // If interrupted on arrival, depart from the current apparent size.
    const t=ride?progress(ride,now):1;
    const rewind=(1-t)*CROSSING/(1-CROSSING);
    const offset=ride?ride.offset+t-rewind:launchCharge*.18;
    const duration=warp?WARP_MS:SWITCH_MS;
    if(ride)trigger('orbit-cancel');
    ride={start:now-rewind*duration,to:i,switched:false,duration,offset,launchCharge,force:warp?1:.64};
    // Audio schedules in seconds from now, including any shortened departure.
    trigger('orbit-jump',{
      warp,crossing:Math.max(0,CROSSING-rewind)*duration/1000,duration:(1-rewind)*duration/1000
    });
    wake();
  }
  let priorPose,priorSky,priorOpacity;
  function tick(now){
    frameID=0;
    if(document.hidden)return;
    observeRefresh(now);
    const delta=lastTime?now-lastTime:16;
    const moving=turning(now)||ride||press?.eligible||
      Math.abs(full-(focused?1:0))>.001||Math.abs(zoom-zoomTarget)>.001;
    // Follow the display during direct interaction. Never submit a draw from
    // an input event: multiple events in the same refresh share a single pose.
    const period=moving?0:1000/(starlight||lines.length||particles.length||rockets.length?60:30);
    const due=gpuReady&&glID===idx&&!early(nextDraw,now,1000/15);
    if(!paused&&!due&&(!needPaint||swBusy)&&early(nextTick,now,period)){wake();return}
    nextTick=advance(nextTick,now,period);
    const dt=Math.min(delta,54)*.001;
    lastTime=now;
    const quiet=paused;
    if(!quiet)time+=dt;
    const ease=quiet?1:1-Math.exp(-dt*5.7);
    px=approach(px,quiet?0:mx,ease);py=approach(py,quiet?0:my,ease);
    hover=approach(hover,hTarget,ease);zoom=approach(zoom,zoomTarget,ease);
    const before=full;
    full=mix(full,focused?1:0,ease);
    if(Math.abs(before-full)<.0006&&Math.abs(full-(focused?1:0))<.01)full=focused?1:0;
    if((full===0||full===1)&&before!==full)settleResolution();
    if(!dragging&&!quiet){
      // Integrate the decay over this frame so a flick travels the same
      // distance at 30, 60 or 120 Hz, including the slower tail at rest.
      const spinDecay=Math.exp(-dt*2.84),rollDecay=Math.exp(-dt*3.52);
      spin+=dt*(.0045+.008*hover)+velocity*(1-spinDecay)/2.84;
      roll+=rollVelocity*(1-rollDecay)/3.52;
      velocity*=spinDecay;
      rollVelocity*=rollDecay;
    }
    if(press&&press.eligible&&!ride){
      const t=clamp((now-press.at-CHARGE_DELAY_MS)/CHARGE_MS,0,1);
      if(t>.24&&!press.primed){
        press.primed=true;
        trigger('orbit-charge',true);
        prepare((idx+1)%4);
      }
      charging=t;
      charge.style.opacity=String(Math.min(1,t*8));
      meter.style.strokeDashoffset=String(1-t);
      if(t>=1){
        travel(idx+1,true);
      }
    }
    let swell=quiet?0:charging;
    let strength=swell*.40,stage=swell*.18,shrink=1;
    if(ride){
      const t=progress(ride,now);
      if(t>=CROSSING&&!ride.switched){
        if(ride.to!==idx)commit(ride.to);
        ride.switched=true;
      }
      shrink=t<CROSSING?1-easing(t/CROSSING):easing((t-CROSSING)/(1-CROSSING));
      stage=t+ride.offset;
      // Continue the charging animation from its last scale and trail phase.
      swell=t<CROSSING?ride.launchCharge*shrink:0;
      const wave=Math.pow(Math.sin(t*pi),1.42);
      strength=mix(t<.5?ride.launchCharge*.40:0,ride.force,wave);
      if(t===1)ride=null;
    }
    reportMotion(now);
    const fieldScale=1+strength*.25;
    const skyPose='translate3d('+px*7+'px,'+py*7+'px,0) scale('+fieldScale+')';
    if(skyPose!==priorSky){sky.style.transform=skyPose;priorSky=skyPose}
    const rFull=Math.min(screenH*.339,screenW*.325);
    const tight=priorTier&&screenH>540;
    const wideRing=idx===3&&!tight;
    const safeOffset=wideRing ? .028*screenW : 0;
    const wideScale=wideRing ? .805 : (idx===3 ? .93 : 1);
    fitX=mix(baseX+safeOffset,screenW*.5,full)+px*radius*.055;
    fitY=mix(baseY,screenH*.49,full)+py*radius*.042;
    const zoomScale=zoom*(1+hover*.012+swell*.043)*mix(wideScale,rFull/radius,full);
    const journey=quiet?1:.38+.62*shrink;
    visibleRadius=radius*zoomScale*journey;
    const opacity=Math.min(1,shrink*1.25);
    if(opacity!==priorOpacity){system.style.opacity=String(opacity);priorOpacity=opacity}
    const pose='translate3d('+(fitX-baseX)+'px,'+(fitY-baseY)+'px,0) scale('+zoomScale*journey+')';
    if(pose!==priorPose){system.style.transform=pose;priorPose=pose}
    const off=quiet?0:time;
    major.style.transform='translate(-50%,-50%) translate3d('+radius*(px*.074+.064*Math.sin(off*.12))+'px,'+radius*(py*.081+.069*Math.sin(off*.08))+'px,0) rotate('+(-4+px*6)+'deg)';
    minor.style.transform='translate(-50%,-50%) translate3d('+radius*(-px*.056-.079*Math.sin(off*.071))+'px,'+radius*(-py*.051+.094*Math.sin(off*.14))+'px,0) rotate(-18deg)';
    background(dt);drawPlanet(now);foreground(dt,strength,stage,now,visibleRadius);
    if(!quiet||ride||press?.eligible)wake();
  }
  function wake(){if(!frameID&&!document.hidden)frameID=requestAnimationFrame(tick)}
  const CHARGE_DELAY_MS=105, CHARGE_MS=600;
  function inputTime(e){
    const now=performance.now();
    // Ignore timestamps from a different clock origin.
    return Math.abs(e.timeStamp-now)<1000?e.timeStamp:now;
  }
  function beginCharge(x,y,kind,at){
    press={x,y,at,eligible:true,kind};
    const rect=shell.getBoundingClientRect();
    charge.style.left=(x-rect.x)+'px';charge.style.top=(y-rect.y)+'px';
    wake();
  }
  function releaseCharge(){
    if(!press?.eligible)return;
    if(press.primed)trigger('orbit-charge',false);
    charging=0;
    press.eligible=false;
    charge.style.opacity='0';meter.style.strokeDashoffset='1';
  }
  // The key/pointer can be released after the threshold but before the next
  // animation frame. Use the input timestamp rather than add another timer.
  function finishHold(e){
    if(!press?.eligible||inputTime(e)-press.at<CHARGE_DELAY_MS+CHARGE_MS)return false;
    charging=1;
    travel(idx+1,true);
    return true;
  }
  function resetView(){
    velocity=0;rollVelocity=0;roll=0;pitch=0;spin=0;zoomTarget=1;settleResolution();
    needPaint=true;wake();
  }
  function magnify(value){
    const next=clamp(value,.67,focused?2.2:small.matches?1.32:1.31);
    if(zoomTarget===next)return;
    if(!starting)start();
    zoomTarget=next;
    settleResolution();
    wake();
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
    if(!on&&$('view-controls').contains(document.activeElement))$('expand').focus({preventScroll:true});
    resize();
    needPaint=true;wake();
  }
  const fingers=new Map();
  let pinch=0,initial=0,previous=0,grabbed=false,wasPinch=false;
  // Ignore auto-spin and tap impulses. Sample the hand-driven turn and its
  // inertia on the existing frame loop, sending a final zero even if it sleeps.
  let handTurn=false,lastMotion=0,sentSpeed=0,sentZoom=1,sentFocus=false,stopTimer;
  // During a paused drag the frame loop sleeps between pointer events. Stop
  // the wind sound even if the finger stays down after motion has ceased.
  function checkPausedTurn(){
    stopTimer=null;
    if(!paused||!dragging||!sentSpeed)return;
    const now=performance.now();
    if(now-previous>90)reportMotion(now);
    else stopTimer=setTimeout(checkPausedTurn,100-(now-previous));
  }
  function reportMotion(now){
    if(!handTurn&&!sentSpeed&&sentZoom===zoomTarget&&sentFocus===focused)return;
    if(dragging&&now-previous>90)handTurn=false;
    let speed=handTurn?Math.min(1,Math.abs(velocity)*1.5+Math.abs(rollVelocity)*.45):0;
    if(speed<.025){handTurn=false;speed=0}
    const settled=Math.abs(zoom-zoomTarget)<.001;
    const level=settled?zoomTarget:zoom;
    const stopped=sentSpeed>0&&!speed;
    if(sentFocus===focused&&!stopped){
      if(now-lastMotion<50&&(!paused||dragging))return;
      const zoomChanged=settled?level!==sentZoom:Math.abs(level-sentZoom)>=.005;
      if(!zoomChanged&&Math.abs(speed-sentSpeed)<.025)return;
    }
    if(paused&&speed&&!stopTimer)stopTimer=setTimeout(checkPausedTurn,100);
    sentSpeed=speed;sentZoom=level;sentFocus=focused;lastMotion=now;
    trigger('orbit-motion',{speed,zoom:level,immersive:focused});
  }
  function distance(){
    const [a,b]=fingers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  target.addEventListener('pointerdown',e=>{
    if(e.button!==0||ride||fingers.size>=2||(press&&press.kind!=='planet'))return;
    const x=e.clientX,y=e.clientY;
    target.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x,y});
    if(fingers.size===1){
      previous=inputTime(e);grabbed=false;wasPinch=false;
      dragging=true;velocity=rollVelocity=0;
      beginCharge(x,y,'planet',previous);
      shell.classList.add('is-dragging');
    }else if(fingers.size===2){
      releaseCharge();velocity=rollVelocity=0;wasPinch=true;pinch=Math.max(1,distance());initial=zoomTarget;
    }
  });
  target.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId)||!press)return;
    const x=e.clientX,y=e.clientY,p=fingers.get(e.pointerId);
    // Measure the full displacement once the gesture leaves the tap dead zone.
    if(fingers.size===1&&!grabbed&&Math.hypot(x-press.x,y-press.y)<5)return;
    const dx=x-p.x,dy=y-p.y;
    p.x=x;p.y=y;
    if(fingers.size>1){magnify(initial*distance()/pinch);return}
    if(!grabbed){releaseCharge();grabbed=true}
    const now=inputTime(e),elapsed=clamp((now-previous)/1000,.001,.066);
    // Smooth over 25ms regardless of the device's event rate. Limiting the
    // result also preserves slow drags reported as occasional whole pixels.
    const blend=1-Math.exp(-40*elapsed);
    previous=now;
    const dragRadius=Math.max(1,visibleRadius||radius*zoom);
    const u=dx/dragRadius;
    const v=dy/dragRadius;
    const amount=-u*.226;
    const deflect=(gpuReady && glID===idx ? -.136 : -.26)*u-v*(gpuReady ? .24 : .62);
    pitch=clamp(pitch+v*.50,.07-worlds[idx].incline,.89-worlds[idx].incline);
    spin+=amount;
    roll+=deflect;
    velocity=clamp(mix(velocity,amount/elapsed,blend),-.68,.68);
    rollVelocity=clamp(mix(rollVelocity,deflect/elapsed,blend),-1.6,1.6);
    handTurn=true;
    if(paused)needPaint=true;
    wake();
  });
  function drop(e){
    if(!fingers.delete(e.pointerId))return;
    if(fingers.size){
      const point=fingers.values().next().value;
      if(press){press.x=point.x;press.y=point.y}
      grabbed=false;previous=inputTime(e);
      return;
    }
    const now=performance.now();
    if(paused||e.type!=='pointerup'||now-previous>90)velocity=rollVelocity=0;
    if(press&&!grabbed&&!wasPinch&&e.type==='pointerup'){
      if(finishHold(e))return;
      burst(e.clientX,e.clientY-shell.getBoundingClientRect().top,29,1.35);
      if(!paused){rollVelocity=.26;velocity=-.084}
      trigger('orbit-note',idx+1);
    }
    releaseCharge();press=null;dragging=false;
    if(paused||e.type!=='pointerup'||!grabbed){
      handTurn=false;
      reportMotion(now);
    }
    shell.classList.remove('is-dragging');
    if(e.pointerType==='touch')mx=my=0;
    settleResolution();
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>target.addEventListener(type,drop));
  target.addEventListener('contextmenu',e=>e.preventDefault());
  target.addEventListener('wheel',e=>{
    if(!e.deltaY||e.ctrlKey||e.metaKey||(!focused&&screenH>innerHeight+4))return;
    e.preventDefault();
    const factor=e.deltaMode===1?16:e.deltaMode===2?screenH:1;
    magnify(zoomTarget*Math.exp(-clamp(e.deltaY*factor,-130,130)*.0014));
  },{passive:false});
  window.addEventListener('pointermove',e=>{
    if(paused||(!dragging&&e.pointerType==='touch'))return;
    const y=e.clientY+window.scrollY;
    mx=clamp(2*e.clientX/screenW-1,-1,1);
    my=clamp(2*y/screenH-1,-1,1);
    trail(e.clientX,y);
  },{passive:true});
  document.addEventListener('pointerleave',()=>{mx=my=0});
  const warpButton=$('warp');
  warpButton.addEventListener('pointerdown',e=>{
    if(e.button||ride||dragging||press)return;
    warpButton.setPointerCapture(e.pointerId);
    const bounds=warpButton.getBoundingClientRect();
    beginCharge(e.clientX,e.clientY-45,'button',inputTime(e));
    press.pointerId=e.pointerId;
    press.bounds=bounds;
  });
  for(const type of ['pointermove','pointerup','pointercancel','lostpointercapture']){
    warpButton.addEventListener(type,e=>{
      if(press?.kind!=='button'||e.pointerId!==press.pointerId)return;
      // Explicit pointer capture also delivers releases outside the button.
      const {left,right,top,bottom}=press.bounds;
      const inside=e.clientX>=left&&e.clientX<=right&&e.clientY>=top&&e.clientY<=bottom;
      if(e.type==='pointermove'&&inside)return;
      if(e.type==='pointerup'&&inside)travel(idx+1,true);
      else cancelGesture();
    });
  }
  warpButton.addEventListener('click',e=>{if(!e.detail&&!ride)travel(idx+1,true)});
  $('zoom-in').addEventListener('click',()=>magnify(zoomTarget+.15));
  $('zoom-out').addEventListener('click',()=>magnify(zoomTarget-.15));
  $('reset').addEventListener('click',resetView);
  $('pause').addEventListener('click',()=>setPaused(!paused));
  $('expand').addEventListener('click',()=>immersive(!focused));
  $('home').addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    e.preventDefault();immersive(false);travel(0);
  });
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||e.target?.matches('input,textarea,[contenteditable]'))return;
    if(e.key==='Escape'){
      cancelGesture();immersive(false);resetView();return;
    }
    if(e.key==='Tab'&&press?.kind==='key')cancelGesture();
    if(dragging)return;
    if(e.target!==document.body&&!e.target.closest('#gesture,.picker,#view-controls,#expand'))return;
    if(e.code==='Space'&&!e.target.closest('button, a')){
      e.preventDefault();
      if(!e.repeat&&!ride&&!press)beginCharge(fitX,fitY-window.scrollY,'key',inputTime(e));
    }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();
      if(!e.repeat){
        const n=((ride?.to??idx)+(e.key==='ArrowLeft'?3:1))%4;
        travel(n);
        if(e.target.closest('.picker'))selectButtons[n].focus();
      }
    }else if(e.key==='+'||e.key==='=')magnify(zoomTarget+.15);
    else if(e.key==='-')magnify(zoomTarget-.15);
    else if(!e.repeat&&e.key==='0')resetView();
    else if(!e.repeat&&/^[1-4]$/.test(e.key))travel(Number(e.key)-1);
  });
  window.addEventListener('keyup',e=>{
    if(e.code==='Space'&&press?.kind==='key'&&!finishHold(e))cancelGesture();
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
      trigger('orbit-hover',i);
    }
    function dim(){
      if(hovered!==i)return;
      hovered=-1;hTarget=0;
      trigger('orbit-hover',-1);
    }
    a.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')light()});
    a.addEventListener('pointerleave',dim);
    a.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))light()});
    a.addEventListener('focusout',e=>{if(!a.contains(e.relatedTarget))dim()});
  });
  function cancelGesture(){
    releaseCharge();press=null;
    if(!dragging)return;
    velocity=rollVelocity=0;
    dragging=false;fingers.clear();
    shell.classList.remove('is-dragging');
  }
  function cancel(){
    cancelGesture();mx=my=0;
    velocity=rollVelocity=0;
    handTurn=false;reportMotion(performance.now());
    if(hovered!==-1){
      hovered=-1;hTarget=0;
      trigger('orbit-hover',-1);
    }
  }
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancel();cancelAnimationFrame(frameID);frameID=0}
    else{lastTime=nextTick=nextDraw=0;needPaint=true;wake()}
  });
  function setPaused(value){
    paused=value;
    $('pause').setAttribute('aria-pressed',String(paused));
    $('pause').title=paused?'Resume motion':'Pause motion';
    shell.classList.toggle('paused',paused);
    if(paused){
      trigger('orbit-cancel');
      cancel();clearStarlight();
      rockets.length=particles.length=lines.length=0;
      if(ride&&!ride.switched&&ride.to!==idx)commit(ride.to);
      ride=null;
      if(!starting)showPoster(idx,!reducedData);
    }else start();
    lastTime=nextTick=nextDraw=0;
    starsDirty=true;needPaint=true;wake();
  }
  mot.addEventListener('change',()=>setPaused(mot.matches));
  window.addEventListener('resize',resize);
  if(window.ResizeObserver)new ResizeObserver(resize).observe(shell);
  let starting=false;
  if(paused)setPaused(true);
  beginStarlight();
  showPoster(0);
  resize();
  // Launch asset requests concurrently. Give the browser a paint before GPU setup.
  if(!paused&&!reducedData){
    load(atlas(0),'high').catch(()=>{});
    load(beltURL).catch(()=>{});
  }
  function start(){
    if(starting)return;
    starting=true;
    initGL();
  }
  nextFrame().then(nextFrame).then(()=>{
    if(!paused&&!reducedData)start();
  });
  target.addEventListener('pointerdown',start,{once:true});

})();
