import assert from 'node:assert/strict'
import { initialQuality, maximumSize } from '../src/graphics.js'

for (const touch of [true, false]) {
  assert.equal(initialQuality(null, touch), 'max')
  assert.equal(initialQuality({ quality: touch ? 'fast' : 'auto', volume: 0.6 }, touch), 'max')
  for (const quality of ['auto', 'balanced', 'ultra', 'max', 'fast']) {
    assert.equal(initialQuality({ quality, qualityChosen: true }, touch), quality)
  }
}
assert.deepEqual(maximumSize(16 / 9, 8192), [7680, 4320])
assert.deepEqual(maximumSize(16 / 9, 4096), [4096, 2304])
assert.deepEqual(maximumSize(4 / 3, 8192), [5760, 4320])
assert.deepEqual(maximumSize(2, 8192), [7680, 3840])
assert.deepEqual(maximumSize(16 / 9, 8192, 3840), [3840, 2160])
console.log('Fixed maximum and saved graphics selections passed')
