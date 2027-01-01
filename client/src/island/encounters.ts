import { bridges, onBridge, type Point } from './map.ts'
import { screen, tunnels } from './plan.ts'
import type { Navigation } from './navigation.ts'
import type { Orb } from './exploration.ts'

export const damagePerSecond = 10
export const reach = 4
export const pickupRadius = 1.25
const tuskDelay = 1.15
const stagger = 0.35
const tuskPeriod = tuskDelay + stagger
// Integrate only the portion of each cycle during which punches can land.
// This keeps counter hits consistent even when a frame spans an entire strike.
function punchTime(t: number) {
  return Math.floor(t / tuskPeriod) * tuskDelay + Math.min(t % tuskPeriod, tuskDelay)
}

// Estimate a fresh combo using only the last known health and blindness.
export function meleeSeconds(id: number, hp: number, blind: number) {
  const punching = hp / damagePerSecond
  const counters = id === 6 ? Math.max(0, Math.ceil((punching - blind) / tuskDelay) - 1) : 0
  return Math.ceil((punching + counters * stagger) * 10) / 10
}

export function alertOpacity(time?: number) {
  return time === undefined ? 0.65 : 0.55 + 0.36 * Math.cos(time * Math.PI)
}

export const guardRadius = 2.45
export const orbHpMultiplier = 5
export const windupSeconds = 3
export const leapSeconds = 0.6
export const profiles: Record<
  number,
  { alert: number; radius: number; speed: number; hp: number; water: number; ki: number }
> = {
  0: { alert: 0.54, radius: 4, speed: 3.3, hp: 60, water: 6, ki: 0 },
  2: { alert: 0, radius: 8, speed: 2.1, hp: 80, water: 8, ki: 0 },
  5: { alert: 0, radius: 2.4, speed: 1.45, hp: 7.5, water: 1, ki: 0 },
  6: { alert: 0, radius: 4.8, speed: 2.7, hp: 15, water: 2, ki: 10 },
  7: { alert: 0, radius: 7, speed: 3.6, hp: 12.5, water: 3, ki: 0 },
  8: { alert: 0, radius: 3.4, speed: 1.2, hp: 25, water: 5, ki: 20 },
}
// Show half-point health exactly without displaying floating-point noise during a combo.
export const shownHp = (hp: number) => Math.ceil(hp * 10 - 1e-8) / 10
export function lootText({ water, ki }: { water: number; ki: number }) {
  return (water ? '神水 +' + water : '神水已满') + (ki ? ' · 气 +' + ki : '')
}
type Activity = 'counter' | 'sleep' | 'charge' | 'leap' | 'patrol' | 'guard' | 'away' | 'holding' | 'defeated'
export const activities: Record<Activity, string> = {
  counter: '迎战',
  sleep: '熟睡',
  charge: '蓄力',
  leap: '飞扑',
  patrol: '巡逻',
  guard: '封路',
  away: '让路',
  holding: '持珠强化',
  defeated: '已击败',
}
type Sighting = Point & { at: number; live: boolean; activity: Activity; hp: number; blind: number }
type Stop = Point & { pause?: number; breakFromGuard?: boolean }
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

export const idleYaw = (slot: number) => (slot % 2 ? 0.52 : -0.47)

// Terrain checks during placement and actual patrol planning must agree.
export function* patrolSpokes(nav: Navigation, p: Point, yaw: number, radius: number) {
  for (let i = 0; i < 12; i++) {
    const a = yaw + i * 2.4
    const end = { x: p.x + radius * Math.sin(a), z: p.z + radius * Math.cos(a) }
    if (nav.clear(p, end)) yield end
  }
}

export type Spawn = Point & { id: number; road?: { along: Point; away: Point } }

// The seal stays on the narrowest part of the crossing. The guard walks along
// the road, then steps off it, leaving time to get through from either side.
function post(home: Point, road?: Spawn['road']) {
  if (road) {
    return {
      gate: home,
      stops: [
        { ...road.along, pause: 2.8 },
        { ...home, pause: 2.8 },
        { ...road.away, pause: 4.5, breakFromGuard: true },
        { ...home },
      ],
    }
  }
  const bridge = bridges.find((b) => distance(b, home) < 5)
  if (bridge) {
    const at = (along: number, across = 0) => onBridge(bridge, along, across)
    return {
      gate: at(0),
      stops: [
        { ...at(-0.85), pause: 2.8 },
        { ...at(0.85), pause: 2.8 },
        at(7),
        { ...at(7, 4), pause: 4.5, breakFromGuard: true },
        at(7),
        at(0.85),
      ],
    }
  }
  const tunnel = tunnels.find((t) => distance(t, home) <= t.length)!
  const sign = Math.sign(tunnel.eastWest ? home.x - tunnel.x : home.z - tunnel.z)
  const at = (along: number, across = 0) =>
    tunnel.eastWest
      ? { x: home.x + sign * along, z: home.z - across }
      : { x: home.x + across, z: home.z + sign * along }
  return {
    gate: at(-4),
    stops: [
      { ...at(-4.85), pause: 2.8 },
      { ...at(-3.15), pause: 2.8 },
      at(1),
      { ...at(1, -5), pause: 4.5, breakFromGuard: true },
      at(1),
      at(-3.15),
    ],
  }
}

