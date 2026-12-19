// The head preload and the scene must agree even before the shell is laid out.
export const skies = {
  lite: 'assets/sky-lite.webp',
  phone: 'assets/sky-phone.webp',
  phoneAvif: 'assets/sky-phone.avif',
  compactAvif: 'assets/sky-compact.avif',
  portrait: 'assets/sky-portrait.webp',
  medium: 'assets/sky-medium.webp',
  large: 'assets/hd/deep-sky.webp',
};

export function saveData(connection) {
  return !!connection?.saveData || /2g/.test(connection?.effectiveType || '');
}

export function skyTier(width, height, density, reduced) {
  if (reduced) return 'lite';
  // A 2:3 crop covers the phone sky (108vw × 88vh) without moving its focal point.
  if (width / height <= 0.54) {
    return density <= 2 && height * density * 0.88 <= 1296 ? 'compact' : 'phone';
  }
  if (width / height <= 0.8) return 'portrait';
  return width * density <= 1600 ? 'medium' : 'large';
}

export function skyImage(tier, urlFor) {
  const webp = urlFor(tier === 'compact' ? 'phone' : tier);
  const fallback = 'url("' + webp + '")';
  if (tier === 'phone' || tier === 'compact') {
    const avif = urlFor(tier + 'Avif');
    const css = 'image-set(url("' + avif + '") type("image/avif"), ' + fallback + ' type("image/webp"))';
    // A typed preload and a typed image-set let the browser skip an
    // unsupported decoder without downloading both formats.
    if (CSS.supports('background-image', css)) return { url: avif, type: 'image/avif', css };
  }
  return { url: webp, type: 'image/webp', css: fallback };
}
