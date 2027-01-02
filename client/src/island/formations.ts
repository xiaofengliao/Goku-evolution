import * as T from 'three'
import { Batch, solid, tau, type XYZ } from './batch'
import { height, seed, zone } from './map'
import { halfWidth as w } from './ridges'
import { tunnels } from './plan'
const { sin, cos, PI } = Math

// Split glacial slabs. Sloping fracture planes and a continuous uneven
// snow overhang follow the same perimeter as the blue ice beneath.
export function glacier(variant: number) {
  const b = new Batch(),
    r = seed(872 + variant)
  function slab(x: number, z: number, w: number, d: number, h: number, lean: number) {
    const rim = Array.from({ length: 9 }, (_, i) => {
      const a = (i * tau) / 9 + 0.13,
        s = 0.81 + 0.22 * r()
      return [sin(a) * s, cos(a) * s, 0.92 + 0.13 * r() + 0.11 * sin(a + 0.4 * variant)]
    })
    const rows = [
      [-0.14, 1],
      [0.15, 1.03],
      [0.69, 0.94],
      [0.82, 0.915],
      [0.85, 1.018],
      [0.94, 1],
      [1, 0.88],
      [1.027, 0.59],
      [1.046, 0],
    ]
    const colors = ['#34415c', '#476689', '#6caacc', '#a2dae5', '#bbddf5', '#e7f6ff', '#fafcff', '#fffdf7']
    const points = rows.map(([v, k]) =>
      rim.map(([u, t, j]): XYZ => [
        x + u * k * w + lean * v,
        h * v * (1 + (j - 1) * Math.min(1, k * 1.6)),
        z + t * k * d + v * 0.068,
      ]),
    )
    for (let i = 0; i < rows.length - 1; i++) {
      const pos: number[] = []
      for (let j = 0; j < rim.length; j++) {
        const n = (j + 1) % rim.length,
          a = points[i][j],
          c = points[i + 1][n]
        pos.push(...a, ...points[i][n], ...c)
        if (i < rows.length - 2) pos.push(...a, ...c, ...points[i + 1][j])
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
      g.computeVertexNormals()
      b.add(g, colors[i], 0, 0, 0)
    }
  }
  slab(-0.2, -0.25, 0.69, 0.64, 0.98, -0.13)
  slab(0.47, 0.08, 0.48, 0.61, 0.6 + 0.15 * r(), 0.11)
  slab(-0.23, 0.49, 0.67, 0.46, 0.32 + 0.21 * r(), -0.11)
  slab(0.42, 0.56, 0.36, 0.3, 0.24, 0.08)
  return b.finish()
}

// A blackened forked trunk, snapped twigs, flared roots and smouldering cuts.
export function snag(variant: number) {
  const b = new Batch(),
    r = seed(440 + variant)
  const bark = '#30242e',
    ash = '#57404a'
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7
    b.rod([0.97 * cos(a), -0.08, 0.97 * sin(a)], [0, 0.58, 0], 0.097, 0.25, i % 2 ? bark : ash, 7)
  }
  let tip: XYZ = [0, -0.28, 0]
  for (let j = 0; j < 4; j++) {
    const end: XYZ = [0.45 * sin(j * 2 + variant), 1.13 + j * 1.18, 0.32 * cos(j * 2 + variant)]
    b.rod(tip, end, 0.49 - 0.079 * j, 0.42 - 0.079 * j, j % 2 ? bark : ash, 9)
    const a = variant + j * 2.42
    const fork: XYZ = [end[0] + 1.22 * cos(a), end[1] + 0.53, end[2] + 1.22 * sin(a)]
    const twig: XYZ = [fork[0] + 0.32 * cos(a), fork[1] + 0.56 + 0.72 * r(), fork[2] + 0.44 * sin(a)]
    b.rod(end, fork, 0.23 - j * 0.029, 0.125, bark, 7)
    b.rod(fork, twig, 0.128, 0.081, ash, 7)
    b.rod(fork, [fork[0] + 0.81 * cos(a), fork[1] + 0.37, fork[2] + 0.81 * sin(a)], 0.108, 0.021, bark, 7)
    b.oval(...twig, 0.083, 0.041, 0.083, '#e9692c')
    tip = end
  }
  b.oval(...tip, 0.18, 0.065, 0.18, '#ff942b')
  for (let i = 0; i < 6; i++) {
    const a = i * 1.23
    b.rod(
      [0.48 * cos(a), 0.23, 0.48 * sin(a)],
      [0.31 * cos(a) + 0.25 * sin(variant), 0.74, 0.31 * sin(a) + 0.21 * cos(variant)],
      0.041,
      0.004,
      i % 2 ? '#fc5721' : '#b83720',
      5,
    )
  }
  return b.finish()
}

export function lavaRock() {
  const b = new Batch()
  for (let i = 0; i < 7; i++) {
    const a = 2.4 * i,
      h = i === 0 ? 1 : 0.35 + 0.34 * sin(1.39 * i) ** 2,
      x = i ? 0.63 * cos(a) : 0,
      z = i ? 0.63 * sin(a) : 0,
      w = i ? 0.382 : 0.57
    b.rod([x, -0.24, z], [x, h, z], w * 1.14, w, '#352937', 7)
    b.rod([x, h * 0.77, z], [x, h * 0.815, z], w * 1.044, w * 1.035, '#da5021', 7)
    b.rod([x, h - 0.03, z], [x, h + 0.08, z], w, w * 0.78, '#654954', 7)
  }
  return b.finish()
}

