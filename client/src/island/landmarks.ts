import * as T from 'three'
import { landmarkScale } from './scale'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Batch, C, solid, tau } from './batch'
import { bridges, fences, floor, height, house, deck, deckLength, seed, shrine } from './map'

const dark = '#562b2a',
  timber = '#9d5533',
  gold = '#efab55',
  ivory = '#fff3c7',
  teal = '#167e88',
  glass = '#183f60'
function cottage() {
  const b = new Batch(),
    r = seed(256)
  b.box(0, 0.16, 0, 5.45, 0.46, 4.2, '#775554')
  b.box(0, 1.52, 0, 5.18, 2.62, 4, '#f9d092')
  for (let i = 0; i < 11; i++) b.box(0, 0.4 + i * 0.231, 2, 5.12, 0.214, 0.12, i % 2 ? '#ffe4a8' : '#ffedbc')
  for (const d of [-1, 1]) {
    for (const s of [-1, 1]) b.box(2.55 * d, 1.51, s * 2, 0.21, 2.7, 0.23, timber)
    b.box(0, 2.86, d * 2, 5.36, 0.26, 0.25, dark)
    for (let j = 0; j < 13; j++) b.box(0, 2.98 + j * 0.123, d * 2, 5.25 - j * 0.39, 0.121, 0.13, ivory)
    const x = d * 1.67
    b.box(x, 1.48, 2.1, 1.25, 1.51, 0.17, timber)
    b.box(x, 1.48, 2.21, 1.12, 1.32, 0.07, ivory)
    b.box(x, 1.48, 2.26, 0.98, 1.2, 0.05, glass)
    for (const side of [-1, 1]) {
      b.box(x + side * 0.689, 1.5, 2.24, 0.27, 1.42, 0.088, teal)
      for (let j = 0; j < 7; j++)
        b.box(x + side * 0.69, 0.95 + j * 0.18, 2.3, 0.21, 0.079, 0.08, '#49adb0', 0, -0.36)
      b.box(x + side * 0.25, 1.77, 2.292, 0.43, 0.55, 0.02, '#4eacc0')
    }
    b.box(x, 1.48, 2.31, 0.062, 1.21, 0.045, ivory)
    b.box(x, 1.48, 2.31, 0.98, 0.063, 0.045, ivory)
    b.box(x, 0.79, 2.24, 1.59, 0.12, 0.44, ivory)
    b.box(x, 0.66, 2.41, 1.53, 0.28, 0.39, '#a24d2e')
    for (let j = 0; j < 14; j++) {
      const dx = x + 0.62 - r() * 1.24,
        y = 0.85 + 0.16 * r()
      b.oval(dx, y, 2.42, 0.154, 0.129, 0.154, r() > 0.4 ? '#448030' : '#9ebb32')
      b.oval(dx, y + 0.092, 2.54, 0.087, 0.082, 0.085, j % 2 ? '#ff5458' : '#ffdb43')
    }
  }
  b.box(0, 1.29, 2.11, 1.29, 2.31, 0.17, dark)
  for (let i = 0; i < 7; i++)
    b.box((i - 3) * 0.152, 1.29, 2.22, 0.145, 2.1, 0.12, i % 2 ? '#168e91' : '#1d777c')
  for (const y of [0.37, 1.26, 2.19]) b.box(0, y, 2.315, 1.09, 0.1, 0.09, '#62c6ba')
  b.oval(0.37, 1.11, 2.4, 0.089, 0.089, 0.08, '#ffd240')
  b.box(0, 0.13, 2.43, 1.78, 0.25, 0.82, '#c3855b')
  b.box(0, 0.22, 2.37, 1.54, 0.14, 0.59, '#f4c878')
  for (const [y, s] of [
    [1.76, 0.247],
    [3.51, 0.37],
  ]) {
    b.rod([0, y, 2.03], [0, y, 2.32], s + 0.084, s + 0.084, gold, 30)
    b.rod([0, y, 2.3], [0, y, 2.34], s, s, glass, 30)
    b.box(0, y, 2.36, 0.053, s * 2, 0.04, ivory)
    b.box(0, y, 2.36, s * 2, 0.053, 0.04, ivory)
  }
  // Individual terracotta courses and rounded ridge caps.
  const angle = Math.atan(0.62)
  for (const side of [-1, 1]) {
    b.box(side * 1.49, 3.648, 0, 3.6, 0.185, 5.24, dark, -angle * side)
    for (let i = 0; i < 11; i++) {
      for (let j = 0; j < 19; j++) {
        const x = 0.15 + i * 0.276,
          z = (j - 9) * 0.274
        const shade = C(i % 2 ? '#df442c' : '#e34932').multiplyScalar(0.86 + r() * 0.35)
        b.box(x * side, 4.728 - x * 0.62, z, 0.368, 0.088, 0.272, shade, side * (-angle + 0.082))
        b.rod(
          [(x - 0.155) * side, 4.838 - (x - 0.155) * 0.62, z + 0.116],
          [(x + 0.15) * side, 4.838 - (x + 0.15) * 0.62, z + 0.116],
          0.054,
          0.068,
          shade.multiplyScalar(1.16),
          7,
        )
      }
    }
    b.box(1.546 * side, 3.72, 2.66, 3.75, 0.195, 0.152, ivory, -side * angle)
    b.box(1.546 * side, 3.585, 2.645, 3.75, 0.1, 0.151, '#a0462c', -side * angle)
    b.box(side * 3.068, 2.798, 0, 0.126, 0.167, 5.3, timber)
  }
  for (let i = 0; i < 17; i++)
    b.rod(
      [0, 4.82, -2.63 + 0.316 * i],
      [0, 4.82, -2.29 + 0.316 * i],
      0.156,
      0.17,
      i % 2 ? '#ed5e35' : '#f77338',
      12,
    )
  b.box(1.48, 4.33, -1.22, 0.65, 1.68, 0.644, timber)
  for (let i = 0; i < 6; i++)
    b.box(1.48, 4.14 + i * 0.19, -1.22, 0.69, 0.169, 0.68, i % 2 ? '#ca7351' : '#b76147')
  b.box(1.48, 5.29, -1.22, 0.83, 0.16, 0.84, ivory)
  b.box(1.48, 5.39, -1.22, 0.58, 0.08, 0.56, dark)
  return b.finish().scale(landmarkScale, landmarkScale, landmarkScale).translate(house.x, 0.19, house.z)
}

