import * as T from 'three'
import { sin, cos, PI, tau, clamp } from './base.js'

// A single streaming mesh for all transient ribbons, sparks and projectile shafts.
export function streaks(scene) {
  const geometry = new T.BufferGeometry(),
    data = new T.InterleavedBuffer(new Float32Array(196608), 7)
  data.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', new T.InterleavedBufferAttribute(data, 3, 0))
  geometry.setAttribute('tint', new T.InterleavedBufferAttribute(data, 4, 3))
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `attribute vec4 tint;varying vec4 ink;void main(){ink=tint;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec4 ink;void main(){gl_FragColor=ink;}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 48
  mesh.visible = false
  scene.add(mesh)
  let i = 0,
    r,
    g,
    b
  const color = (x, y, z) => {
    r = x
    g = y
    b = z
  }
  function put(x, y, z, a) {
    const o = data.array
    o[i++] = x
    o[i++] = y
    o[i++] = z
    o[i++] = r
    o[i++] = g
    o[i++] = b
    o[i++] = a
  }
  const p = new T.Vector3(),
    q = p.clone(),
    dir = p.clone(),
    side = p.clone()
  function line(eye, x, y, z, dx, dy, dz, size, a) {
    if (i + 42 > data.array.length) return
    p.set(x, y, z)
    q.set(dx, dy, dz)
    side.crossVectors(q, dir.subVectors(eye, p)).normalize().multiplyScalar(size)
    const sx = side.x,
      sy = side.y,
      sz = side.z
    put(x + sx, y + sy, z + sz, a)
    put(x - sx, y - sy, z - sz, a)
    put(x + dx + sx, y + dy + sy, z + dz + sz, a)
    put(x + dx + sx, y + dy + sy, z + dz + sz, a)
    put(x - sx, y - sy, z - sz, a)
    put(x + dx - sx, y + dy - sy, z + dz - sz, a)
  }
  function ribbon(f) {
    const ring = f.ring,
      l = clamp(f.age / (ring ? 0.39 : 0.23))
    if (l >= 1 || i + 42 * 32 > data.array.length) return
    const a = (1 - l) * (ring ? 0.51 : 0.84)
    const radius = ring ? 0.38 + 3.77 * l : f.heavy ? 1.79 : 1.41
    function vertex(t, w) {
      const angle = ring ? t * tau : f.yaw + (f.reverse ? -1 : 1) * (t * 2.03 - 0.82 + 1.18 * l)
      const distance = radius - w * (ring ? 0.24 : 0.113 + 0.14 * sin(PI * t))
      const y = ring ? 0.052 + 0.19 * w : f.heavy ? 1.98 - 1.42 * t : 1.25 - 0.56 * t + 0.067 * w
      put(
        f.x - sin(angle) * distance,
        f.y + y,
        f.z - cos(angle) * distance,
        a * (1 - w) * (ring ? 1 : sin(PI * t)),
      )
    }
    if (ring) color(0.63, 0.359, 0.144)
    else color(3, 1.51, 0.432)
    for (let j = 0; j < 32; j++) {
      let t = j / 32,
        u = (j + 1) / 32
      vertex(t, 0)
      vertex(u, 0)
      vertex(t, 1)
      vertex(t, 1)
      vertex(u, 0)
      vertex(u, 1)
    }
  }
  function draw(world, eye) {
    i = 0
    for (const a of world.arrows || []) {
      const l = 0.85 / Math.hypot(a.dx, a.dy, a.dz),
        dx = -a.dx * l,
        dy = -a.dy * l,
        dz = -a.dz * l
      if (a.fire && !a.stuck) color(5, 1.11, 0.06)
      else color(0.29, 0.104, 0.029)
      line(eye, a.x, a.y, a.z, dx, dy, dz, 0.013, 0.994)
      color(1.24, 0.879, 0.39)
      line(
        eye,
        a.x + dx * 0.81,
        a.y + dy * 0.81,
        a.z + dz * 0.81,
        dx * 0.18,
        dy * 0.18,
        dz * 0.18,
        0.029,
        0.98,
      )
      if (!a.stuck) {
        color(a.fire ? 6 : 1.34, a.fire ? 0.91 : 1, 0.22)
        line(eye, a.x, a.y, a.z, dx * 2.1, dy * 2.1, dz * 2.1, a.fire ? 0.039 : 0.018, 0.68)
      }
    }
    for (const a of world.arcs || []) ribbon(a)
    color(3.6, 1.84, 0.433)
    for (const e of world.effects || [])
      if (e.life > 0.14)
        line(
          eye,
          e.x,
          e.y,
          e.z,
          e.vx * -0.064,
          e.vy * -0.064,
          e.vz * -0.064,
          0.007,
          clamp((e.life - 0.14) * 3),
        )
    geometry.setDrawRange(0, i / 7)
    data.clearUpdateRanges()
    if (i) {
      data.addUpdateRange(0, i)
      data.needsUpdate = true
    }
    mesh.visible = i > 0
  }
  return { draw, mesh }
}
