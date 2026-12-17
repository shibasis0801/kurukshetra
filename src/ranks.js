// Static people share ten draw groups. No actor simulation or player state
// crosses into Wasm. The slower cell path remains available without SIMD.
export async function ranks(bytes) {
  if (typeof WebAssembly === 'undefined' || !WebAssembly.validate(bytes)) return null
  const { instance } = await WebAssembly.instantiate(bytes)
  const api = instance.exports
  const heap = api.memory.buffer
  const capacity = api.limit()
  const records = new Float32Array(heap, api.records(), capacity * 12)
  const kind = new Uint8Array(heap, api.types(), capacity)
  const planes = new Float32Array(heap, api.camera(), 24)
  const lengths = new Uint32Array(heap, api.lengths(), api.groupCount())
  const packed = new Float32Array(heap, api.output(), capacity * 24)
  const ids = new Uint16Array(heap, api.ids(), capacity)
  const report = { indexed: 0, visible: 0, uploads: 0, groups: 0 }
  return {
    report,
    packed,
    lengths,
    ids,
    index(entries) {
      let n = 0
      for (const e of entries) {
        if (e.mobile || e.hidden) continue
        const k = e.model || e.kind
        if (k !== 'guard' && k !== 'carrier') continue
        if (n >= capacity) {
          n = 0
          break
        }
        records.set(e.data, n * 12)
        kind[n++] = +(k === 'carrier')
      }
      report.indexed = api.indexField(n)
      return report.indexed > 0
    },
    visible(frustum, eye, far, lod, advance, pressure) {
      for (let i = 0; i < 6; i++) {
        const p = frustum.planes[i]
        p.normal.toArray(planes, i * 4)
        planes[i * 4 + 3] = p.constant
      }
      // Matches material mode 80 in light.js. Stagger ranges from 0 to 4 s.
      // Keep both flanks, including their full morale shift, inside the bounds.
      const lo = 8.45 * (1 - Math.exp(-Math.max(0, advance - 4) * 0.156))
      const hi = 8.45 * (1 - Math.exp(-advance * 0.156))
      const phase = Math.min(1, Math.max(0, (advance - 2) / 7))
      const slack = (hi - lo) * 0.5 + phase * phase * (3 - 2 * phase) * (1.98 + 3.85 * Math.abs(pressure))
      const dirty = api.cull(eye.x, eye.y, eye.z, far, lod, (lo + hi) * 0.5, slack)
      report.uploads = report.groups = report.visible = 0
      for (let i = 0; i < lengths.length; i++) {
        report.visible += lengths[i]
        if (lengths[i]) {
          report.groups++
          if (dirty & (1 << i)) report.uploads++
        }
      }
      return dirty
    },
  }
}
