import { glacier, snag, lavaRock, tunnelArch } from './formations'
import { relief } from './ridges'
import * as T from 'three'
import { landmarkScale, sizeBag } from './scale'
import { Batch, C, tau, type XYZ } from './batch'
import {
  bank,
  crossing,
  dry,
  spawn,
  height,
  house,
  seed,
  stones,
  trail,
  trees,
  coast,
  lake,
  zone,
  plaza,
} from './map'

const { sin, cos, PI, abs } = Math
type Vertex = [XYZ, T.Color]

// Folded leaves and moss-covered stones share the art study's palette and profiles.
class Surface {
  pos: number[] = []
  colors: number[] = []
  tri(a: XYZ, b: XYZ, c: XYZ, x: T.Color, y = x, z = x) {
    this.pos.push(...a, ...b, ...c)
    this.colors.push(x.r, x.g, x.b, y.r, y.g, y.b, z.r, z.g, z.b)
  }
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, x: T.Color, y = x, z = x, w = x) {
    this.tri(a, b, c, x, y, z)
    this.tri(c, d, a, z, w, x)
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.computeVertexNormals()
    return g
  }
}
function boulder(f: number, n = 36, steps = 16) {
  const x = 0,
    z = 0,
    s = 1,
    h = 1,
    w = 1,
    mesh = new Surface()

  const pow = (t: number, k: number) => Math.sign(t) * Math.pow(abs(t), k)
  let last
  for (let i = 0; i <= steps; i++) {
    const a = -0.43 + (i / steps) * (PI / 2 + 0.43),
      r = pow(cos(a), 0.62),
      height = pow(sin(a), 0.74)
    const row: Vertex[] = []
    for (let j = 0; j < n; j++) {
      const p = (j / n) * 2 * PI + f
      const rad = r * (1 + 0.041 * sin(5 * p + f) + 0.053 * sin(p * 3 - f) + 0.024 * sin(7 * p + f))
      const u = rad * pow(cos(p), 0.81),
        v = rad * pow(sin(p), 0.81),
        k = height
      const grain =
        sin(u * 7 + f + v * 2) * sin(v * 8 + 4 * k) +
        0.45 * sin(17 * v + u * 11 + k * 12) +
        0.18 * cos(u * 31 - 25 * v + 18 * k)
      const pattern =
        sin(u * 21 + f * 4 - v * 18) * cos(v * 28 + u * 15) + 0.42 * cos(37 * v + u * 34 + k * 40)
      const crack = Math.min(1, Math.abs(sin(4 * u - 1.8 * v + f + 0.4 * grain + 2.8 * k)) * 3.7)
      const moss = T.MathUtils.smoothstep(
        k + 0.29 * grain + 0.11 * pattern + 0.32 * sin(f + v * 4 + u * 2.4),
        0.78,
        1.03,
      )
      const d = 0.029 * grain + 0.008 * pattern - 0.055 * (1 - crack)
      const rt = 1 + 0.05 * k + 0.02 * sin(k * 8 - v * 2 + f) + d
      const pt: XYZ = [
        x + s * (u * rt + 0.17 * k),
        h * (0.16 + 0.8 * k - 0.09 * v + 0.092 * u + 0.026 * grain + d),
        z + w * (v * rt - 0.08 * k),
      ]
      const color = C('#424861').lerp(C('#afa699'), Math.max(0, 0.69 * k + 0.18 * grain + 0.22))
      color.lerp(
        C('#4e6637').lerp(C('#bad048'), Math.max(0.1, 0.28 + 0.45 * grain + 0.16 * pattern + 0.2 * k)),
        moss,
      )
      color.multiplyScalar(0.91 + 0.13 * grain + 0.035 * pattern - 0.26 * (1 - crack))
      row.push([pt, color])
    }
    if (last)
      for (let j = 0; j < n; j++) {
        const l = (j + 1) % n
        const [a, b, c, d] = [last[l], last[j], row[j], row[l]]
        mesh.quad(a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1])
      }
    last = row
  }
  return mesh.geometry()
}
function plant(n: number, fern = false) {
  const rand = seed(n + 34),
    R = (a: number, b: number) => a + (b - a) * rand(),
    x = 0,
    z = 0,
    s = 1,
    count = fern ? 11 : 6,
    mesh = new Surface()
  const yellow = rand() > 0.63,
    base = C(fern ? '#164433' : yellow ? '#48782e' : '#305b35'),
    mid = C(fern ? '#319059' : yellow ? '#85bb33' : '#68a941')

  for (let i = 0; i < count; i++) {
    const angle = 2.4 * i + R(-0.22, 0.22),
      u = sin(angle),
      v = cos(angle),
      len = R(0.6, 1.2) * s,
      bend = R(0.32, 1.05)
    const tx = x + u * s * R(0, 0.19),
      tz = z + v * s * R(0, 0.19)
    const tip = C(fern ? '#bfdc56' : yellow ? '#e8ea69' : '#b5d641').multiplyScalar(R(0.82, 1.18))
    const P = (t: number, r: number, b = 0): XYZ => [
      tx + u * len * bend * (0.28 * t + 0.76 * t * t) + v * r,
      len * (t * 1.38 - (fern ? 0.95 : 0.58) * bend * t * t + b) - 0.021,
      tz + v * len * bend * (0.28 * t + 0.76 * t * t) - u * r,
    ]
    const seg = fern ? 7 : 2
    let last
    for (let j = 0; j <= seg; j++) {
      const t = j / seg,
        w = len * (fern ? 0.157 : 0.089) * (0.32 * (1 - t) + sin(t * PI) * 0.94)
      const color = t < 0.5 ? base.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, t * 2 - 1)
      const row: [XYZ, XYZ, XYZ, T.Color] = [P(t, -w), P(t, 0, (w * 0.43) / len), P(t, w), color]
      if (last)
        for (const a of [0, 1] as const) {
          const m = a ? 0.85 : 1.08,
            c0 = last[3].clone().multiplyScalar(m),
            c1 = color.clone().multiplyScalar(m)
          mesh.quad(last[a], last[a ? 2 : 1], row[a ? 2 : 1], row[a], c0, c0, c1, c1)
        }
      last = row
    }
  }
  return mesh.geometry()
}
function bloom(c: T.Color) {
  const s = 1,
    x = 0,
    z = 0,
    mesh = new Surface()
  const h = s * 3.1
  mesh.quad([x - 0.085, 0, z], [x + 0.085, 0, z], [x + 0.085, h, z], [x - 0.085, h, z], C('#487030'))
  for (let j = 0; j < 6; j++) {
    const a = (j * PI) / 3
    const pt = (r: number, w: number, y: number): XYZ => [
      x + s * (r * cos(a) + w * sin(a)),
      h + y * s,
      z + s * (r * sin(a) - w * cos(a)),
    ]
    const l = pt(0.66, 0.31, 0.13),
      r = pt(0.66, -0.31, 0.13),
      top = pt(1, 0, 0.36)
    mesh.quad(pt(0.1, 0, 0), l, top, r, C('#ffeab8'), c, c, c)
    mesh.tri(pt(0.28, 0.16, 0.13), pt(0.28, -0.16, 0.13), pt(0, 0, 0.35), C('#ffb20b'))
  }
  return mesh.geometry()
}
function tree(kind: number) {
  const r = seed(589 + kind * 1013),
    b = new Batch()
  const pine = kind === 6 || kind === 7
  if (kind === 8) {
    // Flowering cacti in the red badlands.
    const color = '#39835a'
    b.rod([0, -0.3, 0], [0, 3.5, 0], 0.47, 0.4, color, 12)
    b.oval(0, 3.5, 0, 0.4, 0.45, 0.4, color)
    for (const s of [-1, 1]) {
      const y = 1.4 + s * 0.36
      b.rod([0, y, 0], [s, y + 0.21, 0], 0.26, 0.26, color)
      b.rod([s, y + 0.21, 0], [s, y + 1.24, 0], 0.26, 0.23, color)
      b.oval(s, y + 1.24, 0, 0.23, 0.25, 0.23, color)
      for (let j = 0; j < 5; j++)
        b.oval(s + 0.12 * sin(1.257 * j), y + 1.52, 0.12 * cos(1.257 * j), 0.11, 0.18, 0.11, '#ff5263')
    }
    return b.finish()
  }
  if (kind === 9) {
    for (let j = 0; j < 13; j++)
      b.rod(
        [j * 0.07, j * 0.31 - 0.2, 0],
        [(j + 1) * 0.07, j * 0.31 + 0.15, 0],
        0.31 - j * 0.009,
        0.26 - j * 0.009,
        j % 2 ? '#7f4a29' : '#a16740',
      )
    for (let j = 0; j < 14; j++) {
      const a = j * 2.4,
        u = sin(a),
        v = cos(a)
      const tip = (d: number): XYZ => [0.91 + u * d, 3.72 + (1.6 + 0.5 * (j % 2)) * d - d * d * 0.86, v * d]
      for (let k = 0; k < 10; k++) {
        const d = k * 0.251,
          top = tip(d + 0.24)
        b.rod(tip(d), top, 0.05, 0.04, '#558333', 5)
        const w = 0.56 * sin((Math.PI * (k + 0.5)) / 10)
        for (const side of [-1, 1]) {
          const leaf = new T.SphereGeometry(1, 6, 4).scale(0.17, 0.065, w * 0.76)
          b.add(
            leaf,
            j % 3 === 1 ? '#b5ce31' : k % 2 ? '#5f9e39' : '#428437',
            top[0] + v * w * side * 0.56,
            top[1] - 0.08,
            top[2] - u * w * side * 0.56,
            new T.Euler(0.28 * side, a + PI / 2, 0, 'YXZ'),
          )
        }
      }
    }
    for (let i = 0; i < 5; i++)
      b.oval(0.91 + sin(i * 1.26) * 0.31, 3.62, cos(i * 1.26) * 0.31, 0.22, 0.3, 0.22, '#be7a24')
    return b.finish()
  }
  const wood = '#694439'
  b.rod([0, -0.46, 0], [0.05, 0.66, 0], 0.48, 0.31, '#533836', 15)
  b.rod([0.05, 0.6, 0], [-0.08, 2.12, 0.04], 0.315, 0.24, wood, 14)
  b.rod([-0.08, 2.1, 0.04], [0.13, 3.7, 0], 0.245, 0.12, '#81523a')
  const leaf =
    kind === 10
      ? ['#803322', '#bb4d22', '#f99524', '#ffe458']
      : kind === 7
        ? ['#193d54', '#245365', '#52899a', '#bbe7e7']
        : kind === 4
          ? ['#962f4d', '#e65e68', '#ff9c86', '#ffcab1']
          : kind % 3 === 0
            ? ['#154349', '#267050', '#539a4d', '#99cb55']
            : kind % 3 === 1
              ? ['#204531', '#517729', '#91ae2e', '#d4df55']
              : ['#1d5136', '#44803b', '#74b83b', '#bedc47']
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7,
      s = sin(a),
      c = cos(a)
    b.rod([s * 0.84, -0.065, c * 0.84], [0.03, 0.55, 0], 0.105, 0.24, i % 2 ? wood : '#754831', 7)
    b.rod(
      [0.09 * s, 0.19, 0.09 * c],
      [0.18 * s, 2.35, 0.18 * c],
      0.19,
      0.073,
      i % 3 ? '#805036' : '#a3653c',
      6,
    )
    b.rod([0, 1.36 + 0.52 * r(), 0], [s * 1.32, 2.6 + r() * 0.75, c * 1.32], 0.17, 0.064, '#735141')
  }
  // Each crown is composed of overlapping solid lobes. Lighten the outer shoulders.
  function canopy(x: number, y: number, z: number, radius: number, v: number, level: number) {
    const g = new T.SphereGeometry(1, 14, 9)
    const p = g.attributes.position
    const tint = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    const base = C(leaf[level]),
      tip = C(leaf[level + 1])
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        h = p.getY(i),
        w = p.getZ(i)
      const f = sin(6 * u + 3 * x + h) * cos(7 * w + 6 * h + y) + 0.46 * cos(u * 9 - w * 12 + h * 4)
      const s = 1 + 0.125 * f
      p.setXYZ(i, u * radius * s, h * v * s, w * radius * s)
      const color = base.clone().lerp(tip, T.MathUtils.clamp((h + 0.3) * 0.78 + 0.31 * f, 0, 1))
      tint.setXYZ(i, color.r, color.g, color.b)
    }
    g.computeVertexNormals()
    b.add(g, '#ffffff', x, y, z)
    g.setAttribute('color', tint)
  }
  if (pine) {
    for (let i = 0; i < 5; i++) {
      const radius = 1.58 - 0.232 * i
      for (let j = 0; j < 6; j++) {
        const a = (j * tau) / 6 + i * 1.1
        const x = sin(a) * radius,
          z = cos(a) * radius,
          h = 1.6 + 0.69 * i + 0.28 * r()
        b.rod([x, h, z], [0, h + 1.26, 0], 0.05, radius * 0.54, leaf[i < 2 ? 1 : 2], 8)
      }
      if (kind === 7)
        b.rod([0, 2.42 + 0.68 * i, 0], [0, 4.1 + 0.58 * i, 0], radius * 0.89, 0.034, '#ecf8ff', 15)
      b.rod([0, 1.96 + 0.68 * i, 0], [0, 3.78 + 0.58 * i, 0], radius * 0.92, 0.028, leaf[i < 2 ? 1 : 2], 14)
    }
  } else {
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9,
        h = 2.86 + 0.51 * r(),
        u = sin(a),
        w = cos(a)
      canopy(u * 1.14, h, w * 1.14, 1.01, 0.86, i % 3 ? 1 : 0)
      canopy(u * 1.42, h + 0.11, w * 1.42, 0.79, 0.72, 1)
      canopy(u * 0.83, h + 0.9, w * 0.83, 0.86, 0.94, 2)
      for (let j = 0; j < 9; j++) {
        const a2 = a + r() * 0.55 - 0.28,
          rad = 1.6 + r() * 0.52
        const x = sin(a2) * rad,
          z = cos(a2) * rad,
          y = h + 0.21 + r() * 0.52
        const leaflet = new T.SphereGeometry(1, 5, 3).scale(0.108, 0.078, 0.21)
        b.add(
          leaflet,
          C(leaf[j % 3 ? 2 : 3]).multiplyScalar(0.84 + r() * 0.4),
          x,
          y,
          z,
          new T.Euler(0.45, r() * PI, 0.15),
        )
      }
    }
    canopy(0, 4.46, 0, 1.19, 0.81, 2)
  }
  return b.finish()
}

