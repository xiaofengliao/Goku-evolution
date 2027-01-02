import { field } from './fields.ts'
import { relief, passage } from './ridges.ts'
import { addOutcrops, spaceFor, thinCherries } from './groves.ts'
import { landmarkScale, sizeBag } from './scale.ts'
import {
  bridges,
  lakes,
  limits,
  midX,
  midZ,
  orbs,
  destinations,
  rivers,
  scale,
  shoreline,
  sites,
  spawn,
  trails,
  type Point,
} from './plan.ts'
export { bridges, limits, midX, midZ, sites, spawn, type Point }
const { abs, sin, cos, hypot, max, min } = Math
export const clamp = (n: number, lo: number, hi: number) => max(lo, min(n, hi))
export function smooth(a: number, b: number, n: number) {
  const t = clamp((n - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export function seed(n: number) {
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0
    return n / 4294967296
  }
}

const sea = field([shoreline], true, 10)
const main = field([rivers[0]], false, 10)
const tributary = field([rivers[1]], false, 10)
const roads = field(trails, false, 7)
export const lake = field(lakes, true, 8)
export const coast = (x: number, z: number) => -sea(x, z)
export const bank = (x: number, z: number) => min(main(x, z) - 2.64, tributary(x, z) - 1.92)
export const dry = (x: number, z: number) => min(coast(x, z), bank(x, z), lake(x, z))
export const house = { x: spawn.x - 1.3, z: spawn.z - 4.7 }
export const shrine = sites[1]
export const rise = 1.62

// Biome boundaries follow the two channels, peninsulas and the lower
// shoulder of the snow range. The lookup also drives decoration and the atlas.
export function zone(x: number, z: number) {
  const u =
    850 +
    (x - midX) / (scale * (1 - 0.46 * ((z - midZ) / limits.z) ** 2)) +
    7 * sin(z * 0.34) +
    5 * cos(x * 0.55)
  const v = 475 + ((z - midZ) * 152) / (0.24 * limits.z) + 7 * sin(x * 0.39) + 4 * sin(z * 0.67)
  if (v > 655 && u > 987 && v > (u < 1110 ? 695 - 0.35 * (u - 987) : u < 1240 ? 650 : 687)) return 8
  if (u > 1000 && v < 380 + 0.17 * (u - 1200)) return 2
  if (u > 1020 && v > 310) return 5
  if (u < 545 && v < 235 + 50 * cos(0.008 * (u - 245))) return 0
  if (v < 265 && u >= 545) return 1
  if (u < 320 && v < 704) return 3
  if (u < 520 && v > 755) return 6
  if (v > 642) return 7
  if (u < 644 && v > 300) return 9
  return 4
}
export function plaza(x: number, z: number) {
  const p = sites[zone(x, z)]
  return max(abs(x - p.x), abs(z - p.z + 2))
}
export function trail(x: number, z: number) {
  // Only mark constrained passages. Keep open travel corridors in the tree layout.
  const road = passage(x, z) || crossing(x, z, 2) ? roads(x, z) - 1.17 : 7
  const pad = plaza(x, z)
  const d = pad < 7 ? min(road, pad - 3.65) : road
  return max(d, relief(x, z) + 0.42)
}

export type Bridge = (typeof bridges)[number]
export const deckLength = 4.8
export function localBridge(b: Bridge, x: number, z: number) {
  const dx = x - b.x,
    dz = z - b.z
  return { along: dx * b.dx + dz * b.dz, across: dz * b.dx - dx * b.dz }
}
export function onBridge(b: Bridge, along: number, across = 0) {
  return { x: b.x + b.dx * along - b.dz * across, z: b.z + b.dz * along + b.dx * across }
}
export function crossing(x: number, z: number, margin = 0) {
  for (const b of bridges) {
    if (abs(x - b.x) > 6 + margin || abs(z - b.z) > 6 + margin) continue
    const { along, across } = localBridge(b, x, z)
    if (abs(along) <= deckLength + margin && abs(across) <= 1.31 + margin) return b
  }
}
export const deck = (u: number) => 0.19 + 0.32 * cos((u * Math.PI) / (2 * deckLength))

// Stone steps ascend the terrace of the northern shrine. The camera
// follows the continuous ramp. Only the boots use the actual treads.
export function steps(z: number) {
  return clamp(1 - (z - shrine.z) / 6, 0, 1)
}
export function height(x: number, z: number) {
  const d = dry(x, z)
  if (d <= 0) return max(-1.7, d * 0.46)
  const slope = smooth(1.8, 10, d)
  const roll = 0.68 * sin(0.119 * x + 0.056 * z) * cos(0.097 * z) + 0.55 * cos(0.23 * z - 0.17 * x)
  let hills = slope * (0.23 + 0.48 * smooth(0.25, 1.22, roll))
  if (hills > 0) {
    const pad = plaza(x, z)
    hills *= smooth(5.8, 10, pad) * smooth(13, 22, hypot(x - spawn.x, z - spawn.z))
  }
  const ux = abs(x - shrine.x),
    v = z - shrine.z
  const hill = ux < 15 && v > -19 && v < 6 ? rise * steps(z) * smooth(15, 5, ux) * smooth(-19, -9, v) : 0
  const land = 0.19 * smooth(0, 1.35, d) + hills + hill + max(0, relief(x, z))
  // Level the land at each abutment, including on the outside of a bend.
  const b = crossing(x, z, 1.6)
  if (!b) return land
  const { along, across } = localBridge(b, x, z)
  const pad = max(abs(abs(along) - deckLength), abs(across) - 0.95)
  return land + (0.19 - land) * smooth(1.32, 0.17, pad)
}
export function floor(x: number, z: number) {
  const b = crossing(x, z)
  if (b) return deck(localBridge(b, x, z).along)
  const t = steps(z)
  if (abs(x - shrine.x) < 1.36 && t > 0 && t < 1) return height(x, z) + (Math.ceil(t * 18) / 18 - t) * rise
  return height(x, z)
}
export const immersed = (x: number, z: number) => max(0, -floor(x, z))
export function region(x: number, z: number) {
  const structure = passage(x, z) ?? crossing(x, z)
  if (structure) return structure.name
  if (coast(x, z) < 3.4) return '白沙海岸'
  if (lake(x, z) < 2.1) return '镜湖浅滩'
  if (abs(x - shrine.x) < 1.5 && steps(z) > 0 && steps(z) < 1) return '青苔石阶'
  return sites[zone(x, z)].name
}
export interface Tree extends Point {
  size: number
  variety: number
}
export interface Rock extends Point {
  rx: number
  rz: number
  h: number
  spire?: boolean
  tier?: number
  passable?: boolean
  outcrop?: boolean
}
export const trees: Tree[] = []
export const stones: Rock[] = []
export const fences = [-1, 1].flatMap((side) => [
  { x: house.x + side * 2.56, z: house.z + 1.92, length: 2.62 },
  { x: house.x + side * 4.46, z: house.z - 1.67, length: 2.9 },
])

// The same footprints reserve building foundations, exclude trees and
// rocks, and block player movement.
export const buildings: (Point & { w: number; d: number })[] = []
for (const [i, site] of sites.entries()) {
  if (i === 7) continue
  const { x, z } = site
  if (i === 9) {
    buildings.push({ x: x - 1, z: z - 4, w: 1.81, d: 1.4 })
  } else if (i === 3 || i === 2 || i === 4) {
    for (const sign of [-1, 1])
      buildings.push({
        x: x + sign * (i === 4 ? 4.5 : 3) * landmarkScale,
        z: z - 4 + landmarkScale,
        w: (i === 2 ? 1.45 : 0.65) * landmarkScale,
        d: (i === 2 ? 1.48 : 0.68) * landmarkScale,
      })
  } else
    buildings.push({
      x,
      z: z - 4,
      w: (i === 8 ? 3.5 : i === 1 ? 3 : 2.25) * landmarkScale,
      d: (i === 8 ? 3.3 : i === 1 ? 2.85 : 2.2) * landmarkScale,
    })
}

function populate() {
  const rand = seed(713),
    treeSize = sizeBag(seed(47)),
    rockSize = sizeBag(seed(89)),
    spireSize = sizeBag(seed(90))
  const reserved = [...destinations, ...orbs]
  const open = ({ x, z }: Point, r: number) =>
    dry(x, z) > r + 0.88 &&
    relief(x, z) < -r - 0.42 &&
    !passage(x, z) &&
    !crossing(x, z, 2) &&
    roads(x, z) > r + 1.59 &&
    plaza(x, z) > 5.25 + r &&
    reserved.every((p) => abs(x - p.x) > r + 1.9 || abs(z - p.z) > r + 1.9)
  // Deliberate framing of the starting cottage, with a clear run to either fork.
  for (const [u, v, size, variety] of [
    [-6, -4, 0.75, 3],
    [6.6, -5.4, 0.75, 1],
    [-4.7, -6.8, 0.5, 0],
    [4, -8.2, 0.625, 3],
    [-8.3, 2.6, 0.5, 0],
    [7.8, 3.1, 0.625, 3],
    [-6.9, 3.4, 0.375, 1],
    [10.6, 1.6, 0.375, 1],
    [-8, -8, 0.5, 6],
    [-3, -9, 0.375, 3],
    [8.9, -6.2, 0.375, 0],
  ])
    trees.push({ x: spawn.x + u, z: spawn.z + v, size, variety })
  for (let u = midX - limits.x; u < midX + limits.x; u += 3.98)
    for (let v = midZ - limits.z; v < midZ + limits.z; v += 3.98) {
      const x = u + 1.55 * (rand() - 0.5),
        z = v + 1.55 * (rand() - 0.5)
      if (!open({ x, z }, 0.91) || hypot(x - spawn.x, z - spawn.z) < 10.15) continue
      const i = zone(x, z)
      const density = 0.49 + 0.2 * sin(0.19 * x + 0.21 * z) + 0.18 * cos(0.31 * x - z * 0.17)
      const bluff = i === 0 || i === 2
      if (rand() < (bluff ? 0.32 : 0.125)) {
        const spire = bluff && rand() < 0.62
        const tier = spire ? spireSize() : rockSize()
        const rx = tier * (spire ? 1.39 + 0.73 * rand() : 0.43 + 0.96 * rand())
        if (rx > 0.91 && !open({ x, z }, rx)) continue
        stones.push({
          x,
          z,
          rx,
          rz: rx * (0.76 + 0.24 * rand()),
          h: spire ? tier * (3.7 + rand() * 5.1) : rx * (0.55 + 0.71 * rand()),
          tier,
          spire,
          passable: !spire && (tier === 0.25 || rx < 0.26),
        })
      } else if (rand() < density * [1.25, 1.05, 0.21, 1.47, 1, 0.84, 0.99, 1.1, 0.8, 1.08][i]) {
        const variety = [7, 6, 8, 4, -1, 10, 9, -1, 11, -1][i]
        trees.push({
          x,
          z,
          size: treeSize(),
          variety: variety < 0 ? [0, 1, 2, 3, 5, 6][Math.floor(rand() * 6)] : variety,
        })
      }
    }
  const extras = thinCherries(trees)
  function scatter(district: number, r: number, count: number, place: (p: Point, i: number) => void) {
    const center = sites[district]
    for (let n = 0; n < 1800 && count > 0; n++) {
      const p = { x: center.x + rand() * 184 - 92, z: center.z + rand() * 156 - 78 }
      if (zone(p.x, p.z) === district && open(p, r) && spaceFor(p, r, trees, stones)) place(p, --count)
    }
  }
  for (const [i, count] of [
    [3, extras],
    [5, 470],
  ])
    scatter(i, 0.61, count, (p, k) =>
      trees.push({ ...p, size: k % 3 ? 0.25 : 0.375, variety: i === 3 ? 4 : 10 }),
    )
  for (const tier of [0.25, 0.375]) {
    const group = stones.filter((p) => p.spire && p.tier === tier && zone(p.x, p.z) === 2)
    scatter(2, 0.85, Math.round(group.length * (tier === 0.25 ? 1 : 0.5)), (p, j) =>
      stones.push({ ...group[j], ...p }),
    )
  }
  addOutcrops(
    trees,
    stones,
    720,
    rand,
    () => ({ x: midX + (rand() * 2 - 1) * limits.x, z: midZ + (rand() * 2 - 1) * limits.z }),
    open,
  )
}
populate()
