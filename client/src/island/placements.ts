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
import { distance, driller, profiles, informant, patrolSpokes, idleYaw, type Spawn } from './encounters.ts'
import type { Navigation } from './navigation.ts'

export type Layout = {
  seed?: number
  start?: Point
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

// Reuse the same actor slots in the gallery and every seeded hunt.
const regulars = Array.from({ length: 5 }, () => wildlife.map((m) => m.id)).flat()
const roster = regulars.concat(
  Array(15).fill(informant),
  regulars.filter((id) => id === 2).map(() => driller),
)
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

function fillIsland(nav: Navigation, base: Layout): Layout {
  const spawn = base.start ?? village
  const fields = openSites(nav).filter((p) => !inRange(spawn, p, 1.05))
  const random = randomSource((base.seed ?? 42) ^ 0x4d39ea1)
  // Fixed model slots are shared by the gallery and live runs. Replace the
  // former crossing posts with free patrols, leaving the indices intact.
  const homes: Spawn[] = []
  base.wildlife.forEach((p, i) => {
    if (p.id !== 2) homes[i] = p
  })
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
  const slots = roster.map((id, i) => ({ id, i })).filter(({ i }) => !homes[i])
  // Reserve a nearby informant before long patrols fill a narrow starting bay.
  const firstInformant = regulars.length
  const priority = ({ id, i }: { id: number; i: number }) =>
    i === firstInformant ? -2 : profiles[id].attack ? -1 : id
  slots.sort((a, b) => priority(a) - priority(b))
  const protectedStars = balls.filter((b) => homes.some((m) => distance(m, b) <= nearStar))
  let extraRaces = 0
  for (const { id, i } of slots) {
    if (profiles[id].attack) {
      // A couple of stars have a nearby threat, but bridges and tunnels remain clear.
      const patrol = (p: Point) =>
        space(p, 10) &&
        homes.every((m) => !profiles[m.id].attack || distance(m, p) > 26) &&
        [...bridges, ...tunnels].every((c) => distance(p, c) > 15) &&
        !patrolSpokes(nav, p, idleYaw(i), profiles[id].radius).next().done
      const star =
        i < base.wildlife.length
          ? protectedStars.splice(Math.floor(random() * protectedStars.length), 1)[0]
          : undefined
      const site =
        (star &&
          pick(
            fields,
            (p) =>
              distance(p, star) >= 5 &&
              distance(p, star) < 7 &&
              patrol(p) &&
              nav.clear(p, star) &&
              balls.every((b) => b === star || distance(b, p) > nearStar),
          )) ||
        pick(fields, (p) => patrol(p) && balls.every((b) => distance(b, p) > nearStar))
      if (!site) throw new Error('No open attack patrol')
      homes[i] = { ...site, id }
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
    const home =
      (id === informant &&
        i === firstInformant &&
        pick(fields, (p) => inRange(spawn, p, senseRange) && valid(p))) ||
      pick(fields, valid)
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
    if (crowded(balls, radarRange, 2) || crowded(balls, senseRange, 4)) return
    return shuffle(balls)
  }

  function populate(balls: Point[]) {
    const occupied: Point[] = []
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
    // Occasionally leave one quiet star. Keep the four supply species in
    // the same mesh slots while shuffling which species gets each job.
    const quiet = random() < 0.25 ? others.pop() : undefined
    const homes: Point[] = []
    const small = shuffle(smallSlots)
    // Guarantee two water sources within a starting scan, even with the new potion drops.
    for (let i = others.length; i < others.length + 2; i++) {
      const source = small.findIndex(({ id }, j) => j >= i && profiles[id].water > 0)
      if (source < 0) return
      ;[small[i], small[source]] = [small[source], small[i]]
    }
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
    let rival = 0
    return wildlife.map(({ id }, i) => {
      const home = id === 0 ? rivals[rival++] : id === 2 ? wildlife[i] : homes[i]
      return { id, ...home }
    })
  }
  // Reject an entire unsuitable draw rather than relaxing safety constraints.
  for (let attempt = 0; attempt < 64; attempt++) {
    const balls = stars()
    if (!balls) continue
    const monsters = populate(balls)
    if (monsters) return fillIsland(nav, { seed, start: { ...spawn }, orbs: balls, wildlife: monsters })
  }
  // A tested reserve draw keeps an unlucky seed playable.
  if (seed !== 0) return { ...scatter(nav, 0), seed }
  throw new Error('The island cannot fit the hunt roster')
}
