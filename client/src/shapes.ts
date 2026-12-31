import * as T from 'three'

export type XYZ = [number, number, number]
export type Ring = [number, number, number?, number?, number?] // height, x/z radii, x/z offsets
export const pi = Math.PI
export const tau = 2 * pi

// Bake faceted shapes and ink contours into a single draw per rigid part.
export class Shapes {
  positions: number[] = []
  colors: number[] = []
  color = new T.Color()
  face(a: XYZ, b: XYZ, c: XYZ, tint: string, light = 1) {
    const { r, g, b: blue } = this.color.set(tint).multiplyScalar(light)
    this.positions.push(...a, ...b, ...c)
    for (let i = 0; i < 3; i++) this.colors.push(r, g, blue)
  }
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: string, light = 1) {
    this.face(a, b, c, color, light)
    this.face(c, d, a, color, light)
  }
  loft(rings: Ring[], tint: string | string[], count = 8, ink = 0, phase = pi / count) {
    const outline = (pad: number) => {
      let prev: XYZ[] = []
      for (const [j, [y, w, d = w, x = 0, z = 0]] of rings.entries()) {
        const yy = y + (j === 0 ? -pad : j === rings.length - 1 ? pad : 0)
        const row: XYZ[] = []
        for (let i = 0; i < count; i++) {
          const a = phase + (i * tau) / count
          row.push([x + Math.sin(a) * (w + pad), yy, z + Math.cos(a) * (d + pad)])
        }
        const color = pad
          ? '#101022'
          : typeof tint === 'string'
            ? tint
            : tint[Math.max(0, j - 1) % tint.length]
        for (let i = 0; i < count; i++) {
          const next = (i + 1) % count
          const a = pad ? next : i,
            b = pad ? i : next
          if (j) this.quad(prev[a], prev[b], row[b], row[a], color)
          if (!j) this.face(row[b], row[a], [x, yy, z], color)
          if (j === rings.length - 1) this.face(row[a], row[b], [x, yy, z], color)
        }
        prev = row
      }
    }
    outline(0)
    if (ink) outline(ink)
  }
  rod(a: XYZ, b: XYZ, r: number, end: number, color: string, n = 6) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u = new T.Vector3(Math.abs(axis.y) > 0.9 ? 1 : 0, Math.abs(axis.y) > 0.9 ? 0 : 1, 0)
      .cross(axis)
      .normalize()
    const v = axis.clone().cross(u)
    const ring = (p: XYZ, r: number) =>
      Array.from({ length: n }, (_, i) =>
        new T.Vector3(...p)
          .addScaledVector(u, r * Math.cos((i * tau) / n))
          .addScaledVector(v, r * Math.sin((i * tau) / n))
          .toArray(),
      )
    const start = ring(a, r),
      finish = ring(b, end)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.quad(start[i], start[j], finish[j], finish[i], color)
      if (end) this.face(finish[i], finish[j], b, color)
    }
  }
  mesh(material: T.Material) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.computeVertexNormals()
    return new T.Mesh(geo, material)
  }
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function canvasMap(size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}
