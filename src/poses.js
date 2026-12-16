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
export function articulate(k, t, q, root, r) {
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
  root.copy(r[0]).add(v(p[2], -p[0], -p[1]))
  const pelvis = run ? -13 * stride : p[3] * 0.47
  setAngle(q[0], p[4] * 0.19, pelvis, p[5] * 0.42)
  setAngle(q[1], p[4] * 0.66, p[3] * 0.78, p[5] * 0.74)
  setAngle(q[2], p[4], p[3], p[5])
  setAngle(q[3], p[4] * 0.53, p[3] * 0.54, p[5] * 0.52)
  setAngle(q[4], p[18], portrait ? 6 * sin(phase) + 2.4 * cos(phase * 2) : p[3] * 0.14, p[5] * 0.22)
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
    chain(leg, hip, ankle, v(s * 0.27, 0, -1), q, r)
    setAngle(q[leg + 2], -48 * lift, -s * (run ? 4 : 12), 0)
    q[leg + 3].copy(q[leg + 2])
  }
}
