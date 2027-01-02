import { crossing, dry, seed as randomSource, zone } from './map.ts'
import {
  bridges,
  displayLayout,
  limits,
  midX,
  midZ,
  orbs,
  screen,
  spawn as village,
  tunnels,
  wildlife,
  type Point,
} from './plan.ts'
import { passage } from './ridges.ts'
import { distance, driller, earthshaker, profiles, patrolSpokes, idleYaw, type Spawn } from './encounters.ts'
import { supplies, supplyKinds, type Plant } from './supplies.ts'
import type { Navigation } from './navigation.ts'

export type Layout = {
  seed?: number
  start?: Point
  orbs: Point[]
  wildlife: Spawn[]
  supplies?: Plant[]
}

export const formatSeed = (seed: number) => String(seed).padStart(8, '0')
export const parseSeed = (s: string | null) => (s && /^[0-9]{1,8}$/.test(s) ? Number(s) : undefined)
const possibilities = 100_000_000
const nearStar = 18
const rivalCount = wildlife.filter(({ id }) => id === 0).length
export function randomSeed(previous?: number) {
  const value = Math.floor(Math.random() * possibilities)
  return value === previous ? (value + 1) % possibilities : value
}

export const clusterRange = 1
export const senseRange = 2.5
// Use the width of one reference screen in both world axes.
export const radiusOf = (range: number) => screen.x * range
export const senseRadius = radiusOf(senseRange)
export function inRange(a: Point, b: Point, range = clusterRange) {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= radiusOf(range) ** 2
}

// Slide a crowded disc until two stars touch its boundary. Its centre
// is one of the two intersections of their equal-radius circles.
function crowded(points: Point[], range: number, limit: number) {
  const r2 = radiusOf(range) ** 2
  return points.some((a, i) =>
    points.slice(i + 1).some((b) => {
      const dx = b.x - a.x,
        dz = b.z - a.z,
        d2 = dx * dx + dz * dz
      if (d2 > 4 * r2) return false
      const offset = Math.sqrt(r2 / d2 - 0.25)
      for (const side of [-offset, offset]) {
        const x = (a.x + b.x) / 2 - dz * side,
          z = (a.z + b.z) / 2 + dx * side
        if (points.filter((p) => (p.x - x) ** 2 + (p.z - z) ** 2 <= r2 + 1e-7).length > limit) return true
      }
      return false
    }),
  )
}

function open(nav: Navigation, { x, z }: Point) {
  if (!nav.reachable(x, z) || dry(x, z) < 2.25 || passage(x, z) || crossing(x, z, 2)) return false
  // Leave a full pickup/interaction area clear of trees, walls and cliffs.
  for (let u = x - 1.5; u <= x + 1.5; u += 0.25)
    for (let v = z - 1.5; v <= z + 1.5; v += 0.25) if (!nav.valid(u, v)) return false
  return true
}

// Display and hunt use the same ordering for all active species.
const patrolCount = 14
const patrolTypes: number[] = [
  ...Array(patrolCount).fill(2),
  ...Array(patrolCount).fill(driller),
  ...Array(8).fill(earthshaker),
]
const sitesByIsland = new WeakMap<Navigation, Point[]>()
function openSites(nav: Navigation) {
  const cached = sitesByIsland.get(nav)
  if (cached) return cached
  const fields: Point[] = []
  for (let x = midX - limits.x + 1; x < midX + limits.x; x += 3) {
    for (let z = midZ - limits.z + 1; z < midZ + limits.z; z += 3) {
      const p = { x, z }
      if (open(nav, p)) fields.push(p)
    }
  }
  sitesByIsland.set(nav, fields)
  return fields
}

// Sample the whole connected island, including the original starting area.
// Leave separate pickup circles for the lost star and any other loose stars.
export function dropSite(nav: Navigation, death: Point, occupied: Point[], random: () => number) {
  const options = openSites(nav).filter(
    (p) => distance(p, death) > 3 && occupied.every((q) => distance(p, q) > 3),
  )
  return options[Math.floor(random() * options.length)]
}

