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
    gift: 'A long reach. Skyfire leaps between nearby foes.',
    color: 0x225e85,
    accent: '#87c9e9',
    power: 31,
    life: 104,
    speed: 1.04,
    range: 10,
    rate: 0.48,
    body: 1.026,
  },
  {
    name: 'Bhima',
    style: 'Earthshaker',
    gift: 'Great strength. Earthshaker breaks a crowd around you.',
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
    gift: 'A steadfast guard. Sanctuary restores your strength and heartens the line.',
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
    gift: 'Fast combinations. Sunburst surges through the press.',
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
  let morale = restored?.morale ?? 54,
    guardTime = 0,
    ability = restored?.ability ?? 0,
    flash = 0,
    lock = null,
    parries = restored?.parries || 0,
    guardSide = 0,
    swept = restored?.swept || 0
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
    tide = [],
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
  const hero = actor(restored?.x ?? 0.03, restored?.z ?? 8.31, stats.color, 'hero' + role, stats.body)
  world.player = hero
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
      const start = 0.55 + rand() * 4.189 + row * 0.489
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
    )
      tide.push([e, e.x, e.z, rand() * 4])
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
      boss ? 'prince' : 'guard',
      boss ? 1.133 : 1.028,
      !ended && i < 2,
    )
    e.life = e.hp = boss ? 192 : 76
    e.boss = boss
    e.id = i
    e.start = i < 2 ? i * 1.68 : 0.56 + Math.floor(i / 3) * 6.9 + (i % 3) * 1.57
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
  function phase() {
    if (ended) return 'peace'
    if (act === 1 && elapsed > 11 && elapsed < 31) return 'truce'
    if (act === 1 && elapsed >= 31) return 'moon'
    return 'battle'
  }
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
  function trail(b, color) {
    for (let i = 0; i < 26; i++) {
      const u = i / 26
      effects.push({
        x: mix(hero.x, b.x, u),
        y: mix(hero.y + 1.29, b.y + 1.31, u) + 0.32 * sin(PI * u),
        z: mix(hero.z, b.z, u),
        vx: 0,
        vy: 0.19 + rand() * 0.3,
        vz: 0,
        color,
        size: 0.044 + 0.041 * u,
        life: 0.097 + 0.168 * u,
      })
    }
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
    fallenIds.add(b.id)
    won++
    if (lock === b) lock = null
    morale = min(100, morale + 4)
    losses.theirs++
    emit('repel', won)
    burst(b.x, b.y + 0.45, b.z, 0xe0aa61)
  }
  function harm(b, dmg) {
    if (!b || b.down || b.hidden) return
    b.hp -= dmg * (0.9 + 0.002 * morale)
    if (!b.boss || !b.wind) {
      b.shock = 0.25
      b.recover = 0
      b.wind = 0
      b.delay = 0.57
    }
    burst(b.x, b.y + 1.37, b.z, 0xffdb8b, 8)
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
      f.end = act === 1 ? elapsed - clamp(elapsed - 11, 0, 20) : elapsed
      burst(f.b.x, f.b.y + 1, f.b.z, 0xffb858)
      f.done = true
      losses.theirs++
      swept++
      morale = min(100, morale + 0.57)
      if (++hit >= maxHit) break
    }
  }
  function beginStroke(yaw, gift = false) {
    const target = lock || nextEnemy()
    const duration = gift ? [0.676, 0.763, 0.655, 0.528][role] : stats.rate * (combo === 2 ? 1.13 : 1)
    const dash = gift && role === 3 && target && distance(hero, target) < 8
    attack = duration
    stroke = {
      target,
      duration,
      gift,
      fired: false,
      yaw,
      pose: strikePose(role, combo, gift),
      dash: dash ? [hero.x, hero.z, target.x - 0.97, target.z - 0.61] : null,
    }
    emit('swing')
  }
  function impact(s) {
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
        if (!f.down && !f.hidden && distance(f, hero) < [13, 5.35, 4.4, 5][role]) {
          if (!role) trail(f, 0x92dcff)
          harm(f, [46, 78, 38, 57][role])
        }
      crowd([10, 6, 5, 5][role], 8)
      burst(hero.x, hero.y + 0.8, hero.z, stats.color, 26)
      return
    }

    const b = s.target
    crowd(stats.range * 0.91, role === 1 ? 3 : 1)
    if (!b || b.down || b.hidden || distance(hero, b) > stats.range) return
    if (!role) trail(b, 0xffdc8b)
    harm(b, stats.power * (combo === 2 ? 1.53 : 1))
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
    if (ended) return
    if (k === 'lock') {
      lock = lock ? null : nextEnemy()
      return
    }
    if (k === 'power' && phase() !== 'truce' && ability <= 0 && !carried && evade <= 0) {
      ability = 8.9
      beginStroke(yaw, true)
      return
    }
    if (k === 'dodge' && hero.stamina >= 21 && evade <= 0 && !carried) {
      hero.stamina -= 21
      if (attack > 0 && stroke.gift && !stroke.fired) ability = 0
      attack = 0
      evade = evadeSeconds
      emit('dodge')
    }
    if (k === 'call' && special <= 0) {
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
      k === 'strike' &&
      phase() !== 'truce' &&
      !carried &&
      evade <= 0 &&
      !guard &&
      attack <= 0 &&
      hero.stamina >= 12
    ) {
      hero.stamina -= 12
      combo = chain > 0 ? (combo + 1) % 3 : 0
      chain = 1.46
      beginStroke(yaw)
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
    const target = attack > 0 ? stroke.target : guard || lock ? lock || nextEnemy() : null
    let turn =
      target && distance(target, hero) < max(6, stats.range)
        ? direction(hero, target)
        : attack > 0
          ? stroke.yaw
          : running && evade <= 0
            ? atan2(-vx, -vz)
            : yaw
    if (attack > 0 && stroke.fired) turn = stroke.yaw
    else if (attack > 0) stroke.yaw = turn
    const arc = atan2(sin(turn - hero.yaw), cos(turn - hero.yaw))
    turn = hero.yaw + arc * (1 - Math.exp(-dt * (attack > 0 ? 32 : 19)))
    let mode = carried
      ? running
        ? A.transport
        : A.carry
      : evade > 0
        ? A.dodge
        : guard
          ? A.guard
          : attack > 0
            ? stroke.pose
            : shaken > 0
              ? A.recoil
              : running
                ? A.run
                : ended || phase() === 'truce'
                  ? 0
                  : A.ready
    const blend = hero.previousPose
    if (mode !== hero.mode) {
      blend.mode = hero.mode
      blend.progress = hero.data[11]
      blend.duration =
        mode === A.recoil
          ? 0.041
          : mode === A.dodge
            ? 0.059
            : attack > 0
              ? min(0.082, stats.rate * 0.227)
              : 0.118
      blend.age = 0
    }
    blend.age += dt
    blend.weight = 1 - ramp(0, blend.duration, blend.age)
    const prevStride = stride
    if (running) stride += hypot(x - hero.x, z - hero.z) / (carried ? 1.66 : sprint ? 3.46 : 2.68)
    blend.stride = stride % 1
    const stepping = running && (mode === A.guard || (mode >= A.opening && mode < A.run))
    blend.gait = mix(blend.gait || 0, stepping ? 0.82 : 0, 1 - Math.exp(-dt * 22))
    moveTo(hero, clamp(x, -189, 189), clamp(z, -197, 195), turn, mode)
    hero.data[11] =
      mode === A.dodge
        ? clamp(1 - evade / evadeSeconds)
        : mode === A.guard
          ? clamp(guardTime / 0.35)
          : mode === A.recoil
            ? clamp(1 - shaken / 0.425)
            : attack > 0
              ? clamp(1 - attack / stroke.duration)
              : stride % 1
    if (attack > 0 && !stroke.fired && hero.data[11] >= contact[role]) {
      stroke.fired = true
      if (!ended && phase() !== 'truce') impact(stroke)
    }
    if (running && Math.floor(prevStride * 2) !== Math.floor(stride * 2)) emit('step')
    if (carried) {
      moveTo(carried, hero.x, hero.z, turn + PI / 2, 0, 1.571, 1.296)
      if (distance(hero, safe) < 1.92) drop(true)
    }
    if (!guard && evade <= 0 && attack <= 0)
      hero.stamina = clamp(hero.stamina + dt * (sprint && running ? -8 : 21), 0, 100)
    else if (guard) hero.stamina = max(0, hero.stamina - dt * 2.3)
  }
  function fight(dt, t) {
    const truce = phase() === 'truce'
    for (let e of threats) {
      if (e.down) {
        if (!e.hidden) {
          e.fall = min(1, (e.fall || 0) + dt * 2.25)
          moveTo(e, e.x, e.z, e.yaw, 0, ramp(0, 1, e.fall) * 1.571)
        }
        continue
      }
      if (e.hidden) {
        if (truce || t < e.start || e.id > won + 3) continue
        const side = e.id % 3 === 1 ? -1 : 1
        moveTo(
          e,
          clamp(hero.x + side * (5.93 + 2.24 * sin(e.id * 5)), -180, 180),
          clamp(hero.z - 6.28 + 3.76 * cos(e.id * 3.89), -180, 180),
          PI,
          1,
        )
        e.hidden = false
        if (e.boss) emit('hint', 'The Kuru captain approaches')
      }
      e.delay -= dt
      e.shock -= dt
      if (truce) {
        e.recover = 0
        e.wind = 0
        moveTo(e, e.x, e.z, e.yaw, 0, ramp(11, 14, elapsed) * (1 - ramp(28, 31, elapsed)) * 1.54)
        continue
      }
      if (t < e.start) continue
      const d = distance(e, hero),
        az = direction(e, hero)
      if (e.shock > 0) {
        moveTo(e, e.x + dt * sin(az) * 1.33, e.z + dt * cos(az) * 1.33, az, A.recoil)
        e.data[11] = 1 - clamp(e.shock / 0.255)
        continue
      }
      if (e.recover > 0) {
        e.recover = max(0, e.recover - dt)
        moveTo(e, e.x, e.z, az, e.side === 1 ? A.right : A.left)
        e.data[11] = mix(1, enemyContact, e.recover / 0.358)
        continue
      }
      if (e.wind > 0) {
        e.wind -= dt
        moveTo(e, e.x, e.z, az, e.side === 1 ? A.right : A.left)
        e.data[11] = enemyContact * clamp(1 - e.wind / 0.795)
        if (e.wind <= 0) {
          e.recover = 0.358
          e.delay = 1.45
          if (d < 1.976 && evade <= 0) {
            if (guard) {
              let perfect = guardTime < 0.32 && (guardSide === e.side || guardSide === 0)
              hero.stamina = max(0, hero.stamina - (perfect ? 0 : role === 2 ? 3 : 9))
              e.recover = 0
              e.shock = perfect ? 1.12 : 0.46
              burst(hero.x, hero.y + 1.4, hero.z, 0xffdd96, perfect ? 15 : 6)
              if (perfect) {
                e.wind = 0
                parries++
                morale = min(100, morale + 4)
                harm(e, 22)
                e.shock = 1.12
                emit('parry')
              } else emit('block')
            } else {
              hero.hp = max(0, hero.hp - (e.boss ? 18 : 11))
              morale = clamp(morale - 4, 10, 100)
              shaken = 0.425
              emit('hurt', hero.hp)
              if (hero.hp === 0) {
                if (carried) drop(false)
                moveTo(hero, hero.x, hero.z, hero.yaw, 0, 1.55)
                return
              }
            }
          }
        }
      } else if (d > 1.36) {
        walk(
          e,
          hero.x + 0.37 * sin(e.id * 3),
          hero.z + 0.23 * cos(e.id),
          2.11 + 0.254 * (e.id % 5),
          dt,
          0.99,
        )
      } else {
        moveTo(e, e.x, e.z, az, A.guard)
        e.data[11] = 1
        if (e.delay <= 0) {
          e.wind = 0.795
          e.side = e.cycle++ % 2 ? 1 : -1
        }
      }
    }
    for (let i = 0; i < supports.length; i++) {
      const f = supports[i],
        b = nextEnemy()
      if (signal > 0 && b && !truce) {
        if (walk(f, b.x - 0.48, b.z + 0.66 * (i - 1), 5.42, dt, 0.78) < 1.1) {
          moveTo(f, f.x, f.z, direction(f, b), 5)
          f.data[11] = (t * 1.93 + i * 0.33) % 1
          if (f.delay <= 0 && f.data[11] >= enemyContact && f.data[11] < enemyContact + 0.216) {
            harm(b, 5 + morale * 0.091)
            f.delay = 1.98
          }
        }
      } else walk(f, hero.x - 2.66 + i * 1.04, hero.z + 1.57 + sin(i), 3.96, dt, 1.11)
      f.delay -= dt
    }
  }
  function front(t) {
    const truce = phase() === 'truce'
    if (tide.length && t > 11.1 && t < 12) tide.length = 0
    for (let [e, x, z, o] of tide) {
      const a = t - o,
        sign = Math.sign(x),
        d = clamp(a, 0, 7)
      if (a >= 0 && (a <= 7 || e.mode === 1 || e.x === x))
        moveTo(e, x - sign * d * 1.23, z, e.yaw, a < 7 ? 1 : 0)
    }
    for (const f of fighters) {
      const { a, b, x, z, phase: p } = f
      if (ended && !f.done) {
        a.hidden = b.hidden = true
        continue
      }
      if (f.done && t > f.end + 1.62) continue
      if (truce) {
        for (const e of [a, b])
          if (!f.done)
            moveTo(e, e.x, e.z, e.yaw, 0, ramp(11, 13, elapsed) * (1 - ramp(27, 31, elapsed)) * 1.54)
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
      for (const [e, s] of [
        [a, -1],
        [b, 1],
      ]) {
        const drift = 0.44 * sin(t * 1.79 + p),
          target = x + 0.619 * s + drift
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
  let frontDt = 0
  function update(dt, input, yaw, fly) {
    if (hero.hp <= 0) return
    elapsed += dt
    ability -= dt
    flash -= dt
    attack = max(0, attack - dt)
    if (phase() === 'truce') attack = 0
    evade -= dt
    chain -= dt
    signal -= dt
    shaken -= dt
    special -= dt
    if (!fly) motion(dt, input, yaw)
    else moveTo(hero, hero.x, hero.z, hero.yaw)
    if (!ended) {
      let t = act === 1 ? elapsed - clamp(elapsed - 11, 0, 20) : elapsed
      frontDt += dt
      if (frontDt >= 1 / 29) {
        front(t)
        frontDt = 0
      }
      if (!fly) fight(dt, t)
      if (hero.hp > 0 && won >= c.goal && rescueCount() >= c.rescues && (act !== 1 || elapsed > 32.2)) {
        ended = true
        for (const e of threats) if (!e.down) e.hidden = true
        for (const f of fighters) for (const e of [f.a, f.b]) if (!e.tilt) e.hidden = true
        for (const e of supports) e.hidden = true
        for (const e of mourners) e.hidden = false
        if (act === 2) {
          const copy = world.marks.find((m) => m.id === [47, 46, 45, 51][role])
          if (copy) copy.entity.hidden = true
        }
        for (const [e] of tide) {
          e.data[7] = 0
        }
        record.done[act] = true
        emit('clear', act)
      }
    }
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
        down: [...fallenIds],
        rivals: threats.map((e) => [e.x, e.z, e.hp, e.hidden, e.yaw]),
      }
    },
  }
}