export function tunnelArch(scene: T.Scene, moss: T.BufferGeometry, snow: T.BufferGeometry) {
  const b = new Batch(),
    r = seed(705)
  const dark = '#52434a',
    wood = '#913e2b',
    trim = '#ffa83f'
  const stone = ['#74605b', '#997b66', '#ac9372', '#68595b']
  for (const { x, z, angle, depth } of tunnels) {
    const frame = new T.Group()
    frame.position.set(x, height(x, z), z)
    frame.rotation.y = Math.PI / 2 - angle
    const rows = Math.ceil((2 * depth) / 1.34)
    for (const side of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        b.box(side * (w + 0.49), 0.105 + j * 0.495, 0, 1.01, 0.51, 2 * depth, stone[j])
      }
      for (let i = 0; i < 3 * rows; i++) {
        const u = side * (2.83 + 0.86 * r()),
          v = 2 * depth * (r() - 0.5)
        b.oval(u, 2.5 + r() * 0.62, v, 0.68 + r() * 0.47, 1.1 + 0.86 * r(), 1.05, stone[i % 4])
      }
    }
    // A real vault above the open lane. The roof and portals sit outside
    // the ground picking mesh so a tap in the opening still hits the road.
    for (let i = 0; i < 15; i++) {
      const a = ((i + 0.5) * PI) / 15
      b.box((w + 0.39) * cos(a), 1.79 + (w + 0.39) * sin(a), 0, 0.91, 0.54, depth * 2, stone[i % 4], a)
      for (const side of [-1, 1]) {
        b.box(
          (w + 0.315) * cos(a),
          1.79 + (w + 0.315) * sin(a),
          side * depth,
          0.735,
          0.49,
          0.28,
          i === 7 ? trim : stone[(i + 1) % 4],
          a,
        )
      }
    }
    // Match the roof to the local outcrops, including the snow line.
    const cap = new T.InstancedMesh(
      zone(x, z) === 0 ? snow : moss,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
      rows * 6,
    )
    cap.castShadow = cap.receiveShadow = true
    for (let j = 0; j < rows * 6; j++) {
      const u = ((j % 6) - 2.5) * 1.23 + 0.25 * r(),
        v = depth * ((2 * Math.floor(j / 6) + 1) / rows - 1) + 0.11 * r()
      const h = 4.07 + 0.19 * cos(u * 1.6) + 0.25 * r()
      const m = new T.Matrix4().makeRotationY(j * 2.34)
      m.scale(new T.Vector3(1.17, 0.78 + 0.5 * r(), 1.03))
      m.setPosition(u, h, v)
      cap.setMatrixAt(j, m)
    }
    frame.add(cap)
    for (const side of [-1, 1])
      for (const face of [-1, 1]) {
        const u = side * (w + 0.43),
          v = face * (depth + 0.3)
        b.box(u, 0.94, face * depth, 0.41, 2.1, 0.36, wood)
        for (const h of [0.26, 1.75]) b.box(u, h, face * depth, 0.46, 0.115, 0.46, trim)
        b.rod([u, 2.07, v], [u, 2.07, face * (depth + 0.97)], 0.079, 0.073, dark)
        b.rod([u, 1.84, face * (depth + 0.77)], [u, 2.07, face * (depth + 0.77)], 0.034, 0.035, dark)
        b.oval(u, 1.51, face * (depth + 0.77), 0.25, 0.364, 0.25, '#fa4c23')
        for (const h of [1.18, 1.81]) b.box(u, h, face * (depth + 0.77), 0.29, 0.089, 0.29, trim)
      }
    // Project matching wayfinding banners
    // over the two lanterns so the entrances read from either approach.
    for (const face of [-1, 1]) {
      const v = face * (depth + 1.54),
        u = w + 0.42
      b.rod([u, 3.52, face * (depth - 0.42)], [u, 3.52, face * (depth + 2.6)], 0.067, 0.061, wood)
      b.oval(u, 3.52, face * (depth + 2.6), 0.1, 0.1, 0.1, trim)
      b.box(u, 2.91, v, 0.059, 1.22, 1.78, '#14555a')
      for (const side of [-1, 1]) {
        b.box(u, 2.91 + side * 0.52, v, 0.071, 0.052, 1.77, trim)
        b.box(u, 2.91, v + side * 0.81, 0.075, 1.2, 0.065, '#fbe5a1')
        for (const tip of [-0.28, 0.29]) {
          b.rod(
            [u - 0.046, 2.91, v + face * (tip - 0.16)],
            [u - 0.046, 2.91 + side * 0.31, v + face * (tip + 0.14)],
            0.075,
            0.075,
            '#ffdf89',
          )
        }
      }
      for (let k = -1; k <= 1; k++) {
        b.rod([u, 2.36, v + k * 0.6], [u, 2.17, v + k * 0.6], 0.035, 0.065, '#e73b19')
      }
    }
    const arch = solid(b.finish(), new T.MeshLambertMaterial({ vertexColors: true }))
    frame.add(arch)
    scene.add(frame)
  }
}
