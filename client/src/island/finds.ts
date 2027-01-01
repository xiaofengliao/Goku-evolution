import * as T from 'three'
import { starCounts } from '../relics'
import { makeOrb } from '../treasure'
import { canvasMap } from '../shapes'
import { floor } from './map'
import type { Expedition } from './exploration'
import { orbs } from './plan'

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
    mesh.position.set(x, floor(x, z) + 0.9, z)
    mesh.rotation.x = -0.78
    mesh.scale.setScalar(0.87)
    mesh.castShadow = true
    const glow = new T.Sprite(light)
    glow.scale.setScalar(2.45)
    mesh.add(glow)
    scene.add(mesh)
    return { mesh, glow }
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffdc61, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  scene.add(ring)
  return (time: number, run?: Expedition) => {
    ring.visible = false
    for (const [i, { mesh, glow }] of balls.entries()) {
      const ball = run?.balls[i]
      const since = ball?.taken === undefined ? Infinity : run!.elapsed - ball.taken
      mesh.visible = !ball || (!!ball.seen?.live && ball.state === 'ground')
      if (!mesh.visible && since >= 0.48) continue
      const { x, z } = ball ?? orbs[i]
      const rest = floor(x, z) + 0.9
      if (ball && run && since < 0.48) {
        const t = since / 0.48
        ring.visible = true
        ring.position.set(ball.x, rest - 0.74, ball.z)
        ring.scale.setScalar(0.23 + t * 1.9)
        ring.material.opacity = 1 - t
        mesh.visible = true
        mesh.position.set(
          ball.x + (run.position.x - ball.x) * t,
          rest + 1.75 * Math.sin(Math.PI * t),
          ball.z + (run.position.z - ball.z) * t,
        )
        mesh.scale.setScalar(0.87 * (1 - t * t))
        continue
      }
      mesh.scale.setScalar(0.87)
      mesh.position.x = x
      mesh.position.z = z
      mesh.position.y = rest + 0.09 * Math.sin(time * 2 + i)
      glow.scale.setScalar(2.36 + 0.28 * Math.sin(time * 3 + i))
    }
  }
}
