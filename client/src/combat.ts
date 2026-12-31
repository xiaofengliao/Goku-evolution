export type Point = { x: number; z: number }
export type Action = 'punch' | 'shot' | 'dash' | 'burst' | 'jump'
export type Input = Point & Record<Action, boolean>
export type Kind = 'hero' | 'guard' | 'archer' | 'chief'
type EventName = Action | 'hurt' | 'strike' | 'kill' | 'enemyShot' | 'wave' | 'won' | 'lost' | 'impact'
export type BattleEvent = Point & { name: EventName; y: number; value: number; yaw: number }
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
export const cooldown = { dash: 1.15, burst: 7, shot: 0.34, punch: 0.31 }
export const waves: [Kind, number, number][][] = [
  [
    ['guard', 0.6, -2.1],
    ['guard', -5.6, 0.5],
    ['guard', 5.3, 0.9],
  ],
  [
    ['guard', -4, 1],
    ['guard', 4, 1],
    ['guard', 0, 0],
    ['archer', 4, -5],
    ['archer', -4, -5],
  ],
  [['chief', 0, -1.5]],
]
const maxHp = { hero: 100, guard: 55, archer: 40, chief: 320 }
export class Fighter {
  y = 0
  vy = 0
  yaw = 0
  vx = 0
  vz = 0
  moving = false
  attack = 0
  swing = 0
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
  kills = 0
  target?: Fighter
  locked = false
  dash = 0
  dashDir: Point = { x: 0, z: 0 }
  invincible = 0
  cd = { dash: 0, burst: 0, shot: 0, punch: 0 }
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
    this.enemies = waves[this.wave].map(([kind, x, z], i) => {
      const f = new Fighter(kind, x, z)
      f.wait = 0.55 + i * 0.32
      f.yaw = angle(f, this.player)
      return f
    })
    this.chain = this.chainTime = this.invincible = 0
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

  private emit(name: EventName, f: Fighter, value = 0) {
    this.events.push({ name, x: f.x, y: f.y + f.size * 1.3, z: f.z, yaw: f.yaw, value })
  }

