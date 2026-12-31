import './bestiary.css'
import * as T from 'three'
import { creature, species } from './creatures'
import { floor, sites, type Point } from './map'

export const encounters: [number, number, number, number][] = [
  // Species, map position, heading. Keep the crossing and doorstep clear.
  [0, 7, 2.8, -0.53],
  [1, -5.5, 1.22, 0.6],
  [2, -10, -11, 0.45],
  [3, 1.37, 6.74, 0.4],
  [4, 7, 12, -0.46],
]

for (const [i, site] of sites.entries()) {
  if (i === 7) continue
  encounters.push([[4, 3, 2, 1, 2, 0, 3, 0, 4][i], site.x + 3, site.z + 0.7, -0.47])
}

export function inhabitants(scene: T.Scene, onOpen: () => void) {
  const cast = encounters.map(([id, x, z, yaw]) => {
    const actor = creature(id)
    actor.root.position.set(x, floor(x, z), z)
    actor.root.rotation.y = yaw
    scene.add(actor.root)
    return { ...actor, id }
  })
  const dialog = document.getElementById('bestiary') as HTMLDialogElement
  const canvas = document.getElementById('portrait') as HTMLCanvasElement
  const study = new T.Scene()
  const key = new T.DirectionalLight(0xfff4da, 2.12)
  key.position.set(-4, 6, 5)
  study.add(key, new T.HemisphereLight(0xfffaff, 0xc5bdfe, 1.67))
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.01, 25)
  let renderer: T.WebGLRenderer | undefined
  let slot = 0,
    yaw = 0,
    tilt = 0
  let model: ReturnType<typeof creature> | undefined
  const center = new T.Vector3()
  let radius = 1
  const byId = (id: string) => document.getElementById(id)!
  function select(id: number) {
    slot = (id + species.length) % species.length
    if (model) study.remove(model.root)
    model = creature(slot)
    study.add(model.root)
    const info = species[slot]
    byId('beastName').textContent = info.name
    byId('beastIndex').textContent = '岛屿图鉴  /  0' + (slot + 1) + '　·　' + info.role
    byId('beastText').textContent = info.text
    canvas.setAttribute('aria-label', info.name + '三维模型，拖动旋转')
    model.animate(0)
    const box = new T.Box3().setFromObject(model.root, true)
    box.getCenter(center)
    center.x = center.z = 0
    const size = box.getSize(new T.Vector3())
    radius = Math.max(size.x, size.z, info.height) * 0.56
    yaw = -0.39
    tilt = 0.235
  }
  function show(id: number) {
    onOpen()
    select(id)
    dialog.showModal()
    renderer ??= new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  }
  byId('openBook').onclick = () => show(slot)
  byId('bookExit').onclick = () => dialog.close()
  byId('bookLeft').onclick = () => select(slot - 1)
  byId('bookRight').onclick = () => select(slot + 1)
  dialog.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      select(slot + (e.key === 'ArrowLeft' ? -1 : 1))
    }
  }
  let last: T.Vector2 | undefined
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    last = new T.Vector2(e.clientX, e.clientY)
  }
  canvas.onpointermove = (e) => {
    if (!last) return
    yaw += (e.clientX - last.x) * 0.014
    tilt = T.MathUtils.clamp(tilt + (e.clientY - last.y) * 0.009, -0.2, 1.25)
    last.set(e.clientX, e.clientY)
  }
  canvas.onlostpointercapture = () => {
    last = undefined
  }
  return {
    dialog,
    open: () => show(slot),
    pick(ray: T.Raycaster, groundDistance: number) {
      for (const actor of cast) {
        if (!actor.root.visible) continue
        const hit = ray.intersectObject(actor.root, true)[0]
        if (hit && hit.distance < groundDistance) {
          show(actor.id)
          return true
        }
      }
      return false
    },
    animate(t: number, p: Point) {
      for (const [i, actor] of cast.entries()) {
        const q = actor.root.position
        actor.root.visible = Math.abs(p.x - q.x) < 28 && Math.abs(p.z - q.z) < 49
        if (actor.root.visible) actor.animate(t + i * 1.7)
      }
    },
    draw(t: number) {
      if (!renderer || !model) return
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      const ratio = renderer.getPixelRatio()
      if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio))
        renderer.setSize(w, h, false)
      model.animate(t)
      model.root.rotation.y = yaw
      const v = Math.max(
        species[slot].height * 0.71,
        (radius * h) / w,
        radius * (0.52 + 0.52 * Math.sin(tilt)),
      )
      camera.top = v
      camera.bottom = -v
      camera.right = (v * w) / h
      camera.left = -camera.right
      camera.position.set(0, center.y + Math.sin(tilt) * 7, Math.cos(tilt) * 7)
      camera.lookAt(center)
      camera.updateProjectionMatrix()
      renderer.render(study, camera)
    },
  }
}
