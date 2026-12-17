import * as T from 'three'
import features from './features.bin'
import expression from './expression.bin'
import { abs, cos, sin, ramp, PI, rng, gold, tau } from './base.js'

// MPFB deviations from the same neutral mesh used in Akbar, in tenths of a millimetre.
const count = features.length / 38
const indices = new Uint16Array(features.buffer, features.byteOffset, count)
const offsets = new Int8Array(features.buffer, features.byteOffset + count * 2, 36 * count)
export function sculpt(g, role, kind) {
  const p = g.attributes.position
  const preset =
    [3, 11, 6, 4][role] ??
    ({ woman: 2, elder: 6, prince: 5, guard: 0, drummer: 10, carrier: 1 }[kind] || 0)
  for (let j = 0; j < count; j++) {
    const i = indices[j],
      k = 3 * (preset * count + j)
    for (let d = 0; d < 3; d++) p.array[i * 3 + d] += offsets[k + d] * 0.0001
  }
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      ax = abs(x)
    // Broader jaws, temples and necks, without moving the eye sockets or rig.
    if (y > 1.39) {
      const chin = (1 - ramp(1.53, 1.593, y)) * ramp(1.43, 1.49, y)
      const bulk = role === 1 ? 0.194 : role === 2 ? 0.104 : role === 0 ? 0.042 : role === 3 ? 0.073 : 0
      x *= 1 + bulk * chin
      z += bulk * chin * (z + 0.055) * 0.27
      const ridge =
        (1 - ramp(0.004, 0.024, abs(y - 1.617))) * (1 - ramp(0.023, 0.047, ax)) * ramp(0.085, 0.119, -z)
      y -= ridge * (role === 1 ? 0.004 : 0.0022)
      z -= ridge * 0.002
      if (role >= 0 && z < -0.084) {
        const nose = (1 - ramp(0.005, 0.018, ax)) * ramp(1.555, 1.578, y) * (1 - ramp(1.592, 1.621, y))
        const wing =
          ramp(0.003, 0.012, ax) * (1 - ramp(0.013, 0.022, ax)) * (1 - ramp(0.002, 0.014, abs(y - 1.57)))
        const cheek =
          ramp(0.024, 0.044, ax) * (1 - ramp(0.059, 0.076, ax)) * (1 - ramp(0.004, 0.023, abs(y - 1.576)))
        x += Math.sign(x) * wing * [-0.0006, 0.0022, 0.0011, -0.0011][role]
        z -=
          nose * [0.0016, -0.0014, 0.0042, 0.001][role] + cheek * [0.0017, 0.0006, 0.0012, 0.0025][role]
      }
    } else if (role === 1 && ax > 0.13 && y > 0.89) {
      const a = ramp(0.89, 1.08, y) * (1 - ramp(1.32, 1.39, y))
      x += (x - Math.sign(x) * 0.19) * a * 0.235
      z += (z - 0.024) * a * 0.26
    }
    // Curl the open bind-pose fingers inward around each hand's grip.
    if (kind !== 'woman' && kind !== 'carrier' && ax > 0.15 && y < 0.838 && y > 0.685) {
      const t = 1 - ramp(0.699, 0.839, y)
      x += Math.sign(x) * (0.016 * t - 0.023 * t * t)
      z += (x > 0 ? 0.056 : 0.058) * t * t
      y += 0.081 * t * t
    }
    p.setXYZ(i, x, y, z)
  }
}

// The extra attributes are present only on close meshes, never on the thousands
// of simplified instances. Each face unit stores sparse signed displacements.
export function expressive(g, lids = []) {
  const a = new DataView(expression.buffer, expression.byteOffset, expression.length)
  for (const [k, name] of ['blinkDelta', 'cheekDelta', 'mouthDelta'].entries()) {
    const data = new Int8Array(g.attributes.position.count * 3)
    for (let j = 0; j < expression.length; j += 11) {
      const id = a.getUint16(j, true)
      for (let d = 0; d < 3; d++) data[id * 3 + d] = a.getInt8(j + 2 + k * 3 + d)
    }
    for (const [i, a, b, u] of lids) {
      for (let j = 0; j < 3; j++)
        data[i * 3 + j] = Math.round(data[a * 3 + j] * (1 - u) + data[b * 3 + j] * u)
    }
    g.setAttribute(name, new T.BufferAttribute(data, 3))
  }
  return g
}

