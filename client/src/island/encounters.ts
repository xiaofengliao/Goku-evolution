import type { Point } from './map.ts'
import { screen } from './plan.ts'
import type { Navigation } from './navigation.ts'
import type { Orb } from './exploration.ts'

export const damagePerSecond = 10
export const reach = 2
const retaliationRange = 4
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

export const rhinoRange = 7.5
export const rhinoWindup = 0.45
export const rhinoDamage = 34
export const strikePeriod = 0.8
const retaliationPeriod = 1.6
const rhinoSpeed = 2.1
export const driller = 4
export const drillRange = rhinoRange / 3
export const drillAlertRange = 7.5
export const drillDamage = rhinoDamage * 3
export const holderRadius = 1.65
export const informant = 9
export const orbHpMultiplier = 5
export const windupSeconds = 3
export const leapSeconds = 0.6
export const profiles: Record<
  number,
  {
    alert: number
    radius: number
    speed: number
    hp: number
    water: number
    ki: number
    attack?: { alertRange: number; range: number; damage: number; name: string }
  }
> = {
  0: { alert: 0.54, radius: 4, speed: 3.3, hp: 60, water: 6, ki: 0 },
  2: {
    alert: 0,
    radius: 5,
    speed: rhinoSpeed,
    hp: 80,
    water: 8,
    ki: 0,
    attack: { alertRange: rhinoRange, range: rhinoRange, damage: rhinoDamage, name: '重拳' },
  },
  [driller]: {
    alert: 0,
    radius: 5,
    speed: rhinoSpeed * 2,
    hp: 80,
    water: 8,
    ki: 0,
    attack: { alertRange: drillAlertRange, range: drillRange, damage: drillDamage, name: '钻击' },
  },
  5: { alert: 0, radius: 2.4, speed: 1.45, hp: 7.5, water: 3, ki: 0 },
  6: { alert: 0, radius: 4.8, speed: 2.7, hp: 15, water: 6, ki: 0 },
  7: { alert: 0, radius: 7, speed: 3.6, hp: 12.5, water: 0, ki: 10 },
  8: { alert: 0, radius: 3.4, speed: 1.2, hp: 25, water: 0, ki: 20 },
  [informant]: { alert: 0, radius: 3.8, speed: 1.8, hp: 18, water: 0, ki: 0 },
}
// Show half-point health exactly without displaying floating-point noise during a combo.
export const shownHp = (hp: number) => Math.ceil(hp * 10 - 1e-8) / 10
export function lootText({ water, ki }: { water: number; ki: number }) {
  if (water) return '神水 +' + water
  if (ki) return '药水 · 回气 ' + ki
  return '线索概率 1/3'
}
type Activity =
  'counter' | 'sleep' | 'charge' | 'leap' | 'patrol' | 'chase' | 'attack' | 'holding' | 'defeated'
export const activities: Record<Activity, string> = {
  counter: '迎战',
  sleep: '熟睡',
  charge: '蓄力',
  leap: '飞扑',
  patrol: '巡逻',
  chase: '追击',
  attack: '攻击',
  holding: '持珠强化',
  defeated: '已击败',
}
type Sighting = Point & { at: number; live: boolean; activity: Activity; hp: number; blind: number }
type Stop = Point & { pause?: number }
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

export type Spawn = Point & { id: number }

