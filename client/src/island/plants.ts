import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Batch, tau, type XYZ } from './batch'
import { floor } from './map'
import { supplies, type Plant, type SupplyKind } from './supplies'
import type { Expedition } from './exploration'
import type { ScenePick } from './picking'
import type { Walker } from './walker'

type Resource = (typeof supplies)[SupplyKind]['resource']
const size = (kind: SupplyKind) => (kind === 'largeMarigold' || kind === 'largeBluegrass' ? 1.32 : 1)
const colors = { spirit: '#ffdc28', ki: '#31dfff', hp: '#ff3651' }

// The field guide and all three maps use the same silhouettes, even at icon size.
const symbols: Record<Resource, [string, string][]> = {
  spirit: [
    [
      '#ffdc28',
      'M12 8 C10 0 22 0 20 8 C27 1 33 12 25 14 C34 17 28 27 21 22 C23 31 10 31 12 22 C5 28 -2 17 7 14 C-1 11 5 1 12 8Z',
    ],
    ['#ed7910', 'M21 14a5 5 0 1 1-10 0a5 5 0 1 1 10 0Z'],
  ],
  ki: [
    ['#26ccff', 'M16 30Q2 25 2 8Q8 9 12 16Q10 9 16 1Q22 9 20 16Q24 9 30 8Q29 25 16 30Z'],
    ['#bdffff', 'M16 8Q12 18 16 26Q20 18 16 8Z'],
  ],
  hp: [
    ['#a1ec56', 'M16 14Q4 13 5 3Q12 2 16 8Q20 0 29 3Q27 13 16 14Z'],
    ['#ff3651', 'M16 13C24 6 34 20 21 28Q16 31 11 28C-2 20 8 6 16 13Z'],
    ['#fff1d9', 'M14 16h4v3h3v4h-3v3h-4v-3h-3v-4h3Z'],
  ],
}
export function plantIcon(resource: Resource) {
  return (
    '<svg viewBox="0 0 32 32" aria-hidden="true">' +
    symbols[resource]
      .map(([color, d]) => '<path stroke="none" fill="' + color + '" d="' + d + '"/>')
      .join('') +
    '</svg>'
  )
}

const paths = new Map<string, Path2D>()
export function drawPlant(ctx: CanvasRenderingContext2D, kind: SupplyKind, x: number, y: number, r: number) {
  const k = (r * size(kind)) / 15
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.translate(-16, -16)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 4
  ctx.strokeStyle = '#182f27'
  const resource = supplies[kind].resource
  const layers = symbols[resource]
  for (const [i, [color, d]] of layers.entries()) {
    if (!paths.has(d)) paths.set(d, new Path2D(d))
    const path = paths.get(d)!
    if (i === 0 || (resource === 'hp' && i === 1)) ctx.stroke(path)
    ctx.fillStyle = color
    ctx.fill(path)
  }
  ctx.restore()
}

