import { crossing, dry, seed as randomSource, zone } from './map.ts'
import {
  destinations,
  bridges,
  limits,
  midX,
  midZ,
  orbs,
  spawn as village,
  tunnels,
  type Point,
} from './plan.ts'
import { passage, relief } from './ridges.ts'
import { distance, driller, earthshaker, profiles, patrolSpokes, idleYaw, type Spawn } from './encounters.ts'
import { parts } from './gear.ts'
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
export function randomSeed(previous?: number) {
  const value = Math.floor(Math.random() * possibilities)
  return value === previous ? (value + 1) % possibilities : value
}

// Two default landscape viewports on each axis. Split the map into whole
// sectors so the same seed has the same ecology on phones and monitors.
export const columns = 10,
  rows = 7
export const sectorWidth = (limits.x * 2) / columns,
  sectorHeight = (limits.z * 2) / rows
export const restockSeconds = 20
// Pre-expansion density: 14 rhinos, 14 drillers and 8 earthshakers on
// ~55k walkable tiles. The new island has ~2.5 times as much usable land.
export const guards = [
  { id: 2, count: 37 },
  { id: driller, count: 37 },
  { id: earthshaker, count: 22 },
] as const
const west = midX - limits.x,
  north = midZ - limits.z
export const sectorOf = (p: Point) =>
  Math.floor((p.x - west) / sectorWidth) + columns * Math.floor((p.z - north) / sectorHeight)
