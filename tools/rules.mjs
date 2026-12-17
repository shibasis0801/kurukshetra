import assert from 'node:assert/strict'
import { actionPose, contact, strikePose } from '../src/choreography.js'
import './poses.mjs'
import { trial } from './playbot.mjs'
import { ground } from '../src/base.js'
import { field } from '../src/field.js'
import { battle, roster } from '../src/battle.js'
const dt = 1 / 30,
  still = { side: 0, forward: 0, sprint: false, block: false }
const record = (role) => ({ role, saved: [], done: [false, false, false] })
const world = field(0)
assert.equal(world.divisions.length, 18)
assert.equal(world.divisions.filter((d) => d.formation === 'Vajra').length, 7)
assert.equal(world.divisions.filter((d) => d.formation === 'Sarvatobhadra').length, 11)
assert.ok(world.entries.some((e) => e.model === 'krishna'))
assert.ok(field(2).entries.some((e) => e.model === 'gandhari'))
assert.equal(
  world.divisions.reduce((sum, d) => sum + d.counts.reduce((a, b) => a + b, 0), 0),
  9504,
)
for (const act of [1, 2]) {
  const w = field(act)
  assert.equal(w.fires.length, 72)
  assert.ok(w.fires.every((e) => Math.hypot(e.x - 0.03, e.z - 8.31) > 3))
  assert.ok(new Set(w.fires.map((e) => e.x.toFixed(1))).size > 56)
  assert.ok(w.fires.some((e) => Math.hypot(e.x, e.z) < 5))
  assert.equal(
    w.divisions.reduce((n, d) => n + d.animals.reduce((a, b) => a + b), 0),
    504,
  )
  assert.ok(w.entries.some((e) => e.model === 'rest-elephant'))
  assert.ok(w.entries.some((e) => e.model === 'rest-horse'))
  assert.ok(w.entries.every((e) => !['elephant', 'horse', 'ruin'].includes(e.kind) || e.tilt === 0))
}
let noBlockLosses = 0
for (let role = 0; role < 4; role++) {
  const rec = record(role)
  for (let i = 0; i < 3; i++) {
    const { b, events, truce, moon } = trial(role, i, rec, true, 30, true)
    assert.equal(b.finished, true)
    assert.ok(events.includes('hit') && events.includes('clear') && events.includes('parry'))
    if (i === 1) assert.ok(truce > 45.8 && truce < 46.2 && moon)
    if (i === 2) {
      assert.ok(b.transition > 2.4)
      b.action('call', 0)
      b.action('call', 0)
      assert.equal(events.filter((e) => e === 'unanswered').length, 1)
    }
    const restored = battle(field(i), rec, () => {}, b.serialize())
    assert.ok(restored.finished && restored.phase() === 'peace')
    assert.equal(restored.nextEnemy(), null)
    if (i === 2) assert.ok(restored.lastCall)
    const unguarded = trial(role, i, record(role), false).b
    if (unguarded.hero.hp === 0) noBlockLosses++
  }
  assert.deepEqual(rec.done, [true, true, true])
  assert.equal(rec.saved.length, 2)
}
assert.ok(noBlockLosses / 12 >= 0.8)
console.log('No-guard losses', noBlockLosses, 'of 12')
const b = battle(field(0), record(1), () => {})
for (let i = 0; i < 1200 && b.hero.hp > 0; i++) b.update(dt, still, 0, false)
assert.equal(b.hero.hp, 0)
function duel(role = 2) {
  const events = []
  const b = battle(field(0), record(role), (e) => events.push(e))
  const e = b.threats[0]
  Object.assign(e, { hidden: false, start: 0, x: b.hero.x, z: b.hero.z - 1.31, delay: 2 })
  return { b, e, events }
}
for (const [side, rear, perfect] of [
  [-1, false, true],
  [1, false, false],
  [0, false, false],
  [-1, true, false],
]) {
  const { b, e } = duel()
  if (rear) e.z = b.hero.z + 1.2
  Object.assign(e, { wind: 0.012, windTime: 0.795, side: -1 })
  b.update(dt, { ...still, side, block: true }, 0, false)
  assert.equal(b.parries, Number(perfect))
  assert.equal(
    b.hero.mode,
    side < 0 ? actionPose.guardLeft : side > 0 ? actionPose.guardRight : actionPose.guard,
  )
  assert.equal(b.hero.hp < b.stats.life, rear)
}
{
  const { b, e, events } = duel(0)
  e.z = b.hero.z - 12
  const hp = e.hp
  b.action('heavy', 0)
  for (let j = 0; j < 21; j++) b.update(dt, { ...still, aim: 1 }, 0, false)
  assert.ok(b.draw > 0.25 && b.world.arrows.length === 0)
  for (let j = 0; j < 4; j++) b.update(dt, still, 0, false)
  assert.ok(b.world.arrows.length === 1 && e.hp === hp)
  for (let j = 0; j < 17; j++) b.update(dt, still, 0, false)
  assert.ok(events.includes('loose') && e.hp < hp && b.world.arrows[0].stuck)
}
{
  const { b } = duel(1)
  b.action('heavy', 0)
  for (let j = 0; j < 40 && !b.world.arcs.length; j++) b.update(dt, still, 0, false)
  const hit = b.world.arcs[0]
  assert.ok(hit?.ring)
  assert.equal(hit.y, ground(hit.x, hit.z))
  assert.ok(Math.abs(Math.hypot(hit.x - b.hero.x, hit.z - b.hero.z) - 0.96) < 0.001)
  assert.ok(hit.z < b.hero.z)
  assert.equal(b.hero.steps, 0)
  for (let j = 0; j < 55; j++) b.update(dt, { ...still, forward: -1 }, 0, false)
  assert.ok(b.hero.steps > 0 && b.hero.impactWeight > 0 && b.world.arcs.length === 0)
}
{
  const { b, events } = duel(3)
  b.action('strike', 0)
  for (let j = 0; j < 7; j++) b.update(dt, still, 0, false)
  b.action('strike', 0)
  for (let j = 0; j < 10; j++) b.update(dt, still, 0, false)
  assert.equal(events.filter((e) => e === 'swing').length, 2)
}
for (const side of [-1, 1]) {
  const { b } = duel()
  b.action('lock', 0)
  b.update(dt, { ...still, side }, 0, false)
  assert.equal(b.hero.mode, side < 0 ? actionPose.strafeLeft : actionPose.strafeRight)
  b.action('dodge', 0)
  b.update(dt, { ...still, side }, 0, false)
  assert.equal(b.hero.mode, side < 0 ? actionPose.evadeLeft : actionPose.evadeRight)
}
{
  const { b } = duel()
  b.action('lock', 0)
  b.update(dt, { ...still, forward: -1 }, 0, false)
  assert.equal(b.hero.mode, actionPose.retreat)
}
console.log('Passed the mission, save, defeat, footwork and timed guard checks.')

// Exercise the playable timeline, including a cancelled strike and recovery.
// The first challenge is placed close enough for every class.
for (let role = 0; role < 4; role++) {
  const events = []
  const b = battle(field(0), record(role), (event) => events.push(event))
  const target = b.threats[0]
  Object.assign(target, { hidden: false, start: 0, delay: 4 })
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
  for (let j = 0; j < 84; j++) b.update(tick, still, 0, false)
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
