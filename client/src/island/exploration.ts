import { crossing, dry } from './map.ts'
import { relief } from './ridges.ts'
import type { Navigation } from './navigation.ts'
import { distance, reach, Monster } from './encounters.ts'
import { screen, limits, midX, midZ, spawn, type Point } from './plan.ts'
import {
  beamDamage,
  beamDuration,
  blindDuration,
  cellsPerKi,
  charge,
  maxKi,
  plan,
  techniques,
  type Aim,
  type Cast,
  type Skill,
} from './techniques.ts'
import { travelHeight } from './pace.ts'
import { inRange, radarRange, senseRange, scatter, type Layout } from './placements.ts'

export { screen, inRange, radarRange, senseRange }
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
export type Pulse = { time: number; land: number; found: number }
export type Outcome = 'complete' | 'timeout'

export class Expedition {
  readonly fog = new Uint8Array(cells)
  private readonly terrain = (classification ??= classify())
  readonly position: Point = { ...spawn }
  readonly seed?: number
  readonly balls: Orb[]
  readonly monsters: Monster[]
  private readonly nav: Navigation
  fighting?: Monster
  defeated = 0
  earned = 0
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
  ki = maxKi
  private freshSteps = 0
  readonly uses: Record<Skill, number> = { warp: 0, beam: 0, flare: 0 }
  lastCast?: Cast
  water = cost
  collected = 0
  outcome?: Outcome

  constructor(nav: Navigation, layout: Layout = scatter(nav)) {
    this.seed = layout.seed
    this.balls = layout.orbs.map(({ x, z }) => ({ x, z, state: 'ground' }))
    this.monsters = layout.wildlife.map((m, i) => new Monster(m, i))
    this.nav = nav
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
  get channeling() {
    return this.lastCast?.skill === 'beam' && this.elapsed - this.lastCast.at < beamDuration
  }
  previewSkill(aim: Aim) {
    return plan(this, this.nav, aim)
  }
  cast(aim: Aim) {
    const result = this.previewSkill(aim)
    if (result.error) return false
    const { skill } = aim
    this.ki -= techniques[skill].cost
    this.uses[skill]++
    this.fighting = undefined
    const from = { ...this.position }
    const target = aim.skill === 'beam' ? aim.target : undefined
    const to = result.landing ?? (target ? { x: target.x, z: target.z } : from)
    this.lastCast = { skill, at: this.elapsed, from, to, target }
    if (result.landing) {
      // Only the destination is entered. Do not trace, scout or recharge
      // along the straight line through intervening obstacles.
      Object.assign(this.position, to)
      this.visit(to)
      for (const m of this.monsters) m.advance(to, this.nav, this.balls, 0)
    } else if (target) {
      target.wake(this.nav, this.balls)
    } else {
      for (const m of result.targets) {
        m.blind = blindDuration
        m.moving = false
      }
    }
    this.scan(false)
    return true
  }
  nearby() {
    if (this.outcome || this.channeling) return
    let best: Monster | undefined
    for (const m of this.monsters) {
      if (!m.seen?.live || m.activity === 'sleep' || distance(this.position, m) > reach) continue
      if (
        (!best || distance(this.position, m) < distance(this.position, best)) &&
        this.nav.clear(this.position, m)
      )
        best = m
    }
    return best
  }
  engage() {
    if (this.outcome || this.fighting) return false
    this.fighting = this.nearby()
    return !!this.fighting
  }
  blocker(from: Point, to: Point) {
    return this.monsters.find(
      (m) =>
        m.blocks(from, to) ||
        // The toad can win while the player is already inside its radius.
        // Block steps towards it but always allow backing out.
        (m.carrying &&
          distance(to, m) < 1.65 &&
          distance(to, m) < distance(from, m) &&
          this.nav.clear(from, m)),
    )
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
      if (item instanceof Monster) {
        item.seen ??= {
          x: item.x,
          z: item.z,
          at: this.elapsed,
          live,
          activity: item.activity,
          hp: item.hp,
          blind: item.blind,
        }
        item.seen.activity = item.activity
        item.seen.hp = item.hp
        item.seen.blind = item.blind
      } else {
        item.seen ??= { x: item.x, z: item.z, at: this.elapsed, live }
        item.seen.state = item.state
      }
      const memory = item.seen
      memory.x = item.x
      memory.z = item.z
      memory.live = live
      memory.at = this.elapsed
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
    for (const monster of this.monsters) if (monster.hp > 0) this.observe(monster, pulse)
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
  private visit(p: Point, walking = false) {
    const cell = index(p.x, p.z)
    if (cell !== this.previousCell) {
      this.returning = this.visited[cell] === 1
      if (walking && !this.returning && this.ki < maxKi && ++this.freshSteps === cellsPerKi) {
        this.ki++
        this.freshSteps = 0
      }
      this.visited[cell] = 1
      this.previousCell = cell
    }
  }
  advance(p: Point, seconds: number, movementSeconds = seconds) {
    if (this.outcome) return
    const started = this.elapsed
    if (this.channeling) p = this.position
    this.elapsed = Math.min(duration, this.elapsed + seconds)
    if (!this.remaining) {
      this.outcome = 'timeout'
      return
    }
    const { x, z } = this.position
    if (x !== p.x || z !== p.z) {
      this.fighting = undefined
      const length = Math.hypot(x - p.x, z - p.z, travelHeight(x, z) - travelHeight(p.x, p.z))
      this.distance += length
      this.visit(p, true)
      if (this.returning) this.repeated += length
      this.position.x = p.x
      this.position.z = p.z
    }
    const cast = this.lastCast
    if (cast?.target && this.elapsed >= cast.at + charge) {
      // Resolve exactly once at the release instant, including a slow frame
      // spanning both the charge and the impact.
      const before = Math.max(0, cast.at + charge - started)
      const fraction = seconds > 0 ? Math.min(1, before / seconds) : 0
      this.advanceMonsters(before, movementSeconds * fraction)
      const m = cast.target
      cast.to = { x: m.x, z: m.z }
      cast.target = undefined
      if (m.hp > 0) {
        m.damage(this.position, beamDamage)
        if (!m.hp) this.reward(m)
      }
      this.advanceMonsters(seconds - before, movementSeconds * (1 - fraction))
    } else this.advanceMonsters(seconds, movementSeconds)
    this.scan(false)
  }
  private reward(m: Monster) {
    this.defeated++
    this.water += m.profile.water
    this.earned += m.profile.water
    this.fighting = undefined
  }
  private advanceMonsters(seconds: number, movementSeconds: number) {
    for (const m of this.monsters) {
      if (m !== this.fighting) m.advance(this.position, this.nav, this.balls, movementSeconds)
      else {
        m.hit(this.position, seconds)
        if (!m.hp) this.reward(m)
      }
    }
  }
}
export function clock(seconds: number) {
  const n = Math.max(0, Math.floor(seconds))
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
}
