import * as T from 'three'
import type { Expedition } from './exploration'
import { cloudCharge, cloudDuration } from './techniques'
import { floor } from './map'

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
  const veil = document.createElement('div')
  veil.id = 'cloudSlip'
  document.body.append(veil)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  return (run: Expedition | undefined, hero: T.Group) => {
    const cast = run?.lastCast
    const t = run && cast?.skill === 'cloud' ? run.elapsed - cast.at : Infinity
    const landing = t - cloudDuration
    mount.visible = cyclone.visible = landing < 0.58
    veil.hidden = !mount.visible
    if (!mount.visible || !cast) return
    const depart = t - cloudCharge
    const flight = reduced.matches ? 0 : landing < 0 ? ease(depart, 0, 0.58) : 1 - ease(landing, 0, 0.36)
    const swell = ease(t, 0.3, 1.23) * (1 - ease(landing, 0.28, 0.58))
    const rise = 0.46 * swell + flight * 7.8
    const base = landing < 0 ? cast.from : cast.to
    const yaw = Math.atan2(cast.to.x - cast.from.x, cast.to.z - cast.from.z)
    const swing = (landing < 0 ? 1 : -1) * flight * 8
    // Walker supplies the current stance, including the first steps after landing.
    hero.position.x += Math.sin(yaw) * swing
    hero.position.y += rise
    hero.position.z += Math.cos(yaw) * swing
    mount.position.copy(hero.position)
    mount.position.y -= 0.22
    mount.rotation.y = t * 1.6
    mount.scale.setScalar(swell)
    cyclone.position.set(base.x, floor(base.x, base.z) + 0.12, base.z)
    const rad = landing >= 0 ? 0.55 + landing * 3 : 1.85 - ease(t, 0, 1.5)
    wind.scale.setScalar(rad)
    rim.opacity = landing >= 0 ? 1 - ease(landing, 0, 0.58) : 1 - ease(depart, 0, 0.32)
    for (const [i, spark] of wisps.entries()) {
      const a = (i * tau) / wisps.length + t * 3.4
      const h = (t * 1.25 + i * 0.381) % 1
      spark.position.set(Math.sin(a) * rad, h * (landing < 0 ? 1.8 : 0.7), Math.cos(a) * rad)
      spark.scale.set(0.8, Math.sin(h * Math.PI) * 3, 0.8)
    }
    const opacity = ease(depart, 0.08, 0.48) * (1 - ease(landing, 0, 0.32))
    veil.style.opacity = String(opacity)
    veil.style.backgroundPosition = (reduced.matches ? 0 : Math.round(-850 * depart)) + 'px 0'
  }
}
