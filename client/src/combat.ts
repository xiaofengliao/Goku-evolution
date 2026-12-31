import type { Stars } from './relics'

export type Point = { x: number; z: number }
export type Action = 'punch' | 'shot' | 'dash' | 'burst' | 'jump'
export type Input = Point & Record<Action, boolean>
export type Kind = 'hero' | 'guard' | 'archer' | 'chief'
type EventName =
  | Action
  | 'hurt'
  | 'strike'
  | 'kill'
  | 'enemyShot'
  | 'wave'
  | 'won'
  | 'lost'
  | 'impact'
  | 'rush'
  | 'charge'
  | 'land'
  | 'perfect'
export type BattleEvent = Point & { name: EventName; y: number; value: number; yaw: number; heavy: boolean }
export type Projectile = Point & {
  vx: number
  vz: number
  y: number
  vy: number
  life: number
  hostile: boolean
}
export const radius = 14
export const emptyInput = (): Input => ({
  x: 0,
  z: 0,
  punch: false,
  shot: false,
  dash: false,
  burst: false,
  jump: false,
})
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const angle = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
export const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export const forward = (yaw: number) => ({ x: Math.sin(yaw), z: -Math.cos(yaw) })
export const cost = { shot: 14, burst: 60 }
const actions: Action[] = ['punch', 'shot', 'jump', 'burst', 'dash']
export const dashDuration = 0.193
export const perfectWindow = 0.167
export const threatRadius = (f: Fighter) => (f.kind === 'chief' ? 3.9 : f.kind === 'guard' ? 2.5 : 0.97)
export const windupTime = (f: Fighter) => (f.kind === 'chief' ? 0.74 : 0.54)
function threatens(f: Fighter, p: Fighter) {
  return (
    p.y < 1.25 &&
    distance(f, p) < threatRadius(f) &&
    (f.kind === 'chief' || Math.abs(turn(f.aim, angle(f, p))) < 1.5)
  )
}
const smooth = (t: number) => t * t * (3 - 2 * t)
export const melee = [
  { contact: 0.067, duration: 0.222, damage: 16, reach: 1.38, arc: 1.13 },
  { contact: 0.083, duration: 0.241, damage: 16, reach: 1.48, arc: 1.32 },
  { contact: 0.158, duration: 0.46, damage: 30, reach: 1.86, arc: 2.22 },
]
export const cooldown = { dash: 0.85, burst: 7, shot: 0.34, punch: melee[0].duration }
export const waves: [Kind, number, number, Stars?][][] = [
  [
    ['guard', 0.6, -2.1, 4],
    ['guard', -5.6, 0.5, 1],
    ['guard', 5.3, 0.9, 2],
  ],
  [
    ['guard', -4, 1],
    ['guard', 4, 1],
    ['guard', 0, 0, 5],
    ['archer', 4, -5, 3],
    ['archer', -4, -5, 6],
  ],
  [['chief', 0, -1.5, 7]],
]
const maxHp = { hero: 100, guard: 55, archer: 40, chief: 320 }
export class Fighter {
  orb?: Stars
  y = 0
  vy = 0
  yaw = 0
  vx = 0
  vz = 0
  moving = false
  attack = 0
  swing = 0
  duration = 0
  contact = 0
  connected = false
  hitDuration = 0.1
  landing = 0
  down = 0
  start(swing: number, contact: number, duration: number) {
    this.swing = swing
    this.contact = contact
    this.attack = this.duration = duration
    this.connected = false
  }
  hit = 0
  wait = 0
  windup = 0
  aim = 0
  hp: number
  maxHp: number
  kind: Kind
  x: number
  z: number
  constructor(kind: Kind, x: number, z: number) {
    this.kind = kind
    this.x = x
    this.z = z
    this.hp = this.maxHp = maxHp[kind]
  }
  get size() {
    return this.kind === 'chief' ? 1.55 : this.kind === 'hero' ? 1 : 0.93
  }
}

function move(f: Fighter, dir: Point, step: number) {
  f.x += dir.x * step
  f.z += dir.z * step
}
function contain(f: Fighter) {
  const r = Math.hypot(f.x, f.z)
  if (r > radius) {
    f.x *= radius / r
    f.z *= radius / r
  }
}

