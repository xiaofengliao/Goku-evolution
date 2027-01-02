import { Gear, partFor } from './gear.ts'
import { viewport, inFrame, focusHeight, type Viewport } from './view.ts'
import { floor, crossing, dry, seed as randomSource } from './map.ts'
import { relief } from './ridges.ts'
import type { Navigation } from './navigation.ts'
import { distance, reach, Monster } from './encounters.ts'
import { limits, midX, midZ, spawn, type Point } from './plan.ts'
import {
  cloudDuration,
  cloudCharge,
  beamDamage,
  blindDuration,
  charge,
  plan,
  techniques,
  type Aim,
  type Cast,
  type Skill,
} from './techniques.ts'
import { travelHeight } from './pace.ts'
import { scatter, dropSite, replacePatrol, restockSeconds, type Layout } from './placements.ts'

export const duration = 8 * 60
export const fullHp = 600
export const digSeconds = 1.5,
  digCD = 10,
  digRadius = 2
export const radarRadius = 20,
  senseRadius = 100,
  clueRadius = 15
export const reviveSeconds = 5
const absent = { x: Infinity, z: Infinity }
export const grid = {
  west: midX - limits.x,
  north: midZ - limits.z,
  width: limits.x * 2,
  height: limits.z * 2,
}
const cells = grid.width * grid.height
const terrainHeights = new Float32Array(cells).fill(NaN)
const index = (x: number, z: number) => {
  const i = Math.floor(x - grid.west),
    j = Math.floor(z - grid.north)
  return i < 0 || j < 0 || i >= grid.width || j >= grid.height ? -1 : j * grid.width + i
}
// The map fog is persistent. Each cell represents one tile, sampled at the centre.
// Object sightings use exact world coordinates, independent of the grid.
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
// Sample objects by true distance from the player, even near a map edge.
export const sensed = (c: Point, p: Point) => distance(c, p) <= senseRadius

// Emit half-open row spans whose tile centres are inside the disk.
function disk(c: Point, radius: number, paint: (left: number, right: number) => void) {
  const x = c.x - grid.west - 0.5,
    z = c.z - grid.north - 0.5
  const top = Math.max(0, Math.ceil(z - radius))
  const bottom = Math.min(grid.height - 1, Math.floor(z + radius))
  for (let row = top; row <= bottom; row++) {
    const half = Math.sqrt(Math.max(0, radius * radius - (row - z) ** 2))
    const left = Math.max(0, Math.ceil(x - half)),
      right = Math.min(grid.width, Math.floor(x + half) + 1)
    if (left < right) paint(row * grid.width + left, row * grid.width + right)
  }
}

// The hint is intentionally offset from the ball. Its position depends only
// on the burial and the run, never the number, order or centre of scans.
function clueCenter(p: Point, seed: number, nav: Navigation) {
  const random = randomSource(seed ^ Math.imul(index(p.x, p.z) + 1, 0x9e3779b1))
  for (let i = 0; i < 32; i++) {
    const a = random() * Math.PI * 2,
      r = Math.sqrt(random()) * (clueRadius - 0.75)
    const x = p.x + r * Math.cos(a),
      z = p.z + r * Math.sin(a)
    if (nav.reachable(x, z)) return { x, z }
  }
  return { x: p.x, z: p.z }
}
export type Orb = Point & { state: 'buried' | 'collected'; hint?: Point; taken?: number; found?: number }
export type Pulse = Point & { time: number; found: number; lost: number[] }
export type Outcome = 'complete' | 'timeout'

