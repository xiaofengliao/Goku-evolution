import { field, ribbon } from './fields.ts'
import { ridges, tunnels } from './plan.ts'

const { min, max, abs, sin, cos } = Math
export const halfWidth = 2
const rock = field(
  ridges.map((line) => ribbon(line, 20)),
  true,
  32,
)

function lane(x: number, z: number, t: (typeof tunnels)[number]) {
  const u = x - t.x,
    v = z - t.z
  return abs(u * t.dx + v * t.dz) < t.length ? abs(v * t.dx - u * t.dz) : Infinity
}
export function passage(x: number, z: number) {
  return tunnels.find((t) => lane(x, z, t) < halfWidth + 0.8)
}
export function relief(x: number, z: number) {
  const depth = -rock(x, z)
  if (depth < -2.5) return depth
  // Texture the cliff faces without moving the foot of the mountain.
  const crags =
    0.41 * sin(x * 1.18 + z * 0.78) +
    0.34 * cos(z * 1.31 - x * 0.59) +
    0.18 * sin(x * 2.84 - z * 1.2) +
    0.11 * cos(z * 3.27 + x * 2.62)
  // Steep foothills turn into rolling spines on the wider parts of the range.
  const spine = sin(x * 0.22 + z * 0.31) * cos(z * 0.19 - x * 0.17) + 0.52 * cos(z * 0.53 - x * 0.32)
  const shoulder = min(6, max(0, depth))
  let h =
    depth <= 0
      ? depth
      : shoulder * 0.72 +
        (depth - shoulder) * 0.108 +
        crags * min(1, depth / 2, 3 / depth) +
        spine * 0.56 * min(1, depth / 8)
  for (const t of tunnels) h = min(h, (lane(x, z, t) - halfWidth) * 2.45)
  return h
}
