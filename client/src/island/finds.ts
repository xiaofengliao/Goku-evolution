import * as T from 'three'
import { starCounts } from '../relics'
import { makeOrb } from '../treasure'
import { canvasMap } from '../shapes'
import { floor } from './map'
import { orbs } from './plan'

// Art preview only. The encounter and collection rules are independent of the scenery.
export function sampleOrbs(scene: T.Scene) {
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
    return { mesh, glow, rest: mesh.position.y }
  })
  return (time: number) => {
    for (const [i, { mesh, glow, rest }] of balls.entries()) {
      mesh.position.y = rest + 0.09 * Math.sin(time * 2 + i)
      glow.scale.setScalar(2.36 + 0.28 * Math.sin(time * 3 + i))
    }
  }
}
