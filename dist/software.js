/*
 * Worker fallback for browsers without WebGL. The poster supplies the outer
 * atmosphere and rings. Inside the disc, cache the projection and lighting,
 * never the poster's original surface, so markings move with the longitude.
 */
'use strict';
const clamp=x=>Math.max(0,Math.min(1,x));
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
const rgb=[
  [[.22,.53,1],[.81,.94,1],[.68,.82,1]],
  [[.98,.29,.075],[1,.85,.62],[1,.69,.48]],
  [[.08,.62,.84],[.82,.98,1],[.42,.91,1]],
  [[.58,.29,.94],[1,.86,.94],[.91,.62,1]]
];

// The fallback disc is at most 664 pixels across. Keep a smaller mip chain
// for it and choose the footprint once, including the limb and the poles.
function surfaceLevels(image,limit){
  let {width,data}=image;
  const levels=[];
  while(true){
    if(width<=limit)levels.push({width,data});
    if(width<=64)break;
    // The baked maps are power-of-two, 2:1 RGBA images.
    const next=new Uint8Array(data.length/4),stride=width*4;
    for(let y=0,k=0;y<width/4;y++)for(let x=0;x<width/2;x++){
      const n=2*y*stride+8*x;
      for(let c=n;c<n+3;c++)next[k++]=(data[c]+data[c+4]+data[c+stride]+data[c+stride+4]+2)>>2;
      k++;
    }
    width>>=1;data=next;
  }
  return levels;
}

// Integrals over the ring texture make a projected pixel a filtered interval
// instead of a single sample. This also filters the shadows cast by the rings.
function ringSampler(belt,world,side,s){
  const w=belt.width,sum=new Uint32Array((w+1)*3);
  for(let i=0;i<w;i++)for(let c=0;c<3;c++)sum[i*3+c+3]=sum[i*3+c]+belt.data[i*4+c];
  const half=Math.max(.5,.625*w/(side*s)*(world===3?1.2:1));
  const sample=[0,0,0];
  return r=>{
    if(world===3)r=1.82+(r-1.82)*1.2;
    if(r<1.09||r>2.45)return sample.fill(0);
    const mid=(r-1)*.625*w;
    const a=Math.max(0,Math.floor(mid-half)),b=Math.min(w,Math.ceil(mid+half));
    for(let c=0;c<3;c++)sample[c]=(sum[b*3+c]-sum[a*3+c])/((b-a)*255);
    sample[0]*=smooth(1.09,1.18,r)*(1-smooth(2.26,2.45,r));
    return sample;
  };
}

