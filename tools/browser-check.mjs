// End-to-end checks run the shipped assets on an isolated loopback origin.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { serve, launch } from './harness.mjs';
import { worlds } from '../source/scene/worlds.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

async function world(page, name, surface = '#planet.live') {
  await page.locator('html[data-world="' + name + '"] ' + surface).waitFor({ state: 'attached' });
  const selected = page.locator('.picker [aria-pressed="true"]');
  assert.equal(await selected.getAttribute('data-world'), name);
}

// Keep the native graph and sample clock, but silence its real output.
function installAudioProbe() {
  const Native = window.AudioContext || window.webkitAudioContext;
  const probe = (window.audioProbe = { count: 0 });
  window.AudioContext = window.webkitAudioContext = class extends Native {
    constructor(...args) {
      super(...args);
      const muted = this.createGain(),
        split = this.createChannelSplitter(2);
      muted.gain.value = 0;
      muted.connect(this.destination);
      const left = this.createAnalyser(),
        right = this.createAnalyser();
      split.connect(left, 0);
      split.connect(right, 1);
      left.connect(muted);
      right.connect(muted);
      Object.defineProperty(this, 'destination', { value: split });
      const l = new Float32Array(left.fftSize),
        r = new Float32Array(right.fftSize);
      probe.count++;
      probe.context = this;
      probe.stereo = () => {
        left.getFloatTimeDomainData(l);
        right.getFloatTimeDomainData(r);
        return this.state === 'running' && l.some((v, i) => Math.abs(v - r[i]) > 0.0001);
      };
    }
  };
}

async function soundOn(page, first = true) {
  if (first)
    assert.equal(await page.evaluate(() => window.audioProbe.count), 0, 'Audio started without consent');
  await page.locator('#sound[aria-pressed="false"]').click();
  await page.locator('#sound[aria-pressed="true"]').waitFor();
  await page.waitForFunction(() => window.audioProbe.stereo());
}

async function soundOff(page) {
  await page.locator('#sound[aria-pressed="true"]').click();
  await page.locator('#sound[aria-pressed="false"]').waitFor();
  await page.waitForFunction(() => window.audioProbe.context.state === 'suspended');
  assert.equal(await page.evaluate(() => window.audioProbe.count), 1, 'Extra audio context created');
}

async function controls(page) {
  // At exactly 4:5 the portrait mask must still win over the desktop rule.
  async function mask(width) {
    await page.setViewportSize({ width, height: 1000 });
    return page.locator('.view').evaluate((el) => getComputedStyle(el).maskImage);
  }
  const portrait = await mask(799);
  assert.equal(await mask(800), portrait);
  assert.notEqual(await mask(801), portrait);
  await page.setViewportSize({ width: 375, height: 790 });
  const inset = await page.addStyleTag({ content: 'footer{padding-bottom:34px!important}' });
  const email = await page.locator('#email').boundingBox();
  const warp = await page.locator('#warp').boundingBox();
  assert(email.y + email.height <= warp.y, 'Email overlaps warp');
  await inset.evaluate((el) => el.remove());

  await page.setViewportSize({ width: 320, height: 568 });
  await page.locator('#expand').click();
  await page.locator('#identity[inert]').waitFor({ state: 'attached' });
  const visible = await page.locator('.picker button,#view-controls button').evaluateAll(
    (buttons) =>
      buttons.filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          r.left >= 0 &&
          r.right <= innerWidth &&
          el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        );
      }).length
  );
  assert.equal(visible, 8, 'Small-screen controls are clipped or obscured');
  await page.locator('#pause').click();
  await page.locator('#shell.paused').waitFor();
  await page.setViewportSize({ width: 667, height: 375 });
  assert(await page.locator('#planetName').isHidden(), 'Landscape label overlaps planet');
  await page.keyboard.press('Escape');
  await page.locator('#shell.immersive').waitFor({ state: 'detached' });

  // Escape during a Space hold used to leave a stale press that blocked Warp.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#gesture').focus();
  await page.keyboard.down('Space');
  await page.keyboard.press('Escape');
  await page.keyboard.up('Space');
  const button = page.locator('#warp');
  const rect = await button.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(4, 4);
  await page.mouse.up();
  assert.equal(
    await page.locator('html').getAttribute('data-world'),
    'vesper',
    'Off-button release triggered a warp'
  );
  await button.click();
  await world(page, 'caelum');
}

