import { relief } from './ridges.ts'
import { heroScale, landmarkScale } from './scale.ts'
import {
  spawn,
  buildings,
  crossing,
  dry,
  midX,
  midZ,
  clamp,
  fences,
  house,
  limits,
  localBridge,
  shrine,
  stones,
  trees,
  type Point,
} from './map.ts'
const { abs, round, hypot } = Math
type Knowledge = (x: number, z: number) => boolean
const unit = 0.25
const cols = (limits.x * 2) / unit + 1,
  rows = (limits.z * 2) / unit + 1
const index = (x: number, z: number) =>
  round((x - midX + limits.x) / unit) + cols * round((z - midZ + limits.z) / unit)
const point = (i: number) => ({
  x: (i % cols) * unit + midX - limits.x,
  z: Math.floor(i / cols) * unit + midZ - limits.z,
})
const dist = (a: Point, b: Point) => hypot(a.x - b.x, a.z - b.z)

// Apply the same knowledge check to the direct path, flood fill and smoothing.
// Otherwise an apparently valid shortcut could reveal a bridge under fog.
function known(i: number, seen?: Knowledge) {
  return !seen || seen((i % cols) * unit + midX - limits.x, Math.floor(i / cols) * unit + midZ - limits.z)
}

// Rasterize solid footprints once. Keyboard steering and route planning use the same clearance.
export class Navigation {
  private blocked = new Uint8Array(cols * rows)
  constructor() {
    const ellipse = (x: number, z: number, w: number, h: number, box = false) => {
      for (
        let i = Math.max(0, Math.floor((x - midX - w + limits.x) / unit));
        i <= Math.min(cols - 1, (x - midX + w + limits.x) / unit);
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
      const b = crossing(x, z, 0.32)
      const blocked = b ? abs(localBridge(b, x, z).across) > 0.96 : dry(x, z) < 0.36
      const side = abs(x - shrine.x)
      const stairRail = side > 1.05 && side < 1.65 && z > shrine.z && z < shrine.z + 6
      if (
        abs(x - midX) >= limits.x ||
        abs(z - midZ) >= limits.z ||
        blocked ||
        stairRail ||
        relief(x, z) > -0.36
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
    return abs(x - midX) <= limits.x && abs(z - midZ) <= limits.z && !this.blocked[index(x, z)]
  }
  // Visit every grid cell touched by a straight segment. Fixed sample
  // distances can miss a blocked corner on a long diagonal.
  clear(a: Point, b: Point, seen?: Knowledge) {
    if (seen && (!seen(a.x, a.z) || !seen(b.x, b.z))) return false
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
      if (this.blocked[at] || !known(at, seen)) return false
    }
    return true
  }
  // Reuse the search buffers for both click routes and initial island connectivity.
  private parent = new Int32Array(cols * rows)
  private queue = new Int32Array(cols * rows)
  private connected?: Uint8Array
  reachable(x: number, z: number) {
    if (!this.valid(x, z)) return false
    if (!this.connected) {
      const n = this.search(index(spawn.x, spawn.z), -1)
      this.connected = new Uint8Array(this.blocked.length)
      for (let i = 0; i < n; i++) this.connected[this.queue[i]] = 1
    }
    return this.connected[index(x, z)] === 1
  }
  private search(start: number, end: number, seen?: Knowledge) {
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
        if (!known(q, seen)) {
          parent[q] = 1
          continue
        }
        parent[q] = p
        queue[count++] = q
      }
    }
    return count
  }
  route(from: Point, target: Point, seen?: Knowledge) {
    const to = {
      x: clamp(target.x, midX - limits.x, midX + limits.x),
      z: clamp(target.z, midZ - limits.z, midZ + limits.z),
    }
    if (this.clear(from, to, seen)) return [to]
    const start = index(from.x, from.z),
      end = index(to.x, to.z)
    const count = this.search(start, end, seen)
    const { parent, queue } = this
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
      if (this.clear(cursor, path[0], seen)) next = 0
      else
        while (lo + 1 < next) {
          const mid = (lo + next) >>> 1
          if (this.clear(cursor, path[mid], seen)) next = mid
          else lo = mid
        }
      cursor = path[next]
      result.push(cursor)
      i = next - 1
    }
    if (best === end && dist(cursor, to) > 0.01 && this.clear(cursor, to, seen)) result.push(to)
    return result
  }
}