export class Battle {
  mode: 'ready' | 'playing' | 'won' | 'lost' = 'ready'
  player = new Fighter('hero', -1.45, 6.5)
  enemies: Fighter[] = []
  shots: Projectile[] = []
  events: BattleEvent[] = []
  energy = 100
  wave = 0
  elapsed = 0
  intermission = 0
  combo = 0
  comboTime = 0
  collected = new Set<Stars>()
  kills = 0
  target?: Fighter
  locked = false
  dash = 0
  dashDir: Point = { x: 0, z: 0 }
  backstep = false
  invincible = 0
  cd = { dash: 0, burst: 0, shot: 0, punch: 0 }
  fallen: Fighter[] = []
  counter = 0
  stop = 0
  private walk: Point = { x: 0, z: 0 }
  private moveYaw = 0
  private moveHold = 0
  // Keep camera-relative controls stable through quick changes of direction.
  get freeMovement() {
    return this.moveHold > 0 && !this.player.hit
  }
  private focus?: Fighter
  private travel = 0
  private chain = 0
  private chainTime = 0

  constructor() {
    this.spawn()
  }

  frameOpening(aspect: number) {
    if (this.mode !== 'ready') return
    const spread = Math.min(1, Math.max(0.48, aspect * 1.27))
    this.enemies.slice(1).forEach((f, i) => {
      f.x = waves[0][i + 1][1] * spread
      f.yaw = angle(f, this.player)
    })
    if (this.target) this.player.yaw = angle(this.player, this.target)
  }

  private spawn() {
    this.enemies = waves[this.wave].map(([kind, x, z, orb], i) => {
      const f = new Fighter(kind, x, z)
      f.orb = orb
      f.wait = 0.55 + i * 0.32
      f.yaw = angle(f, this.player)
      return f
    })
    this.counter = this.chain = this.chainTime = this.invincible = 0
    this.walk = { x: 0, z: 0 }
    this.moveHold = 0
    this.backstep = false
    this.focus = undefined
    this.fallen = []
    this.clearInput()
    this.cd = { dash: 0, burst: 0, shot: 0, punch: 0 }
    this.target = this.enemies[0]
    this.locked = false
    this.player.yaw = angle(this.player, this.target)
  }

  cycle() {
    if (!this.enemies.length) return
    this.target = this.enemies[(this.enemies.indexOf(this.target!) + 1) % this.enemies.length]
    this.locked = true
  }

  private emit(name: EventName, f: Fighter, value = 0, yaw = f.yaw, heavy = false) {
    this.events.push({ name, x: f.x, y: f.y + f.size * 1.3, z: f.z, yaw, value, heavy })
  }

  private damage(f: Fighter, amount: number, yaw: number, push: number, heavy = false) {
    const hero = f === this.player
    if (f.hp <= 0 || (hero && this.invincible > 0)) return
    if (hero) {
      this.invincible = 0.58
      this.combo = 0
      this.stop = Math.max(this.stop, heavy ? 0.073 : 0.043)
      this.chainTime = 0
      this.walk.x = this.walk.z = 0
    } else {
      this.combo++
      this.comboTime = 2.1
    }
    f.hp = Math.max(0, f.hp - amount)
    f.hit = f.hitDuration = f.kind === 'chief' ? 0.09 : hero ? 0.146 : heavy ? 0.43 : 0.205
    // Light foes stagger out of their wind-up. The chief's slam has armor.
    if (f.kind !== 'chief' || !f.hp) {
      f.attack = f.windup = 0
      f.wait = Math.max(f.wait, 0.25)
    }
    if (!hero && (!f.hp || (heavy && f.kind !== 'chief'))) {
      f.vy = f.hp ? 4.3 : 6.8
      f.y = Math.max(0.001, f.y)
      push = Math.max(push, 24)
    }
    f.vx = (Math.sin(yaw) * push) / f.size
    f.vz = (-Math.cos(yaw) * push) / f.size
    this.emit(hero ? 'hurt' : 'strike', f, amount, yaw, heavy)
    if (!f.hp && !hero) {
      this.kills++
      this.fallen.push(f)
      this.stop = Math.max(this.stop, 0.07)
      if (f.orb) this.collected.add(f.orb)
      this.emit('kill', f, f.orb, yaw, heavy)
    }
  }

