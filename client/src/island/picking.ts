import * as T from 'three'

export type SceneTarget = { kind: 'monster' | 'orb' | 'supply'; index: number }

// Orthographic projection gives the same pixel scale at every depth. Rank hits
// in the same pass so an expanded target never steals a direct hit on another.
export class ScenePick {
  target?: SceneTarget
  private exact = Infinity
  private miss = Infinity
  private raycaster: T.Raycaster
  private ground: number
  private pixels: number
  private touch: boolean
  constructor(raycaster: T.Raycaster, ground: number, pixelsPerTile: number, touch: boolean) {
    this.raycaster = raycaster
    this.ground = ground
    this.pixels = pixelsPerTile
    this.touch = touch
  }

  consider(target: SceneTarget, object: T.Object3D, center: T.Vector3, radius: number, speed = 0) {
    const { ray } = this.raycaster
    const composite = target.kind !== 'orb'
    // Only test the orb itself, not its glow. Monster limbs and plant leaves all count.
    const hit = this.raycaster.intersectObject(object, composite)[0]
    if (hit && hit.distance < this.ground && hit.distance < this.exact) {
      this.exact = hit.distance
      this.target = target
    }
    if (this.exact < Infinity) return
    const depth = center.clone().sub(ray.origin).dot(ray.direction)
    if (depth < 0 || depth - radius >= this.ground) return
    const gap = ray.distanceToPoint(center)
    let miss = gap
    if (speed > 0) {
      // Cover the last fraction of a stride. Cap the tail in CSS pixels at high zoom.
      const trail = Math.min(0.12 * speed, 16 / this.pixels)
      const behind = center.clone()
      behind.x -= Math.sin(object.rotation.y) * trail
      behind.z -= Math.cos(object.rotation.y) * trail
      miss = Math.sqrt(Math.max(0, ray.distanceSqToSegment(center, behind)))
    }
    const padding = this.touch ? 13 : 8
    const reach = Math.max(this.touch ? 23 : 14, radius * this.pixels + padding)
    // Prefer the current body over the trail when two monsters cross.
    const score = miss + 0.3 * (gap - miss)
    if (miss * this.pixels <= reach && score < this.miss) {
      this.target = target
      this.miss = score
    }
  }
}
