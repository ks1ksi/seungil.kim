// Render the actual bundled soundtrack, including UI events, into memory.
// No connection to the speakers is made. This catches clipping, muted channels,
// overlapping automation, non-finite samples and leaks after power-off.
import assert from 'node:assert/strict';
import { serve, launch } from './harness.mjs';

function installOffline(rate) {
  const ctx = new OfflineAudioContext(2, rate * 8, rate);
  const clock = (window.renderClock = {
    ctx,
    created: 0,
    interrupt: ctx.suspend?.bind(ctx),
    resume: ctx.resume.bind(ctx),
  });
  ctx.resume = ctx.suspend = () => Promise.resolve();
  window.AudioContext = window.webkitAudioContext = function () {
    return ctx;
  };
  for (const method of ['createOscillator', 'createBufferSource']) {
    const native = ctx[method].bind(ctx);
    ctx[method] = (...args) => {
      clock.created++;
      return native(...args);
    };
  }
  if (rate === 48000) {
    // Also exercise the fallback for Safari versions lacking cancelAndHold.
    Object.defineProperty(AudioParam.prototype, 'cancelAndHoldAtTime', { value: undefined });
  }
}

async function render() {
  const clock = window.renderClock,
    ctx = clock.ctx;
  const shell = document.getElementById('shell'),
    button = document.getElementById('sound');
  const send = (name, detail) => shell.dispatchEvent(new CustomEvent('orbit-' + name, { detail }));
  const volume = document.getElementById('volume');
  function level(value) {
    volume.value = String(value);
    volume.dispatchEvent(new Event('input'));
  }
  level(100);
  button.click();
  await Promise.resolve();
  const initial = clock.created;
  for (let i = 0; i < 48; i++) send('world', i % 4);
  await Promise.resolve();
  const arrivals = clock.created - initial;
  send('motion', { speed: 1, zoom: 2.2, pan: -0.54, immersive: true });
  send('charge', true);
  send('note', 3);
  const jobs = [];
  if (clock.interrupt) {
    const at = (time, fn) =>
      jobs.push(
        clock.interrupt(time).then(async () => {
          fn();
          await Promise.resolve();
          await clock.resume();
        })
      );
    at(0.35, () => send('jump', { warp: true, crossing: 0.6192, duration: 1.44 }));
    at(0.97, () => send('world', 2));
    at(1.24, () => send('cancel'));
    at(1.29, () => send('world', 1));
    at(1.45, () => send('motion', { speed: 0.8, pan: 0.55, zoom: 1, immersive: false }));
    at(1.59, () => send('world', 0));
    at(2.4, () => send('motion', { speed: 0, pan: 0, zoom: 1, immersive: false }));
    at(4.7, () => level(10));
    at(6.7, () => button.click());
  }
  const out = await ctx.startRendering();
  await Promise.all(jobs);
  const l = out.getChannelData(0),
    r = out.getChannelData(1);
  let peak = 0,
    difference = 0,
    loud = 0,
    quiet = 0,
    tail = 0;
  for (let i = 0; i < l.length; i++) {
    if (!Number.isFinite(l[i]) || !Number.isFinite(r[i])) throw Error('Non-finite stereo output');
    const t = i / out.sampleRate;
    const a = Math.max(Math.abs(l[i]), Math.abs(r[i]));
    peak = Math.max(peak, a);
    difference += Math.abs(l[i] - r[i]);
    if (t >= 3.2 && t < 4.5) loud += a * a;
    if (t >= 5.2 && t < 6.5) quiet += a * a;
    if (t >= 7.1) tail = Math.max(tail, a);
  }
  return {
    initial,
    arrivals,
    peak,
    stereo: difference / l.length,
    tail,
    quiet,
    loud,
    timed: !!clock.interrupt,
  };
}

const { home, close } = await serve();
try {
  for (const engine of (process.env.ENGINES || 'chromium,webkit,firefox').split(',')) {
    const b = await launch(engine);
    try {
      for (const rate of [44100, 48000]) {
        const page = await b.newPage({ reducedMotion: 'reduce' });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(installOffline, rate);
        await page.goto(home);
        const data = await page.evaluate(render);
        assert.deepEqual(errors, []);
        assert(data.initial > 0 && data.initial <= 22, 'Opening source budget exceeded');
        assert(data.arrivals > 0 && data.arrivals <= 19, 'Only the final chord should be started');
        assert(data.peak > 0.02 && data.peak < 0.9, 'Peak outside headroom budget');
        assert(data.stereo > 0.0001, 'Missing stereo image');
        if (data.timed) {
          assert(data.quiet < data.loud * 0.02 && data.quiet > 0, 'Unexpected volume curve');
          assert(data.tail < 0.00001, 'Output continued after sound off');
        }
        console.log(
          engine,
          rate + ' Hz',
          (20 * Math.log10(data.peak)).toFixed(2) + ' dBFS peak',
          data.timed ? 'with timed gestures' : 'static mix'
        );
        await page.close();
      }
    } finally {
      await b.close();
    }
  }
} finally {
  close();
}
