import { $, lowMemory, standalone, worlds, ringed } from './config.js';
import { asset, atlas, beltURL, load } from './assets.js';
import { early, advance, clamp } from './math.js';

// A worker owns the projected pixels. At most one frame is in flight, and
// the previous buffer is transferred back to avoid allocating a new one.
export function createSoftware(wake) {
  let idx = 0,
    spin = 0,
    dirty = false;
  const still = $('still');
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
  function detachSoftware(keepFrame = false) {
    swToken++;
    if (!keepFrame) still.querySelector('.software')?.remove();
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
    worker?.terminate();
    worker = null;
    releaseWorkerURL();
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
    if (softwareBitmaps) {
      softwareBitmaps = false;
      startSoftware(idx, swLayer.width);
    } else stopSoftware();
  }
  async function sendMaps(id) {
    const i = idx,
      size = swLayer.width;
    const fields = {
      id,
      key: atlas(i, 'small') + '|' + size,
      world: i,
      size,
      params: worlds[i],
      lowMemory,
    };
    try {
      const urls = ringed(i) ? [atlas(i, 'small'), beltURL] : [atlas(i, 'small')];
      const maps = await Promise.all(urls.map((url) => load(url, 'high')));
      if (id !== swToken) return;
      if (softwareBitmaps) {
        const assets = [];
        try {
          for (const map of maps) {
            assets.push(await createImageBitmap(map));
            if (id !== swToken) return;
          }
          worker.postMessage({ ...fields, assets, angle: spin }, assets);
          assets.length = 0; // Ownership transferred to the worker.
        } finally {
          assets.forEach((image) => image.close());
        }
      } else {
        const atlas = extract(maps[0], lowMemory ? 512 : 1024);
        const belt = maps[1] && extract(maps[1]);
        const buffers = [atlas.data.buffer];
        if (belt) buffers.push(belt.data.buffer);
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
    swContext ??= swLayer.getContext('2d');
    if (!swContext) {
      stopSoftware();
      return;
    }
    try {
      swContext.putImageData(new ImageData(data.result, swLayer.width, swLayer.height), 0, 0);
    } catch {
      stopSoftware();
      return;
    }
    if (!swLayer.isConnected) {
      const last = still.querySelector('.software');
      if (last) last.replaceWith(swLayer);
      else still.appendChild(swLayer);
    }
    returned = data.result;
    swBusy = false;
    swActive = true;
    if (dirty) wake();
  }
  function startSoftware(i, size, keepFrame = false) {
    idx = i;
    detachSoftware(keepFrame);
    if (!window.Worker) return;
    try {
      const first = !worker;
      if (first) {
        worker = createWorker();
        worker.onerror = worker.onmessageerror = stopSoftware;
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
      worker.postMessage({
        id: swToken,
        key: atlas(i, 'small') + '|' + size,
        world: i,
        size,
        params: worlds[i],
        probe: true,
        angle: spin,
        lowMemory,
      });
    } catch {
      stopSoftware();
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
    // A slow worker naturally applies backpressure through swBusy. A fast
    // worker can follow a 60 Hz drag without queuing stale frames.
    const period = 1000 / (active ? (lowMemory ? 30 : 60) : 10);
    if (!force && !dirty && (paused || early(swNext, now, period))) return;
    swNext = advance(swNext, now, period);
    dirty = false;
    swBusy = true;
    try {
      worker.postMessage(
        { angle: spin, id: swToken, reuse: returned },
        returned ? [returned.buffer] : []
      );
    } catch {
      stopSoftware();
    }
    returned = null;
  }

  const sizeFor = (radius) => 2 * Math.ceil(clamp(radius * 1.12, 148, lowMemory ? 208 : 300));
  function select(i, radius, angle) {
    spin = angle;
    startSoftware(i, sizeFor(radius));
  }
  function resize(radius) {
    if (swLayer && Math.abs(swLayer.width - sizeFor(radius)) > 16)
      startSoftware(idx, sizeFor(radius), true);
  }
  return {
    draw: renderSoftware,
    select,
    resize,
    stop: stopSoftware,
    get ready() {
      return !!swLayer;
    },
    get busy() {
      return swBusy;
    },
  };
}
