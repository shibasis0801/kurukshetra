import assert from 'node:assert/strict'
import { captureMouse, screenAwake } from '../src/play-session.js'

const calls = []
let playing = true
const raw = { requestPointerLock: (options) => calls.push(options) }
await captureMouse(raw, true, () => playing)
await captureMouse(raw, false, () => playing)
assert.deepEqual(calls, [{ unadjustedMovement: true }, undefined])
for (const name of ['NotSupportedError', 'NotAllowedError', 'TypeError', 'Aborted']) {
  calls.length = 0
  playing = true
  const mock = {
    requestPointerLock: (options) => {
      calls.push(options)
      if (!options) return
      if (name === 'TypeError') throw new TypeError()
      if (name === 'Aborted') playing = false
      return Promise.reject({ name: playing ? name : 'NotSupportedError' })
    },
  }
  await captureMouse(mock, true, () => playing)
  assert.equal(calls.length, ['NotSupportedError', 'TypeError'].includes(name) ? 2 : 1)
}
const requests = [],
  released = []
const awake = screenAwake({
  request: async (type) => {
    assert.equal(type, 'screen')
    const id = requests.length
    return new Promise((resolve) => requests.push(() => resolve({ release: () => released.push(id) })))
  },
})
const old = awake(true)
await awake(true)
await awake(false)
const current = awake(true)
requests[1]()
await current
requests[0]()
await old
assert.deepEqual(released, [0])
await awake(false)
assert.deepEqual(released, [0, 1])
await screenAwake({ request: () => Promise.reject(Error('denied')) })(true)
await screenAwake(undefined)(true)
console.log('Raw input, denial and wake lock race checks passed.')
