import { exp, sin, cos, min, max } from './base.js'

export function footprints(list) {
  const side = 2048,
    dat = new Uint8Array(side * side).fill(255)
  for (const e of list) {
    if (e.kind === 'tuft' || e.kind === 'rock') continue
    let w = 0.45,
      h = 0.416
    if (e.kind === 'elephant') {
      w = 2.49
      h = 1.34
    }
    if (e.kind === 'tree') {
      w = 4.3
      h = 3.4
    }
    if (e.kind === 'horse' || e.kind === 'wagon' || e.kind === 'ruin') {
      w = 1.67
      h = 1.08
    }
    if (e.kind === 'awning') {
      w = 3.75
      h = 3.56
    }
    if (e.tilt || e.kind === 'cover') h *= 2.93
    const cx = (e.x + 256) * 4,
      cz = (e.z + 256) * 4,
      s = sin(e.yaw),
      c = cos(e.yaw),
      r = Math.ceil(6 * max(w, h))
    for (let z = max(0, ~~cz - r); z <= min(side - 1, ~~cz + r); z++)
      for (let x = max(0, ~~cx - r); x <= min(side - 1, ~~cx + r); x++) {
        const a = x + 0.5 - cx,
          b = z + 0.5 - cz,
          d = ((a * c - b * s) / w) ** 2 + ((a * s + b * c) / h) ** 2
        if (d < 34) dat[x + z * side] *= 1 - 0.61 * exp(-d * 0.118)
      }
  }
  return dat
}
