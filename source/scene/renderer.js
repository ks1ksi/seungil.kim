import { $, lowMemory, reducedData, standalone, worlds } from './config.js';
import { advance, early, pi } from './math.js';
import { asset, load, atlas, cover, beltURL, createPoster, ImageLoadError } from './assets.js';
import { createGlobe } from './globe.js';
import { createSoftware } from './worker-client.js';
import { atlasTier, constrainedScale, createPacer, idleInterval as period } from './projection.js';

// Own all transitions between the inline preview, poster, worker and WebGL.
// Both the GL context and the requested map can change while an image decodes.
export function createRenderer({ wake, reveal, desiredRadius, isPaused, isZoomed }) {
  const canvas = $('globe'),
    planet = $('planet'),
    still = $('still');
  const software = createSoftware(wake);
  const showPoster = createPoster(reveal, desiredRadius);
  const pacer = createPacer();
  let scale = 1,
    globe = null,
    mode = 'initial',
    idx = 0,
    live = -1,
    spin = 0;
  let generation = 0,
    requested = 0,
    starting = false;
  let dirty = true,
    replan = true,
    timer,
    nextDraw = 0,
    loadedTier = null;
  const tier = (radius = desiredRadius()) =>
    atlasTier(radius, {
      lowMemory,
      reducedData,
      offline: standalone,
      maxTexture: globe?.maxTexture,
    });

  function invalidate() {
    dirty = true;
    wake();
  }

  async function surface(i, level = tier(), requestedTier = level) {
    const id = ++requested;
    const path = atlas(i, level);
    try {
      const [image] = await Promise.all([
        globe.has(path) ? null : load(path, live === i ? 'low' : 'high'),
        globe.prepare(i),
      ]);
      if (id !== requested || idx !== i || mode !== 'webgl') return;
      globe.useMap(path, image);
      live = i;
      loadedTier = level;
      invalidate();
      // A zoom or density change can finish while this first map is decoding.
      if (tier() !== requestedTier) settle();
    } catch (error) {
      if (id !== requested || idx !== i || mode !== 'webgl') return;
      // Do not discard a working surface for an optional detail upgrade.
      if (live === i) return;
      if (level === 'detail') {
        surface(i, 'hd', requestedTier);
        return;
      }
      if (level === 'hd' && !standalone) {
        surface(i, 'small', requestedTier);
        return;
      }
      if (error instanceof ImageLoadError) {
        planet.classList.remove('live');
        showPoster(i, true);
      } else fallback(error);
    }
  }

  function prepare(i, selected = false) {
    if (i === idx || (!selected && lowMemory)) return;
    const priority = selected ? 'high' : 'low';
    // Link during the flight. The actual switch awaits this same program.
    if (selected && mode === 'webgl') globe.prepare(i).catch(() => {});
    if (mode === 'software' || (isPaused() && mode === 'initial' && !reducedData))
      load(cover(i, desiredRadius(i, 1)), priority).catch(() => {});
    if (mode === 'webgl' || (mode === 'initial' && !isPaused() && (starting || selected))) {
      // Do not prefetch a large close-up only to reset zoom at the crossing.
      const path = atlas(i, tier(desiredRadius(i, 1)));
      if (!globe?.has(path)) load(path, priority).catch(() => {});
    }
  }

  function select(i, initial = false) {
    idx = i;
    spin = 0;
    live = -1;
    loadedTier = null;
    requested++;
    planet.classList.remove('live');
    still.style.transform = 'translateY(-50%)';
    showPoster(i, mode === 'software' || (mode === 'initial' && isPaused() && !reducedData));
    if (mode === 'software') software.select(i, desiredRadius(), spin, isZoomed());
    else if (mode === 'webgl') {
      if (software.ready) software.stop();
      surface(i);
    } else if (!initial && !starting && reducedData && !isPaused()) start();
    else if (starting) load(atlas(i, tier()), 'high').catch(() => {});
    replan = true;
    invalidate();
  }

  function retry() {
    if (!starting) {
      start();
      return;
    }
    if (mode === 'webgl' && (live !== idx || loadedTier !== tier())) surface(idx);
    if (mode === 'software' && !software.ready) select(idx);
  }

  function fallback(error) {
    if (error) console.warn('Using software planet renderer:', error.message);
    generation++;
    globe?.dispose();
    globe = null;
    mode = 'software';
    const angle = spin;
    requested++;
    live = -1;
    planet.classList.remove('live');
    showPoster(idx, true);
    software.select(idx, desiredRadius(), angle, isZoomed());
    invalidate();
  }

  async function initialize() {
    const epoch = ++generation;
    try {
      const candidate = createGlobe(canvas);
      if (!candidate) {
        fallback();
        return;
      }
      globe = candidate;
      const shader = standalone
        ? $('orbit-shader').textContent
        : fetch(asset('planet.frag')).then((r) => {
            if (!r.ok) throw Error('Shader unavailable');
            return r.text();
          });
      // Decode in parallel with linking. Don't wait for the surface to start
      // compiling. A slow shader must not block the HTML or the contact links.
      load(atlas(idx, tier()), 'auto').catch(() => {});
      const [code, belt] = await Promise.all([shader, load(beltURL)]);
      if (epoch !== generation) return;
      await candidate.initialize(code, belt, idx);
      if (epoch !== generation) return;
      mode = 'webgl';
      replan = true;
      surface(idx);
    } catch (error) {
      if (epoch === generation) fallback(error);
    }
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    fallback();
  });
  canvas.addEventListener('webglcontextrestored', initialize);

  function start() {
    if (starting) return;
    starting = true;
    initialize();
  }
  function settle() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (mode === 'webgl') {
        const next = tier();
        if (live === idx && loadedTier !== next) {
          const upgrade = next === 'detail' || (next === 'hd' && loadedTier === 'small');
          // Release the largest texture after returning to the normal view.
          if (upgrade || (loadedTier === 'detail' && desiredRadius() < 560)) surface(idx, next);
        }
        replan = true;
        invalidate();
      } else {
        if (mode === 'software') software.resize(desiredRadius(), isZoomed());
        if (mode === 'software' || (isPaused() && !reducedData)) showPoster(idx, true);
      }
    }, 175);
  }
  function resetTiming(keepQuality = false) {
    pacer.reset(keepQuality);
    scale = 1;
    nextDraw = 0;
    replan = true;
    invalidate();
  }
  function draw(view, forced) {
    const { now, paused, active, angle } = view;
    spin = view.spin;
    const force = dirty || forced;
    if (live !== idx) {
      const degrees = ((worlds[idx].roll - angle) * 180) / pi;
      still.style.transform = 'translateY(-50%) rotate(' + degrees + 'deg)';
      if (mode === 'software' || software.ready) software.draw(view, force);
      dirty = false;
      return;
    }
    if (!force && (paused || (!active && !view.transition && early(nextDraw, now, period)))) return;
    nextDraw = active ? now : advance(nextDraw, now, period);
    try {
      const radius = view.transition ? Math.min(view.pixelRadius, 512) : view.pixelRadius;
      scale = pacer.quality(now, active || view.transition, paused, radius);
      globe.draw(view, scale, replan);
    } catch (err) {
      fallback(err);
      return;
    }
    replan = false;
    if (!planet.classList.contains('live')) {
      planet.classList.add('live');
      reveal();
      if (software.ready) software.stop();
    }
    dirty = false;
  }
  return {
    start,
    prepare,
    select,
    retry,
    settle,
    resetTiming,
    draw,
    observe: pacer.observe,
    due: (now) => dirty || (live === idx && !early(nextDraw, now, period)),
    get idleInterval() {
      return mode === 'software' ? 100 : period;
    },
    get constrained() {
      return mode === 'webgl' && scale < constrainedScale;
    },
    get live() {
      return live === idx;
    },
    get started() {
      return starting;
    },
  };
}
