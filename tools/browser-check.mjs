// Optional end-to-end checks. Install playwright-core and its Chromium/WebKit browsers first.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {extname,join} from 'node:path';
import {pathToFileURL} from 'node:url';

const {chromium,webkit}=createRequire(import.meta.url)('playwright-core');
const mime={'.html':'text/html','.js':'text/javascript','.frag':'text/plain','.woff':'font/woff',
  '.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg'};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const path=url.pathname==='/'?'/index.html':url.pathname;
  try{
    const type=mime[extname(path)];
    if(!type||!/^\/[a-zA-Z0-9_\-/]+\.\w+$/.test(path))throw Error('Unknown asset');
    const body=await readFile('dist'+path);
    res.writeHead(200,{'Content-Type':type}).end(body);
  }catch{res.writeHead(404).end()}
});

async function world(page,name,surface='#planet.live'){
  await page.locator('html[data-world="'+name+'"] '+surface).waitFor({state:'attached'});
  const selected=page.locator('.picker [aria-pressed="true"]');
  assert.equal(await selected.getAttribute('data-world'),name);
}

async function controls(page){
  // At exactly 4:5 the portrait mask must still win over the desktop rule.
  async function mask(width){
    await page.setViewportSize({width,height:1000});
    return page.locator('.view').evaluate(el=>getComputedStyle(el).maskImage);
  }
  const portrait=await mask(799);
  assert.equal(await mask(800),portrait);
  assert.notEqual(await mask(801),portrait);
  await page.setViewportSize({width:375,height:790});
  const inset=await page.addStyleTag({content:'footer{padding-bottom:34px!important}'});
  const email=await page.locator('#email').boundingBox();
  const warp=await page.locator('#warp').boundingBox();
  assert(email.y+email.height<=warp.y,'Email overlaps warp');
  await inset.evaluate(el=>el.remove());

  await page.setViewportSize({width:320,height:568});
  await page.locator('#expand').click();
  await page.locator('#identity[inert]').waitFor({state:'attached'});
  const visible=await page.locator('.picker button,#view-controls button').evaluateAll(buttons=>
    buttons.filter(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&
        el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).length);
  assert.equal(visible,8,'Small-screen controls are clipped or obscured');
  await page.locator('#pause').click();
  await page.locator('#shell.paused').waitFor();
  await page.setViewportSize({width:667,height:375});
  assert(await page.locator('#planetName').isHidden(),'Landscape label overlaps planet');
  await page.keyboard.press('Escape');
  await page.locator('#shell.immersive').waitFor({state:'detached'});
}

async function online(page,home){
  await page.goto(home);
  await world(page,'caelum');
  assert.equal(await page.locator('.entry a:visible').count(),6);
  await page.mouse.move(195,180);
  await page.mouse.down();
  await page.mouse.move(250,220,{steps:4});
  await page.locator('#shell.is-dragging').waitFor();
  await page.mouse.up();
  await page.locator('#shell.is-dragging').waitFor({state:'detached'});
  await page.locator('#warp').click({delay:500});
  await world(page,'ember');
  await page.locator('#gesture').focus();
  for(const key of ['1','4','3'])await page.keyboard.press(key);
  await world(page,'pelagos');
  await page.keyboard.press('ArrowRight');
  await world(page,'vesper');

  const loss=await page.locator('#globe').evaluateHandle(el=>el.getContext('webgl').getExtension('WEBGL_lose_context'));
  if(await loss.evaluate(ext=>!!ext)){
    await loss.evaluate(ext=>ext.loseContext());
    await world(page,'vesper','canvas.software');
    await loss.evaluate(ext=>ext.restoreContext());
    await world(page,'vesper');
  }else console.warn('WEBGL_lose_context unavailable, skipping forced context loss');
  await loss.dispose();
  await controls(page);

  // The failed atlas must leave a usable poster. Re-selecting it retries the load.
  const atlas='**/assets/hd/caelum.webp';
  await page.route(atlas,route=>route.abort());
  await page.goto(home);
  await world(page,'caelum','#photos img[src$="caelum-cover.webp"]');
  assert.equal(await page.locator('#planet.live').count(),0);
  await page.unroute(atlas);
  await page.locator('.picker [data-world="caelum"]').click();
  await world(page,'caelum');
}

async function offline(page,file){
  await page.goto(file);
  await world(page,'caelum');
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl'?null:original.call(this,type,...args);
    };
  });
  await page.reload();
  await world(page,'caelum','canvas.software');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('#shell.paused').waitFor();
  for(const name of ['ember','caelum']){
    await page.locator('.picker [data-world="'+name+'"]').click();
    await world(page,name,'canvas.software');
  }
}

async function saveData(browser,home){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  try{
    const paths=[];
    page.on('request',req=>paths.push(new URL(req.url()).pathname));
    await page.addInitScript(()=>{
      Object.defineProperty(navigator,'connection',{value:{saveData:true}});
    });
    await page.goto(home);
    await page.waitForLoadState('networkidle');
    assert(paths.includes('/assets/sky-lite.webp'));
    assert(!paths.includes('/planet.frag'));
    await page.locator('.picker [data-world="ember"]').click();
    await world(page,'ember');
    assert.deepEqual(paths.filter(p=>/^\/assets\/hd\/(caelum|ember|pelagos|vesper)\.webp$/.test(p)),
      ['/assets/hd/ember.webp'],'A slow connection should only fetch the selected map');
  }finally{await page.close()}
}

const temp=await mkdtemp(join(tmpdir(),'orbit-check-'));
try{
  const file=join(temp,'orbit.html');
  execFileSync(process.execPath,['tools/standalone.mjs',file]);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const home='http://127.0.0.1:'+server.address().port+'/';
  for(const engine of [chromium,webkit]){
    console.log('Checking',engine.name());
    const browser=await engine.launch();
    try{
      const errors=[];
      const page=await browser.newPage({viewport:{width:390,height:844}});
      page.setDefaultTimeout(10000);
      page.on('pageerror',error=>errors.push(error.message));
      await page.route(/^https?:/,route=>{
        const url=route.request().url();
        if(url.startsWith(home))return route.continue();
        errors.push('Unexpected request '+url);
        return route.abort();
      });
      await online(page,home);
      // Routing intercepts WebKit's Blob worker bootstrap. Passively verify
      // that opening the standalone document makes no HTTP(S) requests.
      await page.unrouteAll();
      page.on('request',req=>{
        if(/^https?:/.test(req.url()))errors.push('Standalone fetched '+req.url());
      });
      await offline(page,pathToFileURL(file).href);
      assert.deepEqual(errors,[]);
      await saveData(browser,home);
    }finally{await browser.close()}
  }
  console.log('Browser checks passed.');
}finally{
  server.close();
  await rm(temp,{recursive:true,force:true});
}
