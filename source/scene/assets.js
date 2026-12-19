import { $, standalone, worlds, lowMemory, reducedData } from './config.js';
import { skies, skyTier } from './sky.js';

// The build supplies a small path-to-digest table. Offline bundles use
// stable element IDs and perform no fetches.
const hashes = __ORBIT_HASHES__;
export const asset = (path) =>
  standalone ? $('asset:' + path).textContent.trim() : path + '?v=' + hashes[path];
export const cover = (i) => 'assets/hd/' + worlds[i].key + '-cover.webp';
export const atlas = (i, tier = 'hd') =>
  'assets/' + (standalone && tier === 'small' ? 'hd' : tier) + '/' + worlds[i].key + '.webp';
export const beltURL = 'assets/rings.webp';
const images = new Map();
export class ImageLoadError extends Error {}

let skyPath;
export function updateSky() {
  const path = standalone
    ? skies.large
    : skies[skyTier(innerWidth, innerHeight, devicePixelRatio || 1, reducedData)];
  if (path !== skyPath) {
    skyPath = path;
    const target = standalone ? $('sky') : document.documentElement;
    target.style.setProperty('--sky-image', 'url("' + asset(path) + '")');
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

export function createPoster(reveal) {
  const seeds = [$('photo'), ...$('reserves').querySelectorAll('img')];
  const photos = $('photos');
  let revision = 0;
  return function showPoster(i, fullImage = false) {
    const generation = ++revision;
    const path = cover(i),
      cached = images.get(path);
    const replacement = cached?.decoded ? cached.image : seeds[i];
    if (photos.firstElementChild !== replacement) photos.replaceChildren(replacement);
    if (!fullImage) return;
    load(path, 'high')
      .then((image) => {
        if (generation !== revision) return;
        if (photos.firstElementChild !== image) photos.replaceChildren(image);
        reveal();
      })
      .catch(() => {
        // Keep the embedded image at full brightness if the download fails.
        if (generation === revision) reveal();
      });
  };
}
