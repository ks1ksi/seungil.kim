import { $, worlds, reducedData, lowMemory } from './config.js';
import { clamp, easing, randomSequence, tau } from './math.js';

export function createEffects(wake, isPaused) {
  const planet = $('planet'),
    front = $('dust').getContext('2d');
  const particles = [],
    lines = [],
    warpStars = [];
  const rng = randomSequence(1983);
  let screenW = 0,
    screenH = 0,
    priorTier = false,
    lastActivity = 0;
  for (let i = 0; i < 620; i++) {
    const a = rng() * tau;
    warpStars.push({
      x: Math.cos(a),
      y: Math.sin(a),
      p: rng(),
      z: 0.5 + rng() * 0.5,
      w: 0.4 + rng() * 1.2,
    });
  }
  function resize(w, h, compact) {
    if (!front) return;
    screenW = w;
    screenH = h;
    priorTier = compact;
    const dpr = Math.min(1.5, devicePixelRatio || 1, Math.sqrt((lowMemory ? 900000 : 2400000) / (w * h)));
    front.canvas.width = Math.round(w * dpr);
    front.canvas.height = Math.round(h * dpr);
    front.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function burst(x, y, n = 18, v = 1) {
    if (isPaused() || !front) return;
    for (let i = 0; i < n; i++) {
      const a = rng() * tau,
        s = (26 + rng() * 108) * v;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        size: rng() * 1.5 + 0.54,
        age: 0,
        life: 0.42 + rng() * 0.81,
      });
    }
    if (particles.length > 200) particles.splice(0, particles.length - 200);
    wake();
  }
  function trail(x, y, time) {
    if (!front || isPaused() || time - lastActivity < 0.017) return;
    lastActivity = time;
    lines.push({ x, y, t: time });
    if (lines.length > 19) lines.shift();
    if (rng() < 0.61) burst(x, y, 1, 0.28);
  }
  // The opening light has its own timeline. The HD image can appear on
  // the very first frame without cutting the star trails short.
  const GATHER_MS = 650,
    FADE_MS = 700;
  let starlight = null;
  function beginStarlight(idx, paused) {
    if (paused || !front || reducedData) {
      clearStarlight();
      return;
    }
    planet.classList.add('forming', 'glowing');
    const { sun } = worlds[idx];
    starlight = { x: -Math.cos(sun), y: -Math.sin(sun), start: performance.now(), end: null };
  }
  function clearStarlight() {
    starlight = null;
    planet.classList.remove('forming', 'glowing');
  }
  function revealSurface() {
    if (!starlight || starlight.end !== null) return;
    planet.classList.remove('forming');
    starlight.end = Math.max(performance.now(), starlight.start + GATHER_MS);
  }
  function streamStars(now, r, color, fitX, fitY) {
    const light = starlight;
    const age = Math.max(0, now - light.start);
    // If loading stalls, restore the inline image and settle the light.
    if (age > 3600 && light.end === null) revealSurface();
    const fading = light.end !== null && now >= light.end;
    const end = fading ? clamp((now - light.end) / FADE_MS, 0, 1) : 0;
    if (fading && planet.classList.contains('glowing')) planet.classList.remove('glowing');
    if (end === 1) {
      starlight = null;
      return;
    }
    const x = fitX + light.x * r,
      y = fitY + light.y * r;
    const span = Math.min(r * 2.9, Math.hypot(screenW, screenH) * 0.62);
    if (span <= 0) return;
    const falloff = front.createRadialGradient(x, y, 0, x, y, span);
    falloff.addColorStop(0, 'rgba(' + color + ',0)');
    falloff.addColorStop(0.075, '#f4fdff');
    falloff.addColorStop(0.33, 'rgba(' + color + ',.8)');
    falloff.addColorStop(1, 'rgba(' + color + ',0)');
    front.strokeStyle = front.fillStyle = falloff;
    front.lineCap = 'round';
    const count = priorTier ? 100 : 196;
    const travel = span * (1 - 0.54 * end);
    const flight = fading ? Math.max(0, light.end - light.start) : age;
    for (let layer = 0; layer < 4; layer++) {
      front.globalAlpha = (0.29 + layer * 0.15) * (1 - easing(end));
      front.lineWidth = 0.55 + layer * 0.27;
      front.beginPath();
      for (let j = layer; j < count; j += 4) {
        const s = warpStars[j];
        const speed = 0.00046 + s.z * 0.00051;
        // Stop emitting new streaks during the fade.
        const phase = ((s.p + flight * speed) % 1) + (age - flight) * speed;
        if (phase >= 1) continue;
        const head = travel * (1 - phase * phase);
        const length = span * (0.009 + 0.103 * s.z * s.z) * (0.42 + phase) * (0.57 + s.w * 0.46);
        const tail = head + Math.min(length, head * 0.9);
        const hx = x + s.x * head,
          hy = y + s.y * head;
        if (layer > 1) front.fillRect(hx - 0.85, hy - 0.85, 1.7, 1.7);
        front.moveTo(hx, hy);
        front.lineTo(x + s.x * tail, y + s.y * tail);
      }
      front.stroke();
    }
    front.globalAlpha = 1;
  }
  const warpPaths = Array.from({ length: 18 }, () => []);
  // Keep bounds in CSS pixels. Cursor trails typically touch just a small
  // patch of the foreground canvas. Warp and debut light cover the viewport.
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  function includeParticle(x, y) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  function foreground(dt, strength, stage, now, r, { time, paused, idx, fitX, fitY }) {
    if (!front) return;
    const color = worlds[idx].rgb;
    const active = (starlight || lines.length || particles.length || strength > 0) && !paused;
    if (right >= left) {
      // Pad for the longest sparkle arm, antialiasing and fractional DPR.
      front.clearRect(left - 8, top - 8, right - left + 16, bottom - top + 16);
      left = top = Infinity;
      right = bottom = -Infinity;
    }
    if (!active) return;
    if (starlight || strength > 0) {
      left = top = 0;
      right = screenW;
      bottom = screenH;
    }
    front.globalCompositeOperation = 'lighter';
    if (starlight) streamStars(now, r, color, fitX, fitY);
    while (lines.length && time - lines[0].t > 0.35) lines.shift();
    for (let i = 1; i < lines.length; i++) {
      const a = lines[i - 1],
        b = lines[i],
        k = 1 - (time - b.t) / 0.35;
      if ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 > 10000) continue;
      includeParticle(a.x, a.y);
      includeParticle(b.x, b.y);
      front.strokeStyle = 'rgba(' + color + ',' + 0.5 * k * k + ')';
      front.lineWidth = 0.32 + k * 1.14;
      front.beginPath();
      front.moveTo(a.x, a.y);
      front.lineTo(b.x, b.y);
      front.stroke();
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      const k = 1 - p.age / p.life;
      p.x += p.vx * dt * k;
      p.y += p.vy * dt * k;
      includeParticle(p.x, p.y);
      front.fillStyle = 'rgba(' + color + ',' + k + ')';
      const dim = p.size * k;
      front.fillRect(p.x - dim / 2, p.y - dim / 2, dim, dim);
      if (p.size > 1.55) {
        front.fillRect(p.x - dim * 1.8, p.y - 0.31, dim * 3.6, 0.62);
        front.fillRect(p.x - 0.31, p.y - dim * 1.8, 0.62, dim * 3.6);
      }
    }
    if (strength > 0) {
      const reach = Math.hypot(screenW, screenH) * 0.88;
      front.lineCap = 'round';
      const source = front.createRadialGradient(fitX, fitY, 0.1, fitX, fitY, reach * 0.67);
      source.addColorStop(0, 'rgba(' + color + ',' + 0.68 * strength * strength + ')');
      source.addColorStop(0.4, 'rgba(' + color + ',' + 0.1 * strength + ')');
      source.addColorStop(1, 'rgba(' + color + ',0)');
      front.fillStyle = source;
      front.fillRect(0, 0, screenW, screenH);
      // Batch trails by width and brightness instead of making hundreds of draws.
      const total = priorTier ? 300 : warpStars.length;
      for (let j = 0; j < total; j++) {
        const s = warpStars[j],
          f = (s.p + stage * s.z * 1.6) % 1;
        const z = reach * f * f;
        const b = z * (1 - 0.39 * strength * s.z);
        const bucket =
          Math.min(5, Math.floor(6 * s.z * clamp(4 * f, 0, 1))) * 3 +
          Math.min(2, Math.floor(s.w * (0.3 + f) * 1.6));
        warpPaths[bucket].push(fitX + b * s.x, fitY + b * s.y, fitX + z * s.x, fitY + z * s.y);
      }
      for (let j = 0; j < warpPaths.length; j++) {
        const points = warpPaths[j];
        if (!points.length) continue;
        front.strokeStyle = 'rgba(' + color + ',' + strength * (Math.floor(j / 3) + 0.5) * 0.13 + ')';
        front.lineWidth = 0.42 + 0.58 * (j % 3);
        front.beginPath();
        for (let k = 0; k < points.length; k += 4) {
          front.moveTo(points[k], points[k + 1]);
          front.lineTo(points[k + 2], points[k + 3]);
        }
        front.stroke();
        points.length = 0;
      }
    }
  }

  function fade() {
    if (!starlight) return;
    revealSurface();
    starlight.end = Math.min(starlight.end, performance.now());
  }
  function reset() {
    clearStarlight();
    particles.length = lines.length = 0;
  }
  return {
    resize,
    trail,
    burst,
    beginStarlight,
    clearStarlight,
    revealSurface,
    fade,
    reset,
    foreground,
    get moving() {
      return !!(starlight || lines.length || particles.length);
    },
  };
}
