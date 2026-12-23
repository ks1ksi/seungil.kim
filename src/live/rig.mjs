// The skeleton of Cheese: poses in, joints out. From tools/toon/model.html.
const V = {
  add: (a, b) => a.map((x, i) => x + b[i]),
  sub: (a, b) => a.map((x, i) => x - b[i]),
  mul: (a, k) => a.map((x) => x * k),
  len: (a) => Math.hypot(...a),
  nrm: (a) => V.mul(a, 1 / V.len(a)),
}
function ik(a, b, l1, l2, s) {
  let d = V.sub(b, a),
    L = Math.hypot(d[0], d[1])
  const m = (l1 + l2) * 0.995
  if (L > m) {
    d = V.mul(d, m / L)
    b = V.add(a, d)
    L = m
  }
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, l1 * l1 - x * x))
  const u = [d[0] / L, d[1] / L]
  return [a, [a[0] + u[0] * x - u[1] * h * s, a[1] + u[1] * x + u[0] * h * s, (a[2] + b[2]) / 2], b]
}
// yaw: head turn to camera(+z), pitch up, roll
function headM(yaw, pitch, roll) {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll)
  let f = [cy * cp, sp, sy * cp],
    r = [-sy, 0, cy],
    u = [-(sp * cy), cp, -(sp * sy)]
  const r2 = r.map((v, i) => v * cr + u[i] * sr),
    u2 = u.map((v, i) => v * cr - r[i] * sr)
  return [f, u2, r2]
}
function ropes(a, dir, n, len, wv, ph, droop) {
  const o = [a]
  let p = a
  for (let i = 1; i < n; i++) {
    const k = i / (n - 1)
    p = V.add(p, [
      (dir[0] * len) / (n - 1),
      (dir[1] * len) / (n - 1) + Math.cos(ph - k * 4.6) * wv * k - droop * k,
      (dir[2] * len) / (n - 1) + Math.sin(ph - k * 3.5) * wv * 0.6 * k,
    ])
    o.push(p)
  }
  return o
}
function gallop(ph, o = {}) {
  const w = ph * Math.PI * 2,
    s = Math.sin,
    co = Math.cos
  const bob = 0.07 * s(w + 0.6),
    pit = 0.1 * s(w - 0.9) + (o.pit || 0),
    y = 0.8 + bob + (o.y || 0)
  const st = 0.05 * co(w)
  const hip = [-0.47 - st, y - pit * 0.5, 0],
    chest = [0.42 + st, y + pit * 0.5 + 0.02, 0]
  const foot = (b, p, f, z) => {
    const t = w + p
    const R = f ? 0.5 : 0.52
    return [b[0] + (f ? 0.12 : 0.0) + R * co(t), Math.max(0.12, 0.17 + 0.26 * Math.max(0, -s(t)) + (o.y || 0) * 1), z]
  }
  const hb = (z) => [hip[0] - 0.02, hip[1] - 0.12, z],
    fb = (z) => [chest[0] + 0.0, chest[1] - 0.14, z]
  const L = o.legs
    ? o.legs(hip, chest)
    : [
        ...ik(hb(0.2), foot(hip, 0.0, 0, 0.2), 0.4, 0.42, 1),
        ...ik(hb(-0.2), foot(hip, -0.55, 0, -0.2), 0.4, 0.42, 1),
        ...ik(fb(0.19), foot(chest, 2.75, 1, 0.19), 0.38, 0.42, -1),
        ...ik(fb(-0.19), foot(chest, 3.35, 1, -0.19), 0.38, 0.42, -1),
      ]
  const T = ropes([hip[0] - 0.28, hip[1] + 0.14, 0], V.nrm([-0.95, 0.5 + (o.tail || 0), 0.12]), 6, 1.05, 0.085, w, -0.045)
  const HP = [chest[0] + 0.45, chest[1] + 0.56 + 0.03 * s(w - 0.5), 0.06],
    NK = [chest[0] + 0.17, chest[1] + 0.24, 0.02],
    NA = V.nrm([0.55, 0.8, 0.05])
  const kn = [NK[0] - 0.2, NK[1] + 0.12, 0.27]
  return Object.assign(
    {
      hip,
      chest,
      L,
      T,
      HP,
      NK,
      NA,
      HM: headM(o.yaw ?? 0.62, (o.hp || 0) + 0.05 * s(w - 0.3), o.roll || 0),
      S: ropes(kn, V.nrm([-1, 0.22, 0.12]), 6, 1.3, 0.075, w * 1 + 1, 0.0),
      S2: ropes(kn, V.nrm([-1, -0.02, 0.2]), 6, 1.0, 0.07, w + 2.4, 0.0),
    },
    o.x || {},
  )
}
// one-off poses: feet given relative to hips and chest
function pose(o) {
  const w = o.w || 0
  return gallop(o.ph ?? 0.0, {
    ...o,
    legs: (h, c) => {
      const F = o.feet,
        z = [0.2, -0.2, 0.19, -0.19]
      const J = [
        [h[0] - 0.02, h[1] - 0.12],
        [h[0] - 0.02, h[1] - 0.12],
        [c[0], c[1] - 0.14],
        [c[0], c[1] - 0.14],
      ]
      return J.flatMap((j, i) => ik([...j, z[i]], [j[0] + F[i][0], j[1] + F[i][1], F[i][2] ?? z[i]], i < 2 ? 0.4 : 0.38, 0.42, i < 2 ? 1 : -1))
    },
  })
}
const UP = (w) =>
  pose({
    ph: w,
    pit: 0.42,
    hp: 0.12,
    feet: [
      [-0.55, -0.42],
      [-0.42, -0.5],
      [0.5, 0.02],
      [0.62, -0.12],
    ],
    mouth: 0.6,
  })
