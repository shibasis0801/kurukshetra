import * as T from 'three'
import raw from './cast.bin'
import profiles from './profiles.bin'
import skinWeights from './rig.bin'
import ao from './occlusion.bin'
import {
  Form,
  v,
  rgb,
  gold,
  cream,
  brass,
  white,
  wood,
  black,
  PI,
  tau,
  sin,
  cos,
  abs,
  max,
  min,
} from './base.js'
const view = new DataView(raw.buffer, raw.byteOffset)
const n = view.getUint32(0, true),
  faces = view.getUint32(4, true)
const uv = new Uint16Array(raw.buffer, raw.byteOffset + 8 + 18 * n, 2 * n)
const index = new Uint16Array(raw.buffer, raw.byteOffset + 8 + 22 * n, 3 * faces)
function person(f, woman, elder) {
  const k = woman ? 3 : elder ? 4 : 0
  const src = k ? profiles : raw
  const xyz = new Int16Array(src.buffer, src.byteOffset + (k ? (k - 3) * n * 6 : 8), 3 * n)
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Float32Array.from(xyz, (x) => x / 16000),
      3,
    ),
  )
  g.setIndex(new T.BufferAttribute(index, 1))
  g.computeVertexNormals()
  f.add(g, 0, 0, 0, 1, 1, 1, 0xffffff)
  for (let i = 0; i < n; i++) {
    let u = uv[2 * i] / 16000,
      isFace = u < 1.5
    const [x, y, z] = [f.p[i * 3], f.p[i * 3 + 1], f.p[i * 3 + 2]]
    const folds = sin(y * 65 + sin(x * 22 + y) + z * 12) + 0.4 * sin(146 * y + z * 25 - x * 28)
    const occ = ao[n * k + i] / 255,
      bias = 0.006 + 0.0028 * folds
    for (let j = 0; j < 3; j++) {
      if (!isFace) f.p[i * 3 + j] += bias * f.n[i * 3 + j]
      f.c[i * 4 + j] = isFace ? 0.71 + 0.29 * occ : (0.94 + 0.05 * folds) * (0.44 + 0.56 * occ)
    }
    f.c[i * 4 + 3] = isFace ? 4 : 2
    f.u[i * 2] = isFace ? (u + (woman ? 2 : elder ? 1 : 0)) / 3 : x + 0.5 * z
    f.u[i * 2 + 1] = isFace ? uv[2 * i + 1] / 16000 : y
    for (let j = 0; j < 4; j++) {
      f.b[i * 4 + j] = skinWeights[i * 8 + j]
      f.w[i * 4 + j] = skinWeights[i * 8 + 4 + j]
    }
  }
  f.j = 4
  const ey = woman ? 1.598 : elder ? 1.5975 : 1.6014,
    ez = woman ? -0.094 : elder ? -0.095 : -0.099
  const hair = elder ? 0x9c8d77 : 0x20181a
  for (let i of [-1, 1]) {
    const x = (woman ? 0.0306 : 0.029) * i
    f.oval(x, ey, ez, 0.01755, 0.01576, 0.01748, 0xc5ac90, 0, 0, 0, 0, 18)
    f.oval(x, ey, ez - 0.016, 0.006, 0.006, 0.0025, 0x211714, 0)
    f.oval(x + 0.0017, ey + 0.002, ez - 0.0185, 0.0011, 0.0011, 0.0007, white, 1)
    f.line(
      [
        [0.012 * i, ey + 0.014, ez - 0.016],
        [0.035 * i, ey + 0.018, ez - 0.012],
        [0.054 * i, ey + 0.011, ez],
      ],
      0.0038,
      hair,
    )
    f.ring(0.074 * i, 1.539, -0.015, 0.014, 0.0027, gold, 1, 0, i * 0.73)
    if (!woman)
      f.oval(0.016 * i, 1.552, ez - 0.023, 0.023, 0.0048, 0.005, hair, 0, 0, 0.43 * i, -0.24 * i)
  }
  f.oval(0, ey + 0.03, ez - 0.023, 0.0043, 0.0103, 0.003, 0xb84926)
  f.oval(0, 1.661, -0.012, 0.09, 0.073, 0.105, hair, 0, 0, 0, 0, 22)
  f.oval(0, 1.587, 0.049, 0.076, 0.101, 0.052, hair)
  if (woman || elder) f.oval(0, 1.602, 0.114, 0.077, 0.077, 0.061, hair)
}
function dress(f, kind) {
  const woman = kind === 'woman',
    crown = kind === 'prince' || kind === 'elder',
    armor = crown || kind === 'guard'
  const fine = !f.lod,
    low = f.lod > 1
  f.j = 4
  if (!woman) {
    if (armor) {
      f.oval(
        0,
        1.685,
        -0.01,
        0.113,
        crown ? 0.132 : 0.089,
        0.133,
        crown ? gold : 0x9e6535,
        1,
        0,
        0,
        0,
        22,
      )
      if (fine) {
        for (let i = 0; i < 4; i++)
          f.ring(0, 1.65 + i * 0.017, -0.014, 0.124 - i * 0.003, 0.006, gold, 1, PI / 2)
        for (let i = 0; i < 18; i++) {
          const a = (i * tau) / 18
          f.oval(
            0.11 * sin(a),
            1.67,
            0.128 * cos(a) - 0.014,
            0.009,
            0.035,
            0.009,
            i % 2 ? gold : brass,
            1,
            0,
            a,
          )
        }
        f.oval(0, 1.684, -0.15, 0.024, 0.037, 0.014, gold, 1)
        f.oval(0, 1.685, -0.163, 0.015, 0.025, 0.006, 0x8e2722, 1)
      }
      if (crown) {
        for (let i = 0; i < 6; i++)
          f.oval(
            0,
            1.785 + i * 0.015,
            -0.013,
            0.069 - i * 0.01,
            0.026,
            0.079 - i * 0.012,
            i % 2 ? brass : gold,
            1,
          )
        f.oval(0, 1.89, -0.014, 0.012, 0.022, 0.012, gold, 1)
      }
    } else {
      f.oval(0, 1.689, -0.02, 0.112, 0.085, 0.137, 0xffebd6, 2)
      for (let i = 0; i < (fine ? 6 : 2); i++)
        f.oval(
          0,
          1.65 + i * 0.013,
          -0.018,
          0.113,
          0.028,
          0.139,
          i === 3 ? cream : 0xead6be,
          i === 3 ? 0 : 2,
          0,
          0,
          (i % 2 ? 1 : -1) * 0.19,
          22,
        )
    }
  }
  f.j = 2
  if (!low) {
    // Fitted wrap with alternating pleats and woven edge.
    f.sheet(
      fine ? 44 : 14,
      fine ? 14 : 3,
      (u, t) => {
        const a = tau * u,
          r = 0.012 * cos(a * 14 + 4 * t) + 0.007 * sin(a * 24 - t * 7)
        return [
          (0.292 - t * 0.134 + r) * sin(a),
          0.52 + 0.5 * t + 0.03 * sin(a * 3) * (1 - t),
          (0.194 - t * 0.066 + r) * cos(a),
        ]
      },
      woman ? 0xfff7ed : 0xd2ad79,
      woman ? 2 : 0,
    )
    f.oval(0, 1.015, 0, 0.185, 0.053, 0.152, armor ? brass : 0xf4b567, armor ? 1 : 0)
    if (armor) {
      f.oval(0, 1.25, -0.007, 0.206, 0.218, 0.161, 0x69402b, 1, 0, 0, 0, 18)
      for (let s of [-1, 1])
        f.oval(0.185 * s, 1.372, 0.003, 0.103, 0.079, 0.158, 0x9c5f2a, 1, 0, 0, -0.29 * s)
      if (fine)
        for (let i = 0; i < 7; i++)
          for (let j = -6; j <= 6; j++) {
            const a = (j + 0.5 * (i % 2)) * 0.22,
              r = 1 - 0.011 * (i - 3) ** 2
            f.oval(
              0.198 * sin(a) * r,
              1.127 + i * 0.038,
              -0.168 * cos(a) * r - 0.01,
              0.024,
              0.028,
              0.009,
              (i + j) % 3 ? 0xb78347 : 0xe6b869,
              1,
              0.1,
              -a,
              0,
              6,
            )
          }
    }
    f.sheet(
      fine ? 54 : 12,
      fine ? 10 : 2,
      (u, t) => {
        let a = tau * u,
          r = 0.198 + 0.012 * sin(t * 16 + 3 * a),
          dx = 0.15 * cos(a) + 0.103 * (t - 0.5)
        return [
          dx,
          1.224 + 0.221 * cos(a) - 0.04 * t,
          0.002 + r * Math.sign(sin(a)) * abs(sin(a)) ** 0.67,
        ]
      },
      0xffeac8,
      2,
    )
    if (fine) {
      for (let j = 0; j < 3; j++) {
        let p = []
        for (let i = 0; i <= 22; i++) {
          let a = (i / 22 - 0.5) * PI
          p.push([0.128 * sin(a), 1.43 - (0.119 + j * 0.035) * cos(a), -0.195 * cos(a)])
        }
        f.line(p, 0.004 + j * 0.0008, j == 1 ? white : gold, 1)
      }
      f.oval(0, 1.226, -0.206, 0.025, 0.033, 0.009, gold, 1)
      f.oval(0, 1.228, -0.217, 0.015, 0.018, 0.007, 0x255951, 1)
    }
  }
  if (kind === 'drummer') {
    f.rod([-0.269, 0.948, -0.261], [0.269, 0.948, -0.261], 0.173, wood, 0, 0.173, 24)
    for (let s of [-1, 1])
      f.rod([0.264 * s, 0.948, -0.261], [0.28 * s, 0.948, -0.261], 0.169, cream, 0, 0.169, 26)
    for (let i = 0; i < 18; i++) {
      let a = (tau * i) / 18,
        b = a + tau / 36
      f.rod(
        [-0.269, 0.948 + 0.176 * sin(a), -0.261 + 0.176 * cos(a)],
        [0.269, 0.948 + 0.176 * sin(b), -0.261 + 0.176 * cos(b)],
        0.006,
        white,
      )
    }
  }
}
function regalia(f, role) {
  // Each silhouette is original. The animated ornaments follow the rig's hand joints.
  const g = role === 0 ? 0xedd19b : role === 3 ? 0xe7b55d : 0xffc369
  f.j = 4
  const hair = role === 2 ? 0x473224 : 0x181314
  for (let i = 0; i < 29; i++) {
    let a = (i / 28 - 0.5) * 3.32
    f.oval(
      0.083 * sin(a),
      1.599 - 0.036 * cos(a),
      0.094 * cos(a) - 0.006,
      0.019,
      0.133 + 0.024 * cos(a * 7),
      0.032,
      hair,
      0,
      -0.18,
      0.38 * sin(a),
      0.07 * sin(a),
      8,
    )
  }
  if (role === 1) {
    f.oval(0, 1.704, 0.053, 0.102, 0.104, 0.098, hair)
    for (let i = -13; i <= 13; i++) {
      const a = i / 13
      f.oval(
        0.068 * a,
        1.506 + 0.048 * a * a,
        -0.102 + 0.072 * a * a,
        0.014,
        0.032 + 0.014 * cos(i * 3) ** 2,
        0.014,
        hair,
        0,
        -0.167,
        0.7 * a,
        0,
        9,
      )
    }
  } else
    for (let i = 0; i < 15; i++) {
      let t = (i - 7) * 0.179
      f.oval(
        0.111 * sin(t),
        1.717 + 0.016 * cos(t * 2),
        -0.132 * cos(t) - 0.012,
        0.022,
        0.049 + 0.043 * cos(t * 2.96) ** 2,
        0.016,
        i % 2 ? g : brass,
        1,
        -0.11,
        -t,
        t * 0.267,
        12,
      )
    }
  f.j = 2
  // Hammered shoulder scales and a sun medallion on the back.
  for (let row = 0; row < 6; row++)
    for (let col = -5; col <= 5; col++) {
      const a = (col + 0.5 * (row % 2)) * 0.22
      const r = 1 - 0.014 * (row - 3) ** 2
      f.oval(
        0.199 * sin(a) * r,
        1.127 + 0.042 * row,
        0.17 * cos(a) * r,
        0.028,
        0.032,
        0.012,
        (col + row) % 3 ? 0xb6763c : 0xe1a559,
        1,
        -0.1,
        a,
        0,
        9,
      )
    }
  f.oval(0, 1.259, 0.206, 0.113, 0.112, 0.021, 0x562619, 1, 0, 0, 0, 22)
  f.ring(0, 1.259, 0.222, 0.103, 0.007, g)
  f.ring(0, 1.259, 0.235, 0.037, 0.005, g)
  for (let i = 0; i < 18; i++) {
    const a = (tau * i) / 18
    f.oval(
      0.069 * sin(a),
      1.259 + 0.069 * cos(a),
      0.229,
      0.009,
      0.03,
      0.005,
      i % 2 ? brass : g,
      1,
      0,
      0,
      -a,
      10,
    )
  }
  f.oval(0, 1.259, 0.235, 0.032, 0.032, 0.02, role % 2 ? 0x911b18 : 0x126765, 1)
  // Overlapping pleats tie the tunic under the belt. Gilt woven borders and
  // deep blue or crimson sections retain the hero's colours from behind.
  f.sheet(
    156,
    28,
    (u, t) => {
      let a = u * tau,
        r = 0.022 * sin(24 * a + 1.13 * t) + 0.006 * sin(a * 48 - t * 4)
      return [
        (0.329 - t * 0.134 + r) * sin(a),
        0.486 + 0.541 * t + 0.047 * sin(3 * a) * (1 - t),
        (0.24 - t * 0.071 + r) * cos(a),
      ]
    },
    0xffefda,
    20,
  )
  for (let j = 0; j < 3; j++) {
    let b = []
    for (let i = 0; i <= 66; i++) {
      const a = (i * tau) / 66
      b.push([0.204 * sin(a), 0.99 + 0.02 * j + 0.012 * sin(a * 3), 0.176 * cos(a)])
    }
    f.line(b, 0.008, j === 1 ? brass : g, 1, 6)
  }
  for (let i = 0; i < 25; i++) {
    const a = (i * tau) / 25
    f.oval(0.213 * sin(a), 0.98 + 0.011 * sin(3 * a), 0.184 * cos(a), 0.009, 0.016, 0.009, g, 1)
  }
  // Draped panels of figured silk and a narrow upper border.
  for (let side of [-1, 1]) {
    f.sheet(
      22,
      24,
      (u, t) => {
        const x = side * (0.113 + 0.086 * u) + sin(12 * u + t * 4) * 0.016 + 0.127 * side * t
        return [
          x,
          1.424 - t * (0.986 + 0.093 * sin(u * PI)),
          0.096 + 0.218 * t + 0.055 * sin(t * 4 + u * 4),
        ]
      },
      0xffdbb6,
      21,
    )
    f.oval(0.193 * side, 1.412, 0, 0.122, 0.067, 0.167, g, 1, 0, 0, -side * 0.26, 24)
    for (let i = 0; i < 3; i++)
      f.oval(
        (0.223 + 0.011 * i) * side,
        1.378 - 0.03 * i,
        0,
        0.103,
        0.059,
        0.141,
        g,
        1,
        0,
        0,
        -side * 0.41,
        17,
      )
    for (let i = 0; i < 13; i++) {
      let t = (i / 12) * PI
      f.oval(
        side * (0.204 + 0.108 * sin(t)),
        1.398 - 0.059 * sin(t),
        0.15 * cos(t),
        0.011,
        0.011,
        0.011,
        i % 2 ? brass : g,
        1,
      )
    }
    f.j = side === 1 ? 10 : 7
    f.oval(0.239 * side, 0.977, 0.008, 0.059, 0.091, 0.065, brass, 1)
    for (let i = 0; i < 6; i++)
      f.ring(0.239 * side, 0.89 + 0.032 * i, 0.008, 0.061, 0.006, g, 1, PI / 2, 0, 0, 18)
    // A leather foot wrap and narrow ankle bands follow the underlying walk.
    f.j = side > 0 ? 17 : 13
    f.oval(0.112 * side, 0.024, -0.043, 0.069, 0.028, 0.153, 0x542a1a, 0, 0, 0, 0, 19)
    f.oval(0.112 * side, 0.063, -0.058, 0.064, 0.036, 0.054, 0x683921, 0)
    for (let j = 0; j < 3; j++)
      f.ring(0.11 * side, 0.121 + j * 0.02, 0.016, 0.046, 0.006, j === 1 ? brass : g, 1, PI / 2, 0, 0, 18)
    f.j = 2
  }
  f.j = 10
  if (role === 0) {
    for (let side of [-1, 1]) {
      const a = []
      for (let i = 0; i <= 26; i++) {
        const t = i / 26
        a.push([0.325 + sin(t * 3.141) * 0.234, 0.903 + side * t * 0.819, 0.025 + 0.069 * sin(3 * t)])
      }
      f.line(a, 0.024, g, 1)
      for (let i = 1; i < 7; i++) {
        let [x, y, z] = a[i * 4]
        f.oval(x, y, z, 0.034, 0.052, 0.028, i % 2 ? 0x8a3519 : g, 1)
      }
    }
  } else if (role === 1) {
    f.rod([0.321, 0.838, 0.018], [0.763, 1.475, 0.01], 0.046, brass, 1, 0.059, 19)
    f.oval(0.819, 1.535, 0, 0.183, 0.174, 0.173, g, 1, 0, 0, 0, 26)
    for (let i = 0; i < 12; i++) f.ring(0.819, 1.535, 0, 0.173, 0.013, brass, 1, 0, (PI * i) / 12, 0, 22)
  } else if (role === 2) {
    for (let i = 0; i < 3; i++) f.ring(0.341, 0.961, 0.077, 0.332 - i * 0.065, 0.027, g, 1, 0, PI / 2)
    f.oval(0.345, 0.96, 0.077, 0.089, 0.335, 0.336, 0x883721, 1)
    f.oval(0.421, 0.959, 0.076, 0.041, 0.139, 0.14, g, 1)
  } else {
    for (let i of [-1, 1]) {
      f.j = i === 1 ? 10 : 7
      f.rod([0.284 * i, 0.892, 0.012], [0.793 * i, 1.243, -0.25], 0.043, g, 1, 0.016, 16)
      f.ring(0.332 * i, 0.923, -0.014, 0.091, 0.016, g, 1, 0.8, 0.36)
    }
  }
}
export function human(kind, d) {
  const role = kind.startsWith('hero') ? Number(kind.at(-1)) : -1
  if (role >= 0) kind = role === 1 ? 'guard' : 'prince'
  const f = new Form(d),
    woman = kind === 'woman'
  if (!d) person(f, woman, kind === 'elder')
  else {
    const tone = 0x9e5935
    f.oval(0, 1.58, 0, 0.109, 0.15, 0.112, tone)
    f.rod([0, 0.91, 0], [0, 1.42, 0], 0.17, white, 2, 0.224, 10)
    if (d === 2) f.rod([0, 0.62, 0], [0, 1, 0], 0.23, 0xd1ac7e, 0, 0.169, 7)
    for (let s of [-1, 1]) {
      if (d === 1) {
        f.rod([0.188 * s, 1.36, 0], [0.241 * s, 1.09, 0.04], 0.086, cream, 2, 0.064)
        f.rod([0.241 * s, 1.09, 0.04], [0.24 * s, 0.869, -0.106], 0.064, tone, 0, 0.043)
        f.oval(0.24 * s, 0.834, -0.115, 0.045, 0.071, 0.044, tone)
        f.oval(0.113 * s, 0.051, -0.053, 0.06, 0.049, 0.138, tone)
      }
      f.rod([0.113 * s, 0.065, -0.024], [0.096 * s, 0.856, 0], 0.05, tone, 0, 0.11, 8)
    }
  }
  dress(f, kind)
  if (role >= 0) regalia(f, role)
  if ((kind === 'guard' || kind === 'prince') && role < 0) {
    f.j = 10
    f.rod([0.244, 0.808, 0.019], [0.289, 1.286, -0.346], 0.028, 0xa0a6ab, 1, 0.009)
    f.oval(0.253, 0.91, -0.045, 0.072, 0.028, 0.036, gold, 1)
    f.ring(0.248, 0.849, 0.029, 0.059, 0.012, brass, 1, 0, PI / 2)
    f.j = 7
    f.oval(-0.314, 0.928, -0.05, 0.07, 0.27, 0.268, 0x71391c, 1)
    f.ring(-0.331, 0.928, -0.05, 0.259, 0.02, brass, 1, 0, PI / 2)
    f.oval(-0.377, 0.928, -0.05, 0.028, 0.1, 0.1, gold, 1)
  }
  return f.geometry(d === 0)
}
export function distantPerson() {
  const f = new Form(3)
  f.rod([0, 0.23, 0], [0, 1.41, 0], 0.164, 0xe6d3b6, 2, 0.242, 5)
  f.rod([0, 1.38, 0], [0, 1.769, 0], 0.124, 0xb98653, 0, 0.102, 4)
  return f.geometry()
}
