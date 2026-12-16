import * as T from 'three'
export const { sin, cos, abs, floor, sqrt, PI, exp, min, max, pow, atan2, hypot } = Math
export const tau = 2 * PI,
  clamp = (x, a = 0, b = 1) => max(a, min(b, x)),
  mix = (a, b, t) => a + (b - a) * t
export function ramp(a, b, x) {
  x = clamp((x - a) / (b - a))
  return x * x * (3 - 2 * x)
}
export function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export function ground(x, z) {
  const ridge = 4.95 * exp(-((x + 7) ** 2 / 1770 + (z - 35) ** 2 / 315))
  const ditch = 1.75 * exp(-(((z + 56 + sin(x * 0.037) * 9) / 7) ** 2))
  return (
    ridge -
    ditch +
    0.29 * sin(0.078 * x) * cos(0.082 * z) +
    0.17 * cos(z * 0.123 + x * 0.063) +
    0.068 * sin(x * 0.39 + sin(z * 0.26)) +
    0.33 * sin(z * 0.044 + x * 0.018) +
    0.013 * sin(z * 2.4 + x * 1.4) +
    ramp(170, 330, hypot(x, z)) * (3 + 2.8 * sin(x * 0.053 + z * 0.027) + 2 * cos(z * 0.071))
  )
}
export const gold = 0xffc469,
  brass = 0xb07737,
  wood = 0x78401e,
  black = 0x25181a,
  white = 0xe8dac4,
  cream = 0xffe4a2
export function rgb(c) {
  return [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]
}
const solids = new Map()
function shape(key, make) {
  if (!solids.has(key)) solids.set(key, make())
  return solids.get(key)
}
// Indexed surfaces share a material stream, an optional four-joint binding and an instance transform.
export class Form {
  constructor(detail = 0) {
    this.lod = detail
    this.p = []
    this.n = []
    this.c = []
    this.u = []
    this.i = []
    this.b = []
    this.w = []
    this.j = 2
    this.matrix = new T.Matrix4()
  }
  get count() {
    return this.p.length / 3
  }
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    this.matrix
      .makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
      .scale(v(s, s, s))
      .setPosition(x, y, z)
    return this
  }
  add(g, x, y, z, sx, sy, sz, color, mat = 0, rx = 0, ry = 0, rz = 0, q = null) {
    const s = this.count,
      m = new T.Matrix4()
        .compose(
          v(x, y, z),
          q || new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
          v(sx, sy, sz),
        )
        .premultiply(this.matrix),
      nm = new T.Matrix3().getNormalMatrix(m)
    const a = g.attributes,
      p = v(),
      co = rgb(color)
    for (let k = 0; k < a.position.count; k++) {
      p.fromBufferAttribute(a.position, k).applyMatrix4(m)
      this.p.push(p.x, p.y, p.z)
      p.fromBufferAttribute(a.normal, k).applyMatrix3(nm).normalize()
      this.n.push(p.x, p.y, p.z)
      this.c.push(...co, mat)
      this.u.push(a.uv ? a.uv.getX(k) : 0, a.uv ? a.uv.getY(k) : 0)
      this.b.push(this.j, 0, 0, 0)
      this.w.push(255, 0, 0, 0)
    }
    if (g.index) for (let k of g.index.array) this.i.push(k + s)
    else for (let k = 0; k < a.position.count; k++) this.i.push(k + s)
    return this
  }
  oval(x, y, z, w, h, d, c, t = 0, rx = 0, ry = 0, rz = 0, res = 12) {
    const n = max(4, res >> this.lod)
    return this.add(
      shape('o' + n, () => new T.SphereGeometry(1, n, max(3, floor(n * 0.68)))),
      x,
      y,
      z,
      w,
      h,
      d,
      c,
      t,
      rx,
      ry,
      rz,
    )
  }
  box(x, y, z, w, h, d, c, t = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(
      shape('b', () => new T.BoxGeometry()),
      x,
      y,
      z,
      w,
      h,
      d,
      c,
      t,
      rx,
      ry,
      rz,
    )
  }
  rod(a, b, r, c, t = 0, r2 = r, res = 9) {
    const d = v(...b).sub(v(...a)),
      len = d.length(),
      n = max(3, res >> this.lod),
      taper = Math.round((r2 / r) * 1000) / 1000
    const q = new T.Quaternion().setFromUnitVectors(v(0, 1), d.normalize())
    return this.add(
      shape(n + 'c' + taper, () => new T.CylinderGeometry(taper, 1, 1, n)),
      (a[0] + b[0]) * 0.5,
      (a[1] + b[1]) * 0.5,
      (a[2] + b[2]) * 0.5,
      r,
      len,
      r,
      c,
      t,
      0,
      0,
      0,
      q,
    )
  }
  line(points, r, c, t = 0, n = 7) {
    for (let j = 1; j < points.length; j++) this.rod(points[j - 1], points[j], r, c, t, r, n)
    return this
  }
  ring(x, y, z, r, w, c, t = 1, rx = 0, ry = 0, rz = 0, res = 32) {
    let n = max(6, res >> this.lod),
      b = Math.round((w / r) * 1000) * 0.001
    return this.add(
      shape(n + 'r' + b, () => new T.TorusGeometry(1, b, n < 14 ? 3 : 6, n)),
      x,
      y,
      z,
      r,
      r,
      r,
      c,
      t,
      rx,
      ry,
      rz,
    )
  }
  sheet(w, h, f, color, t, flip = false) {
    const a = [],
      uv = [],
      idx = []
    for (let j = 0; j <= h; j++)
      for (let k = 0; k <= w; k++) {
        const q = a.length / 3
        a.push(...f(k / w, j / h))
        uv.push(k / w, j / h)
        if (j * k) idx.push(q - w - 2, q - w - 1, q, q - w - 2, q, q - 1)
      }
    let g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(a, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(flip ? idx.reverse() : idx)
    g.computeVertexNormals()
    return this.add(g, 0, 0, 0, 1, 1, 1, color, t)
  }
  geometry(skinned = false) {
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2))
    g.setAttribute('pigment', new T.Float32BufferAttribute(this.c, 4))
    if (skinned) {
      g.setAttribute('joints', new T.Uint8BufferAttribute(this.b, 4))
      g.setAttribute('weights', new T.Uint8BufferAttribute(this.w, 4, true))
    }
    g.setIndex(this.i)
    return g
  }
}
