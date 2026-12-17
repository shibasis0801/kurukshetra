import * as T from 'three'
import { cos, sin, abs, min, max, clamp } from './base.js'
import { actionPose as A } from './choreography.js'
import { scuffs } from './scuffs.js'
import { footAt } from './rig.js'

// A small local occlusion map for the gaps that a distant sun shadow cannot
// capture. Stamp the animated soles, so a lifted foot releases the ground.
export function contacts() {
  const size = 384,
    density = 16,
    radius = size / (density * 2)
  const grid = new Uint8Array(size * size).fill(255)
  const map = new T.DataTexture(grid, size, size, T.RedFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  const area = new T.Vector3(0, 0, 1 / (radius * 2))
  const marks = scuffs()
  let last = -1,
    player,
    step = 0
  function shade(x, z, w, d, alpha) {
    if (alpha < 0.012) return
    const sx = x * density,
      sy = z * density,
      rx = w * density,
      ry = d * density
    const x0 = max(0, Math.floor(sx - rx)),
      x1 = min(size, Math.ceil(sx + rx))
    const y0 = max(0, Math.floor(sy - ry)),
      y1 = min(size, Math.ceil(sy + ry))
    for (let j = y0; j < y1; j++) {
      const b = 1 - ((j + 0.5 - sy) / ry) ** 2
      for (let i = x0; i < x1; i++) {
        let n = b - ((i + 0.5 - sx) / rx) ** 2
        if (n > 0) grid[j * size + i] *= 1 - alpha * n * n
      }
    }
  }
  function update(time, eye, moving, force = false, hero) {
    if (hero !== player) {
      player = hero
      marks.reset()
      step = 0
      force = true
    }
    if (!force && time - last < 1 / 52) return
    last = time
    area.set(
      Math.floor(eye.x * density) / density - radius,
      Math.floor(eye.z * density) / density - radius,
      area.z,
    )
    grid.fill(255)
    for (const [batch, , e] of moving) {
      if (e.hidden || batch.d > 1 || !batch.geom.attributes.joints) continue
      const x = e.x - area.x,
        z = e.z - area.y
      if (x < 0 || x >= 2 * radius || z < 0 || z >= 2 * radius) continue
      const k = e.data[7],
        a = e.data[3],
        size = e.data[4],
        tilt = abs(sin(e.data[6]))
      if (e.y > eye.y + 0.37 || k === 4) continue
      const fade = clamp(min(x, z, 2 * radius - x, 2 * radius - z) * 0.54)
      if (tilt > 0.19) {
        const dx = 0.49 * sin(a),
          dz = 0.49 * cos(a)
        shade(x, z, 0.68, 0.68, 0.49 * fade)
        shade(x - dx, z - dz, 0.49, 0.49, 0.37 * fade)
        shade(x + dx, z + dz, 0.53, 0.53, 0.39 * fade)
        continue
      }
      shade(x, z, 0.59 * size, 0.52 * size, 0.32 * fade)
      const s = sin(a) * size,
        c = cos(a) * size
      let lowest = Infinity,
        soleX = 0,
        soleZ = 0,
        planted = 0
      for (let side = 0; side <= 1; side++) {
        const foot = footAt(time, k, e.data[11], e.data[5], side)
        if (!foot) continue
        let fx = foot.x,
          fy = foot.y,
          fz = foot.z
        const pose = e.previousPose
        if (
          pose?.gait > 0.001 &&
          (k === A.guard || k === A.guardLeft || k === A.guardRight || (k >= A.opening && k < A.run))
        ) {
          const step = footAt(time, pose.clip ?? A.run, pose.stride, e.data[5], side)
          fx += (step.x - fx) * pose.gait
          fy += (step.y - fy) * pose.gait
          fz += (step.z - fz) * pose.gait
        }
        const strength = clamp(1 - 6.8 * fy) * fade
        const tx = x + c * fx + s * fz,
          tz = z + c * fz - s * fx
        if (e === hero && fy < lowest) {
          lowest = fy
          soleX = tx + area.x
          soleZ = tz + area.y
          planted = side
        }
        shade(tx, tz, 0.225, 0.225, 0.55 * strength)
        shade(tx, tz, 0.102, 0.112, 0.62 * strength)
      }
      if (e === hero && hero.steps > step && lowest < 0.16) {
        marks.plant(time, soleX, e.y, soleZ, a, hero.impactWeight, planted)
        step = hero.steps
      }
    }
    marks.stamp(time, area, shade)
    map.needsUpdate = true
  }
  return { map, area, update, prints: marks.prints }
}
