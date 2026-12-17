// The large cells also supply the shadow cameras. Their full contents must
// survive a turn away from the sun. Compact only the eye's instance lists.
export function fieldDraws(make, grow) {
  const lists = new Map()
  const report = { cells: 0, tested: 0, visible: 0, draws: 0, uploads: 0 }
  function begin() {
    report.cells = report.tested = report.visible = report.draws = report.uploads = 0
    for (const list of lists.values()) list.used = 0
  }
  function add(cell, model, order, planes) {
    const id = model.key * 4 + order
    let list = lists.get(id)
    if (!list) {
      const batch = make(model, 64, false, 12)
      batch.m.renderOrder = order
      list = { batch, ids: [], used: 0, dirty: false }
      lists.set(id, list)
    }
    const { batch, ids } = list
    const entries = cell.entries
    const radius = model.reach
    report.cells++
    report.tested += entries.length
    next: for (let i = 0; i < entries.length; i++) {
      const e = entries[i]
      // Enclose rotation about the local origin and vertex-shader movement.
      const r = radius * e.scale + (e.mode === 3 ? 1.75 : 0)
      for (let j = 0; j < 6; j++) {
        const p = planes[j],
          n = p.normal
        if (e.x * n.x + e.y * n.y + e.z * n.z + p.constant < -r) continue next
      }
      const at = list.used++
      if (ids[at] === e) continue
      if (at >= batch.cap) grow(batch, at + 1)
      batch.attr.array.set(e.data, at * 12)
      ids[at] = e
      list.dirty = true
    }
  }
  function finish() {
    for (const list of lists.values()) {
      const { batch, used } = list
      batch.visible = batch.m.visible = used > 0
      batch.n = batch.geom.instanceCount = used
      if (!used) continue
      report.draws++
      report.visible += used
      if (!list.dirty) continue
      batch.attr.clearUpdateRanges()
      batch.attr.addUpdateRange(0, used * 12)
      batch.attr.needsUpdate = true
      list.dirty = false
      report.uploads++
    }
  }
  function reset() {
    for (const list of lists.values()) list.ids.length = 0
  }
  return { begin, add, finish, reset, report }
}