const DOWN = (w) =>
  pose({
    ph: w,
    pit: -0.22,
    hp: -0.05,
    feet: [
      [-0.1, -0.42],
      [0.08, -0.45],
      [0.42, -0.42],
      [0.3, -0.5],
    ],
    tail: 0.5,
  })
const DASH = (w) =>
  pose({
    ph: w,
    pit: 0.1,
    hp: 0.02,
    yaw: 0.5,
    feet: [
      [-0.72, -0.05],
      [-0.66, -0.2],
      [0.78, 0.22],
      [0.35, -0.35],
    ],
    tail: -0.25,
  })
// Sitting on the ledge, chest up, with a swaying tail.
function sit(ph, o = {}) {
  const w = ph * Math.PI * 2,
    b = 0.012 * Math.sin(w)
  const hip = [-0.3, 0.4, 0],
    chest = [0.12, 0.8 + b, 0]
  const L = [
    ...ik([-0.24, 0.34, 0.24], [0.1, 0.12, 0.31], 0.3, 0.32, 1),
    ...ik([-0.24, 0.34, -0.24], [0.1, 0.12, -0.31], 0.3, 0.32, 1),
    ...ik([0.16, 0.68, 0.15], [0.36, 0.12, 0.15], 0.32, 0.32, -1),
    ...ik([0.16, 0.68, -0.15], [0.4, 0.12, -0.17], 0.32, 0.32, -1),
  ]
  const T = [
    [-0.52, 0.26, 0],
    [-0.82, 0.24, 0.05],
    [-1.08, 0.4, 0.08],
    [-1.16 + 0.05 * Math.sin(w), 0.68, 0.08],
    [-1.08 + 0.12 * Math.sin(w), 0.94, 0.06],
    [-0.94 + 0.2 * Math.sin(w), 1.14, 0.04],
  ]
  const HP = [chest[0] + 0.2, chest[1] + 0.58, 0.05],
    NK = [chest[0] + 0.06, chest[1] + 0.22, 0.02],
    NA = V.nrm([0.18, 0.96, 0.05])
  const kn = [NK[0] + 0.06, NK[1] - 0.05, 0.36]
  return {
    hip,
    chest,
    L,
    T,
    HP,
    NK,
    NA,
    HM: headM(o.yaw ?? 1.0, o.hp ?? 0.02, (o.roll || 0) + 0.02 * Math.sin(w)),
    S: ropes(kn, V.nrm([-0.28, -0.95, 0.12]), 6, 0.5, 0.02, w, 0),
    S2: ropes(kn, V.nrm([0.16, -0.98, 0.12]), 6, 0.42, 0.02, w + 1, 0),
  }
}
// On the edge of the first link, with the tail hanging over it. k sways it.
function ledge(k = 0, o = {}) {
  const p = sit(0, o)
  if (o.paw) {
    const [x, y, z] = o.paw
    p.L.splice(6, 3, ...ik([0.16, 0.72, 0.17], [x, y, z], 0.32, 0.34, -1))
  }
  if (o.low) {
    p.HP[1] -= o.low
    p.HP[0] += o.low * 0.3
  }
  let at = [-0.48, 0.27, 0.0],
    turn = 0
  p.T = [at]
  const bend = [0.16, 0.52, 0.5, 0.26 - 0.16 * k, -0.1 - 0.5 * k],
    near = [0.1, 0.18, 0.12, 0.02, 0]
  for (let i = 0; i < 5; i++) {
    turn += bend[i]
    at = V.add(at, [-0.27 * Math.cos(turn), -0.27 * Math.sin(turn), near[i]])
    p.T.push(at)
  }
  const kn = [p.NK[0] + 0.08, p.NK[1] - 0.06, 0.37]
  p.S = ropes(kn, V.nrm([-0.24, -0.95, 0.1]), 6, 0.5, 0, 0, 0)
  p.S2 = ropes(kn, V.nrm([0.2, -0.97, 0.1]), 6, 0.4, 0, 0, 0)
  return p
}
const camHome = { ro: [3.6, 1.9, 8.6], ta: [-0.02, 0.72, 0], fov: 0.2 }
const camRun = { ro: [3.6, 2.0, 8.6], ta: [0.12, 1.0, 0], fov: 0.182 }

