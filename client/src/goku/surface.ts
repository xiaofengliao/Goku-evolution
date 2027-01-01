import * as T from 'three'

export type Point = [number, number, number]
export type XY = [number, number]
export type Section = [height: number, width: number, depth: number, x?: number, z?: number]
export type Surface = (x: number, y: number, offset: number) => Point
type Paint = (normal: T.Vector3, p: Point) => string
export type Shade = string | Paint
export const ink = '#190f21'
export const warm = '#733335'
export const shadow = '#d97851'
export const peach = '#ffbd83'
export const light = '#ffdfb0'
export const orange = '#ff8214'
export const rust = '#bb3612'
export const ochre = '#842112'
export const navy = '#101638'
export const cobalt = '#203b83'
export const sky = '#446abf'
const tau = Math.PI * 2
const colors = new Map<string, T.Color>()

// Hand-picked bands keep the same ink and cel colors in the game and glTF.
export function cel(deep: string, low: string, base: string, high: string, shine = 0.89): Paint {
  return (n) => {
    const value = -0.53 * n.x + 0.69 * n.y + 0.5 * Math.abs(n.z)
    return value < -0.27 ? deep : value < 0.18 ? low : value < shine ? base : high
  }
}
export const skin = cel('#a44432', shadow, peach, light, 0.79)
export const gi = cel('#791b13', rust, orange, '#ffb435')
export const blue = cel('#070b22', navy, cobalt, sky)
export const gold = cel('#813012', '#dd721a', '#ffb528', '#ffe376')

// Front and back projections onto the same cross sections as the clothing.
// A small normal offset separates embroidery and ink from the fabric.
export function project(rows: Section[], side = 1): Surface {
  return (x, y, lift) => {
    let i = 1
    while (i < rows.length - 1 && rows[i][0] < y) i++
    const lo = rows[i - 1],
      hi = rows[i]
    const f = T.MathUtils.clamp((y - lo[0]) / (hi[0] - lo[0]), 0, 1)
    const lerp = (j: number) => T.MathUtils.lerp(lo[j] ?? 0, hi[j] ?? 0, f)
    const c = (x - lerp(3)) / lerp(1)
    return [x, y, lerp(4) + side * (lerp(2) * Math.sqrt(Math.max(0.001, 1 - c * c)) + lift)]
  }
}

