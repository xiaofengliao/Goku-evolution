import { drawPlant } from './plants'
import * as T from 'three'
import { floor, midX, midZ, trees } from './map'
import { senseRadius as radius, inRange, senseRange } from './placements'
import { focusHeight } from './view'
import { cost, type Expedition, type Pulse } from './exploration'
import { orbImages } from '../relics'

const smooth = T.MathUtils.smoothstep
const tau = 2 * Math.PI

// The overhead camera sees dozens of terrain tiles at once. Use the island's
// public terrain colours on a coarse relief mesh instead of baking distant
// high-resolution tiles just for this brief shot.
export function islandRelief(base: HTMLCanvasElement, scale: number) {
  const width = base.width / scale,
    height = base.height / scale
  const geo = new T.PlaneGeometry(width, height, width / 2, height / 2).rotateX(-Math.PI / 2)
  geo.translate(midX, 0, midZ)
  const points = geo.attributes.position
  for (let i = 0; i < points.count; i++) points.setY(i, Math.max(0, floor(points.getX(i), points.getZ(i))))
  geo.computeVertexNormals()
  const texture = new T.CanvasTexture(base)
  texture.colorSpace = T.SRGBColorSpace
  return new T.Mesh(geo, new T.MeshLambertMaterial({ map: texture }))
}
function distantGround(surface: ReturnType<typeof islandRelief>) {
  const distant = new T.Scene()
  distant.background = new T.Color(0x185678)
  const sun = new T.DirectionalLight(0xfff2c5, 1.65)
  sun.position.set(-7, 12, 5)
  distant.add(surface, sun, new T.HemisphereLight(0xffffff, 0x8793bd, 1.92))
  // At this height a full-resolution forest would submit thousands of draw
  // calls. Keep the silhouette and regional canopy colours in one batch.
  const crowns = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial(),
    trees.length,
  )
  const trunk = new T.Object3D()
  const color = new T.Color()
  for (const [i, t] of trees.entries()) {
    const r = t.size * 1.5
    trunk.position.set(t.x, floor(t.x, t.z) + r * 1.45, t.z)
    trunk.scale.set(r, r * 1.22, r)
    trunk.rotation.y = i * 3.8
    trunk.updateMatrix()
    crowns.setMatrixAt(i, trunk.matrix)
    crowns.setColorAt(
      i,
      color.setHex(
        t.variety === 4
          ? 0xff9ca2
          : t.variety === 10
            ? 0xfabd43
            : t.variety === 11
              ? 0x473b47
              : t.variety === 7
                ? 0x94bcbc
                : 0x63983a,
      ),
    )
  }
  distant.add(crowns)
  return distant
}