export class Monster implements Point {
  readonly id: number
  readonly home: Point
  readonly profile: (typeof profiles)[number]
  readonly post?: { gate: Point; stops: Stop[] }
  x: number
  z: number
  yaw: number
  hp: number
  maxHp: number
  seen?: Sighting
  activity: Activity = 'sleep'
  target?: Orb
  carrying?: Orb
  private wait = 0
  private route: Stop[] = []
  private next = 0
  private launch?: Point
  private flight = 0
  get chargeLeft() {
    return this.activity === 'charge' ? this.wait : 0
  }
  get leapProgress() {
    return this.activity === 'leap' ? this.flight / leapSeconds : 0
  }
  get airborne() {
    return this.activity === 'leap' && this.flight < leapSeconds
  }
  get lift() {
    const t = this.leapProgress
    return 4 * t * (1 - t) * 3.6
  }
  private tuskTime = 0
  // Time relative to the impact. A negative value means the boar is winding up.
  get counter() {
    return (this.tuskTime % tuskPeriod) - tuskDelay
  }
  get recoil() {
    return this.counter >= 0 ? this.counter / stagger : undefined
  }
  blind = 0
  dazzle(seconds: number) {
    this.blind = seconds
    this.moving = false
    this.tuskTime = 0
    if (this.activity === 'counter') this.activity = 'patrol'
  }
  walked = 0
  moving = false
  constructor({ x, z, id, road }: Spawn, index: number, nav: Navigation) {
    this.id = id
    this.home = { x, z }
    this.x = x
    this.z = z
    this.yaw = idleYaw(index)
    this.profile = profiles[id]
    this.hp = this.maxHp = this.profile.hp
    if (id === 2) {
      this.post = post(this.home, road)
      this.activity = 'guard'
      let last = this.home
      for (const stop of this.post.stops) {
        const path: Stop[] = nav.route(last, stop)
        Object.assign(path[path.length - 1], stop)
        this.route.push(...path)
        last = stop
      }
    } else if (id !== 0) this.patrol(nav)
  }
  alerts(p: Point) {
    return (
      this.activity === 'sleep' &&
      Math.hypot((p.x - this.x) / screen.x, (p.z - this.z) / screen.z) <= this.profile.alert
    )
  }
  // A beam preview must account for a possible pickup before impact.
  get pickupDelay() {
    if (this.activity === 'charge') return this.blind + this.wait + leapSeconds
    if (this.activity === 'leap') return Math.max(this.blind, leapSeconds - this.flight)
    return Infinity
  }
  get sealing() {
    return this.activity === 'guard' && !this.blind
  }
  blocks(from: Point, to: Point) {
    if (!this.post || !this.sealing) return false
    const gate = this.post.gate
    return distance(to, gate) < guardRadius && distance(from, gate) >= guardRadius
  }
  get opening() {
    return this.blind + (this.activity === 'away' ? this.wait : 0)
  }
  get untilOpening() {
    if (!this.sealing) return 0
    let seconds = this.wait,
      from: Point = this
    for (let i = 0; i < this.route.length; i++) {
      const point = this.route[(this.next + i) % this.route.length]
      seconds += distance(from, point) / this.profile.speed
      if (point.breakFromGuard) break
      seconds += point.pause ?? 0
      from = point
    }
    return seconds
  }
  private patrol(nav: Navigation) {
    this.activity = 'patrol'
    this.route = []
    this.next = 0
    // Out-and-back spokes keep every leg on navigable ground, even in
    // cluttered forests. Choose the trail once, never re-plan each frame.
    const origin = { x: this.x, z: this.z }
    for (const p of patrolSpokes(nav, this, this.yaw, this.profile.radius)) {
      this.route.push({ ...p, pause: 0.8 }, origin)
      if (this.route.length === 6) break
    }
  }
  wake() {
    if (this.activity !== 'sleep') return
    this.activity = 'charge'
    this.wait = windupSeconds
  }
  private takeOff(nav: Navigation, balls: Orb[]) {
    // Commit only at launch. A star picked up during the windup is no longer eligible.
    const target = balls
      .filter((b) => b.state === 'ground' && distance(this, b) <= screen.x)
      .sort((a, b) => distance(this, a) - distance(this, b))[0]
    if (!target) return this.patrol(nav)
    this.target = target
    this.launch = { x: this.x, z: this.z }
    this.yaw = Math.atan2(target.x - this.x, target.z - this.z)
    this.activity = 'leap'
  }
  private fly(nav: Navigation, elapsed: number, player: Point) {
    const from = this.launch!,
      to = this.target!
    const step = Math.min(elapsed, leapSeconds - this.flight)
    this.flight += step
    const t = this.leapProgress
    this.x = from.x + (to.x - from.x) * t
    this.z = from.z + (to.z - from.z) * t
    this.moving = true
    if (this.flight < leapSeconds - 1e-9) return 0
    this.flight = leapSeconds
    this.x = to.x
    this.z = to.z
    this.moving = false
    // A flash cannot suspend the jump, but prevents grabbing the star on landing.
    if (this.blind) return 0
    this.launch = undefined
    this.target = undefined
    // Player pickup is recorded by scan() at the end of the frame. Give it priority on a tie.
    if (to.state !== 'ground' || distance(player, to) <= pickupRadius) this.patrol(nav)
    else {
      this.activity = 'holding'
      // Scale both values once on pickup, preserving any damage taken during windup.
      this.hp *= orbHpMultiplier
      this.maxHp *= orbHpMultiplier
      this.carrying = to
      to.state = 'carried'
      this.yaw = 0
    }
    return elapsed - step
  }
  advance(p: Point, nav: Navigation, balls: Orb[], seconds: number, threatened = false, elapsed = seconds) {
    this.tuskTime = 0
    if (this.activity === 'counter') this.activity = 'patrol'
    this.moving = false
    if (this.activity === 'defeated') return
    if (this.activity === 'sleep') {
      if (!this.alerts(p)) return
      this.wake()
    }
    if (this.blind > 0) {
      // Movement time is capped on slow frames. Blindness follows the game clock.
      const delay = Math.min(this.blind, elapsed)
      if (this.airborne) this.fly(nav, delay, p)
      this.blind -= delay
      if (this.blind > 0) return
      seconds *= 1 - delay / elapsed
      elapsed -= delay
    }
    if (this.id === 6 && threatened && nav.clear(this, p)) {
      this.activity = 'counter'
      this.yaw = Math.atan2(p.x - this.x, p.z - this.z)
      return
    }
    // Use game time for the countdown and the one ballistic leap even on slow devices.
    if (this.activity === 'charge') {
      if (elapsed + 1e-9 < this.wait) {
        this.wait -= elapsed
        return
      }
      elapsed = Math.max(0, elapsed - this.wait)
      seconds = Math.min(seconds, elapsed)
      this.wait = 0
      this.takeOff(nav, balls)
    }
    if (this.activity === 'leap') {
      elapsed = this.fly(nav, elapsed, p)
      if (elapsed <= 0) return
      seconds = Math.min(seconds, elapsed)
    }
    if (this.carrying) return
    while (seconds > 0) {
      if (!this.route.length) return
      const rest = Math.min(seconds, this.wait)
      this.wait -= rest
      seconds -= rest
      if (seconds <= 0) return
      if (this.activity === 'away') this.activity = 'guard'
      const goal = this.route[this.next]
      const length = distance(this, goal)
      const speed = this.profile.speed
      const step = Math.min(length, seconds * speed)
      if (length > 0) {
        const dx = goal.x - this.x,
          dz = goal.z - this.z
        this.yaw = Math.atan2(dx, dz)
        this.x += (dx * step) / length
        this.z += (dz * step) / length
        this.walked += step
      }
      if (step < length) {
        this.moving = true
        return
      }
      this.x = goal.x
      this.z = goal.z
      seconds -= step / speed
      if (goal.breakFromGuard) this.activity = 'away'
      this.wait = goal.pause ?? 0
      if (++this.next === this.route.length) this.next = 0
    }
  }
  hit(player: Point, seconds: number) {
    const blinded = Math.min(this.blind, seconds)
    this.blind -= blinded
    if (this.id === 6) {
      this.activity = this.blind ? 'patrol' : 'counter'
      const before = this.tuskTime
      this.tuskTime += seconds - blinded
      seconds = blinded + punchTime(this.tuskTime) - punchTime(before)
    }
    this.damage(player, damagePerSecond * seconds)
  }
  damage(player: Point, amount: number) {
    this.moving = false
    this.yaw = Math.atan2(player.x - this.x, player.z - this.z)
    this.hp = Math.max(0, this.hp - amount)
    if (this.hp > 1e-6) return
    this.blind = 0
    this.activity = 'defeated'
    this.tuskTime = 0
    this.hp = 0
    if (this.carrying) this.carrying.state = 'ground'
    this.launch = undefined
    this.carrying = this.target = undefined
    this.seen = undefined
  }
}
