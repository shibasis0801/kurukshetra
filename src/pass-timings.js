// Loopback benchmark only. Never wait on a GPU query. Disjoint clocks
// invalidate every outstanding measurement.
export function passTimings(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const free = [],
    pending = []
  let samples,
    active,
    frame = 0,
    recording = false,
    sample = false,
    start = 0,
    discarded = 0
  function record(key, ms) {
    const list = (samples[key] ??= [])
    if (list.length < 20000) list.push(ms)
  }
  function flush() {
    if (!ext || !pending.length) return
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT)
    while (pending.length) {
      const q = pending[0]
      if (!disjoint && !gl.getQueryParameter(q.id, gl.QUERY_RESULT_AVAILABLE)) break
      pending.shift()
      if (disjoint) discarded++
      else if (q.owner === samples)
        record('gpu.' + q.name, gl.getQueryParameter(q.id, gl.QUERY_RESULT) / 1e6)
      q.owner = null
      free.push(q)
    }
  }
  function finish() {
    if (active) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      pending.push(active)
      active = null
    }
  }
  function begin() {
    if (!recording) return
    if (frame % 4 === 0) flush()
    sample = ext && frame % 17 === 0 && pending.length < 48
    frame++
    start = performance.now()
  }
  function boundary(name, next) {
    if (!recording) return
    finish()
    const now = performance.now()
    record('cpu.' + name, now - start)
    if (sample && next) {
      const q = free.pop() || { id: gl.createQuery() }
      if (q.id) {
        q.name = next
        q.owner = samples
        active = q
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q.id)
      }
    }
    start = now
  }
  function report() {
    recording = false
    finish()
    flush()
    const ms = {}
    for (const [name, times] of Object.entries(samples)) {
      times.sort((a, b) => a - b)
      const quantile = (p) => +times[Math.floor(p * (times.length - 1))].toFixed(3)
      ms[name] = { count: times.length, median: quantile(0.5), p95: quantile(0.95), p99: quantile(0.99) }
    }
    return { frames: frame, gpuTimer: !!ext, discarded, ms }
  }
  return {
    begin,
    boundary,
    report,
    reset() {
      samples = {}
      frame = discarded = 0
      recording = true
    },
  }
}
