import * as T from 'three'
import stored from './motion.bin'
import rig from './rig.json'
import motion from './motion.json'

// A skeleton for the close cast. the original rig fits the joints and binds the
// body, the motion pipeline retargets recorded movement to them. Here the loops
// are laid out as one float texture of bone matrices, four poses to a row,
// and every villager reads its own pose in the vertex shader. Hundreds of
// instances then cost no script time at all.
const BONES = rig.bones.length,
  SIZE = 4 * BONES + 3,
  WIDE = 4,
  CELL = 64
const rest = rig.joints.map((p) => new T.Vector3(...p))
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
export const bone = Object.fromEntries(rig.bones.map((name, i) => [name, i]))
export const clips = {}
let data,
  texture,
  total = 0
for (const c of motion.clips) {
  // A stride is read by distance walked, so it is stored finely.
  const rate = c.stride ? 120 : 60,
    count = Math.round(c.seconds * rate)
  clips[c.name] = { first: total, count, rate, seconds: c.seconds, stride: c.stride, source: c }
  total += count
}
function bake() {
  const frames = new Int16Array(stored.slice().buffer),
    rows = Math.ceil(total / WIDE)
  data = new Float32Array(WIDE * CELL * rows * 4)
  const qa = new T.Quaternion(),
    qb = new T.Quaternion(),
    q = rest.map(() => new T.Quaternion()),
    p = rest.map(() => new T.Vector3())
  const m = new T.Matrix4(),
    shift = new T.Vector3(),
    next = new T.Vector3()
  for (const { first, count, source } of Object.values(clips)) {
    for (let k = 0; k < count; k++) {
      const x = (k * source.count) / count,
        i = Math.floor(x),
        t = x - i,
        a = (source.first + i) * SIZE,
        b = (source.first + ((i + 1) % source.count)) * SIZE
      for (let j = 0; j < BONES; j++) {
        qa.set(
          frames[a + 4 * j],
          frames[a + 4 * j + 1],
          frames[a + 4 * j + 2],
          frames[a + 4 * j + 3],
        ).normalize()
        qb.set(
          frames[b + 4 * j],
          frames[b + 4 * j + 1],
          frames[b + 4 * j + 2],
          frames[b + 4 * j + 3],
        ).normalize()
        q[j].copy(qa).slerp(qb, t)
        // Keep a consistent gaze under the weight of the headdress. The original
        // conversational take makes very large, sustained head turns.
        if (j === 3 || j === 4) q[j].slerp(q[2], j === 3 ? 0.86 : 0.82)
      }
      p[0]
        .set(frames[a + 4 * BONES], frames[a + 4 * BONES + 1], frames[a + 4 * BONES + 2])
        .lerp(next.set(frames[b + 4 * BONES], frames[b + 4 * BONES + 1], frames[b + 4 * BONES + 2]), t)
        .multiplyScalar(1 / 8192)
      const slot = first + k,
        at = ((slot >> 2) * WIDE * CELL + (slot & 3) * CELL) * 4
      for (let j = 0; j < BONES; j++) {
        const parent = rig.parents[j]
        if (parent >= 0) p[j].copy(rest[j]).sub(rest[parent]).applyQuaternion(q[parent]).add(p[parent])
        const e = m.makeRotationFromQuaternion(q[j]).elements,
          o = at + 12 * j
        shift.copy(rest[j]).applyQuaternion(q[j]).negate().add(p[j])
        data[o] = e[0]
        data[o + 1] = e[4]
        data[o + 2] = e[8]
        data[o + 3] = shift.x
        data[o + 4] = e[1]
        data[o + 5] = e[5]
        data[o + 6] = e[9]
        data[o + 7] = shift.y
        data[o + 8] = e[2]
        data[o + 9] = e[6]
        data[o + 10] = e[10]
        data[o + 11] = shift.z
      }
    }
  }
  texture = new T.DataTexture(data, WIDE * CELL, rows, T.RGBAFormat, T.FloatType)
  texture.minFilter = texture.magFilter = T.NearestFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
}
export function rigMap() {
  if (!texture) bake()
  return texture
}
