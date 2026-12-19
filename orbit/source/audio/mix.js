import { timbres, envelopes, phrasing } from './score.js';

const levelFor = (value) => 0.64 * (value / 70) ** 1.6;

export function createMix(ctx, world, initialMotion, level = 70) {
  let motion = initialMotion;
  function gain(target, value) {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(target);
    return node;
  }
  function pan(target, position) {
    if (!position || !ctx.createStereoPanner) return target;
    const node = ctx.createStereoPanner();
    node.pan.value = position;
    node.connect(target);
    return node;
  }
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2350;
  filter.Q.value = 0.1;
  filter.connect(ctx.destination);
  const master = gain(filter, levelFor(level));
  const setVolume = (value) => master.gain.setTargetAtTime(levelFor(value), ctx.currentTime, 0.035);
  // A harmonic stack shares one oscillator, including on mobile.
  const waves = new Map();
  for (const [name, partials] of Object.entries(timbres)) {
    const imaginary = Float32Array.of(0, ...partials);
    if (ctx.createPeriodicWave)
      waves.set(
        name,
        ctx.createPeriodicWave(new Float32Array(imaginary.length), imaginary, {
          disableNormalization: true,
        })
      );
  }
  const bass = ctx.createBiquadFilter();
  bass.type = 'lowshelf';
  bass.frequency.value = 165;
  bass.connect(master);
  const bed = gain(bass, 1);
  const wet = gain(master, 1),
    room = ctx.createGain();
  // A finite stereo tail. The short link sounds never enter this path.
  for (const [time, level, x] of [
    [0.28, 0.74, -0.42],
    [0.462, 0.56, 0.44],
    [0.773, 0.34, -0.18],
    [1.295, 0.16, 0.16],
  ]) {
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = time;
    room.connect(delay);
    delay.connect(gain(pan(wet, x), level));
  }

  const sources = new Set();
  function play(source, target, t, end) {
    sources.add(source);
    source.onended = () => {
      sources.delete(source);
      source.disconnect();
    };
    source.connect(target);
    source.start(t);
    if (end !== undefined) source.stop(end);
    return source;
  }
  function tone(target, hz, t, end, wave) {
    const osc = ctx.createOscillator();
    osc.frequency.value = hz;
    if (wave && waves.has(wave)) osc.setPeriodicWave(waves.get(wave));
    return play(osc, target, t, end);
  }
  // Explicit ramp points can be interrupted partway through an attack even
  // on engines without cancelAndHoldAtTime. Curves cannot overlap in Web Audio.
  function hold(param, t) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t);
    else {
      const value = param.value;
      param.cancelScheduledValues(t);
      param.setValueAtTime(value, t);
    }
  }
  function release(voice, seconds = 0.035) {
    if (!voice) return;
    const t = ctx.currentTime;
    hold(voice.volume.gain, t);
    voice.volume.gain.linearRampToValueAtTime(0, t + seconds);
    for (const s of voice.nodes) if (sources.has(s)) s.stop(t + seconds + 0.005);
  }
  function fade(param, t, duration, target) {
    const from = param.value;
    param.cancelScheduledValues(t);
    param.setValueAtTime(from, t);
    for (let i = 1; i <= 12; i++) {
      const angle = (i * Math.PI) / 24;
      param.linearRampToValueAtTime(
        target ? target * Math.sin(angle) : from * Math.cos(angle),
        t + (duration * i) / 12
      );
    }
  }
  let pad, retiring;
  function newPad(seconds) {
    const t = ctx.currentTime;
    // Bound the number of sustained voices even when reduced motion makes
    // consecutive planet changes instantaneous.
    release(retiring);
    retiring = pad;
    if (retiring) {
      fade(retiring.volume.gain, t, seconds, 0);
      for (const s of retiring.nodes) s.stop(t + seconds + 0.01);
    }
    const volume = gain(bed, 0),
      nodes = [];
    const halo = gain(volume, motion.immersive ? 0.009 : 0);
    pad = { volume, nodes, halo };
    fade(volume.gain, t, seconds, world.level);
    function layer(ratio, amount, x, timbre, target = volume) {
      const voice = gain(pan(target, x), amount / 1000);
      nodes.push(tone(voice, world.root * ratio, t, undefined, timbre));
      return voice.gain;
    }
    // Keep the lowest harmonics centred. Counter-motion in the upper
    // voices gives the chord space without cancelling when summed to mono.
    const bassLevel = layer(1, world.bass, 0, 'bass');
    const alternate = layer(world.alternate, 0, 0, 'bass');
    const fifth = layer(3, world.fifth, -0.46, 'strings');
    const octave = layer(4.001, world.octave, 0.43, 'glass');
    const left = layer(world.colors[0] * 1.0008, 14, -0.35, 'glass');
    const right = layer(world.colors[1] * 0.9993, 13, 0.48, 'high');
    const slow = tone(gain(bassLevel, 0.0045), world.drift, t);
    slow.connect(gain(fifth, 0.009));
    slow.connect(gain(octave, -0.007));
    nodes.push(slow);
    nodes.push(tone(pan(halo, -0.48), world.root * world.arrival[1] * 2.002, t));

    const motif = gain(volume, 1);
    const repeat = ctx.createDelay(1);
    repeat.delayTime.value = world.period * 0.013;
    motif.connect(repeat);
    repeat.connect(gain(pan(volume, 0.24), 0.28));
    const curves = [...envelopes(world), ...phrasing(world)];
    const buffer = ctx.createBuffer(curves.length, curves[0].length, 8000);
    const sequence = ctx.createBufferSource();
    const splitter = ctx.createChannelSplitter(curves.length);
    curves.forEach((curve, i) => {
      buffer.getChannelData(i).set(curve);
      if (i < world.notes.length) {
        // A slight offset from the sustained harmonics keeps a note audible
        // when it shares a pitch with the chord underneath.
        const pitch = world.notes[i] * (1.0007 + 0.0002 * i);
        const voice = layer(pitch, 0, [-0.56, 0.11, 0.53, -0.28][i], 'pluck', motif);
        splitter.connect(voice, i);
      }
    });
    const bassChannel = world.notes.length,
      airChannel = bassChannel + 1;
    splitter.connect(gain(bassLevel, -world.bass * 0.00088), bassChannel);
    splitter.connect(gain(alternate, world.bass * 0.00096), bassChannel);
    splitter.connect(gain(fifth, -0.006), bassChannel);
    splitter.connect(gain(left, 0.012), airChannel);
    splitter.connect(gain(right, -0.011), airChannel);
    sequence.buffer = buffer;
    sequence.loop = true;
    sequence.playbackRate.value = buffer.duration / world.period;
    nodes.push(play(sequence, splitter, t));
  }

  let melody;
  function phrase(echo) {
    const volume = gain(master, 1);
    if (echo) volume.connect(gain(room, echo));
    return { volume, nodes: [] };
  }
  function chime(group, ratio, wait, level, length, x, attack) {
    const t = ctx.currentTime + wait;
    const voice = pan(group.volume, x);
    for (const [partial, strength, tail] of [
      [1, 1, 1],
      [2.002, 0.116, 0.61],
      [3.003, 0.031, 0.32],
    ]) {
      const env = gain(voice, 0);
      const end = t + attack + length * tail;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level * strength, t + attack);
      env.gain.exponentialRampToValueAtTime(0.00001, end);
      group.nodes.push(tone(env, world.root * ratio * partial, t, end + 0.02));
    }
  }
  function signature() {
    melody = phrase(0.32);
    chime(melody, world.scale[2], 0.055, 0.022, 2.3, -0.24, 0.074);
    chime(melody, 6, 0.39, 0.027, 2.3, 0.22, 0.074);
    chime(melody, 8, 0.805, 0.032, 2.3, 0.04, 0.074);
  }
  function arrive(score) {
    world = score;
    release(melody);
    newPad(0.8);
    melody = phrase(0.28);
    const [first, last] = world.arrival;
    chime(melody, first, 0.1, 0.025, 2, -0.23, 0.115);
    chime(melody, last, 0.455, 0.018, 2.5, 0.32, 0.15);
  }
  let lastNote = -1;
  function note(index) {
    if (ctx.currentTime - lastNote < 0.075 || !world.scale[index]) return;
    lastNote = ctx.currentTime;
    chime(phrase(0), world.scale[index], 0, 0.018, 0.46, 0.04, 0.018);
  }

  let sweep, charge;
  function charging(on) {
    release(charge);
    charge = null;
    if (!on) return;
    const t = ctx.currentTime;
    const volume = gain(master, 0),
      osc = tone(volume, world.root, t, t + 0.75);
    osc.frequency.setValueAtTime(world.root, t);
    osc.frequency.exponentialRampToValueAtTime(world.root * 2, t + 0.45);
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(0.016, t + 0.42);
    volume.gain.linearRampToValueAtTime(0, t + 0.73);
    charge = { volume, nodes: [osc] };
  }
  function cancel() {
    charging(false);
    release(sweep);
    sweep = null;
    const t = ctx.currentTime;
    hold(bed.gain, t);
    bed.gain.linearRampToValueAtTime(1, t + 0.065);
  }
  function jump({ warp, crossing, duration }) {
    cancel();
    release(melody);
    melody = null;
    const t = ctx.currentTime,
      peak = t + crossing;
    const volume = gain(master, 0),
      osc = tone(volume, world.root, t, t + duration + 0.02);
    osc.frequency.setValueAtTime(world.root, t);
    osc.frequency.exponentialRampToValueAtTime(world.root * (warp ? 6 : 3), peak);
    osc.frequency.exponentialRampToValueAtTime(61, t + duration * 0.94);
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(warp ? 0.022 : 0.013, Math.max(t + 0.005, peak - 0.055));
    volume.gain.exponentialRampToValueAtTime(0.00001, t + duration);
    sweep = { volume, nodes: [osc] };
    if (warp) {
      // Dip the pad briefly at the visual crossing, then let the new chord bloom.
      hold(bed.gain, t);
      bed.gain.linearRampToValueAtTime(1, t + crossing * 0.7);
      bed.gain.linearRampToValueAtTime(0.12, peak);
      bed.gain.linearRampToValueAtTime(1, peak + 0.17);
    }
  }

  let noise, wind;
  function updateView(next) {
    const previous = motion;
    motion = next;
    const { speed, zoom, immersive } = motion;
    const t = ctx.currentTime;
    if (zoom !== previous?.zoom || immersive !== previous?.immersive) {
      bass.gain.setTargetAtTime(Math.min(3, 3 * (zoom - 1)), t, 0.15);
      wet.gain.setTargetAtTime((immersive ? 1.4 : 1) + 0.18 * (zoom - 1), t, 0.2);
      pad.halo.gain.setTargetAtTime(immersive ? 0.009 : 0, t, 0.28);
    }
    if (speed === previous?.speed && motion.pan === previous?.pan) return;
    if (!speed) {
      release(wind, 0.12);
      wind = null;
      return;
    }
    if (!wind) {
      if (!noise) {
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const direction = pan(master, 0.01);
      const band = ctx.createBiquadFilter(),
        volume = gain(direction, 0);
      band.type = 'bandpass';
      band.Q.value = 0.75;
      band.connect(volume);
      wind = { volume, band, direction, nodes: [play(source, band, t)] };
    }
    wind.direction.pan?.setTargetAtTime(motion.pan || 0, t, 0.12);
    wind.band.frequency.setTargetAtTime(200 + speed * 530, t, 0.08);
    wind.volume.gain.setTargetAtTime(0.027 * speed, t, 0.06);
  }
  let nextStar = ctx.currentTime + 12;
  function meteor(x) {
    if (ctx.currentTime < nextStar || wind || charge) return;
    nextStar = ctx.currentTime + 20;
    chime(phrase(0.26), world.notes[world.notes.length - 1] * 1.5, 0, 0.007, 1.15, x * 0.66, 0.09);
  }
  function dispose() {
    const t = ctx.currentTime;
    hold(master.gain, t);
    master.gain.setTargetAtTime(0, t, 0.012);
    for (const source of sources) source.stop(t + 0.08);
    // Drop the entire echo path as well as any future scheduled notes.
    if (ctx.state !== 'running') filter.disconnect();
    else setTimeout(() => filter.disconnect(), 120);
  }
  newPad(1.6);
  motion = null;
  updateView(initialMotion);
  return { signature, arrive, note, charging, cancel, jump, updateView, meteor, dispose, setVolume };
}
