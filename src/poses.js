import * as T from 'three'
import { v, clamp, sin, cos, tau, PI, mix, ramp } from './base.js'
import { actionPose as A, contact, enemyContact } from './choreography.js'

// Angles in degrees, offsets in metres. Each key describes pelvis weight,
// torso rotation and two independent wrist targets with prop orientations.
// A continuous curve runs through the anticipation, accent and settling keys.
const stance = [
  0.055, 0.0, 0, -13, -7, 0, 0.298, 1.082, -0.286, 6, -10, -7, -0.318, 1.119, -0.342, 12, -16, 4, 0, 0,
]
const protect = [
  0.117, 0.046, -0.039, -36, -15, -5, 0.138, 1.258, -0.406, 21, -32, -29, -0.164, 1.328, -0.528, 13, -66,
  11, -6, 0.031,
]
const brace = [
  0.141, -0.123, 0.063, 17, 14, 11, 0.39, 1.097, -0.119, -25, -24, 23, -0.44, 1.158, -0.101, -24, 10, -25,
  16, -0.029,
]
const duck = [
  0.287, -0.046, -0.104, -47, -43, -23, 0.28, 0.914, -0.364, -21, -49, 28, -0.44, 0.671, -0.342, -15, -36,
  26, -9, -0.092,
]
const portage = [
  0.086, 0.0, 0.02, -4, -11, 6, 0.368, 1.481, -0.216, 68, -23, 9, -0.34, 1.429, -0.242, 51, 6, -11, -8, 0,
]
const cross = [
  0.118, -0.08, 0.074, -44, -12, 11, 0.455, 1.411, 0.145, 53, -56, 16, -0.247, 1.214, -0.513, 16, -19, 14,
  1, -0.024,
]
const meet = [
  0.131, 0.14, -0.024, 34, -21, -8, 0.024, 1.287, -0.78, 2, 7, -23, -0.48, 1.118, -0.18, 13, 35, 2, -7,
  0.137,
]
const follow = [
  0.169, 0.165, -0.082, 57, -27, -16, -0.347, 1.032, -0.558, -16, 57, -59, -0.48, 1.082, -0.156, -4, 29,
  5, -9, 0.146,
]
const rise = [
  0.158, -0.044, -0.11, 37, -19, -9, -0.292, 1.064, -0.361, -24, 65, -47, -0.51, 1.227, -0.069, 0, 0, 14,
  -7, 0.033,
]
const returning = [
  0.081, 0.125, 0.014, -19, -9, 6, 0.235, 1.36, -0.651, 12, -18, -41, -0.264, 1.14, -0.421, 24, 14, 17,
  -1, 0.137,
]
const finish = [
  0.121, 0.025, 0.087, -52, -11, 12, 0.569, 1.41, -0.12, 36, -76, 0, -0.151, 1.181, -0.462, 12, -12, -6,
  2, 0.077,
]
const poses = [
  // Arjuna
  [
    [
      0.09, -0.017, 0.049, 39, -3, -4, 0.205, 1.42, -0.45, 0, 11, 7, -0.075, 1.435, -0.411, 62, -9, -41,
      0, 0.021,
    ],
    [
      0.073, 0.094, 0.002, 66, -8, -3, 0.056, 1.475, -0.731, 0, 5, 5, -0.117, 1.496, -0.125, 63, 14, -38,
      -1, 0.068,
    ],
    [
      0.099, 0.131, -0.031, 52, -9, -8, 0.134, 1.432, -0.69, -4, -6, 12, -0.306, 1.541, 0.075, 47, -10,
      -33, -3, 0.071,
    ],
  ],
  // Bhima
  [
    [
      0.154, -0.061, 0.089, -37, 8, 12, 0.433, 1.68, 0.13, 87, -53, 48, -0.217, 1.503, -0.387, 20, -13,
      -6, 10, 0.041,
    ],
    [
      0.186, 0.173, -0.024, 21, -29, -5, 0.137, 1.203, -0.843, -13, 8, -3, -0.48, 1.118, -0.182, 16, 41,
      -11, -9, 0.175,
    ],
    [
      0.233, 0.198, -0.076, 49, -37, -15, -0.184, 0.74, -0.536, -38, 37, -42, -0.52, 1.1, -0.142, -19, 32,
      2, -15, 0.182,
    ],
  ],
  // Yudhishthira
  [
    [
      0.136, -0.126, 0.074, -38, -8, 9, 0.378, 1.291, -0.188, 8, 41, 11, -0.406, 1.3, -0.456, 26, -51, 15,
      1, -0.02,
    ],
    [
      0.111, 0.16, -0.039, 39, -17, -7, 0.067, 1.305, -0.779, 7, 81, -1, -0.46, 1.121, -0.193, 21, 14, 7,
      -7, 0.162,
    ],
    [
      0.149, 0.208, -0.07, 53, -26, -9, -0.034, 1.281, -0.763, 15, 97, -18, -0.475, 1.108, -0.175, 12, 19,
      5, -8, 0.174,
    ],
  ],
  // Satyaki
  [cross, meet, follow],
]
const offhand = [
  [
    0.105, -0.074, -0.063, 43, -15, -12, 0.186, 1.403, -0.48, 31, 27, -18, -0.467, 1.356, 0.058, 31, 56,
    -4, 2, -0.01,
  ],
  [
    0.123, 0.145, 0.018, -42, -19, 9, 0.381, 1.245, -0.191, 29, -41, 14, 0.064, 1.21, -0.772, -9, -19, 27,
    -4, 0.135,
  ],
  [
    0.147, 0.113, 0.083, -59, -26, 13, 0.479, 1.104, 0.018, 6, -30, 33, 0.31, 0.985, -0.572, -25, -77, 51,
    -6, 0.128,
  ],
]
const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t))
const breathe = (pose, t) => {
  let p = pose.slice()
  p[0] += 0.0075 * cos(t * tau)
  p[3] += 2.6 * sin(t * tau)
  p[4] += 1.84 * cos(t * tau)
  p[7] += 0.018 * sin(t * tau)
  p[13] += 0.021 * cos(t * tau)
  p[18] += 1.99 * sin(t * tau)
  return p
}
// Hermite interpolation with time-weighted slopes to keep wrists moving
// continuously through contact even when adjacent keys have unequal spacing.
function through(keys, t) {
  let j = 0
  while (j < keys.length - 2 && t > keys[j + 1][0]) j++
  const [a, A] = keys[j],
    [b, B] = keys[j + 1],
    [c, C] = keys[j - 1] || keys[j],
    [d, D] = keys[j + 2] || keys[j + 1]
  const u = clamp((t - a) / (b - a)),
    v = 1 - u
  return A.map(
    (p, i) =>
      mix(p, B[i], u * u * (3 - 2 * u)) +
      u * v * (b - a) * 0.84 * ((v * (B[i] - C[i])) / (b - c) - (u * (D[i] - p)) / (d - a)),
  )
}
function sample(k, t) {
  if (k === A.portrait)
    return breathe(
      [0.008, 0, 0, 0, 0, 0, 0.264, 0.923, -0.065, 0, 4, -7, -0.258, 0.935, -0.12, 4, 2, 2, 0, 0],
      t,
    )
  if (k === A.ready || k === A.run) return breathe(stance, t)
  if (k >= A.strafeLeft && k <= A.retreat) return breathe(stance, t)
  if (k >= A.evadeLeft) {
    const side = k === A.evadeLeft ? -1 : 1
    const coil = blend(stance, duck, 0.46),
      slip = blend(duck, protect, 0.37),
      catchStep = blend(stance, protect, 0.38)
    coil[2] = -0.039 * side
    coil[5] = -11 * side
    slip[2] = 0.092 * side
    slip[3] = -26 * side
    slip[5] = 19 * side
    slip[6] += 0.113 * side
    slip[12] += 0.108 * side
    slip[18] = -8
    catchStep[0] = 0.12
    catchStep[2] = 0.057 * side
    catchStep[5] = -9 * side
    return through(
      [
        [0, stance],
        [0.16, coil],
        [0.48, slip],
        [0.76, catchStep],
        [1, stance],
      ],
      t,
    )
  }
  if (k >= A.guardLeft) {
    const side = (k - A.guardLeft) % 2 ? 1 : -1,
      parry = k >= A.parryLeft
    const shield = protect.slice()
    shield[2] = 0.044 * side
    shield[3] = -24 + side * 22
    shield[5] = side * 9
    shield[6] += 0.155 * side
    shield[7] += 0.086
    shield[12] += 0.138 * side
    shield[13] += 0.078
    shield[10] += side * 24
    shield[16] += side * 18
    shield[18] = -7
    if (k <= A.guardRight) return blend(stance, shield, ramp(0, 0.35, t))
    const deflect = parry ? shield.slice() : brace.slice()
    deflect[1] = parry ? 0.086 : -0.125
    deflect[2] = side * (parry ? 0.084 : -0.077)
    deflect[3] = side * (parry ? 42 : -36)
    deflect[5] = side * (parry ? 11 : -16)
    deflect[7] += parry ? 0.103 : -0.063
    deflect[8] -= parry ? 0.192 : 0
    deflect[13] += parry ? 0.074 : -0.122
    deflect[14] -= parry ? 0.141 : 0
    deflect[18] = parry ? -9 : 14
    const start = parry ? shield : stance
    return through(
      [
        [0, start],
        [0.29, deflect],
        [0.57, blend(deflect, shield, 0.52)],
        [1, start],
      ],
      t,
    )
  }
  if (k === A.guard) return blend(stance, protect, ramp(0, 0.31, t))
  if (k === A.carry || k === A.transport) return breathe(portage, t)
  if (k === A.recoil)
    return through(
      [
        [0, stance],
        [0.24, brace],
        [0.59, blend(brace, protect, 0.56)],
        [1, stance],
      ],
      t,
    )
  if (k === A.dodge)
    return through(
      [
        [0, stance],
        [0.33, duck],
        [0.58, blend(duck, protect, 0.28)],
        [1, stance],
      ],
      t,
    )
  let soldier = k === A.right || k === A.left,
    role = soldier ? 3 : k % 4
  let back = (k >= A.reverse && k < A.finish) || k === A.left
  let stronger = (k >= A.power && k < A.reverse) || k >= A.finish
  let [prep, hit, end] =
    back && role === 3 ? offhand : back && role === 1 ? [rise, returning, finish] : poses[role]
  let beat = soldier ? enemyContact : contact[role]
  if (back && role === 0) {
    prep = prep.slice()
    hit = hit.slice()
    end = end.slice()
    prep[11] = -41
    hit[11] = -55
    end[11] = -74
    prep[5] = 13
    hit[5] = 11
  } else if (back && role === 2) {
    prep = blend(prep, cross, 0.4)
    hit = hit.slice()
    end = end.slice()
    hit[7] += 0.123
    end[8] += 0.126
  }
  if (stronger) {
    prep = prep.slice()
    hit = hit.slice()
    end = end.slice()
    prep[0] += 0.076
    prep[3] *= 1.31
    prep[4] += 8
    hit[1] += 0.061
    end[0] += 0.042
    end[5] *= 1.32
    if (role === 0) {
      prep[9] = 26
      hit[9] = 16
      hit[7] += 0.077
      hit[15] = 86
    }
    if (role === 3) {
      prep[12] = -0.49
      prep[13] = 1.44
      hit[12] = -0.04
      hit[13] = 1.356
      hit[14] = -0.72
      hit[15] = 11
      end[12] = 0.26
      end[14] = -0.57
      end[16] = -62
    }
  }
  const base = soldier ? protect : stance
  const pull = role === 0 ? 0.71 : 0.576
  return through(
    [
      [0, base],
      [beat * pull, prep],
      [beat, hit],
      [beat + (1 - beat) * 0.311, end],
      [0.88, blend(base, end, 0.236)],
      [1, base],
    ],
    t,
  )
}

