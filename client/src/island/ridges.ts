import { point, ridges, scale, tunnels } from './plan.ts'

const { min, max, abs, sin, cos, sqrt } = Math
export const halfWidth = 2
export function passage(x: number, z: number) {
  return tunnels.find((t) => {
    const u = abs(x - t.x),
      v = abs(z - t.z)
    return (t.eastWest ? u : v) < t.length && (t.eastWest ? v : u) < halfWidth + 0.8
  })
}

// Broad-phase bounds avoid walking every segment on every terrain sample.
const chains = ridges.map((line, index) => {
  const points = line.map(([x, z, r]) => ({ ...point(x, z), r: r * scale }))
  const pad = max(...points.map((p) => p.r)) + 5
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z)
  return {
    left: min(...xs) - pad,
    right: max(...xs) + pad,
    top: min(...zs) - pad,
    bottom: max(...zs) + pad,
    segments: points.slice(1).map((b, i) => {
      const a = points[i],
        dx = b.x - a.x,
        dz = b.z - a.z
      return { ...a, dx, dz, dr: b.r - a.r, inv: 1 / (dx * dx + dz * dz) }
    }),
    factor: index === 2 ? 1.04 : index >= 6 ? 0.77 : 0.72,
  }
})

export function relief(x: number, z: number) {
  let raw = -5
  for (const c of chains) {
    if (x < c.left || x > c.right || z < c.top || z > c.bottom) continue
    for (const s of c.segments) {
      const u = x - s.x,
        v = z - s.z,
        t = min(1, max(0, (u * s.dx + v * s.dz) * s.inv))
      raw = max(raw, (s.r + t * s.dr - sqrt((u - t * s.dx) ** 2 + (v - t * s.dz) ** 2)) * c.factor)
    }
  }
  if (raw < -2.5) return raw
  const crags =
    0.41 * sin(x * 1.18 + z * 0.78) +
    0.34 * cos(z * 1.31 - x * 0.59) +
    0.18 * sin(x * 2.84 - z * 1.2) +
    0.11 * cos(z * 3.27 + x * 2.62)
  let h = min(7.4, raw + crags)
  for (const t of tunnels) {
    const u = abs(x - t.x),
      v = abs(z - t.z)
    if ((t.eastWest ? u : v) < t.length) h = min(h, ((t.eastWest ? v : u) - halfWidth) * 2.45)
  }
  return h
}
