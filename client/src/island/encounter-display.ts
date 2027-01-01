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
  if (m.activity === 'attack') return m.profile.attack!.name + ' ' + m.attackLeft.toFixed(1) + 's'
  if (m.id === informant) return '线索'
  if (m.carrying) return '持珠'
  if (m.activity === 'charge') return '蓄力 ' + Math.ceil(m.chargeLeft)
  if (m.activity === 'leap') return '飞扑'
  return m.activity === 'sleep' ? 'Zz' : ''
}

// Keep the sleeping toad boundary fixed. Red attack circles follow their owners.
function boundary(center: Point, rx: number, rz: number, danger: boolean) {
  const vertices: number[] = []
  const segments = danger ? 72 : 2 * Math.round((Math.PI * (rx + rz)) / 0.9)
  const point = (i: number, w: number) => {
    const a = (Math.PI * 2 * i) / segments
    const x = center.x + (rx + w) * Math.sin(a),
      z = center.z + (rz + w) * Math.cos(a)
    return [x, floor(x, z) + 0.08, z]
  }
  const width = danger ? 0.0425 : 0.0275
  for (let i = 0; i < segments; i += danger ? 1 : 2) {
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
      color: danger ? 0xff573d : 0xffdc73,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
    }),
  )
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
      for (const ring of rings.values()) {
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
    for (const ring of rings.values()) ring.visible = false
    for (const [i, { tag, hp, signal, status }] of tags.entries()) {
      const m = run?.monsters[i]
      const sleep = m?.activity === 'sleep',
        danger = m && !m.blind && m.profile.attack
      if (!hidden && m?.seen?.live && (sleep || danger)) {
        let ring = rings.get(i)
        if (!ring) {
          ring = danger
            ? boundary(m, danger.range, danger.range, true)
            : boundary(m.home, screen.x * m.profile.alert, screen.z * m.profile.alert, false)
          scene.add(ring)
          rings.set(i, ring)
        }
        if (danger) {
          // Re-project the moving ring onto slopes without allocating a mesh per frame.
          const attr = ring.geometry.getAttribute('position')
          const prev = ring.userData
          if (prev.x !== undefined && (m.x !== prev.x || m.z !== prev.z)) {
            for (let j = 0; j < attr.count; j++) {
              const x = attr.getX(j) + m.x - prev.x,
                z = attr.getZ(j) + m.z - prev.z
              attr.setXYZ(j, x, floor(x, z) + 0.08, z)
            }
            attr.needsUpdate = true
            ring.geometry.computeBoundingSphere()
          }
          prev.x = m.x
          prev.z = m.z
          ring.material.opacity = m.activity === 'attack' ? 0.96 : 0.52
        } else ring.material.opacity = alpha
        ring.visible = true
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