// A folded, tapered leaf with a raised midrib. The origin is its root.
function leaf(length: number, width: number, bend: number) {
  const g = new T.SphereGeometry(1, 10, 9)
  const v = g.attributes.position
  for (let i = 0; i < v.count; i++) {
    const t = (v.getY(i) + 1) / 2
    const x = v.getX(i)
    v.setXYZ(
      i,
      x * width * (1.15 - 0.7 * t),
      length * t,
      bend * t * t + width * (0.23 * v.getZ(i) - 0.4 * Math.abs(x)),
    )
  }
  g.computeVertexNormals()
  return g
}
const { sin, cos } = Math
function model(resource: Resource) {
  const batch = new Batch()
  const heads: T.BufferGeometry[] = []
  function foliage(n: number, y: number, r: number) {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4
      batch.add(
        leaf(r * (0.83 + 0.14 * sin(a)), r * 0.28, r * 0.37),
        ['#21814a', '#76c539', '#3dae53'][i % 3],
        0,
        y,
        0,
        new T.Euler(0.38 + 0.32 * cos(a * 3), a, 0, 'YXZ'),
      )
    }
  }
  foliage(10, -0.04, 0.7)
  if (resource === 'spirit') {
    // Two staggered whorls of petals on a tilted flower head.
    function flower(x: number, y: number, z: number, k: number) {
      batch.rod([0, 0.03, 0], [x, y, z], 0.048, 0.028, '#398541')
      const head = new Batch()
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 10; i++) {
          const a = ((i + j * 0.5) * tau) / 10
          const d = j ? 0.217 : 0.3
          const petal = new T.SphereGeometry(1, 10, 7).scale(0.122, 0.06, j ? 0.154 : 0.203)
          head.add(
            petal,
            j ? '#ffad0b' : i % 2 ? '#ffda0e' : '#fff33d',
            d * sin(a),
            j * 0.06,
            d * cos(a),
            new T.Euler(-0.19 - 0.21 * j, a, 0, 'YXZ'),
          )
        }
      head.oval(0, 0.11, 0, 0.177, 0.097, 0.177, '#b94c08')
      for (let i = 0; i < 9; i++)
        head.oval(0.13 * sin((i * tau) / 9), 0.17, 0.13 * cos((i * tau) / 9), 0.034, 0.038, 0.034, '#ffda43')
      heads.push(head.finish().scale(k, k, k).rotateZ(-0.19).rotateX(0.69).translate(x, y, z))
    }
    flower(0.035, 1.04, -0.04, 1)
    flower(-0.38, 0.62, 0.21, 0.52)
  } else if (resource === 'ki') {
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4,
        inner = i < 6
      const blade = leaf((inner ? 1.27 : 0.88) + 0.12 * sin(a), 0.171, inner ? 0.15 : 0.33)
      batch.add(
        blade,
        ['#39eaff', '#1479f5', '#00b6ff'][i % 3],
        0,
        0.03,
        0,
        new T.Euler(inner ? 0.16 : 0.48, a, 0, 'YXZ'),
      )
    }
  } else {
    foliage(7, 0.45, 0.69)
    for (const [x, y, z] of [
      [-0.32, 0.67, 0.16],
      [0.32, 0.74, 0.115],
      [0.04, 1.05, -0.11],
    ] as XYZ[]) {
      batch.rod([0, 0.04, 0], [x, y, z], 0.065, 0.04, '#705125')
      batch.oval(x, y, z, 0.259, 0.265, 0.258, '#f7133c')
      batch.oval(x - 0.095, y + 0.153, z + 0.17, 0.056, 0.046, 0.052, '#fff1c6')
      for (let i = 0; i < 5; i++)
        batch.add(
          leaf(0.19, 0.076, 0.03),
          '#9aca27',
          x,
          y + 0.235,
          z,
          new T.Euler(1.65, (i * tau) / 5, 0, 'YXZ'),
        )
    }
  }
  const base = batch.finish()
  return heads.length ? mergeGeometries([base, ...heads]) : base
}

export function islandPlants(scene: T.Scene, samples: Plant[]) {
  const geometry = { spirit: model('spirit'), ki: model('ki'), hp: model('hp') }
  const material = new T.MeshPhongMaterial({ vertexColors: true, shininess: 15, specular: 0x292017 })
  const items = samples.map(({ kind }) => {
    const mesh = new T.Mesh(geometry[supplies[kind].resource], material)
    mesh.visible = false
    mesh.castShadow = true
    scene.add(mesh)
    return mesh
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.72, 0.78, 40).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }),
  )
  ring.renderOrder = 6
  scene.add(ring)
  function update(time: number, run?: Expedition, palms?: Walker['palms']) {
    ring.visible = false
    for (const [i, mesh] of items.entries()) {
      const plant = run?.plants[i]
      mesh.visible = !run || (!!plant?.seen?.live && plant.state === 'ground')
      if (!mesh.visible) continue
      const { x, z, kind } = plant ?? samples[i]
      const base = floor(x, z)
      const k = size(kind)
      mesh.position.set(x, base, z)
      mesh.rotation.set(0, 0.38 * sin(i * 3.53), 0.052 * sin(time * 2.2 + i))
      mesh.scale.setScalar(k)
      if (run && plant && run.pickupTarget === plant) {
        ring.visible = true
        ring.position.set(x, base + 0.14, z)
        ring.material.color.set(colors[supplies[kind].resource])
        ring.scale.setScalar(k * (1 + 0.08 * sin(time * 4)))
        if (run.pickup && palms) {
          const grasp =
            palms.weight * T.MathUtils.smoothstep(run.pickup.seconds / supplies[kind].seconds, 0.17, 0.46)
          mesh.scale.setScalar(k * (1 - grasp) + 0.46 * grasp)
          mesh.position.lerp(palms.center, grasp)
          mesh.position.y -= 0.29 * grasp
        }
      }
    }
  }
  const center = new T.Vector3()
  function pick(picker: ScenePick) {
    for (const [index, mesh] of items.entries()) {
      if (!mesh.visible) continue
      center.copy(mesh.position)
      center.y += 0.65 * mesh.scale.x
      picker.consider({ kind: 'supply', index }, mesh, center, 0.69 * mesh.scale.x)
    }
  }
  return { update, pick }
}
