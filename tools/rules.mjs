import assert from 'node:assert/strict'
import { actionPose, contact, strikePose } from '../src/choreography.js'
import './poses.mjs'
import { field } from '../src/field.js'
import { battle, roster } from '../src/battle.js'
const dt = 1 / 30,
  still = { side: 0, forward: 0, sprint: false, block: false }
const record = (role) => ({ role, saved: [], done: [false, false, false] })
const world = field(0)
assert.equal(world.divisions.length, 18)
assert.equal(
  world.divisions.reduce((sum, d) => sum + d.counts.reduce((a, b) => a + b, 0), 0),
  9504,
)
for (const act of [1, 2]) {
  const w = field(act)
  assert.equal(
    w.divisions.reduce((n, d) => n + d.animals.reduce((a, b) => a + b), 0),
    504,
  )
  assert.ok(w.entries.some((e) => e.model === 'rest-elephant'))
  assert.ok(w.entries.some((e) => e.model === 'rest-horse'))
  assert.ok(w.entries.every((e) => !['elephant', 'horse', 'ruin'].includes(e.kind) || e.tilt === 0))
}
function go(b, p) {
  const h = b.hero,
    dx = p.x - h.x,
    dz = p.z - h.z
  return { ...still, side: dx, forward: -dz }
}
for (let role = 0; role < 4; role++) {
  const rec = record(role)
  for (let i = 0; i < 3; i++) {
    const events = []
    let b = battle(field(i), rec, (k) => events.push(k))
    let truce = 0,
      moon = false
    for (let j = 0; j < 3600 && !b.finished && b.hero.hp > 0; j++) {
      let move = still
      const rest = b.phase() === 'truce'
      if (rest) truce++
      if (b.phase() === 'moon') moon = true
      if (i > 0 && !b.rescueCount() && (i === 2 || rest || moon)) {
        if (!b.carried) b.action('help', 0)
        move = go(b, b.carried ? b.safe : b.reach())
      } else if (!rest) {
        if (!b.power) b.action('power', 0)
        if (!b.special) b.action('call', 0)
        if (b.won < b.c.goal) b.action('strike', 0)
        const e = b.nextEnemy()
        if (e && Math.hypot(e.z - b.hero.z, e.x - b.hero.x) > b.stats.range * 0.8) move = go(b, e)
      }
      b.update(dt, move, 0, false)
      if (j === 70) {
        const saved = b.serialize(),
          reload = battle(field(i), rec, () => {}, saved)
        assert.equal(reload.won, b.won)
        assert.equal(reload.hero.hp, b.hero.hp)
        assert.equal(reload.age, b.age)
      }
    }
    console.log(
      b.stats.name,
      i + 1,
      b.phase(),
      b.won,
      b.rescueCount(),
      b.hero.hp,
      'hp',
      b.age.toFixed(2),
      's',
    )
    assert.equal(b.finished, true)
    assert.ok(events.includes('hit'))
    assert.ok(events.includes('clear'))
    if (i === 1) assert.ok(truce > 565 && moon)
    const restored = battle(field(i), rec, () => {}, b.serialize())
    assert.ok(restored.finished && restored.phase() === 'peace')
    assert.equal(restored.nextEnemy(), null)
  }
  assert.deepEqual(rec.done, [true, true, true])
  assert.equal(rec.saved.length, 2)
}
const b = battle(field(0), record(1), () => {})
for (let i = 0; i < 1200 && b.hero.hp > 0; i++) b.update(dt, still, 0, false)
assert.equal(b.hero.hp, 0)
const shield = battle(field(0), record(2), () => {})
for (let i = 0; i < 255; i++) {
  let guard = shield.threats.some((e) => e.wind > 0 && e.wind < 0.16)
  shield.update(dt, { ...still, block: guard }, 0, false)
}
assert.ok(shield.parries >= 1)
console.log('Passed the mission, save, defeat and timed guard checks.')

// Exercise the playable timeline, including a cancelled strike and recovery.
// The first challenge is placed close enough for every class.
for (let role = 0; role < 4; role++) {
  const events = []
  const b = battle(field(0), record(role), (event) => events.push(event))
  const target = b.nextEnemy()
  target.x = b.hero.x + 0.75
  target.z = b.hero.z - 0.85
  const before = target.hp
  b.action('strike', 0)
  assert.equal(target.hp, before)
  const tick = 1 / 120
  const count = Math.floor((contact[role] * roster[role].rate) / tick)
  for (let j = 0; j < count; j++) b.update(tick, still, 0, false)
  assert.equal(target.hp, before)
  assert.equal(b.hero.mode, strikePose(role, 0))
  b.update(tick, still, 0, false)
  assert.ok(target.hp < before)
  assert.ok(b.hero.data[11] >= contact[role])
  for (let j = 0; j < 72; j++) b.update(tick, still, 0, false)
  assert.equal(events.filter((k) => k === 'strike').length, 1)
  b.action('strike', 0)
  b.update(tick, still, 0, false)
  assert.equal(b.hero.mode, strikePose(role, 1))
  const remaining = target.hp
  b.action('dodge', 0)
  b.update(tick, still, 0, false)
  assert.equal(b.hero.mode, actionPose.dodge)
  for (let j = 0; j < 72; j++) b.update(tick, still, 0, false)
  assert.equal(target.hp, remaining)
  b.action('power', 0)
  b.update(tick, still, 0, false)
  assert.equal(b.hero.mode, strikePose(role, 0, true))
  assert.equal(events.includes('power'), false)
  for (let j = 0; j < 100; j++) b.update(tick, still, 0, false)
  assert.equal(events.filter((k) => k === 'power').length, 1)
}
console.log('Verified contact frames, combos, evasion and ability timing for all fighters.')