// Collect repeated models by spatial tile, allowing Three to cull entire stands.
const chunkSide = 20
const chunkId = (x: number, z: number) => x + z * 1024
class Grove {
  chunks = new Map<number, Map<string, { g: T.BufferGeometry; mat: T.Material; items: T.Matrix4[] }>>()
  constructor(private readonly chunk?: number) {}
  add(
    g: T.BufferGeometry,
    mat: T.Material,
    x: number,
    z: number,
    w: number,
    h = w,
    d = w,
    angle = 0,
    y = height(x, z),
    tile = 9,
  ) {
    const cell = this.chunk ?? chunkId(Math.floor(x / chunkSide), Math.floor(z / chunkSide))
    let groups = this.chunks.get(cell)
    if (!groups) this.chunks.set(cell, (groups = new Map()))
    const key = [g.id, mat.uuid, Math.floor(x / tile), Math.floor(z / tile)].join('/')
    if (!groups.has(key)) groups.set(key, { g, mat, items: [] })
    const m = new T.Matrix4().makeRotationY(angle)
    m.scale(new T.Vector3(w, h, d))
    m.setPosition(x, y, z)
    groups.get(key)!.items.push(m)
  }
  place(scene: T.Group, index: number) {
    for (const { g, mat, items } of this.chunks.get(index)?.values() ?? []) {
      const mesh = new T.InstancedMesh(g, mat, items.length)
      items.forEach((m, i) => mesh.setMatrixAt(i, m))
      mesh.castShadow = mat.side === T.FrontSide
      mesh.receiveShadow = true
      scene.add(mesh)
    }
  }
}

