import { flights } from './flights.js'
import { actionPose as A, contact, enemyContact, evadeSeconds, strikePose } from './choreography.js'
import {
  PI,
  tau,
  abs,
  max,
  min,
  clamp,
  ramp,
  mix,
  sin,
  cos,
  hypot,
  ground,
  rng,
  rgb,
  atan2,
} from './base.js'

export const roster = [
  {
    name: 'Arjuna',
    style: 'Skyfire',
    gift: 'Draw Gandiva from afar. Skyfire sends a volley across the field.',
    color: 0xfff7df,
    accent: '#ffdf98',
    power: 35,
    life: 104,
    speed: 1.04,
    range: 19,
    rate: 0.48,
    body: 1.026,
  },
  {
    name: 'Bhima',
    style: 'Earthshaker',
    gift: 'Break guards with heavy swings. Earthshaker staggers a crowd.',
    color: 0xb23719,
    accent: '#f5916d',
    power: 48,
    life: 152,
    speed: 0.94,
    range: 3.12,
    rate: 0.56,
    body: 1.153,
  },
  {
    name: 'Yudhishthira',
    style: 'Sanctuary',
    gift: 'Spear and shield. A perfect guard gives you a riposte.',
    color: 0xd59838,
    accent: '#ffce73',
    power: 29,
    life: 128,
    speed: 0.98,
    range: 2.88,
    rate: 0.402,
    body: 1.045,
  },
  {
    name: 'Satyaki',
    style: 'Sunburst',
    gift: 'Twin blades. Evade mid-combination and strike again.',
    color: 0x267061,
    accent: '#7be1c9',
    power: 24,
    life: 111,
    speed: 1.21,
    range: 2.91,
    rate: 0.273,
    body: 1.007,
  },
]
export const campaigns = [
  {
    name: 'Hold the crossing',
    line: 'The two hosts close around the white horses. Stand with the Panchalas.',
    goal: 18,
    rescues: 0,
  },
  {
    name: 'Bring them home',
    line: 'The fighting will pause until moonrise. Find the wounded in the dark.',
    goal: 14,
    rescues: 1,
  },
  {
    name: 'The last stand',
    line: 'The camp is burning. Hold the road until the last wounded can leave.',
    goal: 12,
    rescues: 1,
  },
]
const red = 0xda461a,
  blue = 0x215c82,
  people = ['Mitra', 'Hema', 'Veera', 'Nanda', 'Chandra', 'Padma', 'Atri', 'Surya', 'Aruna']
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z)
function direction(a, b) {
  return atan2(a.x - b.x, a.z - b.z)
}
function distance2(x, z, e) {
  return (x - e.x) ** 2 + (z - e.z) ** 2
}
function moveTo(e, x, z, yaw = e.yaw, mode = 0, tilt = 0, raise = 0) {
  const d = e.data
  if (mode === 1) {
    e.stride = ((e.stride || 0) + Math.min(0.59, hypot(x - e.x, z - e.z)) / 1.5419) % 1
    d[11] = -Math.max(0.00001, e.stride)
  } else if (mode !== e.mode) d[11] = 0
  e.x = d[0] = x
  e.z = d[2] = z
  e.y = d[1] = ground(x, z) + raise
  e.yaw = d[3] = yaw
  e.mode = d[7] = mode
  e.tilt = d[6] = tilt
}
function walk(e, x, z, speed, dt, stop = 0.02, mode = 1) {
  let a = x - e.x,
    b = z - e.z,
    d = hypot(a, b),
    t = min(speed * dt, max(0, d - stop)) / max(d, 0.0001)
  moveTo(e, e.x + t * a, e.z + t * b, atan2(-a, -b), t > 0 ? mode : 0)
  return d
}
export function battle(world, record, emit, restored = null) {
  const { act, entries } = world,
    rand = rng(613 + act * 123),
    c = campaigns[act]
  const role = record.role || 0,
    stats = roster[role]
  let buffer = null,
    freeze = 0,
    slow = 0,
    kick = 0,
    kickSide = 0,
    death = 0,
    riposte = 0,
    draw = 0
  const bows = flights(world, (a) => {
    if (a.hostile) return receive(a.from)
    harm(a.target, a.power, a.fire)
    emit('strike')
    return true
  })
  let morale = restored?.morale ?? 54,
    guardTime = 0,
    ability = restored?.ability ?? 0,
    flash = 0,
    lock = null,
    parries = restored?.parries || 0,
    guardSide = 0,
    recoilSide = 0,
    deflect = 0,
    deflectSide = 0,
    swept = restored?.swept || 0
  const respite = 46
  let truceStart = restored?.truceStart ?? null,
    lastCall = !!restored?.lastCall,
    fade = 0
  let elapsed = restored?.elapsed || 0,
    ended = !!restored?.finished,
    carried = null,
    stroke = null,
    stride = 0,
    attack = 0,
    guard = false,
    evade = 0,
    shaken = 0,
    special = restored?.special ?? 0,
    combo = 0,
    chain = 0,
    signal = 0
  const fighters = [],
    threats = [],
    aided = [],
    supports = [],
    effects = [],
    mourners = []
  function actor(x, z, color, kind = 'guard', s = 1, visible = true) {
    const e = {
      kind,
      x,
      z,
      yaw: 0,
      scale: s,
      color,
      mobile: true,
      hidden: !visible,
      data: [x, 0, z, 0, s, rand(), 0, 0, ...rgb(color), 0],
      hp: 100,
      delay: rand() * 1.15,
      shock: 0,
    }
    moveTo(e, x, z)
    entries.push(e)
    return e
  }
  world.effects = effects
  world.arcs = []
  const hero = actor(restored?.x ?? 0.03, restored?.z ?? 8.31, stats.color, 'hero' + role, stats.body)
  world.player = hero
  hero.steps = 0
  world.challengers = threats
  hero.previousPose = { mode: A.ready, progress: 0, weight: 0, age: 1, duration: 0.1 }
  hero.hp = restored?.hp || stats.life
  hero.stamina = 100
  if (act === 0)
    for (const e of entries)
      if (
        e !== hero &&
        ((role === 0 && e.kind === 'prince' && e.color === 0x982815) ||
          ((role === 1 || role === 2) &&
            world.marks.some((m) => m.entity === e && m.id === (role === 1 ? 4 : 7))))
      )
        e.hidden = true
  if (act === 2) {
    const id = [47, 46, 45, 51][role]
    for (const m of world.marks) if (m.id === id) m.entity.hidden = true
  }
  const safe = { x: -3.26, z: 8.08 },
    losses = { yours: 0, theirs: 0 }
  let won = restored?.won || 0
  const saved = record.saved
  let vignettes = restored?.vignettes ?? 0
  const threads = world.marks.filter((m) => m.id === 0 || m.id === 1)
  const observations = [
    [
      'The water carrier fills two cups and sets one on the Kuru side of the road.',
      'The Kuru drummer raises his hands. He is waiting for Bhishma.',
    ],
    [
      'The carrier is back. The jar at his feet has split.',
      'The drummer ties a strip of cloth around his wrist. His drum is quiet.',
    ],
    [
      'Only the broken jar marks the place where the water carrier stood.',
      'The drummer has lived through the night. He is listening for the men of his company.',
    ],
  ]
  function witness() {
    if (vignettes === 3 || elapsed < 5 || (act === 2 && !ended)) return
    for (const marker of threads) {
      const bit = 1 << marker.id
      if (vignettes & bit || distance(hero, marker.entity) > 3.9) continue
      if (marker.id === 1 && act === 0) emit('fieldDrum', marker.entity)
      vignettes |= bit
      emit('witness', observations[act][marker.id])
      return
    }
  }
  const fallenIds = new Set(restored?.down || Array.from({ length: won }, (_, id) => id))
  const rescueCount = () => saved.filter((i) => ~~(i / 3) === act).length
  for (let i = 0; i < 3; i++) {
    const id = act * 3 + i
    if (saved.includes(id)) continue
    const e = actor(
      [-2.35, 4.84, -2.66][i],
      [3.16, -1.61, -7.293][i],
      i === 1 ? blue : 0xd1a367,
      'carrier',
    )
    e.id = id
    e.name = people[id]
    moveTo(e, e.x, e.z, PI * 0.66, 3, 1.546)
    aided.push(e)
  }
  function savedActor(id, i) {
    const a = actor(
      -3.97 - (i % 3) * 0.93,
      9.27 + ~~(i / 3) * 1.27,
      id % 3 === 1 ? blue : 0xd98a36,
      'carrier',
    )
    a.name = people[id]
    moveTo(a, a.x, a.z, 1.746)
    world.marks.push({
      x: a.x,
      z: a.z,
      y: a.y + 1.53,
      id: 70 + id,
      entity: a,
      name: a.name + ' · rescued',
    })
  }
  saved.forEach(savedActor)
  // Grey-clad mourners arrive only after the last fighting.
  if (act === 2)
    for (const e of entries)
      if (e.kind === 'woman' || (e.kind === 'prince' && e !== hero)) {
        mourners.push(e)
        e.hidden = !ended
      }
  // Pairs meet on a moving front. Each contest resolves independently.
  const depth = [4, 2, 1][act]
  for (let i = 0; i < 83; i++)
    for (let row = 0; row < depth; row++) {
      const z = i * 2.2 - 99 + rand() * 0.794
      if (z > 1 && z < 11 && row > 0) continue
      const x = sin(z * 0.073) * 2.85 + row * 3.28 - 1.12 * depth
      const span = 4.91 + row * 2.72 + rand() * 2.39
      const a = actor(
        x - span,
        z,
        rand() > 0.38 ? 0xad371b : 0xbe7725,
        rand() > 0.91 ? 'carrier' : 'guard',
        0.91 + 0.16 * rand(),
        !ended,
      )
      const b = actor(
        x + span,
        z + 0.356,
        rand() > 0.32 ? blue : 0x304959,
        'guard',
        0.919 + 0.16 * rand(),
        !ended,
      )
      const start = (act === 0 ? 4.21 : 0.55) + rand() * 4.189 + row * 0.489
      fighters.push({
        a,
        b,
        x,
        z,
        start,
        speed: 1.35 + rand() * 1.593,
        end: start + span / 1.31 + 2.18 + rand() * 18,
        first: rand() < 0.57,
        phase: rand() * tau,
      })
    }
  for (const e of entries) {
    if (
      !e.mobile &&
      act !== 2 &&
      (e.kind === 'guard' || e.kind === 'carrier') &&
      !e.tilt &&
      abs(e.x) > 16 &&
      abs(e.x) < 125 &&
      e.y < ground(e.x, e.z) + 0.5
    ) {
      e.data[7] = 80
      e.data[11] = rand() * 4
    }
  }
  for (let i = 0; i < 3; i++)
    supports.push(actor(-5 - i * 0.61, 1.83 + i * 1.261, i === 0 ? 0xdd751a : red, 'guard', 1, !ended))
  for (let i = 0; i < c.goal; i++) {
    // Reserve forces enter in groups. Only deployed challengers can be targeted.
    const boss = i === c.goal - 1
    const e = actor(
      3.82 + 1.29 * i,
      5.58 - 1.95 * i,
      blue,
      boss ? 'prince' : ['guard', 'lancer', 'brute', 'archer'][i % 4],
      boss ? 1.133 : 1.028,
      false,
    )
    e.name = boss
      ? ['Vajrin', 'Ketuman', 'Rudraka'][act]
      : ['Kaurava', 'Spearman', 'Heavy guard', 'Archer'][i % 4]
    e.brute = e.kind === 'brute'
    e.archer = e.kind === 'archer'
    e.reach = e.archer ? 13.5 : e.kind === 'lancer' ? 2.87 : 2.01
    e.life = e.hp = boss ? 282 : e.brute ? 141 : e.archer ? 78 : 102
    e.boss = boss
    e.id = i
    e.start = 4.25 + Math.floor(i / 3) * 4.7 + (i % 3) * 0.56
    e.down = fallenIds.has(i)
    e.wind = 0
    e.cycle = 0
    const state = restored?.rivals?.[i]
    if (state) {
      const [x, z, hp, hidden, turn] = state
      e.hp = hp
      e.hidden = hidden
      e.fall = e.down ? 1 : 0
      moveTo(e, x, z, turn, 0, e.down ? 1.571 : 0)
    } else if (e.down) e.hidden = true
    threats.push(e)
  }
  // Existing saves made beyond the first wave resume past the ceasefire.
  if (
    act === 1 &&
    restored &&
    !('truceStart' in restored) &&
    (ended || threats.slice(3).some((e) => e.down || !e.hidden))
  )
    truceStart = elapsed - respite
  const nightRest = () => (truceStart === null ? 0 : clamp(elapsed - truceStart, 0, respite))
  const combatTime = () => elapsed - nightRest()
  const sleepWeight = () =>
    ramp(0.47, 3.71, nightRest()) * (1 - ramp(respite - 7, respite - 0.32, nightRest()))
  function phase() {
    if (ended) return 'peace'
    if (truceStart !== null) return elapsed - truceStart < respite ? 'truce' : 'moon'
    return 'battle'
  }
  function skyClock() {
    world.moon =
      act !== 1 ? 0 : truceStart === null ? 0 : ramp(respite - 12, respite + 5, elapsed - truceStart)
    world.rest = sleepWeight()
  }
  skyClock()
  function burst(x, y, z, c, n = 6) {
    for (let i = 0; i < n; i++)
      effects.push({
        x,
        y,
        z,
        life: 0.31 + rand() * 0.45,
        vx: rand() * 3 - 1.5,
        vy: 0.61 + rand() * 1.93,
        vz: rand() * 3 - 1.5,
        color: c,
      })
  }
  function punch(side, strength, finish = false) {
    kick = Math.max(kick, strength)
    kickSide = side
    freeze = Math.max(freeze, finish ? 0.15 : 0.045 + 0.065 * strength)
    if (finish) slow = 0.25
  }
  function shockwave() {
    // The mace strikes ahead of the planted foot, along the swing heading.
    const x = hero.x - 0.96 * sin(hero.yaw),
      z = hero.z - 0.96 * cos(hero.yaw)
    world.arcs.push({ x, y: ground(x, z), z, age: 0, ring: true })
  }
  function nextEnemy() {
    let e = null,
      best = 1e4
    for (const b of threats)
      if (!b.down && !b.hidden) {
        const d = distance(b, hero)
        if (d < best) {
          best = d
          e = b
        }
      }
    return e
  }
  function down(b) {
    b.hp = 0
    b.down = true
    b.fall = 0
    b.wind = 0
    if (b.boss) punch(1, 1, true)
    fallenIds.add(b.id)
    won++
    if (lock === b) lock = null
    morale = min(100, morale + 4)
    losses.theirs++
    emit('repel', won)
    burst(b.x, b.y + 0.45, b.z, 0xe0aa61)
  }
  function harm(b, dmg, crush = false) {
    if (!b || b.down || b.hidden) return
    const armored = (b.brute || b.boss) && !b.shock && b.wind <= 0
    if (armored && !crush) {
      dmg *= 0.19
      emit('block')
    }
    b.hp -= dmg * (0.9 + 0.002 * morale)
    if (crush || (!(b.boss || b.brute) && !b.wind && b.delay > 0.53)) {
      b.shock = crush ? 0.51 : 0.12
      b.recover = 0
      b.wind = 0
      b.delay = crush ? 0.57 : Math.min(b.delay, 0.17)
    }
    burst(b.x, b.y + 1.37, b.z, 0xffdb8b, 8)
    punch(Math.sign(b.x - hero.x) || 1, crush ? 1 : role === 3 ? 0.12 : 0.32)
    emit('hit', b.hp)
    if (b.hp <= 0) down(b)
  }
  function reach() {
    let best = null,
      d = 1000
    for (let e of aided)
      if (!e.hidden && e !== carried) {
        const f = distance(e, hero)
        if (f < d) {
          best = e
          d = f
        }
      }
    return best
  }
  function crowd(radius, maxHit) {
    let hit = 0
    for (const f of fighters) {
      if (f.done || f.b.hidden || distance(f.b, hero) > radius) continue
      f.first = true
      f.end = combatTime()
      burst(f.b.x, f.b.y + 1, f.b.z, 0xffb858)
      f.done = true
      losses.theirs++
      swept++
      morale = min(100, morale + 0.57)
      if (++hit >= maxHit) break
    }
  }
  function beginStroke(yaw, gift = false, heavy = false) {
    const target = lock || nextEnemy()
    const duration = heavy
      ? stats.rate * 1.48
      : gift
        ? [0.676, 0.763, 0.655, 0.528][role]
        : stats.rate * (combo === 2 ? 1.13 : 1)
    const dash = gift && role === 3 && target && distance(hero, target) < 8
    attack = duration
    stroke = {
      target,
      duration,
      gift,
      heavy,
      charge: 0,
      fired: false,
      yaw,
      pose: strikePose(role, combo, gift),
      dash: dash ? [hero.x, hero.z, target.x - 0.97, target.z - 0.61] : null,
    }
    emit(!role ? 'draw' : heavy ? 'heavy' : 'swing')
  }
  function impact(s) {
    if (role === 1 && (s.gift || s.heavy)) {
      shockwave()
      burst(hero.x, hero.y + 0.09, hero.z, 0xd49a67, 22)
    }
    if (s.gift) {
      flash = 0.57
      emit('power', stats.style)
      hero.stamina = 100
      morale = min(100, morale + 7)
      if (role === 2) {
        hero.hp = min(stats.life, hero.hp + 44)
        signal = 4.7
      }
      for (const f of threats)
        if (!f.down && !f.hidden && distance(f, hero) < [24, 5.35, 4.4, 5][role]) {
          if (!role) {
            for (const offset of [-0.64, 0, 0.64])
              bows.loose(hero, f, direction(hero, f), 21, true, offset)
            emit('loose')
          } else harm(f, [0, 88, 49, 59][role], true)
        }
      crowd([10, 6, 5, 5][role], 8)
      burst(hero.x, hero.y + 0.8, hero.z, stats.color, 26)
      return
    }

    const b = s.target
    crowd(stats.range * 0.91, role === 1 ? 3 : 1)
    const dmg = stats.power * (s.heavy ? 1.92 : combo === 2 ? 1.53 : 1) * (1 + s.charge * 0.85)
    if (!role && (!b || distance(hero, b) > 2.3)) {
      bows.loose(hero, b && distance(hero, b) <= stats.range && !b.down ? b : null, s.yaw, dmg)
      emit('loose')
      return
    }
    if (!b || b.down || b.hidden || distance(hero, b) > stats.range) return
    if (!role) {
      evade = 0.173
      emit('swing')
    }
    const counter = role === 2 && riposte > 0
    harm(b, dmg * (counter ? 2.62 : 1), s.heavy || counter || (role === 1 && combo === 2))
    riposte = 0
    emit('strike')
  }
  function action(k, yaw) {
    if (hero.hp <= 0) return
    if (k === 'help') {
      if (carried) {
        drop(distance(hero, safe) < 2.38)
        return
      }
      let e = reach()
      if (e && distance(e, hero) < 2.52) {
        if (attack > 0 && stroke.gift && !stroke.fired) ability = 0
        attack = evade = 0
        carried = e
        emit('carry', e.name)
        return
      }
      emit(
        'hint',
        e ? 'Move closer to ' + e.name + ' to lift them.' : 'Everyone here has reached safety.',
      )
      return
    }
    if (ended) {
      if (act === 2 && k === 'call' && !lastCall) {
        lastCall = true
        emit('unanswered')
      }
      return
    }
    if (k === 'lock') {
      lock = lock ? null : nextEnemy()
      return
    }
    if (
      (k === 'strike' || k === 'heavy' || k === 'power') &&
      (attack > 0 || evade > 0 || shaken > 0 || guard || freeze > 0)
    ) {
      if (!buffer || k !== 'strike' || buffer.k === 'strike') buffer = { k, yaw, ttl: 0.2 }
      return
    }
    if (k === 'power' && phase() !== 'truce' && ability <= 0 && !carried && evade <= 0) {
      ability = 12
      beginStroke(yaw, true)
      return
    }
    if (k === 'dodge' && hero.stamina >= 21 && evade <= 0 && !carried) {
      hero.stamina -= role === 3 ? 13 : 21
      buffer = null
      draw = 0
      if (attack > 0 && stroke.gift && !stroke.fired) ability = 0
      attack = 0
      evade = evadeSeconds
      emit('dodge')
    }
    if (k === 'call' && phase() === 'truce') {
      emit('hint', 'A truce holds until moonrise')
      return
    }
    if (k === 'call' && special <= 0 && phase() !== 'truce') {
      special = 13
      signal = 4.7
      hero.hp = min(stats.life, hero.hp + 24)
      morale = min(100, morale + 9)
      hero.stamina = 100
      for (const b of threats)
        if (!b.down && !b.hidden && distance(hero, b) < 5.5 && phase() !== 'truce') harm(b, 22)
      emit('rally')
      return
    }
    if (
      (k === 'strike' || k === 'heavy') &&
      phase() !== 'truce' &&
      !carried &&
      evade <= 0 &&
      !guard &&
      attack <= 0 &&
      hero.stamina >= (k === 'heavy' ? 22 : 15)
    ) {
      hero.stamina -= k === 'heavy' ? 22 : 15
      combo = chain > 0 ? (combo + 1) % 3 : 0
      chain = 1.46
      beginStroke(yaw, false, k === 'heavy')
    }
  }
  function drop(delivered) {
    const e = carried
    if (delivered) {
      e.hidden = true
      saved.push(e.id)
      savedActor(e.id, saved.length - 1)
      hero.hp = min(stats.life, hero.hp + 25)
      morale = min(100, morale + 10)
      emit('saved', e.name)
    } else {
      moveTo(e, hero.x + 0.48, hero.z - 0.18, hero.yaw, 3, 1.561)
      emit('hint', 'Press E beside ' + e.name + ' to lift them again.')
    }
    carried = null
  }
  function motion(dt, input, yaw) {
    let { side, forward, sprint, block } = input
    guardTime = block ? guardTime + dt : 0
    if (abs(side) > 0.18) guardSide = Math.sign(side)
    else guardSide = 0
    guard = block && !carried && evade <= 0 && attack <= 0 && hero.stamina > 1
    const speed = carried
      ? 2.73
      : stats.speed * (evade > 0 ? 8.2 : guard ? 2.14 : sprint && hero.stamina > 4 ? 7.444 : 4.572)
    if (evade > 0 && abs(side) + abs(forward) < 0.15) forward = -1
    const mag = max(1, hypot(forward, side))
    let vx = (side * cos(yaw) - forward * sin(yaw)) / mag,
      vz = (-side * sin(yaw) - forward * cos(yaw)) / mag
    let x = hero.x + dt * vx * speed,
      z = hero.z + dt * vz * speed,
      running = hypot(vx, vz) > 0.081
    if (attack > 0 && stroke.dash) {
      const [sx, sz, ex, ez] = stroke.dash
      const t = ramp(0.07, contact[role], 1 - attack / stroke.duration)
      x = mix(sx, ex, t)
      z = mix(sz, ez, t)
    }
    for (const [a, b, r] of world.solid) {
      if (abs(a - x) > r + 0.28 || abs(b - z) > r + 0.28) continue
      const d = hypot(x - a, z - b)
      if (d < r + 0.265) {
        let k = (r + 0.265) / max(0.0001, d)
        x = a + (x - a) * k
        z = b + (z - b) * k
      }
    }
    const target = attack > 0 ? stroke.target : lock
    let turn =
      target && distance(target, hero) < max(6, stats.range)
        ? direction(hero, target)
        : attack > 0
          ? stroke.yaw
          : guard
            ? yaw
            : running && evade <= 0
              ? atan2(-vx, -vz)
              : yaw
    if (attack > 0 && stroke.fired) turn = stroke.yaw
    else if (attack > 0) stroke.yaw = turn
    const arc = atan2(sin(turn - hero.yaw), cos(turn - hero.yaw))
    turn = hero.yaw + arc * (1 - Math.exp(-dt * (attack > 0 ? 32 : 19)))
    // Resolve movement in the fighter's local axes. The lock camera can
    // orbit independently, so screen-left is not always the left foot.
    const right = vx * cos(turn) - vz * sin(turn)
    const ahead = -vx * sin(turn) - vz * cos(turn)
    const gait =
      abs(right) > abs(ahead)
        ? right < 0
          ? A.strafeLeft
          : A.strafeRight
        : ahead < 0
          ? A.retreat
          : A.run
    const sideDodge = abs(right) > 0.54
    let mode = carried
      ? running
        ? A.transport
        : A.carry
      : evade > 0
        ? sideDodge
          ? right < 0
            ? A.evadeLeft
            : A.evadeRight
          : A.dodge
        : guard
          ? A.guard
          : attack > 0
            ? stroke.pose
            : shaken > 0
              ? A.recoil
              : running
                ? lock
                  ? gait
                  : A.run
                : ended || phase() === 'truce'
                  ? 0
                  : A.ready
    if (mode === A.guard) {
      if (deflect > 0) mode = deflectSide < 0 ? A.parryLeft : A.parryRight
      else if (guardSide) mode = guardSide < 0 ? A.guardLeft : A.guardRight
    } else if (mode === A.recoil) mode = recoilSide < 0 ? A.recoilLeft : A.recoilRight
    const evading = mode === A.dodge || mode === A.evadeLeft || mode === A.evadeRight
    const defending = mode === A.guard || mode === A.guardLeft || mode === A.guardRight
    const reacting = mode === A.recoilLeft || mode === A.recoilRight
    const blend = hero.previousPose
    if (mode !== hero.mode) {
      blend.mode = hero.mode
      blend.progress = hero.data[11]
      blend.duration = reacting
        ? 0.041
        : evading
          ? 0.059
          : attack > 0
            ? min(0.082, stats.rate * 0.227)
            : 0.118
      blend.age = 0
    }
    blend.age += dt
    blend.weight = 1 - ramp(0, blend.duration, blend.age)
    const prevStride = stride
    if (running)
      stride +=
        hypot(x - hero.x, z - hero.z) /
        (carried
          ? 1.66
          : gait !== A.run && (defending || lock || attack > 0)
            ? 1.43
            : sprint
              ? 3.46
              : 2.68)
    blend.stride = stride % 1
    const stepping = running && (defending || (mode >= A.opening && mode < A.run))
    if (stepping) blend.clip = gait
    blend.gait = mix(blend.gait || 0, stepping ? 0.82 : 0, 1 - Math.exp(-dt * 22))
    moveTo(hero, clamp(x, -189, 189), clamp(z, -197, 195), turn, mode)
    hero.data[11] = evading
      ? clamp(1 - evade / evadeSeconds)
      : mode === A.parryLeft || mode === A.parryRight
        ? clamp(1 - deflect / 0.314)
        : defending
          ? clamp(guardTime / 0.35)
          : reacting
            ? clamp(1 - shaken / 0.315)
            : attack > 0
              ? clamp(1 - attack / stroke.duration)
              : stride % 1
    if (attack > 0 && !stroke.fired && hero.data[11] >= contact[role]) {
      stroke.fired = true
      if (!ended && phase() !== 'truce') impact(stroke)
    }
    if (running && Math.floor(prevStride * 2) !== Math.floor(stride * 2)) {
      hero.steps++
      hero.impactWeight = evading ? 1.35 : sprint ? 1.13 : carried ? 0.87 : guard ? 0.51 : 0.72
      emit('step')
    }
    if (carried) {
      moveTo(carried, hero.x, hero.z, turn, A.lifted, 0, 0.027 + 0.019 * sin(tau * stride * 2))
      if (distance(hero, safe) < 1.92) drop(true)
    }
    if (!guard && evade <= 0 && attack <= 0)
      hero.stamina = clamp(hero.stamina + dt * (sprint && running ? -8 : 21), 0, 100)
    else if (guard) hero.stamina = max(0, hero.stamina - dt * 2.3)
  }
  function receive(e) {
    if (hero.hp <= 0 || evade > 0) return false
    const toward = Math.cos(direction(hero, e) - hero.yaw) > 0.38
    const perfect = guard && toward && guardSide === e.side && guardTime > 0 && guardTime <= 0.226
    const heavy = e.brute || (e.boss && e.hp < e.life * 0.5)
    if (guard && toward && (perfect || (!heavy && hero.stamina > 7))) {
      hero.stamina = max(0, hero.stamina - (perfect ? 0 : role === 2 ? 4 : 11))
      e.recover = 0
      e.shock = perfect ? 1.12 : 0.41
      burst(hero.x, hero.y + 1.4, hero.z, 0xffdd96, perfect ? 15 : 6)
      if (perfect) {
        e.wind = 0
        parries++
        deflect = 0.314
        deflectSide = e.side
        morale = min(100, morale + 4)
        hero.stamina = min(100, hero.stamina + 26)
        harm(e, role === 2 ? 78 : 66, true)
        e.shock = 1.12
        riposte = 0.88
        punch(e.side, 1, true)
        emit('parry')
      } else {
        punch(e.side, 0.24)
        emit('block')
      }
      return false
    }
    if (guard && heavy) {
      hero.stamina = 0
      emit('hint', 'Guard broken')
    }
    hero.hp = max(0, hero.hp - (e.boss ? 38 : e.brute ? 32 : e.archer ? 24 : 26))
    morale = clamp(morale - 4, 10, 100)
    const armored = role === 1 && attack > 0 && (stroke.heavy || stroke.gift)
    if (!armored) {
      if (attack > 0 && stroke.gift && !stroke.fired) ability = 0
      attack = 0
      recoilSide = e.side
      shaken = 0.315
      draw = 0
    }
    punch(e.side, 0.79)
    hurtYaw = atan2(hero.x - e.x, hero.z - e.z)
    emit('hurt', hero.hp)
    if (hero.hp === 0 && carried) drop(false)
    return true
  }
  function keepClear(e) {
    let x = e.x,
      z = e.z
    for (let loop = 0; loop < 2; loop++) {
      for (const p of threats) {
        if (p === e || p.down || p.hidden || abs(p.x - x) > 1.02 || abs(p.z - z) > 1.02) continue
        const d = hypot(x - p.x, z - p.z)
        if (d < 0.924) {
          const f = ((0.924 - d) * 0.55) / max(d, 0.001)
          x += (x - p.x) * f
          z += (z - p.z) * f
        }
      }
      for (const [a, b, r] of world.solid) {
        if (abs(x - a) > r + 0.31 || abs(z - b) > r + 0.31) continue
        const dx = x - a,
          dz = z - b,
          d = hypot(dx, dz)
        if (d < r + 0.27) {
          const k = (r + 0.271) / max(0.0001, d),
            slide = (e.id % 2 ? 1 : -1) * min(0.06, (r + 0.27 - d) * 1.6)
          x = a + (dx + dz * slide) * k
          z = b + (dz - dx * slide) * k
        }
      }
    }
    if (e.x !== x || e.z !== z) {
      e.data[0] = e.x = x
      e.data[2] = e.z = z
      e.data[1] = e.y = ground(x, z)
    }
  }
  function deploy(e) {
    // Approach from the far side of the front. Prefer a clear lane to the player.
    let best = Infinity
    for (let j = 0; j < 17; j++) {
      const angle = ((e.id % 3) - 1) * 0.519 + Math.ceil(j / 2) * (j % 2 ? 1 : -1) * 0.189
      const x = hero.x + sin(angle) * 27.8,
        z = hero.z - cos(angle) * 27.8
      if (abs(x) > 193 || abs(z) > 204) continue
      let cost = 0
      for (const [a, b, r] of world.solid) {
        if (abs(a - hero.x) > 31 || abs(b - hero.z) > 31) continue
        const u = clamp(((a - hero.x) * (x - hero.x) + (b - hero.z) * (z - hero.z)) / 27.8 ** 2)
        if (hypot(mix(hero.x, x, u) - a, mix(hero.z, z, u) - b) < r + 0.71) cost += u > 0.91 ? 10 : 1
      }
      if (cost < best) {
        best = cost
        moveTo(e, x, z, direction({ x, z }, hero), 1)
      }
      if (!best) break
    }
    if (!Number.isFinite(best)) moveTo(e, hero.x - Math.sign(hero.x) * 27, hero.z, 0, 1)
    e.hidden = false
    if (e.boss) emit('hint', e.name + ' · Kuru captain')
  }
  function fight(dt, t) {
    const truce = phase() === 'truce'
    let tokens = 0
    for (const e of threats) if (!e.down && !e.hidden && e.wind > 0) tokens++
    for (let e of threats) {
      e.beforeX = e.x
      e.beforeZ = e.z
      if (e.down) {
        if (!e.hidden) {
          e.fall = min(1, (e.fall || 0) + dt * 2.25)
          moveTo(e, e.x, e.z, e.yaw, 0, ramp(0, 1, e.fall) * 1.571)
        }
        continue
      }
      if (e.hidden) {
        if (truce || t < e.start || e.id > won + 3 || (act === 1 && truceStart === null && e.id >= 3))
          continue
        deploy(e)
      }
      e.delay -= dt
      e.shock -= dt
      if (truce) {
        e.recover = 0
        e.wind = 0
        moveTo(e, e.x, e.z, e.yaw, 0, sleepWeight() * 1.54)
        continue
      }
      if (t < e.start) continue
      const d = distance(e, hero),
        az = direction(e, hero)
      if (e.shock > 0) {
        moveTo(e, e.x + dt * sin(az) * 1.33, e.z + dt * cos(az) * 1.33, az, A.recoil)
        e.data[11] = 1 - clamp(e.shock / 0.51)
        continue
      }
      const beat = e.archer
        ? contact[0]
        : e.brute
          ? contact[1]
          : e.kind === 'lancer'
            ? contact[2]
            : enemyContact
      if (e.recover > 0) {
        e.recover = max(0, e.recover - dt)
        moveTo(
          e,
          e.x,
          e.z,
          az,
          e.archer
            ? A.opening
            : e.brute
              ? A.opening + 1
              : e.kind === 'lancer'
                ? A.opening + 2
                : e.side === 1
                  ? A.right
                  : A.left,
        )
        e.data[11] = mix(1, beat, e.recover / 0.358)
        continue
      }
      if (e.wind > 0) {
        e.wind -= dt
        moveTo(
          e,
          e.x,
          e.z,
          az,
          e.archer
            ? A.opening
            : e.brute
              ? A.opening + 1
              : e.kind === 'lancer'
                ? A.opening + 2
                : e.side === 1
                  ? A.right
                  : A.left,
        )
        e.data[11] = beat * clamp(1 - e.wind / e.windTime)
        if (e.wind <= 0) {
          e.recover = 0.358
          e.delay = e.archer ? 1.92 : e.boss ? 0.55 : 0.83
          if (e.archer && d < e.reach + 2) {
            bows.loose(e, hero, az, 1)
            emit('loose', e)
          } else if (!e.archer && d < e.reach) receive(e)
        }
      } else {
        const challenge = tokens < 2 && e.delay <= 0
        const stop = challenge ? e.reach - 0.32 : e.archer ? 11 : 3.1 + 0.47 * (e.id % 3)
        if (d > stop + 0.12 || (d < stop - 0.4 && !challenge)) {
          const lateral = challenge ? 0 : 0.39 * sin(t * 1.64 + e.id * 4.2)
          const x = hero.x + sin(az + lateral) * stop,
            z = hero.z + cos(az + lateral) * stop
          walk(e, x, z, d > 5.1 ? 5.41 + 0.13 * (e.id % 5) : 3.41, dt, 0.025)
          if (d < 4.9) e.data[3] = e.yaw = az
        } else {
          moveTo(e, e.x, e.z, az, A.guard)
          e.data[11] = 1
          if (challenge) {
            tokens++
            e.wind = e.windTime = e.brute
              ? 0.841
              : e.boss && e.hp < e.life * 0.5
                ? 0.55
                : e.archer
                  ? 0.93
                  : 0.795
            e.side = (e.id + e.cycle++) % 2 ? 1 : -1
            emit('wind', e)
          }
        }
      }
    }
    for (const e of threats)
      if (!e.down && !e.hidden) {
        keepClear(e)
        e.vx = clamp((e.x - e.beforeX) / dt, -5.7, 5.7)
        e.vz = clamp((e.z - e.beforeZ) / dt, -5.7, 5.7)
      }
    for (let i = 0; i < supports.length; i++) {
      const f = supports[i]
      if (act === 0 && t < 4.14) continue
      // One companion holds the nearest approach. The others pick different
      // flanks, and move between the litter and its pursuers during a rescue.
      let b = null,
        score = Infinity
      for (const e of threats) {
        if (e.down || e.hidden) continue
        const reach = distance(e, hero)
        if (reach > (signal > 0 ? 18 : carried ? 12 : i === 0 ? 6.4 : 4.75)) continue
        const cost = reach + 0.32 * distance(f, e) + (i && supports[i - 1].mark === e ? 4 : 0)
        if (cost < score) {
          b = e
          score = cost
        }
      }
      f.mark = b
      if (b && !truce) {
        const line = direction(hero, b)
        const aimX = b.x + 0.97 * sin(line) + 0.61 * (i - 1) * cos(line),
          aimZ = b.z + 0.97 * cos(line) - 0.61 * (i - 1) * sin(line)
        if (walk(f, aimX, aimZ, carried ? 6.3 : 5.42, dt, 0.19) < 0.67) {
          moveTo(f, f.x, f.z, direction(f, b), 5)
          f.data[11] = (t * 1.93 + i * 0.33) % 1
          if (f.delay <= 0 && f.data[11] >= enemyContact && f.data[11] < enemyContact + 0.216) {
            if (signal > 0 || carried || i === 0)
              harm(b, signal > 0 ? 5 + morale * 0.091 : carried ? 9 : 3)
            else {
              burst(b.x, b.y + 1.11, b.z, 0xffbc6b, 3)
              b.hp = max(1, b.hp - 1.65)
            }
            if (carried && !b.boss && distance(hero, b) < 3.66) b.shock = max(b.shock, 0.423)
            f.delay = carried ? 1.18 : 2.12
          }
        }
      } else walk(f, hero.x - 2.66 + i * 1.04, hero.z + 1.57 + sin(i), 3.96, dt, 1.11)
      f.delay -= dt
    }
  }
  function front(t) {
    const truce = phase() === 'truce'
    world.advance = max(0, t - (act === 0 ? 4.15 : 0))
    world.pressure = mix(world.pressure || 0, (morale - 50) / 50, 1 - Math.exp(-frontDt * 1.32))
    for (const f of fighters) {
      const { a, b, x, z, phase: p } = f
      if (ended && !f.done) {
        a.hidden = b.hidden = true
        continue
      }
      if (f.done && t > f.end + 1.62) {
        const other = f.first ? a : b
        if (!truce && abs(other.z - hero.z) < 46) {
          const side = f.first ? -1 : 1
          const shift = world.pressure * 3.54 + sin(0.31 * t + z * 0.12) * 1.34
          walk(other, x + shift + side * 1.42, z + sin(p + 0.44 * t) * 1.41, 1.69, frontDt, 0.33)
        }
        continue
      }
      if (truce) {
        for (const e of [a, b])
          if (!f.done) moveTo(e, e.x, e.z, e.yaw, 0, e.data[5] < 0.64 ? sleepWeight() * 1.55 : 0)
        continue
      }
      if (t >= f.end) {
        if (!f.done && morale > 68 && f.phase > 4.1) f.first = true
        const loser = f.first ? b : a,
          other = f.first ? a : b
        if (!f.done) {
          f.done = true
          losses[f.first ? 'theirs' : 'yours']++
          burst(loser.x, loser.y + 0.66, loser.z, 0xe6b473, 3)
        }
        moveTo(
          loser,
          loser.x,
          loser.z,
          loser.yaw,
          0,
          (f.first ? -1 : 1) * 1.571 * ramp(f.end, f.end + 0.637, t),
        )
        moveTo(other, other.x, other.z, other.yaw, 0)
        continue
      }
      if (t < f.start) {
        moveTo(a, a.x, a.z, -PI / 2)
        moveTo(b, b.x, b.z, PI / 2)
        continue
      }
      for (let s = -1; s <= 1; s += 2) {
        const e = s === -1 ? a : b
        const drift = 0.44 * sin(t * 1.79 + p),
          target = x + 0.619 * s + drift + world.pressure * 1.74
        if (abs(e.x - target) > 0.724) {
          walk(e, target, z, f.speed, frontDt)
        } else {
          let beat = (t * 1.26 + p + (s < 0 ? 0.51 : 0)) % 1
          moveTo(
            e,
            target + s * 0.156 * cos(beat * tau),
            z + 0.197 * sin(t + p * s),
            (s * PI) / 2,
            beat < 0.62 ? (p > 3 ? 5 : 6) : 7,
          )
          e.data[11] = beat < 0.62 ? beat / 0.62 : 1
        }
      }
    }
  }
  let frontDt = 0,
    hurtYaw = 0
  function update(dt, input, yaw, fly) {
    kick = max(0, kick - dt * 5.6)
    if (hero.hp <= 0) {
      death += dt
      moveTo(hero, hero.x, hero.z, hero.yaw, 0, ramp(0, 0.81, death) * 1.571)
      return
    }
    if (fade > 0) {
      fade = max(0, fade - dt)
      dt *= 0.24 + 0.76 * ramp(0.0, 0.96, Math.abs(1.25 - fade))
    }
    if (buffer && (buffer.ttl -= dt) <= 0) buffer = null
    if (freeze > 0) {
      freeze -= dt
      return
    }
    if (slow > 0) {
      slow -= dt
      dt *= 0.46
    }
    elapsed += dt
    if (
      act === 1 &&
      !ended &&
      truceStart === null &&
      won >= 3 &&
      threats.slice(0, 3).every((e) => e.down) &&
      attack <= 0 &&
      freeze <= 0
    ) {
      truceStart = elapsed
      buffer = null
      lock = null
      // Already flying arrows land harmlessly while search parties cross.
    }
    skyClock()
    riposte -= dt
    if (
      attack > 0 &&
      !role &&
      !stroke.gift &&
      !stroke.fired &&
      input.aim &&
      attack < stroke.duration * 0.68 &&
      draw < 0.91
    ) {
      draw += dt
      attack = Math.max(attack, stroke.duration * 0.548 + dt)
      stroke.charge = Math.min(1, draw / 0.91)
    } else draw = 0
    ability -= dt
    flash -= dt
    attack = max(0, attack - dt)
    if (phase() === 'truce') attack = 0
    evade -= dt
    chain -= dt
    signal -= dt
    shaken -= dt
    deflect -= dt
    special -= dt
    if (buffer && attack <= 0 && evade <= 0 && shaken <= 0 && !input.block) {
      const pending = buffer
      buffer = null
      guard = false
      action(pending.k, pending.yaw)
    }
    if (!fly) witness()
    if (!fly) motion(dt, input, yaw)
    else moveTo(hero, hero.x, hero.z, hero.yaw)
    if (!ended) {
      let t = combatTime()
      // Integrate at presentation rate. Do not step the adjacent line at 29 Hz.
      frontDt = dt
      front(t)
      if (!fly) fight(dt, t)
      bows.advance(dt, phase() !== 'truce' && hero.hp > 0)
      if (
        hero.hp > 0 &&
        won >= c.goal &&
        rescueCount() >= c.rescues &&
        (act !== 1 || phase() === 'moon')
      ) {
        ended = true
        if (act === 2) fade = 2.5
        for (const e of threats) if (!e.down) e.hidden = true
        for (const f of fighters) for (const e of [f.a, f.b]) if (!e.tilt) e.hidden = true
        for (const e of supports) e.hidden = true
        for (const e of mourners) e.hidden = false
        if (act === 2) {
          const copy = world.marks.find((m) => m.id === [47, 46, 45, 51][role])
          if (copy) copy.entity.hidden = true
        }
        world.settled = true
        record.done[act] = true
        emit('clear', act)
      }
    }
    for (let i = world.arcs.length - 1; i >= 0; i--)
      if ((world.arcs[i].age += dt) > 0.82) world.arcs.splice(i, 1)
    for (let j = effects.length - 1; j >= 0; j--) {
      const e = effects[j]
      e.life -= dt
      e.vy -= dt * 6.12
      e.x += e.vx * dt
      e.y += e.vy * dt
      e.z += e.vz * dt
      if (e.life <= 0) effects.splice(j, 1)
    }
  }
  return {
    hero,
    c,
    stats,
    world,
    safe,
    record,
    action,
    update,
    losses,
    phase,
    effects,
    reach,
    threats,
    nextEnemy,
    rescueCount,
    get hurtYaw() {
      return hurtYaw
    },
    get kick() {
      return kick
    },
    get kickSide() {
      return kickSide
    },
    get death() {
      return death
    },
    get draw() {
      return draw
    },
    get won() {
      return won
    },
    get power() {
      return max(0, ability)
    },
    get flash() {
      return max(0, flash)
    },
    get morale() {
      return morale
    },
    get lock() {
      return lock
    },
    get swept() {
      return swept
    },
    get parries() {
      return parries
    },
    get carried() {
      return carried
    },
    get guard() {
      return guard
    },
    get special() {
      return max(0, special)
    },
    get damage() {
      return max(0, shaken)
    },
    get remainingRest() {
      return phase() === 'truce' ? respite - nightRest() : 0
    },
    get transition() {
      return fade
    },
    get lastCall() {
      return lastCall
    },
    get finished() {
      return ended
    },
    get age() {
      return elapsed
    },
    serialize() {
      return {
        act,
        x: hero.x,
        z: hero.z,
        hp: hero.hp,
        elapsed,
        won,
        morale,
        parries,
        swept,
        ability,
        special,
        finished: ended,
        truceStart,
        lastCall,
        vignettes,
        down: [...fallenIds],
        rivals: threats.map((e) => [e.x, e.z, e.hp, e.hidden, e.yaw]),
      }
    },
  }
}
