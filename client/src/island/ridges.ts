// Each station specifies a point on the spine, half-width and local relief.
// Terrain, object placement, collision and charts use the same profile.
type Station = [number, number, number, number]
const chains: Station[][] = [
  [
    [-72, -66, 3.6, 4.1],
    [-62, -65, 5.8, 7.2],
    [-54, -68, 4, 4.7],
    [-45, -68, 5.2, 6.1],
    [-36, -68, 4.6, 5.1],
    [-29, -64, 5.6, 7.8],
    [-30, -54, 4.6, 6.2],
    [-25, -48, 3.8, 4.8],
  ],
  [
    [25, -81, 3.2, 4.3],
    [32, -74, 5.1, 6.6],
    [39, -72, 4.2, 4.9],
    [48, -67, 5.8, 8.3],
    [48, -58, 4.9, 6.9],
    [45, -49, 3.3, 4.6],
  ],
  [
    [-108, -113, 3.8, 4.4],
    [-100, -117, 5.3, 7.8],
    [-91, -114, 4.3, 5.5],
    [-81, -115, 5.2, 6.9],
    [-71, -119, 4, 5.5],
    [-70, -129, 4.5, 7.2],
    [-63, -136, 3.4, 4.8],
  ],
]
const { min, max, abs, sin, cos, hypot } = Math
export const tunnel = { x: -45, z: -68, halfWidth: 1.95 }
export const lookout = { x: tunnel.x, z: tunnel.z + 8, name: '穿云隧道' }
const segments = chains.flatMap((chain) =>
  chain.slice(1).map(([u, v, b, k], i) => {
    const [x, z, r, h] = chain[i]
    const dx = u - x,
      dz = v - z
    const pad = max(r, b) + 4
    return {
      x,
      z,
      dx,
      dz,
      r,
      h,
      dr: b - r,
      dh: k - h,
      length2: dx * dx + dz * dz,
      west: min(x, u) - pad,
      east: max(x, u) + pad,
      north: min(z, v) - pad,
      south: max(z, v) + pad,
    }
  }),
)

// Positive within a ridge. Negative values near its foot are used to
// keep the edges of stones and trunks out of the cliff and the passage.
export function relief(x: number, z: number) {
  if (z > -40 || (x > -17 && x < 17) || x > 59) return -4
  let raw = -4
  for (const s of segments) {
    if (x < s.west || x > s.east || z < s.north || z > s.south) continue
    const u = x - s.x,
      v = z - s.z
    const t = max(0, min(1, (u * s.dx + v * s.dz) / s.length2))
    const width = s.r + t * s.dr
    const ratio = 1 - hypot(u - t * s.dx, v - t * s.dz) / width
    raw = max(raw, (s.h + s.dh * t) * ratio)
  }
  if (raw < -2.5) return raw
  const crags =
    0.41 * sin(x * 1.18 + z * 0.78) +
    0.34 * cos(z * 1.31 - x * 0.59) +
    0.18 * sin(x * 2.84 - z * 1.2) +
    0.11 * cos(z * 3.27 + x * 2.62)
  let h = raw + crags
  if (abs(z - tunnel.z) < 10) h = min(h, (abs(x - tunnel.x) - tunnel.halfWidth) * 2.45)
  return h
}
export function inPass(x: number, z: number) {
  return abs(x - tunnel.x) < tunnel.halfWidth + 0.8 && abs(z - tunnel.z) < 10
}
