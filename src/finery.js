import { cos, sin, PI, tau, ramp } from './base.js'
const colors = [
  [0xffdb86, 0xb37b3c, 0xf6cf73, 0xf7f0da],
  [0xcc8942, 0x8d4421, 0x9e2221, 0x4e332c],
  [0xf8c461, 0xbc7931, 0xa72b1c, 0x854a28],
  [0xd7ae5e, 0x936439, 0x008879, 0x234841],
]
const npc = [0xd39b52, 0x92552b, 0x8b2720, 0x574536]
const palette = (role) => colors[role] || npc

// Revolved, chased bands. The cross section is given in height, breadth and depth.
function band(f, slices, rows, color, mat = 1, z = 0, slope = 0) {
  f.sheet(
    slices,
    rows.length - 1,
    (u, t) => {
      let a = tau * u,
        [y, w, d] = rows[Math.round(t * (rows.length - 1))]
      return [sin(a) * w, y + slope * cos(a), z + d * cos(a)]
    },
    color,
    mat,
  )
}

export function diadem(f, kind, role) {
  const [g, b, jewel, under] = palette(role),
    hero = role >= 0
  const small = role === 1 || (kind === 'guard' && !hero)
  const height = small ? 0.074 : role === 2 ? 0.203 : role === 3 ? 0.106 : 0.162
  const top = 1.682 + height
  f.j = 4
  const steps = hero ? 96 : 32
  const dome = (u, t) => {
    const a = u * tau
    const r = (1 - 0.92 * t ** 1.62) * (0.099 + (0.0025 + 0.003 * t) * cos(a * 24))
    return [r * sin(a), 1.664 + (top - 1.664) * t + 0.017 * cos(a) * (t - 1), -0.021 + r * 1.207 * cos(a)]
  }
  if (role === 3) f.oval(0, 1.711, -0.015, 0.092, 0.056, 0.112, 0x155548, 19.25, 0, 0, 0.016, 36)
  else f.sheet(steps, hero ? 26 : 8, dome, small ? 0x775138 : b, 6)
  // The lower diadem dips toward the ears but clears both eyebrows.
  f.sheet(
    steps,
    12,
    (u, t) => {
      let a = u * tau,
        d = sin(t * PI),
        lip = 0.003 * cos(t * PI * 4)
      let r = 0.095 + 0.005 * d + lip
      return [
        r * sin(a),
        1.641 + 0.052 * t - 0.019 * cos(a) - 0.012 * sin(a) ** 2,
        -0.019 + 1.231 * r * cos(a),
      ]
    },
    small && hero ? 0x763224 : under,
    6,
  )
  for (let j of [0, 1])
    f.sheet(
      steps,
      4,
      (u, t) => {
        let a = u * tau,
          r = 0.097 + 0.004 * sin(PI * t)
        return [
          r * sin(a),
          1.638 + 0.051 * j + 0.008 * t - 0.019 * cos(a) - 0.012 * sin(a) ** 2,
          -0.019 + 1.24 * r * cos(a),
        ]
      },
      g,
      1,
    )
  if (!hero) {
    f.oval(0, 1.682, -0.146, 0.012, 0.02, 0.008, g, 1, 0, 0, 0, 8)
    return
  }
  // Satyaki's folded green turban alternates bias and tension on each pass.
  if (role === 3) {
    for (let layer = 0; layer < 6; layer++) {
      f.sheet(
        64,
        6,
        (u, v) => {
          let a = u * tau
          const r =
            0.108 - 0.003 * layer + 0.004 * sin(PI * v) + 0.00132 * cos(9 * a + 0.4 * layer + v * 1.1)
          return [
            r * sin(a),
            1.65 +
              0.014 * layer +
              0.033 * v -
              0.014 * cos(a) +
              0.014 * (layer % 2 ? 1 : -1) * sin(a + 0.4),
            -0.015 + 1.241 * r * cos(a),
          ]
        },
        layer % 2 ? 0x12675b : 0x235747,
        19.25,
      )
    }
    for (let i = 0; i < 23; i++) {
      const angle = (i * tau) / 23
      f.oval(
        0.019 * sin(angle),
        1.694 + 0.023 * cos(angle),
        -0.163,
        0.0026,
        0.0029,
        0.0024,
        0xffcf74,
        1,
        0,
        0,
        0,
        7,
      )
    }
    f.oval(0, 1.694, -0.156, 0.024, 0.026, 0.006, g, 1)
    f.oval(0, 1.694, -0.161, 0.015, 0.021, 0.006, jewel, 11)
    return
  }
  // Cusp-shaped leaves and inset enamel, with individual beaded settings.
  const petals = role === 1 ? 18 : 24
  for (let i = 0; i < petals; i++) {
    const center = (i * tau) / petals,
      h = small ? 0.037 : (0.062 + 0.044 * cos(center * 3) ** 2) * (role === 3 ? 0.68 : 1)
    const petal = (u, t, lift = 0) => {
      let a = center + (((u - 0.5) * tau) / petals) * (0.38 + 0.58 * sin(PI * t)) * (1 - t ** 4)
      const r = 0.102 + 0.006 * sin(u * PI) + 0.004 * sin(t * PI) + lift - 0.011 * t * t
      return [sin(a) * r, 1.662 - 0.019 * cos(a) - 0.012 * sin(a) ** 2 + h * t, -0.019 + 1.2 * r * cos(a)]
    }
    f.sheet(8, 10, petal, i % 2 ? g : 0xe4aa52, 6)
    f.sheet(4, 7, (u, t) => petal(0.28 + 0.44 * u, 0.18 + 0.61 * t, 0.0017), i % 3 === 0 ? jewel : b, 11)
    let [x, y, z] = petal(0.5, 0.166, 0.003)
    f.oval(x, y, z, 0.0038, 0.0047, 0.0038, 0xf4dfb8, 1, 0, 0, 0, 7)
  }
  for (let j = 0; j < 3; j++) {
    const row = small ? 0.24 + j * 0.246 : 0.43 + j * 0.203
    f.sheet(
      steps,
      4,
      (u, t) => {
        let [x, y, z] = dome(u, row)
        const k = 1 + 0.109 * sin(PI * t)
        return [x * k, y + 0.008 * t, (z + 0.021) * k - 0.021]
      },
      g,
      1,
    )
  }
  band(
    f,
    32,
    [
      [top - 0.015, 0.028, 0.028],
      [top - 0.001, 0.035, 0.035],
      [top + 0.007, 0.019, 0.019],
      [top + 0.012, 0.022, 0.022],
      [top + 0.032, 0, 0],
    ],
    g,
    1,
    -0.021,
  )
  f.oval(0, 1.697, -0.154, 0.021, 0.034, 0.007, b, 6, 0, 0, 0, 28)
  f.oval(0, 1.695, -0.161, 0.014, 0.023, 0.006, jewel, 11, 0, 0, 0, 22)
  for (let i = 0; i < 22; i++) {
    let a = (tau * i) / 22
    f.oval(0.018 * sin(a), 1.697 + 0.029 * cos(a), -0.16, 0.0028, 0.0031, 0.003, g, 1, 0, 0, 0, 8)
  }
}

