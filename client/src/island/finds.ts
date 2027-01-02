import * as T from 'three'
import { starCounts } from '../relics'
import { makeOrb } from '../treasure'
import { canvasMap } from '../shapes'
import { floor } from './map'
import { digSeconds, type Expedition } from './exploration'
import { orbs } from './plan'
import { orbDiameter, orbHeight as hover } from './view'

const haloSize = 2.85
export function islandOrbs(scene: T.Scene) {
  const light = new T.SpriteMaterial({
    depthWrite: false,
    blending: T.AdditiveBlending,
    map: canvasMap(64, (ctx) => {
      const halo = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
      halo.addColorStop(0, '#fff6ac')
      halo.addColorStop(0.45, '#fc9416a0')
      halo.addColorStop(1, '#ff780000')
      ctx.fillStyle = halo
      ctx.fillRect(0, 0, 64, 64)
    }),
  })
  const balls = orbs.map(({ x, z }, i) => {
    const mesh = makeOrb(starCounts[i])
    mesh.position.set(x, floor(x, z) + hover, z)
    mesh.rotation.x = -0.78
    mesh.scale.setScalar(orbDiameter)
    mesh.castShadow = true
    const glow = new T.Sprite(light)
    glow.scale.setScalar(haloSize)
    mesh.add(glow)
    scene.add(mesh)
    return { mesh, glow }
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffdc61, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  scene.add(ring)
  const clods = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.065, 0),
    new T.MeshLambertMaterial({ color: 0xb47843 }),
    16,
  )
  scene.add(clods)
  const matrix = new T.Matrix4()
  return (time: number, run?: Expedition) => {
    ring.visible = clods.visible = !!run?.digging
    if (run?.digging) {
      const p = run.position
      const y = floor(p.x, p.z) + 0.06
      ring.position.set(p.x, y, p.z)
      ring.scale.setScalar(1.12 - (0.78 * run.digging.seconds) / digSeconds)
      for (let i = 0; i < 16; i++) {
        const t = (i / 16 + time * 2.6) % 1
        matrix.makeTranslation(p.x + Math.sin(i * 7) * t, y + 2.7 * t * (1 - t), p.z + Math.cos(i * 7) * t)
        clods.setMatrixAt(i, matrix)
      }
      clods.instanceMatrix.needsUpdate = true
      clods.frustumCulled = false
    }
    for (const [i, { mesh, glow }] of balls.entries()) {
      const dig = run?.lastDig
      const age = run && dig ? run.elapsed - dig.at : Infinity
      mesh.visible = !run || (dig?.index === i && age < 1.35)
      if (!mesh.visible) continue
      const p = run && dig ? dig : orbs[i]
      const rise = run ? Math.min(1, age * 3) : 0
      mesh.position.set(p.x, floor(p.x, p.z) + hover + rise * 2 + 0.08 * Math.sin(time * 3 + i), p.z)
      mesh.scale.setScalar(orbDiameter * (run ? Math.min(1, (1.35 - age) * 4) : 1))
      glow.scale.setScalar(haloSize + 0.35 * Math.sin(time * 5))
    }
  }
}
