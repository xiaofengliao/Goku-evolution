import './bestiary.css'
import type { ScenePick } from './picking'
import * as T from 'three'
import { creature, species } from './creatures'
import { floor, type Point } from './map'
import type { Expedition } from './exploration'
import {
  activities,
  profiles,
  idleYaw,
  distance,
  shownHp,
  lootText,
  type Monster,
  type Spawn,
} from './encounters'

// Only nearby actors need animated rigs. Geometry is shared by species,
// but each active monster keeps its own pose until it leaves the view.
export function inhabitants(scene: T.Scene, samples: Spawn[], onOpen: () => void) {
  type Actor = ReturnType<typeof creature>
  const active = new Map<number, Actor>()
  const idle = species.map(() => [] as Actor[])
  for (const id of new Set(samples.map((m) => m.id))) idle[id].push(creature(id))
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
    byId('beastIndex').textContent = '岛屿图鉴  /  ' + String(slot + 1).padStart(2, '0') + '　·　' + info.role
    const profile = profiles[slot]
    byId('beastText').textContent =
      info.text +
      (profile
        ? (profile.alert ? ' 警戒 ' + profile.alert + ' 屏' : ' 始终清醒') +
          ' · 体力 ' +
          profile.hp +
          ' · ' +
          lootText(profile)
        : '')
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
  let inspecting = false
  function show(id: number, m?: Monster, detail = false) {
    inspecting = detail
    byId('bookLeft').hidden = byId('bookRight').hidden = detail
    onOpen()
    select(id)
    if (detail) {
      byId('beastIndex').textContent = '怪物详情 · ' + species[id].role
      if (m)
        byId('beastText').textContent =
          activities[m.activity] +
          ' · 体力 ' +
          shownHp(m.hp) +
          ' / ' +
          m.maxHp +
          ' · ' +
          lootText(m.profile) +
          '。' +
          species[id].text +
          (m.profile.alert ? ' 警戒 ' + m.profile.alert + ' 屏。' : '')
    }
    dialog.showModal()
    renderer ??= new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  }
  byId('bookExit').onclick = () => dialog.close()
  byId('bookLeft').onclick = () => select(slot - 1)
  byId('bookRight').onclick = () => select(slot + 1)
  dialog.onkeydown = (e) => {
    if (e.code === 'KeyY' && inspecting && !e.repeat) {
      e.stopPropagation()
      dialog.close()
    }
    if (!inspecting && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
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
    details: (i: number, m?: Monster) => show(samples[i].id, m, true),
    pick(pick: ScenePick, run?: Expedition) {
      for (const [index, { root, lift }] of active) {
        const m = run?.monsters[index]
        if (m && (!m.seen?.live || !m.hp)) continue
        const height = species[samples[index].id].height * (m?.activity === 'sleep' ? 0.72 : 1)
        const center = root.position.clone()
        // Follow the actual bob, hop or flight of the rendered body.
        center.y += height * 0.5 + lift
        pick.consider(
          { kind: 'monster', index },
          root,
          center,
          height * 0.42,
          m?.moving ? m.profile.speed : 0,
        )
      }
    },
    position: (i: number) => active.get(i)?.root.position,
    animate(t: number, p: Point, run?: Expedition) {
      let changed = false
      for (const [i, home] of samples.entries()) {
        const m = run?.monsters[i]
        const { x, z, id } = m ?? home
        const visible = (!m || m.seen?.live) && Math.abs(p.x - x) < 21 && Math.abs(p.z - z) < 42
        let actor = active.get(i)
        if (!visible) {
          if (actor) {
            scene.remove(actor.root)
            active.delete(i)
            idle[id].push(actor)
            changed = true
          }
          continue
        }
        if (!actor) {
          actor = idle[id].pop() ?? creature(id)
          active.set(i, actor)
          scene.add(actor.root)
          changed = true
        }
        const fighting = !!m && m === run?.fighting
        if (m?.moving || m?.activity === 'charge' || m?.activity === 'attack' || fighting) changed = true
        const offset = actor.animate(fighting ? t : t + i * 1.7, m, fighting, fighting ? distance(p, m) : 0)
        actor.root.rotation.y = m?.yaw ?? idleYaw(i)
        const position = actor.root.position.set(x, 0, z)
        if (offset) actor.root.translateZ(offset)
        position.y = floor(position.x, position.z) + (m?.lift ?? 0)
      }
      return changed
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
