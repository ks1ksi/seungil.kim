import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';
import {Script} from 'node:vm';
import {render,scripts} from './document.mjs';
const text=n=>readFileSync('dist/'+n,'utf8');
const html=text('index.html');
assert(html===render(),'Generated dist/index.html is out of date. Run node tools/page.mjs');
assert(html.includes('property="og:image" content="https://seungil.kim/assets/orbit.jpg"'));
const style=html.match(/<style>([\s\S]+?)<\/style>/)[1];
assert(html.includes('<p><span></span>Software Engineer</p>'));
assert(!/backend engineer/i.test(html));
assert.equal((html.match(/src="data:image\/webp;base64,/g)||[]).length,4);
assert(!html.includes('measurements'));
const file=path=>assert(statSync('dist/'+path).size>0,path);
const targets=Array.from(html.matchAll(/<a[^>]* href="([^"]+)"/g),m=>m[1]);
assert.equal(targets.length,7);
assert.equal(new Set(targets).size,7);
assert.equal(targets[0],'./');
for(const a of targets.slice(1,-1))assert.equal(new URL(a).protocol,'https:');
assert.equal(new URL(targets.at(-1)).protocol,'mailto:');
console.log(targets);
for(const m of html.matchAll(/(?:src|href)="([^"]+)"/g)){
  if(m[1].startsWith('data:'))assert.equal(Buffer.from(m[1].split(',')[1],'base64').toString('ascii',8,12),'WEBP');
  else if(!targets.includes(m[1])&&m[1]!=='https://seungil.kim/')file(m[1]);
}
const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
const offline=render(true);
const embeddedIds=Array.from(offline.matchAll(/<script [^>]*id="([^"]+)"/g),m=>m[1]);
assert(embeddedIds.includes('orbit-shader')&&embeddedIds.includes('orbit-worker'));
assert(!/<script [^>]*src=/.test(offline));
for(const js of scripts){
  assert(html.includes('<script defer src="'+js+'"></script>'));
  assert(embeddedIds.includes('app-'+js));
}
for(const js of [...scripts,'software.js']){
  new Script(text(js),{filename:js});
  for(const ref of text(js).matchAll(/\$\('([^']+)'\)/g))assert(ids.includes(ref[1])||embeddedIds.includes(ref[1]),ref[1]);
}
for(const m of style.matchAll(/url\(([^)]+)\)/g))if(!m[1].startsWith('data:'))file(m[1]);
function dimensions(name,dir='hd/'){
  const b=readFileSync('dist/assets/'+dir+name+'.webp');
  assert.equal(b.toString('ascii',8,12),'WEBP');
  switch(b.toString('ascii',12,16)){
    case 'VP8X':return [1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)];
    case 'VP8 ':return [b.readUInt16LE(26)&16383,b.readUInt16LE(28)&16383];
    case 'VP8L':{
      const packed=b.readUInt32LE(21);
      return [1+(packed&16383),1+((packed>>>14)&16383)];
    }
    default:throw Error('Unknown WebP header for '+name);
  }
}
const worlds={caelum:[1740,1083],ember:[1230,1230],pelagos:[1230,1230],vesper:[1740,1114]};
for(const [name,coverSize] of Object.entries(worlds)){
  assert.deepEqual(dimensions(name),[2048,1024]);
  assert.deepEqual(dimensions(name+'-cover'),coverSize);
  assert.deepEqual(dimensions(name+'-thumb'),[160,160]);
  assert(html.includes('data-world="'+name+'"'));
}
assert.deepEqual(dimensions('deep-sky'),[2880,1800]);
assert.deepEqual(dimensions('satellite'),[240,240]);
for(const [key,dims] of Object.entries({'sky-portrait':[1152,1440],'sky-medium':[1600,1000],'sky-lite':[800,500],rings:[2048,8]})){
  assert.deepEqual(dimensions(key,''),dims);
}
assert(style.includes('var(--sky-image,none)'));
assert(style.includes('url(data:image/webp;base64,'));

for(const f of ['assets/orbit.jpg','assets/rings.webp','planet.frag'])file(f);
console.log('Scripts, IDs, link targets, previews and original texture resolutions OK.');
const common=['index.html',...scripts,'mark.svg','favicon.svg','assets/hd/satellite.webp',
  ...['DMMono_400Regular','DMSans_400Regular','DMSans_700Bold'].map(s=>'fonts/'+s+'.woff'),
  ...Object.keys(worlds).map(s=>'assets/hd/'+s+'-thumb.webp')];
const maps=['assets/rings.webp','assets/hd/caelum.webp'];
const size=paths=>paths.reduce((n,p)=>n+statSync('dist/'+p).size,0);
const shellBytes=size(['index.html']);
assert(shellBytes<110000);
console.log('Initial resource file sizes in bytes', {
  shellBytes,
  webgl:size([...common,...maps,'assets/hd/deep-sky.webp','planet.frag']),
  portrait:size([...common,...maps,'assets/sky-portrait.webp','planet.frag']),
  saveData:size([...common,'assets/sky-lite.webp']),
  software:size([...common,...maps,'assets/hd/deep-sky.webp','software.js','assets/hd/caelum-cover.webp'])
});
