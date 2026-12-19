import { $, standalone, worlds, lowMemory, reducedData } from './config.js';
import { skies, skyImage, skyTier } from './sky.js';
import ember from '../preview/ember.webp';
import pelagos from '../preview/pelagos.webp';
import vesper from '../preview/vesper.webp';

// The build supplies a small path-to-digest table. Offline bundles use
// stable element IDs and perform no fetches.
const hashes = __ORBIT_HASHES__;
export const asset = (path) =>
  standalone ? $('asset:' + path).textContent.trim() : path + '?v=' + hashes[path];
export const cover = (i, radius = Infinity) =>
  'assets/' + (!standalone && radius <= 192 ? 'small' : 'hd') + '/' + worlds[i].key + '-cover.webp';
export const atlas = (i, tier = 'hd') =>
  'assets/' + (standalone && tier === 'small' ? 'hd' : tier) + '/' + worlds[i].key + '.webp';
export const beltURL = 'assets/rings.webp';
const images = new Map();
export class ImageLoadError extends Error {}

let currentSky;
export function updateSky(immersive) {
  let tier = standalone ? 'large' : skyTier(innerWidth, innerHeight, devicePixelRatio || 1, reducedData);
  // The immersive sky is 108vh. Keep the higher resolution after exiting.
  if (tier === 'compact' && (immersive || currentSky === 'phone')) tier = 'phone';
  if (tier !== currentSky) {
    currentSky = tier;
    const target = standalone ? $('sky') : document.documentElement;
    target.style.setProperty('--sky-image', skyImage(tier, (key) => asset(skies[key])).css);
  }
}

// An entry is either a shared in-flight decode or a reusable image. Count
// decoded pixels: one 4K map costs as much RAM as sixteen small maps.
function prune() {
  let available = lowMemory ? 3_200_000 : 10_500_000;
  for (const [path, { image, decoded }] of [...images].reverse()) {
    if (!decoded || path === beltURL) continue;
    available -= image.naturalWidth * image.naturalHeight;
    if (available < 0) images.delete(path);
  }
}

export function load(url, priority = 'auto') {
  const cached = images.get(url);
  if (cached) {
    images.delete(url);
    images.set(url, cached);
    if (priority === 'high') cached.image.fetchPriority = 'high';
    return cached.ready;
  }
  const image = new Image();
  image.fetchPriority = priority;
  image.decoding = 'async';
  image.draggable = false;
  image.alt = '';
  const record = { image, decoded: false };
  record.ready = new Promise((resolve, reject) => {
    image.onload = async () => {
      try {
        await image.decode();
      } catch {
        // onload succeeded. Older browsers can still draw this image.
      }
      image.onload = image.onerror = null;
      record.decoded = true;
      prune();
      resolve(image);
    };
    image.onerror = () => {
      image.onload = image.onerror = null;
      images.delete(url);
      reject(new ImageLoadError('Image missing: ' + url));
    };
    image.src = asset(url);
  });
  images.set(url, record);
  return record.ready;
}

export function createPoster(reveal, desiredRadius) {
  // Only Caelum needs to block the HTML. The other previews travel with
  // the cached scene script and stay usable if the network drops.
  const previews = { ember, pelagos, vesper };
  const seeds = worlds.map(({ key }) => {
    if (key === 'caelum') return $('photo');
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.src = previews[key];
    return image;
  });
  const photos = $('photos');
  let revision = 0,
    current = -1;
  return function showPoster(i, fullImage = false) {
    const generation = ++revision;
    const hd = cover(i);
    const path = images.get(hd)?.decoded ? hd : cover(i, desiredRadius(i)),
      cached = images.get(path);
    // A resize can request a larger cover. Keep a decoded cover for the
    // same world on screen until its replacement is ready.
    if (current !== i || cached?.decoded) {
      const replacement = cached?.decoded ? cached.image : seeds[i];
      if (photos.firstElementChild !== replacement) photos.replaceChildren(replacement);
      current = i;
    }
    if (!fullImage) return;
    load(path)
      .catch((error) => {
        if (path === hd || generation !== revision) throw error;
        return load(hd);
      })
      .then((image) => {
        if (generation !== revision) return;
        image.width = image.naturalWidth;
        image.height = image.naturalHeight;
        if (photos.firstElementChild !== image) photos.replaceChildren(image);
        reveal();
      })
      .catch(() => {
        // Keep the embedded image at full brightness if the download fails.
        if (generation === revision) reveal();
      });
  };
}