// A flared underside, domed cap and raised cream flecks keep even the
// smallest forest mushrooms readable from an oblique camera.
function mushroom() {
  const b = new Batch()
  b.rod([0, -0.065, 0], [0, 0.31, 0], 0.094, 0.062, '#f9deab', 9)
  b.oval(0, 0.288, 0, 0.224, 0.058, 0.224, '#edb976')
  const cap = new T.LatheGeometry(
    [
      [0.018, 0.27],
      [0.244, 0.274],
      [0.249, 0.304],
      [0.21, 0.394],
      [0.14, 0.464],
      [0.065, 0.495],
      [0, 0.5],
    ].map(([r, y]) => new T.Vector2(r, y)),
    14,
  )
  b.add(cap, '#df4724', 0, 0, 0)
  for (let i = 0; i < 5; i++) {
    const a = (tau * i) / 5
    b.oval(0.15 * sin(a), 0.443, 0.15 * cos(a), 0.038, 0.028, 0.038, '#fff2bd')
  }
  b.oval(-0.028, 0.492, 0.018, 0.053, 0.019, 0.049, '#fff6d5')
  return b.finish()
}

function mushrooms(grove: Grove, mat: T.Material) {
  const cap = mushroom(),
    r = seed(1654),
    size = sizeBag(seed(1655))
  function cluster(x: number, z: number) {
    for (let j = 0; j < 4; j++) {
      const a = 2.4 * j + 0.52 * r(),
        radius = 0.245 * Math.sqrt(j)
      const u = x + radius * sin(a),
        v = z + radius * cos(a)
      if (
        lake(u, v) < 0.5 ||
        plaza(u, v) < 6 ||
        bank(u, v) < 0.7 ||
        trail(u, v) < 0.06 ||
        relief(u, v) > -0.25 ||
        coast(u, v) < 1
      )
        continue
      grove.add(cap, mat, u, v, size())
    }
  }
  cluster(4.95, -2.72)
  cluster(-6.16, 3.18)
  for (const t of trees) {
    if (t.variety === 7 || t.variety === 8 || t.variety === 9 || t.variety === 11 || r() > 0.34) continue
    const a = tau * r(),
      radius = 0.68 + t.size * 0.62
    cluster(t.x + radius * sin(a), t.z + radius * cos(a))
  }
}

