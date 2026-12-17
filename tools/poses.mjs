import assert from 'node:assert/strict'
import * as T from 'three'
import { articulate } from '../src/poses.js'
import { actionPose as A, samplesPerPose, lastPose } from '../src/choreography.js'
import rig from '../src/rig.json' with { type: 'json' }
const rest = rig.joints.map((v) => new T.Vector3(...v))
const q = rest.map(() => new T.Quaternion()),
  before = q.map((v) => v.clone()),
  start = q.map((v) => v.clone()),
  pos = rest.map((v) => v.clone())
const loops = new Set([
  A.portrait,
  A.carry,
  A.ready,
  A.run,
  A.transport,
  A.strafeLeft,
  A.strafeRight,
  A.retreat,
])
let worst = 0,
  jump,
  low = 0,
  high = 0
for (let k = A.portrait; k <= lastPose; k++) {
  for (let j = 0; j < samplesPerPose; j++) {
    articulate(k, j / (samplesPerPose - 1), q, pos[0], rest)
    for (let i = 0; i < q.length; i++) {
      assert.ok(Math.abs(q[i].length() - 1) < 1e-6)
      if (!j) start[i].copy(q[i])
      if (loops.has(k) && j === samplesPerPose - 1) assert.ok(q[i].angleTo(start[i]) < 1e-5, 'Loop join')
      const delta = j ? q[i].angleTo(before[i]) : 0
      if (delta > worst) {
        worst = delta
        jump = [k, j, rig.bones[i]]
      }
      before[i].copy(q[i])
      let p = rig.parents[i]
      if (p >= 0) pos[i].subVectors(rest[i], rest[p]).applyQuaternion(q[p]).add(pos[p])
    }
    if (k >= A.fall && k <= A.lifted) {
      assert.ok(pos.every((p) => Number.isFinite(p.lengthSq())))
      if (k !== A.lifted) {
        assert.ok(Math.min(...pos.map((p) => p.y)) >= -0.00001)
        if (j === samplesPerPose - 1)
          assert.ok(pos[0].y < 0.31 && pos[4].y < 0.45, 'Grounded ' + k + ' ' + pos[0].y + ' ' + pos[4].y)
      } else assert.ok(pos[0].y > 1.2 && pos[7].y < pos[2].y)
      continue
    }
    const ankle = Math.min(pos[13].y, pos[17].y) - 0.088
    low = Math.min(low, ankle)
    high = Math.max(high, ankle)
  }
}
console.log(
  'Checked',
  samplesPerPose * (lastPose - A.portrait + 1),
  'samples. Largest rotation change',
  (worst * 180) / Math.PI,
  'degrees at',
  jump,
  'ankle range',
  low,
  high,
)
assert.ok(worst < 0.3)
assert.ok(low > -0.01 && high < 0.02)