  private shoot(f: Fighter, target: Fighter, yaw: number) {
    const hostile = f !== this.player
    const speed = hostile ? 9 : 26
    const y = f.y + 1.38
    this.shots.push({
      x: f.x,
      z: f.z,
      y,
      vx: Math.sin(yaw) * speed,
      vz: -Math.cos(yaw) * speed,
      vy: ((1.15 * target.size - y) * speed) / Math.max(1, distance(f, target)),
      life: 2.5,
      hostile,
    })
    this.emit(hostile ? 'enemyShot' : 'shot', f)
  }

  // Keep one intentional tap through recovery or hit-stop. Holding a button
  // still repeats it, but releasing it never queues another automatic attack.
  private buffered?: { action: Action; remaining: number; direction?: Point }
  private previous = emptyInput()
  private capture(input: Input, dt: number) {
    if (this.buffered && (this.buffered.remaining -= dt) <= 0) this.buffered = undefined
    for (const action of actions) {
      if (input[action] && !this.previous[action]) {
        const length = Math.hypot(input.x, input.z)
        this.buffered = {
          action,
          remaining: action === 'punch' ? 0.21 : 0.16,
          direction: action === 'dash' && length ? { x: input.x / length, z: input.z / length } : undefined,
        }
      }
      this.previous[action] = input[action]
    }
  }
  clearInput() {
    this.buffered = undefined
    this.previous = emptyInput()
  }
  private consume(action: Action) {
    if (this.buffered?.action === action) this.buffered = undefined
  }

  private startMelee(target: Fighter) {
    const p = this.player
    this.chain = this.chainTime > 0 ? (this.chain % 3) + 1 : 1
    const strike = melee[this.chain - 1]
    // Travel to contact over time. Long openers get extra approach frames.
    const gap = Math.max(0, distance(p, target) - 1.25)
    const approach = Math.min(0.245, Math.max(0, (gap - 1.2) / 23))
    p.start(this.chain, strike.contact + approach, strike.duration + approach)
    this.chainTime = p.duration + 0.42
    this.cd.punch = p.duration
    this.focus = target
    this.travel = Math.min(gap, 1.45 + approach * 24)
    if (approach > 0.06) this.emit('rush', p, 0, angle(p, target))
  }

  private meleeContact() {
    const p = this.player
    const strike = melee[p.swing - 1]
    const counter = this.counter > 0
    const heavy = p.swing === 3 || counter
    this.emit('punch', p, p.swing)
    for (const f of this.enemies) {
      const dir = angle(p, f)
      if (
        distance(p, f) > strike.reach + f.size * 0.5 ||
        Math.abs(turn(p.yaw, dir)) > strike.arc ||
        Math.abs(p.y - f.y) > 1.62 * f.size
      )
        continue
      this.damage(f, strike.damage + (counter ? 16 : 0), dir, p.swing === 3 ? 26 : 4.5, heavy)
      this.counter = 0
      this.energy = Math.min(100, this.energy + 9)
      this.stop = Math.max(this.stop, heavy ? 0.092 : 0.033)
    }
  }

  private advanceAttack(dt: number) {
    const p = this.player
    const elapsed = p.duration - p.attack
    const target = this.focus
    if (p.connected) return
    if (target && target.hp && p.swing !== 4) {
      const dir = angle(p, target)
      // Even a shot fired straight out of a 180-degree turn must line up
      // by the contact frame. Never use a partially turned aim for a hit.
      const remaining = Math.max(0, p.contact - elapsed)
      p.yaw += turn(p.yaw, dir) * Math.max(1 - Math.exp(-38 * dt), dt / (remaining + dt))
      if (p.swing <= 3) {
        const progress = Math.min(1, elapsed / p.contact)
        const prior = Math.max(0, (elapsed - dt) / p.contact)
        const step = this.travel * (smooth(progress) - smooth(prior))
        move(p, forward(dir), Math.min(Math.max(0, distance(p, target) - 1.22), step))
        contain(p)
      }
    }
    if (elapsed + 1e-6 < p.contact) return
    p.connected = true
    if (p.swing <= 3) this.meleeContact()
    else if (p.swing === 4) {
      this.emit('burst', p)
      for (const f of this.enemies) {
        if (distance(p, f) <= 10) this.damage(f, 48, angle(p, f), 30, true)
      }
      this.stop = Math.max(this.stop, 0.064)
    } else {
      this.shoot(p, target?.hp ? target : this.target!, p.yaw)
    }
  }

