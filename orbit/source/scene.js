import { keyboardFocus } from './focus.js';
import { $, worlds, ringed, trigger, nextFrame, reducedData } from './scene/config.js';
import { early, advance, mix, approach, clamp } from './scene/math.js';
import { createRenderer } from './scene/renderer.js';
import { createStars } from './scene/stars.js';
import { createEffects } from './scene/effects.js';
import { updateSky } from './scene/assets.js';

import { createRotation } from './scene/rotation.js';
import { createGestures } from './scene/gestures.js';
import { depart, redirect, sampleJourney } from './scene/journey.js';

const root = document.documentElement,
  shell = $('shell'),
  system = $('system'),
  planet = $('planet');
const sky = $('sky');
const major = $('major'),
  minor = $('minor');
const selectButtons = Array.from(document.querySelectorAll('.picker button'));
const mot = window.matchMedia('(prefers-reduced-motion: reduce)');
const small = window.matchMedia('(max-width: 760px), (max-aspect-ratio: 4/5)');
const view = {
  idx: 0,
  ride: null,
  paused: mot.matches,
  focused: false,
  zoom: 1,
  zoomTarget: 1,
  screenW: 0,
  screenH: 0,
  fitX: 0,
  fitY: 0,
  radius: 0,
  visibleRadius: 0,
  mx: 0,
  my: 0,
};
const rotation = createRotation();
let time = 0,
  px = 0,
  py = 0,
  baseX = 0,
  baseY = 0,
  full = 0,
  hover = 0,
  hTarget = 0,
  hovered = -1;
let needPaint = true;
let frameID = 0,
  lastTime = 0,
  nextTick = 0,
  idleTimer = 0,
  frozen = document.hidden;
let priorRatio = 0,
  priorTier = small.matches,
  density;
