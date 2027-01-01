import * as T from 'three'
import { distance, activities, guardRadius, profiles, type Spawn } from './encounters'
import { species } from './creatures'
import { screen, type Expedition } from './exploration'
import { floor, type Point } from './map'
import { bolt } from './techniques'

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
export function encounterDisplay(scene: T.Scene, select: (i: number) => void, wildlife: Spawn[]) {
  const signs = document.getElementById('signs')!
  const passage = document.getElementById('passage')!
  const marker = new T.Mesh(
    new T.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0xffe073,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
    }),
  )
  marker.renderOrder = 6
  scene.add(marker)
  const tags = wildlife.map(({ id }, i) => {
    const tag = document.createElement('span')
    tag.hidden = true
    tag.className = 'tag'
    tag.onclick = () => select(i)
    tag.innerHTML =
      '<small></small><b><svg viewBox="0 0 20 18"><path d="M10 17 2 9C-3 3 5-4 10 3 15-4 23 3 18 9Z"/></svg></b><b class="drops"><svg viewBox="0 0 16 20"><path d="M8 0C7 4 1 9 1 13a7 7 0 1 0 14 0C15 9 9 4 8 0"/></svg></b>'
    const hp = document.createTextNode('')
    tag.querySelector('b')!.append(hp)
    tag.querySelector('.drops')!.append(String(profiles[id].water))
    signs.append(tag)
    return { tag, hp, status: tag.querySelector('small')! }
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
  return (
    camera: T.Camera,
    time: number,
    visible: (i: number) => boolean,
    run?: Expedition,
    selected?: number,
  ) => {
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
    const target = selected === undefined ? undefined : (run?.monsters[selected] ?? wildlife[selected])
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
    marker.visible = !!target && !hidden
    if (target) {
      marker.position.set(target.x, floor(target.x, target.z) + 0.09, target.z)
      marker.scale.setScalar((0.78 + 0.22 * species[target.id].height) * (1 + 0.055 * Math.sin(5 * time)))
    }
    const shot = run?.lastShot
    const age = run && shot ? (run.elapsed - shot.at) / bolt.duration : Infinity
    const hit = age < 1 ? shot : undefined
    beam.visible = !!(hit || fighting)
    if (run && (hit || fighting)) {
      const p = hit?.from ?? run.position
      const end = hit?.to ?? fighting!
      const id = hit?.id ?? fighting!.id
      a.set(p.x, floor(p.x, p.z) + 1.16, p.z)
      b.set(end.x, floor(end.x, end.z) + species[id].height * 0.55 + (id === 7 ? 0.63 : 0), end.z)
      const t = hit ? age : (time * 3 + 0.5) % 1
      halo.material.color.setHex(hit ? 0x45dfff : 0xffa132)
      impact.material.color.setHex(hit ? 0x9dffff : 0xffd478)
      spark.visible = hit ? t < 0.72 : t > 0.65
      spark.position.lerpVectors(a, b, hit ? Math.min(1, t * 1.5) : 0.2 + (0.8 * (t - 0.65)) / 0.35)
      spark.scale.setScalar(hit ? 1.25 : 0.63)
      impact.position.copy(b)
      impact.quaternion.copy(camera.quaternion)
      const burst = hit ? Math.max(0, (t - 0.62) / 0.38) : t
      impact.scale.setScalar(0.33 + 1.3 * burst)
      impact.material.opacity = hit ? (burst > 0 ? 1 - burst : 0) : Math.max(0, 1 - 2.4 * t)
    }
    for (const ring of rings.values()) ring.visible = false
    for (const [i, { tag, hp, status }] of tags.entries()) {
      const m = run?.monsters[i]
      const sleep = m?.activity === 'sleep',
        seal = m?.sealing
      if (!hidden && m?.seen?.live && (sleep || seal)) {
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
      if (hidden || !visible(i)) {
        if (!tag.hidden) tag.hidden = true
        continue
      }
      const { x, z, id } = m ?? wildlife[i]
      const info = species[id]
      project
        .set(x, floor(x, z) + info.height * (sleep ? 0.8 : 1.04) + (id === 7 && !sleep ? 0.7 : 0), z)
        .project(camera)
      if (Math.abs(project.x) > 1 || Math.abs(project.y) > 1) {
        if (!tag.hidden) tag.hidden = true
        continue
      }
      if (tag.hidden) tag.hidden = false
      tag.style.left = 50 + project.x * 50 + '%'
      tag.style.top = 50 - project.y * 50 + '%'
      const life = Math.ceil(m?.hp ?? profiles[id].hp)
      const action = m?.blind
        ? '盲 ' + Math.ceil(m.blind)
        : m?.opening
          ? '通 ' + Math.ceil(m.opening)
          : m?.carrying
            ? '持珠'
            : m?.activity === 'chase'
              ? '抢珠'
              : sleep
                ? 'Zz'
                : ''
      if (status.textContent !== action) status.textContent = action
      const state = m?.blind
        ? 'blind'
        : sleep
          ? 'sleep'
          : m?.carrying
            ? 'carried'
            : m?.activity === 'away'
              ? 'away'
              : ''
      const css = 'tag ' + state + (selected === i ? ' locked' : '')
      if (tag.className !== css || hp.data !== String(life)) {
        tag.className = css
        hp.data = String(life)
        tag.title =
          info.name +
          (m ? ' · ' + activities[m.activity] : '') +
          ' · 体力 ' +
          life +
          ' · 神水 +' +
          profiles[id].water
        tag.style.setProperty('--hp', (100 * life) / (m?.maxHp ?? profiles[id].hp) + '%')
      }
    }
  }
}
