// Frame submissions are observable, compositor presentation is not. Never run
// this instrumentation in production. Compare builds on the same idle machine.
import assert from 'node:assert/strict';
import { serve, launch } from './harness.mjs';

function instrument(software) {
  const counts = (window.counts = {
    draws: [],
    cpu: [],
    starFrames: 0,
    starDraws: 0,
    radius: 0,
    firstFrame: 0,
  });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) =>
    raf((time) => {
      const start = performance.now();
      fn(time);
      counts.cpu.push(performance.now() - start);
    });
  // Exclude the driver itself from the rAF measurements.
  window.driver = raf;
  const ctx = CanvasRenderingContext2D.prototype;
  const clear = ctx.clearRect,
    fill = ctx.fillRect;
  ctx.clearRect = function (...args) {
    if (this.canvas.id === 'stars') counts.starFrames++;
    return clear.apply(this, args);
  };
  ctx.fillRect = function (...args) {
    if (this.canvas.id === 'stars') counts.starDraws++;
    return fill.apply(this, args);
  };
  window.addEventListener('pointerdown', (e) => {
    counts.pointerId = e.pointerId;
    if (e.target.id !== 'gesture') return;
    // Start the drag in the same input task. Even on a saturated software
    // renderer the delay to the first rAF must never trigger a long press.
    e.target.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: e.pointerId,
        pointerType: 'mouse',
        bubbles: true,
        buttons: 1,
        clientX: e.clientX + 18,
        clientY: e.clientY - 8,
      })
    );
  });
  if (software) {
    const get = HTMLCanvasElement.prototype.getContext,
      put = ctx.putImageData;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl' ? null : get.call(this, type, ...args);
    };
    ctx.putImageData = function (...args) {
      if (this.canvas.classList.contains('software')) {
        counts.firstFrame ||= performance.now();
        counts.draws.push(performance.now());
        counts.radius = this.canvas.width / 2;
      }
      return put.apply(this, args);
    };
    return;
  }
  const gl = WebGLRenderingContext.prototype;
  const draw = gl.drawArrays,
    uniform = gl.uniform1f,
    find = gl.getUniformLocation;
  const radii = new WeakSet();
  gl.getUniformLocation = function (program, name) {
    const location = find.call(this, program, name);
    if (name === 'uRadius' && location) radii.add(location);
    return location;
  };
  gl.uniform1f = function (slot, value) {
    if (radii.has(slot)) counts.radius = value;
    return uniform.call(this, slot, value);
  };
  gl.drawArrays = function (...args) {
    if (this.canvas.id === 'globe') {
      counts.firstFrame ||= performance.now();
      counts.draws.push(performance.now());
    }
    if (this.canvas.id === 'stars') {
      counts.starDraws++;
      counts.starFrames++;
    }
    return draw.apply(this, args);
  };
}

// GPU timers are opt-in. Checking query availability can itself affect the
// frame cadence, so keep the normal benchmark free of these GL calls.
function installTimer() {
  const gl = document.getElementById('globe').getContext('webgl');
  const ext = gl?.getExtension('EXT_disjoint_timer_query');
  if (!ext) return false;
  const pending = [],
    elapsed = [];
  function reset() {
    for (const query of pending) ext.deleteQueryEXT(query);
    pending.length = elapsed.length = 0;
  }
  function collect() {
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      reset();
      return;
    }
    while (pending.length && ext.getQueryObjectEXT(pending[0], ext.QUERY_RESULT_AVAILABLE_EXT)) {
      const query = pending.shift();
      const ns = ext.getQueryObjectEXT(query, ext.QUERY_RESULT_EXT);
      ext.deleteQueryEXT(query);
      if (ns > 0) elapsed.push(ns / 1e6);
    }
  }
  const draw = gl.drawArrays;
  gl.drawArrays = function (...args) {
    if (pending.length >= 32) return draw.apply(this, args);
    const query = ext.createQueryEXT();
    ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, query);
    draw.apply(this, args);
    ext.endQueryEXT(ext.TIME_ELAPSED_EXT);
    pending.push(query);
  };
  window.gpuTimer = { reset, collect, elapsed };
  return true;
}

