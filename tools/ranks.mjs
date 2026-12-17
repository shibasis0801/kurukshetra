import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Frustum, PerspectiveCamera, Matrix4, Vector3, Sphere } from 'three'
import { ranks } from '../src/ranks.js'
import { field } from '../src/field.js'

const bytes = await readFile(new URL('../src/ranks.wasm', import.meta.url))
assert.deepEqual(WebAssembly.Module.imports(await WebAssembly.compile(bytes)), [])
assert.equal(await ranks(new Uint8Array()), null)
const kernel = await ranks(bytes)
const camera = new PerspectiveCamera(54, 16 / 9, 0.056, 880)
const frustum = new Frustum()
let checked = 0
function aim(x, y, z, yaw) {
  camera.position.set(x, y, z)
  camera.rotation.set(-0.18, yaw, 0, 'YXZ')
  camera.updateMatrixWorld()
  frustum.setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}
for (let act = 0; act < 3; act++) {
  const world = field(act)
  const people = world.entries.filter(
    (e) => ['guard', 'carrier'].includes(e.model || e.kind) && !e.hidden && !e.mobile,
  )
  // Include time-varying formations, fallen actors, odd tails and an act reset.
  for (const e of people)
    if (!e.tilt && Math.abs(e.x) > 16 && Math.abs(e.x) < 125 && act !== 2) {
      e.data[7] = 80
      e.data[11] = e.seed * 4
    }
  people.length -= (people.length + 1) % 4
  assert.ok(kernel.index(people))
  const saved = []
  for (let n = 0; n < 25; n++) {
    const t = n * 0.95,
      pressure = Math.sin(n * 0.84)
    aim(3 * Math.sin(t), 1.7 + (n % 5), 4 + n * 1.23, t)
    const dirty = kernel.visible(frustum, camera.position, 349, 1, t, pressure)
    const sphere = new Sphere(new Vector3(), 2.55)
    const kept = new Set()
    let offset = 0
    for (let k = 0; k < kernel.lengths.length; k++) {
      const length = kernel.lengths[k]
      const width = k >= 8 ? 12 : 24
      const stream = kernel.packed.subarray(offset * 24, offset * 24 + length * width)
      if (!(dirty & (1 << k))) assert.deepEqual(saved[k], stream)
      else saved[k] = stream.slice()
      for (let i = offset; i < offset + length; i++) {
        const id = kernel.ids[i],
          e = people[id]
        assert.ok(e && !kept.has(id))
        kept.add(id)
        if (k < 8) assert.equal(k % 2, +(e.kind === 'carrier'))
        for (let a = 0; a < 12; a++)
          assert.equal(stream[width * (i - offset) + a], Math.fround(e.data[a]))
        if (width === 24) assert.equal(stream[width * (i - offset) + 22], 0)
      }
      offset += length
    }
    assert.equal(kernel.visible(frustum, camera.position, 349, 1, t, pressure), 0)
    assert.equal(kept.size, kernel.report.visible)
    for (let j = 0; j < people.length; j++) {
      const e = people[j],
        [x, y, z] = e.data
      let px = x
      if (e.data[7] === 80) {
        const q = Math.max(0, t - e.data[11]),
          side = Math.sign(x)
        const u = Math.max(0, Math.min(1, (q - 2) / 7))
        const shift =
          1.41 * Math.sin(q * 0.614 + z * 0.097 + x * 0.04) +
          pressure * side * 3.85 +
          0.57 * Math.sin(q * 1.07 + e.data[5] * 2)
        px -= side * (8.45 * (1 - Math.exp(-q * 0.156)) - u * u * (3 - 2 * u) * shift)
      }
      sphere.center.set(px, y + 0.9, z)
      if (sphere.center.distanceTo(camera.position) < 349 && frustum.intersectsSphere(sphere))
        assert.ok(kept.has(j), 'Clipped visible soldier ' + j)
      checked++
    }
  }
}
const entry = (d, kind = 'guard') => ({ kind, data: [0, 0, -d, 0, 1, 0, 0, 0, 1, 1, 1, 0] })
const ordered = [2, 4, 7, 12, 22, 74].flatMap((d) => [entry(d), entry(d, 'carrier')])
aim(0, 0, 0, 0)
assert.ok(kernel.index(ordered))
kernel.visible(frustum, camera.position, 349, 1, 0, 0)
assert.deepEqual([...kernel.lengths], [1, 1, 1, 1, 1, 1, 1, 1, 2, 2])
assert.equal(kernel.index(Array(16385).fill(ordered[0])), false)
assert.ok(kernel.index(ordered))
assert.equal(kernel.visible(frustum, camera.position, 349, 1, 0, 0), 1023)
console.log('Wasm draw lists checked against', checked, 'independent frustum tests')
