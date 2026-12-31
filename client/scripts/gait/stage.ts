import {
  Color,
  GridHelper,
  Mesh,
  CircleGeometry,
  MeshBasicMaterial,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { character } from '../../src/goku/motion'
import { bones, replay, type Frame } from './sample'

const sides = ['#5be6db', '#ffa16c']
const ink = '#12222f'
const ground = 0.19
type XY = [number, number]

function line(ctx: CanvasRenderingContext2D, points: XY[], color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
}
function dot(ctx: CanvasRenderingContext2D, [x, y]: XY, r: number, color: string) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

export function stage(model: HTMLCanvasElement, overlay: HTMLCanvasElement) {
  const root = character(),
    nodes = bones(root)
  const renderer = new WebGLRenderer({ canvas: model, antialias: true, alpha: true })
  const scene = new Scene(),
    camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 48)
  const grid = new GridHelper(40, 80, 0xc0bfaf, 0xc0bfaf)
  grid.material.transparent = true
  grid.material.opacity = 0.52
  grid.position.y = ground
  scene.add(root, grid)
  const shadows = [0, 1].map(() => {
    const shadow = new Mesh(
      new CircleGeometry(1, 36),
      new MeshBasicMaterial({ color: new Color(0x57422d), transparent: true, opacity: 0.2 }),
    )
    shadow.rotation.x = -Math.PI / 2
    scene.add(shadow)
    return shadow
  })
  const ctx = overlay.getContext('2d')!
  const views = [
    new Vector3(3.1, 3, 7),
    new Vector3(0, 1, 8),
    new Vector3(8, 1, 0),
    new Vector3(0, 8, 0.001),
  ]
  return (frame: Frame, view: number, skeleton: boolean) => {
    const w = model.clientWidth,
      h = model.clientHeight
    const ratio = Math.min(devicePixelRatio, 2)
    if (w === 0 || h === 0) return
    if (model.width !== Math.floor(w * ratio) || model.height !== Math.floor(h * ratio)) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      overlay.width = model.width
      overlay.height = model.height
    }
    const half = Math.max(view === 3 ? 1.45 : 1.78, (1.32 * h) / w)
    camera.left = -(camera.right = (half * w) / h)
    camera.bottom = -(camera.top = half)
    camera.updateProjectionMatrix()
    replay(nodes, frame.pose)
    const center = root.position.clone()
    center.y += 1.31
    camera.position.copy(center).add(views[view])
    camera.lookAt(center)
    shadows.forEach((s, i) => {
      const a = frame.toes[i],
        b = frame.heels[i]
      s.position.lerpVectors(a, b, 0.5)
      s.material.opacity = 0.23 * Math.exp(-6 * Math.max(0, s.position.y - ground))
      s.position.y = ground + 0.002
      s.scale.set(0.155, 0.265, 1)
      s.rotation.order = 'YXZ'
      s.rotation.y = Math.atan2(a.x - b.x, a.z - b.z)
    })
    renderer.render(scene, camera)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (!skeleton) return
    const project = (v: Vector3): XY => {
      const p = v.clone().project(camera)
      return [(p.x + 1) * w * 0.5, (1 - p.y) * h * 0.5]
    }
    ctx.lineCap = ctx.lineJoin = 'round'
    const p = frame.points
    const spine = p[2].clone().lerp(p[3], 0.5)
    const bone = (path: Vector3[], color: string) => {
      const pts = path.map(project)
      line(ctx, pts, ink, 5)
      line(ctx, pts, color, 2.7)
      for (const v of pts) {
        dot(ctx, v, 4.5, ink)
        dot(ctx, v, 2.8, color)
      }
    }
    bone([p[1], spine, p[0]], '#fff8db')
    sides.forEach((color, i) => {
      bone([spine, p[i + 2], p[i + 4], frame.wrists[i]], color)
      bone([p[0], p[i + 6], p[i + 8], p[i + 10], frame.toes[i]], color)
    })
  }
}

// Keep the map orientation fixed. Past footprints use this frame's origin
// so a planted toe remains fixed as the character moves.
export function path(canvas: HTMLCanvasElement, frames: Frame[], i: number) {
  const ctx = canvas.getContext('2d')!
  const f = frames[i],
    past = frames.slice(Math.max(0, i - 12), i + 1)
  const origin = f.points[0]
  const scale = 54 / f.leg
  const map = (v: Vector3): XY => [85 + (v.x - origin.x) * scale, 77 + (v.z - origin.z) * scale]
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  ctx.clearRect(0, 0, 170, 154)
  ctx.lineJoin = ctx.lineCap = 'round'
  for (let j = -3; j <= 3; j++) {
    const x = 85 + 27 * j,
      y = 77 + 27 * j
    line(
      ctx,
      [
        [x, 0],
        [x, 154],
      ],
      '#21343d',
      1,
    )
    line(
      ctx,
      [
        [0, y],
        [170, y],
      ],
      '#21343d',
      1,
    )
  }
  ctx.save()
  ctx.translate(85, 77)
  ctx.rotate(-f.pelvis)
  line(
    ctx,
    [
      [-4, -10],
      [0, -18],
      [4, -10],
    ],
    '#fff1cd',
    2,
  )
  line(
    ctx,
    [
      [0, 0],
      [0, -17],
    ],
    '#fff1cd',
    2,
  )
  dot(ctx, [0, 0], 3, '#fff1cd')
  ctx.restore()
  sides.forEach((color, j) => {
    const trace = past.map((a) => map(a.toes[j]))
    const end = trace[trace.length - 1]
    ctx.globalAlpha = 0.5
    line(ctx, trace.slice(0, -1), color, 2)
    line(ctx, [map(f.heels[j]), end], color, 8)
    ctx.globalAlpha = 1
    if (i) {
      const prev = trace[trace.length - 2]
      ctx.setLineDash([3, 3])
      line(ctx, [prev, end], color, 2)
      ctx.setLineDash([])
      dot(ctx, prev, 4, color)
      dot(ctx, prev, 2, ink)
    }
    dot(ctx, end, 4.5, color)
  })
}
