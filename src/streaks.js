import { jointPoint } from './rig.js'
import { contact, actionPose as A } from './choreography.js'
import * as T from 'three'
import { sin, cos, tau, clamp, ground } from './base.js'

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
  // These are the bind-space endpoints in regalia(), including the off-hand
  // sword. Sample along the animated steel, never an unrelated screen arc.
  const mace = [10, 0.352, 0.98, -0.715, 0.218, 0.776, 0.035],
    spear = [7, -0.127, 1.213, -1.45, -0.236, 0.86, -0.142],
    right = [10, 0.524, 1.183, -0.815, 0.238, 0.815, 0.034],
    left = [7, -0.524, 1.183, -0.988, -0.238, 0.815, -0.139]
  const tip = new T.Vector3(),
    heel = new T.Vector3(),
    tail = new T.Vector3()
  function trail(actor, k, t, weapon, weight) {
    if (i + 42 * 18 > data.array.length) return
    const [joint, x, y, z, hx, hy, hz] = weapon
    const r = k % 4
    const reach = weapon === spear ? 0.275 : weapon === mace ? 0.41 : 0.32
    const alpha =
      weight * clamp((t - contact[r] + 0.208) / 0.107) * clamp((contact[r] + 0.312 - t) / 0.232)
    if (alpha <= 0) return
    if (r === 2) color(1.31, 1.61, 1.56)
    else if (r === 3) color(1.75, 1.96, 2.15)
    else color(2.47, 1.28, 0.429)
    const point = (j, inner) => {
      const sample = j / 18,
        phase = t - (1 - sample) * (r === 3 ? 0.162 : 0.132)
      const w = inner * reach
      jointPoint(tip, k, phase, joint, x + w * (hx - x), y + w * (hy - y), z + w * (hz - z), actor)
      put(tip.x, tip.y, tip.z, alpha * (1 - inner) * sample * Math.sqrt(1 - sample) * 1.25)
    }
    for (let j = 0; j < 18; j++) {
      point(j, 0)
      point(j + 1, 0)
      point(j, 1)
      point(j, 1)
      point(j + 1, 0)
      point(j + 1, 1)
    }
  }
  function stroke(actor, eye, intensity = 1) {
    if (!actor || actor.mode < A.opening || actor.mode >= A.run || actor.tilt) return
    const k = actor.mode,
      t = actor.data[11],
      role = k % 4
    if (!role) {
      if (t < 0.284 || t > contact[0]) return
      // The arrow rests between nock and bow hand while the string is drawn.
      jointPoint(tail, k, t, 7, -0.223, 0.818, -0.137, actor)
      jointPoint(heel, k, t, 10, 0.231, 0.806, 0.015, actor)
      tip.subVectors(heel, tail).normalize()
      color(0.411, 0.198, 0.069)
      line(eye, tail.x, tail.y, tail.z, tip.x * 0.958, tip.y * 0.958, tip.z * 0.958, 0.009, 0.97)
      color(1.643, 1.125, 0.539)
      line(eye, tail.x, tail.y, tail.z, tip.x * 0.095, tip.y * 0.095, tip.z * 0.095, 0.024, 0.98)
      return
    }
    const reverse = k >= A.reverse && k < A.finish
    trail(
      actor,
      k,
      t,
      role === 1 ? mace : role === 2 ? spear : reverse ? left : right,
      0.79 * intensity,
    )
    if (role === 3 && ((k >= A.power && k < A.reverse) || k >= A.finish)) trail(actor, k, t, left, 0.57)
  }
  function ribbon(f) {
    if (!f.ring || f.age >= 0.39 || i + 42 * 32 > data.array.length) return
    const l = clamp(f.age / 0.39)
    const radius = 0.38 + 3.77 * l
    function vertex(t, w) {
      const dist = radius * (1 + 0.06 * sin(t * tau * 7) + 0.038 * cos(t * tau * 11)) - w * 0.24
      const x = f.x - sin(t * tau) * dist,
        z = f.z - cos(t * tau) * dist
      put(x, ground(x, z) + 0.047 + 0.16 * w, z, (1 - l) * (0.19 + 0.095 * cos(t * tau * 8)) * (1 - w))
    }
    color(0.63, 0.359, 0.144)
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
    // Distant archers exchange volleys over the line. They remain scenery
    // outside the duel radius and cannot damage a player without warning.
    if (world.advance > 4 && world.act < 2 && !world.settled && !world.rest) {
      for (let n = 0; n < 7; n++) {
        const f = ((world.advance + n * 2.09) % 7.7) / 2.4
        if (f > 1) continue
        const s = n % 2 ? 1 : -1
        for (let j = 0; j < 22; j++) {
          const z = (n - 3) * 29 + sin(33 * j) * 10.21 + 5 * f
          if (Math.abs(z) < 13) continue
          const x = s * (31 + cos(j) * 5.13) * (1 - 2 * f)
          const y = 1.21 + (40 + 9 * sin(j * 1.94)) * f * (1 - f)
          color(0.388, 0.248, 0.138)
          line(eye, x, y, z, 0.914 * s, (f - 0.5) * 1.71, -0.071, 0.024, 0.92)
        }
      }
    }
    stroke(world.player, eye)
    if (world.challengers)
      for (const actor of world.challengers) {
        if (actor.hidden || actor.down || (actor.x - eye.x) ** 2 + (actor.z - eye.z) ** 2 > 11 ** 2)
          continue
        stroke(actor, eye, 0.58)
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