  private locomotion(dt: number, dir: Point, length: number, target: Fighter, aiming = false) {
    const p = this.player
    if (aiming) {
      this.moveHold = 0
    } else if (length) {
      this.moveYaw = Math.atan2(dir.x, -dir.z)
      this.moveHold = 0.2
    } else if (!p.y) {
      this.moveHold = Math.max(0, this.moveHold - dt)
    }

    // Brake into a reversal. Forward acceleration resumes as the hips turn.
    const error = turn(p.yaw, this.moveYaw)
    const pace = aiming ? 2.4 : 7.5 * (1 - 0.75 * Math.max(0, -Math.cos(error)))
    const speed = pace * Math.min(length, 1)
    const response = 1 - Math.exp(-dt * (length ? 24 : 36))
    this.walk.x += (dir.x * speed - this.walk.x) * response
    this.walk.z += (dir.z * speed - this.walk.z) * response
    const x = p.x,
      z = p.z
    move(p, this.walk, dt)
    contain(p)
    p.moving = Math.hypot(p.x - x, p.z - z) > dt * 0.15
    // At the arena rim, follow the tangent if the wall deflected our step.
    if (!aiming && length && p.moving && Math.hypot(p.x, p.z) >= radius - 1e-6) {
      this.moveYaw = Math.atan2(p.x - x, z - p.z)
    }
    const yaw = this.freeMovement ? this.moveYaw : angle(p, target)
    p.yaw += turn(p.yaw, yaw) * (1 - Math.exp(-dt * (this.freeMovement ? 30 : 10)))
  }

