import { $, lowMemory, standalone, worlds, ringed } from './config.js';
import { asset, atlas, beltURL, load } from './assets.js';
import { early, advance } from './math.js';
import { mapWidth } from '../software/limits.js';

// A worker owns the projected pixels. At most one frame is in flight, and
// the previous buffer is transferred back to avoid allocating a new one.
export function createLayer(wake, detail, present, failed) {
  let idx = 0,
    spin = 0,
    dirty = false;
  const tier = detail ? 'hd' : 'small';
  let simd = false,
    sentAngle = 0,
    sentTime = 0,
    late = 0,
    caughtUp = false;
  let returned = null,
    worker = null,
    workerURL = null,
    swBusy = false,
    swNext = 0,
    swLayer = null,
    swContext = null,
    swToken = 0,
    swActive = false;
  let softwareBitmaps = typeof createImageBitmap === 'function' && typeof OffscreenCanvas === 'function';
  function detachSoftware() {
    swToken++;
    sentTime = late = 0;
    caughtUp = false;
    swLayer = swContext = null;
    swActive = false;
    swBusy = false;
    returned = null;
    swNext = 0;
  }
  function releaseWorkerURL() {
    if (workerURL) {
      URL.revokeObjectURL(workerURL);
      workerURL = null;
    }
  }
  function stopSoftware() {
    dirty = false;
    detachSoftware();
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = null;
    }
    releaseWorkerURL();
  }
  function abort() {
    stopSoftware();
    failed();
  }
  function extract(image, limit = image.naturalWidth) {
    const scratch = document.createElement('canvas');
    scratch.width = Math.min(limit, image.naturalWidth);
    scratch.height = (image.naturalHeight * scratch.width) / image.naturalWidth;
    const ctx = scratch.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'medium';
    ctx.drawImage(image, 0, 0, scratch.width, scratch.height);
    return ctx.getImageData(0, 0, scratch.width, scratch.height);
  }
  function createWorker() {
    if (!standalone) return new Worker(asset('software.js'));
    // WebKit can defer fetching a Blob worker until after its constructor returns.
    workerURL = URL.createObjectURL(
      new Blob([$('orbit-worker').textContent], { type: 'text/javascript' })
    );
    return new Worker(workerURL);
  }
  function softwareFailed(id) {
    if (id !== swToken) return;
    if (!detail && softwareBitmaps) {
      softwareBitmaps = false;
      startSoftware(idx, swLayer.width);
    } else abort();
  }
  async function sendMaps(id) {
    const i = idx,
      size = swLayer.width;
    const fields = {
      id,
      key: atlas(i, tier) + '|' + size,
      world: i,
      size,
      params: worlds[i],
      lowMemory,
    };
    try {
      const urls = ringed(i) ? [atlas(i, tier), beltURL] : [atlas(i, tier)];
      const maps = await Promise.all(urls.map((url) => load(url, 'high')));
      if (id !== swToken) return;
      if (softwareBitmaps) {
        const assets = [];
        try {
          for (const map of maps) {
            assets.push(await createImageBitmap(map));
            if (id !== swToken) return;
          }
          sentAngle = spin;
          worker.postMessage({ ...fields, assets, angle: spin }, assets);
          assets.length = 0; // Ownership transferred to the worker.
        } finally {
          assets.forEach((image) => image.close());
        }
      } else {
        const atlas = extract(maps[0], mapWidth(size, lowMemory));
        const belt = maps[1] && extract(maps[1]);
        const buffers = [atlas.data.buffer];
        if (belt) buffers.push(belt.data.buffer);
        sentAngle = spin;
        worker.postMessage({ ...fields, atlas, belt, angle: spin }, buffers);
      }
    } catch {
      softwareFailed(id);
    }
  }
  function softwareMessage({ data }) {
    releaseWorkerURL();
    if (data.id !== swToken || !swLayer) return;
    if (data.miss) {
      sendMaps(data.id);
      return;
    }
    if (data.failed) {
      softwareFailed(data.id);
      return;
    }
    if (!data.result) return;
    simd = data.simd;
    if (detail) {
      // Exclude startup and map decoding. Repeated late replies mean the
      // close-up is too costly, even though the device supports SIMD.
      const elapsed = sentTime ? performance.now() - sentTime : 0;
      late = !document.hidden && elapsed > 1000 / 60 ? late + 1 : 0;
      if (!simd || late >= 4) return abort();
      // The user may still be dragging during the first projection.
      // Catch up once before replacing the responsive base layer.
      if (!caughtUp && spin !== sentAngle) {
        caughtUp = true;
        returned = data.result;
        return sendFrame();
      }
      caughtUp = true;
    }
    swContext ??= swLayer.getContext('2d');
    if (!swContext) {
      return abort();
    }
    try {
      swContext.putImageData(new ImageData(data.result, swLayer.width, swLayer.height), 0, 0);
    } catch {
      return abort();
    }
    returned = data.result;
    swBusy = false;
    swActive = true;
    present(swLayer);
    if (dirty) wake();
  }
  function startSoftware(i, size, angle = spin) {
    spin = angle;
    idx = i;
    detachSoftware();
    if (!window.Worker) return abort();
    try {
      const first = !worker;
      if (first) {
        worker = createWorker();
        worker.onerror = worker.onmessageerror = abort;
        worker.onmessage = softwareMessage;
      }

      swLayer = document.createElement('canvas');
      swLayer.className = 'software';
      swLayer.width = swLayer.height = size;
      // Fetch in parallel with worker startup. Only a reused worker can
      // satisfy a projection cache probe without a texture transfer.
      swBusy = true;
      if (first) {
        sendMaps(swToken);
        return;
      }
      sentAngle = spin;
      worker.postMessage({
        id: swToken,
        key: atlas(i, tier) + '|' + size,
        world: i,
        size,
        params: worlds[i],
        probe: true,
        angle: spin,
        lowMemory,
      });
    } catch {
      abort();
    }
  }
  function renderSoftware({ now, active, paused, spin: angle }, force) {
    if (angle !== spin && swBusy && paused) dirty = true;
    spin = angle;
    // A static poster consumes this update. Renderer readiness invalidates it again.
    if (!worker || !swLayer) {
      dirty = false;
      return;
    }
    if (swBusy) {
      dirty ||= force;
      return;
    }
    if (!swActive) return;
    // SIMD follows the display during a drag. A busy worker skips input
    // frames instead of queuing them. Idle and low-memory limits still apply.
    const period = !active ? 100 : lowMemory ? 1000 / 30 : simd ? 0 : 1000 / 60;
    if (!force && !dirty && (paused || early(swNext, now, period))) return;
    swNext = advance(swNext, now, period);
    sendFrame();
  }
  function sendFrame() {
    dirty = false;
    swBusy = true;
    sentAngle = spin;
    if (detail) sentTime = performance.now();
    try {
      worker.postMessage(
        { angle: spin, id: swToken, reuse: returned },
        returned ? [returned.buffer] : []
      );
    } catch {
      abort();
    }
    returned = null;
  }

  return {
    draw: renderSoftware,
    start: startSoftware,
    stop: stopSoftware,
    get width() {
      return swLayer?.width || 0;
    },
    get active() {
      return swActive;
    },
    get accelerated() {
      return swActive && simd;
    },
  };
}
