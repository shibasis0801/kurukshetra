import { footprints } from './ground-marks.js'

// Reuse the same map at the title, character picker and every retry. Keep only
// the active covering preference. The worker transfers ownership of each map.
export function preparation() {
  let worker, timeout, veil, first, resolveFirst, meshes, phase, showMap
  const maps = new Map()
  function stop() {
    clearTimeout(timeout)
    worker?.terminate()
    worker = null
  }
  function receive(act, pixels) {
    maps.set(act, pixels)
    if (act === phase) showMap(pixels)
    if (act === 0) resolveFirst()
  }
  function fallback() {
    stop()
    if (!maps.has(phase)) receive(phase, footprints(entries))
    resolveFirst()
  }
  function prepare(next) {
    stop()
    maps.clear()
    veil = next
    first = new Promise((r) => {
      resolveFirst = r
    })
    try {
      const task = (worker = new Worker(__FIELD_WORKER__, { type: 'module', name: 'Kurukshetra field' }))
      task.onmessage = ({ data }) => {
        if (worker !== task) return
        if (data.meshes) meshes = data.meshes
        else {
          receive(data.act, data.pixels)
          if (maps.size === 3) stop()
        }
      }
      task.onerror = (event) => {
        event.preventDefault()
        if (worker === task) fallback()
      }
      task.onmessageerror = () => {
        if (worker === task) fallback()
      }
      task.postMessage({ veil, armor: !meshes })
      timeout = setTimeout(fallback, 8000)
    } catch {
      fallback()
    }
  }
  let entries
  return {
    change(world, nextVeil, upload) {
      entries = world.entries.slice()
      phase = world.act
      showMap = upload
      if (nextVeil !== veil) {
        prepare(nextVeil)
        if (!maps.has(phase)) upload(null)
      } else if (maps.has(phase)) upload(maps.get(phase))
      else if (!worker) fallback()
      else upload(null)
    },
    ready: () => first,
    info: () => ({ maps: maps.size, meshes: meshes ? Object.keys(meshes).length : 0 }),
    index: (name) => meshes?.[name],
  }
}
