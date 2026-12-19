import { clamp, easing, pi, mix } from './math.js';

const SWITCH_MS = 1030,
  WARP_MS = 1440,
  CROSSING = 0.43;
const progress = (flight, now) => clamp((now - flight.start) / flight.duration, 0, 1);

export function depart(now, to, warp, charge, previous) {
  const elapsed = previous ? progress(previous, now) : 1;
  // On an interrupted arrival, back up to the same apparent departure size.
  const rewind = ((1 - elapsed) * CROSSING) / (1 - CROSSING);
  const offset = previous ? previous.offset + elapsed - rewind : charge * 0.18;
  const duration = warp ? WARP_MS : SWITCH_MS;
  const flight = {
    start: now - rewind * duration,
    to,
    switched: false,
    duration,
    offset,
    launchCharge: charge,
    force: warp ? 1 : 0.64,
  };
  const cue = {
    warp,
    crossing: (Math.max(0, CROSSING - rewind) * duration) / 1000,
    duration: ((1 - rewind) * duration) / 1000,
  };
  return { flight, cue };
}

export function redirect(flight, to, home, now) {
  // Reversing before crossing keeps the current view and its textures.
  if (to === home) {
    const t = progress(flight, now);
    const back = 1 - Math.min(1, t / CROSSING) * (1 - CROSSING);
    flight.offset += t - back;
    flight.start = now - back * flight.duration;
    flight.switched = true;
  }
  flight.to = to;
}

export function sampleJourney(flight, now) {
  const t = progress(flight, now);
  const departing = t < CROSSING;
  const shrink = departing ? 1 - easing(t / CROSSING) : easing((t - CROSSING) / (1 - CROSSING));
  const wave = Math.pow(Math.sin(t * pi), 1.42);
  return {
    crossing: !departing && !flight.switched,
    done: t === 1,
    shrink,
    stage: t + flight.offset,
    swell: departing ? flight.launchCharge * shrink : 0,
    strength: mix(t < 0.5 ? flight.launchCharge * 0.4 : 0, flight.force, wave),
  };
}
