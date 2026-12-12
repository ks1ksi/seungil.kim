import { keyboardFocus } from './focus.js';
import { scores } from './audio/score.js';
import { createMix } from './audio/mix.js';

const shell = document.getElementById('shell');
const button = document.getElementById('sound');
const controls = document.getElementById('audio-controls');
const volume = document.getElementById('volume');
const panel = document.getElementById('volume-panel');
const value = document.getElementById('volume-value');
let world = scores[0],
  motion = { speed: 0, zoom: 1, immersive: false };
let audio,
  mix,
  revision = 0,
  shutdown,
  hoverTimer,
  enabled = false;
let closeTimer;
function hideVolume() {
  clearTimeout(closeTimer);
  panel.hidden = true;
}
function scheduleClose(delay = 850) {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    if (document.activeElement !== volume || !keyboardFocus(volume)) hideVolume();
  }, delay);
}
function showVolume() {
  if (!enabled) return;
  panel.hidden = false;
  clearTimeout(closeTimer);
}
controls.addEventListener('pointerenter', (e) => {
  if (e.pointerType === 'mouse') showVolume();
});
controls.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'mouse') scheduleClose();
});
// A touchscreen has no hover. While sound is on, a long press opens the
// same slider without turning the music off and restarting the chord.
let holdTimer,
  inspected = false;
button.addEventListener('pointerdown', (e) => {
  clearTimeout(holdTimer);
  inspected = false;
  if (!enabled || e.pointerType !== 'touch' || !e.isPrimary) return;
  holdTimer = setTimeout(() => {
    inspected = true;
    showVolume();
    scheduleClose(4500);
  }, 420);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  button.addEventListener(type, () => clearTimeout(holdTimer));
}
controls.addEventListener('focusin', (e) => {
  if (keyboardFocus(e.target)) showVolume();
});
controls.addEventListener('focusout', (e) => {
  if (!controls.contains(e.relatedTarget)) hideVolume();
});
controls.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || panel.hidden) return;
  e.stopPropagation();
  button.focus({ preventScroll: true });
  hideVolume();
});
volume.addEventListener('input', () => {
  const level = Number(volume.value);
  value.textContent = level + '%';
  volume.setAttribute('aria-valuetext', level + ' percent');
  mix?.setVolume(level);
  scheduleClose(3100);
});
volume.addEventListener('pointerdown', () => clearTimeout(closeTimer));
volume.addEventListener('pointerup', () => scheduleClose(3100));
volume.addEventListener('pointercancel', () => scheduleClose());
function setButton(on) {
  enabled = on;
  if (!on) hideVolume();
  else {
    showVolume();
    scheduleClose(3500);
  }
  button.setAttribute('aria-pressed', String(on));
  document.getElementById('sound-label').textContent = on ? 'on' : 'off';
}
function silence() {
  clearTimeout(holdTimer);
  hideVolume();
  ++revision;
  clearTimeout(hoverTimer);
  mix?.dispose();
  mix = null;
  clearTimeout(shutdown);
  if (audio) shutdown = setTimeout(() => audio.suspend().catch(() => {}), 200);
}
async function start(intro) {
  if (mix || document.hidden) return;
  const id = ++revision;
  clearTimeout(shutdown);
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
    if (id !== revision || !enabled || document.hidden) return;
    mix = createMix(audio, world, motion, Number(volume.value));
    if (intro) mix.signature();
  } catch {
    if (id !== revision) return;
    setButton(false);
    silence();
    audio?.close().catch(() => {});
    audio = null;
    clearTimeout(shutdown);
    shell.dispatchEvent(new CustomEvent('orbit-sound-error'));
  }
}
button.addEventListener('click', (e) => {
  if (inspected && e.detail) {
    inspected = false;
    return;
  }
  setButton(!enabled);
  if (enabled) start(true);
  else silence();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) silence();
  else if (enabled) start(false);
});
window.addEventListener('pagehide', silence);
window.addEventListener('pageshow', (e) => {
  if (e.persisted && enabled && !document.hidden && !mix) start(false);
});
shell.addEventListener('orbit-hover', ({ detail }) => {
  clearTimeout(hoverTimer);
  if (mix && detail >= 0) hoverTimer = setTimeout(() => mix?.note(detail), 120);
});
shell.addEventListener('orbit-note', (e) => mix?.note(e.detail));
// Reduced motion can commit several destinations in the same task.
// Start just the final chord and skip arrivals on a disposed graph.
let pendingMix;
shell.addEventListener('orbit-world', (e) => {
  clearTimeout(hoverTimer);
  world = scores[e.detail];
  if (!mix || pendingMix === mix) return;
  const current = (pendingMix = mix);
  Promise.resolve().then(() => {
    if (pendingMix === current) pendingMix = null;
    if (current === mix) current.arrive(world);
  });
});
shell.addEventListener('orbit-jump', (e) => mix?.jump(e.detail));
shell.addEventListener('orbit-cancel', () => mix?.cancel());
shell.addEventListener('orbit-charge', (e) => mix?.charging(e.detail));
shell.addEventListener('orbit-meteor', (e) => mix?.meteor(e.detail));
shell.addEventListener('orbit-motion', (e) => {
  motion = e.detail;
  mix?.updateView(motion);
});
document.documentElement.classList.add('has-sound');
