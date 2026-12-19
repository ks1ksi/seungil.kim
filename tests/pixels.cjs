const assert = require('node:assert/strict'),
  pw = require('playwright-core')
const pass = require('esbuild').buildSync({
  stdin: {
    contents: `import {paintCat, stride} from './src/cheese.mjs'
const c=document.querySelector('canvas').getContext('2d',{willReadFrequently:true})
window.renderFrames=()=>{
 const failures=[], feet=[], contacts=[], stray=[], top=[], weak=[]
 let total=0
 const check=(f,t,pose,velocity,landed,scarf,distance,takeoff=null,happy=false)=>{
  c.clearRect(0,0,96,64)
  const baseX=51,baseY=54
  paintCat(c,baseX,baseY,t,pose,velocity,landed,scarf,happy,distance,takeoff)
  total++
  const data=c.getImageData(0,0,96,64).data
  let left=96,right=0,bottom=0,hi=64
  const clusters=[],visited=new Set()
  function inside(i){return i>=0&&i<6144&&data[4*i+3]>0}
  for(let i=0;i<6144;i++) {
   if(!inside(i))continue
   const x=i%96,y=(i/96)|0
   left=Math.min(left,x);right=Math.max(right,x);hi=Math.min(hi,y);bottom=Math.max(bottom,y)
   if (visited.has(i))continue
   const q=[i];let len=0
   while(q.length){
    const a=q.pop()
    if(!inside(a)||visited.has(a))continue
    visited.add(a);len++
    q.push(a-97,a-96,a-95,a+1,a-1,a+95,a+96,a+97)
   }
   clusters.push({len,x:x-baseX,y:y-baseY})
  }
  clusters.sort((a,b)=>b.len-a.len)
  if (clusters.length>1)stray.push([pose,f,scarf,clusters.slice(1,3)])
  const min=pose==='rest'?5:0
  if (!clusters.length || left===0||right===95||hi===0||bottom>baseY-1+min)failures.push([pose,f,{left,right,hi,bottom:bottom-baseY}])
  if (pose==='run'){
   const {near,back}=stride(distance,false,0,landed)
   if(!landed&&!scarf)top.push(hi)
   let on=0
   for(const [fx,fy,bx,by] of [near,back])for(const [x,h] of [[fx,fy],[bx,by]]){
     if(h!==0) continue
     on++
     const edge=baseX+x+96*(baseY-1)
     if(!inside(edge))contacts.push([f,x,h,scarf,landed,bottom-baseY])
     if(!inside(edge-96))weak.push([f,x,h,scarf,landed,bottom-baseY])
   }
   if(!on&&!scarf&&!landed)feet.push(f)
  }
 }
 for(let i=0;i<2;i++) {
  for(let j=0;j<36;j++){
   check(j,j/107,'run',0,0,!!i,j)
   for (const start of [-246,-324,-218]) {
     const takeoff={phase:j,start,ground:start!==-218,vy:start===-218?-60+5*j:0}
     for(let tick=0;tick<=8;tick++)check(j,j/107+tick/120,'jump',start+tick*555/120,0,!!i,j,takeoff)
   }
   for(let k=0;k<=10;k++)check(j,j/156,'run',0,0.092-k*0.008333,!!i,j)
  }
  for(let j=0;j<120;j++)check(j,j/120,'jump',-246+j*555/120,0,!!i,j)
  for(let j=0;j<120;j++){
   check(j,j*0.1,'sit',0,0,!!i,0)
   check(j,j*0.1,'rest',0,0,!!i,0)
   check(j,j*0.1,'sit',0,0,!!i,0,null,true)
   check(j,j*0.1,'rest',0,0,!!i,0,null,true)
  }
 }
 return {total,failures,stray,feet,top,contacts,weak}
}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
})
;(async () => {
  const b = await pw.chromium.launch({ executablePath: pw.chromium.executablePath() })
  try {
    const p = await b.newPage()
    await p.setContent('<canvas width="96" height="64"></canvas>')
    await p.addScriptTag({ content: pass.outputFiles[0].text })
    const r = await p.evaluate(() => window.renderFrames())
    for (const key of ['failures', 'stray', 'feet', 'contacts', 'weak']) {
      assert.equal(r[key].length, 0, key + ' ' + JSON.stringify(r[key].slice(0, 5)))
    }
    for (let i = 0; i < r.top.length; i++) assert.ok(Math.abs(r.top[i] - r.top[(i + 1) % 36]) <= 1)
    console.log(r.total, 'sprite states checked in Chromium, including takeoff blends and both scarves.')
  } finally {
    await b.close()
  }
})()
