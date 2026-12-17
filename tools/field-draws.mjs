import { fieldDraws } from '../src/field-draws.js'
import { scuffs } from '../src/scuffs.js'
import { field } from '../src/field.js'
import { Matrix4, Frustum, PerspectiveCamera, Sphere, Vector3 } from 'three'
import assert from 'node:assert/strict'
const batches = []
const attribute = (n) => ({
  array: new Float32Array(12 * n),
  clearUpdateRanges() {},
  addUpdateRange(offset, count) {
    assert.ok(offset + count <= this.array.length)
  },
})
const list = fieldDraws(
  (model, cap) => {
    const b = { model, cap, geom: {}, m: {}, attr: attribute(cap) }
    batches.push(b)
    return b
  },
  (b, n) => {
    b.cap = 2 ** Math.ceil(Math.log2(n))
    const a = attribute(b.cap)
    a.array.set(b.attr.array)
    b.attr = a
  },
)
const frustum = new Frustum(),
  camera = new PerspectiveCamera(63, 16 / 9, 0.04, 398)
const sphere = new Sphere(new Vector3())
const model = { key: 62, reach: 3.4 }
let checked = 0
for (const act of [0, 1, 2]) {
  list.reset()
  const entries = field(act).entries.filter((e) =>
    ['horse', 'wagon', 'standard', 'tuft', 'rock', 'elephant'].includes(e.kind),
  )
  const parts = []
  for (let i = 0; i < entries.length; i += 240) parts.push({ entries: entries.slice(i, i + 240) })
  for (let tick = 0; tick < 12; tick++) {
    camera.position.set(9, 2 + tick * 6, 1 + tick)
    camera.rotation.set(-0.24, tick * 0.67, 0, 'YXZ')
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
    const expected = entries.filter((e) => {
      checked++
      sphere.center.set(e.x, e.y, e.z)
      sphere.radius = model.reach * e.scale + (e.mode === 3 ? 1.75 : 0)
      return frustum.intersectsSphere(sphere)
    })
    for (let pass = 0; pass < 2; pass++) {
      list.begin()
      for (const cell of parts) list.add(cell, model, 2, frustum.planes)
      list.finish()
      assert.equal(list.report.visible, expected.length)
      assert.equal(batches[0].geom.instanceCount, expected.length)
      if (pass) assert.equal(list.report.uploads, 0)
      assert.deepEqual(
        batches[0].attr.array.subarray(0, expected.length * 12),
        new Float32Array(expected.flatMap((e) => e.data)),
      )
    }
  }
}
list.begin()
list.finish()
assert.equal(batches[0].m.visible, false)
const tracks = scuffs()
const stamps = []
const stamp = (...a) => stamps.push(a)
const area = { x: -10, y: -12, z: 1 / 24 }
tracks.plant(2, 1, 0, -2, 0, 1, 1)
tracks.stamp(2, area, stamp)
assert.equal(stamps.length, 3)
assert.ok(stamps[0][1] > stamps[2][1])
area.x++
tracks.stamp(2, area, stamp)
assert.equal(stamps[3][0], stamps[0][0] - 1)
tracks.stamp(13, area, stamp)
assert.equal(stamps.length, 6)
for (let i = 0; i < 100; i++) tracks.plant(14, 1, 0, -2, 0.5, 1, 1)
assert.equal(tracks.prints.length, 40)
tracks.reset()
tracks.stamp(14, area, stamp)
assert.equal(stamps.length, 6)
console.log(
  checked,
  'scenery instances compared across all acts, stable uploads and contact marks verified',
)
