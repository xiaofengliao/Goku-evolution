import { crossing, dry } from './map.ts'
import { relief } from './ridges.ts'
import { limits, midX, midZ, orbs, spawn, wildlife, type Point } from './plan.ts'
import { travelHeight } from './pace.ts'

// These are design screens in world units. Pitch, zoom and device orientation
// must never change what the player can detect.
export const screen = { x: 24, z: 19 }
export const radarRange = 1
export const senseRange = 2.5
export const cost = 10
export const duration = 20 * 60
export const pickupRadius = 1.25
export const grid = {
  west: midX - limits.x,
  north: midZ - limits.z,
  width: limits.x * 2,
  height: limits.z * 2,
}
const cells = grid.width * grid.height
const index = (x: number, z: number) => {
  const i = Math.floor(x - grid.west),
    j = Math.floor(z - grid.north)
  return i < 0 || j < 0 || i >= grid.width || j >= grid.height ? -1 : j * grid.width + i
}
export function inRange(a: Point, b: Point, range = radarRange) {
  return Math.abs(a.x - b.x) <= screen.x * range && Math.abs(a.z - b.z) <= screen.z * range
}

// The map fog is persistent. Each cell represents one tile, sampled at the centre.
// Object sightings use exact world coordinates, independent of the grid.
function footprint(p: Point, r: number) {
  const w = screen.x * r * 2,
    h = screen.z * r * 2
  return { left: Math.round(p.x - grid.west - w / 2), top: Math.round(p.z - grid.north - h / 2), w, h }
}
function classify() {
  const types = new Uint8Array(cells)
  let total = 0
  for (let i = 0; i < cells; i++) {
    const x = grid.west + (i % grid.width) + 0.5,
      z = grid.north + Math.floor(i / grid.width) + 0.5
    if (dry(x, z) <= 0 && !crossing(x, z)) continue
    if (relief(x, z) > 0) types[i] = 2
    else {
      types[i] = 1
      total++
    }
  }
  return { types, total }
}
let classification: ReturnType<typeof classify> | undefined
export type Area = ReturnType<typeof footprint> & {
  land: number
  known: number
  water: number
  ridge: number
}
type OrbState = 'ground' | 'carried' | 'collected'
type Observation = Point & { at: number; live: boolean; state?: OrbState }
export type Orb = Point & {
  state: OrbState
  seen?: Observation
  found?: number
  taken?: number
  source?: 'radar' | 'sense'
}
type Monster = Point & { id: number; seen?: Observation }
export type Pulse = { time: number; land: number; found: number }
export type Outcome = 'complete' | 'timeout'

export class Expedition {
  readonly fog = new Uint8Array(cells)
  private readonly terrain = (classification ??= classify())
  readonly position: Point = { ...spawn }
  readonly balls: Orb[] = orbs.map(({ x, z }) => ({ x, z, state: 'ground' }))
  readonly monsters: Monster[] = wildlife.map((m) => ({ ...m }))
  readonly pulses: Pulse[] = []
  private visited = new Uint8Array(cells)
  private previousCell = -1
  private returning = false
  private lastRadar?: ReturnType<typeof footprint>
  revealed = 0
  revision = 0
  distance = 0
  repeated = 0
  elapsed = 0
  water = cost
  refills = 0
  collected = 0
  outcome?: Outcome

  constructor() {
    this.visit(spawn)
    this.scan(false)
  }
  get remaining() {
    return Math.max(0, duration - this.elapsed)
  }
  get coverage() {
    return this.revealed / this.terrain.total
  }
  get retrace() {
    return this.distance ? this.repeated / this.distance : 0
  }

  known = (x: number, z: number) => this.fog[index(x, z)] === 1

  // Count land already seen, never objects. Outside the rectangular world is sea.
  private survey(bounds: ReturnType<typeof footprint>, apply: boolean): Area {
    const { left, top, w, h } = bounds
    let land = 0,
      known = 0,
      water = 0,
      ridge = 0,
      changed = false
    for (let j = top; j < top + h; j++) {
      for (let i = left; i < left + w; i++) {
        if (j < 0 || j >= grid.height || i < 0 || i >= grid.width) {
          water++
          continue
        }
        const k = j * grid.width + i
        if (this.fog[k]) known++
        else {
          if (this.terrain.types[k] === 1) land++
          else if (this.terrain.types[k] === 2) ridge++
          else water++
          if (apply) {
            this.fog[k] = 1
            changed = true
          }
        }
      }
    }
    if (changed) {
      this.revealed += land
      this.revision++
    }
    return { ...bounds, land, known, water, ridge }
  }
  preview() {
    return this.survey(footprint(this.position, senseRange), false)
  }
  replenish() {
    if (this.outcome || this.water >= cost) return false
    this.water = cost
    this.refills++
    return true
  }
  sense() {
    if (this.outcome || this.water < cost) return
    this.water -= cost
    const area = this.survey(footprint(this.position, senseRange), true)
    const found = this.scan(true)
    const pulse = { time: this.elapsed, land: area.land, found }
    this.pulses.push(pulse)
    return pulse
  }
  private observe(item: Monster | Orb, pulse: boolean) {
    const live = inRange(this.position, item)
    if (live || (pulse && inRange(this.position, item, senseRange))) {
      const memory = (item.seen ??= { x: item.x, z: item.z, at: this.elapsed, live })
      memory.x = item.x
      memory.z = item.z
      memory.live = live
      memory.at = this.elapsed
      if ('state' in item) memory.state = item.state
    } else if (item.seen) {
      // Never substitute the real out-of-range position for the last sighting.
      item.seen.live = false
    }
  }
  private scan(pulse: boolean) {
    if (!pulse) {
      const box = footprint(this.position, radarRange)
      if (this.lastRadar?.left !== box.left || this.lastRadar.top !== box.top) {
        this.survey(box, true)
        this.lastRadar = box
      }
    }
    let found = 0
    for (const monster of this.monsters) this.observe(monster, pulse)
    for (const ball of this.balls) {
      if (ball.state === 'collected') continue
      this.observe(ball, pulse)
      if (!ball.seen) continue
      if (ball.found === undefined) {
        ball.found = this.elapsed
        ball.source = pulse ? 'sense' : 'radar'
        found++
      }
      if (
        ball.state === 'ground' &&
        Math.hypot(this.position.x - ball.x, this.position.z - ball.z) <= pickupRadius
      ) {
        ball.state = ball.seen.state = 'collected'
        ball.taken = this.elapsed
        if (++this.collected === this.balls.length) this.outcome = 'complete'
      }
    }
    return found
  }
  private visit(p: Point) {
    const cell = index(p.x, p.z)
    if (cell !== this.previousCell) {
      this.returning = this.visited[cell] === 1
      this.visited[cell] = 1
      this.previousCell = cell
    }
  }
  advance(p: Point, seconds: number) {
    if (this.outcome) return
    this.elapsed = Math.min(duration, this.elapsed + seconds)
    if (!this.remaining) {
      this.outcome = 'timeout'
      return
    }
    const { x, z } = this.position
    if (x !== p.x || z !== p.z) {
      const length = Math.hypot(x - p.x, z - p.z, travelHeight(x, z) - travelHeight(p.x, p.z))
      this.distance += length
      this.visit(p)
      if (this.returning) this.repeated += length
      this.position.x = p.x
      this.position.z = p.z
    }
    this.scan(false)
  }
}
export function clock(seconds: number) {
  const n = Math.max(0, Math.floor(seconds))
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
}
