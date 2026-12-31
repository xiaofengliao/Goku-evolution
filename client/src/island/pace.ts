import { floor, height, immersed, inBridge, type Point } from './map.ts'
import type { Navigation } from './navigation.ts'

// Use the continuous ramp under the stair treads and the deck over the river.
// The soles still land on individual treads via floor().
export function travelHeight(x: number, z: number) {
  return inBridge(x, z) ? floor(x, z) : height(x, z)
}

// Sample the grade around the middle of the proposed step. A short baseline
// also smooths small seams at the ends of a bridge.
export function horizontalScale(p: Point, dx: number, dz: number, travel = 0) {
  const length = Math.hypot(dx, dz)
  if (!length) return 1
  const half = 0.04
  const mid = Math.min(length, travel) / 2
  const near = (mid - half) / length,
    far = (mid + half) / length
  const rise = travelHeight(p.x + dx * far, p.z + dz * far) - travelHeight(p.x + dx * near, p.z + dz * near)
  return 1 / Math.hypot(1, rise / (2 * half))
}

// Speed, braking distance and the returned travel budget are measured along the surface.
export class Pace {
  private speed = 0
  private x = 0
  private z = 0

  stop() {
    this.speed = 0
  }

  distance(p: Point, dx: number, dz: number, fast: boolean, remaining: number, dt: number) {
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
    const limit = (fast ? 6.5 : 4) * (immersed(p.x, p.z) > 0.06 ? 0.69 : 1)
    const brake = Math.min(Math.sqrt(36 * remaining), Math.max(0.38, remaining * 10))
    this.speed = Math.min(limit, brake, Math.max(1.05, this.speed) + dt * 20)
    return Math.min(remaining, this.speed * dt)
  }

  advance(
    pos: Point,
    dx: number,
    dz: number,
    fast: boolean,
    route: Point[],
    nav: Pick<Navigation, 'valid'>,
    dt: number,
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
        ? remaining / horizontalScale(pos, headingX, headingZ, Math.min(remaining, 0.064))
        : Infinity
    let travel = this.distance(pos, headingX, headingZ, fast, brakingDistance, dt)
    while (travel > 1e-6) {
      const d = Math.min(0.064, travel)
      travel -= d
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
          route.shift()
          travel += d - cost
        } else {
          pos.x += (a * d) / cost
          pos.z += (b * d) / cost
        }
      } else break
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
