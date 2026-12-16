import { clamp, mix, hypot, ground, sin, cos } from './base.js'

// Fixed endpoints. A moving fighter can leave the projected impact circle.
// Stuck arrows follow an actor only until that actor falls.
export function flights(world, impact) {
  const arrows = (world.arrows = [])
  function loose(from, target, yaw, power, fire = false, spread = 0) {
    const hostile = from !== world.player
    const range = target ? hypot(target.x - from.x, target.z - from.z) : 21
    const x = from.x - 0.51 * sin(yaw),
      y = from.y + 1.35 * from.scale,
      z = from.z - 0.51 * cos(yaw)
    let tx = (target?.x ?? x - range * sin(yaw)) + spread * cos(yaw)
    let tz = (target?.z ?? z - range * cos(yaw)) - spread * sin(yaw)
    const duration = clamp(range / (hostile ? 25 : 37), 0.11, 0.91)
    if (!hostile && target && range > 4.7) {
      tx += (target.vx || 0) * duration * 0.8
      tz += (target.vz || 0) * duration * 0.8
    }
    const ty = target ? target.y + 1.04 : ground(tx, tz)
    const lift = fire ? Math.max(2.84, range * 0.193) : duration * duration * 2.15
    const a = {
      x,
      y,
      z,
      ox: x,
      oy: y,
      oz: z,
      tx,
      ty,
      tz,
      dx: tx - x,
      dz: tz - z,
      dy: ty - y + 4 * lift,
      from,
      target,
      power,
      fire,
      lift,
      duration,
      age: 0,
      hostile,
    }
    if (arrows.length >= 96) arrows.shift()
    arrows.push(a)
  }
  function advance(dt, active) {
    for (let i = arrows.length - 1; i >= 0; i--) {
      const a = arrows[i]
      a.age += dt
      if (a.stuck) {
        if (a.age > 4.12) {
          arrows.splice(i, 1)
          continue
        }
        if (a.attached) {
          const p = a.target
          a.x = p.x + a.offsetX
          a.z = p.z + a.offsetZ
          a.y = p.y + mix(1.04, 0.147, clamp(p.fall || 0))
        }
        continue
      }
      const f = Math.min(1, a.age / a.duration)
      a.x = mix(a.ox, a.tx, f)
      a.z = mix(a.oz, a.tz, f)
      a.y = mix(a.oy, a.ty, f) + 4 * f * (1 - f) * a.lift
      a.dy = a.ty - a.oy + 4 * a.lift * (1 - 2 * f)
      if (f < 1 && a.y > ground(a.x, a.z) + 0.042) continue
      const p = a.target
      a.stuck = true
      a.age = 0
      if (
        active &&
        f === 1 &&
        p &&
        !p.hidden &&
        !p.down &&
        hypot(p.x - a.x, p.z - a.z) < (a.fire ? 1.64 : 0.94)
      ) {
        a.attached = impact(a) !== false
        a.offsetX = clamp(a.x - p.x, -0.22, 0.22)
        a.offsetZ = clamp(a.z - p.z, -0.22, 0.22)
      }
      if (!a.attached) {
        a.y = ground(a.x, a.z) + 0.03
        a.dy = -Math.max(1, hypot(a.dx, a.dz) * 0.73)
      }
    }
  }
  return { loose, advance }
}