export function woodland(scene: T.Scene) {
  const grove = new Grove(),
    rand = seed(698)
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  const understory = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const foliage = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const breeze = { value: 0 }
  foliage.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze
    shader.vertexShader =
      'uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     float grass=sin(breeze*1.9+instanceMatrix[3].x*1.31+instanceMatrix[3].z);
     transformed.x+=.092*grass*max(0.,position.y)*max(0.,position.y);
   `,
      )
  }
  const rocks = [boulder(2), boulder(47), boulder(95, 48, 24)]
  tunnelArch(scene, rocks)
  const burnt = [snag(1), snag(2), snag(3)]
  const lava = lavaRock()
  const coal = boulder(1, 9, 5)
  const tint = coal.getAttribute('color')
  for (let i = 0; i < tint.count; i++) {
    const c = tint.getX(i)
    tint.setXYZ(i, c * 0.66, c * 0.39, c * 0.52)
  }
  const conifers = Array.from({ length: 11 }, (_, i) => tree(i))
  for (const [index, p] of trees.entries()) {
    const g = p.variety === 11 ? burnt[index % 3] : conifers[p.variety]
    grove.add(g, mat, p.x, p.z, p.size, p.size, p.size, tau * rand())
  }
  function sandstone() {
    const b = new Batch()
    const colors = ['#993f2d', '#c8522b', '#e5743d', '#f7af62', '#c95a2b', '#fdc371']
    for (let i = 0; i < 10; i++) {
      const radius = 0.88 + 0.13 * sin(i * 1.71)
      b.rod(
        [0, i * 0.105 - 0.048, 0],
        [0, i * 0.105 + 0.071, 0],
        radius,
        radius * (i === 9 ? 0.76 : 0.92),
        colors[i === 9 ? 5 : i < 3 ? i : i < 7 ? 2 + (i % 2) : 4],
        9,
      )
    }
    return b.finish()
  }
  const ice = [glacier(1), glacier(2), glacier(3)],
    stack = sandstone()
  for (const [i, p] of stones.entries()) {
    if (p.spire) {
      grove.add(zone(p.x, p.z) === 0 ? ice[i % 3] : stack, mat, p.x, p.z, p.rx, p.h, p.rz, i)
      continue
    }
    if (zone(p.x, p.z) === 8) {
      grove.add(lava, mat, p.x, p.z, p.rx, p.h, p.rz, i)
      continue
    }
    grove.add(
      rocks[i % 3],
      understory,
      p.x,
      p.z,
      p.rx,
      p.h,
      p.rz,
      0,
      height(p.x, p.z) - Math.min(0.055, p.h * 0.09),
    )
  }
  const small = boulder(0.5, 8, 4),
    grass = plant(12),
    fern = plant(41, true)
  const flowers = ['#fff9ee', '#ff994e', '#ffdd37'].map((c) => bloom(C(c)))
  const grassSize = sizeBag(seed(601)),
    fernSize = sizeBag(seed(602))
  const flowerSize = sizeBag(seed(603)),
    pebbleSize = sizeBag(seed(604))
  for (let i = 0; i < 6100; i++) {
    const x = spawn.x + rand() * 28 - 14,
      z = spawn.z + rand() * 26 - 13,
      d = trail(x, z)
    if (
      d < -0.18 ||
      dry(x, z) < 0.4 ||
      (abs(x - house.x) < 2.9 * landmarkScale && abs(z - house.z) < 2.4 * landmarkScale) ||
      crossing(x, z)
    )
      continue
    const light = sin(4 * x + z * 3) + cos(5 * z - 2.3 * x)
    if (light < -0.52) continue
    if (i % 20 === 0) grove.add(fern, foliage, x, z, 0.78 * fernSize())
    else {
      const s = 0.3 * grassSize()
      grove.add(grass, foliage, x, z, s, s, s, x + z)
    }
    if (i % 42 === 0) {
      const color = flowers[Math.floor(rand() * 3)]
      for (let j = 0; j < 9; j++) {
        const size = 0.105 * flowerSize()
        grove.add(color, foliage, x + rand() - 0.5, z + rand() - 0.5, size, size, size, rand() * tau)
      }
    }
  }
  for (let i = 0; i < 2100; i++) {
    const x = spawn.x + rand() * 32 - 16,
      z = spawn.z + rand() * 32 - 16
    const shore = abs(bank(x, z)) < 0.32
    if (!shore && abs(trail(x, z)) > 0.43) continue
    const s = 0.135 * pebbleSize() * (shore ? 1.55 : 1)
    grove.add(small, understory, x, z, s, s * 0.46, s * 0.72, rand() * tau)
  }
  // Scatter undergrowth in spatial batches. Spare the paths, snow fields,
  // and fixed stone platforms.
  const accents = [bloom(C('#f73872')), bloom(C('#eaf3ff')), bloom(C('#ffda3c'))]
  mushrooms(grove, mat)
  // Only keep instanced batches for nearby cells. All the light ground cover
  // is seeded per chunk so that a return trip restores the exact same grove.
  function groundCover(cx: number, cz: number) {
    const id = chunkId(cx, cz)
    const grove = new Grove(id),
      rand = seed(Math.imul(id + 472, 0x9e3779b1))
    const grassSize = sizeBag(rand),
      fernSize = sizeBag(rand),
      flowerSize = sizeBag(rand),
      pebbleSize = sizeBag(rand)
    for (let i = 0; i < 965; i++) {
      const x = (cx + rand()) * chunkSide,
        z = (cz + rand()) * chunkSide
      if (
        (abs(x - spawn.x) < 14 && abs(z - spawn.z) < 13) ||
        coast(x, z) < 2.4 ||
        bank(x, z) < 0.24 ||
        lake(x, z) < 1.22 ||
        plaza(x, z) < 4.5
      )
        continue
      const d = trail(x, z),
        biome = zone(x, z)
      if (d < -0.34 || sin(x * 3 + z) + cos(z * 2 - x) < -0.55) continue
      if (relief(x, z) > 0) continue
      if (biome === 8) {
        if (i % 4 === 0) {
          const s = 0.084 + 0.19 * pebbleSize()
          grove.add(coal, understory, x, z, s, 0.63 * s, 0.69 * s, z, height(x, z), 16)
        }
        continue
      }
      if (abs(d) < 0.27 || biome === 0 || biome === 2) {
        if (i % 5 === 0) {
          const k = pebbleSize()
          grove.add(small, understory, x, z, 0.18 * k, 0.1 * k, 0.11 * k, x, height(x, z), 16)
        }
        if (biome !== 2 || i % 7) continue
      }
      if (i % 22 === 0) {
        const k = fernSize()
        grove.add(fern, foliage, x, z, 0.72 * k, 0.56 * k, 0.61 * k, x, height(x, z), 16)
      } else {
        const size = 0.3 * grassSize()
        grove.add(grass, foliage, x, z, size, size, size, z, height(x, z), 16)
      }
      if (i % (biome === 5 || biome === 3 ? 14 : 41) === 0) {
        const bloom = accents[biome === 3 ? 0 : biome === 5 ? 2 : 1]
        for (let j = 0; j < 6; j++) {
          const w = 0.105 * flowerSize(),
            u = x + rand() - 0.5,
            v = z + rand() - 0.5
          grove.add(bloom, foliage, u, v, w, w, w, x, height(u, v), 16)
        }
      }
    }
    return grove
  }
  const active = new Map<number, T.Group>()
  function update(p: { x: number; z: number }, halfX: number, halfZ: number) {
    const keep = new Set<number>()
    for (
      let i = Math.floor((p.x - halfX - 7) / chunkSide);
      i <= Math.floor((p.x + halfX + 7) / chunkSide);
      i++
    ) {
      for (
        let j = Math.floor((p.z - halfZ - 8) / chunkSide);
        j <= Math.floor((p.z + halfZ + 8) / chunkSide);
        j++
      ) {
        const id = chunkId(i, j)
        keep.add(id)
        if (active.has(id)) continue
        const group = new T.Group()
        grove.place(group, id)
        groundCover(i, j).place(group, id)
        active.set(id, group)
        scene.add(group)
      }
    }
    for (const [id, group] of active)
      if (!keep.has(id)) {
        for (const mesh of group.children) (mesh as T.InstancedMesh).dispose()
        scene.remove(group)
        active.delete(id)
      }
  }
  return { breeze, update }
}
