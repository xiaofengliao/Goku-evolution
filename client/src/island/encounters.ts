import { partFor, partName } from './gear.ts'
import type { Point } from './map.ts'
import type { Navigation } from './navigation.ts'
export const damagePerSecond = 10
export const reach = 2
const retaliationRange = 4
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

export const guardRange = 12
export const chaseRadius = 20
export const rhinoRange = 10
export const rhinoWindup = 0.45
export const rhinoDamage = 30
export const strikePeriod = 1
export const smallHp = 20
const guardHp = 100
export const retaliationDamage = 2
const retaliationPeriod = 1.6
const rhinoSpeed = 2.1
const patrolPause = 4.5
export const driller = 4
export const earthshaker = 9
export const slam = { range: 10, damage: 80, name: '震地', windup: 1.5, period: 2, stun: 1 }
export const drillRange = 4
export const drillDamage = 150
export const profiles: Record<
  number,
  {
    alert: number
    radius: number
    speed: number
    hp: number
    attack?: {
      range: number
      damage: number
      name: string
      windup: number
      period: number
      stun?: number
    }
  }
> = {
  2: {
    alert: guardRange,
    radius: 20,
    speed: rhinoSpeed,
    hp: guardHp,
    attack: {
      range: rhinoRange,
      damage: rhinoDamage,
      name: '拳风',
      windup: rhinoWindup,
      period: strikePeriod,
    },
  },
  [driller]: {
    alert: guardRange,
    radius: 0,
    speed: 6.3,
    hp: guardHp,
    attack: {
      range: drillRange,
      damage: drillDamage,
      name: '钻击',
      windup: 0.45,
      period: 2,
    },
  },
  [earthshaker]: {
    alert: guardRange,
    radius: 0,
    speed: 1.8,
    hp: guardHp,
    attack: slam,
  },
  5: { alert: 0, radius: 2.4, speed: 1.45, hp: smallHp },
  6: { alert: 0, radius: 4.8, speed: 2.7, hp: smallHp },
  1: { alert: 0, radius: 4.2, speed: 2.5, hp: smallHp },
  3: { alert: 0, radius: 3.6, speed: 2.1, hp: smallHp },
  7: { alert: 0, radius: 3.2, speed: 1.9, hp: smallHp },
}
// Show half-point health exactly without displaying floating-point noise during a combo.
export const shownHp = (hp: number) => Math.ceil(hp * 10 - 1e-8) / 10
export function lootText(id: number) {
  const key = partFor(id)
  return key >= 0 ? partName(key) : '无掉落'
}
type Activity = 'guard' | 'return' | 'counter' | 'patrol' | 'chase' | 'attack' | 'defeated'
export const activities: Record<Activity, string> = {
  guard: '驻守',
  return: '回位',
  counter: '迎战',
  patrol: '巡逻',
  chase: '追击',
  attack: '攻击',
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
  activity: Activity = 'patrol'
  private wait = 0
  private route: Stop[] = []
  private detour: Point[] = []
  private detourTarget?: Point
  private recovery = 0
  private next = 0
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
    if (this.activity === 'counter') this.activity = 'patrol'
    if (this.activity === 'attack' || this.activity === 'chase') this.headHome()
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
    this.patrol(nav)
  }
  detects(p: Point) {
    return (
      !!this.profile.attack &&
      !this.blind &&
      this.hp > 0 &&
      distance(this, p) <= this.profile.alert &&
      (this.profile.radius > 0 || distance(this.home, p) <= chaseRadius)
    )
  }
  private headHome() {
    this.attackLeft = 0
    this.wait = 0
    this.next = 0
    this.detourTarget = undefined
    this.activity = distance(this, this.home) > 0 ? 'return' : this.profile.radius ? 'patrol' : 'guard'
  }
  attackLeft = 0
  get impactAge() {
    const attack = this.profile.attack
    return attack && this.activity === 'attack' && this.recovery > 0
      ? attack.period - this.recovery
      : Infinity
  }
  strike(player: Point, nav: Navigation, seconds: number, engaged: boolean) {
    const attack = this.profile.attack
    const ready = this.hp > 0 && !this.blind
    const recovery = this.recovery
    this.recovery = Math.max(0, recovery - seconds)
    if (attack) {
      const tracking = this.activity === 'attack' || this.activity === 'chase'
      const gap = distance(this, player)
      if (!tracking && gap > this.profile.alert) return 0
      const inTerritory = gap <= chaseRadius && distance(this.home, player) <= chaseRadius
      // A patrolling rhino can shoot from the edge of its territory, but
      // cannot be led beyond it. Stationary sentries always return home.
      const present = gap <= this.profile.alert && (this.profile.radius > 0 || inTerritory)
      if (!ready || !(present || (tracking && inTerritory))) {
        if (tracking) this.headHome()
        return 0
      }
      this.yaw = Math.atan2(player.x - this.x, player.z - this.z)
      if (gap > attack.range || (this.id !== earthshaker && !nav.clear(this, player))) {
        this.attackLeft = 0
        if (!inTerritory) {
          if (tracking) this.headHome()
        } else {
          if (this.activity !== 'chase') this.detourTarget = undefined
          this.activity = 'chase'
        }
        return 0
      }
      this.activity = 'attack'
      this.moving = false
    } else if (!ready || !engaged || distance(this, player) > retaliationRange || !nav.clear(this, player)) {
      this.attackLeft = 0
      return 0
    }
    if (!this.attackLeft)
      this.attackLeft = attack ? Math.max(recovery, attack.windup) : this.id === 6 ? tuskDelay : 0.55
    this.attackLeft -= seconds
    if (this.attackLeft > 1e-9) return 0
    this.attackLeft += attack ? attack.period : this.id === 6 ? tuskPeriod : retaliationPeriod
    if (attack) this.recovery = this.attackLeft
    return attack?.damage ?? retaliationDamage
  }
  private patrol(nav: Navigation) {
    if (!this.profile.radius) {
      this.activity = 'guard'
      return
    }
    this.activity = 'patrol'
    this.route = []
    this.next = 0
    // Out-and-back spokes keep every leg on navigable ground, even in
    // cluttered forests. Choose the trail once, never re-plan each frame.
    const pause = this.profile.attack ? patrolPause : undefined
    const origin = { x: this.x, z: this.z, pause }
    for (const p of patrolSpokes(nav, this, this.yaw, this.profile.radius)) {
      this.route.push({ ...p, pause: pause ?? 0.8 }, origin)
      if (this.route.length === 6) break
    }
  }
  advance(p: Point, nav: Navigation, seconds: number, threatened = false, elapsed = seconds) {
    this.tuskTime = 0
    if (this.activity === 'counter') this.activity = 'patrol'
    this.moving = false
    if (this.activity === 'defeated' || this.activity === 'attack') return
    const delay = Math.min(this.blind, elapsed)
    this.blind = Math.max(0, this.blind - elapsed)
    if (this.blind < 1e-9) this.blind = 0
    if (this.blind) return
    if (delay && elapsed) seconds *= 1 - delay / elapsed
    if (this.id === 6 && threatened && nav.clear(this, p)) {
      this.activity = 'counter'
      this.yaw = Math.atan2(p.x - this.x, p.z - this.z)
      return
    }
    if (this.activity === 'chase' || this.activity === 'return') {
      const returning = this.activity === 'return'
      const target = returning ? this.home : p
      const clear = nav.clear(this, target)
      if (clear) this.detourTarget = undefined
      else if (!this.detourTarget || distance(this.detourTarget, target) > 1.5) {
        // Keep detours local even when the two banks of a river are close.
        // Cache unreachable destinations too, so a stationary target on the
        // opposite bank doesn't trigger a path search on every frame.
        const within = (x: number, z: number) => Math.hypot(x - this.home.x, z - this.home.z) <= chaseRadius
        this.detour = nav.route(this, target, returning ? undefined : within)
        this.detourTarget = { x: target.x, z: target.z }
      }
      const goal = clear ? target : this.detour[0]
      if (!goal) return
      const gap = distance(this, goal)
      const stop = clear && !returning ? this.profile.attack!.range - 0.001 : 0
      const step = Math.min(seconds * this.profile.speed, gap - stop)
      if (step > 0) {
        this.yaw = Math.atan2(goal.x - this.x, goal.z - this.z)
        this.x += ((goal.x - this.x) * step) / gap
        this.z += ((goal.z - this.z) * step) / gap
        this.walked += step
        this.moving = true
      }
      if (step >= gap) {
        this.x = goal.x
        this.z = goal.z
        if (!clear) this.detour.shift()
        if (returning && (clear || !this.detour.length)) {
          this.moving = false
          this.activity = this.profile.radius ? 'patrol' : 'guard'
          this.wait = this.profile.radius ? patrolPause : 0
        }
      }
      return
    }
    while (seconds > 0) {
      if (!this.route.length) return
      const rest = Math.min(seconds, this.wait)
      this.wait -= rest
      seconds -= rest
      if (seconds <= 0) return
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
  }
}
