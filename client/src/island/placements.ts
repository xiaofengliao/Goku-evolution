import { crossing, dry, onBridge, seed as randomSource, zone, trail } from './map.ts'
import {
  bridges,
  displayLayout,
  point,
  trails,
  limits,
  midX,
  midZ,
  orbs,
  screen,
  spawn,
  tunnels,
  wildlife,
  type Point,
} from './plan.ts'
import { passage } from './ridges.ts'
import { distance, profiles, patrolSpokes, idleYaw, type Spawn } from './encounters.ts'
import type { Navigation } from './navigation.ts'

export type Layout = {
  seed?: number
  orbs: Point[]
  wildlife: Spawn[]
}

export const formatSeed = (seed: number) => String(seed).padStart(8, '0')
export const parseSeed = (s: string | null) => (s && /^[0-9]{1,8}$/.test(s) ? Number(s) : undefined)
const possibilities = 100_000_000
const nearStar = 18
const rivalCount = wildlife.filter(({ id }) => id === 0).length
const smallSlots = wildlife.map(({ id }, i) => ({ id, i })).filter(({ id }) => id >= 5)

export function randomSeed(previous?: number) {
  const value = Math.floor(Math.random() * possibilities)
  return value === previous ? (value + 1) % possibilities : value
}

export const radarRange = 1
export const senseRange = 2.5
// Use the width of one reference screen in both world axes.
export const radiusOf = (range: number) => screen.x * range
export function inRange(a: Point, b: Point, range = radarRange) {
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

// Keep the original seed stream for the seven stars and their first 24
// neighbours. Add four more of each slot using a separate deterministic draw.
const roster = Array.from({ length: 5 }, () => wildlife.map((m) => m.id)).flat()
const sitesByIsland = new WeakMap<Navigation, ReturnType<typeof extraSites>>()
function extraSites(nav: Navigation) {
  const fields: Point[] = []
  const roads: Spawn[] = []
  for (let x = midX - limits.x + 1; x < midX + limits.x; x += 3) {
    for (let z = midZ - limits.z + 1; z < midZ + limits.z; z += 3) {
      const p = { x, z }
      if (!inRange(spawn, p, 1.05) && open(nav, p)) fields.push(p)
    }
  }
  // A road guard needs an actual walkable shoulder, with a straight route
  // off the road so the opening shown on its countdown is accurate.
  for (const line of trails) {
    for (let i = 1; i < line.length; i++) {
      const a = point(...line[i - 1]),
        b = point(...line[i])
      const length = distance(a, b),
        dx = (b.x - a.x) / length,
        dz = (b.z - a.z) / length
      const at = (u: number, v = 0) => ({ x: a.x + u * dx - v * dz, z: a.z + u * dz + v * dx })
      for (let d = 1; d < length; d += 3) {
        const home = at(d),
          along = at(d + 0.85)
        if (
          inRange(spawn, home, 1.05) ||
          trail(home.x, home.z) > 0 ||
          !open(nav, home) ||
          !nav.clear(home, along)
        )
          continue
        if (bridges.some((b) => distance(home, b) < 14) || tunnels.some((t) => distance(home, t) < 22))
          continue
        const away = [at(d, 5), at(d, -5)].find((q) => trail(q.x, q.z) > 1 && nav.clear(home, q))
        if (away) roads.push({ ...home, id: 2, road: { along, away } })
      }
    }
  }
  return { fields, roads }
}

function fillIsland(nav: Navigation, base: Layout): Layout {
  if (!sitesByIsland.has(nav)) sitesByIsland.set(nav, extraSites(nav))
  const { fields, roads } = sitesByIsland.get(nav)!
  const random = randomSource((base.seed ?? 42) ^ 0x4d39ea1)
  const homes = base.wildlife.slice()
  const balls = base.orbs
  function pick<T>(sites: T[], accept: (site: T) => boolean) {
    const start = Math.floor(random() * sites.length)
    for (let j = 0; j < sites.length; j++) {
      const site = sites[(start + j) % sites.length]
      if (accept(site)) return site
    }
  }
  const space = (p: Point, gap: number) =>
    homes.every((m) => (p.x - m.x) ** 2 + (p.z - m.z) ** 2 >= gap * gap)
  // Keep quiet stars quiet. Give some of the other stars a single rival,
  // and let toads with no nearby prize patrol as usual.
  const races = balls.filter(
    (b) =>
      homes.some((m) => distance(m, b) <= nearStar) &&
      !homes.some((m) => m.id === 0 && distance(b, m) <= screen.x),
  )
  const slots = roster.map((id, i) => ({ id, i })).slice(homes.length)
  // Place the most constrained posts first. The roster index is also the
  // rendering and selection index, irrespective of placement order.
  slots.sort((a, b) => Number(b.id === 2) - Number(a.id === 2) || a.id - b.id)
  let extraRaces = 0
  for (const { id, i } of slots) {
    if (id === 2) {
      const guard = pick(
        roads,
        (p) =>
          space(p, 15) &&
          balls.every((b) => distance(b, p) > nearStar) &&
          homes.every((m) => m.id !== 2 || distance(m, p) >= 28),
      )
      if (!guard) throw new Error('No open roadside patrol')
      homes[i] = guard
      continue
    }
    if (id === 0 && extraRaces < 3) {
      let rival: Point | undefined
      while (races.length && !rival) {
        const [b] = races.splice(Math.floor(races.length * random()), 1)
        rival = pick(
          fields,
          (p) =>
            distance(b, p) >= 11.5 &&
            distance(b, p) <= 15.5 &&
            space(p, 12) &&
            balls.every((q) => q === b || distance(q, p) > screen.x) &&
            nav.clear(p, b),
        )
      }
      if (rival) {
        homes[i] = { ...rival, id }
        extraRaces++
        continue
      }
    }
    const valid = (p: Point) =>
      space(p, id === 0 ? 14 : 11) &&
      balls.every((b) => distance(b, p) > (id === 0 ? screen.x : nearStar)) &&
      !patrolSpokes(nav, p, idleYaw(i), profiles[id].radius).next().done
    const home = pick(fields, valid)
    if (!home) throw new Error('No open patrol area')
    homes[i] = { ...home, id }
  }
  return { ...base, wildlife: homes }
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
  const around = (p: Point, min: number, max: number) => {
    const a = random() * Math.PI * 2,
      r = min + random() * (max - min)
    return { x: snap(p.x + r * Math.sin(a)), z: snap(p.z + r * Math.cos(a)) }
  }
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
    if (crowded(balls, radarRange, 2) || crowded(balls, senseRange, 4)) return
    return shuffle(balls)
  }

  function populate(balls: Point[]) {
    const tunnel = pick(tunnels),
      end = random() < 0.5 ? -10.8 : 10.8
    const guards = [
      { x: tunnel.x + (tunnel.eastWest ? end : 0), z: tunnel.z + (tunnel.eastWest ? 0 : end) },
      onBridge(pick(bridges), random() < 0.5 ? -1 : 1),
    ]
    if (guards.some((g) => balls.some((b) => distance(b, g) < 12))) return
    const occupied = guards.slice()
    const clear = (p: Point, gap: number) => occupied.every((q) => distance(p, q) >= gap)
    const rivals: Point[] = []
    const others: Point[] = []
    for (const b of shuffle(balls)) {
      // A nearby toad must be able to race for exactly one prize without
      // having to find a bridge or run around an entire mountain.
      const rival =
        rivals.length < rivalCount
          ? find(
              () => around(b, 11.5, 15.5),
              (p) =>
                clear(p, 19) &&
                rivals.every((q) => distance(p, q) > 40) &&
                balls.every((q) => q === b || distance(q, p) > screen.x) &&
                nav.clear(p, b),
            )
          : undefined
      if (rival) {
        rivals.push(rival)
        occupied.push(rival)
      } else others.push(b)
    }
    if (rivals.length !== rivalCount) return
    // Occasionally leave one quiet star. Keep four kinds of water drops in
    // the same mesh slots while shuffling which species gets each job.
    const quiet = random() < 0.25 ? others.pop() : undefined
    const homes: Point[] = []
    const small = shuffle(smallSlots)
    for (const [j, { id, i }] of small.entries()) {
      const ball = others[j]
      const supply = j >= others.length && j < others.length + 2
      const sample = ball
        ? () => around(ball, 8, 16)
        : supply
          ? () => box(spawn, screen.x * 2.3, screen.z * 2.3)
          : anywhere
      const home = find(sample, (p) => {
        if (supply && !inRange(spawn, p, senseRange)) return false
        if (!clear(p, ball ? 14 : 21) || (quiet && distance(p, quiet) <= nearStar)) return false
        if (!ball && balls.some((b) => distance(p, b) <= nearStar)) return false
        if (ball && !nav.clear(p, ball)) return false
        return !patrolSpokes(nav, p, idleYaw(i), profiles[id].radius).next().done
      })
      if (!home) return
      homes[i] = home
      occupied.push(home)
    }
    // Match the fixed model slots even if the gallery roster is reordered.
    let rival = 0,
      guard = 0
    return wildlife.map(({ id }, i) => {
      const home = id === 0 ? rivals[rival++] : id === 2 ? guards[guard++] : homes[i]
      return { id, ...home }
    })
  }
  // Reject an entire unsuitable draw rather than relaxing safety constraints.
  for (let attempt = 0; attempt < 64; attempt++) {
    const balls = stars()
    if (!balls) continue
    const monsters = populate(balls)
    if (monsters) return fillIsland(nav, { seed, orbs: balls, wildlife: monsters })
  }
  // A tested reserve draw keeps an unlucky seed playable.
  if (seed !== 0) return { ...scatter(nav, 0), seed }
  throw new Error('The island cannot fit the hunt roster')
}
