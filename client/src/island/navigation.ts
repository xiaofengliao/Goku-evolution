import { relief } from './ridges.ts'
import { heroScale, landmarkScale } from './scale.ts'
import {
  bank,
  buildings,
  coast,
  crossing,
  lake,
  midZ,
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

const { abs, round, hypot } = Math
const unit = 0.25
const cols = (limits.x * 2) / unit + 1,
  rows = (limits.z * 2) / unit + 1
const index = (x: number, z: number) =>
  round((x + limits.x) / unit) + cols * round((z - midZ + limits.z) / unit)
const point = (i: number) => ({
  x: (i % cols) * unit - limits.x,
  z: Math.floor(i / cols) * unit + midZ - limits.z,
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
          let j = Math.max(0, Math.floor((z - midZ - h + limits.z) / unit));
          j <= Math.min(rows - 1, (z - midZ + h + limits.z) / unit);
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
      const bridge = crossing(z)
      const rail = abs(x - river(bridge)) < 3.56 && abs(abs(z - bridge) - 1.1) < 0.28
      if (
        abs(x) >= limits.x ||
        abs(z - midZ) >= limits.z ||
        coast(x, z) < 0.32 ||
        lake(x, z) < 0.35 ||
        relief(x, z) > -0.36 ||
        cliff ||
        side ||
        rail ||
        (abs(x) < 12 && bank(x, z) < 1 && !inBridge(x, z) && immersed(x, z) > 0.46)
      )
        this.blocked[i] = 1
    }
    ellipse(house.x, house.z, 2.98 * landmarkScale, 2.55 * landmarkScale, true)
    for (const b of buildings) ellipse(b.x, b.z, b.w, b.d, true)
    for (const f of fences) ellipse(f.x, f.z, f.length / 2 + 0.27 * heroScale, 0.38 * landmarkScale, true)
    for (const p of trees)
      ellipse(p.x, p.z, 0.41 * p.size + 0.34 * heroScale, 0.41 * p.size + 0.34 * heroScale)
    for (const p of stones)
      if (!p.passable) ellipse(p.x, p.z, p.rx + 0.24 * heroScale, p.rz + 0.24 * heroScale)
  }
  valid(x: number, z: number) {
    return abs(x) <= limits.x && abs(z - midZ) <= limits.z && !this.blocked[index(x, z)]
  }
  // Visit every grid cell touched by a straight segment. Fixed sample
  // distances can miss a blocked corner on a long diagonal.
  clear(a: Point, b: Point) {
    if (!this.valid(a.x, a.z) || !this.valid(b.x, b.z)) return false
    let at = index(a.x, a.z)
    const end = index(b.x, b.z)
    const sx = Math.sign(b.x - a.x),
      sz = Math.sign(b.z - a.z)
    const origin = point(at)
    const tx = unit / abs(b.x - a.x),
      tz = unit / abs(b.z - a.z)
    let nextX = sx ? (0.5 + (sx * (origin.x - a.x)) / unit) * tx : Infinity
    let nextZ = sz ? (0.5 + (sz * (origin.z - a.z)) / unit) * tz : Infinity
    while (at !== end) {
      if (at % cols === end % cols || (nextZ < nextX && Math.floor(at / cols) !== Math.floor(end / cols))) {
        at += sz * cols
        nextZ += tz
      } else {
        at += sx
        nextX += tx
      }
      if (this.blocked[at]) return false
    }
    return true
  }
  // Search the navigation grid only on a click. A blocked destination still
  // resolves to the closest reachable bank, doorway or stretch of sand.
  private parent = new Int32Array(cols * rows)
  private queue = new Int32Array(cols * rows)
  route(from: Point, target: Point) {
    const to = {
      x: clamp(target.x, -limits.x, limits.x),
      z: clamp(target.z, midZ - limits.z, midZ + limits.z),
    }
    if (this.clear(from, to)) return [to]
    const start = index(from.x, from.z),
      end = index(to.x, to.z)
    // 0 = unseen, 1 = solid. The outermost row and column are solid
    // ocean, so all four neighbours of an open cell exist.
    const parent = this.parent
    parent.set(this.blocked)
    const queue = this.queue
    queue[0] = start
    parent[start] = start
    let count = 1
    for (let k = 0; k < count; k++) {
      const p = queue[k]
      if (p === end) break
      for (let j = 0; j < 4; j++) {
        const q = p + (j === 0 ? -cols : j === 1 ? 1 : j === 2 ? cols : -1)
        if (parent[q] !== 0) continue
        parent[q] = p
        queue[count++] = q
      }
    }
    let best = end
    if (parent[end] <= 1) {
      const tx = end % cols,
        tz = Math.floor(end / cols)
      let distance = Infinity
      for (let k = 0; k < count; k++) {
        const p = queue[k]
        const d = ((p % cols) - tx) ** 2 + (Math.floor(p / cols) - tz) ** 2
        if (d < distance) {
          distance = d
          best = p
        }
      }
    }
    const path: Point[] = []
    for (let i = best; i !== start; i = parent[i]) path.push(point(i))
    path.push(point(start))
    const result: Point[] = []
    let cursor = from
    for (let i = path.length - 1; i >= 0;) {
      // Bisect the path instead of rescanning the whole island for every bend.
      let next = i,
        lo = 0
      if (this.clear(cursor, path[0])) next = 0
      else
        while (lo + 1 < next) {
          const mid = (lo + next) >>> 1
          if (this.clear(cursor, path[mid])) next = mid
          else lo = mid
        }
      cursor = path[next]
      result.push(cursor)
      i = next - 1
    }
    if (best === end && dist(cursor, to) > 0.01 && this.clear(cursor, to)) result.push(to)
    return result
  }
}
