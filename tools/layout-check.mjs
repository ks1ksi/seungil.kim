import assert from 'node:assert/strict';
import { serve, launch } from './harness.mjs';

// CSS viewports only, not emulations of the mobile hardware.
// Include both sides of each breakpoint, the precise 4:5 threshold,
// very short landscape windows and 150% / 200% text-only zoom.
const sizes = [
  [220, 414],
  [240, 320],
  [280, 653],
  [320, 480],
  [320, 568],
  [320, 640],
  [360, 760],
  [375, 667],
  [375, 790],
  [390, 844],
  [393, 852],
  [412, 915],
  [430, 932],
  [500, 500],
  [512, 1024],
  [540, 960],
  [550, 360],
  [551, 320],
  [568, 320],
  [667, 375],
  [740, 360],
  [760, 414],
  [760, 540],
  [760, 541],
  [761, 541],
  [761, 620],
  [761, 768],
  [768, 900],
  [768, 1024],
  [800, 1000],
  [801, 1000],
  [812, 375],
  [844, 390],
  [882, 390],
  [900, 412],
  [900, 541],
  [944, 690],
  [1024, 600],
  [1024, 768],
  [1024, 1366],
  [1080, 810],
  [1081, 712],
  [1133, 744],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
  [3840, 2160],
];
async function check(b, home, size) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  try {
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', { value: { saveData: true } });
      window.Worker = null;
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl' ? null : get.call(this, type, ...args);
      };
    });
    await p.goto(home);
    await p.evaluate(() => document.fonts.ready);
    if (+size !== 16) await p.addStyleTag({ content: ':root{font-size:' + size + 'px!important}' });
    for (const focus of [false, true]) {
      if (focus) await p.evaluate(() => document.querySelector('#expand').click());
      for (const [w, h] of sizes) {
        await p.setViewportSize({ width: w, height: h });
        const report = await p.evaluate(async () => {
          scrollTo(0, 0);
          await new Promise((r) => requestAnimationFrame(r));
          await document.fonts.ready;
          let issues = [];
          const visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
          const label = (e) => e.id || e.dataset.world || e.textContent.replace(/\s/g, '').slice(0, 10);
          const rect = (e) => e.getBoundingClientRect();
          let els = [
            ...document.querySelectorAll(
              'header a,header button,#view-controls button,footer button,.location,.hint>span,.planet-label'
            ),
          ];
          if (!document.querySelector('#shell.immersive'))
            els.push(...document.querySelectorAll('h1,.intro p,.entry a,#copy'));
          els = els.filter(visible);
          const offset = document.documentElement.scrollHeight - innerHeight;
          for (let i = 0; i < els.length; i++) {
            const a = els[i],
              r = rect(a);
            if (
              r.left < -0.9 ||
              r.right > innerWidth + 0.9 ||
              r.top < -0.9 ||
              r.bottom > innerHeight + offset + 0.9
            )
              issues.push(['clip', label(a)]);
            if (a.scrollWidth > a.clientWidth + 1 && a.clientWidth > 0 && a.tagName !== 'A')
              issues.push(['overflow', label(a), a.scrollWidth - a.clientWidth]);
            if (
              a.matches('a,button') &&
              r.y + r.height / 2 < innerHeight &&
              !a.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            )
              issues.push(['miss', label(a)]);
            for (let j = 0; j < i; j++) {
              const b = els[j],
                s = rect(b);
              let x = Math.min(s.right, r.right) - Math.max(s.left, r.left),
                y = Math.min(s.bottom, r.bottom) - Math.max(s.top, r.top);
              if (x > 1 && y > 1 && !a.contains(b) && !b.contains(a))
                issues.push(['hit', label(a), label(b), Math.round(x), Math.round(y)]);
            }
          }
          const panel = document.getElementById('volume-panel'),
            volume = document.getElementById('volume');
          panel.hidden = false;
          document.getElementById('volume-value').textContent = '100%';
          const box = rect(panel),
            slider = rect(volume);
          if (box.left < -0.9 || box.right > innerWidth + 0.9 || box.top < 0 || box.bottom > innerHeight)
            issues.push(['volume clipped', box.left, box.right]);
          if (
            slider.width < 44 ||
            ![0.1, 0.5, 0.9].every(
              (x) =>
                document.elementFromPoint(
                  slider.left + x * slider.width,
                  slider.top + slider.height / 2
                ) === volume
            )
          )
            issues.push(['volume blocked', slider.width]);
          for (const el of els) {
            const r = rect(el);
            if (
              el.matches('button,a') &&
              Math.min(r.right, box.right) > Math.max(r.left, box.left) + 1 &&
              Math.min(r.bottom, box.bottom) > Math.max(r.top, box.top) + 1
            )
              issues.push(['volume overlay', label(el)]);
          }
          panel.hidden = true;
          return { issues, offset };
        });
        const f = focus ? 'immersive' : 'normal';
        if (report.issues.length) errors.push({ w, h, f, size, issues: report.issues });
        if (focus && report.offset > 0) errors.push({ w, h, f, size, overscroll: report.offset });
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await p.close();
  }
}

const { home, close } = await serve();
try {
  for (const engine of (process.env.ENGINES || 'chromium,webkit,firefox').split(',')) {
    const browser = await launch(engine);
    try {
      for (const size of [16, 24, 32]) await check(browser, home, size);
      console.log(engine, sizes.length * 3 * 2, 'layouts passed');
    } finally {
      await browser.close();
    }
  }
} finally {
  close();
}
