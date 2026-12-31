import {
  bank,
  bridge,
  clamp,
  fences,
  house,
  immersed,
  inBridge,
  limits,
  lip,
  river,
  stairsX,
  stones,
  trees,
  type Point,
} from './map.ts'

import { heroScale, landmarkScale } from './scale.ts'

const { abs, round, hypot } = Math
const unit = 0.25
const cols = (limits.x * 2) / unit + 1,
  rows = (limits.z * 2) / unit + 1
const index = (x: number, z: number) => round((x + limits.x) / unit) + cols * round((z + limits.z) / unit)
const point = (i: number) => ({
  x: (i % cols) * unit - limits.x,
  z: Math.floor(i / cols) * unit - limits.z,
})
const dist = (a: Point, b: Point) => hypot(a.x - b.x, a.z - b.z)

// Rasterize solid footprints once. Keyboard steering and route planning use the same clearance.
export class Navigation {
  private blocked = new Uint8Array(cols * rows)
  constructor() {
    const ellipse = (x: number, z: number, w: number, h: number, box = false) => {
      for (
        let i = Math.max(0, Math.floor((x - w + limits.x) / unit));
        i <= Math.min(cols - 1, (x + w + limits.x) / unit);
        i++
      ) {
        for (
          let j = Math.max(0, Math.floor((z - h + limits.z) / unit));
          j <= Math.min(rows - 1, (z + h + limits.z) / unit);
          j++
        ) {
          const p = point(i + j * cols)
          const dx = abs(p.x - x) / w,
            dz = abs(p.z - z) / h
          if (box ? Math.max(dx, dz) <= 1 : dx * dx + dz * dz <= 1) this.blocked[i + j * cols] = 1
        }
      }
    }
    for (let i = 0; i < this.blocked.length; i++) {
      const { x, z } = point(i)
      const cliff = abs(z - lip + 0.18) < 1.45 && abs(x - stairsX) > 1.05 && abs(x) < 15
      const side = abs(x - stairsX) > 1.05 && abs(x - stairsX) < 2.3 && z < -1.65 && z > -7.15
      const rail = abs(x - river(bridge)) < 3.56 && abs(abs(z - bridge) - 1.1) < 0.28
      if (
        cliff ||
        side ||
        rail ||
        (!inBridge(x, z) && (immersed(x, z) > 0.46 || (bank(x, z) < -0.25 && z < lip)))
      )
        this.blocked[i] = 1
    }
    ellipse(house.x, house.z, 2.98 * landmarkScale, 2.55 * landmarkScale, true)
    for (const f of fences) ellipse(f.x, f.z, f.length / 2 + 0.27 * heroScale, 0.38 * landmarkScale, true)
    for (const p of trees)
      ellipse(p.x, p.z, 0.41 * p.size + 0.34 * heroScale, 0.41 * p.size + 0.34 * heroScale)
    for (const p of stones)
      if (!p.passable) ellipse(p.x, p.z, p.rx + 0.24 * heroScale, p.rz + 0.24 * heroScale)
  }
  valid(x: number, z: number) {
    return abs(x) <= limits.x && abs(z) <= limits.z && !this.blocked[index(x, z)]
  }
  // Sample more finely than the grid, including the destination.
  clear(a: Point, b: Point) {
    const steps = Math.max(1, Math.ceil(dist(a, b) / (unit * 0.4)))
    for (let i = 1; i <= steps; i++) {
      if (!this.valid(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false
    }
    return true
  }
  // A small fixed grid. Flood fill also finds the nearest reachable bank or door for a blocked tap.
  route(from: Point, target: Point) {
    const to = { x: clamp(target.x, -limits.x, limits.x), z: clamp(target.z, -limits.z, limits.z) }
    if (this.clear(from, to)) return [to]
    const start = index(from.x, from.z),
      end = index(to.x, to.z)
    const parent = new Int32Array(this.blocked.length).fill(-1)
    const queue = new Int32Array(parent.length)
    queue[0] = start
    parent[start] = start
    let count = 1,
      best = start,
      distance = Infinity
    for (let k = 0; k < count; k++) {
      const p = queue[k],
        x = p % cols,
        z = Math.floor(p / cols)
      const d = (x - (end % cols)) ** 2 + (z - Math.floor(end / cols)) ** 2
      if (d < distance) {
        best = p
        distance = d
      }
      if (p === end) break
      for (const delta of [-cols, 1, cols, -1]) {
        const q = p + delta
        if (
          (delta === 1 && x === cols - 1) ||
          (delta === -1 && x === 0) ||
          parent[q] !== -1 ||
          this.blocked[q]
        )
          continue
        parent[q] = p
        queue[count++] = q
      }
    }
    const path: Point[] = []
    for (let i = best; i !== start; i = parent[i]) path.push(point(i))
    path.push(point(start))
    const result: Point[] = []
    let cursor = from
    for (let i = path.length - 1; i >= 0;) {
      let next = 0
      while (next < i && !this.clear(cursor, path[next])) next++
      cursor = path[next]
      result.push(cursor)
      i = next - 1
    }
    if (best === end && dist(cursor, to) > 0.01) result.push(to)
    return result
  }
}