async function online(page, home) {
  await page.addInitScript(installAudioProbe);
  const skies = [];
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (path.includes('sky-') || path.endsWith('deep-sky.webp')) skies.push(path);
  });
  await page.goto(home);
  await world(page, 'caelum');
  assert.deepEqual(skies, ['/assets/sky-compact.avif'], 'Only the matching phone sky should load');
  assert.equal(
    await page.locator('link[rel=preload][as=image]').getAttribute('fetchpriority'),
    'high'
  );
  assert.deepEqual(
    await page.locator('.picker img').evaluateAll((images) =>
      images.map((img) => new URL(img.currentSrc).pathname)
    ),
    worlds.map(({ key }) => '/assets/small/' + key + '-thumb.webp')
  );
  await page.locator('#still').evaluate(async (el) => {
    await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
  });
  if (await page.evaluate(() => CSS.supports('transition-behavior', 'allow-discrete')))
    assert(await page.locator('#still').isHidden(), 'Unused poster still participates in layout');
  await soundOn(page);
  await page.locator('#volume').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#volume-value').textContent(), '71%');
  await page.keyboard.press('Escape');
  assert(await page.locator('#volume-panel').isHidden());
  assert.equal(await page.locator('.entry a:visible').count(), 6);
  await page.mouse.move(195, 180);
  await page.mouse.down();
  await page.mouse.move(250, 220, { steps: 4 });
  await page.locator('#shell.is-dragging').waitFor();
  await page.mouse.up();
  await page.locator('#shell.is-dragging').waitFor({ state: 'detached' });
  await page.locator('#shell').evaluate((shell) => {
    shell.addEventListener('orbit-jump', (e) => (window.audioProbe.jump = e.detail), { once: true });
  });
  await page.locator('#warp').click({ delay: 500 });
  await world(page, 'ember');
  const jump = await page.evaluate(() => window.audioProbe.jump);
  assert(
    jump.warp && Math.abs(jump.crossing - 1.44 * 0.43) < 0.001,
    'Warp cue must carry the scene crossing time'
  );
  await page.locator('#gesture').focus();
  for (const key of ['1', '4', '3']) await page.keyboard.press(key);
  await world(page, 'pelagos');
  await page.keyboard.press('ArrowRight');
  await world(page, 'vesper');

  const loss = await page
    .locator('#globe')
    .evaluateHandle((el) => el.getContext('webgl').getExtension('WEBGL_lose_context'));
  if (await loss.evaluate((ext) => !!ext)) {
    await loss.evaluate((ext) => ext.loseContext());
    await world(page, 'vesper', 'canvas.software');
    await loss.evaluate((ext) => ext.restoreContext());
    await world(page, 'vesper');
  } else console.warn('WEBGL_lose_context unavailable, skipping forced context loss');
  await loss.dispose();
  await controls(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => window.audioProbe.context.state === 'suspended');
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => window.audioProbe.stereo());
  await soundOff(page);
  await soundOn(page, false);
  await soundOff(page);

  // The failed atlas must leave a usable poster. Re-selecting it retries the load.
  const atlas = (url) => url.pathname === '/assets/small/caelum.webp';
  await page.route(atlas, (route) => route.abort());
  await page.goto(home);
  await world(page, 'caelum', '#photos img[src*="caelum-cover.webp"]');
  assert.equal(await page.locator('#planet.live').count(), 0);
  await page.unroute(atlas);
  await page.locator('.picker [data-world="caelum"]').click();
  await world(page, 'caelum');
}

