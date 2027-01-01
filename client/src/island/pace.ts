import { crossing, floor, height, immersed, type Point } from './map.ts'
import type { Navigation } from './navigation.ts'

// The camera follows the ramp while the boots touch each stone step.
export function travelHeight(x: number, z: number) {
  return crossing(x, z) ? floor(x, z) : height(x, z)
}

// Project a surface distance onto the map. Refine the grade at the shortened
// step so a sharp crest just beyond the landing doesn't affect the speed.
export function horizontalScale(p: Point, dx: number, dz: number, travel = Infinity) {
  const length = Math.hypot(dx, dz)
  if (!length || !travel) return 1
  const start = travelHeight(p.x, p.z)
  let scale = 1
  for (let i = 0; i < 2; i++) {
    const run = Math.min(length, travel * scale)
    const rise = travelHeight(p.x + (dx * run) / length, p.z + (dz * run) / length) - start
    scale = run / Math.hypot(run, rise)
    if (run === length && travel * scale >= length) break
  }
  return scale
}

// The atlas can connect distant waypoints with one straight line across
// several hills. Count the intervening rises and dips at navigation-grid spacing.
export function routeDistance(start: Point, route: Point[]) {
  let from = start,
    y = travelHeight(from.x, from.z),
    distance = 0
  for (const end of route) {
    const dx = end.x - from.x,
      dz = end.z - from.z
    const length = Math.hypot(dx, dz)
    const count = Math.ceil(length / 0.25)
    for (let i = 1; i <= count; i++) {
      const nextY = travelHeight(from.x + (dx * i) / count, from.z + (dz * i) / count)
      distance += Math.hypot(length / count, nextY - y)
      y = nextY
    }
    from = end
  }
  return distance
}

const maxStep = 0.064

// Speed, braking distance and the returned travel budget are measured along the surface.
export class Pace {
  private speed = 0
  private x = 0
  private z = 0

  private readonly topSpeed: number

  // The gait viewer can replay measured speeds. On the island every input runs.
  constructor(topSpeed = 6.5) {
    this.topSpeed = topSpeed
  }

  stop() {
    this.speed = 0
  }

  distance(p: Point, dx: number, dz: number, remaining: number, dt: number) {
    const n = Math.hypot(dx, dz)
    if (!n || !dt) {
      this.stop()
      return 0
    }
    const x = dx / n,
      z = dz / n
    // Lose momentum on reversal without any coasting after the key is released.
    if (x * this.x + z * this.z < 0.2) this.stop()
    this.x = x
    this.z = z
    const limit = this.topSpeed * (immersed(p.x, p.z) > 0.06 ? 0.69 : 1)
    const brake = Math.min(Math.sqrt(36 * remaining), Math.max(0.38, remaining * 10))
    this.speed = Math.min(limit, brake, Math.max(1.05, this.speed) + dt * 20)
    return Math.min(remaining, this.speed * dt)
  }

  advance(
    pos: Point,
    dx: number,
    dz: number,
    route: Point[],
    nav: Pick<Navigation, 'valid'>,
    dt: number,
    permit?: (from: Point, to: Point) => boolean,
  ) {
    const n = Math.hypot(dx, dz)
    if (n) route.length = 0
    const startX = pos.x,
      startZ = pos.z
    while (route.length && Math.hypot(route[0].x - pos.x, route[0].z - pos.z) <= 1e-6) route.shift()
    const target = route[0]
    const remaining = route.length === 1 ? Math.hypot(target.x - pos.x, target.z - pos.z) : Infinity
    const headingX = target ? target.x - pos.x : dx
    const headingZ = target ? target.z - pos.z : dz
    const brakingDistance =
      route.length === 1
        ? remaining / horizontalScale(pos, headingX, headingZ, Math.min(remaining, maxStep))
        : Infinity
    let travel = this.distance(pos, headingX, headingZ, brakingDistance, dt)
    while (travel > 1e-6) {
      const d = Math.min(maxStep, travel)
      travel -= d
      const before = permit && { x: pos.x, z: pos.z }
      let arrived = false
      if (n) {
        const scale = horizontalScale(pos, dx, dz, d)
        const x = pos.x + (dx * d * scale) / n,
          z = pos.z + (dz * d * scale) / n
        if (nav.valid(x, z)) {
          pos.x = x
          pos.z = z
        } else if (dx && dz) {
          // Sliding against an obstacle changes the slope under the next step.
          const alongX = pos.x + (dx * d * horizontalScale(pos, dx, 0, d / n)) / n
          const alongZ = pos.z + (dz * d * horizontalScale(pos, 0, dz, d / n)) / n
          if (nav.valid(alongX, pos.z)) pos.x = alongX
          else if (nav.valid(pos.x, alongZ)) pos.z = alongZ
        }
      } else if (route.length) {
        const next = route[0],
          a = next.x - pos.x,
          b = next.z - pos.z
        const cost = Math.hypot(a, b) / horizontalScale(pos, a, b, d)
        if (cost <= d + 1e-6) {
          Object.assign(pos, next)
          arrived = true
          travel += d - cost
        } else {
          pos.x += (a * d) / cost
          pos.z += (b * d) / cost
        }
      } else break
      // Test manual and planned substeps alike. Keep the waypoint if a
      // temporary guard or a warning stops us on the way to it.
      if (before && !permit!(before, pos)) {
        Object.assign(pos, before)
        break
      }
      if (arrived) route.shift()
    }
    const movedX = pos.x - startX,
      movedZ = pos.z - startZ
    if (!movedX && !movedZ) this.stop()
    return {
      dx: movedX,
      dz: movedZ,
      remaining: Math.max(0, remaining - Math.hypot(movedX, movedZ)),
    }
  }
}
