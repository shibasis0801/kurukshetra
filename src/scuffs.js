// Contact marks live in world space, even as the 24 metre sole map slides.
// Keep the simulation random stream and the combat clock independent of VFX.
export function scuffs() {
  const prints = Array.from({ length: 40 }, () => ({ at: -Infinity }))
  let cursor = 0
  function reset() {
    for (const p of prints) p.at = -Infinity
    cursor = 0
  }
  function plant(time, x, y, z, heading, force, side) {
    const p = prints[cursor++ % prints.length]
    p.at = time
    p.x = x
    p.y = y
    p.z = z
    p.dx = -Math.sin(heading)
    p.dz = -Math.cos(heading)
    p.force = force
    p.side = side ? 1 : -1
  }
  function stamp(time, area, shade) {
    for (const p of prints) {
      const age = time - p.at
      if (age < 0 || age >= 10) continue
      const x = p.x - area.x,
        z = p.z - area.y
      const edge = Math.min(x, z, 1 / area.z - x, 1 / area.z - z)
      if (edge < 0.2) continue
      const weight = Math.min(1, edge - 0.2, (10 - age) * 0.24) * p.force
      // Distinct heel, outside edge and wider ball of the foot.
      shade(x - 0.097 * p.dx, z - 0.097 * p.dz, 0.085, 0.085, 0.35 * weight)
      shade(x - 0.029 * p.side * p.dz, z + 0.029 * p.side * p.dx, 0.074, 0.074, 0.24 * weight)
      shade(x + 0.078 * p.dx, z + 0.078 * p.dz, 0.112, 0.112, 0.36 * weight)
    }
  }
  return { prints, plant, stamp, reset }
}