async function offline(page, file) {
  await page.goto(file);
  await world(page, 'caelum');
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl' ? null : original.call(this, type, ...args);
    };
  });
  await page.reload();
  await world(page, 'caelum', 'canvas.software');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#shell.paused').waitFor();
  await soundOn(page);
  // Interrupt the opening chord and multiple fades in the same task.
  await page.locator('.picker button').evaluateAll((buttons) => {
    for (const i of [1, 2, 0, 3]) buttons[i].click();
  });
  await world(page, 'vesper', 'canvas.software');
  for (const name of ['ember', 'caelum']) {
    await page.locator('.picker [data-world="' + name + '"]').click();
    await world(page, name, 'canvas.software');
  }
  await page.waitForFunction(() => window.audioProbe.stereo());
  await soundOff(page);
}

async function responsiveFallback(browser, home) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(7000);
  try {
    const paths = [];
    page.on('request', (request) => paths.push(new URL(request.url()).pathname));
    await page.addInitScript(() => {
      const supports = CSS.supports.bind(CSS);
      CSS.supports = (...args) => !args.join(' ').includes('image-set(') && supports(...args);
    });
    await page.goto(home);
    await world(page, 'caelum', '#photos img[src*="caelum-cover"]');
    assert.deepEqual(paths.filter((path) => path.includes('sky')), ['/assets/sky-phone.webp']);
    assert.deepEqual(
      paths.filter((path) => path.endsWith('-thumb.webp')).sort(),
      worlds.map(({ key }) => '/assets/hd/' + key + '-thumb.webp').sort()
    );
    // A lost connection must not leave the next planet blank.
    await page.route(/^https?:/, (route) => route.abort());
    for (const { key } of worlds.slice(1)) {
      await page.locator('.picker [data-world="' + key + '"]').click();
      await world(page, key, '#photos img[src^="data:image/webp"]');
      const width = await page.locator('#photos img').evaluate(async (image) => {
        await image.decode();
        return image.naturalWidth;
      });
      assert.equal(width, key === 'vesper' ? 250 : 160);
    }
  } finally {
    await page.close();
  }
}

async function softwareGraphics(browser, home) {
  const page = await browser.newPage({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75 });
  page.setDefaultTimeout(9500);
  const requests = [];
  const errors = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    // Simulate a browser willing to provide WebGL only via CPU emulation.
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        if (type === 'webgl' && options?.failIfMajorPerformanceCaveat) return null;
        return get.apply(this, arguments);
      };
    });
    await page.goto(home);
    await world(page, 'caelum', 'canvas.software');
    const cover = (tier) => page.locator('#photos img[src*="/' + tier + '/caelum-cover.webp"]');
    await cover('small').waitFor();
    assert.equal(await cover('small').getAttribute('width'), '1000');
    assert(!requests.includes('/planet.frag'));
    assert(!requests.includes('/assets/hd/caelum-cover.webp'));
    assert.deepEqual(requests.filter((path) => path.includes('sky')), ['/assets/sky-compact.avif']);
    await page.locator('#expand').click();
    await cover('hd').waitFor();
    assert.equal(await cover('hd').getAttribute('width'), '1740');
    assert(requests.includes('/assets/sky-phone.avif'));
    await page.locator('#expand').click();
    await cover('hd').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function limitedDevice(browser, home) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    const paths = [];
    page.on('request', (req) => paths.push(new URL(req.url()).pathname));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
      window.AudioContext = window.webkitAudioContext = undefined;
    });
    await page.goto(home);
    await page.waitForLoadState('networkidle');
    assert.deepEqual(paths.filter((path) => path.includes('sky')), ['/assets/sky-lite.webp']);
    assert(!paths.includes('/planet.frag'));
    await page.locator('#sound').click();
    await page.locator('#notice.show').waitFor();
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
    await page.locator('.picker [data-world="ember"]').click();
    await world(page, 'ember');
    assert.deepEqual(
      paths.filter((p) => /^\/assets\/(hd|detail|small)\/(caelum|ember|pelagos|vesper)\.webp$/.test(p)),
      ['/assets/small/ember.webp'],
      'A slow connection should only fetch the selected map'
    );
  } finally {
    await page.close();
  }
}

