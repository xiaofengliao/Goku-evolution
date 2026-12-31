import { immersed, type Point } from './map'

// Speeds are in tiles per real second in the island preview.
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
}
