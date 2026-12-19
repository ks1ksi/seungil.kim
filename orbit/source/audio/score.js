// Just intervals relative to the bass. Each world's short call-and-response
// phrases use its link and arrival tones, with a different density and metre.
// Each event is [seconds, voice index, relative strength].
export const scores = [
  {
    name: 'Caelum',
    level: 1.122,
    root: 73.416,
    scale: [4, 4.5, 5, 6, 7.5, 8],
    arrival: [4, 6],
    bass: 34,
    fifth: 26,
    octave: 24,
    colors: [4.5, 5],
    drift: 0.037,
    period: 39,
    notes: [6, 8, 9, 10],
    attack: 0.095,
    alternate: 5 / 6,
    shifts: [
      [8.5, 17],
      [25, 32.5],
    ],
    events: [
      [3.6, 0, 0.72],
      [4.45, 1, 0.42],
      [6.15, 2, 0.67],
      [6.99, 1, 0.29],
      [9.55, 3, 0.68],
      [11.25, 2, 0.38],
      [12.1, 0, 0.42],
      [15.5, 1, 0.53],
      [20.6, 0, 0.56],
      [21.45, 1, 0.39],
      [23.15, 2, 0.7],
      [24.0, 3, 0.51],
      [26.55, 1, 0.73],
      [28.25, 0, 0.42],
      [31.65, 2, 0.5],
      [33.35, 1, 0.62],
    ],
  },
  {
    name: 'Ember',
    level: 1.187,
    root: 65.406,
    scale: [4, 4.5, 4.8, 6, 7.2, 8],
    arrival: [4.8, 6],
    bass: 31,
    fifth: 22,
    octave: 31,
    colors: [4.8, 7.2],
    drift: 0.029,
    period: 35,
    notes: [4.8, 6, 7.2, 8],
    attack: 0.055,
    alternate: 0.8,
    shifts: [
      [6.65, 13.65],
      [20.65, 30.45],
    ],
    events: [
      [2.8, 0, 0.78],
      [3.85, 1, 0.51],
      [4.55, 2, 0.39],
      [5.6, 1, 0.43],
      [8.4, 0, 0.75],
      [9.45, 1, 0.47],
      [10.15, 2, 0.42],
      [11.2, 3, 0.7],
      [12.6, 2, 0.35],
      [16.8, 1, 0.66],
      [17.85, 0, 0.38],
      [19.6, 1, 0.56],
      [22.4, 2, 0.64],
      [23.45, 1, 0.44],
      [24.15, 0, 0.34],
      [25.2, 3, 0.7],
      [28, 1, 0.63],
      [30.8, 0, 0.4],
    ],
  },
  {
    name: 'Pelagos',
    level: 1.097,
    root: 82.407,
    scale: [3, 4, 4.5, 6, 8, 9],
    arrival: [4.5, 9],
    bass: 33,
    fifth: 25,
    octave: 26,
    colors: [4.5, 6.005],
    drift: 0.068,
    period: 32,
    notes: [4.5, 6, 8, 9],
    attack: 0.083,
    alternate: 4 / 3,
    shifts: [
      [7.2, 14.4],
      [21.6, 27.2],
    ],
    events: [
      [3.2, 1, 0.54],
      [4.0, 3, 0.58],
      [4.8, 2, 0.47],
      [6.4, 0, 0.6],
      [8, 1, 0.44],
      [8.8, 2, 0.53],
      [10.4, 3, 0.45],
      [12.8, 1, 0.48],
      [16, 2, 0.61],
      [16.8, 1, 0.41],
      [17.6, 0, 0.49],
      [19.2, 1, 0.64],
      [22.4, 3, 0.6],
      [23.2, 2, 0.48],
      [24, 1, 0.45],
      [26.4, 0, 0.61],
      [28, 2, 0.42],
    ],
  },
  {
    name: 'Vesper',
    level: 1.187,
    root: 61.735,
    scale: [2, 3, 4, 6, 8, 9],
    arrival: [3, 8],
    bass: 31,
    fifth: 21,
    octave: 32,
    colors: [6.008, 7.2],
    drift: 0.024,
    period: 44,
    notes: [6, 7.2, 8, 9],
    attack: 0.155,
    alternate: 1.2,
    shifts: [
      [9.9, 19.8],
      [27.5, 38.5],
    ],
    events: [
      [4.4, 2, 0.61],
      [6.6, 0, 0.48],
      [7.7, 1, 0.56],
      [11, 3, 0.58],
      [12.1, 1, 0.42],
      [14.3, 0, 0.53],
      [17.6, 2, 0.44],
      [22, 3, 0.64],
      [23.1, 2, 0.4],
      [25.3, 0, 0.52],
      [28.6, 1, 0.61],
      [29.7, 0, 0.36],
      [33, 3, 0.54],
      [35.2, 1, 0.42],
      [38.5, 2, 0.54],
    ],
  },
];

export const timbres = {
  bass: [1, 1.03, 0.21, 0.16, 0.04, 0.05],
  strings: [1, 0.48, 0.156, 0.071, 0.027],
  glass: [1, 0.38, 0.11, 0.036],
  high: [1, 0.13, 0.03],
  pluck: [1, 0.46, 0.23, 0.08, 0.035, 0.018],
};

// A few KiB of *control* data, not sampled music. Web Audio plays these
// envelopes at the score's tempo. No JS clock, timers or note queue to drift.
export function envelopes(score, samples = 4096) {
  const channels = score.notes.map(() => new Float32Array(samples));
  for (const [time, voice, strength] of score.events) {
    const row = channels[voice];
    for (let i = Math.floor((samples * time) / score.period); i < samples; i++) {
      const age = (i * score.period) / samples - time;
      if (age < 0) continue;
      if (age > 5.5) break;
      const attack = Math.min(1, age / score.attack);
      const release = Math.max(0, age - score.attack);
      const remaining = ((samples - 1 - i) * score.period) / samples;
      const fade = Math.min(1, 5.5 - age, remaining / 0.55);
      row[i] += 0.037 * strength * attack * attack * (3 - 2 * attack) * Math.exp(-1.33 * release) * fade;
    }
  }
  return channels;
}

// A slower bass change under each response. Crossfade two fixed pitches so
// the transition remains in tune, with no portamento or stepped pitch changes.
export function phrasing(score, samples = 4096) {
  const bass = new Float32Array(samples),
    air = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    const phase = i / (samples - 1),
      time = phase * score.period;
    for (const [from, to] of score.shifts) {
      const k = Math.min(time - from, to - time) / 2;
      if (k > 0) bass[i] = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(k, 1));
    }
    air[i] = 0.68 * Math.sin(4 * Math.PI * phase) + 0.32 * Math.sin(6 * Math.PI * phase);
  }
  return [bass, air];
}