async function withoutScripts(browser, home) {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const requests = [];
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    await page.goto(home);
    assert.equal(await page.locator('.entry a:visible').count(), 6);
    assert.equal(await page.locator('button:visible').count(), 0, 'Scriptless controls should be hidden');
    assert(await page.locator('#still img[src*="caelum-cover"]').isVisible());
    assert(requests.includes('/assets/hd/caelum-cover.webp'));
    assert.deepEqual(requests.filter((path) => path.includes('sky')), ['/assets/sky-medium.webp']);
    assert(!requests.some((s) => /\.js$|\.frag$/.test(s)));
  } finally {
    await page.close();
  }
}

// WebGL 1 with no optional extensions. Read a single pixel before presentation
// because the drawing buffer can be discarded as soon as the frame is shown.
async function programCache(browser, home) {
  const page = await browser.newPage({ viewport: { width: 414, height: 840 } });
  page.setDefaultTimeout(10000);
  try {
    const workerRequests = [];
    page.on('request', (req) => {
      if (/software\.js|\.wasm/.test(req.url())) workerRequests.push(req.url());
    });
    await page.addInitScript(() => {
      const gl = WebGLRenderingContext.prototype;
      const { getExtension, linkProgram, drawArrays } = gl;
      const programs = [];
      gl.getExtension = function (name) {
        if (
          ['OES_standard_derivatives', 'EXT_shader_texture_lod', 'KHR_parallel_shader_compile'].includes(
            name
          )
        )
          return null;
        return getExtension.call(this, name);
      };
      gl.linkProgram = function (program) {
        if (this.canvas.id === 'globe') programs.push(program);
        linkProgram.call(this, program);
      };
      gl.drawArrays = function (...args) {
        drawArrays.apply(this, args);
        if (this.canvas.id !== 'globe') return;
        const program = this.getParameter(this.CURRENT_PROGRAM);
        const read = (key) => this.getUniform(program, this.getUniformLocation(program, 'u' + key));
        const [cx, cy] = read('Center');
        const pixel = new Uint8Array(4);
        this.readPixels(cx, cy, 1, 1, this.RGBA, this.UNSIGNED_BYTE, pixel);
        window.programProbe = {
          index: programs.indexOf(program),
          count: programs.length,
          dimensions: [...read('Resolution')],
          actual: [this.drawingBufferWidth, this.drawingBufferHeight],
          alpha: pixel[3],
          sun: read('Sun'),
          radius: read('Radius'),
        };
      };
    });
    await page.goto(home);
    await world(page, 'caelum');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#shell.paused').waitFor();
    const visited = new Set();
    for (const index of [0, 1, 2, 3, 1, 0]) {
      const { key, sun } = worlds[index];
      await page.locator('.picker [data-world="' + key + '"]').click();
      await world(page, key);
      visited.add(index);
      const state = await page.evaluate(() => window.programProbe);
      assert.equal(state.count, visited.size, 'An already linked program was rebuilt');
      assert.equal(state.index, index, 'Wrong shader for ' + key);
      assert.deepEqual(state.dimensions, state.actual, 'Stale resolution for ' + key);
      assert.equal(state.alpha, 255, 'The centre of the disc must be opaque');
      assert(state.radius > 0 && Math.abs(state.sun - sun) < 0.00001, 'Stale pose for ' + key);
    }
    assert.deepEqual(workerRequests, [], 'Accelerated WebGL loaded the fallback worker');
  } finally {
    await page.close();
  }
}

