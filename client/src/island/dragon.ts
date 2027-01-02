import * as T from 'three'
import { Batch, tau, type XYZ } from './batch'
import { canvasMap } from '../shapes'
import { starCounts } from '../relics'
import { makeOrb } from '../treasure'
import { wishScene } from './wish'
import { openingCue, scatterAt } from './prologue'

const sea = '#149dab',
  deep = '#163b68',
  teal = '#45dfce',
  ivory = '#fff3d1',
  gold = '#ffbd51',
  bronze = '#cf6333'
const vec = (p: XYZ) => new T.Vector3(...p)
const ease = T.MathUtils.smoothstep

// A pearl-crested sea dragon. All horns, whiskers, fins and belly plates use
// the same local axes, with the muzzle pointing down the negative X axis.
function mane(b: Batch, points: XYZ[], r: number, tip: number, color: string) {
  const curve = new T.CatmullRomCurve3(points.map(vec))
  const steps = 24,
    sides = 9
  const tube = new T.TubeGeometry(curve, steps, 1, sides, false)
  const { position, normal } = tube.attributes
  for (let j = 0; j <= steps; j++) {
    const axis = curve.getPointAt(j / steps)
    const radius = T.MathUtils.lerp(r, tip, j / steps)
    for (let i = j * (sides + 1); i < (j + 1) * (sides + 1); i++) {
      position.setXYZ(
        i,
        axis.x + normal.getX(i) * radius,
        axis.y + normal.getY(i) * radius,
        axis.z + normal.getZ(i) * radius,
      )
    }
  }
  tube.computeVertexNormals()
  b.add(tube, color, 0, 0, 0)
}
function crown(jaw: Batch) {
  const b = new Batch()
  for (const k of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const h = 0.87 - 0.245 * j
      mane(
        b,
        [
          [0.14, h * 0.48, k * 0.36],
          [0.55, h * 0.83, k * 0.61],
          [0.99, h, k * 0.73],
          [1.32 + 0.23 * Math.cos(j), h + 0.33, k * 0.77],
        ],
        0.25,
        0.003,
        j % 2 ? sea : deep,
      )
    }
    const root: XYZ = [0.05, 0.47, k * 0.37]
    mane(
      b,
      [root, [0.48, 0.98, k * 0.55], [1.17, 1.35, k * 0.63], [1.62, 1.77, k * 0.67]],
      0.135,
      0.006,
      gold,
    )
    mane(
      b,
      [
        [0.58, 1.04, k * 0.56],
        [0.71, 1.46, k * 0.6],
        [0.63, 1.81, k * 0.61],
      ],
      0.088,
      0.006,
      gold,
    )
    mane(
      b,
      [
        [0.96, 1.26, k * 0.62],
        [1.55, 1.3, k * 0.66],
        [1.8, 1.51, k * 0.7],
      ],
      0.074,
      0.005,
      gold,
    )
    for (let i = 0; i < 3; i++)
      b.oval(0.15 + 0.085 * i, 0.6 + 0.1 * i, k * (0.416 + 0.03 * i), 0.171 - 0.013 * i, 0.143, 0.17, bronze)
    // Long fin-ears, with gold ridges.
    mane(
      b,
      [
        [0, 0.16, k * 0.44],
        [0.38, 0.48, k * 0.85],
        [0.98, 0.63, k * 1.18],
      ],
      0.19,
      0.004,
      teal,
    )
    mane(
      b,
      [
        [0, 0.18, k * 0.59],
        [0.35, 0.53, k * 0.91],
        [0.95, 0.63, k * 1.18],
      ],
      0.074,
      0.004,
      ivory,
    )
  }
  b.oval(0, 0.05, 0, 0.92, 0.8, 0.719, sea)
  b.oval(-0.13, 0.26, 0, 0.77, 0.61, 0.65, teal)
  jaw.oval(-0.85, -0.51, 0, 0.99, 0.21, 0.51, ivory)
  jaw.oval(-0.79, -0.36, 0, 1.04, 0.19, 0.532, '#572135')
  jaw.oval(-0.96, -0.399, 0, 0.76, 0.1, 0.554, '#d55259')
  b.oval(-0.92, -0.066, 0, 0.993, 0.31, 0.498, ivory)
  b.oval(-0.85, 0.106, 0, 0.813, 0.294, 0.436, teal)
  b.oval(-1.589, 0.098, 0, 0.44, 0.306, 0.544, ivory)
  b.oval(-1.78, 0.21, 0, 0.28, 0.19, 0.427, deep)
  for (const k of [-1, 1]) {
    b.oval(-1.85, 0.24, 0.34 * k, 0.124, 0.076, 0.09, '#14233d')
    // Carved lower jaw, cheek fins and swept white eyebrows.
    mane(
      jaw,
      [
        [-1.66, -0.53, k * 0.34],
        [-0.8, -0.61, k * 0.44],
        [-0.16, -0.37, k * 0.52],
        [0.32, -0.22, k * 0.48],
      ],
      0.077,
      0.137,
      ivory,
    )
    mane(
      b,
      [
        [-0.54, -0.34, 0.48 * k],
        [-0.26, -0.54, 0.6 * k],
        [0.24, -0.72, 0.67 * k],
        [0.77, -0.69, 0.82 * k],
      ],
      0.157,
      0.003,
      ivory,
    )
    mane(
      b,
      [
        [-0.24, -0.25, 0.53 * k],
        [0.11, -0.41, 0.7 * k],
        [0.62, -0.45, 0.89 * k],
        [1.12, -0.22, 0.96 * k],
      ],
      0.21,
      0.003,
      ivory,
    )
    for (let i = 0; i < 5; i++) {
      const x = -1.54 + 0.22 * i
      b.rod(
        [x, -0.195, k * (0.401 + 0.024 * i)],
        [x + 0.064, -0.43 - (i === 0 ? 0.13 : 0), k * (0.451 + 0.025 * i)],
        i === 0 ? 0.106 : 0.073,
        0.004,
        ivory,
      )
    }
    b.oval(-0.528, 0.262, 0.538 * k, 0.356, 0.248, 0.14, deep)
    b.oval(-0.561, 0.285, 0.559 * k, 0.298, 0.184, 0.146, ivory)
    b.oval(-0.646, 0.276, 0.663 * k, 0.1, 0.144, 0.05, gold)
    b.oval(-0.67, 0.268, 0.696 * k, 0.05, 0.112, 0.024, deep)
    b.oval(-0.69, 0.315, 0.719 * k, 0.032, 0.036, 0.012, '#ffffff')
    mane(
      b,
      [
        [-0.89, 0.36, 0.36 * k],
        [-0.61, 0.485, 0.56 * k],
        [-0.133, 0.68, 0.68 * k],
        [0.68, 0.96, 0.84 * k],
      ],
      0.126,
      0.008,
      ivory,
    )
    mane(
      b,
      [
        [-0.76, 0.334, 0.418 * k],
        [-0.37, 0.49, 0.681 * k],
        [0.27, 0.63, 0.763 * k],
      ],
      0.064,
      0.001,
      deep,
    )
    mane(
      b,
      [
        [-1.64, 0.057, 0.48 * k],
        [-2.22, 0.49, 0.91 * k],
        [-2.71, 0.38, 1.11 * k],
        [-3.04, -0.04, 0.98 * k],
        [-3.35, 0.4, 0.74 * k],
      ],
      0.044,
      0.001,
      gold,
    )
    mane(
      jaw,
      [
        [-1.21, -0.629, 0.214 * k],
        [-0.79, -1.07, 0.31 * k],
        [-0.55, -1.23, 0.23 * k],
        [-0.64, -1.62, 0.16 * k],
      ],
      0.126,
      0.003,
      ivory,
    )
  }
  b.oval(-0.604, 0.691, 0, 0.19, 0.187, 0.191, gold)
  b.oval(-0.68, 0.715, 0, 0.141, 0.151, 0.145, '#ff6149')
  return b.finish()
}
function plate() {
  const b = new Batch()
  b.oval(0, 0, 0, 0.42, 0.49, 0.505, sea)
  b.oval(0.04, -0.211, 0, 0.354, 0.341, 0.47, ivory)
  b.oval(0, 0.106, 0, 0.407, 0.41, 0.49, deep)
  b.oval(0.036, 0.112, 0, 0.376, 0.4, 0.497, teal)
  b.rod([-0.09, 0.4, 0], [0.3, 0.808, 0], 0.175, 0.004, deep)
  b.rod([-0.08, 0.454, 0], [0.14, 0.688, 0], 0.081, 0.003, gold)
  for (const k of [-1, 1]) {
    b.oval(0.06, 0.102, 0.481 * k, 0.188, 0.123, 0.04, sea)
    b.oval(0.055, 0.112, 0.52 * k, 0.096, 0.069, 0.019, gold)
  }
  return b.finish()
}
const path = new T.CatmullRomCurve3(
  (
    [
      [-0.48, 0.73, 1.6],
      [0.42, 0.98, 1.12],
      [2.57, 1.37, 0.1],
      [3.59, 0.24, -0.58],
      [2.94, -1.12, -0.72],
      [0.53, -1.18, -0.72],
      [-2.53, 0.18, -1.03],
      [-3.41, -0.53, -0.32],
      [-2.69, -1.89, 0.61],
      [-0.83, -2.35, 1],
      [1.06, -2.2, 1.32],
      [2.36, -2.48, 1.76],
    ] as XYZ[]
  ).map(vec),
)
export function dragonFilm(renderer: T.WebGLRenderer) {
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-5, 5, 3.25, -3.25, 0.1, 50)
  camera.position.z = 14
  const sun = new T.DirectionalLight(0xfff1c4, 2.5)
  sun.position.set(-4, 6, 3)
  scene.add(sun, new T.HemisphereLight(0xffffff, 0xa4a2dd, 1.87))
  const hide = new T.MeshLambertMaterial({ vertexColors: true })
  const lower = new Batch()
  const head = new T.Mesh(crown(lower), hide)
  const jaw = new T.Mesh(lower.finish(), hide)
  head.add(jaw)
  const segment = plate()
  const chain = Array.from({ length: 73 }, (_, i) => {
    const node = i === 0 ? head : new T.Mesh(segment, hide)
    scene.add(node)
    return { node, at: path.getPointAt(i / 72), along: path.getTangentAt(i / 72) }
  })
  const haloMap = canvasMap(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fffff4')
    g.addColorStop(0.17, '#ffe8a3')
    g.addColorStop(0.38, '#ffab338a')
    g.addColorStop(1, '#ff9d2600')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const radiance = new T.SpriteMaterial({ map: haloMap, blending: T.AdditiveBlending, depthWrite: false })
  const balls = starCounts.map((n) => {
    const orb = makeOrb(n)
    const halo = new T.Sprite(radiance)
    halo.scale.setScalar(2.8)
    halo.position.z = -0.55
    orb.add(halo)
    const trail = new T.Mesh(
      new T.ConeGeometry(0.22, 1, 14),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.68,
        color: 0xffe393,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    scene.add(orb, trail)
    return { orb, trail, angle: ((n - 1) * tau) / 7 + 1.14 }
  })
  const count = 1435
  const dust = new T.BufferGeometry()
  const dots = new T.BufferAttribute(new Float32Array(count * 3), 3)
  dust.setAttribute('position', dots)
  const sparks = new T.Points(
    dust,
    new T.PointsMaterial({
      map: haloMap,
      // Orthographic points use pixels, independent of the world scale.
      size: 14,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  sparks.frustumCulled = false
  scene.add(sparks)
  const wish = wishScene(scene, hide, radiance)
  let still = ''
  function frame(t: number, poster = false) {
    const cue = openingCue(t)
    const speaking = !poster && cue.speaker === '神龙'
    const nod = ease(t, 21.3, 22.3) - ease(t, 27.6, 28.45)
    const reply = ease(t, 15.2, 16.2) - ease(t, 20.65, 21.5)
    const gathering = ease(t, 21.5, 23.9) - ease(t, 27, 28.35)
    const appear = ease(t, 0, 1.22)
    const split = t - scatterAt + 2
    const fly = ease(split, 4.1, 5.63)
    const converge = ease(split, 2, 3.84)
    const canvas = renderer.domElement
    const ratio = poster ? 1280 / 832 : canvas.clientWidth / Math.max(1, canvas.clientHeight)
    const width = poster
      ? 1280
      : Math.min(1600, Math.ceil(1080 * ratio), Math.ceil(canvas.clientWidth * devicePixelRatio))
    const height = Math.round(width / ratio)
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false)
    const span = poster ? 6.5 : Math.max(7.6, 9.55 / ratio)
    camera.top = span / 2
    camera.bottom = -span / 2
    camera.right = (span * ratio) / 2
    camera.left = -camera.right
    const push = ease(t, 1.5, 15.1) - ease(t, 15.25, 16.35)
    camera.zoom = poster
      ? 0.99
      : 1.07 - 0.075 * appear + 0.19 * push + 0.42 * reply + 0.07 * converge - 0.14 * gathering
    camera.position.x = poster ? 0 : -0.63 * push - 1.94 * reply
    camera.position.y = poster ? 0 : -span * 0.079 + 0.6 * push - 0.52 * reply + span * 0.079 * converge
    camera.updateProjectionMatrix()
    // The jaw pivots around the cheek. Soften each new phrase and pause for the answer.
    const syllable = 0.5 + 0.31 * Math.sin(t * 22) + 0.19 * Math.cos(t * 11)
    jaw.rotation.z = speaking ? ease(t, cue.at, cue.at + 0.16) * (0.04 + 0.19 * syllable) : 0
    for (const [i, { node, at, along }] of chain.entries()) {
      const u = i / (chain.length - 1)
      const phase = t * 2.9 - u * 9
      node.position.copy(at)
      node.position.y += 0.124 * Math.sin(phase) - 1.7 * (1 - appear)
      node.position.z += 0.31 * Math.cos(phase)
      if (i)
        node.rotation.set(
          0.04,
          Math.asin(-along.z),
          Math.atan2(along.y, along.x) + 0.044 * Math.cos(phase),
          'YZX',
        )
      else
        node.rotation.set(
          0.058 * Math.cos(phase),
          0.41 + 0.19 * Math.sin(t * 1.9),
          0.07 * Math.cos(phase) -
            0.035 +
            0.18 * nod +
            0.29 * gathering +
            0.12 * reply +
            (speaking ? 0.023 * Math.sin(6 * t) : 0),
        )
      const shrink = ease(split, 2.06 + (1 - u) * 0.89, 2.58 + (1 - u) * 0.93)
      node.visible = shrink < 1
      // Keep the plates overlapping along the spine, even at the tapered tip.
      const radius = 1 - 0.84 * ease(u, 0.73, 1)
      node.scale.set(Math.max(0.58, radius), radius, radius).multiplyScalar(1 - shrink)
    }
    wish(t, head, poster)
    for (const [i, { orb, angle, trail }] of balls.entries()) {
      const phase = angle + 0.32 * (split - 4.25)
      const r =
        1.57 + 0.36 * Math.sin(converge * Math.PI) + fly * (Math.hypot(camera.top, camera.right) + 1.4)
      const a = phase + 0.22 * fly
      const visible = ease(split, 2.37 + i * 0.107, 3.13 + i * 0.115)
      orb.visible = !!visible
      orb.scale.setScalar(visible * (0.68 + 0.06 * Math.sin(4 * t + i) - 0.45 * fly))
      orb.position.set(r * Math.cos(a), r * Math.sin(a), 3.75 + 0.38 * Math.sin(a + t))
      trail.visible = fly > 0
      trail.position.copy(orb.position)
      const length = fly * 5.8
      trail.position.x -= (Math.cos(a) * length) / 2
      trail.position.y -= (Math.sin(a) * length) / 2
      trail.position.z -= 0.2
      trail.scale.set(1 - fly, length, 1 - fly)
      trail.rotation.z = a + Math.PI / 2
    }
    sparks.visible = split > 2 && fly < 1
    if (sparks.visible) {
      for (let i = 0; i < count; i++) {
        const j = i % chain.length
        const seed = i * 2.39996
        const from = chain[j].node.position,
          to = balls[i % 7].orb.position
        const f = ease(split, 2.07 + (1 - j / 72) * 0.93 + (0.38 * (i % 17)) / 17, 3.8 + (i % 19) * 0.027)
        const spread = (0.38 + Math.sin(f * Math.PI) * 1.32) * (1 - fly)
        dots.setXYZ(
          i,
          from.x + (to.x - from.x) * f + Math.cos(seed + t * 3) * spread,
          from.y + (to.y - from.y) * f + Math.sin(seed + t * 3) * Math.cos(seed * 0.75) * spread,
          from.z + (to.z - from.z) * f + Math.sin(seed) * spread,
        )
      }
      dots.needsUpdate = true
      sparks.material.opacity = ease(split, 2, 2.72) * (1 - 0.65 * ease(split, 3.24, 3.94))
    }
    renderer.render(scene, camera)
  }
  return {
    frame,
    still() {
      if (!still) {
        frame(1.76, true)
        still = renderer.domElement.toDataURL()
      }
      return still
    },
  }
}