export function landmarks(scene: T.Scene) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  scene.add(solid(cottage(), mat))
  const b = new Batch(),
    r = seed(9859)
  for (let i = 0; i < 18; i++) {
    const x = shrine.x + 0.04 * Math.sin(i),
      z = shrine.z + 6 - (i + 0.5) / 3
    const y = floor(x, z)
    const g = new RoundedBoxGeometry(2.72 + r() * 0.12, 0.29, 0.416, 2, 0.043)
    b.add(g, C('#baae96').multiplyScalar(0.82 + r() * 0.3), x, y - 0.145, z)
    const seam = 0.57 * Math.sin(13 * i + 5)
    b.box(x + seam, y - 0.064, z, 0.019, 0.146, 0.421, '#81786d')
    for (const side of [-1, 1]) {
      const l = 0.23 + 0.15 * Math.sin(i * 3.7 + side)
      b.oval(x + side * 1.23, y + 0.001, z, l, 0.018, 0.16, '#839646')
      b.oval(x + side * 1.14, y + 0.01, z + 0.05, l * 0.58, 0.02, 0.084, '#9eb243')
    }
    if (i % 3 === 0)
      for (const s of [-1, 1]) {
        b.box(x + s * 1.29, y + 0.2, z, 0.32, 0.57, 0.38, '#817967')
        b.box(x + s * 1.29, y + 0.51, z, 0.37, 0.11, 0.42, '#aba38d')
        b.box(x + s * 1.29, y + 0.592, z, 0.33, 0.068, 0.34, '#729637')
      }
  }
  for (const f of fences) {
    const k = landmarkScale
    const n = Math.round(f.length / (1.3 * k))
    for (let i = 0; i <= n; i++) {
      const x = f.x + f.length * (i / n - 0.5),
        z = f.z,
        y = height(x, z)
      b.rod([x, y - 0.24 * k, z], [x, y + 0.88 * k, z], 0.105 * k, 0.096 * k, timber)
      b.rod([x, y + 0.87 * k, z], [x, y + 0.94 * k, z], 0.098 * k, 0.099 * k, gold)
      if (i)
        for (const t of [0.27 * k, 0.65 * k]) {
          const last = x - f.length / n
          b.rod([last, height(last, z) + t, z], [x, y + t, z], 0.069 * k, 0.064 * k, '#c28045')
        }
    }
  }
  scene.add(solid(b.finish(), mat))

  // Deck profile, rail clearance and placement share the navigation frame.
  for (const bridge of bridges) {
    const frame = new T.Group()
    frame.position.set(bridge.x, 0, bridge.z)
    frame.rotation.y = -bridge.angle
    const planks = 78
    const step = (2 * deckLength) / planks
    const rail = 1.23
    for (let i = 0; i < planks; i++) {
      const x = (i - (planks - 1) / 2) * step
      const pitch = Math.atan2(deck(x + step / 2) - deck(x - step / 2), step)
      b.box(
        x,
        deck(x) - 0.084,
        0,
        step - 0.012,
        0.168,
        2.75,
        C('#b87341').multiplyScalar(0.85 + r() * 0.44),
        pitch,
      )
      for (const side of [-1, 1]) {
        b.oval(x, deck(x), side * 0.96, 0.037, 0.014, 0.037, dark)
        if (i % 2 === 1) {
          const z = side * rail,
            y = deck(x),
            end = i === 1 || i === planks - 1 || i === planks / 2
          b.rod([x, -1.61, z], [x, y + 0.81, z], 0.108, 0.087, dark)
          b.rod([x, y + 0.69, z], [x, y + 0.8, z], 0.11, 0.11, gold)
          if (end) {
            b.box(x, y + 0.87, z, 0.27, 0.14, 0.27, teal)
            b.oval(x, y + 1, z, 0.109, 0.124, 0.109, gold)
          }
          if (i > 1) {
            const last = x - 2 * step
            for (const [h, w, c] of [
              [0.59, 0.084, timber],
              [0.27, 0.04, dark],
              [-0.18, 0.098, dark],
            ] as const)
              b.rod([last, deck(last) + h, z], [x, y + h, z], w, w, c)
          }
        }
      }
    }
    frame.add(solid(b.finish(), mat))
    scene.add(frame)
  }
}
