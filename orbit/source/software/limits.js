// Shares the same dimensions between the main thread and the worker. Only a
// deliberate close-up on the SIMD path may select the larger map and disc.
export const normalSize = 600,
  detailSize = 896;
export const mapWidth = (size, lowMemory) => (lowMemory ? 512 : size > normalSize ? 2048 : 1024);