function vambrace(f, side, g, b) {
  const left = side < 0
  f.j = left ? 6 : 9
  // The bind pose is asymmetric. Place each cuff in its forearm frame.
  const path = (u, t, lift = 0) => {
    const a = tau * u,
      r = 0.043 + 0.013 * t + 0.003 * cos(a * 8) + lift
    return [
      side * (0.243 - 0.017 * t) + r * sin(a),
      0.893 + 0.173 * t,
      (left ? -0.115 + 0.084 * t : 0.043 + 0.015 * t) + r * 1.12 * cos(a),
    ]
  }
  f.sheet(32, 17, path, b, 6)
  for (const n of [0, 0.087, 0.79, 0.91])
    f.sheet(30, 4, (u, t) => path(u, n + 0.052 * t, 0.003 + 0.003 * sin(PI * t)), g, 1)
}

function shoulder(f, side, g, b, hero, mass) {
  const pieces = hero ? 4 : 2
  f.j = side < 0 ? 5 : 8
  for (let i = 0; i < pieces; i++) {
    const path = (u, t, h = 0) => {
      const a = (u - 0.5) * 3.68
      const drop = i * (hero ? 0.032 : 0.057)
      const s = 1 - drop * 1.9
      const r = 0.092 * s + 0.017 * sin(t * 2.14) + h + 0.002 * cos(12 * a)
      return [
        side *
          (0.185 +
            drop * 0.61 +
            (0.088 * mass + 0.036 * t - (0.031 * i) / pieces) * cos(a) * s +
            0.006 * sin(t * PI)),
        1.424 - drop - 0.053 * t - 0.048 * (1 - cos(a)) - 0.007 * sin(8 * a) * t,
        (side > 0 ? 0.034 : 0.009) + r * 1.286 * mass * sin(a),
      ]
    }
    f.sheet(hero ? 42 : 18, hero ? 9 : 4, path, i % 2 ? b : 0x945226, 6, side > 0)
    f.sheet(
      hero ? 42 : 18,
      3,
      (u, t) => {
        let [x, y, z] = path(u, 0.84 + 0.16 * t, 0.003)
        return [x + side * 0.003 * sin(PI * t), y, z]
      },
      g,
      1,
    )
    if (hero)
      for (let j = 1; j < 10; j++) {
        let [x, y, z] = path(j / 10, 0.62, 0.004)
        f.oval(x + 0.002 * side, y, z, 0.004, 0.004, 0.004, g, 1, 0, 0, 0, 6)
      }
  }
  // Round the top into the collar and cover the shoulder seam.
  f.j = 2
  f.sheet(
    hero ? 44 : 20,
    10,
    (u, t) => {
      let a = (u - 0.5) * PI
      const x = 0.084 + 0.185 * t
      return [
        side * x,
        1.377 + 0.076 * cos(a) + 0.012 * sin(t * PI) - 0.036 * t * t,
        0.017 + (0.111 + 0.028 * sin(t * PI)) * mass * sin(a),
      ]
    },
    b,
    6,
  )
}

