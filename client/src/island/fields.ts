import { limits, midX, midZ, point, type Line, type Point } from './plan.ts'

// Sample the sketch's cubic curves once. Terrain, navigation, and atlas
// queries then cost four lookups regardless of the number of bends.
export function spline(line: Line, closed = false) {
  const p = line.map(([x, z]) => point(x, z)),
    n = p.length
  const get = (i: number) => p[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]
  const result: Point[] = [p[0]]
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const a = get(i - 1),
      b = get(i),
      c = get(i + 1),
      d = get(i + 2)
    const count = Math.max(6, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / 1.5))
    for (let j = 1; j <= count; j++) {
      const t = j / count,
        u = 1 - t,
        v = t * t * (3 - 2 * t)
      const calc = (k: keyof Point) =>
        b[k] + (c[k] - b[k]) * v + 0.46 * t * u * ((c[k] - a[k]) * u - (d[k] - b[k]) * t)
      result.push({ x: calc('x'), z: calc('z') })
    }
  }
  return result
}

const west = midX - limits.x - 8,
  north = midZ - limits.z - 8
const cols = limits.x * 4 + 33,
  rows = limits.z * 4 + 33
const { min, max, ceil, floor, sqrt } = Math

// Narrow-band distance field, in tiles. Closed outlines use even/odd
// crossings for the sign so a concave bay never gets filled in.
export function field(lines: Line[], closed: boolean, reach: number) {
  const data = new Float32Array(cols * rows).fill(reach * reach)
  const parity = new Uint8Array(closed ? data.length : 0)
  for (const line of lines) {
    const pts = spline(line, closed)
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i],
        dx = b.x - a.x,
        dz = b.z - a.z
      const inv = 1 / (dx * dx + dz * dz || 1)
      const left = max(0, ceil((min(a.x, b.x) - west - reach) * 2))
      const right = min(cols - 1, floor((max(a.x, b.x) - west + reach) * 2))
      const top = max(0, ceil((min(a.z, b.z) - north - reach) * 2))
      const bottom = min(rows - 1, floor((max(a.z, b.z) - north + reach) * 2))
      for (let j = top; j <= bottom; j++) {
        const z = north + j / 2,
          v = z - a.z
        if (closed && z < a.z !== z < b.z) {
          const col = ceil((a.x + (dx * v) / dz - west) * 2)
          if (col < cols) parity[j * cols + max(0, col)] ^= 1
        }
        for (let k = left; k <= right; k++) {
          const u = west + k / 2 - a.x,
            t = min(1, max(0, (u * dx + v * dz) * inv))
          const index = j * cols + k
          data[index] = min(data[index], (u - t * dx) ** 2 + (v - t * dz) ** 2)
        }
      }
    }
  }
  for (let j = 0; j < rows; j++) {
    let inside = 0
    for (let i = j * cols; i < (j + 1) * cols; i++) {
      if (closed) inside ^= parity[i]
      data[i] = (inside ? -1 : 1) * sqrt(data[i])
    }
  }
  return (x: number, z: number) => {
    const a = (x - west) * 2,
      b = (z - north) * 2
    if (a < 0 || b < 0 || a > cols - 1 || b > rows - 1) return reach
    const i = min(cols - 2, floor(a)),
      j = min(rows - 2, floor(b)),
      k = j * cols + i
    const u = a - i,
      v = b - j
    return (
      (1 - v) * ((1 - u) * data[k] + u * data[k + 1]) +
      v * ((1 - u) * data[k + cols] + u * data[k + cols + 1])
    )
  }
}
