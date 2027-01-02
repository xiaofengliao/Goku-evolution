import * as T from 'three'
import { floor } from './map'
import { supplies, harvestSeconds, type Bottle, type SupplyKind } from './supplies'
import type { Expedition } from './exploration'
import type { ScenePick } from './picking'
import type { Walker } from './walker'

const size = (kind: SupplyKind) => (kind === 'spring' || kind === 'elixir' ? 1.34 : 1)
const palette = {
  water: { map: '#ffda38', glass: 0xffb200, light: 0x773100, gem: 0xd26907 },
  ki: { map: '#36ceff', glass: 0x049fee, light: 0x004477, gem: 0x106bbf },
  hp: { map: '#ff4b62', glass: 0xf2254a, light: 0x89091d, gem: 0xc6193c },
}
const tint = (kind: SupplyKind) => palette[supplies[kind].resource].map

// Same vial silhouette on the minimap, full map and divine view.
export function drawBottle(ctx: CanvasRenderingContext2D, kind: SupplyKind, x: number, y: number, r: number) {
  const scale = r * size(kind)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.lineWidth = 0.3
  ctx.strokeStyle = '#162832'
  ctx.lineJoin = 'round'
  ctx.fillStyle = tint(kind)
  ctx.beginPath()
  ctx.moveTo(-0.4, -1.34)
  ctx.lineTo(0.4, -1.34)
  ctx.arc(0, 0.22, 1, -1.1, Math.PI + 1.1)
  ctx.closePath()
  ctx.stroke()
  ctx.fill()
  ctx.fillStyle = '#fff5cf'
  ctx.fillRect(-0.42, -1.34, 0.84, 0.4)
  if (supplies[kind].resource === 'hp') {
    ctx.fillRect(-0.18, -0.4, 0.36, 1.2)
    ctx.fillRect(-0.6, 0.02, 1.2, 0.36)
  } else ctx.fillRect(-0.58, -0.18, 0.29, 0.5)
  ctx.restore()
}

function model(kind: SupplyKind) {
  const resource = supplies[kind].resource
  const colors = palette[resource]
  const group = new T.Group()
  const lacquer = (color: number | string) =>
    new T.MeshPhongMaterial({ color, shininess: 65, specular: 0xfffbea })
  const gold = lacquer(0xf5a644)
  const rim = lacquer(0xfff3c2)
  const liquid = new T.MeshPhongMaterial({
    color: colors.glass,
    emissive: colors.light,
    specular: 0xffffff,
    shininess: 35,
  })
  // Broad shoulders and a short neck keep the bottle readable from above.
  const profile = [
    [0, -0.41],
    [0.22, -0.41],
    [0.32, -0.36],
    [0.405, -0.21],
    [0.435, -0.03],
    [0.416, 0.12],
    [0.34, 0.25],
    [0.15, 0.36],
    [0.14, 0.5],
    [0, 0.5],
  ]
  const body = new T.Mesh(
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      24,
    ),
    liquid,
  )
  group.add(body)
  function band(y: number, r: number, h: number, mat: T.Material) {
    const part = new T.Mesh(new T.CylinderGeometry(r, r * 0.94, h, 24), mat)
    part.position.y = y
    group.add(part)
  }
  band(-0.39, 0.27, 0.074, gold)
  band(0.4, 0.202, 0.11, gold)
  band(0.49, 0.21, 0.08, rim)
  band(0.605, 0.145, 0.16, lacquer(0xbd5830))
  const gem = new T.MeshBasicMaterial({ color: colors.gem })
  const healing = resource === 'hp'
  const label = new T.Mesh(new T.SphereGeometry(healing ? 0.19 : 0.152, 16, 10), healing ? gem : rim)
  label.scale.z = 0.36
  label.position.set(0, 0, 0.419)
  group.add(label)
  if (healing) {
    for (const rotation of [0, Math.PI / 2]) {
      const bar = new T.Mesh(new T.BoxGeometry(0.078, 0.28, 0.032), rim)
      bar.position.set(0, 0, 0.49)
      bar.rotation.z = rotation
      group.add(bar)
    }
  } else {
    const emblem = new T.Mesh(new T.OctahedronGeometry(0.1), gem)
    emblem.position.set(0, 0, 0.47)
    emblem.scale.set(0.79, 1.18, 0.32)
    group.add(emblem)
  }
  const gleam = new T.Mesh(new T.SphereGeometry(0.065, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff }))
  gleam.position.set(-0.24, 0.165, 0.3)
  gleam.scale.y = 1.6
  group.add(gleam)
  return group
}

export function islandBottles(scene: T.Scene, samples: Bottle[]) {
  const models = { water: model('dew'), ki: model('tonic'), hp: model('remedy') }
  const items = samples.map(({ kind }) => {
    const group = models[supplies[kind].resource].clone()
    group.visible = false
    scene.add(group)
    return group
  })
  const ring = new T.Mesh(
    new T.RingGeometry(0.64, 0.7, 40).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }),
  )
  ring.renderOrder = 6
  scene.add(ring)
  function update(time: number, run?: Expedition, palms?: Walker['palms']) {
    ring.visible = false
    for (const [i, group] of items.entries()) {
      const bottle = run?.bottles[i]
      group.visible = !run || (!!bottle?.seen?.live && bottle.state === 'ground')
      if (!group.visible) continue
      const { x, z, kind } = bottle ?? samples[i]
      const base = floor(x, z)
      const k = size(kind)
      group.position.set(x, base + 0.56 * k + 0.038 * Math.sin(time * 2 + i), z)
      group.scale.setScalar(k)
      if (run && bottle && run.pickupTarget === bottle) {
        ring.visible = true
        ring.position.set(x, base + 0.14, z)
        ring.material.color.set(tint(kind))
        ring.scale.setScalar(k * (1 + 0.08 * Math.sin(time * 4)))
        if (run.pickup && palms) {
          const grasp = palms.weight * T.MathUtils.smoothstep(run.pickup.seconds / harvestSeconds, 0.17, 0.46)
          group.position.lerp(palms.center, grasp)
          group.scale.setScalar(k * (1 - grasp) + 0.52 * grasp)
        }
      }
    }
  }
  function pick(picker: ScenePick) {
    for (const [index, group] of items.entries())
      if (group.visible)
        picker.consider({ kind: 'supply', index }, group, group.position, 0.49 * group.scale.x)
  }
  return { update, pick }
}
