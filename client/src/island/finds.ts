import * as T from 'three'
import { orbReticle, starCounts } from '../relics'
import { makeOrb } from '../treasure'
import { canvasMap } from '../shapes'
import { floor } from './map'
import type { Expedition } from './exploration'
import { orbs } from './plan'

// The mesh radius is 0.435. Leave a small margin for the bob and sloping ground.
const hover = 0.57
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
  // A camera-facing reticle stays round at any pitch. It is separate from
  // the pickable mesh, so selection never enlarges the actual hit target.
  const reticle = new T.TextureLoader().load(orbReticle)
  reticle.colorSpace = T.SRGBColorSpace
  const focus = new T.Sprite(new T.SpriteMaterial({ depthWrite: false, depthTest: false, map: reticle }))
  focus.renderOrder = 7
  focus.visible = false
  scene.add(focus)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let selected: number | undefined
  function select(index?: number) {
    selected = index
  }
  const balls = orbs.map(({ x, z }, i) => {
    const mesh = makeOrb(starCounts[i])
    mesh.position.set(x, floor(x, z) + hover, z)
    mesh.rotation.x = -0.78
    mesh.scale.setScalar(0.87)
    mesh.castShadow = true
    const glow = new T.Sprite(light)
    glow.scale.setScalar(2.45)
    mesh.add(glow)
    scene.add(mesh)
    return { mesh, glow, pickable: false }
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffdc61, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  scene.add(ring)
  // Test the visible sphere itself, never its halo or the pickup animation.
  // On a shallow camera ray, the ground behind it can be several steps away.
  function pick(ray: T.Raycaster, limit: number) {
    let nearest: { index: number; distance: number; point: T.Vector3 } | undefined
    for (const [index, { mesh, pickable }] of balls.entries()) {
      if (!pickable) continue
      const hit = ray.intersectObject(mesh, false)[0]
      if (hit && hit.distance < limit) {
        limit = hit.distance
        nearest = { index, distance: hit.distance, point: mesh.position }
      }
    }
    return nearest
  }
  function update(time: number, run?: Expedition) {
    ring.visible = false
    for (const [i, { mesh, glow }] of balls.entries()) {
      const ball = run?.balls[i]
      const since = ball?.taken === undefined ? Infinity : run!.elapsed - ball.taken
      mesh.visible = !run || (!!ball?.seen?.live && ball.state === 'ground')
      balls[i].pickable = mesh.visible
      if (!mesh.visible && since >= 0.48) continue
      const { x, z } = ball ?? orbs[i]
      const ground = floor(x, z)
      const rest = ground + hover
      if (ball && run && since < 0.48) {
        const t = since / 0.48
        ring.visible = true
        ring.position.set(ball.x, ground + 0.16, ball.z)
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
      mesh.position.y = rest + 0.045 * Math.sin(time * 2 + i)
      glow.scale.setScalar(2.36 + 0.28 * Math.sin(time * 3 + i))
    }
    if (selected !== undefined && !balls[selected].pickable) selected = undefined
    focus.visible = selected !== undefined
    if (selected !== undefined) {
      focus.position.copy(balls[selected].mesh.position)
      focus.scale.setScalar(reducedMotion.matches ? 1.94 : 1.94 + 0.1 * Math.sin(time * 5))
    }
  }
  return { update, pick, select }
}
