import { supplies, type Plant, type SupplyKind } from './supplies.ts'
import { viewport, inFrame, focusHeight, type Viewport } from './view.ts'
import { floor, crossing, dry, seed as randomSource } from './map.ts'
import { relief } from './ridges.ts'
import type { Navigation } from './navigation.ts'
import { distance, reach, pickupRadius, Monster } from './encounters.ts'
import { screen, limits, midX, midZ, spawn, type Point } from './plan.ts'
import {
  cloudDuration,
  cloudCharge,
  beamDamage,
  beamDuration,
  blindDuration,
  charge,
  initialKi,
  maxKi,
  plan,
  techniques,
  type Aim,
  type Cast,
  type Skill,
} from './techniques.ts'
import { travelHeight } from './pace.ts'
import { radiusOf, inRange, senseRange, scatter, dropSite, type Layout } from './placements.ts'

export { screen, inRange, senseRange, pickupRadius }
export const maxSpirit = 40
export const initialSpirit = maxSpirit / 2
export const cost = 30
export const duration = 8 * 60
export const pickupSeconds = 2
export const fullHp = 600
const resourceCaps = { spirit: maxSpirit, ki: maxKi, hp: fullHp }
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
export type Area = {
  total: number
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
  source?: 'camera' | 'sense'
}
export type Supply = Plant & { state: 'ground' | 'collected'; seen?: Observation; taken?: number }
export type Collectible = Orb | Supply
export const pickupDuration = (item: Collectible) =>
  'kind' in item ? supplies[item.kind].seconds : pickupSeconds
export type Pulse = Point & { time: number; land: number; found: number }
export type Outcome = 'complete' | 'timeout'

export class Expedition {
  readonly clarity = new Uint8Array(cells)
  readonly fog = new Uint8Array(cells)
  private readonly terrain = (classification ??= classify())
  readonly position: Point
  readonly seed?: number
  readonly balls: Orb[]
  readonly plants: Supply[]
  readonly monsters: Monster[]
  private readonly nav: Navigation
  private readonly inView: (p: Point) => boolean
  private locked?: Monster
  pursuing?: Monster
  fighting?: Monster
  defeated = 0
  lastDefeat?: { id: number; ki: number; spirit: number }
  earned = 0
  lastHarvest?: { kind: SupplyKind; amount: number }
  hp = fullHp
  deaths = 0
  respawning = 0
  lost?: number
  lastHit?: { at: number; attacker: Monster; damage: number; interrupted: boolean }
  // The command survives the approach. Only the timed part drives the HUD and pose.
  pickupTarget?: Collectible
  pickup?: { item: Collectible; seconds: number }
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
  ki = initialKi
  private partialKi = 0
  readonly uses: Record<Skill, number> = { warp: 0, beam: 0, flare: 0, cloud: 0 }
  lastCast?: Cast
  spirit = initialSpirit
  collected = 0
  outcome?: Outcome