const stars = createStars();
const effects = createEffects(wake, () => view.paused);
const { burst } = effects;
function pixelRadius(world = view.idx, zoom = view.zoomTarget) {
  const r = view.focused ? Math.min(view.screenH * 0.339, view.screenW * 0.325) : view.radius;
  const wideScale = world === 3 && !view.focused ? (priorTier && view.screenH > 540 ? 0.93 : 0.805) : 1;
  return Math.max(1, r * wideScale * zoom * clamp(devicePixelRatio || 1, 1, 4));
}
const renderer = createRenderer({
  wake,
  reveal: effects.revealSurface,
  desiredRadius: pixelRadius,
  isPaused: () => view.paused,
  isZoomed: () => view.zoomTarget > 1.05,
});
const { prepare, settle: settleResolution, start } = renderer;
const gestures = createGestures({
  view,
  rotation,
  renderer,
  wake,
  paint: () => {
    needPaint = true;
  },
  travel,
  magnify,
  burst,
});
// Moving a window to a display with another pixel density need not
// change the shell's CSS dimensions. Re-arm the query on every change.
function watchDensity(ratio) {
  if (density?.removeEventListener) density.removeEventListener('change', resize);
  else density?.removeListener(resize);
  density = window.matchMedia('(resolution: ' + ratio + 'dppx)');
  if (density.addEventListener) density.addEventListener('change', resize);
  else density.addListener(resize);
}
function resize() {
  const w = shell.clientWidth,
    h = shell.clientHeight,
    ratio = devicePixelRatio || 1;
  if (
    !w ||
    !h ||
    (view.screenW === w && view.screenH === h && priorRatio === ratio && priorTier === small.matches)
  )
    return;
  if (priorRatio !== ratio) watchDensity(ratio);
  view.screenW = w;
  view.screenH = h;
  priorRatio = ratio;
  priorTier = small.matches;
  view.radius = Math.max(1, planet.offsetWidth / 5);
  baseX = planet.offsetLeft;
  baseY = planet.offsetTop;
  view.fitX = baseX;
  view.fitY = baseY;
  updateSky(view.focused);
  stars.resize(w, h);
  effects.resize(w, h, priorTier);
  if (renderer.started || view.paused) settleResolution();
  needPaint = true;
  wake();
}
function selectDestination(i) {
  $('planetName').textContent = worlds[i].name;
  selectButtons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
}
function commit(i) {
  view.idx = i;
  rotation.reset();
  view.zoomTarget = 1;
  view.zoom = 1;
  root.dataset.world = selectButtons[i].dataset.world;
  reflectZoom(false);
  effects.clearStarlight();
  renderer.select(i);
  $('current-world').textContent = 'Selected planet ' + worlds[i].name;
  trigger('orbit-world', i);
  needPaint = true;
}
function travel(n, warp = false) {
  const i = (n + worlds.length) % worlds.length;
  const launchCharge = warp ? gestures.charging : 0;
  // A new selection consumes the hold or drag. The old pointer/key release
  // must not produce another tap or keep the next planet in drag mode.
  gestures.cancelGesture();
  if (i === view.idx && !view.ride) {
    renderer.retry();
    resetView();
    burst(view.fitX - view.radius * 0.58, view.fitY - view.radius * 0.8, 22, 1.6);
    return;
  }
  if (view.ride?.to === i) return;
  selectDestination(i);
  if (view.paused) {
    view.ride = null;
    commit(i);
    wake();
    return;
  }
  // The picker responds and the selected map starts loading on this event.
  prepare(i, true);
  const now = performance.now();
  effects.fade();
  if (view.ride && !view.ride.switched) {
    if (i === view.idx) trigger('orbit-cancel');
    redirect(view.ride, i, view.idx, now);
    return;
  }
  if (view.ride) trigger('orbit-cancel');
  const { flight, cue } = depart(now, i, warp, launchCharge, view.ride);
  view.ride = flight;
  trigger('orbit-jump', cue);
  wake();
}
let priorPose, priorSky, priorOpacity;
function tick(now) {
  frameID = 0;
  if (frozen || document.hidden) return;
  renderer.observe(now);
  const delta = lastTime ? now - lastTime : 16;
  const turning = gestures.takeTurn(now);
  const moving =
    turning ||
    view.ride ||
    gestures.holding ||
    Math.abs(full - (view.focused ? 1 : 0)) > 0.001 ||
    Math.abs(view.zoom - view.zoomTarget) > 0.001;
  const parallax = Math.abs(view.mx - px) + Math.abs(view.my - py) + Math.abs(hover - hTarget) > 0.001;
  const period = moving
    ? 0
    : effects.moving || stars.moving || parallax
      ? 1000 / 60
      : renderer.idleInterval;
  if (!view.paused && !needPaint && !renderer.due(now) && early(nextTick, now, period)) {
    schedule(period);
    return;
  }
  nextTick = advance(nextTick, now, period);
  const dt = clamp(delta, 0, 125) * 0.001;
  lastTime = now;
  const quiet = view.paused;
  if (!quiet) time += dt;
  const ease = quiet ? 1 : 1 - Math.exp(-dt * 5.7);
  px = approach(px, quiet ? 0 : view.mx, ease);
  py = approach(py, quiet ? 0 : view.my, ease);
  hover = approach(hover, hTarget, ease);
  const initialZoom = view.zoom;
  view.zoom = approach(view.zoom, view.zoomTarget, ease);
  // The debounced upload may have run partway through the zoom. Once the
  // final viewport is known, reclaim the pixels outside its clipped edges.
  if (!quiet && initialZoom < view.zoomTarget - 0.006 && view.zoom >= view.zoomTarget - 0.006)
    settleResolution();
  const before = full;
  full = mix(full, view.focused ? 1 : 0, ease);
  if (Math.abs(before - full) < 0.0006 && Math.abs(full - (view.focused ? 1 : 0)) < 0.01)
    full = view.focused ? 1 : 0;
  if ((full === 0 || full === 1) && before !== full) settleResolution();
  if (!gestures.dragging && !quiet) rotation.coast(dt, hover);
  const charging = gestures.update(now);
  let swell = quiet ? 0 : charging;
  let strength = swell * 0.4,
    stage = swell * 0.18,
    shrink = 1;
  if (view.ride) {
    const progress = sampleJourney(view.ride, now);
    if (progress.crossing) {
      if (view.ride.to !== view.idx) commit(view.ride.to);
      view.ride.switched = true;
    }
    ({ swell, strength, stage, shrink } = progress);
    if (progress.done) view.ride = null;
  }
  gestures.reportMotion(now);
  const fieldScale = 1 + strength * 0.25;
  // Re-compositing a moving full-screen texture can cost more than drawing
  // the planet on software GL. Keep the warp, but drop parallax under load.
  const skyPose =
    renderer.constrained && !view.ride && !strength
      ? 'none'
      : 'translate3d(' + px * 7 + 'px,' + py * 7 + 'px,0) scale(' + fieldScale + ')';
  if (skyPose !== priorSky) {
    sky.style.transform = skyPose;
    priorSky = skyPose;
  }
  const rFull = Math.min(view.screenH * 0.339, view.screenW * 0.325);
  const tight = priorTier && view.screenH > 540;
  const wideRing = view.idx === 3 && !tight;
  const safeOffset = wideRing ? 0.028 * view.screenW : 0;
  const wideScale = wideRing ? 0.805 : view.idx === 3 ? 0.93 : 1;
  const anchorX = mix(baseX + safeOffset, view.screenW * 0.5, full);
  const anchorY = mix(baseY, view.screenH * 0.49, full);
  const driftX = view.radius * 0.055,
    driftY = view.radius * 0.042;
  view.fitX = anchorX + px * driftX;
  view.fitY = anchorY + py * driftY;
  const baseScale = mix(wideScale, rFull / view.radius, full);
  const zoomScale = baseScale * view.zoom * (1 + hover * 0.012 + swell * 0.043);
  const journey = quiet ? 1 : 0.38 + 0.62 * shrink;
  view.visibleRadius = view.radius * zoomScale * journey;
  const opacity = Math.min(1, shrink * 1.25);
  if (opacity !== priorOpacity) {
    system.style.opacity = String(opacity);
    priorOpacity = opacity;
  }
  const pose =
    'translate3d(' +
    (view.fitX - baseX) +
    'px,' +
    (view.fitY - baseY) +
    'px,0) scale(' +
    zoomScale * journey +
    ')';
  if (pose !== priorPose) {
    system.style.transform = pose;
    priorPose = pose;
  }
  const off = quiet ? 0 : time;
  major.style.transform =
    'translate(-50%,-50%) translate3d(' +
    view.radius * (px * 0.074 + 0.064 * Math.sin(off * 0.12)) +
    'px,' +
    view.radius * (py * 0.081 + 0.069 * Math.sin(off * 0.08)) +
    'px,0) rotate(' +
    (-4 + px * 6) +
    'deg)';
  minor.style.transform =
    'translate(-50%,-50%) translate3d(' +
    view.radius * (-px * 0.056 - 0.079 * Math.sin(off * 0.071)) +
    'px,' +
    view.radius * (-py * 0.051 + 0.094 * Math.sin(off * 0.14)) +
    'px,0) rotate(-18deg)';
  const ambient = quiet ? 0 : Math.sin(time * 0.16) * 0.006;
  const w = worlds[view.idx];
  stars.draw(time, px, py, quiet, renderer.constrained);
  renderer.draw(
    {
      now,
      paused: view.paused,
      world: view.idx,
      spin: rotation.spin,
      time,
      active: turning,
      angle: w.roll + rotation.roll + px * 0.017 + ambient,
      tilt: clamp(w.incline + rotation.pitch + py * 0.023 + ambient, 0.065, 0.99),
      sun: w.sun - px * 0.025 + py * 0.05 - hover * 0.065,
      rings: ringed(view.idx),
      // Bound all possible pointer positions even between two idle paints.
      // Hover and charging only enlarge the planet. Crop at the smaller scale.
      x: anchorX + driftX,
      y: anchorY + driftY,
      radius: view.radius * baseScale * Math.min(view.zoom, view.zoomTarget),
      pixelRadius: pixelRadius(),
      width: view.screenW + 2 * driftX,
      height: view.screenH + 2 * driftY,
      transition: !!view.ride || (full > 0 && full < 1) || view.zoom > view.zoomTarget + 0.005,
    },
    needPaint
  );
  needPaint = false;
  effects.foreground(dt, strength, stage, now, view.visibleRadius, {
    time,
    paused: view.paused,
    idx: view.idx,
    fitX: view.fitX,
    fitY: view.fitY,
  });
  if (!quiet || view.ride || gestures.holding) schedule(period);
}
// Sleep between idle frames on high-refresh screens. Input, asset arrivals
// and resizes always preempt the timeout. rAF still owns every paint.
function schedule(period) {
  if (frameID || frozen || document.hidden) return;
  if (period > 50 && !gestures.dragging && !effects.moving && !stars.moving) {
    const delay = nextTick - performance.now() - 7;
    if (delay > 6) {
      idleTimer = setTimeout(wake, delay);
      return;
    }
  }
  wake();
}
function wake() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = 0;
  }
  if (!frameID && !frozen && !document.hidden) frameID = requestAnimationFrame(tick);
}
const zoomReadout = $('zoom-level');
let readoutTimer;
const maxZoom = () => (view.focused ? 2.2 : small.matches ? 1.32 : 1.31);
function reflectZoom(announce = true) {
  $('zoom-in').setAttribute('aria-disabled', String(view.zoomTarget >= maxZoom()));
  $('zoom-out').setAttribute('aria-disabled', String(view.zoomTarget <= 0.67));
  clearTimeout(readoutTimer);
  zoomReadout.classList.remove('show');
  if (!view.focused || !announce) return;
  zoomReadout.textContent = view.zoomTarget.toFixed(2) + '×';
  zoomReadout.classList.add('show');
  readoutTimer = setTimeout(() => zoomReadout.classList.remove('show'), 1350);
}
function resetView() {
  rotation.reset();
  view.zoomTarget = 1;
  reflectZoom();
  settleResolution();
  needPaint = true;
  wake();
}
function magnify(value) {
  const next = clamp(value, 0.67, maxZoom());
  if (view.zoomTarget === next) return;
  // When paused, shrinking a clipped surface must expose its margins
  // immediately, before the delayed allocation at the final zoom level.
  if (next < view.zoomTarget) needPaint = true;
  view.zoomTarget = next;
  if (!renderer.started) start();
  reflectZoom();
  settleResolution();
  wake();
}
function immersive(on) {
  if (view.focused === on) return;
  gestures.cancelGesture();
  view.focused = on;
  if (on) updateSky(true);
  if (on && !renderer.started) start();
  shell.classList.toggle('immersive', on);
  $('identity').inert = on;
  const label = on ? 'Return to links' : 'Enter immersive view';
  $('expand').title = label;
  $('expand').setAttribute('aria-label', label);
  $('expand').setAttribute('aria-pressed', String(on));
  if (!on) view.zoomTarget = 1;
  reflectZoom(false);
  if (on && scrollY > 0) window.scrollTo(0, 0);
  if (!on && $('view-controls').contains(document.activeElement))
    $('expand').focus({ preventScroll: true });
  resize();
  needPaint = true;
  wake();
}
window.addEventListener(
  'pointermove',
  (e) => {
    if (view.paused || (!gestures.dragging && e.pointerType === 'touch')) return;
    const y = e.clientY + window.scrollY;
    view.mx = clamp((2 * e.clientX) / view.screenW - 1, -1, 1);
    view.my = clamp((2 * y) / view.screenH - 1, -1, 1);
    if (!renderer.constrained) effects.trail(e.clientX, y, time);
    wake();
  },
  { passive: true }
);
document.addEventListener('pointerleave', () => {
  view.mx = view.my = 0;
  if (!view.paused) wake();
});
$('zoom-in').addEventListener('click', () => magnify(view.zoomTarget + 0.15));
$('zoom-out').addEventListener('click', () => magnify(view.zoomTarget - 0.15));
$('reset').addEventListener('click', resetView);
$('pause').addEventListener('click', () => setPaused(!view.paused));
$('expand').addEventListener('click', () => immersive(!view.focused));
$('home').addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
  e.preventDefault();
  immersive(false);
  travel(0);
});
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.altKey || e.ctrlKey || e.target?.matches('input,textarea,[contenteditable]')) return;
  if (e.key === 'Escape') {
    gestures.cancelGesture();
    immersive(false);
    resetView();
    return;
  }
  if (e.key === 'Tab') gestures.cancelKey();
  if (gestures.dragging) return;
  if (e.target !== document.body && !e.target.closest('#gesture,.picker,#view-controls,#expand')) return;
  if (e.code === 'KeyP' && !e.repeat) {
    setPaused(!view.paused);
  } else if (e.code === 'Space' && !e.target.closest('button, a')) {
    e.preventDefault();
    gestures.keydown(e);
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    if (!e.repeat) {
      const n = ((view.ride?.to ?? view.idx) + (e.key === 'ArrowLeft' ? 3 : 1)) % 4;
      travel(n);
      if (e.target.closest('.picker')) selectButtons[n].focus();
    }
  } else if (e.key === '+' || e.key === '=') magnify(view.zoomTarget + 0.15);
  else if (e.key === '-') magnify(view.zoomTarget - 0.15);
  else if (!e.repeat && e.key === '0') resetView();
  else if (!e.repeat && /^[1-4]$/.test(e.key)) travel(Number(e.key) - 1);
});
selectButtons.forEach((btn, i) => {
  btn.addEventListener('click', () => travel(i));
  btn.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    $('planetName').textContent = worlds[i].name;
    prepare(i);
  });
  btn.addEventListener(
    'pointerdown',
    () => {
      if (i !== view.idx) prepare(i);
    },
    { passive: true }
  );
  btn.addEventListener('focus', () => {
    if (keyboardFocus(btn)) prepare(i);
  });
  btn.addEventListener('pointerleave', () => {
    $('planetName').textContent = worlds[view.ride?.to ?? view.idx].name;
  });
});
document.querySelectorAll('.entry').forEach((a, i) => {
  function light() {
    if (hovered === i) return;
    hovered = i;
    hTarget = 1;
    const icon = a.querySelector('svg').getBoundingClientRect();
    burst(icon.x + icon.width * 0.5, icon.y + scrollY + icon.height * 0.5, 9, 0.42);
    trigger('orbit-hover', i);
  }
  function dim() {
    if (hovered !== i) return;
    hovered = -1;
    hTarget = 0;
    trigger('orbit-hover', -1);
    if (!view.paused) wake();
  }
  a.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') light();
  });
  a.addEventListener('pointerleave', dim);
  a.addEventListener('focusin', (e) => {
    if (keyboardFocus(e.target)) light();
  });
  a.addEventListener('focusout', (e) => {
    if (!a.contains(e.relatedTarget)) dim();
  });
});
function cancel() {
  gestures.cancel();
  view.mx = view.my = 0;
  if (hovered !== -1) {
    hovered = -1;
    hTarget = 0;
    trigger('orbit-hover', -1);
  }
}
window.addEventListener('blur', cancel);
function suspend() {
  frozen = true;
  cancel();
  cancelAnimationFrame(frameID);
  clearTimeout(idleTimer);
  frameID = idleTimer = 0;
}
function resume() {
  if (!frozen || document.hidden) return;
  frozen = false;
  lastTime = nextTick = 0;
  resize();
  renderer.resetTiming();
  needPaint = true;
  wake();
}
document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()));
window.addEventListener('pagehide', suspend);
window.addEventListener('pageshow', resume);
function setPaused(value) {
  view.paused = value;
  $('pause').setAttribute('aria-pressed', String(view.paused));
  $('pause').title = view.paused ? 'Resume motion' : 'Pause motion';
  $('pause').setAttribute('aria-label', $('pause').title);
  shell.classList.toggle('paused', view.paused);
  if (view.paused) {
    trigger('orbit-cancel');
    cancel();
    effects.reset();
    stars.clear();
    if (view.ride && !view.ride.switched && view.ride.to !== view.idx) commit(view.ride.to);
    view.ride = null;
    if (!renderer.started) renderer.select(view.idx, true);
  } else start();
  lastTime = nextTick = 0;
  // A still gets full resolution. Resume with the previous motion budget.
  renderer.resetTiming(true);
  needPaint = true;
  wake();
}
const syncMotion = () => setPaused(mot.matches);
if (mot.addEventListener) mot.addEventListener('change', syncMotion);
else mot.addListener(syncMotion);
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(shell);
// Claim the first animation frame for the planet before resize schedules
// any background work. Never block parsing on WebGL context creation.
nextFrame().then(() => {
  if (!view.paused && !reducedData) start();
});
resize();
if (view.paused) setPaused(true);
else renderer.select(0, true);
effects.beginStarlight(0, view.paused);

root.classList.add('has-scene');
