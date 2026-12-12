// Keep the first visible frame independent of the scene bundle, GPU and network.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
const source=name=>read('source/'+name,'utf8');
const style=source('style.css').replace(/\s*([{};:])\s*/g,'$1').replace(/\s+/g,' ');
const markup=source('index.html')
  .replace('<!-- STYLE -->','<style>'+style+'</style>')
  .replace(/@preview\((\w+)\)/g,(_,planet)=>
    'data:image/webp;base64,'+read('source/preview/'+planet+'.webp').toString('base64'));
if (markup.includes('@preview(')) throw Error('Missing inlined planetary view');
write('dist/index.html',markup);
