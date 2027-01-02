import * as T from 'three'
import { canvasMap } from '../shapes'
import type { Expedition } from './exploration'
import { floor } from './map'
import { hoverHeight, species } from './creatures'
import { earthshaker, rhinoWindup, slam } from './encounters'
import { beamDuration, charge } from './techniques'

const tau = Math.PI * 2
const material = (color: number, opacity = 1) =>
  new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  })
// Create once, then drive the effect from expedition time so pausing freezes
// the charge, the impact and the affected monsters together.
export function techniqueEffects(scene: T.Scene) {
  const wave = new T.Group(),
    burst = new T.Group()
  scene.add(wave, burst)
  const pulse = new T.Mesh(new T.SphereGeometry(1, 24, 16), material(0xdfffff))
  const light = new T.Sprite(
    new T.SpriteMaterial({
      depthWrite: false,
      blending: T.AdditiveBlending,
      map: canvasMap(128, (c) => {
        const glow = c.createRadialGradient(64, 64, 0, 64, 64, 64)
        glow.addColorStop(0, '#ffffff')
        glow.addColorStop(0.24, '#99fcffeb')
        glow.addColorStop(0.46, '#29bcff9c')
        glow.addColorStop(1, '#087cff00')
        c.fillStyle = glow
        c.fillRect(0, 0, 128, 128)
      }),
    }),
  )
  light.scale.setScalar(7)
  pulse.add(light)
  const pillar = new T.CylinderGeometry(1, 1, 1, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  const core = new T.Mesh(pillar, material(0xbfffff))
  const aura = new T.Mesh(pillar, material(0x148fff, 0.48))
  const ripple = new T.Mesh(new T.RingGeometry(0.89, 1, 48), material(0x55ddff))
  wave.add(pulse, core, aura, ripple)
  const ring = new T.Mesh(new T.RingGeometry(0.94, 1, 80).rotateX(-Math.PI / 2), material(0xffe375))
  burst.add(ring)
  const shard = new T.OctahedronGeometry(1)
  const shine = material(0xffda58)
  const streaks = Array.from({ length: 22 }, () => {
    const streak = new T.Mesh(shard, shine)
    burst.add(streak)
    return streak
  })
  // Pool effects by simultaneous attacks, independent of the island population.
  const projectiles: T.Group[] = [],
    quakes: T.Group[] = []
  const orb = new T.SphereGeometry(1, 16, 10)
  const flame = new T.MeshBasicMaterial({
    color: 0xff8020,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  })
  const hotGlow = new T.SpriteMaterial({
    depthWrite: false,
    map: canvasMap(64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, '#fffbe9')
      g.addColorStop(0.23, '#ffe789')
      g.addColorStop(0.47, '#ff822bc0')
      g.addColorStop(1, '#ff532400')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    }),
  })
  const white = material(0xfff1ab)
  const rock = new T.DodecahedronGeometry(1)
  const earth = new T.MeshLambertMaterial({ color: 0xb86837 })
  function createShot() {
    const shot = new T.Group()
    const hot = new T.Mesh(orb, white)
    hot.scale.set(0.15, 0.15, 0.23)
    const glow = new T.Mesh(orb, flame)
    glow.scale.set(0.29, 0.29, 0.36)
    glow.position.z = -0.12
    const flash = new T.Sprite(hotGlow)
    flash.scale.setScalar(1.45)
    flash.position.z = 0.16
    shot.add(hot, glow, flash)
    scene.add(shot)
    return shot
  }
  function createQuake() {
    const group = new T.Group()
    for (let i = 0; i < 44; i++) group.add(new T.Mesh(rock, i % 3 ? earth : flame))
    scene.add(group)
    return group
  }
  const dazed = new T.Group()
  const gold = new T.MeshBasicMaterial({ color: 0xffdd41 })
  scene.add(dazed)
  const forearms: T.Object3D[] = []
  const end = new T.Vector3(),
    offset = new T.Vector3(),
    hand = new T.Vector3()
  return (run: Expedition | undefined, hero: T.Group, time: number) => {
    let count = 0
    function stars(x: number, y: number, z: number) {
      for (let i = 0; i < 3; i++) {
        const a = time * 4 + (i * tau) / 3
        if (!dazed.children[count]) dazed.add(new T.Mesh(shard, gold))
        const star = dazed.children[count++]
        star.position.set(x + 0.58 * Math.cos(a), y, z + 0.58 * Math.sin(a))
        star.scale.set(0.11, 0.21, 0.11)
        star.rotation.y = a
      }
    }
    if (run?.stunned) stars(hero.position.x, hero.position.y + 2.1, hero.position.z)
    let shots = 0,
      tremors = 0
    for (const m of run?.monsters ?? []) {
      if (!run || !m.seen?.live || !m.hp) continue
      if (m.blind) {
        stars(m.x, floor(m.x, m.z) + species[m.id].height + hoverHeight(m.id) + 0.18, m.z)
        continue
      }
      if (m.id === 2 && m.activity === 'attack' && m.attackLeft <= rhinoWindup) {
        const shot = (projectiles[shots] ??= createShot())
        shots++
        const travel = Math.max(0, 1 - m.attackLeft / 0.28)
        const from = offset.set(m.x, floor(m.x, m.z) + 1.5, m.z)
        const to = end.set(run.position.x, floor(run.position.x, run.position.z) + 0.9, run.position.z)
        shot.visible = true
        shot.position.lerpVectors(from, to, 0.08 + 0.92 * travel)
        shot.lookAt(to)
        const size = travel ? 1 : 0.3 + (0.7 * (rhinoWindup - m.attackLeft)) / (rhinoWindup - 0.28)
        shot.scale.set(size, size, size + Math.min(4, travel * 6))
      }
      if (m.id === earthshaker && m.impactAge < 0.58) {
        const quake = (quakes[tremors] ??= createQuake())
        tremors++
        quake.visible = true
        const t = m.impactAge / 0.58
        quake.children.forEach((chip, i) => {
          const a = 2.4 * i
          const r = (1 - (1 - t) ** 3) * slam.range * (1 - (i % 5) * 0.09)
          const x = m.x + Math.sin(a) * r,
            z = m.z + Math.cos(a) * r
          chip.position.set(x, floor(x, z) + 0.12 + 4 * t * (1 - t) * (0.3 + (i % 7) * 0.14), z)
          chip.rotation.set(4 * t, a, 6 * t)
          chip.scale.setScalar((0.14 + (i % 3) * 0.09) * (1 - t * t))
        })
      }
    }
    for (let i = shots; i < projectiles.length; i++) projectiles[i].visible = false
    for (let i = tremors; i < quakes.length; i++) quakes[i].visible = false
    dazed.children.forEach((s, i) => (s.visible = i < count))
    wave.visible = burst.visible = false
    const cast = run?.lastCast
    if (!run || !cast || cast.skill === 'cloud') return
    const age = run.elapsed - cast.at
    if (cast.skill === 'beam') {
      if (age > beamDuration) return
      wave.visible = true
      hero.updateMatrixWorld()
      wave.position.set(0, 0, 0)
      if (!forearms.length)
        forearms.push(hero.getObjectByName('Forearm_L')!, hero.getObjectByName('Forearm_R')!)
      for (const arm of forearms) {
        hand.set(0, -0.42, 0).applyMatrix4(arm.matrixWorld)
        wave.position.addScaledVector(hand, 0.5)
      }
      const p = cast.target ?? cast.to
      const aimHeight = cast.target ? species[cast.target.id].height * 0.55 + hoverHeight(cast.target.id) : 1
      end.set(p.x, floor(p.x, p.z) + aimHeight, p.z)
      wave.lookAt(end)
      const t = Math.max(0, (age - charge) / (beamDuration - charge))
      const size = 0.11 + 0.34 * Math.min(1, age / charge) + 0.04 * Math.sin(age * 33)
      pulse.scale.setScalar(size * (1 - t))
      const length = wave.position.distanceTo(end)
      core.visible = aura.visible = age >= charge
      core.scale.set(0.31 * (1 - t), 0.31 * (1 - t), length)
      aura.scale.set(0.54 * (1 - t), 0.54 * (1 - t), length)
      ripple.position.z = t ? length : 0
      ripple.scale.setScalar(t ? 0.4 + 2 * t : 1.3 - age / charge)
      ripple.material.opacity = t ? 1 - t : 0.55
      if (age < charge) return
      // A short burst of sparks marks the hit even when the target is defeated.
      burst.visible = true
      ring.visible = false
      burst.position.copy(end)
      shine.color.setHex(0x65eaff)
      shine.opacity = 1 - t
      for (const [i, s] of streaks.entries()) {
        const a = (i * tau) / streaks.length
        offset.set(Math.sin(a), Math.sin(2.5 * a), Math.cos(a)).normalize()
        s.position.copy(offset).multiplyScalar(0.34 + t * (1.6 + Math.sin(i * 1.9)))
        s.scale.set(0.04, (1 - t) * 0.56, 0.04)
        s.quaternion.setFromUnitVectors(hand.set(0, 1, 0), offset)
      }
      return
    }
    const warp = cast.skill === 'warp',
      t = age / (warp ? 0.52 : 0.66)
    if (t >= 1) return
    burst.visible = true
    burst.position.set(cast.to.x, floor(cast.to.x, cast.to.z), cast.to.z)
    const color = warp ? 0x66ffda : 0xffd051
    ring.visible = true
    ring.material.color.setHex(color)
    ring.scale.setScalar(0.45 + (warp ? 1.5 : 11) * t)
    ring.position.y = 0.14
    ring.material.opacity = 1 - t
    shine.color.setHex(color)
    shine.opacity = 1 - t
    for (const [i, s] of streaks.entries()) {
      const a = (i * tau) / streaks.length
      const u = 0.5 + 0.5 * Math.sin(i * 13.1)
      s.scale.set(0.052, (warp ? 0.8 : 1.3) * (0.6 + u) * (1 - t), 0.052)
      if (warp) {
        s.position.set(0.78 * Math.sin(a), 0.25 + u + t * 2.2, 0.78 * Math.cos(a))
        s.rotation.set(0, 0, 0)
      } else {
        offset.set(Math.sin(a), 0.32 * Math.sin(3 * a), Math.cos(a)).normalize()
        s.position.copy(offset).multiplyScalar(0.55 + u + t * 5)
        s.position.y += 1.5
        s.quaternion.setFromUnitVectors(hand.set(0, 1, 0), offset)
      }
    }
  }
}
