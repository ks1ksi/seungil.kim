import { $, trigger, worlds } from './config.js';
import { clamp } from './math.js';

// A single hold can be owned by Space, the warp button or the planet.
// Releasing a pinch or losing pointer capture must never synthesize a tap.
export function createGestures({ view, rotation, renderer, wake, paint, travel, magnify, burst }) {
  const shell = $('shell'),
    target = $('gesture'),
    meter = $('meter'),
    charge = $('charge');
  const warpButton = $('warp');
  const { prepare, settle: settleResolution, start } = renderer;
  let dragging = false,
    press = null,
    charging = 0,
    moved = false;
  const CHARGE_DELAY_MS = 105,
    CHARGE_MS = 600;
  function inputTime(e) {
    const now = performance.now();
    // Ignore timestamps from a different clock origin.
    return Math.abs(e.timeStamp - now) < 1000 ? e.timeStamp : now;
  }
  function beginCharge(x, y, kind, at) {
    press = { x, y, at, eligible: true, kind };
    const rect = shell.getBoundingClientRect();
    charge.style.left = x - rect.x + 'px';
    charge.style.top = y - rect.y + 'px';
    wake();
  }
  function releaseCharge() {
    if (!press?.eligible) return;
    if (press.primed) trigger('orbit-charge', false);
    charging = 0;
    press.eligible = false;
    charge.style.opacity = '0';
    meter.style.strokeDashoffset = '1';
  }
  // The key/pointer can be released after the threshold but before the next
  // animation frame. Use the input timestamp rather than add another timer.
  function finishHold(e) {
    if (!press?.eligible || inputTime(e) - press.at < CHARGE_DELAY_MS + CHARGE_MS) return false;
    charging = 1;
    travel(view.idx + 1, true);
    return true;
  }
  const fingers = new Map();
  let pinch = 0,
    initial = 0,
    previous = 0,
    grabbed = false,
    wasPinch = false;
  // Ignore automatic spin and tap impulses. Sample the hand-driven turn and its
  // inertia on the existing frame loop, sending a final zero even if it sleeps.
  let handTurn = false,
    lastMotion = 0,
    sentSpeed = 0,
    sentPan = 0,
    sentZoom = 1,
    sentFocus = false,
    stopTimer;
  // During a paused drag the frame loop sleeps between pointer events. Stop
  // the wind sound even if the finger stays down after motion has ceased.
  function checkPausedTurn() {
    stopTimer = null;
    if (!view.paused || !dragging || !sentSpeed) return;
    const now = performance.now();
    if (now - previous > 90) reportMotion(now);
    else stopTimer = setTimeout(checkPausedTurn, 100 - (now - previous));
  }
  function reportMotion(now) {
    if (!handTurn && !sentSpeed && sentZoom === view.zoomTarget && sentFocus === view.focused) return;
    if (dragging && now - previous > 90) handTurn = false;
    let speed = handTurn
      ? Math.min(1, Math.abs(rotation.velocity) * 1.5 + Math.abs(rotation.rollVelocity) * 0.45)
      : 0;
    if (speed < 0.025) {
      handTurn = false;
      speed = 0;
    }
    const settled = Math.abs(view.zoom - view.zoomTarget) < 0.001;
    const level = settled ? view.zoomTarget : view.zoom;
    const pan = speed ? clamp(-rotation.velocity + 0.14 * rotation.rollVelocity, -0.55, 0.55) : 0;
    const stopped = sentSpeed > 0 && !speed;
    if (sentFocus === view.focused && !stopped) {
      if (now - lastMotion < 50 && (!view.paused || dragging)) return;
      const zoomChanged = settled ? level !== sentZoom : Math.abs(level - sentZoom) >= 0.005;
      if (!zoomChanged && Math.abs(pan - sentPan) < 0.04 && Math.abs(speed - sentSpeed) < 0.025) return;
    }
    if (view.paused && speed && !stopTimer) stopTimer = setTimeout(checkPausedTurn, 100);
    sentSpeed = speed;
    sentPan = pan;
    sentZoom = level;
    sentFocus = view.focused;
    lastMotion = now;
    trigger('orbit-motion', { speed, pan, zoom: level, immersive: view.focused });
  }
  function capture(element, id) {
    // A platform gesture may already have cancelled this pointer. Window
    // release listeners below still clean up if capture is unavailable.
    try {
      element.setPointerCapture(id);
    } catch {
      // The window-level completion listeners remain installed.
    }
  }
  function distance() {
    const [a, b] = fingers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || view.ride || fingers.size >= 2 || (press && press.kind !== 'planet')) return;
    const x = e.clientX,
      y = e.clientY;
    if (!renderer.started) start();
    capture(target, e.pointerId);
    fingers.set(e.pointerId, { x, y });
    if (fingers.size === 1) {
      previous = inputTime(e);
      grabbed = false;
      wasPinch = false;
      dragging = true;
      rotation.stop();
      beginCharge(x, y, 'planet', previous);
      shell.classList.add('is-dragging');
    } else if (fingers.size === 2) {
      releaseCharge();
      rotation.stop();
      wasPinch = true;
      pinch = Math.max(1, distance());
      initial = view.zoomTarget;
    }
  });
  target.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId) || !press) return;
    const x = e.clientX,
      y = e.clientY,
      p = fingers.get(e.pointerId);
    // Measure the full displacement once the gesture leaves the tap dead zone.
    if (fingers.size === 1 && !grabbed && Math.hypot(x - press.x, y - press.y) < 5) return;
    const dx = x - p.x,
      dy = y - p.y;
    p.x = x;
    p.y = y;
    if (fingers.size > 1) {
      magnify((initial * distance()) / pinch);
      return;
    }
    if (!grabbed) {
      releaseCharge();
      grabbed = true;
    }
    const now = inputTime(e),
      elapsed = clamp((now - previous) / 1000, 0.001, 0.066);
    previous = now;
    rotation.move(
      dx,
      dy,
      elapsed,
      view.visibleRadius || view.radius * view.zoom,
      worlds[view.idx].incline,
      renderer.live
    );
    moved = handTurn = true;
    if (view.paused) paint();
    wake();
  });
  function drop(e) {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) {
      const point = fingers.values().next().value;
      if (press) {
        press.x = point.x;
        press.y = point.y;
      }
      grabbed = false;
      previous = inputTime(e);
      return;
    }
    const now = performance.now();
    if (view.paused || e.type !== 'pointerup' || now - previous > 90) rotation.stop();
    if (press && !grabbed && !wasPinch && e.type === 'pointerup') {
      if (finishHold(e)) return;
      burst(e.clientX, e.clientY - shell.getBoundingClientRect().top, 29, 1.35);
      if (!view.paused) {
        rotation.rollVelocity = 0.26;
        rotation.velocity = -0.084;
      }
      trigger('orbit-note', view.idx + 1);
    }
    releaseCharge();
    press = null;
    dragging = moved = false;
    if (view.paused || e.type !== 'pointerup' || !grabbed) {
      handTurn = false;
      reportMotion(now);
    }
    shell.classList.remove('is-dragging');
    if (e.pointerType === 'touch') view.mx = view.my = 0;
    settleResolution();
  }
  target.addEventListener('lostpointercapture', drop);
  window.addEventListener('pointerup', drop, true);
  window.addEventListener('pointercancel', drop, true);
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  target.addEventListener(
    'wheel',
    (e) => {
      if (!e.deltaY || e.ctrlKey || e.metaKey || (!view.focused && view.screenH > innerHeight + 4))
        return;
      e.preventDefault();
      const factor = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? view.screenH : 1;
      magnify(view.zoomTarget * Math.exp(-clamp(e.deltaY * factor, -130, 130) * 0.0014));
    },
    { passive: false }
  );
  warpButton.addEventListener('pointerdown', (e) => {
    if (e.button || view.ride || dragging || press) return;
    capture(warpButton, e.pointerId);
    const bounds = warpButton.getBoundingClientRect();
    beginCharge(e.clientX, e.clientY - 45, 'button', inputTime(e));
    press.pointerId = e.pointerId;
    press.bounds = bounds;
  });
  for (const type of ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
    const receiver = type === 'lostpointercapture' ? warpButton : window;
    receiver.addEventListener(type, (e) => {
      if (press?.kind !== 'button' || e.pointerId !== press.pointerId) return;
      // Explicit pointer capture also delivers releases outside the button.
      const { left, right, top, bottom } = press.bounds;
      const inside = e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom;
      if (e.type === 'pointermove' && inside) return;
      if (e.type === 'pointerup' && inside) travel(view.idx + 1, true);
      else cancelGesture();
    });
  }
  warpButton.addEventListener('click', (e) => {
    if (!e.detail && !view.ride) travel(view.idx + 1, true);
  });
  function cancelGesture() {
    const owner = press;
    releaseCharge();
    press = null;
    if (owner?.kind === 'button' && warpButton.hasPointerCapture?.(owner.pointerId)) {
      warpButton.releasePointerCapture(owner.pointerId);
    }
    if (!dragging) return;
    const captured = [...fingers.keys()];
    rotation.stop();
    dragging = moved = false;
    fingers.clear();
    for (const id of captured) if (target.hasPointerCapture?.(id)) target.releasePointerCapture(id);
    shell.classList.remove('is-dragging');
  }
  function cancel() {
    cancelGesture();
    rotation.stop();
    handTurn = false;
    reportMotion(performance.now());
  }
  function update(now) {
    if (press && press.eligible && !view.ride) {
      const t = clamp((now - press.at - CHARGE_DELAY_MS) / CHARGE_MS, 0, 1);
      if (t > 0.24 && !press.primed) {
        press.primed = true;
        trigger('orbit-charge', true);
        prepare((view.idx + 1) % 4);
      }
      charging = t;
      charge.style.opacity = String(Math.min(1, t * 8));
      meter.style.strokeDashoffset = String(1 - t);
      if (t >= 1) {
        travel(view.idx + 1, true);
      }
    }
    return charging;
  }
  function keydown(e) {
    if (!e.repeat && !view.ride && !press)
      beginCharge(view.fitX, view.fitY - window.scrollY, 'key', inputTime(e));
  }
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && press?.kind === 'key' && !finishHold(e)) cancelGesture();
  });

  return {
    update,
    keydown,
    reportMotion,
    cancel,
    cancelGesture,
    cancelKey() {
      if (press?.kind === 'key') cancelGesture();
    },
    get charging() {
      return charging;
    },
    get holding() {
      return !!press?.eligible;
    },
    get dragging() {
      return dragging;
    },
    // A new input still needs to reach the screen if the previous render
    // stalled for longer than the idle pointer grace period.
    takeTurn(now) {
      const active = dragging ? grabbed && (moved || now - previous < 90) : rotation.turning;
      moved = false;
      return active;
    },
  };
}
