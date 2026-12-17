import { PI, abs, min, max, sin, cos, rng, rgb, ground, tau, hypot, white, brass } from './base.js'
export const chapters = ['The first morning', 'The fourteenth night', 'The field of mourning']
export const eras = ['Day one', 'Night fourteen', 'After the war']
export const flags = [
  'Panchala',
  'Matsya',
  'Chedi',
  'The Pandava centre',
  'Kekaya',
  'Kashi',
  'The Yadavas',
  'The Sindhu host',
  'Sauvira',
  'Madra',
  'Avanti',
  'Gandhara',
  'The Kuru centre',
  'Pragjyotisha',
  'Kamboja',
  'Anga',
  'Kosala',
  'The Trigartas',
]
const colors = [
  0xcd4420, 0xba7720, 0x8b3221, 0xda4c17, 0xb62b26, 0xe69332, 0xb64526, 0x384263, 0x226469, 0x324c67,
  0x2d6b6e, 0x4b3955, 0x234965, 0x356b68, 0x70415a, 0x985338, 0x295672, 0x4b5955,
]
export const names = [
  'The water carrier',
  'The drummer',
  'Krishna and Arjuna',
  'Gandhari',
  'Bhima',
  'Bhishma',
  'Yuyutsu',
  'Yudhishthira',
  'Dhrishtadyumna',
  'Draupadi',
  'Kunti',
  'The Pandava camp',
]
export const lossLabels = [
  'Standing',
  'Sleeping',
  'Wounded',
  'Fallen',
  'Covered',
  'Carried away',
  'Dispersed',
  'Unknown',
]
export const units = ['guard', 'prince', 'elder', 'woman', 'carrier', 'drummer']
export function field(act, veil = false) {
  const entries = [],
    divisions = [],
    marks = [],
    solid = []
  const r = rng(2311),
    decoration = rng(1992 + act),
    life = rng(789)
  function put(kind, x, z, yaw = 0, scale = 1, color = white, tilt = 0, mode = 0, emblem = 0, raise = 0) {
    const model = tilt && (kind === 'elephant' || kind === 'horse') ? 'rest-' + kind : kind
    if (model !== kind || kind === 'ruin') tilt = 0
    const y = ground(x, z) + raise
    const e = {
      kind,
      model,
      x,
      y,
      z,
      yaw,
      scale,
      color,
      tilt,
      mode,
      emblem,
      seed: decoration(),
      data: [x, y, z, yaw, scale, decoration(), tilt, mode, ...rgb(color), emblem],
    }
    entries.push(e)
    if (['wagon', 'ruin', 'elephant', 'tree', 'horse'].includes(kind) && !tilt && model === kind)
      solid.push([
        x,
        z,
        scale * { wagon: 1.09, ruin: 0.96, tree: 0.63, elephant: 1.35, horse: 0.64 }[kind],
      ])
    return e
  }
  const named = (i, e, h = 1.47) => {
    marks.push({ name: names[i], x: e.x, y: e.y + h, z: e.z, id: i, entity: e })
    return e
  }
  const banner = (x, z, c, scale, fallen, id, raise = 0) =>
    put('standard', x, z, 0.182 + r() * 0.46, scale, c, fallen ? 1.504 : 0, 0, id, raise)
  // One persistent origin for every represented person. Each fate is a single exclusive state.
  for (let a = 0; a < 18; a++) {
    const side = +(a >= 7),
      i = a - (side ? 12 : 3),
      sign = side ? 1 : -1,
      z0 = i * (side ? 26 : 33) + 1.3 * sin(i * 4.5),
      // The centre of the Vajra leads. The facing line curves forward on
      // both flanks. These are staged interpretations, not measured layouts.
      x0 = sign * (side ? 36.8 - 0.716 * i * i : 17.8 + 12.2 * abs(i)),
      c = colors[a]
    let d = {
      side,
      name: flags[a],
      formation: side ? 'Sarvatobhadra' : 'Vajra',
      x: x0,
      z: z0,
      color: c,
      counts: Array(8).fill(0),
      animals: [0, 0, 0],
      vehicles: [0, 0, 0],
    }
    divisions.push(d)
    let broken = r() < 0.76
    let flag = banner(x0 - sign * 2, z0, c, 1.32, act === 2 ? broken : act === 1 && a % 4 === 0, a)
    marks.push({
      name: d.name,
      x: flag.x,
      y: flag.y + (flag.tilt ? 0.49 : 4.7),
      z: flag.z,
      id: 18 + a,
      entity: flag,
    })
    for (let l = 0; l < 5; l++) {
      const bx = x0 + sign * (l * 19 + 10),
        bz = z0 - 12 + 6 * l
      const fall = r()
      banner(bx, bz, c, 0.84 + r() * 0.32, act && fall < (act === 2 ? 0.867 : 0.477), a)
    }
    for (let f = 0; f < 33; f++)
      for (let j = 0; j < 16; j++) {
        const band = Math.floor(f / 6),
          column = Math.floor(j / 4),
          line = (j - 7.5) * 1.306,
          depth = 2.463 * f + band * 2.07,
          taper = side ? 0.966 : 0.61 + 0.49 * min(1, f / 11),
          offset = side
            ? -0.0265 * i * line - 0.016 * line * line
            : 0.64 * abs(line) * (1 - min(f / 23, 1)) + 0.27 * Math.sign(i) * line,
          x =
            x0 +
            sign * (1.66 + depth + offset + 0.78 * r() + 1.04 * sin(column * 9.32 + band * 7 + a * 1.27)),
          z =
            z0 +
            taper * line +
            (column - 1.5) * 0.68 +
            0.51 * r() +
            1.6 * sin(a + 0.18 * f) +
            0.011 * i * depth
        const s = 0.897 + 0.164 * r(),
          rot = sign * PI * 0.5 + (r() - 0.5) * 0.51,
          shade = r(),
          dyed = shade < 0.58 ? c : shade < 0.789 ? 0xe0c393 : shade < 0.927 ? 0x935027 : 0x946548
        const q = life(),
          b = life(),
          v = life(),
          t = life(),
          lost = q < 0.547 + 0.113 * sin(x * 0.133 + z * 0.067)
        let state = 0
        if (act === 1)
          state = lost ? 3 : q < 0.717 ? 1 : q < 0.771 ? 2 : q < 0.869 ? 0 : q < 0.948 ? 6 : 7
        if (act === 2) state = lost || q < 0.87 ? (b < 0.12 ? 5 : b < 0.326 ? 4 : 3) : q < 0.97 ? 6 : 7
        if (veil && state === 3) state = 4
        d.counts[state]++
        if (state === 5 || state >= 6) continue
        const down = state > 0,
          xx = x + (act ? (b - 0.5) * 2.51 : 0),
          zz = z + (act ? (t - 0.5) * 1.36 : 0)
        const angle = act ? v * tau : rot
        if (state === 4) put('cover', xx, zz, angle, s, dyed)
        else
          put(
            shade < 0.86 ? 'guard' : 'carrier',
            xx,
            zz,
            angle,
            s,
            dyed,
            down ? (t < 0.5 ? -1 : 1) * PI * 0.5 : 0,
            state === 1 ? 2 : state === 2 ? 3 : 0,
            a,
          )
        if (down && t < 0.255) put(b > 0.53 ? 'disc' : 'kit', xx + 0.59, zz - 0.27, angle, s)
      }
    for (let k = 0; k < 28; k++) {
      const big = k % 7 === 0,
        x = x0 + sign * (4 + 3.07 * k),
        z = z0 + 12.7 + 1.84 * sin(0.296 * k + a) + 0.027 * i * k,
        az = side ? PI : 0
      const fall = life(),
        hue = r() > 0.351 ? 0xb67e55 : 0x69443d
      const state =
        act === 0 ? 0 : fall < (act === 1 ? 0.448 : 0.7) ? 1 : act === 1 && fall < 0.76 ? 0 : 2
      d.animals[state]++
      if (state !== 2) {
        put(
          big ? 'elephant' : 'horse',
          x,
          z,
          az,
          big ? 0.905 : 1,
          big ? c : hue,
          state ? PI * 0.5 : 0,
          big ? 4 : 0,
          a,
        )
        if (!state && big) put('guard', x, z, sign * PI * 0.5, 0.85, c, 0, 0, a, 2.92)
      }
      if (k % 7 === 3) {
        const wreck = life(),
          vs = act && wreck < (act === 1 ? 0.5 : 0.863) ? 1 : act === 2 ? 2 : 0
        d.vehicles[vs]++
        if (vs !== 2) put(vs ? 'ruin' : 'wagon', x + sign * 3, z + 1.86, az, 0.85, c, vs ? -0.58 : 0)
      }
    }
  }
  // Baggage and supply trains travel behind the fighting ranks. Use their
  // own stream so changes to these objects never reassign a person's fate.
  const pack = rng(2082)
  for (const division of divisions) {
    const s = division.side ? 1 : -1
    for (let j = 0; j < 3; j++) {
      const x = division.x + s * (98 + j * 4.64),
        z = division.z - 7 + j * 4.97 + pack()
      put(act && pack() < 0.7 ? 'ruin' : 'wagon', x, z, division.side ? PI : 0.11, 0.744, division.color)
      for (let n = 0; n < 4; n++)
        put(
          n % 2 ? 'pot' : 'kit',
          x + pack() * 2,
          z - 1.43 + pack() * 0.91,
          pack() * tau,
          0.71 + pack() * 0.36,
        )
    }
  }
  for (let i = 0; i < 96; i++) {
    const x = ((i % 24) - 11.5) * 8.41,
      z = -163 - 8.3 * ~~(i / 24),
      c = i % 3 ? 0xcc8a52 : 0x782822
    if (act !== 2 || i % 3 === 0) put('awning', x, z, 0, 1, c)
    else put('ruin', x, z, r() * tau, 1, c, 0.57)
  }
  named(11, put('awning', -14, -67, 0.09, 1, 0x9f3420), 2.5)
  for (let i = 0; i < 12; i++) {
    const x = -55 + i * 7.3,
      z = -75 + sin(i * 3)
    put(
      act === 2 && i % 3 ? 'ruin' : 'awning',
      x,
      z,
      0.116,
      0.96,
      0xcf8f51,
      act === 2 && i % 3 ? 0.55 : 0,
    )
  }
  const rolls = rng(12412)
  for (let i = 0; i < 220; i++) {
    const a = i * 2.3999,
      x = cos(a) * (201 + rolls() * 70),
      z = sin(a) * (201 + rolls() * 70)
    put('tree', x, z, a, 0.72 + 1.43 * rolls())
  }
  for (let [x, z, s] of [
    [-9, 8, 1.17],
    [-19, 31, 0.84],
    [19, -48, 0.86],
    [14, 41, 1.22],
    [-15, -68, 1.3],
    [35, 65, 1.1],
    [-52, -111, 1.45],
  ])
    put('tree', x, z, 0.719, s)
  for (let i = 0; i < 16600; i++) {
    const x = (rolls() - 0.5) * (i < 3000 ? 68 : 360),
      z = (rolls() - 0.5) * (i < 3000 ? 70 : 340)
    if (abs(x - 0.037 * z - 1.14 * sin(0.053 * z)) < 2.15) continue
    if (sin(x * 0.671) * sin(0.366 * z) + 0.716 * rolls() > 0.051)
      put('tuft', x, z, rolls() * tau, 0.32 + 0.989 * rolls())
    else put('rock', x, z, rolls() * tau, 0.17 + 1.079 * rolls())
  }
  // The track and both ordinary lives remain fixed across the cuts.
  const first = act === 0,
    late = act === 2
  named(
    0,
    put(late && veil ? 'cover' : 'carrier', -4.46, 6.67, 2.289, 1, 0xb32c19, late && !veil ? PI / 2 : 0),
    late ? 0.3 : 1.49,
  )
  named(1, put('drummer', 6.9, -4.46, -2.14, 1.014, 0x284a65), 1.39)
  put(act ? 'crack' : 'pot', -3.906, 6.444, 0.25, 1)
  put('pot', -5.1, 6.022, 0.61, 0.84)
  for (let j = 0; j < 14; j++) {
    const x = j === 0 ? -5.521 : -51.48 + j * 6.941,
      z = j === 0 ? 6.732 : -71.771
    put('wicker', x, z, 0.784, 1.481)
    put('brass', x + 0.774, z + 0.212, 0.653, 1.255)
    put('bowl', x - 0.81, z - 0.143, 1.286, 1.221)
    for (let i = 0; i < 5; i++)
      put(
        'fruit',
        x + 0.132 * cos(i * 1.38),
        z + 0.093 * sin(i * 1.38),
        i * 0.319,
        1,
        white,
        0,
        0,
        0,
        0.097 + i * 0.009,
      )
  }
  put('disc', 6.216, -4.491, 0.529)
  put(act ? 'ruin' : 'wagon', -6.55, 4.228, 0.294, 0.854, 0x88351d, act ? 0.416 : 0)
  banner(-6.1, 3.08, colors[0], 1.27, late, 0)
  banner(7.7, -3.25, colors[12], 1.186, late, 12)
  const cx = 0.61,
    cz = 1.927,
    az = 0.648
  function team(kind, u, w, c, s = 1, h = 0, rot = 0) {
    return put(
      kind,
      cx + u * cos(az) + w * sin(az),
      cz - u * sin(az) + w * cos(az),
      az + rot,
      s,
      c,
      0,
      0,
      3,
      h,
    )
  }
  if (first) {
    team('wagon', 0, 0, 0xb53712).model = 'team'
    named(2, team('prince', -0.273, 0.314, 0x982815, 1.082, 0.938, -1.74))
    team('prince', 0.323, -0.302, 0xef9b1e, 1.026, 0.92, -1.46).model = 'krishna'
    for (let j = 0; j < 4; j++)
      team('horse', 3.33 + 0.144 * cos(j * 2), 1.009 * (j - 1.5), 0xfff9ed, 0.94)
    banner(cx - 0.781, cz + 0.176, 0xdb3a0b, 1.14, false, 38, 0.78).data[7] = 3
  } else {
    put('ruin', cx, cz, az, 1, 0xb63616, 0.673)
    put('wheel', cx + 0.6, cz + 1.46, 0.61, 1, white, 1.55, 0, 0, 0.137)
    banner(cx - 0.781, cz + 0.176, 0xdf4311, 1.14, true, 38)
  }
  for (let i of [-1, 1]) {
    const c = colors[i === 1 ? 12 : 3]
    for (let j = 0; j < 4; j++) {
      const x = i * (9.5 + j * 1.416),
        z = 1.53 - j * 10.66
      const down = act && (late || j % 2)
      put('elephant', x, z, i === 1 ? -2.734 : -0.316, 1, c, down ? PI * 0.5 : 0, 4)
      if (!down) put('guard', x, z, i * 1.57, 0.931, c, 0, 0, 1, 3.222)
      banner(x + 1, z - 2.1, c, 0.874 + rolls() * 0.38, late, 3 + j)
    }
    for (let j = 0; j < 93; j++) {
      const x = i * (5.16 + (j % 7) * 1.49 + rolls() * 0.493),
        z = -8.02 - ~~(j / 7) * 2.149 + rolls() * 0.431
      const down = act && (late || j % 5 !== 0)
      put(
        down && veil ? 'cover' : j % 4 ? 'guard' : 'carrier',
        x,
        z,
        down ? rolls() * tau : i * 1.52,
        0.977,
        c,
        down && !veil ? 1.571 : 0,
        down && j % 8 === 2 && !late ? 2 : 0,
      )
    }
  }
  if (first) {
    named(4, put('prince', -7.39, -6, 1.64, 1.184, 0x974421))
    named(5, put('elder', 9.11, -8.4, -2.11, 1.09, 0xdcd4bf))
    named(6, put('guard', 5, -11, -2.27, 1.034, 0x284b61))
    named(7, put('prince', -4.78, -9.06, 1.63, 1.01, 0xe19437))
    named(8, put('prince', -13, -12, 1.6, 1.015, 0xab3819))
  } else {
    for (let i = 0; i < 113; i++) {
      const x = (rolls() - 0.5) * 19,
        z = 10 - rolls() * 49
      if (hypot(x - cx, z - cz) < 3 || hypot(x + 4.46, z - 6.67) < 1.69 || (abs(x) < 1.52 && z > 0))
        continue
      const c = colors[x > 0 ? 12 : 3],
        covered = veil || (late && i % 5 === 1)
      put(
        covered ? 'cover' : i % 4 ? 'guard' : 'carrier',
        x,
        z,
        rolls() * tau,
        0.93 + rolls() * 0.11,
        c,
        covered ? 0 : i % 2 ? 1.571 : -1.571,
        !late && i % 9 === 0 ? 2 : !late && i % 8 === 0 ? 3 : 0,
      )
      if (i % 2) put(i % 3 ? 'kit' : 'disc', x + 0.744, z - 0.43, rolls() * tau)
    }
    // Keep the foreground light and the camp identities in place across acts.
    // Use a separate stream so changing the fire layout cannot reshuffle the cast.
    const kindle = rng(34139)
    // Several hearths follow each broken camp. Keep an open route down
    // the centre, and consume the same identity stream in both late acts.
    for (let i = 0; i < 24; i++) {
      const a = 2.39996 * i,
        radius = 151 * Math.sqrt(i / 23)
      const cx = i === 0 ? -3.74 : radius * cos(a) * 1.09,
        cz = i === 0 ? -2.5 : radius * sin(a) * 1.12 - 8
      for (let j = 0; j < 3; j++) {
        const angle = kindle() * tau,
          d = j ? 4 + kindle() * 13 : 0
        const x = cx + cos(angle) * d,
          z = cz + d * sin(angle)
        const clear = Math.hypot(x - 0.03, z - 8.31) < 4 || Math.hypot(x + 3.26, z - 8.08) < 2.8
        put('pyre', clear ? x + 7.7 : x, z, kindle() * PI, 0.71 + 0.66 * kindle())
      }
    }
    put('horse', 3.9, -4.62, 0.591, 1, 0xbc9e7b, 1.57, late ? 0 : 2)
    put('horse', -2.9, -10.62, 0.31, 1, 0x967248, -1.57)
    if (late) {
      named(3, put('woman', -1.77, -3.378, -2.42, 1.018, 0xe9dbc5)).model = 'gandhari'
      named(9, put('woman', -2.928, -4.623, -1.07, 0.974, 0x702024))
      named(10, put('woman', -0.96, -6.231, 1.02, 1.002, 0xdfb87c))
      const living = ['Yudhishthira', 'Bhima', 'Arjuna', 'Nakula', 'Sahadeva', 'Krishna', 'Satyaki']
      const vigil = [
        [-3.62, -5.53, -1.89],
        [-7.74, -10.31, 2.7],
        [2.77, -8.88, 1.73],
        [-5.79, -11.77, -0.71],
        [-4.66, -12.19, 1.29],
        [1.33, -8.64, -1.43],
        [4.66, -11.01, 0.51],
      ]
      for (let i = 0; i < 7; i++) {
        const [x, z, a] = vigil[i]
        const e = put('prince', x, z, a, 1, colors[i])
        if (i === 5) e.model = 'krishna'
        marks.push({ id: 45 + i, name: living[i], x: e.x, y: e.y + 1.48, z: e.z, entity: e })
      }
      for (let i = 0; i < 80; i++)
        put(
          i % 3 ? 'woman' : 'carrier',
          (rolls() - 0.5) * 135,
          rolls() * 134 - 92,
          rolls() * tau,
          1,
          0xdbbc8d,
        )
    }
  }
  return { act, entries, divisions, marks, solid, fires: entries.filter((e) => e.kind === 'pyre') }
}
