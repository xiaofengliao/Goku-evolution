import { distance, type Monster } from './encounters.ts'
import { relief } from './ridges.ts'
import type { Expedition } from './exploration.ts'
import type { Point } from './plan.ts'
import type { Navigation } from './navigation.ts'

export const initialKi = 100
export const maxKi = 150
export const beamDamage = 60
export const charge = 0.8
export const beamDuration = charge + 0.4
export const blindDuration = 7.5
export const cloudCharge = 1.5
// Touchdown, including the descent, is the first moment the player can act or be hit.
export const cloudFlight = 1.25
export const cloudDuration = cloudCharge + cloudFlight
export function flightPhase(age: number) {
  const u = (age - cloudCharge) / cloudFlight
  function ramp(start: number, end: number) {
    const f = Math.min(1, Math.max(0, (u - start) / (end - start)))
    return f * f * (3 - 2 * f)
  }
  return {
    travel: ramp(0.19, 0.72),
    lift: ramp(0, 0.33) * (1 - ramp(0.6, 1)),
  }
}
export const techniques = {
  cloud: { name: '筋斗云', cost: 80, range: Infinity },
  warp: { name: '瞬间移动', cost: 30, range: 30 },
  beam: { name: '龟派气功', cost: 60, range: 21 },
  flare: { name: '太阳拳', cost: 60, range: 20 },
}
export type Skill = keyof typeof techniques
export const skills = ['warp', 'beam', 'flare'] as const
export type Aim =
  | { skill: 'cloud'; point?: Point }
  | { skill: 'warp'; point?: Point; minimap?: boolean }
  | { skill: 'beam'; target?: Monster }
  | { skill: 'flare' }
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
  if (run.respawning) return invalid('现在无法施放')
  if (run.outcome) return invalid('本局已结束')
  if (run.channeling) return invalid('正在施放招式')
  const error = run.ki < spec.cost ? '气不足 · 还差 ' + (spec.cost - run.ki) + ' 点' : undefined
  if (aim.skill === 'cloud') {
    if (error) return invalid(error)
    const p = aim.point
    if (!p || !Number.isFinite(p.x + p.z) || !nav.reachable(p.x, p.z))
      return invalid('请点选岛上的平地，避开山、水和障碍物')
    if (distance(run.position, p) < 1) return invalid('落点离自己太近')
    return { landing: { x: p.x, z: p.z }, targets: [] }
  }
  if (aim.skill === 'warp') {
    const p = aim.point
    if (!p) return invalid('轻触地图选择落点')
    const d = distance(run.position, p)
    if (!Number.isFinite(d) || d > spec.range) return invalid('落点超出范围')
    if (d < 1) return invalid('落点离自己太近')
    if (!run.known(p.x, p.z)) return invalid('这里还未探明')
    const nearby = run.monsters.filter((m) => m.seen?.live)
    const occupied = (point: Point) => nearby.some((m) => distance(m, point) < 1.65)
    let landing = { x: p.x, z: p.z }
    // A minimap pixel can cover an entire tree. Only correct clicks on
    // blocked terrain, keeping both the click and the landing in known range.
    if (aim.minimap && !nav.valid(p.x, p.z)) {
      let best = Infinity
      for (let dx = -1.5; dx <= 1.5; dx += 0.5) {
        for (let dz = -1.5; dz <= 1.5; dz += 0.5) {
          const offset = Math.hypot(dx, dz)
          if (offset > 1.5 || offset >= best) continue
          const point = { x: p.x + dx, z: p.z + dz }
          const reach = distance(run.position, point)
          if (reach < 1 || reach > spec.range || !run.known(point.x, point.z)) continue
          if (!nav.valid(point.x, point.z) || occupied(point)) continue
          landing = point
          best = offset
        }
      }
    }
    if (!nav.valid(landing.x, landing.z)) return invalid('这里无法落脚，请换个位置')
    if (occupied(landing)) return invalid('离怪物太近，换个落点')
    return {
      error,
      landing,
      targets: nearby.filter((m) => m.alerts(landing) || m.detects(landing, nav)),
    }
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