  private damage(f: Fighter, amount: number, yaw: number, push: number) {
    const hero = f === this.player
    if (f.hp <= 0 || (hero && this.invincible > 0)) return
    if (hero) {
      this.invincible = 0.58
      this.combo = 0
    } else {
      this.combo++
      this.comboTime = 2.1
    }
    f.hp = Math.max(0, f.hp - amount)
    f.hit = f.kind === 'chief' ? 0.08 : 0.21
    f.vx = (Math.sin(yaw) * push) / f.size
    f.vz = (-Math.cos(yaw) * push) / f.size
    this.emit(hero ? 'hurt' : 'strike', f, amount)
    if (!f.hp && !hero) {
      this.kills++
      this.emit('kill', f)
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

  private act(dt: number, input: Input) {
    const p = this.player
    const target = this.target!
    const length = Math.hypot(input.x, input.z)
    const dir = length ? { x: input.x / length, z: input.z / length } : forward(p.yaw)
    p.moving = length > 0
    this.energy = Math.min(100, this.energy + dt * 5)
    this.dash = Math.max(0, this.dash - dt)
    this.invincible -= dt
    this.chainTime -= dt
    for (const key of Object.keys(this.cd) as (keyof typeof cooldown)[]) {
      this.cd[key] = Math.max(0, this.cd[key] - dt)
    }
    if (input.dash && !this.cd.dash) {
      this.dash = 0.17
      this.invincible = 0.3
      this.cd.dash = cooldown.dash
      this.dashDir = dir
      this.emit('dash', p)
    }
    if (this.dash) {
      move(p, this.dashDir, dt * 24)
      return
    }
    if (p.hit > 0) return
    if (input.jump && !p.y) {
      this.emit('jump', p)
      p.vy = 9
      p.y = 0.001
    }
    if (length) move(p, dir, dt * (p.attack > 0 ? 3 : 6.6) * Math.min(1, length))
    const yaw = angle(p, target)
    p.yaw += turn(p.yaw, yaw) * Math.min(1, 16 * dt)
    if (p.attack > 0) return
    if (input.burst && !this.cd.burst && this.energy >= cost.burst) {
      this.cd.burst = cooldown.burst
      this.energy -= cost.burst
      this.invincible = 0.65
      p.swing = 4
      p.attack = 0.42
      this.emit('burst', p)
      for (const f of this.enemies) {
        if (distance(p, f) <= 10) this.damage(f, 48, angle(p, f), 28)
      }
    } else if (input.punch && !this.cd.punch) {
      this.chain = this.chainTime > 0 ? (this.chain % 3) + 1 : 1
      this.chainTime = 0.86
      const heavy = this.chain === 3
      this.cd.punch = heavy ? 0.52 : cooldown.punch
      p.swing = this.chain
      p.attack = heavy ? 0.36 : 0.25
      p.yaw = yaw
      move(p, forward(yaw), Math.min(0.95, Math.max(0, distance(p, target) - 1.25)))
      this.emit('punch', p, this.chain)
      for (const f of this.enemies) {
        if (distance(p, f) <= 1.6 + f.size && Math.abs(turn(yaw, angle(p, f))) < 1.35 && p.y < 1.7 * f.size) {
          this.damage(f, heavy ? 28 : 16, angle(p, f), heavy ? 22 : 3)
          this.energy = Math.min(100, this.energy + 9)
        }
      }
    } else if (input.shot && !this.cd.shot && this.energy >= cost.shot) {
      this.cd.shot = cooldown.shot
      this.energy -= cost.shot
      p.swing = 5
      p.attack = 0.24
      p.yaw = yaw
      this.shoot(p, target, yaw)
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
        f.swing = ranged ? 5 : 3
        f.attack = 0.34
        if (ranged) this.shoot(f, p, f.aim)
        else {
          this.emit('impact', f)
          if (d < (boss ? 3.9 : 2.5) && p.y < 1.25 && (boss || Math.abs(turn(f.aim, angle(f, p))) < 1.5)) {
            this.damage(p, boss ? 21 : 9, angle(f, p), boss ? 32 : 13)
          }
        }
        f.wait = boss ? 0.65 : ranged ? 2.3 : 1.25 + i * 0.15
      }
      return
    }
    if (f.hit > 0 || f.attack > 0) return
    f.yaw = angle(f, p)
    const range = boss ? 3.1 : ranged ? 13 : 1.9
    if (d <= range && f.wait <= 0) {
      f.aim = f.yaw
      f.windup = boss ? 0.74 : 0.54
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

  // Called at a fixed 120 Hz so fast shots and dashes cannot skip a collision.
  step(dt: number, input: Input) {
    if (this.mode === 'ready' && Object.values(input).some(Boolean)) this.mode = 'playing'
    if (this.mode !== 'playing') return
    this.elapsed += dt
    this.comboTime -= dt
    if (this.comboTime <= 0) this.combo = 0
    const p = this.player
    if (this.intermission) {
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
    for (const f of fighters) {
      f.x += f.vx * dt
      f.z += f.vz * dt
      f.vx *= Math.exp(-8 * dt)
      f.vz *= Math.exp(-8 * dt)
      f.y = Math.max(0, f.y + f.vy * dt)
      f.vy = f.y ? f.vy - dt * 23 : 0
      f.attack = Math.max(0, f.attack - dt)
      f.hit = Math.max(0, f.hit - dt)
    }
    const closest = this.enemies.reduce((a, b) => (distance(p, a) < distance(p, b) ? a : b))
    if (
      !this.target ||
      (!this.locked &&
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
        p.y = p.vy = p.hit = p.attack = this.dash = 0
      }
    }
  }
}
