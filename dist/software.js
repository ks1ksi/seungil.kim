/*
 * A lookup-table sphere renderer for browsers without WebGL.
 * A camera fixed to the gas giant's axis lets us cache the inverse projection,
 * light transport and ring occlusion. Only the longitude changes per frame.
 */
'use strict';
let pixels, mapUV, gain, base, glint, side, material, atlasWidth;
const clamp=x=>Math.max(0,Math.min(1,x));
function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
function magma(x){return Math.pow(clamp((.315-x/255)*9),3)*91.8}
function build({world,atlas,background,belt,params,size}){
  material=world;side=size;
  const mask=world===0||world===3;
  const {sun,incline,roll}=params,pi=Math.PI;
  const si=Math.sin(roll),co=Math.cos(roll),c=Math.cos(incline),s=Math.sin(incline);
  const sunX=-Math.cos(sun),sunY=Math.sin(sun),sunZ=world===2?-.086:-.26;
  const norm=1/Math.sqrt(1+sunZ*sunZ);
  const dx=sunX*norm,dy=sunY*norm,dz=sunZ*norm;
  const ay=co*c,ax=-si*c,axisRay=ax*dx+ay*dy+s*dz;
  const halfLength=1/Math.hypot(dx,dy,dz+1);
  atlasWidth=atlas.width;
  pixels=atlas.data;
  mapUV=new Int32Array(side*side).fill(-1);
  gain=new Float32Array(side*side);
  glint=new Float32Array(side*side);
  base=new Float32Array(side*side*4);
  function density(r){
    if(r<1.07||r>2.47)return 0;
    const f=(r-1)*.625*belt.width-.5;
    const q=Math.floor(f),t=f-q;
    return (belt.data[q*4]*(1-t)+belt.data[q*4+4]*t)/255;
  }
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const x=(2*i+1)/side-1,y=1-(2*j+1)/side,rad=x*x+y*y;
    if(rad>.999)continue;
    const k=j*side+i,n=k*4,z=Math.sqrt(1-rad);
    const a=x*co+y*si,b=y*co-x*si;
    const lat=Math.asin(Math.max(-.99999,Math.min(.99999,b*c+s*z)));
    const lon=Math.atan2(a,z*c-b*s);
    const u=(.5+lon/(2*pi))*atlasWidth;
    const v=Math.floor((.5-lat/pi)*atlas.height);
    const address=v*atlasWidth+(Math.floor(u)&(atlasWidth-1));
    mapUV[k]=address;
    const ndl=dx*x+dy*y+dz*z;
    const sha=smooth(-.17,.29,ndl);
    const haze=clamp(Math.pow(1-z,2.6)*(.99*Math.pow(clamp(ndl+.12),.76)+.12*sha));
    const night=.023+.066*Math.pow(clamp(-(x*sunX+y*sunY)/Math.sqrt(rad)),3)+.014*sha;
    let visibility=1,shadow=1;
    if(mask){
      const dist=-(b*c+z*s)/Math.max(.012,axisRay);
      if(dist>0){
        const hit=Math.sqrt(rad+z*z+2*dist*ndl+dist*dist);
        shadow-=.72*density(hit)*smooth(0,.05,dist)*smooth(.06,.32,axisRay);
      }
      if(-b*c/s>z){
        const rr=Math.sqrt(a*a+b*b/(s*s));
        visibility-=Math.pow(density(rr),.81);
      }
    }
    const scale=(1-haze)*visibility;
    const coeff=scale*((1.07*Math.pow(Math.max(0,ndl),.72)+.091*sha)*shadow+night*.76);
    gain[k]=coeff;
    glint[k]=world===2?.64*Math.pow(Math.max(0,(ndl+z)*halfLength),24):0;
    const pos=address*4;
    for(let ch=0;ch<3;ch++){
      const ex=world===1?magma(pixels[pos])*[1,.102,.018][ch]:0;
      base[n+ch]=background.data[n+ch]-pixels[pos+ch]*coeff-ex+pixels[pos]*glint[k]*[.84,.99,1][ch];
    }
    base[n+3]=Math.round(255*smooth(.985,.96,rad));
  }
}
function render(angle,id,reuse){
  const result=reuse||new Uint8ClampedArray(side*side*4);
  const offset=angle*atlasWidth,scrolled=Math.floor(offset),weight=offset-scrolled;
  const mask=atlasWidth-1;
  for(let k=0,n=0;k<mapUV.length;k++,n+=4){
    const uv=mapUV[k];
    if(uv<0)continue;
    const row=uv&~mask;
    const a=(row+((uv+scrolled)&mask))*4,b=(row+((uv+scrolled+1)&mask))*4;
    const r=pixels[a]*(1-weight)+pixels[b]*weight;
    const g=pixels[a+1]*(1-weight)+pixels[b+1]*weight;
    const bl=pixels[a+2]*(1-weight)+pixels[b+2]*weight;
    const m=material===1?magma(r):0,l=r*glint[k];
    const intensity=gain[k];
    result[n]=base[n]+r*intensity+m-l*.84;
    result[n+1]=base[n+1]+g*intensity+m*.102-l*.99;
    result[n+2]=base[n+2]+bl*intensity+m*.018-l;
    result[n+3]=base[n+3];
  }
  self.postMessage({id,result},[result.buffer]);
}
// Cache only the last sphere in addition to the active one.
let activeKey='', previous=null, activeId=0;
function read(image,size,portion){
  const width=size||image.width,height=size||image.height;
  const canvas=new OffscreenCanvas(width,height);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(size){
    const side=image.width*portion;
    ctx.drawImage(image,(image.width-side)*.5,(image.height-side)*.5,side,side,0,0,width,height);
  }else ctx.drawImage(image,0,0);
  return ctx.getImageData(0,0,width,height);
}
function select(req){
  if(activeKey===req.key)return;
  const cached=previous;
  previous=activeKey?{activeKey,pixels,mapUV,gain,base,glint,side,material,atlasWidth}:null;
  if(cached?.activeKey===req.key){
    ({activeKey,pixels,mapUV,gain,base,glint,side,material,atlasWidth}=cached);
    return;
  }
  if(req.assets){
    const [atlas,ref,ring]=req.assets;
    req.atlas=read(atlas);
    req.background=read(ref,req.size,req.world===0||req.world===3 ? .4 : .625);
    req.belt=read(ring);
  }
  build(req);
  activeKey=req.key;
}
self.onmessage=({data})=>{
  try{
    if(data.key){
      select(data);
      activeId=data.id;
    }
    if(activeId===data.id)render(data.angle,data.id,data.reuse);
  }catch{
    activeKey='';previous=null;
    self.postMessage({id:data.id,failed:true});
  }finally{
    if(data.assets)data.assets.forEach(image=>image.close());
  }
};
