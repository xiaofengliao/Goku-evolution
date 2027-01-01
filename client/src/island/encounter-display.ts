import * as T from 'three'
import { orbImages } from '../relics'
import {
  distance,
  activities,
  alertOpacity,
  informant,
  profiles,
  shownHp,
  windupSeconds,
  lootText,
  type Monster,
  type Spawn,
} from './encounters'
import { species } from './creatures'
import { screen, type Expedition } from './exploration'
import { floor, type Point } from './map'

function statusText(m?: Monster) {
  if (!m) return ''
  if (m.blind) return '盲 ' + Math.ceil(m.blind)
  if (m.activity === 'counter') {
    if (m.recoil !== undefined) return '顶撞'
    return m.counter > -0.55 ? '蓄力' : '迎战'
  }
  if (m.activity === 'chase') return activities.chase
  if (m.activity === 'attack') return m.profile.attack!.name + ' ' + m.attackLeft.toFixed(1) + 's'
  if (m.id === informant) return '线索'
  if (m.carrying) return '持珠'
  if (m.activity === 'charge') return '蓄力 ' + Math.ceil(m.chargeLeft)
  if (m.activity === 'leap') return '飞扑'
  return m.activity === 'sleep' ? 'Zz' : ''
}

// Project each pair of edges once, even where two triangles share a vertex.
function boundary(rx: number, rz: number, kind: 'sleep' | 'alarm' | 'attack') {
  const attack = kind === 'attack'
  const segments = attack ? 72 : 2 * Math.round((Math.PI * (rx + rz)) / 0.9)
  const width = attack ? 0.0425 : 0.0275
  const offsets: number[] = [],
    indices: number[] = []
  for (let i = 0; i < segments; i++) {
    const angle = (Math.PI * 2 * i) / segments
    for (const w of [-width, width]) offsets.push((rx + w) * Math.sin(angle), (rz + w) * Math.cos(angle))
    if (!attack && i % 2) continue
    const a = i * 2,
      b = ((i + 1) % segments) * 2
    indices.push(a, a + 1, b + 1, a, b + 1, b)
  }
  const geo = new T.BufferGeometry()
  const attr = new T.BufferAttribute(new Float32Array(segments * 6), 3)
  geo.setAttribute('position', attr)
  geo.setIndex(indices)
  const ring = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: attack ? 0xff573d : kind === 'alarm' ? 0xffab48 : 0xffdc73,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
  )
  let prevX: number, prevZ: number
  function show(center: Point, opacity: number) {
    ring.visible = true
    ring.material.opacity = opacity
    if (prevX === center.x && prevZ === center.z) return
    prevX = center.x
    prevZ = center.z
    for (let j = 0; j < attr.count; j++) {
      const x = center.x + offsets[2 * j],
        z = center.z + offsets[2 * j + 1]
      attr.setXYZ(j, x, floor(x, z) + 0.08, z)
    }
    attr.needsUpdate = true
    geo.computeBoundingSphere()
  }
  return { ring, show }
}
export function encounterDisplay(scene: T.Scene, select: (i: number) => void, wildlife: Spawn[]) {
  const signs = document.getElementById('signs')!
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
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
    // A moving label can leave the pointer before release. Capture it on press.
    tag.onpointerdown = (e) => {
      if (e.button === 0) tag.setPointerCapture(e.pointerId)
    }
    tag.onclick = () => select(i)
    tag.innerHTML =
      '<small></small><b><svg viewBox="0 0 20 18"><path d="M10 17 2 9C-3 3 5-4 10 3 15-4 23 3 18 9Z"/></svg></b><b class="drops"><svg viewBox="0 0 16 20"><path d="M8 0C7 4 1 9 1 13a7 7 0 1 0 14 0C15 9 9 4 8 0"/></svg></b>'
    const hp = document.createTextNode('')
    tag.querySelector('b')!.append(hp)
    const drops = tag.querySelector('.drops')!
    const { water, ki } = profiles[id]
    if (id === informant) drops.textContent = '1/3'
    else if (ki) {
      drops.className = 'potion'
      drops.innerHTML =
        '<svg viewBox="0 0 18 20"><path d="M5 1h8v3h-1v4c8 4 5 11-3 11S-2 12 6 8V4H5z"/></svg>'
      drops.append(String(ki))
    } else drops.append(String(water))
    const signal = id === 0 ? document.createElement('span') : undefined
    if (signal) {
      signal.className = 'toadSignal'
      signal.setAttribute('aria-hidden', 'true')
      signal.innerHTML =
        '<svg viewBox="0 0 24 24"><path d="M14 1 3 14h7l-1 9 12-14h-8z"/></svg><img alt="" src="' +
        orbImages[0] +
        '">'
      tag.append(signal)
    }
    signs.append(tag)
    return { tag, hp, signal, status: tag.querySelector('small')! }
  })
  const rings = new Map<number, ReturnType<typeof boundary>>()
  function showRing(slot: number, center: Point, opacity: number, ...spec: Parameters<typeof boundary>) {
    let entry = rings.get(slot)
    if (!entry) {
      entry = boundary(...spec)
      scene.add(entry.ring)
      rings.set(slot, entry)
    }
    entry.show(center, opacity)
  }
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
  const strike = new T.Mesh(
    new T.RingGeometry(0.82, 1, 32),
    new T.MeshBasicMaterial({ color: 0xff6937, transparent: true, side: T.DoubleSide, depthWrite: false }),
  )
  scene.add(strike)
  const a = new T.Vector3(),
    b = new T.Vector3()
  return (
    camera: T.Camera,
    time: number,
    position: (i: number) => T.Vector3 | undefined,
    run?: Expedition,
    selected?: number,
  ) => {
    if (current !== run) {
      // The next hunt reuses the actors but not their terrain-projected boundaries.
      for (const { ring } of rings.values()) {
        scene.remove(ring)
        ring.geometry.dispose()
        ring.material.dispose()
      }
      rings.clear()
      current = run
    }
    const hit = run?.lastHit
    const age = hit && run ? (run.elapsed - hit.at) / 0.32 : 1
    strike.visible = age < 1
    if (hit && run && age < 1) {
      const p = run.position
      strike.position.set(p.x, floor(p.x, p.z) + 1, p.z)
      strike.quaternion.copy(camera.quaternion)
      strike.scale.setScalar((hit.attacker.profile.attack ? 1.7 : 0.86) * (0.18 + age))
      strike.material.opacity = 1 - age
    }
    const fighting = run?.fighting
    const target = selected === undefined ? undefined : position(selected)
    const hidden = signs.parentElement!.classList.contains('hidden')
    marker.visible = !!target && !hidden
    if (target && selected !== undefined) {
      marker.position.copy(target)
      marker.position.y = floor(target.x, target.z) + 0.09
      marker.scale.setScalar(
        (0.78 + 0.22 * species[wildlife[selected].id].height) * (1 + 0.055 * Math.sin(5 * time)),
      )
    }
    beam.visible = !!fighting
    if (run && fighting) {
      const p = run.position,
        end = fighting,
        id = end.id
      a.set(p.x, floor(p.x, p.z) + 1.16, p.z)
      b.set(end.x, floor(end.x, end.z) + species[id].height * 0.55 + (id === 7 ? 0.63 : 0), end.z)
      const counter = fighting.recoil !== undefined
      const t = fighting.recoil ?? (time * 3 + 0.5) % 1
      halo.material.color.setHex(counter ? 0xff3322 : 0xffa132)
      impact.material.color.setHex(counter ? 0xff6540 : 0xffd478)
      spark.visible = counter ? t < 0.42 : t > 0.65
      if (counter) spark.position.copy(a)
      else spark.position.lerpVectors(a, b, 0.2 + (0.8 * (t - 0.65)) / 0.35)
      spark.scale.setScalar(counter ? 1.7 - t : 0.63)
      impact.position.copy(counter ? a : b)
      impact.quaternion.copy(camera.quaternion)
      impact.scale.setScalar(0.33 + (counter ? 1.9 : 1.3) * t)
      impact.material.opacity = Math.max(0, 1 - (counter ? 1.5 : 2.4) * t)
    }
    const alpha = alertOpacity(reducedMotion.matches ? undefined : time)
    for (const { ring } of rings.values()) ring.visible = false
    for (const [i, { tag, hp, signal, status }] of tags.entries()) {
      const m = run?.monsters[i]
      const sleep = m?.activity === 'sleep',
        danger = m && !m.blind && m.profile.attack
      if (!hidden && m?.seen?.live) {
        if (sleep) showRing(i, m.home, alpha, screen.x * m.profile.alert, screen.z * m.profile.alert, 'sleep')
        if (danger) {
          const { range, alertRange } = danger
          showRing(i, m, m.activity === 'attack' ? 0.96 : 0.52, range, range, 'attack')
          if (alertRange > range)
            showRing(
              i + tags.length,
              m,
              m.activity === 'chase' ? 0.95 : alpha,
              alertRange,
              alertRange,
              'alarm',
            )
        }
      }
      const anchor = position(i)
      if (hidden || !anchor) {
        if (!tag.hidden) tag.hidden = true
        continue
      }
      const { id } = m ?? wildlife[i]
      const info = species[id]
      project.copy(anchor)
      project.y +=
        info.height * (sleep ? 0.8 : m?.airborne ? 1.21 : 1.04) +
        ((id === 7 || id === informant) && !sleep ? 0.7 : 0)
      project.project(camera)
      if (Math.abs(project.x) > 1 || Math.abs(project.y) > 1) {
        if (!tag.hidden) tag.hidden = true
        continue
      }
      if (tag.hidden) tag.hidden = false
      tag.style.left = 50 + project.x * 50 + '%'
      tag.style.top = 50 - project.y * 50 + '%'
      const life = shownHp(m?.hp ?? profiles[id].hp)
      const action = statusText(m)
      if (status.textContent !== action) status.textContent = action
      const state = m?.blind
        ? 'blind'
        : id === informant
          ? 'informant'
          : m?.carrying
            ? 'carried'
            : (m?.activity ?? '')
      // A held orb stays visible through blindness. A dazed toad's timer pauses.
      const badge = m?.carrying ? ' hasPrize' : m?.activity === 'charge' ? ' winding' : ''
      if (signal && m?.activity === 'charge') {
        signal.style.setProperty('--remaining', Math.ceil((100 * m.chargeLeft) / windupSeconds) + '%')
      }
      const css = 'tag ' + state + badge + (selected === i ? ' locked' : '')
      if (tag.className !== css || hp.data !== String(life)) {
        tag.className = css
        hp.data = String(life)
        tag.title =
          info.name +
          (m ? ' · ' + activities[m.activity] : '') +
          ' · 体力 ' +
          life +
          ' · ' +
          lootText(profiles[id])
        tag.style.setProperty('--hp', (100 * life) / (m?.maxHp ?? profiles[id].hp) + '%')
      }
    }
  }
}