export function cuirass(f, role) {
  const [g, b, jewel, under] = palette(role),
    hero = role >= 0
  const mass = role === 1 ? 1.106 : 1
  f.j = 2
  const edge = (a, h, offset = 0) => {
    let y = 1.026 + 0.398 * h
    const taper = 0.18 + 0.028 * sin(PI * (h - 0.17)) - 0.034 * ramp(0.84, 1, h)
    return [
      (taper * mass + offset) * sin(a),
      y - 0.021 * cos(a * 2) * h,
      0.002 + (0.119 + 0.024 * sin(h * PI) - 0.021 * ramp(0.83, 1, h) + offset) * cos(a),
    ]
  }
  f.sheet(54, 14, (u, t) => edge(u * tau, t), under, 6)
  // Stagger the lames over the backing, darkening under each rolled rim.
  // The stagger, fluting, rolled edges and individual rivets are encoded in
  // the surface coordinates. Keep a real articulated edge at the waist.
  const plate = role === 2 ? 0xb4793e : role === 1 ? 0x995535 : hero ? 0x80624d : 0x926039
  const rows = hero ? 10 : 6,
    cols = hero ? 28 : 18
  let start = f.count
  f.sheet(
    hero ? 56 : 28,
    rows * 2,
    (u, t) => edge(u * tau, t * 0.93, 0.009 + 0.002 * cos(t * rows * tau)),
    plate,
    15,
  )
  for (let j = start; j < f.count; j++) {
    f.u[j * 2] *= cols
    f.u[j * 2 + 1] *= rows
  }
  if (hero)
    for (let i = 0; i < cols; i++) {
      f.sheet(
        5,
        2,
        (u, v) =>
          edge(
            ((i + u) * tau) / cols,
            (v * 0.49 - 0.09 * sin(u * PI)) / rows,
            0.012 + 0.006 * sin(u * PI),
          ),
        i % 4 ? b : g,
        1,
      )
    }
  for (const s of [-1, 1]) if (role !== 3 || s < 0) shoulder(f, s, g, b, hero, mass)
  f.j = 2
  band(
    f,
    64,
    [
      [1.358, 0.186, 0.134],
      [1.386, 0.173, 0.137],
      [1.435, 0.102, 0.106],
      [1.451, 0.091, 0.087],
    ],
    under,
    6,
    0,
    0.019,
  )
  for (let i = 0; i < 3; i++) {
    const y = 1.39 + i * 0.022
    const w = 0.166 - 0.03 * i,
      d = 0.137 - i * 0.016
    band(
      f,
      56,
      [
        [y - 0.006, w, d],
        [y, w + 0.006, d + 0.004],
        [y + 0.006, w, d],
      ],
      g,
      1,
      0,
      0.016,
    )
  }
  // Folded sash with an embroidered selvedge, on both faces of the cuirass.
  for (const s of [-1, 1])
    f.sheet(
      18,
      28,
      (u, t) => {
        const x = (t - 0.5) * 0.297 + (u - 0.5) * 0.113
        const radius = 0.178 - 0.011 * (1 - t) ** 2 + 0.005 * cos(u * 5 * PI + t * 3)
        return [x, 1.03 + 0.39 * t + 0.036 * (0.5 - u), s * (radius - 0.04 * (x / 0.2) ** 2)]
      },
      0xffead2,
      22,
    )
  if (!hero) return
  if (role === 2 || role === 1) {
    const strings = role === 2 ? 3 : 1
    for (let row = 0; row < strings; row++)
      for (let j = 0; j <= 24; j++) {
        const a = (j - 12) * 0.111,
          sz = role === 1 ? 0.012 : 0.0074
        f.oval(
          0.146 * sin(a),
          1.434 - (0.085 + row * 0.024) * cos(a),
          -0.055 - 0.152 * cos(a),
          sz,
          sz * (role === 1 ? 1.4 : 1),
          sz,
          j % 4 === 0 ? g : role === 1 ? 0x873017 : 0xecd9af,
          j % 4 === 0 ? 1 : 11,
          0,
          0,
          0,
          7,
        )
      }
  }
  for (const s of [-1, 1]) {
    f.j = 2
    const rad = s > 0 ? 0.083 : 0.05,
      y = s > 0 ? 1.245 : 1.312,
      z = s * 0.188
    f.oval(0, y, z, rad, rad, 0.011, b, 6, 0, 0, 0, 32)
    for (let r of [0.93, 0.78, 0.32]) f.ring(0, y, z + s * 0.009, r * rad, 0.0026, g, 1, 0, 0, 0, 40)
    for (let i = 0; i < 16; i++) {
      let a = (tau * i) / 16
      f.oval(
        0.56 * rad * sin(a),
        y + 0.56 * rad * cos(a),
        z + s * 0.011,
        0.077 * rad,
        0.23 * rad,
        0.003,
        g,
        1,
        0,
        0,
        -a,
        9,
      )
    }
    f.oval(0, y, z + s * 0.011, rad * 0.272, rad * 0.272, 0.009, jewel, 11, 0, 0, 0, 20)
    vambrace(f, s, g, b)
  }
  f.j = 2
}

