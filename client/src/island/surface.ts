import { landmarkScale } from './scale'
import { bank, height, trail, trees, stones, house, seed, lake, coast, zone } from './map'

const { sin, cos, abs, floor, min } = Math
export const span = 24,
  steps = 96,
  gap = span / steps
const grasses = ['#648d54', '#acd355', '#587d44', '#b4c546', '#618d45', '#93b958']
const soil = ['#edcd88', '#c89657', '#e7bc78', '#d8ad66']
const palette = [
  ['#bbd4e0', '#eeeef1', '#afc8da', '#e8f3ef', '#d9ebef', '#ffffff'],
  ['#4e8366', '#8fb976', '#457765', '#95c881', '#528059', '#67af67'],
  ['#e38d4d', '#f0b064', '#c97041', '#ffc27b', '#c9704b', '#e39c62'],
  ['#59935d', '#b9ca65', '#689461', '#dcc773', '#819e53', '#85b75b'],
  grasses,
  ['#a9ab46', '#e9c14b', '#b7a14c', '#ffda70', '#8ba044', '#d5b747'],
  ['#4f9f68', '#93c962', '#55a35c', '#c5ce6f', '#5d9c50', '#97cb55'],
  grasses,
  grasses,
]

// Every brush is seeded from its world cell, including the margin it can paint
// into a neighbouring tile. The result is independent of exploration order.
export function paint(canvas: HTMLCanvasElement | OffscreenCanvas, ox: number, oz: number) {
  canvas.width = canvas.height = span * 32
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true }) as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  ctx.scale(32, 32)
  ctx.translate(-ox, -oz)
  ctx.fillStyle = palette[zone(ox + 12, oz + 12)][1]
  ctx.fillRect(ox, oz, span, span)
  function dab(
    x: number,
    z: number,
    w: number,
    h: number,
    c: string | CanvasGradient,
    opacity: number,
    tilt = 0,
  ) {
    ctx.fillStyle = c
    ctx.globalAlpha = opacity
    ctx.beginPath()
    ctx.ellipse(x, z, w, h, tilt, 0, Math.PI * 2)
    ctx.fill()
  }
  // Sample terrain once for all three brush sizes.
  const n = (span + 4) * 5
  const path = new Float32Array(n * n),
    shore = path.slice(),
    biome = new Uint8Array(n * n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = ox - 2 + (i + 0.5) / 5,
        z = oz - 2 + (j + 0.5) / 5,
        k = j * n + i
      path[k] = trail(x, z)
      shore[k] = min(bank(x, z), lake(x, z) - 0.5, coast(x, z) - 1.6)
      biome[k] = zone(x + 0.8 * sin(z * 2), z + cos(x * 3))
    }
  for (const [count, size, alpha] of [
    [6, 1.1, 0.98],
    [14, 0.33, 0.65],
    [22, 0.135, 0.53],
    [25, 0.064, 0.46],
  ]) {
    const pad = Math.ceil(size * 1.25)
    for (let j = -pad; j < span + pad; j++) {
      const z0 = j + oz
      for (let i = -pad; i < span + pad; i++) {
        const x0 = i + ox,
          r = seed((Math.imul(x0, 73856093) ^ Math.imul(z0, 19349663) ^ (count * 83492791)) >>> 0)
        for (let m = 0; m < count; m++) {
          const x = x0 + r(),
            z = z0 + r(),
            k = floor((x - ox + 2) * 5) + n * floor((z - oz + 2) * 5)
          const edge = r() * 0.14 + 0.15 * sin(9 * x + 7 * z) + 0.08 * cos(x * 14 - z * 27)
          const light = sin(x * 2 + z * 0.8) + cos(x * 4 - z * 3) + sin(2 * z - 3 * x) + 2 * r()
          const shades = palette[biome[k]],
            d = shore[k]
          let color = shades[light < 0 ? 2 : floor(r() * shades.length)]
          if (path[k] < edge || d < edge + 0.21)
            color = soil[light > 2 ? 0 : light < -0.6 ? 1 : light > 0.5 ? 2 : 3]
          if (d < -0.07) color = light > 1 ? '#a5c59a' : '#659a84'
          const radius = (0.4 + 0.85 * r()) * size
          dab(x, z, radius, radius * (0.3 + 0.6 * r()), color, alpha, r() - 0.52)
        }
      }
    }
  }
  function shade(x: number, z: number, r: number, opacity: number) {
    if (abs(x - ox - 12) > 12 + r || abs(z - oz - 12) > 12 + r) return
    const g = ctx.createRadialGradient(x, z, 0, x, z, r)
    g.addColorStop(0, '#10203a')
    g.addColorStop(0.45, '#1a3035aa')
    g.addColorStop(1, '#2a483300')
    dab(x, z, r, r, g, opacity)
  }
  for (const p of stones) shade(p.x, p.z, p.rx * 1.74, 0.89)
  for (const p of trees) {
    shade(p.x, p.z, p.size * 2.65, 0.78)
    shade(p.x, p.z, p.size, 0.9)
  }
  for (let i = -2; i <= 2; i++) shade(house.x + i * landmarkScale, house.z, 3.7 * landmarkScale, 0.8)
}
export function elevations(x: number, z: number) {
  const heights = new Float32Array((steps + 3) ** 2)
  for (let j = -1; j <= steps + 1; j++)
    for (let i = -1; i <= steps + 1; i++) {
      heights[(j + 1) * (steps + 3) + i + 1] = height(x + i * gap, z + j * gap)
    }
  return heights
}
