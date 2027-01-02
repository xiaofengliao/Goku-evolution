import * as T from 'three'
import type { Expedition } from './exploration'
import { cloudCharge, cloudDuration, flightPhase } from './techniques'
import { floor } from './map'
import { focusHeight } from './view'

const ease = T.MathUtils.smoothstep
const tau = 2 * Math.PI
export function cloudRide(scene: T.Scene) {
  const mount = new T.Group()
  const ball = new T.SphereGeometry(1, 16, 10)
  const honey = new T.MeshLambertMaterial({ color: 0xffb31d, emissive: 0x8d4500 })
  const sun = new T.MeshLambertMaterial({ color: 0xffe158, emissive: 0xc47500 })
  const rim = new T.MeshBasicMaterial({
    color: 0xffeda4,
    side: T.DoubleSide,
    depthWrite: false,
    transparent: true,
  })
  const cyclone = new T.Group()
  const wind = new T.Mesh(new T.RingGeometry(0.955, 1, 72).rotateX(-Math.PI / 2), rim)
  cyclone.add(wind)
  scene.add(mount, cyclone)
  const wisps = Array.from({ length: 22 }, (_, i) => {
    const puff = new T.Mesh(ball, i % 3 ? sun : honey)
    const a = i * 2.4,
      r = Math.sqrt(i / 22)
    const size = 0.47 - 0.18 * r + 0.06 * Math.sin(5 * a)
    puff.scale.set(size * 1.27, size * 0.7, size)
    puff.position.set(Math.cos(a) * r * 0.86, 0.11 * Math.sin(3 * a), Math.sin(a) * r * 0.65)
    mount.add(puff)
    const spark = new T.Mesh(new T.OctahedronGeometry(0.056), rim)
    cyclone.add(spark)
    return spark
  })
  const wake = Array.from({ length: 10 }, (_, i) => {
    const puff = new T.Mesh(ball, i % 3 ? sun : honey)
    scene.add(puff)
    return puff
  })
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  return (run: Expedition | undefined, hero: T.Group) => {
    const cast = run?.lastCast
    const t = run && cast?.skill === 'cloud' ? run.elapsed - cast.at : Infinity
    const landing = t - cloudDuration
    mount.visible = cyclone.visible = landing < 0.58
    for (const puff of wake) puff.visible = false
    if (!mount.visible || !cast) return
    const depart = t - cloudCharge
    const phase = flightPhase(t)
    const travel = reduced.matches ? (phase.travel < 0.5 ? 0 : 1) : phase.travel
    const swell = ease(t, 0.3, 1.23) * (1 - ease(landing, -0.17, 0))
    const altitude = (reduced.matches ? 1.8 : 10.5) * phase.lift
    const rise = 0.46 * swell + altitude
    const lerp = (a: number, b: number) => T.MathUtils.lerp(a, b, travel)
    // The simulation stays at the origin while airborne. Only the rig,
    // cloud and camera travel across the intervening terrain.
    if (run?.airborne) {
      hero.position.set(
        lerp(cast.from.x, cast.to.x),
        lerp(floor(cast.from.x, cast.from.z), floor(cast.to.x, cast.to.z)),
        lerp(cast.from.z, cast.to.z),
      )
    }
    hero.position.y += rise
    const base = travel < 0.5 ? cast.from : cast.to
    const dx = cast.to.x - cast.from.x,
      dz = cast.to.z - cast.from.z
    const length = Math.hypot(dx, dz)
    const trail = Math.min(length * 0.4, 4) * Math.sin(Math.PI * travel)
    if (trail > 0.02) {
      for (const [i, puff] of wake.entries()) {
        const u = (i + 1) / wake.length
        puff.visible = true
        puff.position.copy(hero.position)
        puff.position.x -= (dx / length) * trail * u
        puff.position.z -= (dz / length) * trail * u
        puff.position.y += -0.24 + 0.07 * Math.sin(t * 24 - i)
        puff.scale.setScalar((0.45 - 0.37 * u) * Math.min(1, trail))
      }
    }
    mount.position.copy(hero.position)
    mount.position.y -= 0.22
    mount.rotation.y = t * 1.6
    mount.scale.setScalar(swell)
    cyclone.position.set(base.x, floor(base.x, base.z) + 0.12, base.z)
    const rad = travel < 0.5 ? 1.85 - ease(t, 0, cloudCharge) : 0.55 + Math.abs(landing) * 3
    wind.scale.setScalar(rad)
    rim.opacity =
      travel < 0.5 ? 1 - ease(depart, 0, 0.32) : ease(landing, -0.43, -0.15) * (1 - ease(landing, 0, 0.58))
    for (const [i, spark] of wisps.entries()) {
      const a = (i * tau) / wisps.length + t * 3.4
      const h = (t * 1.25 + i * 0.381) % 1
      spark.position.set(Math.sin(a) * rad, h * (landing < 0 ? 1.8 : 0.7), Math.cos(a) * rad)
      spark.scale.set(0.8, Math.sin(h * Math.PI) * 3, 0.8)
    }
    if (run?.airborne) {
      return {
        x: hero.position.x,
        z: hero.position.z,
        y: lerp(focusHeight(cast.from), focusHeight(cast.to)) + altitude * 0.89,
      }
    }
  }
}