export class Expedition {
  readonly clarity = new Uint8Array(cells)
  readonly fog = new Uint8Array(cells)
  private readonly terrain = (classification ??= classify())
  readonly position: Point
  readonly seed?: number
  readonly balls: Orb[]
  readonly cleared = new Uint8Array(cells)
  private lastSweep = -1
  readonly monsters: Monster[]
  private readonly nav: Navigation
  private readonly inView: (p: Point) => boolean
  private locked?: Monster
  pursuing?: Monster
  fighting?: Monster
  defeated = 0
  lastDefeat?: { id: number; part?: number; stored: boolean }
  readonly gear = new Gear()
  private readonly breakRandom: () => number
  private readonly patrolRandom: () => number
  private readonly respawns = new Map<number, number>()
  private lastCombat = -Infinity
  private healing = 0
  hp = fullHp
  deaths = 0
  respawning = 0
  private stunUntil = 0
  get stunLeft() {
    return Math.max(0, this.stunUntil - this.elapsed)
  }
  get stunned() {
    return this.stunLeft > 1e-8
  }
  lost?: number
  lastHit?: { at: number; attacker: Monster; damage: number; interrupted: boolean }
  // The command survives the approach. Only the timed part drives the HUD and pose.
  digReady = 0
  digging?: { seconds: number }
  lastDig?: Point & { at: number; index: number }
  private readonly dropRandom: () => number
  readonly pulses: Pulse[] = []
  private visited = new Uint8Array(cells)
  private previousCell = -1
  private returning = false
  private view: Viewport
  private eye = 0
  private lastFrame?: Point & Viewport
  revealed = 0
  revision = 0
  distance = 0
  repeated = 0
  elapsed = 0
  private ready: Record<Skill, number> = { warp: 0, beam: 0, flare: 0, cloud: 0 }
  cooldown(skill: Skill) {
    const left = this.ready[skill] - this.elapsed
    return left > 1e-8 ? left : 0
  }
  readonly uses: Record<Skill, number> = { warp: 0, beam: 0, flare: 0, cloud: 0 }
  lastCast?: Cast
  collected = 0
  outcome?: Outcome