async function sample(page, stage, ms) {
  return page.evaluate(
    async ([stage, ms]) => {
      const { counts, driver, gpuTimer } = window;
      const canvas = document.querySelector('.software') || document.querySelector('#globe'),
        gl = canvas.getContext('webgl');
      const target = document.getElementById('gesture');
      const x = innerWidth * 0.71,
        y = innerHeight * (innerWidth < 760 ? 0.22 : 0.5);
      Object.assign(counts, { draws: [], cpu: [], starFrames: 0, starDraws: 0 });
      gpuTimer?.reset();
      const start = performance.now();
      await new Promise((resolve) => {
        function step(time) {
          gpuTimer?.collect();
          const elapsed = time - start;
          if (elapsed >= ms) return resolve();
          if (stage === 'drag' || stage === 'zoomDrag')
            target.dispatchEvent(
              new PointerEvent('pointermove', {
                pointerId: counts.pointerId,
                pointerType: 'mouse',
                bubbles: true,
                buttons: 1,
                clientX: x + Math.sin(elapsed * 0.004) * innerWidth * 0.115,
                clientY: y + Math.sin(elapsed * 0.008) * innerHeight * 0.085,
              })
            );
          driver(step);
        }
        driver(step);
      });
      const dt = performance.now() - start;
      const { draws, cpu, starFrames, starDraws, radius } = counts;
      const round = (x) => Math.round(x * 100) / 100;
      const gaps = draws.slice(1).map((t, i) => t - draws[i]);
      const pct = (a, p) => round(a.sort((x, y) => x - y)[Math.floor(a.length * p)] || 0);
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        stage,
        gpuTime: gpuTimer && {
          samples: gpuTimer.elapsed.length,
          medianMs: gpuTimer.elapsed.length ? pct(gpuTimer.elapsed, 0.5) : null,
          p95Ms: gpuTimer.elapsed.length ? pct(gpuTimer.elapsed, 0.95) : null,
        },
        draws: draws.length,
        submissionsPerSecond: round((draws.length * 1000) / dt),
        gapP50: pct(gaps, 0.5),
        gapP95: pct(gaps, 0.95),
        rafCpuP95: pct(cpu, 0.95),
        callbacksPerSecond: round((cpu.length * 1000) / dt),
        rafCpuMsPerSecond: round((cpu.reduce((a, b) => a + b, 0) * 1000) / dt),
        starFrames,
        starDraws,
        starDrawsPerFrame: round(starDraws / Math.max(1, starFrames)),
        discPixels: radius * 2,
        buffer: [canvas.width, canvas.height],
        gpu: gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'Worker',
      };
    },
    [stage, ms]
  );
}

async function trial(browser, home, width, height, dpr) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    const software = process.env.NO_GL === '1';
    await page.addInitScript(instrument, software);
    await page.goto(home);
    await page.waitForSelector(software ? 'canvas.software' : '#planet.live', { timeout: 12000 });
    await page.waitForTimeout(1650);
    const firstFrame = await page.evaluate(() => window.counts.firstFrame);
    const timer = process.env.GPU_TIMER === '1' && !software && (await page.evaluate(installTimer));
    if (process.env.GPU_TIMER === '1' && !timer)
      console.warn('EXT_disjoint_timer_query unavailable. Omitting GPU times.');
    const idle = await sample(page, 'idle', timer ? 2200 : 1300);
    async function spin(stage) {
      const x = width * 0.71,
        y = height * (width < 760 ? 0.22 : 0.5);
      await page.mouse.move(x, y);
      await page.mouse.down();
      assert.ok(
        await page.evaluate(
          () =>
            window.counts.pointerId != null &&
            document.getElementById('shell').classList.contains('is-dragging')
        ),
        'pointerdown did not reach the planet'
      );
      const frame = await sample(page, stage, 3200);
      assert.equal(
        await page.locator('html[data-world="caelum"] #shell.is-dragging').count(),
        1,
        'gesture interrupted during ' + stage
      );
      await page.mouse.up();
      return frame;
    }
    const drag = await spin('drag');
    await page.waitForTimeout(1900);
    const settled = await sample(page, 'settled', 1100);
    await page.locator('#expand').click();
    await page.waitForTimeout(1250);
    await page.locator('#pause').click();
    for (let i = 0; i < 9; i++) await page.keyboard.press('+');
    await page.waitForTimeout(650);
    const zoom = await sample(page, 'zoom', 500);
    await page.locator('#pause').click();
    await page.waitForTimeout(900);
    const zoomIdle = timer ? await sample(page, 'zoomIdle', 2200) : undefined;
    const zoomDrag = await spin('zoomDrag');
    assert.deepEqual(errors, []);
    return { width, height, dpr, firstFrame, idle, drag, settled, zoom, zoomIdle, zoomDrag };
  } finally {
    await page.close();
  }
}

const builds = process.argv.length > 2 ? process.argv.slice(2) : ['dist'];
const passes = Number(process.env.RUNS || 1);
assert(Number.isInteger(passes) && passes > 0, 'RUNS must be a positive integer');
const origins = [];
try {
  for (const build of builds) origins.push({ build, ...(await serve(build)) });
  for (const engine of (process.env.ENGINES || 'webkit,chromium').split(',')) {
    const browser = await launch(engine);
    try {
      for (let pass = 1; pass <= passes; pass++) {
        for (const view of [
          [1440, 900, 2],
          [390, 844, 3],
        ]) {
          for (const { home, build } of pass % 2 ? origins : [...origins].reverse()) {
            const result = await trial(browser, home, ...view);
            console.log(JSON.stringify({ engine, version: browser.version(), build, pass, ...result }));
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  for (const origin of origins) origin.close();
}
