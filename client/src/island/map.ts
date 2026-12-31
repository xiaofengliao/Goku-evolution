import { addOutcrops, spaceFor, thinCherries } from './groves.ts'
import { landmarkScale, sizeBag } from './scale.ts'

// One world unit is one logical tile. Z increases toward the bottom of the map.
export interface Point {
  x: number
  z: number
}
export const spawn = { x: 3, z: 1.05 }
export const limits = { x: 24, z: 19 }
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
  const t = max(0, z - lip)
  return (
    falls +
    (0.84 * sin(t * 0.61) - 0.82 * sin(t * 0.26) + 1.06 * sin(t * 0.31)) * smooth(0, 3, t) +
    smooth(5, 17, z) * 2.6
  )
}
export function width(z: number) {
  return 1.46 + 0.23 * cos(z * 1.39) + 1.13 * Math.exp(-((z + 3.45) ** 2) / 5) + 0.55 * sin(0.41 * z + 0.9)
}
export function bank(x: number, z: number) {
  return abs(x - river(z)) - width(z)
}
export function steps(z: number) {
  return clamp((-z - 1.2) / 6, 0, 1)
}
// A flat wading area, a plunge pool, and a dry crossing over the southern bend.
export function inBridge(x: number, z: number) {
  return abs(z - bridge) <= 1.12 && abs(x - river(bridge)) < 3.82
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
  const ford = smooth(2, 0.35, abs(z - 1.4))
  const pool = smooth(-0.7, -2.8, z) * smooth(-6.2, -5.1, z)
  const bed = -0.55 + 0.32 * ford - 0.7 * pool
  const beach = smooth(-0.85, 0.94, d)
  const y = hill + (0.19 + rolling) * beach + bed * (1 - beach)
  const foundation = smooth(4.6, 3.1, max(abs(x - house.x) * 0.77, abs(z - house.z)))
  return y * (1 - foundation) + 0.19 * foundation
}
export function floor(x: number, z: number) {
  if (inBridge(x, z)) return 0.21 + 0.22 * cos((x - river(bridge)) * 0.41)
  if (abs(x - stairsX) < 1.36 && steps(z) > 0 && steps(z) < 1)
    return 0.23 + ((Math.floor(steps(z) * 18) + 1) * rise) / 18
  return height(x, z)
}
export function water(z: number) {
  return z <= lip ? rise : 0
}
export function immersed(x: number, z: number) {
  return bank(x, z) < 0.66 ? max(0, water(z) - floor(x, z)) : 0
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
export function trail(x: number, z: number) {
  const crossroads = abs(z - westTrail(x)) - 0.07
  const climb = max(abs(x - stairsX), z - 1.3, -12.6 - z)
  const downhill = max(abs(x - southTrail(z)) + 0.18, 0.8 - z)
  const woods = max(abs(x + 16.6 + 1.2 * sin(0.6 * z)), z - 13, -11 - z)
  const across = max(abs(z - bridge), x - 8, -18 - x)
  return min(crossroads, climb, downhill, woods, across, abs(z - northTrail(x)) + 0.12) - 1.07
}
export function region(x: number, z: number) {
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

// Keep placement and spacing deterministic, then assign final sizes before
// rendering, collision rasterization and the terrain's baked contact shadows.
function sizeLandscape() {
  const treeSize = sizeBag(seed(47))
  const rockSize = sizeBag(seed(89))
  for (const tree of trees) tree.size = treeSize()
  for (const stone of stones) {
    const factor = rockSize()
    stone.rx *= factor
    stone.rz *= factor
    stone.h *= factor
    stone.passable = factor === 0.25 || stone.rx < 0.26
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
  let extras = thinCherries(trees)
  for (let i = 0; i < 1000 && extras > 0; i++) {
    const p = sample()
    if (!open(p, 0.6) || !spaceFor(p, 0.6, trees, stones)) continue
    trees.push({ ...p, size: extras % 2 ? 0.25 : 0.375, variety: 4 })
    extras--
  }
  addOutcrops(trees, stones, 7, r, sample, open)
}
groveDetails()
