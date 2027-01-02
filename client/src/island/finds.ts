import * as T from 'three'
import { orbReticle, starCounts } from '../relics'
import { makeOrb } from '../treasure'
import { canvasMap } from '../shapes'
import { floor } from './map'
import { pickupSeconds, type Expedition } from './exploration'
import type { Walker } from './walker'
import type { ScenePick } from './picking'
import { orbs } from './plan'
import { orbDiameter, orbHeight as hover } from './view'

const heldDiameter = 0.49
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
    mesh.scale.setScalar(orbDiameter)
    mesh.castShadow = true
    const glow = new T.Sprite(light)
    glow.scale.setScalar(haloSize)
    mesh.add(glow)
    scene.add(mesh)
    return { mesh, glow, pickable: false }
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.88, 1, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffdc61, transparent: true, depthWrite: false, side: T.DoubleSide }),
  )
  scene.add(ring)
  function pick(pick: ScenePick) {
    for (const [index, { mesh, pickable }] of balls.entries())
      if (pickable) pick.consider({ kind: 'orb', index }, mesh, mesh.position, mesh.scale.x / 2)
  }
  function destination(i: number, run?: Expedition) {
    if (balls[i].pickable && (!run || (run.balls[i].state === 'ground' && run.balls[i].seen?.live)))
      return run?.balls[i] ?? orbs[i]
  }
  const release = new T.Vector3()
  let released: number | undefined
  function update(time: number, run?: Expedition, palms?: Walker['palms']) {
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
        // Finish at the hands, even if the player starts moving on the next frame.
        if (released !== i) {
          release.copy(palms?.center ?? mesh.position)
          released = i
        }
        const t = since / 0.48
        ring.visible = true
        ring.position.set(ball.x, ground + 0.16, ball.z)
        ring.scale.setScalar(0.23 + t * 1.9)
        ring.material.opacity = 1 - t
        mesh.visible = true
        mesh.position.copy(release)
        mesh.position.y += 1.6 * t
        mesh.scale.setScalar(heldDiameter * (1 - t * t))
        continue
      }
      if (released === i) released = undefined
      mesh.scale.setScalar(orbDiameter)
      mesh.position.x = x
      mesh.position.z = z
      mesh.position.y = rest + 0.045 * Math.sin(time * 2 + i)
      if (palms && run?.pickup && run.pickup.item === ball) {
        const grab = palms.weight * T.MathUtils.smoothstep(run.pickup.seconds / pickupSeconds, 0.17, 0.46)
        mesh.position.lerp(palms.center, grab)
        mesh.scale.setScalar(T.MathUtils.lerp(orbDiameter, heldDiameter, grab))
      }
      glow.scale.setScalar(haloSize + 0.32 * Math.sin(time * 3 + i))
    }
    if (selected !== undefined && !balls[selected].pickable && !run?.pickupTarget) selected = undefined
    focus.visible = selected !== undefined && balls[selected].pickable
    if (selected !== undefined && focus.visible) {
      const mesh = balls[selected].mesh
      focus.position.copy(mesh.position)
      const size = 2.23 * mesh.scale.x
      focus.scale.setScalar(reducedMotion.matches ? size : size * (1 + 0.05 * Math.sin(time * 5)))
    }
  }
  return { update, pick, select, destination }
}
