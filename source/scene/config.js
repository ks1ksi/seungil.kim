import { worlds } from './worlds.js';
export { worlds };
export const ringed = (i) => !!worlds[i].rings;
export const $ = (id) => document.getElementById(id);
export const standalone = !!$('orbit-shader');
export const reducedData =
  !!navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '');
export const lowMemory = reducedData || navigator.deviceMemory <= 4;
export const trigger = (type, detail) => $('shell').dispatchEvent(new CustomEvent(type, { detail }));
export const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
