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

// Read a full RGB texel in one load. Reuse canvas storage on little-endian hosts.
const littleEndian=new Uint8Array(new Uint32Array([1]).buffer)[0]===1;
function packedPixels(data){
  if(littleEndian)return new Uint32Array(data.buffer,data.byteOffset,data.length/4);
  const pixels=new Uint32Array(data.length/4);
  const bytes=new DataView(data.buffer,data.byteOffset,data.byteLength);
  for(let i=0;i<pixels.length;i++)pixels[i]=bytes.getUint32(i*4,true);
  return pixels;
}

// The fallback disc is at most 600 pixels across. Keep a smaller mip chain
// for it and choose the footprint once, including the limb and the poles.
function surfaceLevels(image,limit){
  let {width,data}=image;
  const levels=[];
  while(true){
    if(width<=limit)levels.push({width,data:packedPixels(data)});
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
function ringProfile(belt){
  const w=belt.width,sum=new Uint32Array((w+1)*3);
  for(let i=0;i<w;i++)for(let c=0;c<3;c++)sum[i*3+c+3]=sum[i*3+c]+belt.data[i*4+c];
  return sum;
}
function ringSampler(sum,world,side,s){
  const w=sum.length/3-1;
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

function verticalCoord(v,width){
  return Math.max(0,Math.min(width/2-1.0001,v*(width/131070)-.5));
}

function build({key,world,atlas,belt,params,size,lowMemory,levels,profile}){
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
  if(ringed&&!profile)profile=ringProfile(belt);
  const ring=ringed?ringSampler(profile,world,size,s):null;
  if(!levels)levels=surfaceLevels(atlas,lowMemory?512:1024);
  const footprint=levels[0].width/(size*pi);
  // Store just the circular footprint. Keep output byte ranges per scanline
  // so a transfer buffer can be reused without shading the transparent corners.
  const rows=new Uint32Array(size*2),half=size/2;
  let count=0;
  for(let j=0;j<size;j++){
    const y=half-j-.5;
    const start=Math.ceil(half-Math.sqrt(half*half-y*y)-.5);
    rows[j*2]=(j*size+start)*4;
    rows[j*2+1]=((j+1)*size-start)*4;
    count+=size-2*start;
  }
  // Only the longitude scrolls. Pack each fixed lookup as mip index,
  // 9-bit row (at most 512 rows) and original 16-bit latitude.
  const u=new Uint16Array(count),vertical=new Uint32Array(count);
  // Base light + gain, then flare + coverage after tone mapping. The effect
  // channel holds ring transmittance or ocean specularity, never both.
  const light=new Uint8ClampedArray(count*4),overlay=new Uint8ClampedArray(count*4);
  const effect=new Uint8ClampedArray(world===1?0:count);
  let k=0;
  for(let j=0;j<size;j++)for(let i=(rows[j*2]>>2)-j*size,end=size-i;i<end;i++,k++){
    const x=(2*i+1)/size-1,y=1-(2*j+1)/size,rad=x*x+y*y;
    const n=k*4,z=Math.sqrt(1-rad),d=Math.sqrt(rad);
    const a=x*co+y*si,b=y*co-x*si;
    const sinLat=Math.max(-.99999,Math.min(.99999,b*c+s*z));
    const lon=Math.atan2(a,z*c-b*s);
    let lat=.5-Math.asin(sinLat)/pi;
    if(world===3)lat-=.047*Math.sin((lat-.5)*2*pi);
    u[k]=Math.round((.5+lon/(2*pi)+offset)*65536);
    const ty=Math.round(lat*65535);
    // Powers of two have squared midpoint thresholds spaced by a factor of four.
    const stretch2=Math.min(1-rad,1-sinLat*sinLat);
    let mip=0;
    for(let cutoff=.5*footprint*footprint;mip<levels.length-1&&stretch2<=cutoff;cutoff*=.25)mip++;
    const w=levels[mip].width;
    const iy=Math.floor(verticalCoord(ty,w));
    vertical[k]=(mip<<25)|(iy<<16)|ty;
    const ndl=dx*x+dy*y+dz*z;
    const sha=smooth(-.17,.29,ndl);
    const fall=(x*sunX+y*sunY)/Math.max(.0001,d);
    const back=clamp(-fall),bounce=back*back*back*smooth(0,.38,d);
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
    const rim4=(1-z)**4;
    const rim=rim4*rim4*rim4*(.105+facing*.68);
    const rimTint=(.035+.18*bounce)*rim4;
    const r=Math.sqrt((x-.999*sunX)**2+(y-.999*sunY)**2);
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
  return {key,world,levels,profile,size,u,vertical,light,overlay,effect,rows};
}

function channel(a,b,c,d,x,y){
  const top=a+(b-a)*x;
  const bottom=c+(d-c)*x;
  return top+(bottom-top)*y;
}
function tone(value){
  const high=value-183.6;
  return high>0?183.6+71.4*high/(71.4+high):value;
}
function render(sphere,angle,id,reuse){
  const {world,levels,size,u,vertical,light,overlay,effect,rows}=sphere;
  const result=reuse||new Uint8ClampedArray(size*size*4);
  const scroll=Math.round(angle*65536),ringed=world===0||world===3;
  let k=0;
  for(let j=0;j<rows.length;j+=2)for(let out=rows[j];out<rows[j+1];out+=4,k++){
    const n=k*4;
    if(!overlay[n+3])continue;
    const lookup=vertical[k];
    const {width:w,data:p}=levels[lookup>>>25];
    // Fixed-point half-texel offset preserves the interpolation across the seam.
    const x=((u[k]+scroll)&65535)*w-32768;
    const xi=x>>16,yi=(lookup>>>16)&511,fx=(x&65535)/65536;
    const ty=lookup&65535;
    const fy=verticalCoord(ty,w)-yi;
    const a=yi*w+(xi&(w-1)),b=yi*w+((xi+1)&(w-1));
    const tl=p[a],tr=p[b],bl=p[a+w],br=p[b+w];
    let r=channel(tl&255,tr&255,bl&255,br&255,fx,fy);
    let g=channel((tl>>8)&255,(tr>>8)&255,(bl>>8)&255,(br>>8)&255,fx,fy);
    let blue=channel((tl>>16)&255,(tr>>16)&255,(bl>>16)&255,(br>>16)&255,fx,fy);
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
      const polarDistance=Math.min(ty,65535-ty);
      if(polarDistance<.035*65535){
        const polar=smooth(.008,.035,polarDistance/65535);
        r=220+(r-220)*polar;g=249+(g-249)*polar;blue=245+(blue-245)*polar;
      }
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
    result[out]=tone(redLight+r*gain)*transmission+overlay[n];
    result[out+1]=tone(greenLight+g*gain)*transmission+overlay[n+1];
    result[out+2]=tone(blueLight+blue*gain)*transmission+overlay[n+2];
    result[out+3]=overlay[n+3];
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
            // Zoom and resize invalidate the projection, not its mip chain.
            const source=active?.world===data.world?active:previous;
            if(!source||source.world!==data.world||!data.params||!data.size){
              self.postMessage({id:data.id,miss:true});
              return;
            }
            data.levels=source.levels;
            data.profile=source.profile;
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