export function divineView(
  scene: T.Scene,
  getTerrain: () => ReturnType<typeof islandRelief>,
  onReveal: () => void,
) {
  let relief: ReturnType<typeof distantGround> | undefined
  const layer = document.getElementById('vision') as HTMLDialogElement
  const title = layer.querySelector<HTMLElement>('#visionTitle')!
  const actions = layer.querySelector<HTMLElement>('#visionActions')!
  const confirm = layer.querySelector<HTMLButtonElement>('#visionConfirm')!
  const cancel = layer.querySelector<HTMLButtonElement>('#visionCancel')!
  const done = layer.querySelector<HTMLButtonElement>('#visionDone')!
  const status = done.querySelector('span')!
  confirm.querySelector('span')!.textContent = '消耗 ' + cost + ' 灵力'
  const hud = layer.querySelector('canvas')!
  const ctx = hud.getContext('2d')!
  const icon = new Image()
  icon.src = orbImages[0]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  // The preview owns only a paused run and a camera. A pulse is a committed survey.
  let session: Expedition | undefined
  let pulse: Pulse | undefined,
    age = 0
  let returning = false
  let lift = 0
  let oldZoom = 1
  const point = new T.Vector3()
  function start(run: Expedition, zoom: number) {
    if (session || !run.canSense) return
    relief ??= distantGround(getTerrain())
    session = run
    oldZoom = zoom
    age = 0
    returning = false
    lift = 0
    title.textContent = '神识预览 · 半径 ' + senseRange + ' 屏'
    actions.hidden = false
    done.hidden = true
    layer.showModal()
  }
  function leave() {
    if (!session || returning) return
    returning = true
    actions.hidden = done.hidden = true
  }
  cancel.onclick = done.onclick = leave
  layer.oncancel = (event) => {
    event.preventDefault()
    leave()
  }
  confirm.onclick = () => {
    if (!session || returning || pulse) return
    pulse = session.sense()
    if (!pulse) return leave()
    title.textContent = '神识 · 半径 ' + senseRange + ' 屏'
    actions.hidden = true
    status.textContent = '感知中…'
    done.hidden = false
    done.focus({ preventScroll: true })
    onReveal()
  }
  function draw(camera: T.OrthographicCamera, dt: number, pitch: number) {
    const run = session
    if (!run || !relief) return
    if (pulse) age += dt
    // Hold the survey at full height until the player clicks the view.
    lift = reduced.matches
      ? returning
        ? 0
        : 1
      : T.MathUtils.clamp(lift + (returning ? -dt / 0.75 : dt / 0.9), 0, 1)
    const mix = smooth(lift, 0, 1)
    const w = innerWidth,
      h = innerHeight
    const full = Math.min(w, h) * 0.419
    const target = (full * (camera.top - camera.bottom)) / (h * radius)
    const tilt = T.MathUtils.lerp(pitch, Math.PI / 2 - 0.0001, mix)
    const center = run.position
    const y = focusHeight(center)
    const distance = 90 + mix * 70
    camera.position.set(center.x, y + distance * Math.sin(tilt), center.z + distance * Math.cos(tilt))
    camera.lookAt(center.x, y, center.z)
    camera.zoom = oldZoom * Math.pow(target / oldZoom, mix)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()

    const dpr = Math.min(2, devicePixelRatio)
    if (hud.width !== Math.round(w * dpr) || hud.height !== Math.round(h * dpr)) {
      hud.width = Math.round(w * dpr)
      hud.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    const cy = h / 2 + h * 0.08 * camera.zoom
    ctx.translate(w / 2, cy)
    ctx.globalAlpha = mix
    const vignette = ctx.createRadialGradient(0, 0, 0, 0, 0, full * 1.1)
    vignette.addColorStop(0, '#ffe15b0a')
    vignette.addColorStop(0.82, '#ffd47824')
    vignette.addColorStop(0.91, '#ffcf682e')
    vignette.addColorStop(1, '#041938e3')
    ctx.fillStyle = vignette
    ctx.fillRect(-w, -h, 2 * w, 2 * h)
    function ring(r: number, color: string, thick: number) {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, tau)
      ctx.strokeStyle = color
      ctx.lineWidth = thick
      ctx.stroke()
    }
    ctx.shadowColor = '#412003'
    ctx.shadowBlur = 5
    ring(full, '#ffec93', 2)
    ctx.setLineDash([2, 7])
    ring(full + 6, '#fff2b5', 2)
    ctx.setLineDash([])
    ring(7, 'white', 2)
    ctx.fillStyle = '#11eeff'
    ctx.beginPath()
    ctx.arc(0, 0, 4, 0, tau)
    ctx.fill()
    function project(x: number, z: number) {
      point.set(x, floor(x, z) + 0.6, z).project(camera)
      ctx.save()
      ctx.translate((point.x * w) / 2, (h * (1 - point.y)) / 2 - cy)
    }
    if (pulse) {
      const wave = reduced.matches ? 1 : smooth(age, 0, 1.15)
      if (wave < 1) ring(wave * full, '#ffeb87', 3)
      for (const b of run.plants) {
        if (b.state !== 'ground' || !inRange(center, b, senseRange * wave)) continue
        project(b.x, b.z)
        drawPlant(ctx, b.kind, 0, 0, 4.6)
        ctx.restore()
      }
      for (const m of run.monsters) {
        if (!m.hp || !inRange(center, m, senseRange * wave)) continue
        project(m.x, m.z)
        ctx.fillStyle = m.profile.attack ? '#ff5551' : '#e29aff'
        ctx.beginPath()
        ctx.arc(0, 0, 4, 0, tau)
        ctx.fill()
        ring(4, '#351d37', 1.3)
        ctx.restore()
      }
      for (const b of run.balls) {
        if (!b.seen || b.taken !== undefined || !inRange(center, b, senseRange * wave)) continue
        project(b.x, b.z)
        const carried = b.state === 'carried'
        ctx.shadowColor = carried ? '#fa2814' : '#ffc600'
        ctx.shadowBlur = 10
        ring(14 + (reduced.matches ? 0 : Math.sin(age * 6)), carried ? '#ff6561' : '#fff385', 2)
        if (icon.naturalWidth) ctx.drawImage(icon, -11, -11, 22, 22)
        ctx.restore()
      }
      const result = wave === 1 ? '新发现 ' + pulse.found + ' 颗龙珠　·　点击返回' : '感知中…'
      if (status.textContent !== result) status.textContent = result
    }
    ctx.restore()
    if (returning && lift === 0) {
      pulse = undefined
      session = undefined
      layer.close()
      camera.zoom = oldZoom
    }
    return mix < 0.06 ? scene : relief
  }
  return {
    start,
    draw,
    get active() {
      return !!session
    },
  }
}