  private act(dt: number, input: Input) {
    const p = this.player
    const target = this.target!
    const length = Math.hypot(input.x, input.z)
    const dir = length ? { x: input.x / length, z: input.z / length } : forward(angle(p, target))
    const queued = this.buffered?.action
    p.moving = false
    this.energy = Math.min(100, this.energy + dt * 5)
    this.invincible -= dt
    this.chainTime -= dt
    this.counter = Math.max(0, this.counter - dt)
    for (const key of Object.keys(this.cd) as (keyof typeof cooldown)[]) {
      this.cd[key] = Math.max(0, this.cd[key] - dt)
    }
    if ((input.dash || queued === 'dash') && !this.cd.dash && !(p.attack && p.swing === 4 && !p.connected)) {
      if (
        queued === 'dash' &&
        this.enemies.some(
          (f) => f.kind !== 'archer' && f.windup > 0 && f.windup <= perfectWindow && threatens(f, p),
        )
      ) {
        this.counter = 1.25
        this.energy = Math.min(100, this.energy + 15)
        this.emit('perfect', p)
      }
      // A quick directional tap can end before hit-stop releases the dodge.
      const dodge = this.buffered?.direction ?? (length ? dir : undefined)
      const facing = dodge ?? forward(angle(p, target))
      this.consume('dash')
      if (p.attack && p.swing === 5 && !p.connected) {
        this.energy = Math.min(100, this.energy + cost.shot)
        this.cd.shot = 0
      }
      this.dash = dashDuration
      this.invincible = 0.29
      this.cd.dash = cooldown.dash
      // A neutral dodge retreats at melee range instead of crossing the
      // opponent and flipping the camera. Directional dashes still cross.
      this.backstep = !dodge && distance(p, target) < 3.6
      this.moveYaw = Math.atan2(facing.x, -facing.z)
      this.moveHold = 0.15
      this.dashDir = this.backstep ? { x: -facing.x, z: -facing.z } : facing
      p.attack = p.hit = this.cd.punch = 0
      p.vx = p.vz = this.walk.x = this.walk.z = 0
      this.emit('dash', p, 0, angle({ x: 0, z: 0 }, this.dashDir))
    }
    if (this.dash > 0) {
      p.yaw += turn(p.yaw, this.moveYaw) * (1 - Math.exp(-dt * 65))
      const before = this.dash / dashDuration
      this.dash = Math.max(0, this.dash - dt)
      move(p, this.dashDir, 4.15 * (before ** 2 - (this.dash / dashDuration) ** 2))
      return
    }
    if (p.hit > 0) return
    if ((input.jump || queued === 'jump') && !p.y && !p.attack) {
      this.consume('jump')
      this.emit('jump', p)
      p.vy = 9
      p.y = 0.001
    }
    if (!p.attack) {
      const canBurst = !this.cd.burst && this.energy >= cost.burst
      const canShoot = !this.cd.shot && this.energy >= cost.shot
      if ((input.burst || queued === 'burst') && canBurst) {
        this.consume('burst')
        this.cd.burst = cooldown.burst
        this.energy -= cost.burst
        this.invincible = 0.63
        p.start(4, 0.158, 0.46)
        this.emit('charge', p)
      } else if ((input.shot || queued === 'shot') && canShoot && (!input.punch || queued === 'shot')) {
        this.consume('shot')
        p.start(5, 0.042, 0.24)
        this.focus = target
        this.cd.shot = cooldown.shot
        this.energy -= cost.shot
      } else if ((input.punch || queued === 'punch') && !this.cd.punch) {
        this.consume('punch')
        this.startMelee(target)
      }
    }
    // Let a directional input lead out of the recovery of a single strike.
    // Continuous combos retain their aim between contacts.
    const recovering = p.connected && p.attack < (p.duration - p.contact) * 0.45
    if (input.shot && p.swing === 5 && p.connected && this.cd.shot > 0) {
      // Stay aimed between sustained shots instead of spinning twice per shot.
      this.locomotion(dt, dir, length, target, true)
    } else if (p.attack && !(recovering && length && !input.punch && !input.shot)) {
      // During a strike only the authored lunge moves the planted feet.
      this.walk.x = this.walk.z = this.moveHold = 0
      this.advanceAttack(dt)
    } else {
      this.locomotion(dt, dir, length, target)
    }
  }
  private ai(f: Fighter, dt: number, i: number) {
    const p = this.player
    const d = distance(f, p)
    const ranged = f.kind === 'archer'
    const boss = f.kind === 'chief'
    f.moving = false
    f.wait -= dt
    if (f.windup > 0) {
      f.windup = Math.max(0, f.windup - dt)
      if (!f.windup) {
        f.start(ranged ? 5 : 6, 0, 0.34)
        f.connected = true
        if (ranged) this.shoot(f, p, f.aim)
        else {
          this.emit('impact', f, threatRadius(f), f.yaw, boss)
          if (threatens(f, p)) {
            this.damage(p, boss ? 21 : 9, angle(f, p), boss ? 32 : 13, boss)
          }
        }
        f.wait = boss ? (f.hp <= f.maxHp / 2 ? 0.35 : 0.65) : ranged ? 2.3 : 1.25 + i * 0.15
      }
      return
    }
    if (f.hit > 0 || f.attack > 0) return
    f.yaw = angle(f, p)
    const range = boss ? 3.1 : ranged ? 13 : 1.9
    if (d <= range && f.wait <= 0) {
      f.aim = f.yaw
      f.windup = windupTime(f)
    } else if (d > range || (ranged && d < 5)) {
      f.moving = true
      move(f, forward(f.yaw), dt * (boss ? 4.2 : ranged ? (d < 5 ? -2.6 : 2) : 2.4 + 0.18 * i))
    }
  }

