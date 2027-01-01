import { distance, guardRadius, type Monster } from './encounters.ts'
import { relief } from './ridges.ts'
import type { Expedition } from './exploration.ts'
import type { Point } from './plan.ts'
import type { Navigation } from './navigation.ts'

export const bolt = { range: 12, damage: 15, cooldown: 3, duration: 0.36 }
export const maxKi = 100
export const cellsPerKi = 3
export const beamDamage = 60
export const charge = 0.8
export const beamDuration = charge + 0.4
export const blindDuration = 5
export const techniques = {
  warp: { name: '瞬间移动', cost: 60, range: 18 },
  beam: { name: '龟派气功', cost: 70, range: 21 },
  flare: { name: '太阳拳', cost: 30, range: 20 },
}
export type Skill = keyof typeof techniques
export const skills = Object.keys(techniques) as Skill[]
export type Aim = { skill: 'warp'; point?: Point } | { skill: 'beam'; target?: Monster } | { skill: 'flare' }
export type Cast = {
  skill: Skill
  at: number
  from: Point
  to: Point
  target?: Monster
}
export type Plan = {
  error?: string
  targets: Monster[]
  landing?: Point
}

// All previews use live contacts only. In particular, a last sighting across
// the island cannot be used to check whether a monster is still there.
export function contacts(run: Expedition, skill: Skill) {
  return run.monsters.filter(
    (m) =>
      m.seen?.live &&
      m.hp > 0 &&
      distance(run.position, m) <= techniques[skill].range &&
      (skill !== 'flare' || (m.activity !== 'sleep' && !m.blind)),
  )
}

export function ridgeBetween(a: Point, b: Point) {
  const steps = Math.ceil(distance(a, b) * 4)
  for (let i = 1; i < steps; i++) {
    if (relief(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps) > 0) return true
  }
  return false
}

export function plan(run: Expedition, nav: Navigation, aim: Aim): Plan {
  const { skill } = aim
  const spec = techniques[skill]
  const invalid = (error: string) => ({ error, targets: [] })
  if (run.outcome) return invalid('本局已结束')
  if (run.channeling) return invalid('正在释放龟派气功')
  const error = run.ki < spec.cost ? '气不足 · 还差 ' + (spec.cost - run.ki) + ' 点' : undefined
  if (aim.skill === 'warp') {
    const p = aim.point
    if (!p) return invalid('轻触地图选择落点')
    const d = distance(run.position, p)
    if (!Number.isFinite(d) || d > spec.range) return invalid('落点超出范围')
    if (d < 1) return invalid('落点离自己太近')
    if (!run.known(p.x, p.z) || !nav.valid(p.x, p.z)) return invalid('这里无法落脚，请换个位置')
    const nearby = run.monsters.filter((m) => m.seen?.live)
    if (nearby.some((m) => distance(m, p) < 1.65)) return invalid('离怪物太近，换个落点')
    if (nearby.some((m) => m.post && (m.sealing || m.alerts(p)) && distance(m.post.gate, p) < guardRadius))
      return invalid('路口被封，选择红圈外的落点')
    return { error, landing: { x: p.x, z: p.z }, targets: nearby.filter((m) => m.alerts(p)) }
  }
  const targets = contacts(run, skill)
  if (aim.skill === 'beam') {
    if (!aim.target || !targets.includes(aim.target)) return invalid('范围内没有可锁定的怪物')
    if (ridgeBetween(run.position, aim.target)) return invalid('山脊挡住了气功波')
    return { error, targets: [aim.target] }
  }
  if (!targets.length) return invalid('范围内没有可致盲的清醒怪物')
  return { error, targets }
}
