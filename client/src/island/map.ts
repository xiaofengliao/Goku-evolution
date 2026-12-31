import { relief, inPass, tunnel } from './ridges.ts'
import { addOutcrops, spaceFor, thinCherries } from './groves.ts'
import { landmarkScale, sizeBag } from './scale.ts'

// One world unit is one logical tile. Z increases toward the bottom of the map.
export interface Point {
  x: number
  z: number
}
export const spawn = { x: 3, z: 1.05 }
// The old clearing is on the south side. Keep all its world coordinates.
export const limits = { x: 120, z: 95 }
export const midZ = -63
export const sites = [
  { x: -82, z: -128, name: '霜松雪岭' },
  { x: 13, z: -130, name: '星泉古殿' },
  { x: 84, z: -124, name: '赤霞石林' },
  { x: -85, z: -62, name: '绯樱庭' },
  { x: 15, z: -72, name: '云顶武场' },
  { x: 83, z: -63, name: '风车原野' },
  { x: -84, z: 5, name: '潮汐湾' },
  { ...spawn, name: '溪畔小径' },
  { x: 85, z: 4, name: '烬火荒原' },
]
export function zone(x: number, z: number) {
  const longitude = x + 5 * sin(z * 0.136)
  const latitude = z + 6 * sin(x * 0.09)
  return (longitude < -42 ? 0 : longitude > 43 ? 2 : 1) + (latitude < -99 ? 0 : latitude < -32 ? 3 : 6)
}
export const basins = [
  [-50, -99, 21, 11],
  [-94, -90, 10, 15],
  [43, -98, 12, 19],
  [91, -31, 17, 9],
  [-60, -34, 13, 12],
  [-6, -139, 14, 5],
  [-99, 10, 8, 13],
  [58, 13, 12, 8],
  [62, -53, 8, 6],
]
export function lake(x: number, z: number) {
  let d = 20
  for (const [cx, cz, w, h] of basins) {
    const u = abs(x - cx),
      v = abs(z - cz)
    if (u > 2.5 * w || v > 2.5 * h) continue
    d = min(d, (Math.sqrt((u / w) ** 2 + (v / h) ** 2) - 1) * min(w, h))
  }
  return d >= 10 ? 10 : d + 0.63 * sin(0.62 * x + 0.32 * z) + 0.42 * cos(z * 0.8 - 0.13 * x)
}
// Positive on land. Round the headlands and carve bays into the coast.
function coastDistance(x: number, z: number) {
  const u = abs(x) - 91,
    v = abs(z - midZ) - 66
  return 26 - min(max(u, v), 0) - Math.sqrt(max(0, u) ** 2 + max(0, v) ** 2)
}
export function coast(x: number, z: number) {
  return (
    coastDistance(x, z) +
    1.8 * sin(0.14 * x + z * 0.21) +
    1.16 * cos(0.32 * z - 0.23 * x) +
    0.6 * sin(x * 0.4 + z * 0.57)
  )
}
export const house = { x: 9.3, z: -2.6 }
export const stairsX = -8
export const falls = -2
export const lip = -6
export const bridge = 11
export const rise = 2.1
const { abs, sin, cos, hypot, max, min } = Math
export const clamp = (n: number, lo: number, hi: number) => max(lo, min(n, hi))
export function smooth(a: number, b: number, n: number) {
  const t = clamp((n - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export function river(z: number) {
  if (z < -13) return falls + smooth(-13, -36, z) * (6.1 * sin(0.077 * z) + 2.5 * sin(0.195 * z))
  const t = max(0, z - lip)
  return (
    falls +
    (0.84 * sin(t * 0.61) - 0.82 * sin(t * 0.26) + 1.06 * sin(t * 0.31)) * smooth(0, 3, t) +
    smooth(5, 17, z) * 2.6
  )
}
export function width(z: number) {
  if (z < -15) return 1.67 + 0.28 * cos(z * 0.55) + 0.24 * sin(z * 0.23)
  return 1.46 + 0.23 * cos(z * 1.39) + 1.13 * Math.exp(-((z + 3.45) ** 2) / 5) + 0.55 * sin(0.41 * z + 0.9)
}
export function bank(x: number, z: number) {
  return max(abs(x - river(z)) - width(z), -145 - z)
}
export function steps(z: number) {
  return clamp((-z - 1.2) / 6, 0, 1)
}
// A flat wading area, a plunge pool, and a dry crossing over the southern bend.
export const bridges = [bridge, -34, -76, -126]
export function crossing(z: number) {
  return z > 0 ? bridge : z > -55 ? -34 : z > -101 ? -76 : -126
}
export function inBridge(x: number, z: number) {
  const at = crossing(z)
  return abs(z - at) <= 1.12 && abs(x - river(at)) < 3.82
}
export function ford(z: number) {
  return smooth(2, 0.35, min(abs(z - 1.4), abs(z + 55), abs(z + 107)))
}
export function plaza(x: number, z: number) {
  const i = zone(x, z),
    site = sites[i]
  return i === 7 ? 100 : Math.max(abs(x - site.x), abs(z - site.z + 2))
}
export function height(x: number, z: number) {
  // Keep a cliff at the waterfall but ease the walkable flanks over a
  // broader ramp. Level meadows separate the low, scattered knolls.
  const slope = smooth(9.5, 15, abs(x))
  const crest = smooth(-5.15 + slope * 6, -6.35 - slope * 6, z)
  const stairs = 1 - smooth(1.27, 2.43, abs(x - stairsX))
  const hill = rise * (crest * (1 - stairs) + steps(z) * stairs)
  const rolling =
    0.32 *
    smooth(0.18, 1.18, 0.7 * sin(0.32 * x + 0.14 * z) * cos(0.32 * z) + 0.65 * sin(0.17 * z - 0.2 * x)) *
    smooth(10, 17, abs(x) + 0.38 * abs(z))
  const d = bank(x, z)
  const shallows = ford(z)
  const pool = smooth(-0.7, -2.8, z) * smooth(-6.2, -5.1, z)
  const bed = -0.72 + 0.49 * shallows - 0.7 * pool + 0.17 * smooth(-12, -6, z) * (1 - shallows)
  const beach = smooth(-0.85, 0.94, d)
  const outer = smooth(19, 33, max(abs(x), abs(z)))
  const broad = 0.79 * sin(0.119 * x + 0.056 * z) * cos(z * 0.097) + 0.55 * cos(0.23 * z - 0.17 * x)
  // Leave level ground between the riverbank and scattered low hills.
  const hills = smooth(1.8, 11, d) * outer * (0.3 + 0.46 * smooth(0.31, 1.34, broad))
  const terrain = hill + (0.19 + rolling * (1 - outer)) * beach + bed * (1 - beach)
  let y = terrain + hills
  if (outer > 0) {
    const rim = lake(x, z)
    const level = z < -13 ? rise : 0
    if (rim < 6) y += smooth(6, 2, rim) * min(0, level + 0.025 + max(-0.9, 0.145 * rim) - y)
    const edge = coast(x, z)
    // A broad beach rises from sea level to the upland plateau. Keep
    // enough height at the headwaters so the upper river stays contained.
    if (edge < 21) {
      // Keep the coves at the tideline, easing their ripples out inland.
      const inland = edge + smooth(0, 12, edge) * (coastDistance(x, z) - edge)
      const beachHeight = 0.02 + 0.14 * min(0, edge) + 3.08 * smooth(-1, 17, inland)
      const headwaters = smooth(17, 11, abs(x)) * smooth(-125, -134, z) * smooth(-148, -145, z)
      const lakeside = level > 0 ? smooth(8, 1, rim) * smooth(0, 8, edge) : 0
      y = min(y, beachHeight + max(headwaters, lakeside) * max(0, rise + 0.2 - beachHeight))
    }
    const pad = plaza(x, z)
    if (pad < 11) y += smooth(11, 6, pad) * (level + 0.49 - y)
    const at = crossing(z)
    const approach = abs(x - river(at))
    if (at < 0 && abs(z - at) < 2.3 && approach > 2.4) {
      const weight = smooth(2.4, 3.55, approach) * smooth(6, 4, approach) * smooth(2.3, 1.12, abs(z - at))
      y += (rise + 0.21 - y) * weight
    }
  }
  const foundation = smooth(4.6, 3.1, max(abs(x - house.x) * 0.77, abs(z - house.z)))
  return y * (1 - foundation) + 0.19 * foundation + max(0, relief(x, z))
}
export function floor(x: number, z: number) {
  if (inBridge(x, z)) {
    const at = crossing(z)
    return water(at) + 0.21 + 0.22 * cos((x - river(at)) * 0.41)
  }
  if (abs(x - stairsX) < 1.36 && steps(z) > 0 && steps(z) < 1)
    return 0.23 + ((Math.floor(steps(z) * 18) + 1) * rise) / 18
  return height(x, z)
}
export function water(z: number) {
  return z <= lip ? rise : 0
}
export function immersed(x: number, z: number) {
  if ((abs(x) < 12 && bank(x, z) < 0.9) || (z < -13 && lake(x, z) < 0.5))
    return max(0, water(z) - floor(x, z))
  return max(0, -floor(x, z))
}
export function westTrail(x: number) {
  return 1.25 + 0.57 * cos(0.52 * x) + 0.4 * sin(0.31 * x) - min(0, x + 11) * 0.24
}
export function southTrail(z: number) {
  return 3 + 0.43 * z + 1.46 * sin((z - 1.4) * 0.62) - 0.6
}
export function northTrail(x: number) {
  return -11.7 + 1.52 * cos(0.4 * x)
}
function originalTrail(x: number, z: number) {
  const crossroads = abs(z - westTrail(x)) - 0.07
  const climb = max(abs(x - stairsX), z - 1.3, -12.6 - z)
  const downhill = max(abs(x - southTrail(z)) + 0.18, 0.8 - z)
  const woods = max(abs(x + 16.6 + 1.2 * sin(0.6 * z)), z - 13, -11 - z)
  const across = max(abs(z - bridge), x - 8, -18 - x)
  const local = min(
    max(crossroads, abs(x) - 25),
    climb,
    max(downhill, z - 20),
    woods,
    across,
    max(abs(z - northTrail(x)) + 0.12, abs(x) - 28),
  )
  const west = abs(x + 84 + 3 * sin(z * 0.16) + 2 * cos(z * 0.07))
  const east = abs(x - 84 + 4 * sin(z * 0.13))
  const spine = abs(x - 14 - 2.3 * sin(z * 0.14))
  const ridge = abs(x + 17 + 3 * sin(z * 0.13))
  const lanes = max(min(west, east, spine, ridge), z + 10 - 15 * smooth(30, 55, abs(x)), -137 - z)
  const way = min(
    abs(z + 126 + 3 * sin(x * 0.085)),
    abs(z + 76 + 12 * sin(x * 0.025) ** 2),
    abs(z + 34 + 2 * sin(x * 0.17)),
    max(abs(z - 3 - 2 * sin(0.19 * x)), 20 - abs(x)),
  )
  const paths = min(lanes, max(way, abs(x) - 94), local)
  return min(paths - 1.07, plaza(x, z) - 4.7)
}
export function trail(x: number, z: number) {
  const pass = max(abs(x - tunnel.x) - 1.35, abs(z - tunnel.z) - 12)
  return min(pass, max(originalTrail(x, z), relief(x, z) + 0.48))
}
export function region(x: number, z: number) {
  if (inPass(x, z)) return '穿云隧道'

  if (inBridge(x, z) && z < 0) return z < -100 ? '星泉桥' : z < -50 ? '云门桥' : '双松桥'
  if (abs(x) > 27 || z < -24 || z > 20) {
    if (coast(x, z) < 4.2) return '白沙海岸'
    if (lake(x, z) < 2.7) return '镜湖浅滩'
    return sites[zone(x, z)].name
  }
  if (z < -6.7) return x < 0 ? '听瀑山径' : '云杉高地'
  if (inBridge(x, z)) return '南溪木桥'
  if (abs(x - river(z)) < width(z) + 0.6) return z < -1 ? '碧玉潭' : '浅水溪'
  if (x < -9) return '风铃林'
  if (abs(x - stairsX) < 2 && z < 0) return '青苔石阶'
  if (x > 5 && z < 3) return '红瓦小屋'
  if (z > 7) return '朝露草甸'
  return '溪畔小径'
}
export function seed(n: number) {
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0
    return n / 4294967296
  }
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
export const fences = [
  { x: 6.3, z: 0.36, length: 2.5 },
  { x: 12.71, z: 0.36, length: 3.1 },
  { x: -12.4, z: -0.53, length: 3.9 },
  { x: 12, z: 8.5, length: 4 },
  { x: 15.9, z: 8.5, length: 3.8 },
  { x: -12.6, z: 13, length: 3.8 },
].map(({ x, z, length }, i) => ({
  x: i < 2 ? house.x + (x - house.x) * landmarkScale : x,
  z: i < 2 ? house.z + (z - house.z) * landmarkScale : z,
  length: length * landmarkScale,
}))
function landscape() {
  const r = seed(42)
  const add = (x: number, z: number, size: number) =>
    trees.push({ x, z, size, variety: Math.floor(r() * 6) })
  for (const [x, z, s] of [
    [-6.2, 4.3, 1],
    [-9, 6, 1.2],
    [12.6, 5.9, 1.06],
    [15.3, 4.1, 1.23],
    [14, -3, 1.13],
    [4.55, -3.75, 0.8],
    [-10.8, -3, 1.12],
    [2.35, -3.58, 0.7],
    [-4.8, -10, 1.08],
    [-14.4, 6.4, 1.3],
    [10.2, 12.9, 0.94],
  ])
    add(x, z, s)
  for (let i = 0; i < 2200; i++) {
    const x = r() * 76 - 38,
      z = r() * 68 - 34,
      size = 0.73 + 0.57 * r()
    if ((abs(x) < 13 && z > -6 && z < 7) || (abs(x - house.x) < 5 && abs(z - house.z) < 4.1)) continue
    if (x > -11 && x < 17 && z > 2 && z < 19 && r() < 0.88) continue
    if (
      trail(x, z) < 1.02 ||
      bank(x, z) < 1.2 ||
      abs(z - lip) < 1.6 ||
      trees.some((p) => hypot(x - p.x, z - p.z) < (size + p.size) * (x < -11 ? 1.44 : 2.04))
    )
      continue
    add(x, z, abs(x - river(bridge)) < 4 && abs(z - bridge) < 5 ? 0.61 : size)
  }
  const rock = (x: number, z: number, s: number, h: number) =>
    stones.push({ x, z, rx: s, rz: s * (0.6 + r() * 0.26), h })
  for (const [x, z, s, h] of [
    [-5.1, -4.6, 1.25, 1.52],
    [0.91, -4.45, 1.52, 1.88],
    [1.65, -3.96, 0.92, 1],
    [-5, -2.58, 0.74, 0.76],
    [-5.6, 3.18, 1, 0.72],
    [0.9, 4.83, 1.02, 0.85],
    [1.63, 5.32, 0.65, 0.49],
    [10.9, 5.1, 1.13, 1.1],
    [9.9, 5.4, 0.68, 0.58],
    [3.2, -2.26, 0.73, 0.63],
    [-10, -1.28, 0.9, 0.7],
  ])
    rock(x, z, s, h)
  for (let i = 0; i < 280; i++) {
    const x = r() * 64 - 32,
      z = r() * 56 - 28,
      s = 0.34 + r() * 1.08
    if (
      trail(x, z) < s + 0.36 ||
      bank(x, z) < -0.22 ||
      (abs(x - house.x) < 4.8 && abs(z - house.z) < 4) ||
      abs(z - lip) < 1.3 ||
      (abs(x) < 13 && z > -6 && z < 7)
    )
      continue
    rock(x, z, s, s * (0.43 + 0.8 * r()))
  }
}
landscape()

// Footprints match the structures in monuments.ts. The marked arrival points
// are in front of the buildings, never inside their collision shapes.
export const buildings: (Point & { w: number; d: number })[] = []
function districtProps() {
  const r = seed(713)
  for (const [i, site] of sites.entries()) {
    if (i === 7) continue
    const { x, z } = site
    if (i === 3 || i === 2 || i === 4) {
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
  // Keep the original hand-planted grove. Beyond it, use a jittered lattice
  // so generation is linear in map area and trails stay open.
  const outside = (x: number, z: number) => abs(x) > 26 || z < -22 || z > 20
  for (const list of [trees, stones]) {
    for (let i = list.length - 1; i >= 0; i--) if (outside(list[i].x, list[i].z)) list.splice(i, 1)
  }
  for (let u = -116; u < 118; u += 3.55)
    for (let v = -154; v < 30; v += 3.55) {
      const x = u + 1.67 * (r() - 0.5),
        z = v + 1.67 * (r() - 0.5)
      if (!outside(x, z) || coast(x, z) < 2.2 || lake(x, z) < 1.25 || bank(x, z) < 1.25 || plaza(x, z) < 7)
        continue
      const t = originalTrail(x, z),
        i = zone(x, z)
      if (t < 0.98) continue
      const density = 0.42 + 0.18 * sin(0.19 * x + 0.21 * z) + 0.17 * cos(0.31 * x - z * 0.17)
      const boulders = i === 2 || i === 0
      if (r() < (boulders ? 0.28 : 0.115)) {
        const pillar = (i === 2 || i === 0) && t > 1.95 && r() < 0.54
        const rx = pillar ? 1.36 + r() * 0.77 : 0.43 + r() * 0.96
        if (t > rx + 0.12)
          stones.push({
            x,
            z,
            rx,
            rz: rx * (0.76 + 0.24 * r()),
            spire: pillar,
            h: pillar ? 3.7 + r() * 5.1 : rx * (0.55 + 0.71 * r()),
          })
      } else if (r() < density * (i === 2 ? 0.15 : i === 5 ? 0.56 : 1.19)) {
        const variety =
          i === 0
            ? 7
            : i === 2
              ? 8
              : i === 3 && r() < 0.82
                ? 4
                : i === 6
                  ? 9
                  : i === 5
                    ? 10
                    : i === 1
                      ? 6
                      : Math.floor(r() * 6)
        trees.push({ x, z, size: 0.71 + r() * 0.55, variety })
      }
    }
}
districtProps()

// Keep placement and spacing deterministic, then assign final sizes before
// rendering, collision rasterization and the terrain's baked contact shadows.
function sizeLandscape() {
  const treeSize = sizeBag(seed(47))
  const rockSize = sizeBag(seed(89))
  const spireSize = sizeBag(seed(90))
  for (const tree of trees) tree.size = treeSize()
  for (const stone of stones) {
    const factor = stone.spire ? spireSize() : rockSize()
    stone.rx *= factor
    stone.rz *= factor
    stone.h *= factor
    stone.tier = factor
    stone.passable = !stone.spire && (factor === 0.25 || stone.rx < 0.26)
  }
}
sizeLandscape()

function groveDetails() {
  const r = seed(611)
  const sample = () => ({ x: 44 * r() - 22, z: 34 * r() - 17 })
  const open = ({ x, z }: Point, radius: number) =>
    bank(x, z) > radius + 0.6 &&
    trail(x, z) > radius + 0.35 &&
    abs(z - lip) > radius + 1.4 &&
    hypot(x - house.x, z - house.z) > radius + 4 &&
    hypot(x - spawn.x, z - spawn.z) > radius + 3 &&
    fences.every((f) => hypot(x - f.x, z - f.z) > radius + f.length / 2)
  addOutcrops(trees, stones, 7, r, sample, open)
  // One prominent boulder beside the southern fork, next to the low stones.
  stones.push({ x: 11.91, z: 5.71, rx: 1.4, rz: 1.12, h: 1.33, outcrop: true })
}
groveDetails()

// Adjust a seeded landscape rather than rerolling every district when a
// mountain or a size class changes. Keep old counts for unaffected sizes.
function districtDetails() {
  const rand = seed(4206)
  function clear(p: Point, r: number) {
    const { x, z } = p
    return (
      coast(x, z) > r + 1.2 &&
      lake(x, z) > r + 0.6 &&
      bank(x, z) > r + 0.8 &&
      plaza(x, z) > r + 5.1 &&
      trail(x, z) > r + 0.17 &&
      relief(x, z) < -r - 0.5 &&
      !inPass(x, z) &&
      abs(z - lip) > 1.65 &&
      (abs(x) > 27 || z < -25 || z > 21) &&
      spaceFor(p, r, trees, stones)
    )
  }
  function spot(district: number, r: number, near = sites[district]) {
    for (let j = 0; j < 1800; j++) {
      const range = j < 30 ? 11 : 43
      const p = { x: near.x + (rand() - 0.5) * 2 * range, z: near.z + (rand() - 0.5) * 1.6 * range }
      if (zone(p.x, p.z) === district && clear(p, r)) return p
    }
    throw new Error('No free ground in ' + sites[district].name)
  }
  // Reserve both entrances before placing the new outcrops.
  for (const item of [...trees, ...stones]) {
    const { x, z } = item
    const d = zone(x, z),
      tree = 'variety' in item
    const r = tree ? 1.35 * item.size : item.rx
    const moveCherry = tree && d === 8 && item.variety === 4
    if (moveCherry || relief(x, z) > -r - 0.5 || inPass(x, z))
      Object.assign(item, spot(moveCherry ? 3 : d, r))
    if (tree && zone(item.x, item.z) === 8) item.variety = 11
  }
  const young = thinCherries(trees)
  for (let i = 0; i < young; i++) trees.push({ ...spot(3, 0.62), size: i % 2 ? 0.25 : 0.375, variety: 4 })
  for (let i = 0; i < 20; i++)
    trees.push({ ...spot(5, 0.6), size: i % 4 === 0 ? 0.375 : 0.25, variety: 10 })

  // A few landmarks at the rim of the scorched observatory clearing.
  for (const [x, z, size] of [
    [78, 1, 0.75],
    [91, 1, 0.625],
    [75, 8, 0.5],
    [94, 9, 0.75],
    [80, 10, 0.375],
  ]) {
    if (spaceFor({ x, z }, 0.78, trees, stones)) trees.push({ x, z, size, variety: 11 })
  }
  for (const [x, z, rx] of [
    [78, -2, 1.24],
    [92, -1, 1.55],
    [79, 8, 1.16],
    [94, 7, 0.94],
  ]) {
    if (spaceFor({ x, z }, rx, trees, stones)) stones.push({ x, z, rx, rz: rx * 0.79, h: rx * 1.44 })
  }
  const sandstone = stones.filter((t) => t.spire && zone(t.x, t.z) === 2)
  for (const tier of [0.25, 0.375]) {
    const group = sandstone.filter((t) => t.tier === tier)
    const extra = tier === 0.25 ? group.length : Math.round(group.length / 2)
    for (let i = 0; i < extra; i++) {
      const source = group[i]
      stones.push({ ...source, ...spot(2, source.rx) })
    }
  }
  addOutcrops(
    trees,
    stones,
    52,
    rand,
    () => ({ x: 228 * rand() - 114, z: 178 * rand() - 152 }),
    (p, r) => clear(p, r),
  )
}
districtDetails()