  private projectiles(dt: number) {
    this.shots = this.shots.filter((s) => {
      s.life -= dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.z += s.vz * dt
      const victim = (s.hostile ? [this.player] : this.enemies).find(
        (f) => f.hp && distance(s, f) < 0.72 * f.size && s.y > f.y && s.y < f.y + 2.35 * f.size,
      )
      if (victim) this.damage(victim, s.hostile ? 8 : 19, Math.atan2(s.vx, -s.vz), 5)
      return !victim && s.life > 0 && Math.hypot(s.x, s.z) < radius + 1
    })
  }

  private integrate(f: Fighter, dt: number) {
    f.x += f.vx * dt
    f.z += f.vz * dt
    const drag = Math.exp(-(f.hp ? 8 : 6) * dt)
    f.vx *= drag
    f.vz *= drag
    const wasAbove = f.y > 0
    f.y = Math.max(0, f.y + f.vy * dt)
    f.vy = f.y ? f.vy - 23 * dt : 0
    f.landing = Math.max(0, f.landing - dt)
    if (wasAbove && !f.y) {
      f.landing = 0.18
      this.emit('land', f)
    }
    f.attack = Math.max(0, f.attack - dt)
    f.hit = Math.max(0, f.hit - dt)
  }

  // Called at a fixed 120 Hz so fast shots and dashes cannot skip a collision.
  step(dt: number, input: Input) {
    if (this.mode === 'ready' && Object.values(input).some(Boolean)) this.mode = 'playing'
    if (this.mode === 'playing') this.capture(input, dt)
    if (this.stop > 0) {
      this.stop = Math.max(0, this.stop - dt)
      return
    }
    for (const f of this.fallen) {
      this.integrate(f, dt)
      f.down += dt
      contain(f)
    }
    if (this.fallen.length) this.fallen = this.fallen.filter((f) => f.down < 0.84)
    if (this.mode !== 'playing') {
      if (this.mode === 'lost') this.player.down = Math.min(0.5, this.player.down + dt)
      if (this.mode !== 'ready') {
        this.integrate(this.player, dt)
        contain(this.player)
      }
      return
    }
    this.elapsed += dt
    this.comboTime -= dt
    if (this.comboTime <= 0) this.combo = 0
    const p = this.player
    if (this.intermission) {
      this.integrate(p, dt)
      this.intermission = Math.max(0, this.intermission - dt)
      if (!this.intermission) {
        this.wave++
        this.player = new Fighter('hero', -1.45, 6.5)
        this.player.hp = Math.min(100, p.hp + 25)
        this.energy = 100
        this.spawn()
        this.emit('wave', this.player)
      }
      return
    }
    const fighters = [p, ...this.enemies]
    for (const f of fighters) this.integrate(f, dt)
    const closest = this.enemies.reduce((a, b) => (distance(p, a) < distance(p, b) ? a : b))
    if (
      !this.target ||
      (!this.locked &&
        (!p.attack || p.connected) &&
        distance(p, closest) + (distance(p, closest) < 4 ? 0.65 : 2.15) < distance(p, this.target))
    ) {
      this.target = closest
    }
    this.act(dt, input)
    this.enemies.forEach((f, i) => {
      if (f.hp) this.ai(f, dt, i)
    })
    this.projectiles(dt)
    for (let i = 0; i < fighters.length; i++) {
      const a = fighters[i]
      for (const b of fighters.slice(i + 1)) {
        if (!a.hp || !b.hp) continue
        if (a === p && (this.dash || p.y > 1.5)) continue
        const overlap = 0.57 * (a.size + b.size) - distance(a, b)
        if (overlap > 0) {
          const v = forward(angle(a, b))
          move(a, v, -overlap / 2)
          move(b, v, overlap / 2)
        }
      }
      contain(a)
    }
    this.enemies = this.enemies.filter((f) => f.hp)
    if (!this.target.hp) {
      this.target = undefined
      this.locked = false
    }
    if (!p.hp) {
      this.mode = 'lost'
      this.emit('lost', p)
    } else if (!this.enemies.length) {
      this.shots = []
      if (this.wave === waves.length - 1) {
        this.mode = 'won'
        this.emit('won', p)
      } else {
        this.intermission = 1.6
        p.moving = false
        this.dash = 0
      }
    }
  }
}
