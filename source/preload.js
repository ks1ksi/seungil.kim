import { saveData, skyTier } from './scene/sky.js';

// Start exactly one image, including on metered connections. Static media
// queries alone cannot account for the browser's Save-Data preference.
const tier = skyTier(innerWidth, innerHeight, devicePixelRatio || 1, saveData(navigator.connection));
const url = __ORBIT_SKIES__[tier];
const hint = document.createElement('link');
hint.rel = 'preload';
hint.as = 'image';
hint.setAttribute('fetchpriority', 'high');
hint.href = url;
document.head.append(hint);
document.documentElement.style.setProperty('--sky-image', 'url("' + url + '")');
