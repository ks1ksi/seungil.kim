import { saveData, skyImage, skyTier } from './scene/sky.js';

// Start exactly one image, including on metered connections. Static media
// queries alone cannot account for the browser's Save-Data preference.
const tier = skyTier(innerWidth, innerHeight, devicePixelRatio || 1, saveData(navigator.connection));
const image = skyImage(tier, (key) => __ORBIT_SKIES__[key]);
const hint = document.createElement('link');
hint.rel = 'preload';
hint.as = 'image';
hint.setAttribute('fetchpriority', 'high');
hint.href = image.url;
hint.type = image.type;
document.head.append(hint);
document.documentElement.style.setProperty('--sky-image', image.css);
