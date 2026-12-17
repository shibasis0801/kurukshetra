import { portrait, sculpt, expressive } from './portraits.js'
import { diadem, cuirass, wrap } from './finery.js'
import * as T from 'three'
import raw from './cast.bin'
import profiles from './profiles.bin'
import skinWeights from './rig.bin'
import ao from './occlusion.bin'
import { Form, gold, cream, brass, white, wood, PI, tau, sin, cos, abs } from './base.js'
const view = new DataView(raw.buffer, raw.byteOffset)
const n = view.getUint32(0, true),
  faces = view.getUint32(4, true)
const uv = new Uint16Array(raw.buffer, raw.byteOffset + 8 + 18 * n, 2 * n)
const index = new Uint16Array(raw.buffer, raw.byteOffset + 8 + 22 * n, 3 * faces)
function person(f, kind, role) {
  const woman = kind === 'woman',
    elder = kind === 'elder'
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
  sculpt(g, role, kind)
  g.computeVertexNormals()
  // Duplicate UV-island vertices belong to one continuous skin surface.
  const normal = g.attributes.normal,
    groups = new Map()
  for (let i = 0; i < n; i++) {
    const id = xyz[3 * i] * 4294967296 + xyz[3 * i + 1] * 65536 + xyz[3 * i + 2]
    const seen = groups.get(id)
    if (seen === undefined) groups.set(id, i)
    else if (typeof seen === 'number') groups.set(id, [seen, i])
    else seen.push(i)
  }
  const avg = new T.Vector3(),
    v = new T.Vector3()
  for (const seam of groups.values())
    if (typeof seam !== 'number') {
      avg.set(0, 0, 0)
      for (const j of seam) avg.add(v.fromBufferAttribute(normal, j))
      avg.normalize()
      for (const j of seam) normal.setXYZ(j, avg.x, avg.y, avg.z)
    }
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
      f.c[i * 4 + j] = isFace
        ? (role === 1 ? 0.92 : role === 3 ? 1.039 : 1) * (0.47 + 0.53 * occ)
        : (0.94 + 0.05 * folds) * (0.44 + 0.56 * occ)
    }
    f.c[i * 4 + 3] = isFace ? 4 : 2
    f.u[i * 2] = isFace ? (u + (woman ? 2 : elder ? 1 : 0)) / 3 + role + 1 : x + 0.5 * z
    f.u[i * 2 + 1] = isFace ? uv[2 * i + 1] / 16000 : y
    for (let j = 0; j < 4; j++) {
      f.b[i * 4 + j] = skinWeights[i * 8 + j]
      f.w[i * 4 + j] = skinWeights[i * 8 + 4 + j]
    }
  }
  portrait(f, kind, role, n)
}
function dress(f, kind, role) {
  const woman = kind === 'woman',
    armor = kind === 'guard' || kind === 'prince' || kind === 'elder'
  f.j = 4
  if (armor) diadem(f, kind, role)
  else if (!woman) {
    f.oval(0, 1.689, -0.02, 0.099, 0.075, 0.122, 0xffebd6, 2)
    for (let i = 0; i < 5; i++)
      f.oval(
        0,
        1.65 + i * 0.013,
        -0.018,
        0.104,
        0.021,
        0.128,
        i === 3 ? cream : 0xead6be,
        i === 3 ? 0 : 2,
        0,
        0,
        (i % 2 ? 1 : -1) * 0.19,
        22,
      )
  }
  if (armor) cuirass(f, role)
  wrap(f, role, armor, woman)
  f.j = 2
  if (!armor) {
    f.sheet(
      48,
      9,
      (u, t) => {
        const a = tau * u,
          r = 0.155 + 0.01 * sin(t * 16 + 3 * a)
        return [
          0.134 * cos(a) + 0.09 * (t - 0.5),
          1.222 + 0.218 * cos(a) - 0.034 * t,
          0.001 + r * Math.sign(sin(a)) * abs(sin(a)) ** 0.67,
        ]
      },
      0xffeac8,
      2,
    )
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
  // Parent each prop in the wrist frame so the grip stays closed as the body turns.
  const g = role === 0 ? 0xe2bb76 : 0xe1a451
  f.j = 10
  if (role === 0) {
    for (let side of [-1, 1]) {
      const a = []
      for (let i = 0; i <= 26; i++) {
        const t = i / 26
        a.push([
          0.231 + sin(t * PI) * 0.047,
          0.806 + side * t * 0.723,
          0.015 - 0.194 * sin(t * 2.46) + 0.042 * t,
        ])
      }
      f.line(a, 0.014, 0x854125, 1)
      const cord = f.count
      f.rod(a[26], [0.231, 0.806, 0.202], 0.0011, cream, 8.5)
      for (let j = cord; j < f.count; j++) f.u[j * 2] = abs(f.p[j * 3 + 1] - 0.806) < 0.05 ? 1 : 0
      for (let i = 1; i < 7; i++) {
        let [x, y, z] = a[i * 4]
        f.oval(x, y, z, 0.019, 0.027, 0.019, i % 2 ? 0x8a3519 : g, 1)
      }
    }
    f.j = 2
    f.rod([-0.179, 0.928, 0.184], [0.197, 1.475, 0.199], 0.074, 0x73391e, 0, 0.097)
    for (const t of [0.03, 0.17, 0.88, 0.97])
      f.ring(
        -0.179 + 0.376 * t,
        0.928 + 0.547 * t,
        0.189,
        0.074 + 0.023 * t,
        0.008,
        g,
        1,
        PI * 0.5,
        0,
        -0.616,
      )
    for (let j = 0; j < 8; j++) {
      const x = 0.167 + 0.041 * cos(j * 2.4),
        z = 0.195 + 0.064 * sin(j * 2.4)
      f.rod([x, 1.446, z], [x + 0.117, 1.644 + j * 0.008, z], 0.006, wood)
      f.oval(x + 0.091, 1.601 + j * 0.008, z, 0.014, 0.048, 0.01, j % 2 ? g : white, 0, 0, 0, -0.55)
    }
  } else if (role === 1) {
    f.rod([0.213, 0.776, 0.035], [0.336, 0.964, -0.622], 0.024, brass, 1, 0.038, 19)
    f.oval(0.352, 0.98, -0.715, 0.183, 0.174, 0.173, g, 1, 0, 0, 0, 26)
    for (let i = 0; i < 12; i++)
      f.ring(0.352, 0.98, -0.715, 0.173, 0.013, brass, 1, 0, (PI * i) / 12, 0, 22)
  } else if (role === 2) {
    for (let i = 0; i < 3; i++) f.ring(0.278, 0.842, 0.019, 0.332 - i * 0.065, 0.027, g, 1, 0, PI / 2)
    f.oval(0.275, 0.842, 0.019, 0.089, 0.335, 0.336, 0x883721, 1)
    f.oval(0.351, 0.842, 0.019, 0.041, 0.139, 0.14, g, 1)
    f.j = 7
    f.rod([-0.32, 0.67, 0.61], [-0.153, 1.14, -1.17], 0.022, wood)
    f.rod([-0.153, 1.14, -1.17], [-0.127, 1.213, -1.45], 0.059, 0xcdc8bc, 1, 0.002, 8)
  } else {
    for (let i of [-1, 1]) {
      f.j = i === 1 ? 10 : 7
      const curve = (t) => [
        i * (0.218 + 0.177 * t + 0.129 * t * t),
        0.793 + 0.39 * t - 0.105 * sin(PI * t),
        (i === 1 ? 0.034 : -0.139) - 0.849 * t,
      ]
      for (let j = 0; j < 14; j++) {
        f.rod(curve(j / 14), curve((j + 1) / 14), 0.027, g, 1, j === 13 ? 0.001 : 0.027, 7)
        const edge = (t) => {
          let p = curve(t)
          p[1] += 0.018
          return p
        }
        f.rod(edge(j / 14), edge((j + 1) / 14), 0.012, 0xe1e0d4, 1, j === 13 ? 0.001 : 0.012, 6)
      }
      f.ring(0.241 * i, 0.842, i === 1 ? -0.043 : -0.203, 0.091, 0.016, g, 1, 0.8, 0.36)
    }
  }
}
function insignia(f, identity) {
  f.j = 4
  if (identity === 'gandhari') {
    // A knotted cloth band wraps the bridge of the nose and covers both eyes.
    for (let layer = 0; layer < 3; layer++) {
      f.sheet(
        56,
        6,
        (u, t) => {
          const a = tau * u,
            fold = 0.0028 * cos(12 * t + sin(a * 3) + layer)
          const r = 0.086 + 0.002 * layer + fold
          return [
            r * sin(a),
            1.568 + 0.034 * t + 0.011 * layer + 0.007 * cos(a - 0.6) + 0.004 * sin(a * 3 + layer),
            -0.013 + r * 1.415 * cos(a) - 0.006 * Math.exp(-((u - 0.5) ** 2) * 480),
          ]
        },
        layer === 1 ? 0xd3b899 : 0xf1e1c5,
        19.25,
      )
    }
    f.oval(0, 1.586, 0.115, 0.043, 0.026, 0.037, 0xbfa587, 19.25)
    for (const side of [-1, 1])
      f.sheet(
        6,
        12,
        (u, t) => [
          0.014 * side + 0.055 * (u - 0.5) + 0.04 * t * side,
          1.594 - 0.22 * t + 0.013 * sin(7 * u) * t,
          0.128 + 0.034 * sin(4 * t) + 0.006 * cos(10 * u),
        ],
        0xe4d4b7,
        19.25,
      )
  }
  if (identity === 'krishna') {
    const spine = (t) => [0.054 + 0.118 * t - 0.02 * t * t, 1.693 + 0.204 * t, -0.086 + 0.032 * t * t]
    for (const side of [-1, 1]) {
      f.sheet(
        6,
        26,
        (u, t) => {
          const [x, y, z] = spine(t),
            w = side * u * 0.046 * sin(t * PI) ** 0.68
          return [x + w, y - w * 0.45 + 0.026 * u, z + 0.009 * u]
        },
        side === 1 ? 0x18867a : 0x116050,
        10,
      )
      for (let j = 1; j < 26; j++) {
        const t = j / 27,
          [x, y, z] = spine(t),
          w = 0.054 * side * sin(t * PI) ** 0.68
        f.rod(
          [x, y, z - 0.001],
          [x + w, y - w * 0.42 + 0.026, z + 0.013],
          0.00155,
          j % 3 ? 0x198366 : 0x8aa452,
          10,
          0.0004,
          4,
        )
      }
    }
    f.rod(spine(0), spine(0.78), 0.0022, gold, 1, 0.001, 5)
    const [x, y, z] = spine(0.73)
    for (let i = 0; i < 4; i++)
      f.oval(
        x,
        y - i * 0.001,
        z - 0.003 * i,
        0.031 - 0.006 * i,
        0.039 - 0.008 * i,
        0.004,
        [0xd6a24a, 0x0aa197, 0x114c91, 0x102545][i],
        11,
        0,
        0,
        -0.36,
        14,
      )
    f.j = 2
    for (let j = 0; j <= 26; j++) {
      const a = (j / 26 - 0.5) * 2.25
      f.oval(
        0.143 * sin(a),
        1.47 - 0.292 * cos(a),
        -0.047 - 0.147 * cos(a),
        0.024,
        0.028,
        0.019,
        j % 4 === 0 ? 0xc34424 : 0xffe0a4,
        11,
        0,
        0,
        0,
        7,
      )
    }
  }
}
export function human(kind, d) {
  const identity = kind
  if (identity === 'krishna') kind = 'prince'
  if (identity === 'gandhari') kind = 'woman'
  const enemy = { archer: 0, lancer: 2, brute: 1 }[kind]
  if (enemy !== undefined) kind = 'guard'
  const role = kind.startsWith('hero') ? Number(kind.at(-1)) : -1
  if (role >= 0) kind = role === 1 ? 'guard' : 'prince'
  const f = new Form(d),
    woman = kind === 'woman'
  if (!d) person(f, kind, role)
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
  dress(f, kind, role)
  if (!d) insignia(f, identity)
  if (enemy !== undefined) regalia(f, enemy)
  else if (role >= 0) regalia(f, role)
  if (
    (kind === 'guard' || kind === 'prince') &&
    role < 0 &&
    enemy === undefined &&
    identity !== 'krishna'
  ) {
    f.j = 10
    f.rod([0.244, 0.808, 0.019], [0.289, 1.286, -0.346], 0.028, 0xa0a6ab, 1, 0.009)
    f.oval(0.253, 0.91, -0.045, 0.072, 0.028, 0.036, gold, 1)
    f.ring(0.248, 0.849, 0.029, 0.059, 0.012, brass, 1, 0, PI / 2)
    f.j = 7
    f.oval(-0.314, 0.928, -0.05, 0.07, 0.27, 0.268, 0x71391c, 1)
    f.ring(-0.331, 0.928, -0.05, 0.259, 0.02, brass, 1, 0, PI / 2)
    f.oval(-0.377, 0.928, -0.05, 0.028, 0.092, 0.092, 0xd5974a, 1)
    for (let i = 0; i < 3; i++)
      f.ring(
        -0.386 + 0.009 * i,
        0.928,
        -0.05,
        0.106 + 0.04 * i,
        0.0046,
        i === 1 ? brass : gold,
        1,
        0,
        PI / 2,
        0,
        28,
      )
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14
      f.oval(
        -0.37,
        0.928 + 0.171 * cos(a),
        -0.05 + 0.171 * sin(a),
        0.011,
        0.013,
        0.013,
        0xe6b674,
        1,
        0,
        0,
        0,
        7,
      )
    }
  }
  return !d ? expressive(f.geometry(true), f.lids) : f.geometry()
}
export function distantPerson() {
  const f = new Form(3)
  f.rod([0, 0.23, 0], [0, 1.41, 0], 0.164, 0xe6d3b6, 2, 0.242, 5)
  f.rod([0, 1.38, 0], [0, 1.769, 0], 0.124, 0xb98653, 0, 0.102, 4)
  return f.geometry()
}