  constructor(
    nav: Navigation,
    layout: Layout = scatter(nav),
    inView: (p: Point) => boolean = () => true,
    view = viewport(),
  ) {
    this.view = view
    this.inView = inView
    this.position = { ...(layout.start ?? spawn) }
    this.seed = layout.seed
    this.dropRandom = randomSource((this.seed ?? 42) ^ 0x2b735947)
    this.plants = (layout.supplies ?? []).map(({ x, z, kind }) => ({ x, z, kind, state: 'ground' }))
    this.balls = layout.orbs.map(({ x, z }) => ({ x, z, state: 'ground' }))
    this.monsters = layout.wildlife.map((m, i) => new Monster(m, i, nav))
    for (const m of this.monsters) {
      if (m.id !== 0) continue
      const ball = this.balls
        .filter((b) => b.state === 'ground')
        .sort((a, b) => distance(m, a) - distance(m, b))[0]
      if (ball) m.hideWith(ball, ball)
    }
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
  // Count land already seen, never objects. Outside the rectangular world is sea.
  private survey(center: Point, range: number, apply: boolean): Area {
    if (
      !Number.isFinite(center.x + center.z) ||
      Math.abs(center.x - midX) > limits.x + radiusOf(range) ||
      Math.abs(center.z - midZ) > limits.z + radiusOf(range)
    ) {
      return { total: 0, known: 0, land: 0, ridge: 0, water: 0 }
    }
    const radius = radiusOf(range)
    const cx = center.x - grid.west - 0.5,
      cz = center.z - grid.north - 0.5
    let land = 0,
      known = 0,
      water = 0,
      ridge = 0,
      changed = false
    // Rasterise horizontal chords at tile centres. The outer three tiles
    // soften the fog but never extend the actual discovery radius.
    for (let j = Math.ceil(cz - radius); j <= cz + radius; j++) {
      const z2 = (j - cz) ** 2
      const half = Math.sqrt(Math.max(0, radius * radius - z2))
      for (let i = Math.ceil(cx - half); i <= cx + half; i++) {
        if (j < 0 || j >= grid.height || i < 0 || i >= grid.width) {
          water++
          continue
        }
        const k = j * grid.width + i
        if (this.fog[k]) known++
        else if (this.terrain.types[k] === 1) land++
        else if (this.terrain.types[k] === 2) ridge++
        else water++
        if (!apply || this.clarity[k] === 255) continue
        const edge = Math.min(1, (radius * radius - z2 - (i - cx) ** 2) / (6 * radius - 9))
        const value = Math.round(32 + 223 * edge * edge * (3 - 2 * edge))
        if (value > this.clarity[k]) {
          this.clarity[k] = value
          this.fog[k] = 1
          changed = true
        }
      }
    }
    if (changed) {
      this.revealed += land
      this.revision++
    }
    return { total: land + known + water + ridge, land, known, water, ridge }
  }
  preview() {
    return this.survey(this.position, senseRange, false)
  }
  get channeling() {
    const cast = this.lastCast
    if (!cast) return false
    const age = this.elapsed - cast.at
    return (
      (cast.skill === 'beam' && age < beamDuration) ||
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
    this.ki -= techniques[skill].cost
    this.uses[skill]++
    if (skill !== 'flare') this.cancelPickup()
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
      // Only the destination is entered. Do not trace, scout or recharge
      // along the straight line through intervening obstacles.
      Object.assign(this.position, to)
      this.visit(to)
      for (const m of this.monsters) {
        m.strike(to, this.nav, 0, false)
        if (m.activity !== 'sleep' || this.inView(m)) m.advance(to, this.nav, 0)
      }
    } else if (target) {
      target.wake()
    } else {
      for (const m of result.targets) m.dazzle(blindDuration)
    }
    this.scan()
    return true
  }
  nearby() {
    if (this.outcome || this.respawning || this.channeling) return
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
  get selected() {
    return this.locked?.seen?.live && this.locked.hp > 0 ? this.locked : undefined
  }
  select(m?: Monster) {
    if (m && (this.respawning || !m.seen?.live || !this.monsters.includes(m) || !m.hp)) return false
    this.cancelPickup()
    this.locked = m
    return true
  }
  engage(m = this.selected ?? this.nearby()) {
    if (
      !m ||
      this.outcome ||
      this.respawning > 0 ||
      this.fighting ||
      this.channeling ||
      !m.seen?.live ||
      distance(this.position, m) > reach ||
      !this.monsters.includes(m) ||
      !this.nav.clear(this.position, m)
    )
      return false
    this.cancelPickup()
    m.wake()
    this.pursuing = undefined
    this.fighting = m
    return true
  }
  pursuitRoute(target: Monster) {
    return this.nav.route(this.position, target, this.known)
  }
  // Only the renderer knows the current zoom, pitch and screen aspect ratio.
  checkEscapes() {
    if (this.outcome) return false
    let escaped = false
    for (const m of this.monsters) {
      const ball = m.carrying
      if (!ball || m.activity === 'sleep' || this.inView(m)) continue
      if (this.pursuing === m) this.pursuing = undefined
      if (this.fighting === m) this.fighting = undefined
      if (this.locked === m) this.locked = undefined
      if (this.lastCast?.target === m) this.lastCast.target = undefined
      // Keep the carried orb, remaining health, and sightings.
      m.hideWith(ball, m)
      this.observe(m)
      this.observe(ball)
      escaped = true
    }
    return escaped
  }
  get canSense() {
    return !this.outcome && !this.respawning && !this.channeling && this.spirit >= cost
  }
  sense() {
    const center = this.position
    if (!this.canSense || !Number.isFinite(center.x + center.z) || index(center.x, center.z) < 0) return
    this.spirit -= cost
    const area = this.survey(center, senseRange, true)
    const found = this.scan(center)
    const pulse = { x: center.x, z: center.z, time: this.elapsed, land: area.land, found }
    this.pulses.push(pulse)
    return pulse
  }
  private observe(item: Monster | Collectible, pulse?: Point) {
    const live = inFrame(this.view, this.position, this.eye, item, item instanceof Monster ? 1 : undefined)
    if (live || (pulse && inRange(pulse, item, senseRange))) {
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
  private scan(pulse?: Point) {
    this.eye = focusHeight(this.position)
    if (!pulse) this.surveyView()
    let found = 0
    for (const b of this.plants) if (b.state === 'ground') this.observe(b, pulse)
    for (const monster of this.monsters) if (monster.hp > 0) this.observe(monster, pulse)
    if (!this.selected) this.locked = undefined
    for (const ball of this.balls) {
      if (ball.state === 'collected') continue
      const known = !!ball.seen
      this.observe(ball, pulse)
      if (!ball.seen) continue
      if (ball === this.pickupTarget && ball.seen.state !== 'ground') this.cancelPickup()
      if (ball.found === undefined) {
        ball.found = this.elapsed
        ball.source = pulse ? 'sense' : 'camera'
      }
      if (!known) found++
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
  private gainKi(points: number) {
    const gain = Math.min(points, maxKi - this.ki)
    this.ki += gain
    if (this.ki === maxKi) this.partialKi = 0
    return gain
  }
  private recoverKi(seconds: number) {
    if (this.ki >= maxKi) return
    this.partialKi += seconds
    const whole = Math.floor(this.partialKi + 1e-9)
    if (!whole) return
    this.partialKi = Math.max(0, this.partialKi - whole)
    this.gainKi(whole)
  }
  private hurt(attacker: Monster, damage: number) {
    this.lastHit = { at: this.elapsed, attacker, damage, interrupted: !!this.pickup }
    this.hp = Math.max(0, this.hp - damage)
    if (this.pickup || !this.hp) this.cancelPickup()
    if (this.hp) return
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
      const { found, source } = this.balls[this.lost]
      const occupied = [...this.balls, ...this.plants].filter((b) => b.state !== 'collected')
      this.balls[this.lost] = {
        ...dropSite(this.nav, this.position, occupied, this.dropRandom),
        state: 'ground',
        found,
        source,
      }
      this.collected--
    }
    for (const m of this.monsters) m.strike(absent, this.nav, 0, false)
  }
  // Calculate the usable gain at the moment of harvest, after any passive regen.
  harvestGain(item: Supply) {
    const { resource, amount } = supplies[item.kind]
    return Math.min(amount, Math.max(0, resourceCaps[resource] - this[resource]))
  }
  requestPickup(item: Collectible) {
    if (
      this.outcome ||
      this.respawning ||
      this.channeling ||
      ('kind' in item ? !this.plants.includes(item) : !this.balls.includes(item)) ||
      item.seen?.state !== 'ground'
    )
      return false
    if (this.pickupTarget === item) return true
    this.locked = this.pursuing = this.fighting = undefined
    this.pickupTarget = item
    this.pickup = undefined
    this.gather(0)
    return true
  }
  cancelPickup() {
    this.pickupTarget = undefined
    this.pickup = undefined
  }
  private gather(seconds: number) {
    const item = this.pickupTarget
    if (!item || item.state !== 'ground') return
    if (distance(this.position, item) > pickupRadius || !this.nav.clear(this.position, item)) {
      if (this.pickup) this.cancelPickup()
      return
    }
    this.pickup ??= { item, seconds: 0 }
    this.pickup.seconds += seconds
    if (this.pickup.seconds + 1e-9 < pickupDuration(item)) return
    this.observe(item)
    this.cancelPickup()
    if ('kind' in item) {
      const { resource } = supplies[item.kind]
      const gain = this.harvestGain(item)
      if (resource === 'ki') this.gainKi(gain)
      else this[resource] += gain
      this.lastHarvest = { kind: item.kind, amount: gain }
      if (resource === 'spirit') this.earned += gain
    } else if (item.found === undefined) {
      item.found = this.elapsed
      item.source = 'camera'
    }
    item.state = item.seen!.state = 'collected'
    item.taken = this.elapsed
    if ('kind' in item) return
    if (++this.collected === this.balls.length) this.outcome = 'complete'
  }
  advance(p: Point, seconds: number, movementSeconds = seconds, updateSight = true) {
    if (this.outcome) return
    if (this.elapsed + seconds >= duration) {
      this.elapsed = duration
      this.outcome = 'timeout'
      this.cancelPickup()
      return
    }
    const moving =
      !this.respawning && !this.channeling && (this.position.x !== p.x || this.position.z !== p.z)
    if (moving) {
      const { x, z } = this.position
      this.fighting = undefined
      const length = Math.hypot(x - p.x, z - p.z, travelHeight(x, z) - travelHeight(p.x, p.z))
      this.distance += length
      this.visit(p)
      if (this.returning) this.repeated += length
      Object.assign(this.position, { x: p.x, z: p.z })
    }
    // Split slow frames around combat and pickup deadlines. Normal render ticks use one pass.
    const until = this.elapsed + seconds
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
      const dt = this.elapsed - previous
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
      if (!moving && previous >= arrival) this.recoverKi(dt)
      for (const m of this.monsters) {
        const engaged = m === this.fighting || m === cast?.target
        if (!m.profile.attack && !engaged && !m.attackLeft) continue
        const damage = m.strike(this.position, this.nav, dt, engaged)
        if (damage) this.hurt(m, damage)
        if (!this.hp) break
      }
      if (!this.hp) continue
      this.gather(dt)
      if (this.outcome) break
      this.advanceMonsters(dt, motion)
      if (cast?.target && this.elapsed >= impact) {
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
    const reward = m.profile.bounty
    const ki = reward ? this.gainKi(reward.ki) : 0
    const spirit = reward ? Math.min(reward.spirit, maxSpirit - this.spirit) : 0
    this.spirit += spirit
    this.earned += spirit
    this.lastDefeat = { id: m.id, ki, spirit }
    this.defeated++
    this.fighting = undefined
  }
  private advanceMonsters(seconds: number, movementSeconds: number) {
    for (const m of this.monsters) {
      // A zoomed-in or portrait camera may show less than the alarm ellipse.
      // Offscreen sleepers stay put until their alarm and the view both overlap.
      if (m.activity === 'sleep' && (!m.alerts(this.position) || !this.inView(m))) continue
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