export class Monster implements Point {
  readonly id: number
  readonly home: Point
  readonly profile: (typeof profiles)[number]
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
  private offPatrol = false
  private returnPath: Point[] = []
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
    this.attackLeft = 0
    if (this.activity === 'counter' || this.activity === 'attack' || this.activity === 'chase')
      this.activity = 'patrol'
  }
  walked = 0
  moving = false
  constructor({ x, z, id }: Spawn, index: number, nav: Navigation) {
    this.id = id
    this.home = { x, z }
    this.x = x
    this.z = z
    this.yaw = idleYaw(index)
    this.profile = profiles[id]
    this.hp = this.maxHp = this.profile.hp
    if (id !== 0) this.patrol(nav)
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
  // Alarm and impact distances are in tiles. The sleeping toad's ellipse is in screens.
  detects(p: Point, nav: Navigation) {
    const attack = this.profile.attack
    return (
      !!attack && !this.blind && this.hp > 0 && distance(this, p) <= attack.alertRange && nav.clear(this, p)
    )
  }
  attackLeft = 0
  private struck = false
  get impactAge() {
    return this.struck && this.activity === 'attack' ? strikePeriod - this.attackLeft : Infinity
  }
  strike(player: Point, nav: Navigation, seconds: number, engaged: boolean) {
    const attack = this.profile.attack
    const ready = this.hp > 0 && !this.blind && !this.airborne && this.activity !== 'sleep'
    const alerted = attack
      ? this.detects(player, nav)
      : engaged && distance(this, player) <= retaliationRange && nav.clear(this, player)
    if (!ready || !alerted) {
      this.attackLeft = 0
      if (this.activity === 'attack' || this.activity === 'chase') this.activity = 'patrol'
      return 0
    }
    if (attack) {
      this.yaw = Math.atan2(player.x - this.x, player.z - this.z)
      if (distance(this, player) > attack.range) {
        this.activity = 'chase'
        this.attackLeft = 0
        return 0
      }
      this.activity = 'attack'
      this.moving = false
    }
    if (!this.attackLeft) {
      this.struck = false
      this.attackLeft = attack ? rhinoWindup : this.id === 6 ? tuskDelay : 0.55
    }
    this.attackLeft -= seconds
    if (this.attackLeft > 1e-9) return 0
    this.struck = true
    this.attackLeft += attack ? strikePeriod : this.id === 6 ? tuskPeriod : retaliationPeriod
    return attack?.damage ?? 2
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
  private nearestPrize(balls: Orb[]) {
    let nearest: Orb | undefined
    let best = Infinity
    for (const ball of balls) {
      if (ball.state !== 'ground') continue
      const d = distance(this, ball)
      if (d <= screen.x && d < best) {
        nearest = ball
        best = d
      }
    }
    return nearest
  }
  wake(nav: Navigation, balls: Orb[]) {
    if (this.activity !== 'sleep') return
    if (!this.nearestPrize(balls)) return this.patrol(nav)
    this.activity = 'charge'
    this.wait = windupSeconds
  }
  private takeOff(target: Orb) {
    this.target = target
    this.launch = { x: this.x, z: this.z }
    this.yaw = Math.atan2(target.x - this.x, target.z - this.z)
    this.activity = 'leap'
  }
  private fly(nav: Navigation, elapsed: number) {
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
    if (to.state !== 'ground') this.patrol(nav)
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
    if (this.activity === 'defeated' || this.activity === 'attack') return
    if (this.activity === 'sleep') {
      if (!this.alerts(p)) return
      this.wake(nav, balls)
    }
    // Keep the closest remaining prize eligible until launch. If the last one
    // disappears, cancel the countdown immediately, even during a solar flare.
    const prize = this.activity === 'charge' ? this.nearestPrize(balls) : undefined
    if (this.activity === 'charge' && !prize) {
      this.wait = 0
      this.patrol(nav)
    }
    if (this.blind > 0) {
      // Movement time is capped on slow frames. Blindness follows the game clock.
      const delay = Math.min(this.blind, elapsed)
      if (this.airborne) this.fly(nav, delay)
      this.blind -= delay
      if (this.blind > 1e-9) return
      this.blind = 0
      seconds *= elapsed ? 1 - delay / elapsed : 0
      elapsed -= delay
    }
    if (this.id === 6 && threatened && nav.clear(this, p)) {
      this.activity = 'counter'
      this.yaw = Math.atan2(p.x - this.x, p.z - this.z)
      return
    }
    // Use game time for the countdown and the one ballistic leap even on slow devices.
    if (prize) {
      if (elapsed + 1e-9 < this.wait) {
        this.wait -= elapsed
        return
      }
      elapsed = Math.max(0, elapsed - this.wait)
      seconds = Math.min(seconds, elapsed)
      this.wait = 0
      this.takeOff(prize)
    }
    if (this.activity === 'leap') {
      elapsed = this.fly(nav, elapsed)
      if (elapsed <= 0) return
      seconds = Math.min(seconds, elapsed)
    }
    if (this.carrying) return
    if (this.activity === 'chase') {
      // strike() verified a clear path. Enter the inner circle before starting a fresh windup.
      const gap = distance(this, p)
      const step = Math.min(seconds * this.profile.speed, gap - this.profile.attack!.range + 0.001)
      if (step > 0) {
        this.x += ((p.x - this.x) * step) / gap
        this.z += ((p.z - this.z) * step) / gap
        this.walked += step
        this.moving = true
        this.wait = 0
        this.offPatrol = true
      }
      return
    }
    // A chase can round a corner. Rejoin the next patrol leg without cutting through terrain.
    if (this.offPatrol && this.route.length) {
      this.returnPath = nav.route(this, this.route[this.next])
      this.offPatrol = false
    }
    while (seconds > 0) {
      if (!this.route.length) return
      const rest = Math.min(seconds, this.wait)
      this.wait -= rest
      seconds -= rest
      if (seconds <= 0) return
      const goal = this.returnPath[0] ?? this.route[this.next]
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
      if (this.returnPath.length) {
        this.returnPath.shift()
        if (this.returnPath.length) continue
      }
      this.wait = this.route[this.next].pause ?? 0
      if (++this.next === this.route.length) this.next = 0
    }
  }
  hit(player: Point, seconds: number) {
    const blinded = Math.min(this.blind, seconds)
    this.blind -= blinded
    if (this.blind < 1e-9) this.blind = 0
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
    this.attackLeft = 0
    this.tuskTime = 0
    this.hp = 0
    if (this.carrying) this.carrying.state = 'ground'
    this.launch = undefined
    this.carrying = this.target = undefined
    this.seen = undefined
  }
}