function build({key,world,atlas,belt,params,size,lowMemory}){
  const ringed=world===0||world===3;
  const {sun,incline,roll}=params,pi=Math.PI;
  const si=Math.sin(roll),co=Math.cos(roll),c=Math.cos(incline),s=Math.sin(incline);
  const sunX=-Math.cos(sun),sunY=Math.sin(sun),sunZ=world===2?.04:-.15;
  const norm=1/Math.sqrt(1+sunZ*sunZ);
  const dx=sunX*norm,dy=sunY*norm,dz=sunZ*norm;
  const axisRay=(-si*dx+co*dy)*c+s*dz;
  const halfLength=1/Math.hypot(dx,dy,dz+1);
  const [air,white,tint]=rgb[world];
  const skyLight=[.005,.010,.020];
  const dustDark=world===3?[.67,.43,.53]:[.40,.53,.74];
  const dustBright=world===3?[1,.84,.62]:[.85,.90,1];
  const offset=[-.054,0,.135,.077][world];
  const ring=ringed?ringSampler(belt,world,size,s):null;
  const levels=surfaceLevels(atlas,lowMemory?512:1024);
  const footprint=levels[0].width/(size*pi);
  const count=size*size;
  const u=new Uint16Array(count),v=new Uint16Array(count),lod=new Uint8Array(count);
  // Base light + gain, then flare + coverage after tone mapping. The effect
  // channel holds ring transmittance or ocean specularity, never both.
  const light=new Uint8ClampedArray(count*4),overlay=new Uint8ClampedArray(count*4);
  const effect=new Uint8ClampedArray(count);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=(2*i+1)/size-1,y=1-(2*j+1)/size,rad=x*x+y*y;
    if(rad>=1)continue;
    const k=j*size+i,n=k*4,z=Math.sqrt(1-rad),d=Math.sqrt(rad);
    const a=x*co+y*si,b=y*co-x*si;
    const sinLat=Math.max(-.99999,Math.min(.99999,b*c+s*z));
    const lon=Math.atan2(a,z*c-b*s);
    let lat=.5-Math.asin(sinLat)/pi;
    if(world===3)lat-=.047*Math.sin((lat-.5)*2*pi);
    u[k]=Math.round((.5+lon/(2*pi)+offset)*65536);
    v[k]=Math.round(lat*65535);
    const stretch=Math.min(z,Math.sqrt(1-sinLat*sinLat));
    lod[k]=Math.min(levels.length-1,Math.max(0,Math.round(Math.log2(footprint/stretch))));
    const ndl=dx*x+dy*y+dz*z;
    const sha=smooth(-.17,.29,ndl);
    const fall=(x*sunX+y*sunY)/Math.max(.0001,d);
    const bounce=Math.pow(clamp(-fall),3)*smooth(0,.38,d);
    const ambient=.051+.052*bounce+.016*sha;
    const airLight=Math.pow(clamp(ndl+.12),.76);
    const depth=clamp(Math.pow(1-z,2.6)*(.85*airLight+.09*sha));
    let shadow=1,opacity=0,ringLum=0,ringTint=0,hue=0;
    if(ringed){
      const t=-(b*c+z*s)*Math.sign(axisRay)/Math.max(.012,Math.abs(axisRay));
      if(t>0){
        const hit=Math.sqrt(1+2*t*ndl+t*t);
        shadow-=.68*ring(hit)[0]*smooth(0,.05,t)*smooth(.025,.2,Math.abs(axisRay));
      }
      const h=-b*c/s;
      if(h>z){
        const rr=Math.sqrt(rad+h*h);
        const material=ring(rr);
        const ray=Math.max(0,-(x*dx+y*dy+h*dz));
        const penumbra=smooth(.91,1.06,Math.sqrt(Math.max(0,rr*rr-ray*ray)));
        const side=clamp((x*sunX+y*sunY)/rr*.6+.5);
        opacity=Math.pow(material[0],.92)*(.80+.17*penumbra);
        ringLum=(.28+.57*material[1])*(.23+.91*penumbra)*(.55+.58*side);
        ringTint=.028+side*.039;hue=material[2];
      }
      effect[k]=255*(1-opacity);
    }else if(world===2){
      effect[k]=255*.41*Math.pow(Math.max(0,(ndl+z)*halfLength),39);
    }
    const gain=((world===2?.90:1.01)*Math.pow(Math.max(0,ndl),.72)+.084*sha)*shadow;
    const haze=(.23*Math.pow(1-z,1.1)*airLight+.044*sha)*shadow;
    const facing=Math.pow(clamp(.47+.53*fall),2.7);
    const rim=Math.pow(1-z,12)*(.105+facing*.68);
    const rimTint=(.035+.18*bounce)*Math.pow(1-z,4);
    const r=Math.hypot(x-.999*sunX,y-.999*sunY);
    const flare=1.08*Math.exp(-16*r)+.46*Math.exp(-5.6*r)+.075*Math.exp(-1.99*r);
    const flareCore=1.7*Math.exp(-r*59);
    const distY=(y-sunY)**2,distX=Math.abs(x-sunX);
    const streak=distY<.001?Math.exp(-distY*698*698-distX*7)*.36+
      Math.exp(-distY*132*132-distX*6)*.22:0;
    for(let ch=0;ch<3;ch++){
      const night=tint[ch]*.24*ambient+skyLight[ch];
      const base=(night+air[ch]*haze)*(1-depth)+white[ch]*depth+tint[ch]*rimTint;
      const sparkle=white[ch]*flareCore+(air[ch]*.88+white[ch]*.30)*flare+tint[ch]*streak;
      const dust=(dustDark[ch]+(dustBright[ch]-dustDark[ch])*hue)*ringLum+tint[ch]*ringTint;
      light[n+ch]=255*base;
      overlay[n+ch]=255*(white[ch]*rim*(1-opacity)+dust*opacity+sparkle*(world===2?.57:.79));
    }
    light[n+3]=200*(gain+.76*ambient)*(1-depth);
    overlay[n+3]=255*smooth(0,4/size,1-d);
  }
  return {key,world,levels,size,u,v,lod,light,overlay,effect};
}