// A slow optional atlas must never replace the base canvas with a blank frame.
// Keep the real worker and transfers, including fallback through DOM ImageData.
async function softwareDetail(browser, home) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(12000);
  let release;
  const pending = new Promise((resolve) => (release = resolve));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    let requested = 0;
    await page.route(
      (url) => url.pathname === '/assets/hd/caelum.webp',
      async (route) => {
        requested++;
        await pending;
        await route.continue();
      }
    );
    await page.addInitScript(() => {
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl' ? null : context.call(this, type, ...args);
      };
      window.OffscreenCanvas = undefined;
      Object.defineProperty(navigator, 'deviceMemory', { value: 8 });
      const put = CanvasRenderingContext2D.prototype.putImageData;
      window.baseFrames = 0;
      CanvasRenderingContext2D.prototype.putImageData = function (...args) {
        if (this.canvas.width === 600 && this.canvas.classList.contains('software')) window.baseFrames++;
        return put.apply(this, args);
      };
    });
    await page.goto(home);
    const normal = 'canvas.software[width="600"]';
    await world(page, 'caelum', normal);
    assert.equal(requested, 0, 'Unrequested HD download');
    await page.locator('#expand').click();
    const download = page.waitForRequest((r) => new URL(r.url()).pathname === '/assets/hd/caelum.webp');
    await page.locator('#gesture').focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press('+');
    await download;
    await page.waitForFunction(
      (n) => window.baseFrames >= n + 2,
      await page.evaluate(() => window.baseFrames)
    );
    await world(page, 'caelum', normal);
    release();
    await world(page, 'caelum', 'canvas.software[width="896"]');
    await page.locator('#reset').click();
    await world(page, 'caelum', normal);
    assert.equal(await page.locator('canvas.software').count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    release();
    await page.close();
  }
}

