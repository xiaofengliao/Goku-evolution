import * as T from 'three'
import { distance, activities, damagePerSecond, guardRadius, type Monster } from './encounters'
import { species } from './creatures'
import { screen, type Expedition } from './exploration'
import { floor, type Point } from './map'
import { wildlife } from './plan'

// Project each arc on the real terrain once. Sleeping boundaries and the
// guards' road seals are fixed in world space, independent of camera pitch.
function boundary(center: Point, rx: number, rz: number, seal: boolean) {
  const vertices: number[] = []
  const segments = seal ? 72 : 192
  const point = (i: number, w: number) => {
    const a = (Math.PI * 2 * i) / segments
    const x = center.x + (rx + w) * Math.sin(a),
      z = center.z + (rz + w) * Math.cos(a)
    return [x, floor(x, z) + 0.08, z]
  }
  const width = seal ? 0.085 : 0.055
  for (let i = 0; i < segments; i += seal ? 1 : 2) {
    const a = point(i, -width),
      b = point(i, width),
      c = point(i + 1, width),
      d = point(i + 1, -width)
    vertices.push(...a, ...b, ...c, ...a, ...c, ...d)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  return new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: seal ? 0xff573d : 0xffdc73,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
    }),
  )
}
export function encounterDisplay(scene: T.Scene, act: () => void) {
  const signs = document.getElementById('signs')!
  const passage = document.getElementById('passage')!
  const button = document.getElementById('interact')!
  const title = button.querySelector('strong')!,
    detail = button.querySelector('small')!
  button.onclick = act
  const tags = wildlife.map(() => {
    const label = document.createElement('span')
    signs.append(label)
    return label
  })
  const rings = new Map<number, ReturnType<typeof boundary>>()
  let current: Expedition | undefined
  const project = new T.Vector3()
  const beam = new T.Group()
  const spark = new T.Mesh(new T.IcosahedronGeometry(0.17, 1), new T.MeshBasicMaterial({ color: 0xf4ffff }))
  const halo = new T.Mesh(
    new T.IcosahedronGeometry(0.26, 1),
    new T.MeshBasicMaterial({ color: 0x45dfff, transparent: true, opacity: 0.58, depthWrite: false }),
  )
  spark.add(halo)
  const impact = new T.Mesh(
    new T.RingGeometry(0.88, 1, 24),
    new T.MeshBasicMaterial({ color: 0x9dffff, transparent: true, side: T.DoubleSide, depthWrite: false }),
  )
  beam.add(spark, impact)
  scene.add(beam)
  const a = new T.Vector3(),
    b = new T.Vector3()
  return (camera: T.Camera, time: number, run?: Expedition, warning?: Monster) => {
    if (current !== run) {
      // The next hunt reuses the actors but not their terrain-projected boundaries.
      for (const ring of rings.values()) {
        scene.remove(ring)
        ring.geometry.dispose()
        ring.material.dispose()
      }
      rings.clear()
      current = run
    }
    const fighting = run?.fighting
    const target = run?.channeling ? undefined : (warning ?? fighting ?? run?.nearby())
    const hidden = signs.parentElement!.classList.contains('hidden')
    const guard = run?.monsters.find(
      (m) => m.post && m.seen?.live && m.activity !== 'sleep' && distance(m.post.gate, run.position) < 9,
    )
    passage.hidden = !guard || guard === fighting || hidden
    if (guard && !passage.hidden) {
      const msg = guard.opening
        ? '正在放行 · 剩 ' + Math.ceil(guard.opening) + ' 秒'
        : '铁拳犀封路 · ' + Math.ceil(guard.untilOpening) + ' 秒后放行'
      if (passage.textContent !== msg) passage.textContent = msg
      passage.classList.toggle('open', !!guard.opening)
    }
    button.hidden = !target || hidden
    if (target) {
      const name = species[target.id].name
      const seconds = (Math.ceil((target.hp / damagePerSecond) * 10) / 10).toFixed(1)
      const command = warning ? '继续前进' : fighting ? '停止交战' : target.carrying ? '夺回龙珠' : '交战'
      const action = command + ' · ' + name
      if (title.textContent !== action) title.textContent = action
      const caption = warning
        ? target.id === 0
          ? '越线会惊醒它抢珠'
          : '越线会惊醒它封路'
        : fighting
          ? seconds + ' 秒 · 移动可中断'
          : seconds + ' 秒 · 神水 +' + target.profile.water
      if (detail.textContent !== caption) detail.textContent = caption
      button.classList.toggle('warning', !!warning)
      button.classList.toggle('active', !!fighting)
    }
    beam.visible = !!fighting
    if (fighting && run) {
      const p = run.position
      a.set(p.x, floor(p.x, p.z) + 1.16, p.z)
      b.set(
        fighting.x,
        floor(fighting.x, fighting.z) + species[fighting.id].height * 0.55 + (fighting.id === 7 ? 0.63 : 0),
        fighting.z,
      )
      const t = (time * 2) % 1
      spark.position.lerpVectors(a, b, 0.2 + 0.8 * t)
      spark.scale.setScalar(0.72 + 0.4 * t)
      impact.position.copy(b)
      impact.quaternion.copy(camera.quaternion)
      impact.scale.setScalar(0.33 + 1.3 * t)
      impact.material.opacity = Math.max(0, 1 - 2.4 * t)
    }
    for (const ring of rings.values()) ring.visible = false
    for (const [i, tag] of tags.entries()) {
      const m = run?.monsters[i]
      tag.hidden = true
      if (!m?.seen?.live || hidden) continue
      const sleep = m.activity === 'sleep',
        seal = m.sealing
      if (sleep || seal) {
        const key = seal ? i + tags.length : i
        let ring = rings.get(key)
        if (!ring) {
          ring = seal
            ? boundary(m.post!.gate, guardRadius, guardRadius, true)
            : boundary(m.home, screen.x * m.profile.alert, screen.z * m.profile.alert, false)
          scene.add(ring)
          rings.set(key, ring)
        }
        ring.visible = true
      }
      const info = species[m.id]
      project
        .set(
          m.x,
          floor(m.x, m.z) + info.height * (sleep ? 0.8 : 1.04) + (m.id === 7 && !sleep ? 0.7 : 0),
          m.z,
        )
        .project(camera)
      if (Math.abs(project.x) > 1 || Math.abs(project.y) > 1) continue
      tag.hidden = false
      tag.style.left = 50 + project.x * 50 + '%'
      tag.style.top = 50 - project.y * 50 + '%'
      const text =
        m === fighting
          ? '体力 ' + Math.ceil(m.hp) + ' / ' + m.maxHp
          : m.blind
            ? '致盲 ' + Math.ceil(m.blind) + ' 秒'
            : sleep
              ? 'Zz · ' + info.name
              : m.opening
                ? '放行 ' + Math.ceil(m.opening) + ' 秒'
                : info.name + ' · ' + activities[m.activity]
      if (tag.textContent !== text) tag.textContent = text
      tag.className = m.blind
        ? 'blind'
        : sleep
          ? 'sleep'
          : m.carrying
            ? 'carried'
            : m.activity === 'away'
              ? 'away'
              : ''
      tag.style.setProperty('--hp', (100 * m.hp) / m.maxHp + '%')
    }
  }
}