  constructor(
    nav: Navigation,
    layout: Layout = scatter(nav),
    inView: (p: Point) => boolean = () => false,
    view = viewport(),
  ) {
    this.view = view
    this.inView = inView
    this.position = { ...(layout.start ?? spawn) }
    this.seed = layout.seed
    this.dropRandom = randomSource((this.seed ?? 42) ^ 0x2b735947)
    this.breakRandom = randomSource((this.seed ?? 42) ^ 0xab4810)
    this.patrolRandom = randomSource((this.seed ?? 42) ^ 0xfec812)
    this.balls = layout.orbs.map(({ x, z }) => ({ x, z, state: 'buried' }))
    this.monsters = layout.wildlife.map((m, i) => new Monster(m, i, nav))
    this.nav = nav
    this.visit(this.position)
    this.scan()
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

  // Both maps use explored terrain. A radar miss only rules out buried orbs.
  mapMonsters(part = -1) {
    return this.monsters.filter(
      (m) => m.hp > 0 && this.known(m.x, m.z) && (part < 0 || partFor(m.id) === part),
    )
  }

  // The same frame is used for sightings, map fog and reachable paths.
  // Keep the position current on simulation ticks and recheck stationary zoom changes.
  setView(view: Viewport) {
    this.view = view
    if (!this.respawning && !this.outcome && !this.airborne) this.scan()
  }
  private surveyView() {
    const { x, z } = this.position
    const { halfX, halfY, cos, sin, offset } = this.view
    const last = this.lastFrame
    if (
      last &&
      last.x === x &&
      last.z === z &&
      last.halfX === halfX &&
      last.halfY === halfY &&
      last.sin === sin &&
      last.offset === offset
    )
      return
    this.lastFrame = { x, z, ...this.view }
    const cx = x - grid.west - 0.5,
      cz = z - grid.north - 0.5
    let changed = false
    const left = Math.max(0, Math.ceil(cx - halfX)),
      right = Math.min(grid.width - 1, cx + halfX)
    const top = Math.max(0, Math.ceil(cz - (halfY + offset + (this.eye + 2) * cos) / sin))
    const bottom = Math.min(grid.height - 1, cz + (halfY - offset + (8 - this.eye) * cos) / sin)
    for (let j = top; j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const k = j * grid.width + i
        if (this.clarity[k] === 255) continue
        if (Number.isNaN(terrainHeights[k]))
          terrainHeights[k] = floor(i + grid.west + 0.5, j + grid.north + 0.5)
        const up = (terrainHeights[k] - this.eye) * cos - (j - cz) * sin - offset
        const edge = Math.min(halfX - Math.abs(i - cx), (halfY - Math.abs(up)) / sin)
        if (edge < 0) continue
        const value = Math.round(54 + 201 * Math.min(1, edge / 1.75))
        if (value <= this.clarity[k]) continue
        if (!this.fog[k] && this.terrain.types[k] === 1) this.revealed++
        this.clarity[k] = value
        this.fog[k] = 1
        changed = true
      }
    if (changed) this.revision++
  }
  get channeling() {
    const cast = this.lastCast
    if (!cast) return false
    return (
      (cast.skill === 'beam' && !!cast.target) ||
      (cast.skill === 'cloud' && this.elapsed < cast.at + cloudDuration)
    )
  }
  get airborne() {
    return (
      this.lastCast?.skill === 'cloud' && this.channeling && this.elapsed >= this.lastCast.at + cloudCharge
    )
  }
  previewSkill(aim: Aim) {
    return plan(this, this.nav, aim)
  }
  cast(aim: Aim) {
    const result = this.previewSkill(aim)
    if (result.error) return false
    const { skill } = aim
    this.ready[skill] = this.elapsed + techniques[skill].cooldown
    this.uses[skill]++
    if (skill !== 'flare') this.stopDig()
    this.fighting = undefined
    const from = { ...this.position }
    const target = aim.skill === 'beam' ? aim.target : undefined
    const to = result.landing ?? (target ? { x: target.x, z: target.z } : from)
    this.lastCast = { skill, at: this.elapsed, from, to, target }
    if (skill === 'cloud') {
      this.pursuing = this.locked = undefined
      return true
    }
    if (result.landing) {
      // Only the destination is entered. Do not trace or scout
      // along the straight line through intervening obstacles.
      Object.assign(this.position, to)
      this.visit(to)
      for (const m of this.monsters) {
        m.strike(to, this.nav, 0, false)
        m.advance(to, this.nav, 0)
      }
    } else if (target) {
      this.lastCombat = this.elapsed
    } else {
      for (const m of result.targets) m.dazzle(blindDuration)
    }
    this.scan()
    return true
  }
  nearby() {
    if (this.outcome || this.respawning || this.stunned || this.channeling) return
    let best: Monster | undefined
    for (const m of this.monsters) {
      if (!m.seen?.live || distance(this.position, m) > reach) continue
      if (
        (!best || distance(this.position, m) < distance(this.position, best)) &&
        this.nav.clear(this.position, m)
      )
        best = m
    }
    return best
  }
  get selected() {
    return this.locked?.seen?.live && this.locked.hp > 0 ? this.locked : undefined
  }
  select(m?: Monster) {
    if (m && (this.respawning || !m.seen?.live || !this.monsters.includes(m) || !m.hp)) return false
    this.stopDig()
    this.locked = m
    return true
  }
  engage(m = this.selected ?? this.nearby()) {
    if (
      !m ||
      this.outcome ||
      this.respawning > 0 ||
      this.stunned ||
      this.fighting ||
      this.channeling ||
      !m.seen?.live ||
      distance(this.position, m) > reach ||
      !this.monsters.includes(m) ||
      !this.nav.clear(this.position, m)
    )
      return false
    this.stopDig()
    this.pursuing = undefined
    this.fighting = m
    return true
  }
  pursuitRoute(target: Monster) {
    return this.nav.route(this.position, target, this.known)
  }
  get canSense() {
    return (
      this.gear.complete &&
      !this.stunned &&
      !this.outcome &&
      !this.channeling &&
      !this.respawning &&
      !this.digging
    )
  }
  sense() {
    if (!this.canSense) return
    const center = { ...this.position }
    const lost = this.gear.use(this.breakRandom)!
    let found = 0
    for (const b of this.balls) {
      if (b.state === 'buried' && sensed(center, b)) {
        b.hint ??= clueCenter(b, this.seed ?? 42, this.nav)
        b.found ??= this.elapsed
        found++
      }
    }
    disk(center, senseRadius, (left, right) => {
      this.cleared.fill(1, left, right)
      for (let k = left; k < right; k++) {
        if (!this.fog[k] && this.terrain.types[k] === 1) this.revealed++
      }
      this.fog.fill(1, left, right)
      this.clarity.fill(255, left, right)
    })
    for (const b of this.balls) {
      if (b.hint) disk(b.hint, clueRadius, (left, right) => this.cleared.fill(0, left, right))
    }
    const pulse = { ...center, time: this.elapsed, found, lost }
    this.pulses.push(pulse)
    this.revision++
    this.scan(center)
    return pulse
  }
  get signal() {
    let closest = Infinity
    for (const b of this.balls) {
      if (b.state === 'buried') closest = Math.min(closest, distance(b, this.position))
    }
    return closest > radarRadius
      ? 0
      : closest <= digRadius
        ? 5
        : closest <= 6
          ? 4
          : closest <= 12
            ? 3
            : closest <= 16
              ? 2
              : 1
  }
  private sweep() {
    const cell = index(this.position.x, this.position.z)
    if (cell === this.lastSweep || this.signal) return
    this.lastSweep = cell
    disk(this.position, radarRadius, (left, right) => this.cleared.fill(1, left, right))
    this.revision++
  }
  private scan(pulse?: Point) {
    this.eye = focusHeight(this.position)
    if (!pulse) {
      this.surveyView()
      this.sweep()
    }
    for (const m of this.monsters) {
      if (!m.hp) continue
      const live = inFrame(this.view, this.position, this.eye, m, 1)
      if (live || (pulse && sensed(pulse, m))) {
        m.seen = { x: m.x, z: m.z, at: this.elapsed, live, hp: m.hp, activity: m.activity, blind: m.blind }
      } else if (m.seen) m.seen.live = false
    }
    if (!this.selected) this.locked = undefined
  }
  private visit(p: Point) {
    const cell = index(p.x, p.z)
    if (cell !== this.previousCell) {
      this.returning = this.visited[cell] === 1
      this.visited[cell] = 1
      this.previousCell = cell
    }
  }
  private hurt(attacker: Monster, damage: number) {
    this.lastCombat = this.elapsed
    this.lastHit = { at: this.elapsed, attacker, damage, interrupted: !!this.digging }
    this.hp = Math.max(0, this.hp - damage)
    if (this.digging || !this.hp) this.stopDig()
    if (this.hp) {
      const stun = attacker.profile.attack?.stun
      if (stun) {
        this.stunUntil = this.elapsed + stun
        this.fighting = this.pursuing = undefined
        if (this.channeling) this.lastCast = undefined
      }
      return
    }
    this.stunUntil = 0
    this.deaths++
    this.respawning = reviveSeconds
    this.fighting = this.pursuing = this.locked = undefined
    this.lastCast = undefined
    this.lost = undefined
    // Drop the newest prize. Keep the first discovery in the journal, but
    // invalidate all map sightings for the old site.
    for (const [i, ball] of this.balls.entries()) {
      if (ball.taken !== undefined && (this.lost === undefined || ball.taken > this.balls[this.lost].taken!))
        this.lost = i
    }
    if (this.lost !== undefined) {
      const occupied = this.balls.filter((b) => b.state === 'buried')
      this.balls[this.lost] = {
        ...dropSite(this.nav, this.position, occupied, this.dropRandom),
        state: 'buried',
      }
      // Old negative results no longer exclude the newly buried ball.
      this.cleared.fill(0)
      this.lastSweep = -1
      this.revision++
      this.collected--
    }
    for (const m of this.monsters) m.strike(absent, this.nav, 0, false)
  }
  dig() {
    if (
      this.elapsed < this.digReady ||
      this.digging ||
      this.outcome ||
      this.respawning ||
      this.stunned ||
      this.channeling
    )
      return false
    this.fighting = this.pursuing = undefined
    this.digging = { seconds: 0 }
    this.digReady = this.elapsed + digCD
    return true
  }
  stopDig() {
    this.digging = undefined
  }
  private excavate(dt: number) {
    if (!this.digging) return
    this.digging.seconds += dt
    if (this.digging.seconds + 1e-8 < digSeconds) return
    this.stopDig()
    const i = this.balls.findIndex((b) => b.state === 'buried' && distance(b, this.position) <= digRadius)
    this.lastDig = { ...this.position, index: i, at: this.elapsed }
    if (i === -1) return
    const b = this.balls[i]
    b.state = 'collected'
    b.hint = undefined
    b.taken = this.elapsed
    b.found ??= this.elapsed
    this.revision++
    if (++this.collected === 7) this.outcome = 'complete'
  }
  advance(p: Point, seconds: number, movementSeconds = seconds, updateSight = true) {
    if (this.outcome) return
    const until = Math.min(duration, this.elapsed + seconds)
    seconds = until - this.elapsed
    const moving =
      !this.respawning &&
      !this.stunned &&
      !this.channeling &&
      (this.position.x !== p.x || this.position.z !== p.z)
    if (moving) {
      this.stopDig()
      const { x, z } = this.position
      this.fighting = undefined
      const length = Math.hypot(x - p.x, z - p.z, travelHeight(x, z) - travelHeight(p.x, p.z))
      this.distance += length
      this.visit(p)
      if (this.returning) this.repeated += length
      Object.assign(this.position, { x: p.x, z: p.z })
    }
    // Split slow frames around combat and dig deadlines. Normal render ticks use one pass.
    do {
      const cast = this.lastCast
      const impact = cast?.target ? cast.at + charge : Infinity
      const launch = cast?.skill === 'cloud' ? cast.at + cloudCharge : -Infinity
      const arrival = cast?.skill === 'cloud' ? cast.at + cloudDuration : -Infinity
      const previous = this.elapsed
      this.elapsed = Math.min(
        until,
        previous + 0.05,
        impact,
        previous + (this.respawning || Infinity),
        launch > previous ? launch : Infinity,
        arrival > previous ? arrival : Infinity,
      )
      if (this.elapsed >= duration) {
        this.outcome = 'timeout'
        this.stopDig()
        return
      }
      const dt = this.elapsed - previous
      for (const [i, at] of this.respawns)
        if (this.elapsed + 1e-8 >= at) {
          const old = this.monsters[i]
          const site = replacePatrol(
            this.nav,
            old.home,
            old.id,
            i,
            this.monsters,
            this.inView,
            this.patrolRandom,
          )
          this.monsters[i] = new Monster(site, i, this.nav)
          this.respawns.delete(i)
        }
      const motion = seconds ? (movementSeconds * dt) / seconds : 0
      if (this.respawning) {
        for (const m of this.monsters) m.advance(absent, this.nav, motion, false, dt)
        this.respawning -= dt
        if (this.respawning < 1e-8) {
          this.respawning = 0
          this.hp = fullHp
        }
        continue
      }
      if (cast && previous >= launch && previous < arrival) {
        // No encounters, regen or discoveries between takeoff and landing.
        for (const m of this.monsters) {
          m.strike(absent, this.nav, 0, false)
          m.advance(absent, this.nav, motion, false, dt)
        }
        if (this.elapsed >= arrival) {
          Object.assign(this.position, cast.to)
          this.visit(cast.to)
        }
        continue
      }
      if (this.fighting || cast?.target) this.lastCombat = this.elapsed
      if (this.elapsed > this.lastCombat + 5 && this.hp < fullHp) {
        this.healing += Math.min(dt, this.elapsed - this.lastCombat - 5) * 15
        const gain = Math.floor(this.healing + 1e-8)
        this.hp = Math.min(fullHp, this.hp + gain)
        this.healing -= gain
      }
      for (const m of this.monsters) {
        const engaged = m === this.fighting || m === cast?.target
        if (!m.profile.attack && !engaged && !m.attackLeft) continue
        const damage = m.strike(this.position, this.nav, dt, engaged)
        if (damage) this.hurt(m, damage)
        if (!this.hp) break
      }
      if (!this.hp) continue
      this.excavate(dt)
      if (this.outcome) break
      this.advanceMonsters(dt, motion)
      if (cast?.target && this.lastCast === cast && this.elapsed + 1e-8 >= impact) {
        const m = cast.target
        cast.to = { x: m.x, z: m.z }
        cast.target = undefined
        if (m.hp > 0) {
          m.damage(this.position, beamDamage)
          if (!m.hp) this.defeatedMonster(m)
        }
      }
    } while (this.elapsed < until)
    if (updateSight && !this.respawning && !this.airborne) this.scan()
  }
  private defeatedMonster(m: Monster) {
    const part = partFor(m.id)
    m.seen = undefined
    this.lastDefeat =
      part < 0 ? { id: m.id, stored: false } : { id: m.id, part, stored: this.gear.take(part) }
    this.respawns.set(this.monsters.indexOf(m), this.elapsed + restockSeconds)
    this.defeated++
    this.fighting = undefined
  }
  private advanceMonsters(seconds: number, movementSeconds: number) {
    for (const m of this.monsters) {
      if (!m.hp) continue
      if (m !== this.fighting) {
        const threatened = m === this.pursuing || m === this.lastCast?.target
        m.advance(this.position, this.nav, movementSeconds, threatened, seconds)
        continue
      }
      m.hit(this.position, seconds)
      if (!m.hp) this.defeatedMonster(m)
    }
  }
}
export function clock(seconds: number) {
  const n = Math.max(0, Math.floor(seconds))
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')
}