async function rendererRecovery(browser, home) {
  const errors = [];
  for (const worker of [true, false]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(9000);
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      // A bad shader should work even on browsers with no transferable
      // images. With Workers disabled the HTML poster must remain usable.
      await page.addInitScript((worker) => {
        window.OffscreenCanvas = undefined;
        if (!worker) window.Worker = undefined;
      }, worker);
      await page.route(
        (url) => url.pathname === '/planet.frag',
        (r) => r.abort()
      );
      await page.goto(home);
      const still = worker ? 'canvas.software' : '#photos img[src*="-cover.webp"]';
      await world(page, 'caelum', still);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('#shell.paused').waitFor();
      await page.locator('.picker [data-world="pelagos"]').click();
      await world(page, 'pelagos', worker ? still : '#photos img[src*="pelagos-cover.webp"]');
      assert.equal(await page.locator('.entry a:visible').count(), 6);
      assert.equal(await page.locator('#planet.live').count(), 0);
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
}

async function touchInput(browser, home, engine) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: engine !== 'firefox',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.addInitScript(installAudioProbe);
    await page.goto(home);
    await page.locator('#shell.paused').waitFor();
    assert.equal(await page.locator('#stars.ready').count(), 0, 'Defer the star layer while paused');
    await page.locator('#expand').tap();
    await world(page, 'caelum');
    const pinch = await page.locator('#gesture').evaluate((el) => {
      const shell = document.getElementById('shell');
      let notes = 0;
      shell.addEventListener('orbit-note', () => notes++);
      const send = (type, id, x) =>
        el.dispatchEvent(
          new PointerEvent('pointer' + type, {
            bubbles: true,
            pointerType: 'touch',
            pointerId: id,
            isPrimary: id === 7,
            buttons: 1,
            clientX: x,
            clientY: 381,
          })
        );
      send('down', 7, 140);
      send('down', 8, 245);
      send('move', 7, 60);
      send('move', 8, 330);
      send('up', 8, 330);
      send('up', 7, 60);
      send('down', 7, 120);
      send('move', 7, 140);
      send('cancel', 7, 140);
      return {
        notes,
        drag: shell.classList.contains('is-dragging'),
        zoom: document.getElementById('zoom-level').textContent,
      };
    });
    assert.deepEqual(pinch, { notes: 0, drag: false, zoom: '2.20×' });
    await page.locator('#reset').tap();
    assert.equal(await page.locator('#zoom-level').textContent(), '1.00×');
    await page.locator('#sound').tap();
    await page.waitForFunction(() => window.audioProbe.stereo());
    await page.locator('#volume-panel').waitFor();
    await page.locator('#volume').tap({ position: { x: 16, y: 22 } });
    assert(Number(await page.locator('#volume').inputValue()) < 70);
    await page.locator('#pause').tap();
    await page.locator('#shell.paused').waitFor({ state: 'detached' });
    await page.locator('#stars.ready').waitFor();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.locator('.picker [data-world="vesper"]').tap();
    await world(page, 'vesper');
    await page.locator('#sound').tap();
    await page.waitForFunction(() => window.audioProbe.context.state === 'suspended');
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

async function displayChanges(browser, home) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.addInitScript(() => {
      const monitor = (window.displayProbe = { dpr: 1, radius: 0, draws: 0, texels: 0 });
      const match = matchMedia.bind(window);
      window.matchMedia = (s) => {
        const query = match(s);
        if (s.includes('resolution:')) monitor.query = query;
        return query;
      };
      Object.defineProperty(window, 'devicePixelRatio', { get: () => monitor.dpr });
      Object.defineProperty(navigator, 'deviceMemory', { value: 8 });
      const gl = WebGLRenderingContext.prototype;
      const uniform = gl.uniform1f,
        find = gl.getUniformLocation,
        draw = gl.drawArrays,
        upload = gl.texImage2D;
      const radii = new WeakSet();
      gl.getUniformLocation = function (prog, k) {
        const ref = find.call(this, prog, k);
        if (k === 'uRadius' && ref) radii.add(ref);
        return ref;
      };
      gl.uniform1f = function (slot, value) {
        if (radii.has(slot)) monitor.radius = value;
        return uniform.call(this, slot, value);
      };
      gl.texImage2D = function (...args) {
        const map = args.at(-1);
        if (map?.naturalHeight >= 512) monitor.texels = map.naturalWidth;
        return upload.apply(this, args);
      };
      gl.drawArrays = function (...args) {
        if (this.canvas.id === 'globe') monitor.draws++;
        return draw.apply(this, args);
      };
    });
    const hd = (url) => url.pathname === '/assets/hd/caelum.webp';
    const detail = (url) => url.pathname === '/assets/detail/caelum.webp';
    await page.route(hd, (r) => r.abort());
    await page.route(detail, (r) => r.abort());
    await page.goto(home);
    await world(page, 'caelum');
    assert.equal(
      await page.evaluate(() => window.displayProbe.texels),
      1024,
      'Missing HD should use the small map'
    );
    await page.unroute(hd);
    await page.locator('.picker [data-world="caelum"]').click();
    await page.waitForFunction(() => window.displayProbe.texels === 2048);
    await page.locator('#gesture').focus();
    await page.keyboard.press('p');
    await page.locator('#shell.paused').waitFor();
    await page.evaluate(() => {
      const probe = window.displayProbe;
      probe.dpr = 2;
      probe.query.dispatchEvent(new Event('change'));
    });
    await page.waitForFunction(() => window.displayProbe.radius >= 526);
    // The canvas can resize before the debounced texture upgrade starts.
    // Require both the large disc and an actual failed close-up request.
    async function zoomIn() {
      await page.locator('#expand').click();
      for (let i = 0; i < 8; i++) await page.keyboard.press('+');
      await page.waitForFunction(() => window.displayProbe.radius >= 1340);
    }
    await Promise.all([
      page.waitForEvent('requestfailed', (request) => detail(new URL(request.url()))),
      zoomIn(),
    ]);
    await world(page, 'caelum');
    assert.equal(
      await page.evaluate(() => window.displayProbe.texels),
      2048,
      'Failed upgrade discarded the working HD map'
    );
    await page.keyboard.press('0');
    await page.waitForFunction(() => window.displayProbe.radius === 610);
    await page.keyboard.press('Escape');
    await page.keyboard.press('p');
    await page.locator('#shell.paused').waitFor({ state: 'detached' });
    const count = await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
      return window.displayProbe.draws;
    });
    await page.waitForTimeout(260);
    assert.equal(
      await page.evaluate(() => window.displayProbe.draws),
      count,
      'Hidden document kept submitting frames'
    );
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
    await page.waitForFunction((n) => window.displayProbe.draws > n, count);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