export class Sculpt {
  constructor(private readonly palette: Record<string, string> = {}) {}
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private vertex(p: Point, tint: string) {
    tint = this.palette[tint] ?? tint
    let color = colors.get(tint)
    if (!color) {
      color = new T.Color(tint)
      colors.set(tint, color)
    }
    this.positions.push(...p)
    this.colors.push(color.r, color.g, color.b)
    return this.positions.length / 3 - 1
  }
  private tri(a: number, b: number, c: number, both = false) {
    this.indices.push(a, b, c)
    if (both) this.indices.push(a, c, b)
  }
  face(a: Point, b: Point, c: Point, tint: string) {
    this.tri(this.vertex(a, tint), this.vertex(b, tint), this.vertex(c, tint), true)
  }
  private mark(a: Point, b: Point, c: Point, tint: string) {
    // Ink lies on the front or back of a solid, so only its outside is visible.
    const forward = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (forward * (a[2] + b[2] + c[2]) < 0)
      this.tri(this.vertex(a, tint), this.vertex(c, tint), this.vertex(b, tint))
    else this.tri(this.vertex(a, tint), this.vertex(b, tint), this.vertex(c, tint))
  }
  // Sweep a closed cross section along a path. Reversed expanded faces form
  // silhouette lines even on locks of hair projecting towards the camera.
  sweep(count: number, sides: number, at: (i: number, angle: number) => Point, color: Shade, line = 0) {
    const rings = Array.from({ length: count }, (_, i) =>
      Array.from({ length: sides }, (_, j) => at(i, (j * tau) / sides)),
    )
    const surface: number[][] = [],
      shell: number[][] = []
    for (let i = 0; i < count; i++) {
      const row = rings[i],
        v: number[] = [],
        w: number[] = []
      const axis = new T.Vector3(),
        around = new T.Vector3()
      for (let j = 0; j < sides; j++) {
        const p = row[j]
        const a = row[(j + 1) % sides],
          b = row[(j + sides - 1) % sides]
        const c = rings[Math.min(i + 1, count - 1)][j],
          d = rings[Math.max(i - 1, 0)][j]
        around.set(a[0] - b[0], a[1] - b[1], a[2] - b[2])
        axis.set(c[0] - d[0], c[1] - d[1], c[2] - d[2])
        const n = around.cross(axis).normalize()
        v.push(this.vertex(p, typeof color === 'string' ? color : color(n, p)))
        if (line) w.push(this.vertex([p[0] + n.x * line, p[1] + n.y * line, p[2] + n.z * line], ink))
      }
      surface.push(v)
      if (line) shell.push(w)
    }
    const join = (rows: number[][], reverse: boolean) => {
      const add = (a: number, b: number, c: number) => (reverse ? this.tri(c, b, a) : this.tri(a, b, c))
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        for (let i = 1; i < count; i++) {
          const a = rows[i - 1],
            b = rows[i]
          add(a[j], a[k], b[j])
          add(b[j], a[k], b[k])
        }
        if (j > 0 && k !== 0) {
          add(rows[0][0], rows[0][k], rows[0][j])
          add(rows[count - 1][0], rows[count - 1][j], rows[count - 1][k])
        }
      }
    }
    join(surface, false)
    if (line) join(shell, true)
  }
  loft(rows: Section[], color: Shade, line = 0, sides = 28) {
    this.sweep(
      rows.length,
      sides,
      (i, a) => {
        const [y, w, d, x = 0, z = 0] = rows[i]
        return [x + w * Math.sin(a), y, z + d * Math.cos(a)]
      },
      color,
      line,
    )
  }
  oval([x, y, z]: Point, [w, h, d]: Point, color: Shade, line = 0, sides = 16) {
    const rows: Section[] = []
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8 - 0.5) * 3.09
      rows.push([y + h * Math.sin(a), w * Math.cos(a), d * Math.cos(a), x, z])
    }
    this.loft(rows, color, line, sides)
  }
  // Paint small shapes onto a curved surface. Subdivide long edges so the
  // centers of the triangles don't disappear below the cheek or tunic.
  patch(surface: Surface, color: string, points: XY[], offset = 3, limit = 40) {
    const verts = points.map(([x, y]) => new T.Vector2(x, y))
    const triangles = T.ShapeUtils.triangulateShape(verts, [])
    const draw = (a: T.Vector2, b: T.Vector2, c: T.Vector2) => {
      const ab = a.distanceToSquared(b),
        bc = b.distanceToSquared(c),
        ca = c.distanceToSquared(a)
      const max = Math.max(ab, bc, ca)
      if (max > limit * limit) {
        if (max === bc) [a, b, c] = [b, c, a]
        else if (max === ca) [a, b, c] = [c, a, b]
        const mid = a.clone().lerp(b, 0.5)
        draw(a, mid, c)
        draw(mid, b, c)
        return
      }
      this.mark(surface(a.x, a.y, offset), surface(b.x, b.y, offset), surface(c.x, c.y, offset), color)
    }
    for (const [a, b, c] of triangles) draw(verts[a], verts[b], verts[c])
  }
  stroke(surface: Surface, color: string, coords: XY[], width: number, offset = 4, limit = 38) {
    const path: XY[] = []
    for (let i = 1; i < coords.length; i++) {
      const [x, y] = coords[i - 1],
        [u, v] = coords[i]
      const n = Math.ceil(Math.hypot(u - x, v - y) / limit)
      for (let j = 0; j < n; j++) path.push([x + ((u - x) * j) / n, y + ((v - y) * j) / n])
    }
    path.push(coords[coords.length - 1])
    let prev: Point[] = []
    for (const [i, [x, y]] of path.entries()) {
      const a = path[Math.max(i - 1, 0)],
        b = path[Math.min(i + 1, path.length - 1)]
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
      const row = [-width / 2, width / 2].map((d) =>
        surface(x + Math.sin(angle) * d, y - Math.cos(angle) * d, offset),
      )
      if (i) {
        this.mark(prev[0], prev[1], row[0], color)
        this.mark(prev[1], row[1], row[0], color)
      }
      prev = row
    }
  }
  geometry(unit = 0.001) {
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geom.setIndex(this.indices)
    // Sculpt coordinates face +Z. The combat rig faces -Z.
    geom.scale(-unit, unit, -unit)
    return geom
  }
}