// The same seat as ledge(), for a cat that never stops: everything is a number
// that can be half way. sway bends the tail and lag its tip, reach lifts a paw.
export function perch({
  yaw = 1.15,
  hp = 0.02,
  roll = 0,
  low = 0,
  reach = 0,
  paw = [0.62, 0.95, 0.34],
  sway = 0,
  lag = sway,
  breath = 0,
  wind = 0,
  time = 0,
} = {}) {
  const p = sit(0, { yaw, hp, roll })
  const rise = 0.014 * breath
  p.chest[1] += rise
  p.HP[1] += rise * 1.25 - low
  p.HP[0] += low * 0.3
  p.NK[1] += rise
  const mixed = (a, b) => a + (b - a) * reach
  const rest = [0.36, 0.12, 0.15]
  p.L.splice(
    6,
    3,
    ...ik(
      [0.16, mixed(0.68, 0.72) + rise, mixed(0.15, 0.17)],
      rest.map((v, i) => mixed(v, paw[i])),
      0.32,
      mixed(0.32, 0.34),
      -1,
    ),
  )
  p.L.splice(9, 3, ...ik([0.16, 0.68 + rise, -0.15], [0.4, 0.12, -0.17], 0.32, 0.32, -1))
  let at = [-0.48, 0.27, 0]
  let turn = 0
  p.T = [at]
  const bend = [0.16, 0.52, 0.5, 0.26 - 0.16 * sway, -0.1 - 0.5 * lag]
  const near = [0.1, 0.18, 0.12, 0.02, 0]
  for (let i = 0; i < 5; i++) {
    turn += bend[i]
    at = V.add(at, [-0.27 * Math.cos(turn), -0.27 * Math.sin(turn), near[i]])
    p.T.push(at)
  }
  const knot = [p.NK[0] + 0.08, p.NK[1] - 0.06, 0.37]
  p.S = ropes(knot, V.nrm([-0.24, -0.95, 0.1]), 6, 0.5, 0.05 * wind, time * 1.7, 0)
  p.S2 = ropes(knot, V.nrm([0.2, -0.97, 0.1]), 6, 0.4, 0.05 * wind, time * 1.7 + 1, 0)
  return p
}
export { V, gallop, UP, DOWN, DASH, sit, ledge, camHome, camRun }