// Indices on the two sculpted eyelid rims in cast.bin, from tear duct to
// outer canthus. Lash roots and moist lower margin inherit each blink.
const rims = [
  [
    [62, 59, 55, 3, 2, 7, 10, 13],
    [64, 5230, 50, 7032, 7034, 7036, 36, 33, 30],
  ],
  [
    [7106, 7103, 7099, 7047, 7046, 7051, 7054, 7057],
    [7108, 12043, 7094, 13821, 13823, 13825, 7080, 7077, 7074],
  ],
]
function eyelids(f, side) {
  const [top, lower] = rims[side < 0 ? 1 : 0]
  const jitter = rng(side > 0 ? 340 : 468)
  f.lids ??= []
  const along = (ids, u) => {
    const at = u * (ids.length - 1)
    const j = Math.min(ids.length - 2, Math.floor(at))
    const a = ids[j],
      b = ids[j + 1],
      t = at - j
    f.lids.push([start++, a, b, t])
    return [0, 1, 2].map((d) => f.p[a * 3 + d] * (1 - t) + f.p[b * 3 + d] * t)
  }
  let start = f.count
  f.sheet(
    24,
    2,
    (u, t) => {
      const [x, y, z] = along(lower, u)
      return [x, y + t * 0.00048, z - 0.00044 - 0.00039 * sin(t * PI) - 0.00177 * sin(u * PI)]
    },
    0xa9725b,
    8.25,
  )
  for (let i = 0; i < 46; i++) {
    const u = (i + 0.17 + 0.39 * jitter()) / 46
    const length = 0.00117 + 0.00288 * (0.23 + 0.77 * sin(2.36 * u)) * (0.55 + 0.45 * jitter())
    const sweep = 0.64 * u - 0.19 + 0.23 * jitter()
    f.sheet(
      1,
      3,
      (v, t) => {
        const [x, y, z] = along(top, u)
        return [
          x + side * (t * sweep * length + (v - 0.5) * 0.00055 * (1 - 0.92 * t)),
          y + 0.00012 + length * (t * t * 0.66 - 0.18 * t),
          z - 0.00018 - length * t,
        ]
      },
      0x271a13,
      10,
    )
  }
}
export function portrait(f, kind, role, bodyCount) {
  const woman = kind === 'woman',
    elder = kind === 'elder',
    aged = elder || role === 2
  const ey = woman ? 1.598 : elder ? 1.5975 : 1.6013,
    ez = woman ? -0.094 : elder ? -0.095 : -0.09928
  const hair = aged ? 0x3c312c : role === 3 ? 0x2b1c17 : 0x201717
  const hero = role >= 0,
    rand = rng(1235 + role * 12)
  f.j = 4
  for (const i of [-1, 1]) {
    let x = (woman ? 0.0306 : 0.029) * i
    const start = f.count
    f.oval(x, ey, ez, 0.0177, 0.0155, 0.01755, 0xffffff, 8, 0, 0, 0, hero ? 32 : 16)
    for (let k = start; k < f.count; k++) {
      f.u[k * 2] = (f.p[k * 3] - x) / 0.0177
      f.u[k * 2 + 1] = (f.p[k * 3 + 1] - ey) / 0.0155
    }
    if (hero) eyelids(f, i)
    f.ring(0.077 * i, 1.537, -0.014, 0.0146, 0.00205, gold, 1, 0, 0.69 * i, 0, 20)
    if (hero) {
      f.oval(0.077 * i, 1.552, -0.016, 0.006, 0.007, 0.005, gold, 1)
      f.oval(0.078 * i, 1.52, -0.014, 0.0051, 0.008, 0.004, 0xd7c6a2, 11)
    }
  }
  f.oval(0, 1.665, -0.007, 0.083, 0.062, 0.097, hair, 10, 0, 0, 0, 26)
  f.oval(0, 1.592, 0.045, 0.076, 0.098, 0.052, hair, 10)
  if (woman || elder || role === 1) f.oval(0, 1.656, 0.088, 0.073, 0.075, 0.067, hair, 10)
  // Layered wavy locks. Every ribbon has a rounded cross-section and tapers
  // independently, so the hairline continues into the silhouette.
  if (hero)
    f.sheet(
      44,
      8,
      (u, t) => {
        const a = (u - 0.5) * 4.32
        const r = 0.08 + 0.004 * sin(t * PI)
        return [r * sin(a), 1.664 - 0.135 * t + 0.049 * t * (1 - cos(a)), 0.095 * cos(a) + 0.017 * t]
      },
      hair,
      10,
    )
  const locks = hero ? 54 : 14
  for (let i = 0; i < locks; i++) {
    let a = ((i + 0.5) / locks - 0.5) * 3.76,
      phi = rand() * tau
    const len =
      (role === 1 ? 0.206 : role === 3 ? 0.246 : hero ? 0.305 : 0.187) +
      rand() * 0.058 -
      0.071 * (1 - cos(a))
    const shade = aged && rand() > 0.76 ? 0x675a49 : rand() > 0.7 ? 0x39251f : hair
    f.sheet(
      hero ? 4 : 3,
      hero ? 13 : 5,
      (u, t) => {
        const w = (hero ? 0.026 : 0.03) * (1 - t ** 4)
        const wave = 0.004 * sin(14 * t + phi) * t
        const r = 0.075 + 0.022 * t + 0.004 * cos(6 * t + phi) + 0.005 * sin(u * PI) + wave
        return [
          r * sin(a) + (u - 0.5) * w * cos(a) + 0.013 * sin(7 * t + phi) * t * t,
          (role === 1 ? 1.651 : 1.677) - len * t + 0.009 * sin(a * 6 + t * 2),
          -0.013 +
            (0.092 + 0.042 * t * t + 0.009 * sin(u * PI) + wave) * cos(a) -
            (u - 0.5) * w * sin(a) +
            0.037 * t * t,
        ]
      },
      shade,
      hero ? 10.0625 : 10,
    )
  }
  // Lay the temple hair along the skull, between the diadem and the ear.
  if (hero)
    for (const side of [-1, 1])
      for (let row = 0; row < 17; row++) {
        const a = row / 16,
          len = 0.074 + 0.041 * a + rand() * 0.012
        f.sheet(
          2,
          6,
          (u, t) => {
            const angle = 1.55 + 0.69 * a + 0.13 * t + 0.12 * (u - 0.5) + 0.021 * sin(t * 6 + row)
            return [
              side * (0.082 + 0.003 * sin(12 * t + row)) * sin(angle),
              1.674 - t * len + 0.022 * a,
              -0.014 + 0.105 * cos(angle) + 0.016 * t,
            ]
          },
          row % 6 ? hair : 0x473126,
          10.0625,
        )
      }
  if (woman) return
  // Fit each lock of facial hair to the individual jaw, including its morph.
  const roots = []
  for (let i = 0; i < bodyCount; i++) {
    const j = i * 3,
      x = f.p[j],
      y = f.p[j + 1],
      z = f.p[j + 2]
    if (y > 1.488 && y < 1.597 && z < -0.027 && f.n[j + 2] < -0.08) roots.push([x, y, z])
  }
  const beard = role === 1 || aged
  function tuft(x, y, length, dx, w, col, lip) {
    let best = 0.01,
      z = -0.12,
      total = 0,
      height = 0
    for (const [px, py, pz] of roots) {
      const d = (px - x) ** 2 + (py - y) ** 2
      if (d < 0.000124) {
        const w = 1 / (d + 0.000007) ** 2
        total += w
        height += w * pz
      }
      if (d < best) {
        best = d
        z = pz
      }
    }
    if (best > 0.000076 || !total) return
    z = height / total
    const slope = Math.sign(x) * Math.min(1.88, abs(x) * 16)
    const variation = rand()
    f.sheet(
      2,
      hero ? 4 : 3,
      (u, t) => {
        const s = (u - 0.5) * w * (1 - (lip ? 0.77 : 0.43) * t) * (0.66 + 0.34 * ramp(0, 0.23, t))
        return [
          x + s + dx * t + 0.00087 * sin(x * 870 + 9 * t + variation * 6) * t,
          y + 0.002 - length * t + (lip ? 0.003 * t * t : 0),
          z +
            0.0014 -
            0.0005 * sin(PI * u) -
            (0.0038 + 0.0016 * variation + length * 0.154) * sin(t * PI * 0.83) +
            (0.002 + variation * 0.005) * t * t +
            slope * (s + dx * t * 0.48),
        ]
      },
      col,
      hero ? 10.0625 : 10,
    )
  }
  if (beard) {
    for (let i = 0; i < (hero ? 460 : 65); i++) {
      const x = (rand() - 0.5) * (role === 1 ? 0.148 : 0.135),
        q = abs(x) / 0.073
      const y = 1.49 + 0.053 * q * q + rand() * (0.027 + 0.012 * q)
      if (y > 1.52 && abs(x) < 0.025) continue
      tuft(
        x,
        y,
        (0.022 + rand() * 0.011) * (role === 1 ? 1.2 : 0.84),
        -x * 0.061 + 0.0021 * sin(i),
        hero ? 0.0041 + rand() * 0.0048 : 0.011,
        aged && rand() > 0.58 ? 0x655244 : hair,
        false,
      )
    }
  }
  if (role !== 0 || beard) {
    const num = hero ? 81 : 12
    for (const s of [-1, 1])
      for (let i = 0; i < num; i++) {
        const t = i / num,
          x = (0.001 + 0.031 * t) * s
        tuft(
          x,
          1.552 + 0.003 * rand() - 0.01 * t * t,
          0.01 + rand() * 0.005,
          s * (0.008 + 0.007 * t),
          0.0038,
          aged && rand() > 0.57 ? 0x78675a : hair,
          true,
        )
      }
  }
}
