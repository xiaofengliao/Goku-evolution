import * as T from 'three'
import { orbImages, starCounts, type Stars } from './relics'
import { canvasMap, tau } from './shapes'
import type { Battle } from './combat'

// Project onto the two hemispheres so the stars stay regular when seen face-on.
// Keep the outside edge of the SVG (transparent padding) off the mesh.
const sphere = new T.SphereGeometry(0.5, 40, 24)
const { position, uv } = sphere.attributes
for (let i = 0; i < position.count; i++) {
  uv.setXY(i, 0.5 + 0.93 * position.getX(i), 0.5 + 0.93 * position.getY(i))
}

export function makeOrb(n: Stars, map = new T.TextureLoader().load(orbImages[n - 1])) {
  map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.48,
    roughness: 0.24,
  })
  const ball = new T.Mesh(sphere, material)
  ball.name = 'Dragon Ball ' + n
  return ball
}

export class Treasure extends T.Group {
  private age = 0
  private balls = starCounts.map((n) => makeOrb(n))
  constructor() {
    super()
    const glow = new T.SpriteMaterial({
      blending: T.AdditiveBlending,
      depthWrite: false,
      map: canvasMap(64, (c) => {
        const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
        g.addColorStop(0, '#fffc95')
        g.addColorStop(0.42, '#ffa204a8')
        g.addColorStop(1, '#ff6d0000')
        c.fillStyle = g
        c.fillRect(0, 0, 64, 64)
      }),
    })
    for (const ball of this.balls) {
      const halo = new T.Sprite(glow)
      halo.scale.setScalar(2.3)
      ball.add(halo)
      this.add(ball)
    }
  }
  update(b: Battle, dt: number, heading: number) {
    this.visible = !!b.intermission || b.mode === 'won'
    if (!this.visible) {
      this.age = 0
      return
    }
    this.age += dt
    const p = b.player
    this.position.set(p.x, p.y + 1.78, p.z)
    this.rotation.y = -heading
    const appear = T.MathUtils.smoothstep(this.age, 0.14, 0.62)
    const scale = b.intermission ? Math.min(appear, T.MathUtils.smoothstep(b.intermission, 0, 0.26)) : appear
    let i = 0
    for (const n of starCounts) {
      const ball = this.balls[n - 1]
      ball.visible = b.collected.has(n)
      if (!ball.visible) continue
      const a = (i++ / b.collected.size - 0.25) * tau + this.age * 1.7
      ball.position.set(
        1.95 * Math.cos(a) * appear,
        0.21 * Math.sin(a * 2) + 0.23 * appear,
        1.72 * Math.sin(a) * appear,
      )
      ball.rotation.y = 0.34 * Math.sin(a)
      ball.scale.setScalar(scale * 0.49)
    }
  }
}
