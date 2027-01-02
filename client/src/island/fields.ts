import { limits, midX, midZ, point, type Line, type Point } from './plan.ts'

// Sample the sketch's cubic curves once. Terrain, navigation, and atlas
// queries then cost four lookups regardless of the number of bends.
export function spline(line: Line, closed = false) {
  const p = line.map(([x, z]) => point(x, z)),
    n = p.length
  const get = (i: number) => p[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))]
  const result = [{ ...p[0], knot: 0 }]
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
      result.push({ x: calc('x'), z: calc('z'), knot: i + t })
    }
  }
  return result
}

const west = midX - limits.x - 8,
  north = midZ - limits.z - 8
const cols = limits.x * 2 + 17,
  rows = limits.z * 2 + 17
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
      const left = max(0, ceil(min(a.x, b.x) - west - reach))
      const right = min(cols - 1, floor(max(a.x, b.x) - west + reach))
      const top = max(0, ceil(min(a.z, b.z) - north - reach))
      const bottom = min(rows - 1, floor(max(a.z, b.z) - north + reach))
      for (let j = top; j <= bottom; j++) {
        const z = north + j,
          v = z - a.z
        if (closed && z < a.z !== z < b.z) {
          const col = ceil(a.x + (dx * v) / dz - west)
          if (col < cols) parity[j * cols + max(0, col)] ^= 1
        }
        for (let k = left; k <= right; k++) {
          const u = west + k - a.x,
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
    const a = x - west,
      b = z - north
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

// Measure the two banks independently along the local normal. Sections
// meet at round end caps, so the end samples use the same radius on both sides.
export function ribbon(
  line: Line,
  section: (knot: number, distance: number, fraction: number) => [number, number],
) {
  const path = spline(line)
  const lengths = [0]
  for (let i = 1; i < path.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z))
  }
  const sides: [Line, Line] = [[], []]
  const caps: [Line, Line] = [[], []]
  for (let i = 0; i < path.length; i++) {
    const p = path[i],
      a = path[Math.max(i - 1, 0)],
      b = path[Math.min(i + 1, path.length - 1)]
    const angle = Math.atan2(b.z - a.z, b.x - a.x)
    const [left, right] = section(p.knot, lengths[i], lengths[i] / lengths.at(-1)!)
    const offset = (turn: number, r: number): [number, number] => [
      p.x + limits.x + r * Math.cos(angle + turn),
      p.z + limits.z + r * Math.sin(angle + turn),
    ]
    sides[0].push(offset(-Math.PI / 2, left))
    sides[1].push(offset(Math.PI / 2, right))
    if (i === 0 || i === path.length - 1) {
      for (let k = 1; k < 24; k++)
        caps[i === 0 ? 0 : 1].push(offset(((i === 0 ? 1 : -1) * Math.PI) / 2 + (k * Math.PI) / 24, left))
    }
  }
  return [...sides[0], ...caps[1], ...sides[1].reverse(), ...caps[0]]
}
