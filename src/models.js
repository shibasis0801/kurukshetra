import * as T from 'three'
import animals from './animals.bin'
import {
  Form,
  rgb,
  PI,
  sin,
  cos,
  abs,
  tau,
  gold,
  brass,
  wood,
  white,
  black,
  cream,
  rng,
  sqrt,
  clamp,
  v,
} from './base.js'
let offset = 0
const hides = Array.from({ length: 6 }, () => {
  const q = new DataView(animals.buffer, animals.byteOffset + offset)
  const n = q.getUint32(0, true),
    nf = q.getUint32(4, true),
    g = new T.BufferGeometry()
  offset += 8
  const xyz = new Int16Array(animals.buffer, animals.byteOffset + offset, n * 3)
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Float32Array.from(xyz, (x) => x / 5000),
      3,
    ),
  )
  offset += xyz.length * 2
  g.setIndex(new T.BufferAttribute(new Uint16Array(animals.buffer, animals.byteOffset + offset, nf), 1))
  offset += nf * 2
  g.computeVertexNormals()
  return g
})
// Recumbent mounts have their own geometry and no rider, mast or canopy.
// Keep the scanned hide, curl the lower limbs into the body and let the
// neck and head rest on the earth independently from the rib cage.
export function recumbent(ele, d) {
  const f = new Form(d),
    g = hides[(ele ? 3 : 0) + d].clone()
  const p = g.attributes.position,
    r = ele ? 0.744 : 0.307,
    b = ele ? 1.82 : 1.16
  const smooth = (a, x) => Math.min(1, Math.max(0, x / a))
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const leg = smooth(0.48 * b, b * 0.81 - y),
      neck = smooth(b * 0.68, x - 0.4 * b)
    const side = Math.sign(z)
    let depth = (y - b) * 0.93 + neck * 0.34 * b
    const lower = smooth(0.45 * b, 0.48 * b - y)
    x += leg * (x > 0 ? -0.28 : 0.24) * b + lower * 0.18 * b + neck * neck * 0.086 * b
    depth += lower * 0.186 * b + leg * side * 0.17 * b
    const h = r + z * (1 - neck * 0.25) - r * (0.36 * neck + 0.36 * leg) + 0.12 * leg * b * side
    p.setXYZ(i, x, Math.max(0.018, h), depth)
  }
  g.computeVertexNormals()
  f.add(g, 0, 0, 0, 1, 1, 1, ele ? 0x746f68 : 0xead1c1, 5)
  if (ele) {
    // Split carrier rails and a folded awning in the dirt.
    for (let s of [-1, 1])
      f.rod([-0.85, 0.12, 1.58 + s * 0.41], [0.9, 0.081, 1.78 + s * 0.35], 0.063, wood)
    for (let i = -2; i <= 2; i++) f.rod([i * 0.37, 0.1, 1.13], [i * 0.39, 0.116, 2.14], 0.043, brass)
    f.sheet(
      10,
      10,
      (u, v) => [
        (u - 0.5) * 1.83,
        0.17 + 0.058 * sin(u * 17 + v * 3) + 0.036 * sin(v * 16),
        1.36 + v * 0.72 + 0.14 * sin(u * 5),
      ],
      white,
      2,
    )
    f.rod([1.08, 0.08, 1.39], [1.825, 0.097, 2.13], 0.045, brass)
  } else {
    f.line(
      [
        [-0.78, 0.24, 0.16],
        [-1.06, 0.137, 0.32],
        [-1.31, 0.06, 0.22],
        [-1.62, 0.048, 0.293],
      ],
      0.063,
      0x331b13,
      6,
    )
    for (let s of [-1, 1])
      f.line(
        [
          [0.61, 0.39, 0.686],
          [1.08, 0.25, 1.04],
          [1.33, 0.086, 0.997 + s * 0.14],
        ],
        0.013,
        wood,
      )
  }
  return f.geometry()
}
export function mount(ele, d) {
  const f = new Form(d),
    detail = !d
  f.add(hides[(ele ? 3 : 0) + d], 0, 0, 0, 1, 1, 1, ele ? 0x78716b : 0xfbf1df, 5)
  if (!ele) {
    // Taper separate locks away from the dock. Keep the outer silhouette
    // at the cavalry LOD, where the old single cylinder read as a fifth leg.
    const locks = detail ? 17 : d === 1 ? 5 : 1
    const steps = detail ? 9 : 4
    const hair = [0x342620, 0x533d31, 0x6a5242, 0x48322a]
    for (let j = 0; j < locks; j++) {
      const a = j * 2.4,
        radius = Math.sqrt(j / locks)
      let last = [-0.89, 1.487, 0]
      for (let i = 1; i <= steps; i++) {
        const t = i / steps,
          spread = radius * (0.043 + 0.077 * t)
        const end = [
          -0.89 - 0.24 * (1 - Math.exp(-10 * t)) - 0.106 * t * t + spread * cos(a + 1.4 * t),
          1.487 - (1.26 - radius * (0.139 + 0.065 * cos(a))) * t,
          spread * sin(a + t) + 0.046 * sin(5 * t),
        ]
        const r = (detail ? 0.034 : d === 1 ? 0.053 : 0.081) * (1 - 0.44 * t)
        f.rod(last, end, r, hair[j % 4], 6, i === steps ? 0.002 : r, 5)
        last = end
      }
    }
    // Follow the poll and withers, with a broken edge over the neck.
    f.oval(0.566, 1.885, 0, 0.349, 0.088, 0.107, hair[0], 6, 0, 0, 0.822)
    if (d < 2) {
      const count = detail ? 52 : 14
      for (let j = 0; j < count; j++) {
        const t = j / count
        const x = 0.302 + 0.536 * t
        const h = 1.722 + t * (0.592 - 0.198 * t) + 0.008 * sin(61 * t)
        const fall = 0.19 + 0.054 * sin(92 * t) + 0.027 * cos(43 * t)
        const side = j % 5 === 1 ? -1 : 1
        // Curved ribbons lie down the crest. Offset their roots along
        // the slope so the outline reads as continuous hair in profile.
        f.sheet(
          detail ? 3 : 1,
          detail ? 7 : 4,
          (u, v) => {
            const across = (u - 0.5) * (detail ? 0.033 : 0.097) * (1 - 0.92 * v * v)
            return [
              x + across - 0.107 * v - 0.028 * sin(4 * v),
              h + across * (1 - 0.6 * t) - fall * v * v + 0.009 * sin(PI * u + v),
              side * ((0.245 - 0.05 * t) * sin(v * 1.493) + 0.011 * sin(PI * u)),
            ]
          },
          hair[j % 4],
          6,
        )
      }
    }
    f.sheet(
      detail ? 20 : 6,
      detail ? 28 : 6,
      (u, t) => {
        const a = 3.54 * t - 1.77,
          x = u * 0.794 - 0.563
        return [x, 1.236 + (0.472 + 0.018 * cos(u * 6)) * cos(a), (0.396 + 0.008 * sin(8 * u)) * sin(a)]
      },
      white,
      12,
    )
    for (let s of [-1, 1]) {
      f.oval(1.076, 1.843, s * 0.176, 0.036, 0.023, 0.023, 0x180e0a, 6)
      f.oval(1.078, 1.85, s * 0.2, 0.006, 0.006, 0.003, white, 1)
      f.line(
        [
          [0.817, 2.076, s * 0.121],
          [0.954, 1.881, s * 0.201],
          [1.233, 1.541, s * 0.143],
        ],
        0.019,
        0x69381d,
      )
      f.line(
        [
          [1.307, 1.723, s * 0.033],
          [1.263, 1.671, s * 0.136],
          [1.19, 1.54, s * 0.135],
          [1.232, 1.491, s * 0.048],
        ],
        0.016,
        brass,
        1,
      )
      f.line(
        [
          [1.266, 1.542, s * 0.142],
          [0.741, 1.337, s * 0.244],
          [0.285, 1.388, s * 0.344],
          [-0.198, 1.562, s * 0.297],
        ],
        0.01,
        wood,
      )
      if (d < 2) {
        f.ring(1.232, 1.54, s * 0.129, 0.047, 0.006, gold)
        f.oval(0.985, 1.899, s * 0.192, 0.041, 0.041, 0.008, gold, 1)
        f.line(
          [
            [0.424, 1.728, 0.179 * s],
            [0.549, 1.536, 0.295 * s],
            [0.704, 1.283, s * 0.271],
            [0.772, 1.169, 0.078 * s],
          ],
          0.039,
          brass,
          1,
        )
        if (detail)
          for (let j = 0; j < 8; j++) {
            f.oval(
              0.498 + 0.037 * j,
              1.594 - 0.052 * j,
              s * (0.288 + 0.026 * sin(0.623 * j) - (0.061 * j) / 7),
              0.02,
              0.027,
              0.017,
              gold,
              1,
            )
            f.oval(-0.533 + 0.1 * j, 1.135, 0.393 * s, 0.02, 0.054, 0.018, gold, 1)
          }
      }
    }
  } else {
    for (let s of [-1, 1]) {
      f.oval(2.142, 2.407, s * 0.47, 0.067, 0.045, 0.03, 0x1e1513)
      f.oval(2.162, 2.421, s * 0.501, 0.009, 0.008, 0.007, cream, 1)
      let a = [2.041, 1.912, 0.338 * s]
      const n = detail ? 20 : 6
      for (let k = 1; k <= n; k++) {
        const t = k / n,
          b = [
            2.041 + 1.104 * t,
            1.912 - 0.292 * sin(2.69 * t) + 0.052 * t,
            s * (0.338 + 0.282 * sin(t * 2.18)),
          ]
        f.rod(a, b, 0.128 * (1 - (k - 1) / n) ** 0.61, white, 0, 0.128 * (1 - t) ** 0.61 + 0.002, 12)
        a = b
      }
      f.oval(2.165, 1.872, 0.39 * s, 0.107, 0.141, 0.139, brass, 1, 0, 0, -0.411)
      if (d < 2) {
        f.line(
          [
            [1.35, 2.847, s * 0.556],
            [1.633, 2.373, s * 0.852],
            [1.824, 2.033, s * 0.61],
            [1.912, 1.716, s * 0.236],
          ],
          0.022,
          cream,
        )
        for (let i = 0; i < 16; i++) {
          const x = -1.392 + i * 0.145
          f.oval(x, 1.458 + 0.078 * cos(x * 2), s * 0.96, 0.037, 0.077, 0.037, gold, 1)
        }
      }
    }
    f.sheet(
      detail ? 30 : 8,
      detail ? 36 : 8,
      (u, t) => {
        const a = 4.323 * t - 2.161,
          x = u * 2.284 - 1.449
        return [
          x,
          2.049 + 1.04 * cos(a) - 0.11 * x * x,
          0.97 * clamp(sin(a) * 1.11, -1, 1) + 0.021 * sin(u * 46),
        ]
      },
      0xd9d1b2,
      12,
    )
    f.sheet(
      detail ? 14 : 5,
      detail ? 19 : 7,
      (u, t) => {
        const a = 1.16 * (u - 0.5)
        return [
          1.62 + 0.897 * sin(t * 1.646) - a * a * 0.5,
          3.202 - t * t * 1.163 - 0.15 * abs(a),
          a * (1.07 - 0.49 * t),
        ]
      },
      0xfbeaaf,
      12,
    )
    f.line(
      [
        [-1.824, 2.402, 0],
        [-2.08, 1.69, 0.151],
        [-2.01, 0.834, 0.163],
        [-2.12, 0.504, 0.186],
      ],
      0.046,
      0x5b5145,
    )
    f.oval(-2.136, 0.421, 0.173, 0.09, 0.192, 0.082, black)
    f.box(-0.217, 3.133, 0, 1.715, 0.214, 1.218, wood)
    for (let s of [-1, 1]) {
      f.box(-0.217, 3.407, s * 0.576, 1.681, 0.451, 0.073, brass, 1)
      f.box(-0.217, 3.695, s * 0.576, 1.747, 0.084, 0.092, gold, 1)
      for (let p of [-1, 1])
        f.rod(
          [-0.217 + p * 0.755, 3.331, s * 0.521],
          [-0.217 + p * 0.755, 4.874, s * 0.521],
          0.043,
          brass,
          1,
        )
    }
    f.oval(-0.215, 4.873, 0, 1.308, 0.286, 1.081, 0xffecd4, 2, 0, 0, 0, 24)
    f.rod([-0.215, 4.947, 0], [-0.215, 5.56, 0], 0.197, gold, 1, 0.019)
    if (detail)
      for (let j = 0; j < 32; j++) {
        const a = (j * tau) / 32
        f.oval(-0.215 + 1.249 * sin(a), 4.757, 1.042 * cos(a), 0.03, 0.104, 0.03, gold, 1)
      }
  }
  return f.geometry()
}
function wheel(f, r, d) {
  f.ring(0, 0, 0, r, 0.062, wood, 0, 0, 0, 0, d === 2 ? 48 : 56)
  if (d < 2) {
    f.ring(0, 0, 0, r + 0.044, 0.021, 0x4a3631, 1, 0, 0, 0, 56)
    for (let s of [-1, 1]) f.ring(0, 0, s * 0.047, r - 0.016, 0.019, brass, 1, 0, 0, 0, 56)
  }
  for (let j = 0; j < (d === 2 ? 4 : 14); j++) {
    const a = (tau * j) / (d === 2 ? 4 : 14),
      x = sin(a),
      y = cos(a)
    f.rod([0.026 * x, 0.026 * y, 0], [r * x, r * y, 0], 0.043, wood, 0, 0.026)
    if (!d) f.oval(x * (r - 0.119), y * (r - 0.119), 0, 0.04, 0.08, 0.035, brass, 1, 0, 0, -a)
  }
  f.rod([0, 0, -0.183], [0, 0, 0.183], 0.134, brass, 1, 0.134, 18)
  f.oval(0, 0, 0, 0.109, 0.109, 0.234, gold, 1)
}
export function vehicle(kind, d) {
  const f = new Form(d)
  if (kind === 'wheel') {
    wheel(f, 0.684, d)
    return f.geometry()
  }
  if (kind === 'ruin') {
    f.at(0.23, 0.13, -1.27, -1.52, 0.21, 0.04)
    wheel(f, 0.619, d)
    f.at(-0.325, 0.644, 0.755, -0.329, 0, -0.117)
    wheel(f, 0.658, d)
    f.at()
    f.rod([-0.25, 0.09, -0.91], [-0.327, 0.639, 0.77], 0.092, wood)
    for (let i = -3; i <= 3; i++) {
      let x = i * 0.214
      f.rod(
        [x, 0.123 + 0.016 * i, -0.782],
        [x - 0.025, 0.71, 0.63],
        0.108,
        i % 2 ? wood : 0x90542a,
        0,
        0.093,
        5,
      )
    }
    for (let i = 0; i < 5; i++) {
      const x = i * 0.325 - 0.822
      f.rod(
        [x, 0.142, -0.736],
        [x - 0.15, 0.36 + 0.26 * sin(i * 1.27) ** 2, -0.801],
        0.077,
        wood,
        0,
        0.042,
      )
    }
    f.rod([0.59, 0.57, 0.366], [2.27, 0.06, 0.82], 0.074, wood, 0, 0.033)
    f.rod([0.456, 0.103, -0.53], [1.686, 0.047, -0.471], 0.062, wood, 0, 0.043)
    f.box(-0.32, 0.16, -0.65, 0.93, 0.044, 0.41, 0xde9045, 2, -0.018, 0.19, 0.09)
    return f.geometry()
  }

  if (kind === 'team' && d < 2)
    for (let j = 0; j < 4; j++) {
      const end = 1.009 * (j - 1.5)
      for (const side of [-1, 1]) {
        const path = Array.from({ length: 13 }, (_, i) => {
          const t = i / 12
          return [
            0.49 + t * (3.998 + 0.144 * cos(j * 2)),
            1.832 - 0.384 * t - 0.118 * sin(PI * t),
            -0.301 + (end + 0.301) * Math.min(1, t * 2) + side * (0.138 + 0.266 * sin(PI * t)),
          ]
        })
        f.line(path, 0.011, 0x6b401d, 5)
        for (let i = 4; i < 12; i += 4) f.oval(...path[i], 0.019, 0.017, 0.017, brass, 1, 0, 0, 0, 6)
      }
    }
  f.box(0, 0.864, 0, 1.57, 0.158, 1.764, wood)
  f.rod([0, 0.731, -1.27], [0, 0.731, 1.27], 0.104, wood)
  for (let s of [-1, 1]) {
    {
      f.at(0, 0.734, s * 1.015)
      const first = f.count
      wheel(f, 0.676, d)
      // A negative U tags the rolling rim and spokes, leaving the fixed axle alone.
      for (let i = first; i < f.count; i++) f.u[i * 2] -= 4
      f.at()
    }
    f.box(0, 1.311, 0.839 * s, 1.56, 0.774, 0.089, wood)
    f.box(0, 1.302, 0.891 * s, 1.462, 0.625, 0.024, 0xedbe87, 2)
    for (let h of [0.953, 1.689]) f.box(0, h, 0.853 * s, 1.64, 0.077, 0.135, brass, 1)
    if (!d)
      for (let i = -3; i <= 3; i++) {
        f.ring(i * 0.202, 1.328, s * 0.923, 0.085, 0.013, gold)
        f.oval(i * 0.202, 1.328, s * 0.923, 0.042, 0.09, 0.023, gold, 1)
      }
    f.rod(
      [0.341, 0.858, (kind === 'team' ? 0.982 : 0.647) * s],
      [3.92, 1.273, (kind === 'team' ? 1.009 : 0.644) * s],
      0.059,
      wood,
    )
    f.oval(0.814, 1.751, s * 0.857, 0.091, 0.178, 0.089, gold, 1)
  }
  f.box(0.761, 1.349, 0, 0.114, 0.824, 1.761, brass, 1)
  {
    if (kind === 'team') {
      for (let j = 0; j < 4; j++) {
        const z = (j - 1.5) * 1.009
        const bow = Array.from({ length: 11 }, (_, i) => {
          const a = (PI * i) / 10
          return [3.92 - 0.381 * sin(a), 1.273 + 0.431 * sin(a), z - 0.5045 * cos(a)]
        })
        f.line(bow, 0.03, wood)
        for (const i of [1, 5, 9]) f.oval(...bow[i], 0.047, 0.045, 0.047, brass, 1)
      }
    } else f.rod([3.875, 1.302, -1.85], [3.875, 1.302, 1.85], 0.052, wood)
    f.rod([-0.653, 1.232, 0.667], [-0.653, 4.142, 0.667], 0.041, gold, 1)
    f.oval(-0.653, 3.572, 0.667, 1.05, 0.169, 1.045, 0xe69832, 1, 0, 0, 0, 26)
    if (!d)
      for (let i = 0; i < 40; i++) {
        const a = (tau * i) / 40
        f.oval(-0.653 + 1.01 * sin(a), 3.509, 0.667 + 1.01 * cos(a), 0.016, 0.092, 0.016, cream, 1)
      }
  }
  return f.geometry()
}
export function standard(d) {
  const f = new Form(d)
  f.rod([0, 0, 0], [0, 5.405, 0], 0.039, wood, 0, 0.026)
  f.rod([0, 4.94, 0], [0, 5.526, 0], 0.051, gold, 1, 0.032)
  f.oval(0, 5.422, 0, 0.119, 0.189, 0.119, brass, 1)
  if (d < 2) {
    f.ring(0, 5.771, 0, 0.205, 0.024, gold)
    f.oval(0, 5.771, 0, 0.085, 0.085, 0.047, gold, 1)
    for (let i = 0; i < 10; i++)
      f.rod(
        [0, 5.771, 0],
        [0.247 * cos((tau * i) / 10), 5.771 + 0.247 * sin((tau * i) / 10), 0],
        0.013,
        gold,
        1,
      )
  }
  f.sheet(
    [36, 14, 5][d],
    [14, 6, 3][d],
    (u, t) => [
      0.01 + u * (2.394 - 0.576 * (1 - abs(2 * t - 1)) ** 3),
      3.78 + 1.329 * t - 0.181 * sin(2.9 * u),
      0.028 * sin(u * 26 + t * 3),
    ],
    white,
    3,
  )
  if (d < 2)
    for (let i = 0; i < 2; i++)
      f.sheet(
        23,
        2,
        (u, t) => [0.024 + u * (2.7 - i * 0.57), 3.646 - i * 0.149 + 0.087 * t - 0.46 * u, 0.017 * i],
        i ? white : gold,
        13,
      )
  return f.geometry()
}
export function stuff(kind, d) {
  const f = new Form(d)
  if (kind === 'awning') {
    for (let s of [-1, 1]) {
      for (let z of [-2, 2]) f.rod([3 * s, 0, z], [3 * s, 2.627, z], 0.072, wood)
      f.sheet(
        d === 2 ? 2 : d ? 6 : 12,
        d === 2 ? 3 : d ? 6 : 12,
        (u, t) => [
          3.23 * t * s,
          4.16 - t * 1.675 - 0.216 * sin(t * PI) + 0.047 * cos(u * 46),
          4.58 * (u - 0.5),
        ],
        white,
        12,
      )
      f.box(3.087 * s, 1.337, 0, 0.027, 2.6, 4.321, cream, 2)
    }
    f.box(0, 1.313, -2.199, 6.199, 2.65, 0.051, white, 2)
    f.rod([0, 0.03, -2.153], [0, 4.512, -2.153], 0.055, wood)
  } else if (kind === 'pot' || kind === 'crack') {
    const h = kind === 'pot' ? 1 : 0.55
    f.sheet(
      d === 2 ? 7 : d ? 14 : 32,
      d === 2 ? 4 : d ? 9 : 23,
      (u, t) => {
        let a = tau * u,
          y = t * h,
          r = 0.118 + 0.168 * sin(y * PI) ** 0.7 - 0.129 * y * y + 0.099 * y ** 16
        return [r * sin(a), 0.65 * y + (h < 1 ? 0.098 * sin(a * 8) * t ** 6 : 0), r * cos(a)]
      },
      0xad5836,
      0,
    )
    f.ring(0, 0.304 * h, 0, 0.262, 0.026, 0xcc3421, 0, PI / 2)
    f.box(0.311, 0.089, 0, 0.449, 0.034, 0.18, 0xb82718, 0, 0, -0.5, -0.4)
  } else if (kind === 'cover') {
    f.sheet(
      d ? 3 : 21,
      d ? 5 : 32,
      (u, t) => [
        (u - 0.5) * 0.89,
        0.031 +
          sin(PI * u) ** 0.5 *
            sin(PI * t) ** 0.4 *
            (0.321 + 0.026 * cos(32 * u + 4 * t) + 0.045 * sin(t * 23)),
        (t - 0.5) * 2.08,
      ],
      white,
      2,
    )
  } else if (kind === 'disc') {
    f.rod([0, 0, 0], [0, 0.071, 0], 0.376, wood, 0, 0.358, 22)
    f.ring(0, 0.063, 0, 0.348, 0.023, brass, 1, PI / 2)
    f.oval(0, 0.085, 0, 0.131, 0.08, 0.131, brass, 1)
    if (!d)
      for (let j = 0; j < 9; j++)
        f.oval(
          0.256 * cos((j * tau) / 9),
          0.076,
          0.256 * sin((j * tau) / 9),
          0.023,
          0.023,
          0.023,
          gold,
          1,
        )
  } else if (kind === 'kit') {
    f.box(-0.119, 0.077, 0, 1.39, 0.038, 0.061, 0x887965, 1, 0, 0.347, 0.071)
    f.box(-0.723, 0.036, 0.222, 0.319, 0.064, 0.07, wood, 0, 0, 0.347)
    f.oval(0.493, 0.093, -0.166, 0.138, 0.16, 0.129, 0x965d34, 1, 0, 0, 0.821)
    f.line(
      [
        [-0.982, 0.057, 0.63],
        [-0.423, 0.071, 0.296],
        [0.142, 0.08, 0.275],
        [0.691, 0.044, 0.439],
      ],
      0.024,
      wood,
    )
  } else if (kind === 'pyre') {
    for (let i = 0; i < 15; i++) {
      let a = i * 2.4,
        x = 0.65 * cos(a),
        z = 0.65 * sin(a)
      f.rod([x, 0.091, z], [-x * 0.48, 0.244 + 0.105 * sin(i), -z * 0.23], 0.102, 0x41281f)
    }
    for (let i = 0; i < (d === 0 ? 12 : 6); i++) {
      const a = i * 2.4,
        height = 0.65 + 0.59 * sin(i * 7.264) ** 2,
        r = (0.32 * (i % 4)) / 3
      f.sheet(
        2,
        d === 0 ? 6 : 3,
        (u, t) => {
          const w = (u - 0.5) * (0.532 - 0.167 * t)
          return [r * sin(a) + w * cos(a), 0.114 + height * t, r * cos(a) - w * sin(a)]
        },
        0xff9732,
        14,
      )
    }
  } else if (kind === 'tree') {
    const r = rng(192)
    function foliage(x, y, z, w, h, a, k) {
      for (let i = 0; i < 3; i++) {
        const start = f.count,
          ang = a + (i * PI) / 3
        f.sheet(
          2,
          2,
          (u, t) => [x + (u - 0.5) * w * cos(ang), y + h * t, z + (u - 0.5) * w * sin(ang)],
          white,
          7,
        )
        for (let j = start; j < f.count; j++) {
          f.u[2 * j] = 0.0031 + (i + f.u[2 * j] * 0.981) / 3
          f.u[2 * j + 1] = 0.0031 + (k + f.u[2 * j + 1] * 0.981) / 3
        }
      }
    }
    if (d > 0) {
      // Offset leaning boughs and cupped crown surfaces, also seen from above.
      f.rod([0, -0.25, 0], [0.2, 6.9, -0.26], 0.34, 0x4a3729, 0, 0.14, 6)
      for (let j = 0; j < (d === 1 ? 6 : 4); j++) {
        const a = j * 2.4,
          r = j ? 2.41 + rng(442 + j)() : 0
        const x = r * cos(a),
          z = r * sin(a),
          y = (j ? 4 : 6.2) + 0.73 * sin(3 * a)
        foliage(x, y - 1.4, z, 5.2, 5.26, a, j % 3)
        const start = f.count
        f.sheet(
          4,
          4,
          (u, v) => {
            const dx = u - 0.5,
              dz = v - 0.5
            return [
              x + dx * 6.68,
              y + 3.07 - 5.38 * (dx * dx + dz * dz) + 0.71 * sin(a) * dx,
              z + dz * 6.68,
            ]
          },
          white,
          7,
          true,
        )
        for (let i = start; i < f.count; i++) {
          f.u[i * 2] = ((j % 3) + 0.017 + 0.964 * f.u[i * 2]) / 3
          f.u[i * 2 + 1] = (0.017 + 0.964 * f.u[i * 2 + 1]) / 3
        }
      }
      return f.geometry()
    }
    function branch(x, y, z, w, a, l, b, k) {
      let X = x + sin(a) * cos(b) * l,
        Y = y + sin(b) * l,
        Z = z + cos(a) * cos(b) * l
      f.rod([x, y, z], [X, Y, Z], w, 0x473326, 0, w * 0.7)
      if (k > 0) {
        for (let i = 0; i < (k === 4 ? 7 : 3); i++)
          branch(
            X,
            Y,
            Z,
            w * (0.48 + r() * 0.23),
            a + (i - 1) * 1.232 + r(),
            l * (0.625 + r() * 0.209),
            0.289 + r() * 0.794,
            k - 1,
          )
      } else foliage(X, Y - 0.5, Z, 2.874 + r() * 1.45, 1.624 + r() * 0.69, a, 0)
    }
    branch(0, -0.31, 0, 0.612, 0, 3.39, 1.629, 3 - d)
    for (let i = 0; i < 12; i++)
      f.rod([0, 1.733, 0], [1.19 * cos(i * 2.4), -0.098, 1.06 * sin(i * 2.4)], 0.216, 0x453123, 0, 0.072)
  } else if (kind === 'tuft') {
    const r = rng(359)
    for (let i = 0; i < (d ? 5 : 19); i++) {
      const a = r() * tau,
        x = r() - 0.5,
        z = r() - 0.5,
        h = 0.106 + r() * 0.391
      f.sheet(
        1,
        d ? 1 : 3,
        (u, t) => [
          x + 0.24 * cos(a) * t * t + 0.045 * (u - 0.5) * sin(a) * (1 - t * 0.86),
          -0.025 + h * t,
          z + 0.24 * sin(a) * t * t - 0.045 * (u - 0.5) * cos(a) * (1 - t * 0.86),
        ],
        i % 3 ? 0xd5a966 : 0x9b893f,
        9,
      )
    }
  } else if (kind === 'rock') {
    f.oval(0, 0, 0, 0.143, 0.083, 0.093, 0x806444, 0, 0.372, 0.23, 0.21, 8)
  }
  return f.geometry()
}