function fillIsland(nav: Navigation, base: Layout) {
  const spawn = base.start ?? village
  const fields = openSites(nav).filter((p) => !inRange(spawn, p, 1.05))
  const random = randomSource((base.seed ?? 42) ^ 0x4d39ea1)
  const homes = base.wildlife.filter((m) => m.id === 0)
  const balls = base.orbs
  function pick<T>(sites: T[], accept: (site: T) => boolean) {
    const start = Math.floor(random() * sites.length)
    for (let j = 0; j < sites.length; j++) {
      const site = sites[(start + j) % sites.length]
      if (accept(site)) return site
    }
  }
  const guarded = balls.filter((b) => homes.every((m) => distance(m, b) > 3))
  if (random() < 0.25) guarded.splice(Math.floor(random() * guarded.length), 1)
  // Keep one patrol near most loose pearls. Leave space to collect without
  // pulling two patrols at once. The other patrols roam away from the prizes.
  for (const id of patrolTypes) {
    const i = homes.length
    const patrol = (p: Point) =>
      homes.every((m) => distance(p, m) > (m.id === 0 ? 10 : 26)) &&
      [...bridges, ...tunnels].every((c) => distance(p, c) > 10 + profiles[id].radius) &&
      !patrolSpokes(nav, p, idleYaw(i), profiles[id].radius).next().done
    const star = guarded.shift()
    const site =
      (star &&
        pick(fields, (p) => {
          const d = distance(p, star)
          return d >= 5 && d < (i < rivalCount + 2 ? 7 : 16) && nav.clear(p, star) && patrol(p)
        })) ||
      (star && pick(fields, (p) => distance(p, star) <= nearStar && distance(p, star) > 6 && patrol(p))) ||
      pick(fields, (p) => balls.every((b) => distance(b, p) > nearStar) && patrol(p))
    if (!site) throw new Error('No open attack patrol')
    homes.push({ ...site, id })
  }

  const sites = openSites(nav).filter(
    (p) =>
      distance(p, spawn) > 4 &&
      balls.every((b) => distance(p, b) > 4) &&
      homes.every((m) => distance(p, m) > 5),
  )
  const plants = spreadPlants(sites, spawn, nav, random)
  return { ...base, wildlife: homes, supplies: plants }
}

// Interleave the yields so rare plants also spread across the whole island.
// The same order is used for the render pool in free roam and in every hunt.
const plantingOrder = supplyKinds
  .flatMap((kind) =>
    Array.from({ length: supplies[kind].count }, (_, i) => ({ kind, turn: i / supplies[kind].count })),
  )
  .sort((a, b) => a.turn - b.turn)
function spreadPlants(sites: Point[], spawn: Point, nav: Navigation, random: () => number) {
  const plants: Plant[] = []
  const empty = () => new Float64Array(sites.length).fill(Infinity)
  const nearest = empty()
  const same = { spirit: empty(), ki: empty(), hp: empty() }
  const share = { spirit: 0, ki: 0, hp: 0 }
  for (const { kind } of plantingOrder) share[supplies[kind].resource] += 1 / plantingOrder.length
  for (const { kind, turn } of plantingOrder) {
    const resource = supplies[kind].resource
    const similar = same[resource]
    const nearby = turn === 0 && (kind === 'marigold' || kind === 'bluegrass')
    const starter = turn === 0 && resource === 'spirit'
    let best = -1,
      score = -1,
      priority = -1
    for (let i = 0; i < sites.length; i++) {
      if (nearest[i] < 11 ** 2) continue
      // More space for sparse species. Random weighting avoids a fixed lattice.
      const spacing = Math.min(nearest[i], similar[i] * share[resource], senseRadius ** 2)
      // Reserve two flowers within the first survey. Prefer a nearby flower
      // and a clump of grass within a short, unobstructed walk at spawn.
      const p = sites[i]
      const rank =
        nearby && distance(p, spawn) < 12 && nav.clear(spawn, p)
          ? 2
          : starter && inRange(spawn, p, senseRange)
            ? 1
            : 0
      const value = spacing * (0.7 + 0.3 * random())
      if (rank > priority || (rank === priority && value > score)) {
        score = value
        best = i
        priority = rank
      }
    }
    if (best < 0) throw new Error('No accessible plant site')
    const point = sites[best]
    plants.push({ ...point, kind })
    for (let i = 0; i < sites.length; i++) {
      const d2 = (point.x - sites[i].x) ** 2 + (point.z - sites[i].z) ** 2
      nearest[i] = Math.min(nearest[i], d2)
      similar[i] = Math.min(similar[i], d2)
    }
  }
  return plants
}