// Exercise scheduling independently of the host monitor and driver speed.
// Count submissions on a simulated 120 Hz clock, not physical display FPS.
async function framePacing(browser, home) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.goto(home);
    await world(page, 'caelum');
    await page.locator('#gesture').evaluate((el) => {
      el.addEventListener('pointerdown', (e) => (el.dataset.id = e.pointerId), { once: true });
    });
    await page.mouse.move(195, 180);
    await page.mouse.down();
    await page.mouse.move(210, 180);
    const counts = await page.evaluate(async () => {
      const target = document.getElementById('gesture');
      const gl = document.getElementById('globe').getContext('webgl');
      const native = requestAnimationFrame.bind(window);
      let queue = [],
        draws = 0;
      window.requestAnimationFrame = (fn) => queue.push(fn);
      let now = await new Promise((resolve) => native(resolve));
      gl.drawArrays = () => draws++;
      gl.clear = () => {};
      function frame() {
        now += 1000 / 120;
        const pending = queue;
        queue = [];
        for (const fn of pending) fn(now);
      }
      for (let i = 0; i < 60; i++) {
        for (let j = 0; j < 2; j++) {
          const move = new PointerEvent('pointermove', {
            pointerId: Number(target.dataset.id),
            buttons: 1,
            clientX: 210 + i + j * 0.5,
            clientY: 180,
          });
          Object.defineProperty(move, 'timeStamp', { value: now + j * 4 });
          target.dispatchEvent(move);
        }
        frame();
      }
      const active = draws;
      // Hold the pointer stationary. It must no longer drive full-rate draws.
      for (let i = 0; i < 120; i++) frame();
      draws = 0;
      for (let i = 0; i < 120; i++) frame();
      return { active, idle: draws };
    });
    assert.equal(counts.active, 60, 'One planet draw per active display frame');
    assert(Math.abs(counts.idle - 15) <= 1, 'Stationary press must return to the idle rate');
  } finally {
    await page.close();
  }
}

const temp = await mkdtemp(join(tmpdir(), 'orbit-check-'));
const { home, close } = await serve();
try {
  const file = join(temp, 'orbit.html');
  execFileSync(process.execPath, ['tools/standalone.mjs', file]);
  for (const engine of (process.env.ENGINES || 'chromium,webkit,firefox').split(',')) {
    console.log('Checking', engine);
    const browser = await launch(engine);
    try {
      const errors = [];
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      page.setDefaultTimeout(10000);
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route(/^https?:/, (route) => {
        const url = route.request().url();
        if (url.startsWith(home)) return route.continue();
        errors.push('Unexpected request ' + url);
        return route.abort();
      });
      await online(page, home);
      // Routing intercepts WebKit's Blob worker bootstrap. Passively verify
      // that opening the standalone document makes no HTTP(S) requests.
      await page.unrouteAll();
      page.on('request', (req) => {
        if (/^https?:/.test(req.url())) errors.push('Standalone fetched ' + req.url());
      });
      await offline(page, pathToFileURL(file).href);
      assert.deepEqual(errors, []);
      await page.close();
      await limitedDevice(browser, home);
      await responsiveFallback(browser, home);
      await softwareGraphics(browser, home);
      await withoutScripts(browser, home);
      await programCache(browser, home);
      await softwareDetail(browser, home);
      await rendererRecovery(browser, home);
      await displayChanges(browser, home);
      await touchInput(browser, home, engine);
      await framePacing(browser, home);
    } finally {
      await browser.close();
    }
  }
  console.log('Browser checks passed.');
} finally {
  close();
  await rm(temp, { recursive: true, force: true });
}