function channel(p,a,b,stride,x,y){
  const top=p[a]+(p[b]-p[a])*x;
  const bottom=p[a+stride]+(p[b+stride]-p[a+stride])*x;
  return top+(bottom-top)*y;
}
function tone(value){
  const high=value-183.6;
  return high>0?183.6+71.4*high/(71.4+high):value;
}
function render(sphere,angle,id,reuse){
  const {world,levels,size,u,v,lod,light,overlay,effect}=sphere;
  const result=reuse||new Uint8ClampedArray(size*size*4);
  const scroll=Math.round(angle*65536),ringed=world===0||world===3;
  for(let k=0,n=0;k<u.length;k++,n+=4){
    if(!overlay[n+3])continue;
    const {width:w,data:p}=levels[lod[k]];
    const x=((u[k]+scroll)&65535)*(w/65536)-.5;
    const y=Math.max(0,Math.min(w/2-1.0001,v[k]*(w/131070)-.5));
    const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi;
    const a=(yi*w+(xi&(w-1)))*4,b=(yi*w+((xi+1)&(w-1)))*4;
    let r=channel(p,a,b,w*4,fx,fy);
    let g=channel(p,a+1,b+1,w*4,fx,fy);
    let blue=channel(p,a+2,b+2,w*4,fx,fy);
    const gain=light[n+3]/200;
    let redLight=light[n],greenLight=light[n+1],blueLight=light[n+2];
    if(world===0){
      r=Math.max(0,(r-127.5)*1.12+127.5)*.94;
      g=Math.max(0,(g-127.5)*1.12+127.5)*1.02;
      blue=Math.max(0,(blue-127.5)*1.12+127.5)*1.04;
    }else if(world===3){
      const pearl=smooth(.83*255,.98*255,r);
      r*=.88+.15*pearl;g*=.88+.16*pearl;blue*=1.04-.15*pearl;
    }else if(world===2){
      const polar=smooth(.008,.035,Math.min(v[k],65535-v[k])/65535);
      r=220+(r-220)*polar;g=249+(g-249)*polar;blue=245+(blue-245)*polar;
      const water=smooth(.03,.18,(g-r)/255)*smooth(-.12,.06,(blue-g)/255);
      const specular=water*effect[k];
      redLight+=.82*specular;greenLight+=.98*specular;blueLight+=specular;
    }else{
      const heat=clamp((.36-r/255)*6.2),core=smooth(.72,1,heat);
      redLight=.94*redLight+255*(.64*heat*heat+.44*core);
      greenLight=.89*greenLight+255*(.078*heat*heat+.42*core);
      blueLight=.88*blueLight+255*(.012*heat*heat+.086*core);
      r*=.94;g*=.89;blue*=.88;
    }
    const transmission=ringed?effect[k]/255:1;
    result[n]=tone(redLight+r*gain)*transmission+overlay[n];
    result[n+1]=tone(greenLight+g*gain)*transmission+overlay[n+1];
    result[n+2]=tone(blueLight+blue*gain)*transmission+overlay[n+2];
    result[n+3]=overlay[n+3];
  }
  self.postMessage({id,result},[result.buffer]);
}
function read(image,limit=image.width){
  const width=Math.min(limit,image.width),height=image.height*width/image.width;
  const canvas=new OffscreenCanvas(width,height);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.imageSmoothingQuality='medium';
  ctx.drawImage(image,0,0,width,height);
  return ctx.getImageData(0,0,width,height);
}
let active=null,previous=null,activeId=0;
self.onmessage=({data})=>{
  try{
    if(data.key){
      if(active?.key!==data.key){
        if(previous?.key===data.key){
          [active,previous]=[previous,active];
        }else{
          if(data.probe){
            self.postMessage({id:data.id,miss:true});
            return;
          }
          previous=data.lowMemory?null:active;
          active=null;
          if(data.assets){
            data.atlas=read(data.assets[0],data.lowMemory?512:1024);
            if(data.world===0||data.world===3)data.belt=read(data.assets[data.assets.length-1]);
          }
          active=build(data);
        }
      }
      if(data.lowMemory)previous=null;
      activeId=data.id;
    }
    if(active&&activeId===data.id)render(active,data.angle,data.id,data.reuse);
  }catch{
    active=previous=null;
    self.postMessage({id:data.id,failed:true});
  }finally{
    if(data.assets)data.assets.forEach(image=>image.close());
  }
};
