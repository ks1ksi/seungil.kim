// Render the social card with the site's exact fonts and imagery, without a web server.
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require('playwright-core');
const dist=new URL('../dist/',import.meta.url);
const uri=(file,type='image/webp')=>'data:'+type+';base64,'+readFileSync(new URL(file,dist)).toString('base64');
const font=file=>uri('fonts/'+file+'.woff','font/woff');
const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
  await page.setContent(`<!doctype html>
    <style>
      @font-face{font-family:DM;src:url(${font('DMSans_400Regular')})}
      @font-face{font-family:DM;src:url(${font('DMSans_700Bold')});font-weight:700}
      @font-face{font-family:Mono;src:url(${font('DMMono_400Regular')})}
      body{margin:0;background:#04070e;color:#fafbff;font-family:DM}
      body>img,header,main{position:absolute}
      .sky{inset:0;width:100%;height:100%;object-fit:cover;opacity:.9}
      .moon{width:46px;left:580px;top:104px}
      .planet{width:1030px;left:356px;top:-5px}
      header{display:flex;align-items:center;gap:10px;left:75px;top:57px;font-weight:700;font-size:25px;letter-spacing:-.05em}
      main{left:78px;top:240px}
      h1{margin:0 0 18px -.047em;font-size:90px;font-weight:400;letter-spacing:-.051em;line-height:1.05;-webkit-text-stroke:.009em}
      h1 span{color:#94c5ff}
      p{margin:0;color:#bad9fe;font:21px Mono;letter-spacing:.13em;display:flex;align-items:center;gap:16px}
      p::before{content:"";width:42px;height:1px;background:currentColor}
    </style>
    <img class="sky" src="${uri('assets/hd/deep-sky.webp')}">
    <img class="moon" src="${uri('assets/hd/satellite.webp')}">
    <img class="planet" src="${uri('assets/hd/caelum-cover.webp')}">
    <header><img width="46" src="${uri('mark.svg','image/svg+xml')}">seungil.kim</header>
    <main><h1>Seungil Kim<span>.</span></h1><p>SOFTWARE ENGINEER</p></main>`);
  await page.evaluate(async()=>{
    await Promise.all([...document.images].map(img=>img.decode()));
    await document.fonts.ready;
    if([...document.fonts].some(font=>font.status!=='loaded'))throw Error('Card font unavailable');
  });
  const jpeg=await page.screenshot({type:'jpeg',quality:91});
  writeFileSync(new URL('assets/orbit.jpg',dist),jpeg);
}finally{
  await browser.close();
}
