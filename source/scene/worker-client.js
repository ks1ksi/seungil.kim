import { $, lowMemory } from './config.js';
import { clamp } from './math.js';
import { createLayer } from './worker-layer.js';
import { detailSize, normalSize } from '../software/limits.js';

const sizeFor = (radius) => 2 * Math.ceil(clamp(radius * 1.12, 148, lowMemory ? 208 : normalSize / 2));

// Keep the base worker interactive while a close-up decodes. Once the new
// canvas is presented only its worker receives frames. The base sleeps until
// a zoom-out, a slow device or an unavailable HD map makes it useful again.
export function createSoftware(wake) {
  const still = $('still');
  const base = createLayer(wake, false, baseFrame, stop);
  let detail = null,
    idx = 0,
    spin = 0,
    requested = false,
    declined = false;
  let refresh = false;

  function present(canvas) {
    if (canvas.isConnected) return;
    const old = still.querySelector('.software');
    if (old) old.replaceWith(canvas);
    else still.appendChild(canvas);
  }
  function baseFrame(canvas) {
    if (!detail?.active) present(canvas);
    prepareDetail();
  }
  function prepareDetail() {
    if (!requested || declined || detail || !base.accelerated) return;
    detail = createLayer(wake, true, present, () => {
      declined = true;
      dropDetail();
    });
    detail.start(idx, detailSize, spin);
  }
  function dropDetail() {
    if (!detail) return;
    detail.stop();
    detail = null;
    refresh = true;
    wake();
  }
  function stop() {
    requested = refresh = false;
    detail?.stop();
    detail = null;
    base.stop();
    still.querySelector('.software')?.remove();
  }
  function select(i, radius, angle, zoomed) {
    detail?.stop();
    detail = null;
    still.querySelector('.software')?.remove();
    idx = i;
    spin = angle;
    refresh = declined = false;
    requested = !lowMemory && zoomed && radius >= 620;
    base.start(i, sizeFor(radius), angle);
  }
  function resize(radius, zoomed) {
    if (!base.width) return;
    requested = !lowMemory && zoomed && radius >= 620;
    if (!requested) {
      declined = false;
      dropDetail();
    }
    const size = sizeFor(radius);
    if (Math.abs(base.width - size) > 16) base.start(idx, size, spin);
    prepareDetail();
  }
  function draw(view, force) {
    spin = view.spin;
    if (!detail?.active) base.draw(view, force || refresh);
    refresh = false;
    detail?.draw(view, force);
  }
  return {
    draw,
    select,
    resize,
    stop,
    get ready() {
      return !!base.width;
    },
  };
}
