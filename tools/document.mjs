// Both exports use the same HTML and unmodified runtime sources.
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';

const read=path=>readFileSync(path,'utf8');
const uri=(path,mime)=>'data:'+mime+';base64,'+readFileSync(path).toString('base64');
export const scripts=['scene.js','interface.js','sound.js'];
const mime={webp:'image/webp',svg:'image/svg+xml',woff:'font/woff'};
function inline(path){
  const type=mime[path.split('.').at(-1)];
  assert(type,'Unknown asset '+path);
  return uri('dist/'+path,type);
}

function bundle(worlds){
  const resources=['assets/hd/deep-sky.webp','assets/rings.webp'];
  for(const name of worlds){
    for(const suffix of ['','-cover'])resources.push('assets/hd/'+name+suffix+'.webp');
  }
  const tags=[];
  function embed(id,body,type='text/plain'){
    assert(!/<\/script/i.test(body),id+' contains a script end tag');
    tags.push('<script type="'+type+'" id="'+id+'">'+body+'</script>');
  }
  embed('orbit-shader',read('dist/planet.frag'),'x-shader/x-fragment');
  embed('orbit-worker',read('dist/software.js'));
  for(const key of resources)embed('asset:'+key,inline(key));
  for(const name of ['sans','mono'])embed('license-'+name,read('dist/fonts/dm-'+name+'-license.txt'));
  for(const name of scripts){
    const code=read('dist/'+name);
    new Script(code,{filename:name});
    embed('app-'+name,code,'text/javascript');
  }
  return tags.join('\n');
}

export function render(offline=false){
  let html=read('source/index.html');
  let css=read('source/style.css').replace(/\s*([{};:])\s*/g,'$1').replace(/\s+/g,' ');
  const worlds=Array.from(html.matchAll(/data-world="([a-z]+)"/g),m=>m[1]);
  const planets=[...new Set(worlds)];
  assert.equal(planets.length,4);
  if(offline){
    css=css.replace(/url\(((?:fonts|assets)\/[^)]+)\)/g,(_,path)=>'url('+inline(path)+')');
    html=html.replace(/<link\b[^>]*rel="preload"[^>]*>/g,'')
      .replace(/(src|href)="((?:assets\/[^"]+|[\w-]+\.svg))"/g,
        (_,attr,path)=>attr+'="'+inline(path)+'"')
      .replace('href="./"','href="#shell"');
  }
  const slots={
    STYLE:'<style>'+css+'</style>',
    SCRIPTS:offline?'':scripts.map(file=>'<script defer src="'+file+'"></script>').join('\n  '),
    EMBED:offline?bundle(planets):''
  };
  for(const [key,value] of Object.entries(slots)){
    const marker='<!-- '+key+' -->';
    assert.equal(html.split(marker).length,2,'Expected one '+marker);
    html=html.replace(marker,()=>value);
  }
  html=html.replace(/@preview\((\w+)\)/g,(_,name)=>uri('source/preview/'+name+'.webp','image/webp'));
  assert(!html.includes('@preview('));
  return html.replace(/^ +$/gm,'');
}