export function roamLayout(nav: Navigation) {
  return fillIsland(nav, displayLayout)
}

export function scatter(nav: Navigation, seed = randomSeed()): Layout {
  const random = randomSource(seed)
  const pick = <T>(arr: T[]) => arr[Math.floor(random() * arr.length)]
  const snap = (n: number) => Math.round(n * 4) / 4
  const box = (c: Point, w: number, h: number) => ({
    x: snap(c.x + (random() * 2 - 1) * w),
    z: snap(c.z + (random() * 2 - 1) * h),
  })
  const anywhere = () => box({ x: midX, z: midZ }, limits.x, limits.z)
  function shuffle<T>(values: T[]) {
    const result = values.slice()
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const value = result[i]
      result[i] = result[j]
      result[j] = value
    }
    return result
  }
  // Mix the seed before indexing the west-to-east grid so consecutive
  // challenge codes do not all start in neighbouring columns.
  const fields = openSites(nav)
  const drawStart = randomSource(Math.imul(seed, 0x9e3779b1))
  const spawn = fields[Math.floor(drawStart() * fields.length)]
  function find(sample: () => Point, accept: (p: Point) => boolean) {
    for (let i = 0; i < 160; i++) {
      const p = sample()
      if (!inRange(spawn, p, 1.05) && accept(p) && open(nav, p)) return p
    }
  }

  function stars() {
    const balls: Point[] = []
    // Build one discoverable group around a walkable scan centre. Other stars
    // can also form groups; no region or star number has a guaranteed reward.
    const group = pick([2, 2, 2, 3, 3, 3, 3, 4])
    for (let i = 0; i < orbs.length; i++) {
      const sample =
        i > 0 && i < group ? () => box(balls[0], radiusOf(senseRange), radiusOf(senseRange)) : anywhere
      const ball = find(
        sample,
        (p) =>
          (i === 0 || i >= group || inRange(p, balls[0], senseRange)) &&
          balls.every((b) => distance(p, b) >= 34),
      )
      if (!ball) return
      balls.push(ball)
    }
    const span = (axis: 'x' | 'z') => {
      const values = balls.map((b) => b[axis])
      return Math.max(...values) - Math.min(...values)
    }
    if (
      span('x') < 8 * screen.x ||
      span('z') < 6 * screen.z ||
      new Set(balls.map((b) => zone(b.x, b.z))).size < 4
    )
      return
    if (balls.filter((b) => inRange(spawn, b, senseRange)).length > 1) return
    if (crowded(balls, clusterRange, 2) || crowded(balls, senseRange, 4)) return
    return shuffle(balls)
  }

  // Reject an entire unsuitable draw rather than relaxing safety constraints.
  for (let attempt = 0; attempt < 64; attempt++) {
    const balls = stars()
    if (!balls) continue
    const carriers = shuffle(balls)
      .slice(0, rivalCount)
      .map((p) => ({ ...p, id: 0 }))
    const layout = fillIsland(nav, { seed, start: { ...spawn }, orbs: balls, wildlife: carriers })
    const quiet = balls.filter((b) => layout.wildlife.every((m) => distance(b, m) > nearStar))
    if (quiet.length <= 1) return layout
  }
  // A tested reserve draw keeps an unlucky seed playable.
  if (seed !== 0) return { ...scatter(nav, 0), seed }
  throw new Error('The island cannot fit the hunt roster')
}
