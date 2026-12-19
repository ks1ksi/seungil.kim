// The head preload and the scene must agree even before the shell is laid out.
export const skies = {
  lite: 'assets/sky-lite.webp',
  phone: 'assets/sky-phone.webp',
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
  if (width / height <= 0.54) return 'phone';
  if (width / height <= 0.8) return 'portrait';
  return width * density <= 1600 ? 'medium' : 'large';
}