export function wrap(f, role, armored, woman) {
  const [g, b] = palette(role)
  const hero = role >= 0
  f.j = 0
  const start = f.count
  f.sheet(
    hero ? 136 : 48,
    hero ? 26 : 10,
    (u, t) => {
      let a = tau * u,
        w = 1 - t
      const r =
        (0.009 * cos(18 * a + 4 * t) + 0.006 * sin(a * 32 - 6 * t) + 0.003 * sin(a * 48 + t)) *
        (1 + w * 0.37)
      return [
        (0.178 + 0.078 * w + r) * sin(a),
        0.522 + 0.534 * t + 0.048 * w * sin(3 * a),
        (0.135 + 0.044 * w + r) * cos(a),
      ]
    },
    woman ? 0xffe9d4 : hero ? 0xffebd8 : 0xe3ccb1,
    armored ? 20 : 2,
  )
  // Let the lower pleats share the thigh transforms during a step.
  for (let i = start; i < f.count; i++) {
    let x = f.p[i * 3],
      y = f.p[i * 3 + 1],
      w = 0.9 * (1 - ramp(0.54, 0.98, y)),
      r = ramp(-0.082, 0.082, x)
    const k = i * 4
    f.b[k + 1] = 11
    f.b[k + 2] = 15
    f.w[k + 1] = Math.round(255 * w * (1 - r))
    f.w[k + 2] = Math.round(255 * w * r)
    f.w[k] = 255 - f.w[k + 1] - f.w[k + 2]
  }
  band(
    f,
    52,
    [
      [0.962, 0.182, 0.155],
      [1.014, 0.189, 0.161],
      [1.066, 0.174, 0.139],
    ],
    armored ? 0x652c1c : 0xdaa566,
    armored ? 6 : 2,
  )
  if (!hero) return
  for (let i = 0; i < 3; i++) {
    const y = 0.973 + 0.033 * i
    band(
      f,
      72,
      [
        [y, 0.189, 0.162],
        [y + 0.005, 0.195, 0.168],
        [y + 0.01, 0.189, 0.162],
      ],
      g,
      1,
      0,
      0.007,
    )
  }
  for (let j = 0; j < 24; j++) {
    const a = (j * tau) / 24
    f.oval(
      0.197 * sin(a),
      0.989 + 0.007 * cos(a),
      0.17 * cos(a),
      0.01,
      0.019,
      0.008,
      j % 3 === 0 ? g : b,
      1,
      0,
      a,
      0,
      8,
    )
  }
  for (const side of [-1, 1]) {
    f.j = 2
    f.sheet(
      22,
      28,
      (u, t) => {
        const x = side * (0.087 + 0.092 * u + 0.092 * t) + 0.013 * sin(14 * u + t * 4)
        return [
          x,
          1.406 - t * (0.796 + 0.132 * sin(u * PI) + 0.076 * side),
          0.117 + 0.117 * t + 0.035 * sin(t * 4 + u * 5),
        ]
      },
      0xffdbb6,
      21,
    )
    f.j = side > 0 ? 17 : 13
    f.oval(0.11 * side, 0.018, -0.044, 0.058, 0.02, 0.144, 0x51291c, 0, 0, 0, 0, 20)
    f.oval(0.11 * side, 0.052, -0.069, 0.055, 0.031, 0.056, 0x693c29, 0)
    for (let j = 0; j < 3; j++)
      f.ring(0.11 * side, 0.106 + j * 0.019, 0.016, 0.045, 0.0043, j === 1 ? g : b, 1, PI / 2, 0, 0, 18)
  }
}
