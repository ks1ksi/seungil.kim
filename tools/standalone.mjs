// Build a single portable document. No node_modules or runtime server required.
import {readFileSync,writeFileSync} from 'node:fs';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const read=path=>readFileSync(path,'utf8');
const uri=(path,type)=>'data:'+type+';base64,'+readFileSync(path).toString('base64');
const svg=uri('dist/mark.svg','image/svg+xml');
const css=read('source/style.css');
const fonts=css.split('\n').filter(x=>x.startsWith('@font-face')).join('\n')
  .replace(/url\((fonts\/[^)]+)\)/g,(_,name)=>'url('+uri('dist/'+name,'font/woff')+')');
const rules=css.replace(/^@font-face.*\n/gm,'')
  .replace('url(assets/hd/deep-sky.webp)','var(--sky-hd,none)')
  .replace('url(@preview(sky))','var(--sky-preview,none)')
  .replace('url(assets/hd/satellite.webp)','var(--satellite,none)');
const assets=new Map();
const put=(key,path='dist/'+key,type='image/webp')=>assets.set(key,uri(path,type));
const planets=['caelum','ember','pelagos','vesper'];
for(const world of ['sky',...planets])put('preview/'+world+'.webp','source/preview/'+world+'.webp');
for(const world of planets)put('assets/hd/'+world+'-thumb.webp');
for(const key of ['hd/satellite','rings','hd/caelum','hd/caelum-cover','hd/deep-sky'])put('assets/'+key+'.webp');
for(const name of planets.slice(1))for(const suffix of ['','-cover'])put('assets/hd/'+name+suffix+'.webp');
put('assets/orbit.jpg','dist/assets/orbit.jpg','image/jpeg');
let html=read('source/index.html')
  .replace('<meta charset="utf-8">',`<meta charset="utf-8">
  <!--
    seungil.kim · standalone edition

    Open this file directly in a modern browser. No build or server is required.
    The editable HTML, styles, renderer and controls precede ORBIT_ASSETS_BEGIN.
    Search for id="links" to edit destinations, SWITCH_MS for planet transitions,
    GATHER_MS for the first animation, and id="orbit-shader" for the surface shader.
    The final section holds the original embedded images, fonts and font licenses.
  -->`)
  .replace('href="./" id="home"','href="#shell" id="home"')
  .replace('content="assets/orbit.jpg"','content="" id="share-preview"')
  .replaceAll('="mark.svg"','="'+svg+'"')
  .replace(/^  <link rel="preload".*\n/gm,'')
  .replace(/^  <script defer src=".*\n/gm,'')
  .replace(/src="@preview\((\w+)\)"/g,'data-asset="preview/$1.webp"')
  .replace(/src="(assets\/hd\/[a-z]+-thumb\.webp)"/g,'data-asset="$1"')
  .replace('<!-- STYLE -->',()=>'<style id="orbit-styles">\n'+rules+'</style>');
const js=read('dist/scene.js')
  .replace('image.src=url;','image.src=embeddedImage(url);')
  .replace("worker=new Worker('software.js');",`const source=$('orbit-worker').textContent;
        const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}`)
  .replace(/fetch\('planet\.frag'\)\.then\(.*\),/,"$('orbit-shader').textContent,");
const code=`'use strict';
function embeddedImage(path){
  const node=document.getElementById('asset:'+path);
  if(!node)throw new Error('Missing embedded resource '+path);
  return node.textContent.trim();
}

document.addEventListener('DOMContentLoaded',()=>{
  const root=document.documentElement;
  const background=(name,path)=>root.style.setProperty(name,'url("'+embeddedImage(path)+'")');
  background('--sky-preview','preview/sky.webp');
  for(const image of document.querySelectorAll('img[data-asset]')){
    image.src=embeddedImage(image.dataset.asset);
  }
  background('--satellite','assets/hd/satellite.webp');
  background('--sky-hd','assets/hd/deep-sky.webp');
  document.getElementById('share-preview').content=embeddedImage('assets/orbit.jpg');

  // Planet renderer, gestures and navigation
${js}

  // Clock, clipboard and sound
${read('dist/interface.js')}
},{once:true});
`;
new Script(code);
assert(!code.includes('fetch('));
assert(!code.includes("new Worker('software.js')"));
const sections=[
  '<script id="orbit-shader" type="x-shader/x-fragment">\n'+read('dist/planet.frag')+'</script>',
  '<script id="orbit-worker" type="text/plain">\n'+read('dist/software.js')+'</script>',
  '<script id="orbit-app">\n'+code+'</script>',
  '<!-- ORBIT_ASSETS_BEGIN -->',
  '<style id="orbit-fonts">\n'+fonts+'\n</style>',
  ...[...assets].map(([key,value])=>'<script type="text/plain" id="asset:'+key+'">\n'+value+'\n</script>'),
  ...['mono','sans'].map(name=>'<script type="text/plain" id="license-dm-'+name+'">\n'+read('dist/fonts/dm-'+name+'-license.txt')+'\n</script>'),
  '<!-- ORBIT_ASSETS_END -->',
];
html=html.replace('</body>',()=>sections.join('\n\n')+'\n</body>');
assert(!html.includes('@preview('));
assert.equal((html.match(/data-asset="/g)||[]).length,8);
assert.equal(assets.size,21);
assert.equal((html.match(/<script /g)||[]).length,(html.match(/<\/script>/g)||[]).length);
const dest=process.argv[2]??'seungil-kim.html';
writeFileSync(dest,html);
console.log(dest,Buffer.byteLength(html),'bytes;',assets.size,'embedded images');