const rad = PI / 180
function setAngle(q, x, y, z) {
  q.setFromEuler(new T.Euler(x * rad, y * rad, z * rad, 'YXZ'))
}
// Two-bone inverse kinematics. The ankle or wrist stays at its target, while
// length is conserved and the middle joint bends toward a stable pole vector.
function chain(i, root, target, pole, q, r) {
  const a = v().subVectors(r[i + 1], r[i]),
    b = v().subVectors(r[i + 2], r[i + 1])
  const A = a.length(),
    B = b.length(),
    axis = target.sub(root)
  let d = clamp(axis.length(), Math.abs(A - B) + 0.002, 1.9)
  // Ease toward full extension. A hard clamp here produces a visible pop
  // as the elbow comes out of a straight line.
  const soft = i < 11 ? 0.107 : 0.017
  const bend = A + B - soft
  if (d > bend) d = bend + soft * (1 - Math.exp((bend - d) / soft))
  axis.normalize()
  const h = (d * d + A * A - B * B) / (2 * d)
  pole
    .addScaledVector(axis, -pole.dot(axis))
    .normalize()
    .multiplyScalar(Math.sqrt(Math.max(0, A * A - h * h)))
  const upper = pole.addScaledVector(axis, h)
  const lower = axis.multiplyScalar(d).sub(upper)
  q[i].setFromUnitVectors(a.normalize(), upper.normalize())
  if (i < 11) {
    // A single shortest-arc rotation can spin as the forearm passes near
    // the opposite of its rest vector. Use the forward axis as a stable
    // intermediate frame through that portion of the arc.
    const forward = v(0, 0, -1)
    const restToForward = new T.Quaternion().setFromUnitVectors(b.normalize(), forward)
    q[i + 1].setFromUnitVectors(forward, lower.normalize()).multiply(restToForward)
  } else q[i + 1].setFromUnitVectors(b.normalize(), lower.normalize())
}
// Direction, roll, head turn, two knee flexions, arm spread and forearm curl.
// The root is solved from the lowest contact on each sample, including the
// brief intermediate pose when one knee touches before the hips.
const landings = [
  [1, 6, 32, 12, 6, 25, 64, 12, 42],
  [-1, -8, 62, 4, 19, 62, 14, 116, 14],
  [1, 17, -38, 44, 9, 15, 78, 81, 26],
  [-1, -13, -58, 11, 5, 56, 42, 25, 77],
  [1, -11, 46, 12, 49, 44, 14, 90, 36],
  [1, 3, -46, 5, 16, 78, 31, 62, 6],
  [-1, 6, 53, 24, 5, 105, 21, 63, 17],
  [1, 13, 21, 37, 28, 8, 32, 37, 95],
  [-1, 0, -55, 4, 27, 19, 98, 98, 63],
  [1, -8, -32, 5, 9, 37, 22, 22, 34],
]
const parent = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 13, 0, 15, 16, 17]
const support = [
  0.142, 0.13, 0.154, 0.083, 0.112, 0.069, 0.059, 0.04, 0.069, 0.059, 0.04, 0.079, 0.058, 0.045, 0.018,
  0.079, 0.058, 0.045, 0.018,
]
function settle(k, t, q, root, r) {
  const carried = k === A.lifted
  const [dir, roll, head, l, rk, la, ra, lc, rc] = landings[carried ? 0 : k - A.fall]
  const twist = ramp(0.05, 0.84, t),
    fall = ramp(0.1, 0.89, t),
    catchGround = sin(PI * ramp(0.04, 0.78, t))
  const flat = dir * 90 * fall,
    arm = ramp(0.12, 0.91, t),
    bend = ramp(0.16, 0.77, t)
  const pos = r.map(() => v())
  for (let j = 0; j < 5; j++) {
    const bow = j === 4 ? 8 : j === 3 ? 4 : 0
    setAngle(
      q[j],
      flat - dir * (bow * fall + catchGround * (j * 3 + 4)),
      roll * twist * (1 - j * 0.19),
      dir * twist * (j === 4 ? head : roll * 0.42),
    )
  }
  for (const s of [-1, 1]) {
    const i = s < 0 ? 5 : 8,
      j = s < 0 ? 11 : 15
    const knee = s < 0 ? l : rk,
      abduct = s < 0 ? la : ra,
      curl = s < 0 ? lc : rc
    const spread = s * (abduct * arm + 10 * catchGround)
    setAngle(q[i], flat + dir * (4 * arm + 28 * catchGround), spread * dir, 6 * s)
    setAngle(q[i + 1], flat + dir * arm * (curl > 70 ? 19 : 6), dir * (spread - s * curl * arm), s * 3)
    q[i + 2].copy(q[i + 1])
    const flex = knee * bend + 42 * catchGround
    setAngle(q[j], flat + dir * flex, s * (6 + 11 * bend), s * 6)
    setAngle(q[j + 1], flat - dir * flex * 0.96, s * (7 + 9 * bend), s * 4)
    setAngle(q[j + 2], flat - dir * (flex * 0.82 - 16 * bend), s * 16, 0)
    q[j + 3].copy(q[j + 2])
  }
  if (carried) {
    // Drape chest over the carrier's shoulder and let the shins and hands hang.
    root.set(0.208, 1.485, -0.216)
    setAngle(q[0], 65, 0, 0)
    setAngle(q[1], 83, 0, 0)
    setAngle(q[2], 114, 0, 0)
    setAngle(q[3], 132, 0, 0)
    setAngle(q[4], 136, 0, 17)
    for (const s of [-1, 1]) {
      const i = s < 0 ? 5 : 8,
        j = s < 0 ? 11 : 15
      setAngle(q[i], -23, 0, s * 9)
      setAngle(q[i + 1], -7, 0, 0)
      q[i + 2].copy(q[i + 1])
      setAngle(q[j], 35, s * 4, 0)
      setAngle(q[j + 1], 1, 0, 0)
      setAngle(q[j + 2], -27, 0, 0)
      q[j + 3].copy(q[j + 2])
    }
    return
  }
  let floor = -support[0]
  for (let i = 1; i < q.length; i++) {
    const j = parent[i]
    pos[i].subVectors(r[i], r[j]).applyQuaternion(q[j]).add(pos[j])
    floor = Math.min(floor, pos[i].y - support[i])
  }
  root.set(0.06 * sin(roll) * fall, -floor, dir * (0.19 * catchGround - 0.1 * fall))
}
export function articulate(k, t, q, root, r) {
  if (k >= A.fall && k <= A.lifted) return settle(k, t, q, root, r)
  const p = sample(k, t),
    run = k === A.run || k === A.transport,
    portrait = k === A.portrait
  const phase = t * tau,
    stride = sin(phase),
    jog = k === A.run
  if (run) {
    p[0] += 0.046 + 0.042 * cos(2 * phase)
    p[3] = 13 * stride
    p[4] -= jog ? 11 : 3
    if (jog) {
      p[8] += 0.239 * stride
      p[14] -= 0.239 * stride
      p[7] -= 0.043 * stride
      p[13] += 0.043 * stride
    }
  }
  const lateral = k === A.strafeLeft ? -1 : k === A.strafeRight ? 1 : 0
  const reverse = k === A.retreat
  const dodge = k === A.evadeLeft ? -1 : k === A.evadeRight ? 1 : 0
  if (lateral || reverse) {
    p[0] += 0.039 + 0.026 * cos(2 * phase)
    p[2] = lateral * 0.047 * cos(phase)
    p[3] += 9 * stride
    p[5] = lateral * (6 + 3 * stride)
    p[8] += 0.092 * stride
    p[14] -= 0.092 * stride
    p[7] -= 0.037 * cos(phase)
    p[13] += 0.037 * cos(phase)
  }
  // Hips lead the shoulder, the wrist lags the held mass, and the forward
  // foot takes the load before contact. Apply only to the attacking clips.
  const swing = (k >= A.opening && k < A.run) || k === A.right || k === A.left
  let pivot = 0,
    drive = 0
  if (swing) {
    const troop = k < A.opening,
      role = troop ? 3 : k % 4,
      when = troop ? enemyContact : contact[role]
    const anticipation = sin(PI * ramp(0.016, when, t)),
      release = sin(PI * ramp(when, 1, t))
    const strength = role === 1 ? 1.19 : role === 0 ? 0.36 : role === 2 ? 0.86 : 1
    const side = k === A.left || (k >= A.reverse && k < A.finish) ? -1 : 1
    drive = strength * side * (anticipation - 0.49 * release)
    pivot = strength * side * sin(PI * ramp(when * 0.55, 0.961, t))
    p[0] += 0.029 * strength * anticipation + 0.016 * strength * release
    p[2] += 0.022 * drive
    p[3] -= 5.7 * drive
    p[5] += 2.6 * pivot
    p[18] -= 3.44 * drive
    p[10] -= 8.1 * drive
    p[16] += 6.74 * drive
    p[19] *= 1 - 0.37 * anticipation
    if (role === 0) {
      // Bring the string to the cheek before release. Settle the drawing
      // wrist backwards a fraction as the arrow leaves.
      const set = ramp(0.254, 0.423, t) * (1 - ramp(when, 0.747, t))
      p[12] = mix(p[12], -0.098, set * 0.75)
      p[13] = mix(p[13], 1.494, set)
      p[14] = mix(p[14], -0.139, set * 0.72)
    }
  }
  root.copy(r[0]).add(v(p[2], -p[0], -p[1]))
  const pelvis = run ? -13 * stride : p[3] * 0.47 + 9.8 * drive
  setAngle(q[0], p[4] * 0.19, pelvis, p[5] * 0.42)
  setAngle(q[1], p[4] * 0.66, p[3] * 0.78 + 4.2 * drive, p[5] * 0.74)
  setAngle(q[2], p[4], p[3], p[5])
  setAngle(q[3], p[4] * 0.53, p[3] * 0.54, p[5] * 0.52)
  setAngle(
    q[4],
    p[18],
    portrait ? 6 * sin(phase) + 2.4 * cos(phase * 2) : p[3] * 0.14 - 3.1 * drive,
    p[5] * 0.22,
  )
  const advance = (base, a, b) => v().subVectors(r[b], r[a]).applyQuaternion(q[a]).add(base)
  const chest = advance(advance(root, 0, 1), 1, 2)
  for (let s of [-1, 1]) {
    const arm = s < 0 ? 5 : 8,
      leg = s < 0 ? 11 : 15,
      o = s < 0 ? 12 : 6
    const shoulder = advance(chest, 2, arm)
    chain(arm, shoulder, v(p[o], p[o + 1], p[o + 2]), v(s * 0.82, -0.93, 0.548), q, r)
    setAngle(q[arm + 2], p[o + 3], p[o + 4], p[o + 5])
    const hip = advance(root, 0, leg)
    const lift = run ? Math.max(0, -s * cos(phase)) ** 1.61 : 0
    const step = p[19],
      spread = portrait ? 0.116 : run ? 0.129 : 0.194
    const z = run ? -0.309 * stride * s : s < 0 ? -0.143 - step : 0.126 - step * 0.28
    const y = portrait
      ? 0.088
      : 0.087 + lift * (jog ? 0.242 : 0.144) + (s < 0 ? 0.032 * sin(PI * clamp(step / 0.158)) : 0)
    const ankle = v(spread * s, y, portrait ? 0.017 : z)
    if (lateral || reverse) {
      const swing = Math.max(0, -s * cos(phase))
      ankle.y = 0.088 + 0.113 * swing * swing
      ankle.z = (reverse ? 0.177 * stride * s : 0.038 * stride * s) + s * 0.075
      ankle.x = s * (0.212 + 0.12 * lateral * stride)
    } else if (dodge) {
      const lead = s === dodge
      const spring = sin(PI * ramp(lead ? 0.022 : 0.488, lead ? 0.51 : 0.978, t))
      ankle.x += dodge * spring * (lead ? 0.19 : 0.145)
      ankle.y = 0.088 + spring * (lead ? 0.125 : 0.073)
      ankle.z -= spring * (lead ? 0.097 : -0.054)
    }
    chain(leg, hip, ankle, v(s * 0.27, 0, -1), q, r)
    setAngle(
      q[leg + 2],
      -48 * lift - 4 * Math.abs(pivot) * (s > 0 ? 1 : 0),
      -s * (run ? 4 : 12) + pivot * (s > 0 ? 19 : 6),
      0,
    )
    q[leg + 3].copy(q[leg + 2])
  }
}
