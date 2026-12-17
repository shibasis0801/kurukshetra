import { battle } from '../src/battle.js'
import { field } from '../src/field.js'
import assert from 'node:assert/strict'
const still = { forward: 0, side: 0, block: false, sprint: false }
export function trial(role, i, rec, defend = true, hz = 30, check = false) {
  const dt = 1 / hz,
    events = []
  const b = battle(field(i), rec, (k) => events.push(k))
  let truce = 0,
    moon = false,
    loaded = false,
    pressed = 0,
    first = 0
  for (let j = 0; j < hz * 185 && !b.finished && b.hero.hp > 0; j++) {
    let move = still,
      yaw = 0
    const h = b.hero,
      rest = b.phase() === 'truce',
      e = b.nextEnemy()
    if (e && !first) {
      first = b.age
      assert.ok(first >= 4.24 && Math.hypot(e.x - h.x, e.z - h.z) > 25)
    }
    if (rest) {
      if (check && !truce) {
        assert.equal(b.won, 3)
        assert.ok(b.threats.slice(3).every((e) => e.hidden))
        const restored = battle(field(i), rec, () => {}, b.serialize())
        assert.equal(restored.phase(), 'truce')
        assert.ok(Math.abs(restored.remainingRest - b.remainingRest) < 0.001)
      }
      truce += dt
    }
    if (b.phase() === 'moon') moon = true
    const live = b.threats
      .filter((x) => !x.hidden && !x.down && x.wind > 0)
      .sort((a, b) => a.wind - b.wind)
    assert.ok(live.length <= 2)
    const danger = live[0]
    const go = (p) => ({ ...still, side: p.x - h.x, forward: h.z - p.z })
    if (i > 0 && !b.rescueCount() && (rest || b.won >= b.c.goal || (i === 2 && !first))) {
      if (!b.carried) b.action('help', 0)
      move = go(b.carried ? b.safe : b.reach())
    } else if (!rest && e) {
      const d = Math.hypot(e.z - h.z, e.x - h.x)
      if (defend && danger && !danger.archer && danger.wind < 0.37) {
        yaw = Math.atan2(h.x - danger.x, h.z - danger.z)
        move = { ...still, block: danger.wind < 0.145, side: danger.wind < 0.145 ? danger.side : 0 }
        if (live[1] && live[1].wind < 0.17) b.action('dodge', yaw)
      } else if (defend && b.world.arrows.some((a) => a.hostile && !a.stuck && a.duration - a.age < 0.14))
        b.action('dodge', 0)
      else {
        if (!b.special && d < 4 && h.hp < b.stats.life - 18) b.action('call', 0)
        if (d > b.stats.range * 0.81) move = go(e)
        if (d < (role === 0 ? 19 : 4.28) && !b.power) b.action('power', 0)
        else if (!defend || !live.some((e) => !e.archer && e.wind < 0.68)) {
          if (d < b.stats.range * 1.03 && (!defend || h.stamina > 23 || e.shock > 0.35))
            b.action(defend && (e.brute || e.boss) && !e.wind ? 'heavy' : 'strike', 0)
        }
      }
    } else if (b.carried) move = go(b.safe)
    b.update(dt, move, yaw, false)
    if (check && !loaded && b.age > 6.1) {
      const reload = battle(field(i), rec, () => {}, b.serialize())
      assert.equal(reload.won, b.won)
      assert.equal(reload.hero.hp, h.hp)
      assert.equal(reload.age, b.age)
      loaded = true
    }
    pressed = Math.max(pressed, live.length)
  }
  const info = [
    defend ? 'guard' : 'mash',
    hz,
    b.stats.name,
    i + 1,
    b.phase(),
    b.won,
    b.rescueCount(),
    b.hero.hp,
    'hp',
    b.parries,
    'parries',
    b.age.toFixed(1),
    's',
  ]
  if (!b.finished && b.hero.hp > 0)
    info.push(b.hero.x.toFixed(1), b.hero.z.toFixed(1), b.nextEnemy()?.x, b.nextEnemy()?.z)
  console.log(...info)
  return { b, truce, moon, events, pressed }
}