type Habitat = { open: Point[]; sectors: Point[][]; groups: number[] }
const cache = new WeakMap<Navigation, Habitat>()
function habitat(nav: Navigation) {
  const old = cache.get(nav)
  if (old) return old
  const open: Point[] = [],
    sectors = Array.from({ length: columns * rows }, () => [] as Point[])
  for (let x = west + 2; x < midX + limits.x; x += 4) {
    for (let z = north + 2; z < midZ + limits.z; z += 4) {
      if (!nav.reachable(x, z) || dry(x, z) < 2.5 || relief(x, z) > -2 || passage(x, z) || crossing(x, z, 2))
        continue
      if (!nav.valid(x + 1, z) || !nav.valid(x - 1, z) || !nav.valid(x, z + 1) || !nav.valid(x, z - 1))
        continue
      const p = { x, z }
      open.push(p)
      sectors[sectorOf(p)].push(p)
    }
  }
  // Merge narrow coast and ridge fragments before populating. Retain the
  // merged sector identity when a patrol is replenished.
  const groups = sectors.map((_, i) => i)
  // Keep two guards and one of each part per zone as the mountain footprints
  // change. Merge the least usable sectors into the 48 roomiest ones.
  const zoneCount = guards.reduce((sum, g) => sum + g.count, 0) / 2
  const core = sectors
    .map((_, i) => i)
    .sort((a, b) => sectors[b].length - sectors[a].length)
    .slice(0, zoneCount)
    .sort((a, b) => a - b)
  for (const [i, points] of sectors.entries()) {
    if (!points.length || core.includes(i)) continue
    const metric = (j: number) =>
      Math.hypot(
        ((j % columns) - (i % columns)) * sectorWidth,
        (Math.floor(j / columns) - Math.floor(i / columns)) * sectorHeight,
      )
    const peer = core.reduce((a, b) => (metric(a) <= metric(b) ? a : b))
    groups[i] = peer
    sectors[peer].push(...points)
    points.length = 0
  }
  const value = { open, sectors, groups }
  cache.set(nav, value)
  return value
}
function pick(sites: readonly Point[], random: () => number, valid: (p: Point) => boolean) {
  const start = Math.floor(random() * sites.length)
  for (let i = 0; i < sites.length; i++) {
    const p = sites[(start + i) % sites.length]
    if (valid(p)) return p
  }
}
function patrolSite(p: Point, id: number, slot: number, nav: Navigation) {
  return (
    [...bridges, ...tunnels].every((c) => distance(c, p) > 15) &&
    !patrolSpokes(nav, p, idleYaw(slot), profiles[id].radius).next().done
  )
}
// Keep stable slots per species so the scene can recycle actors across challenges.
// Small coastal slivers share the nearest populated sector's patrols.
function populate(nav: Navigation, start: Point, random: () => number) {
  const wildlife: Spawn[] = []
  const bins = new Map<number, Point[]>()
  const bin = (p: Point) => Math.floor((p.x - west) / 16) + 100 * Math.floor((p.z - north) / 16)
  function spaced(p: Point, r: number) {
    const k = bin(p)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        if (bins.get(k + i + 100 * j)?.some((q) => distance(p, q) < r)) return false
      }
    return true
  }
  function place(sector: Point[], id: number) {
    const slot = wildlife.length
    let site: Point | undefined
    for (const r of [16, 13, 9, 6, 4]) {
      site = pick(
        sector,
        random,
        (p) =>
          distance(start, p) > Math.min(18, r + 8) &&
          spaced(p, r) &&
          destinations.every((q) => distance(p, q) > 2) &&
          orbs.every((q) => distance(p, q) > 2) &&
          patrolSite(p, id, slot, nav),
      )
      if (site) break
    }
    if (!site) throw Error('No safe patrol site')
    const k = bin(site)
    if (!bins.has(k)) bins.set(k, [])
    bins.get(k)!.push(site)
    wildlife.push({ ...site, id })
  }
  // Visit a seeded permutation cyclically. Each sector gets two
  // guards, never two of one species. Keep the actor IDs stable across runs.
  const sectors = habitat(nav).sectors.filter((s) => s.length)
  for (let i = sectors.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[sectors[i], sectors[j]] = [sectors[j], sectors[i]]
  }
  let cursor = 0
  for (const { id, count } of guards) {
    for (let i = 0; i < count; i++) place(sectors[cursor++ % sectors.length], id)
  }
  for (const sector of sectors) {
    for (const { monster } of parts) place(sector, monster)
  }
  return wildlife
}
export function patrolArea(nav: Navigation, p: Point): readonly Point[] {
  const { sectors, groups } = habitat(nav)
  return sectors[groups[sectorOf(p)]]
}
export function replacePatrol(
  nav: Navigation,
  old: Point,
  id: number,
  slot: number,
  others: Point[],
  inView: (p: Point) => boolean,
  random: () => number,
) {
  const sites = patrolArea(nav, old)
  const target = pick(
    sites,
    random,
    (p) =>
      distance(p, old) > 12 &&
      !inView(p) &&
      patrolSite(p, id, slot, nav) &&
      others.every((q) => distance(p, q) > 10),
  )
  return { ...(target ?? old), id }
}
export function dropSite(nav: Navigation, death: Point, occupied: Point[], random: () => number) {
  const p = pick(
    habitat(nav).open,
    random,
    (p) => distance(p, death) > 50 && occupied.every((b) => distance(p, b) > 50),
  )
  if (!p) throw Error('Missing drop site')
  return { ...p }
}
export function roamLayout(nav: Navigation) {
  return { orbs, start: village, wildlife: populate(nav, village, randomSource(42)) }
}
export function scatter(nav: Navigation, seed = randomSeed()): Layout {
  const { open } = habitat(nav)
  const random = randomSource(Math.imul(seed + 1, 0x9e3779b1))
  const draw = () => open[Math.floor(random() * open.length)]
  const start = { ...draw() }
  // One loose group rewards a well-placed survey. The rest can be anywhere.
  for (let a = 0; a < 96; a++) {
    const balls: Point[] = []
    const group = [2, 2, 2, 3, 3, 3, 3, 4][Math.floor(random() * 8)]
    for (let i = 0; i < 7; i++) {
      for (let trial = 0; trial < 300; trial++) {
        const p = draw()
        if (distance(p, start) < 38 || balls.some((b) => distance(b, p) < 50)) continue
        if (i && i < group && distance(p, balls[0]) > 90) continue
        balls.push({ ...p })
        break
      }
      if (balls.length !== i + 1) break
    }
    const span = (axis: 'x' | 'z') =>
      Math.max(...balls.map((b) => b[axis])) - Math.min(...balls.map((b) => b[axis]))
    if (
      balls.length < 7 ||
      new Set(balls.map((p) => zone(p.x, p.z))).size < 4 ||
      span('x') < 282 ||
      span('z') < 169 ||
      balls.filter((b) => distance(start, b) <= 100).length > 1
    )
      continue
    return { seed, start, orbs: balls, wildlife: populate(nav, start, random) }
  }
  throw Error('No valid orb layout')
}
