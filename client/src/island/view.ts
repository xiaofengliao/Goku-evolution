import { floor, type Point } from './map.ts'
import { travelHeight } from './pace.ts'
import { heroScale } from './scale.ts'

export const minZoom = 0.55
export const zoomStep = 1.22
export const initialZoom = minZoom * zoomStep * zoomStep
export const orbDiameter = 1.1
export const orbHeight = orbDiameter / 2 + 0.13
export const focusHeight = (p: Point) => travelHeight(p.x, p.z) + 1.19 * heroScale

// The ortho frame is offset upwards by 8% of the unzoomed height.
// Projection scales around that offset, not around the hero.
export function viewport(width = 24, height = 13.5, zoom = initialZoom, pitch = Math.PI / 6) {
  const halfX = width / (2 * zoom),
    halfY = height / (2 * zoom)
  const offset = 0.08 * height
  const sin = Math.sin(pitch),
    cos = Math.cos(pitch)
  return { halfX, halfY, offset, sin, cos }
}
export type Viewport = ReturnType<typeof viewport>
export function inFrame(view: Viewport, origin: Point, y: number, item: Point, lift = orbHeight) {
  if (Math.abs(item.x - origin.x) > view.halfX) return false
  const up = (floor(item.x, item.z) + lift - y) * view.cos - (item.z - origin.z) * view.sin
  return Math.abs(up - view.offset) <= view.halfY
}
