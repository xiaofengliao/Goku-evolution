import * as T from 'three'
import { forward, type BattleEvent, type Projectile } from './combat'
import { canvasMap, pi } from './shapes'

type Effect = { elapsed: number; duration: number; obj: T.Object3D; update: (u: number) => void }
const ring = new T.RingGeometry(0.91, 1, 64)
const streak = new T.OctahedronGeometry(1)
const orb = new T.SphereGeometry(1, 16, 10)
const white = new T.MeshBasicMaterial({ color: 0xffffff })
const glowMap = canvasMap(128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.3, '#ffffffee')
  g.addColorStop(0.59, '#ffffff66')
  g.addColorStop(1, '#ffffff00')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
function flare(color: number) {
  const sprite = new T.Sprite(
    new T.SpriteMaterial({ map: glowMap, color, transparent: true, depthWrite: false }),
  )
  sprite.scale.setScalar(1.8)
  return sprite
}
const shotColors = [0x00ddff, 0xff2249]
const skins = shotColors.map((color) => new T.MeshBasicMaterial({ color }))
const fragments = [0xffaf16, 0xfff7ce, 0xff5226, 0xa043ff, 0x36efff].map(
  (color) => new T.MeshBasicMaterial({ color }),
)
const up = new T.Vector3(0, 1, 0)

// A short ink-edged flash marks the actual contact, distinct from a missed swing.
const contactMap = canvasMap(384, (c) => {
  c.translate(192, 192)
  for (const [color, scale] of [
    ['#9e2610', 1],
    ['#ff8c00', 0.94],
    ['#ffed51', 0.83],
    ['#fffef4', 0.69],
  ] as const) {
    c.fillStyle = color
    c.beginPath()
    for (let i = 0; i < 36; i++) {
      const a = (i * pi) / 18
      const r =
        (i % 2 === 0 ? (i % 6 === 0 ? 190 : 80 + 31 * Math.sin(i * 17)) : 39 + 11 * Math.sin(i * 5)) * scale
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    c.fill()
  }
  c.strokeStyle = '#fff7b8'
  c.lineWidth = 5
  c.beginPath()
  c.arc(0, 0, 72, -0.4, 1.13)
  c.stroke()
})
function sweepGeometry(heavy: boolean) {
  const points: number[] = []
  const arc = heavy ? 3.5 : 1.93
  const at = (u: number, outer: boolean) => {
    const angle = arc * (u - 0.5)
    const r = (heavy ? 1.87 : 1.52) - (outer ? 0 : Math.sin(pi * u) ** 0.7 * (heavy ? 0.3 : 0.17))
    return [Math.sin(angle) * r, 0, -Math.cos(angle) * r]
  }
  for (let i = 0; i < 30; i++) {
    const a = i / 30,
      b = (i + 1) / 30
    points.push(
      ...at(a, true),
      ...at(b, true),
      ...at(a, false),
      ...at(b, true),
      ...at(b, false),
      ...at(a, false),
    )
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3))
}
const arcs = [sweepGeometry(false), sweepGeometry(true)]

export class Effects extends T.Group {
  private shots = new Map<Projectile, T.Group>()
  private active: Effect[] = []
  private animate(obj: T.Object3D, duration: number, update: Effect['update']) {
    this.add(obj)
    this.active.push({ obj, elapsed: 0, duration, update })
  }

  trigger(e: BattleEvent, camera: T.Camera) {
    const pos = new T.Vector3(e.x, e.y, e.z)
    const dir = forward(e.yaw)
    const hurt = e.name === 'hurt'
    if (hurt || e.name === 'strike') {
      pos.x -= dir.x * 0.39
      pos.z -= dir.z * 0.39
      const flash = new T.Sprite(
        new T.SpriteMaterial({
          map: contactMap,
          depthWrite: false,
          depthTest: false,
          transparent: true,
          rotation: Math.random() * pi,
          color: hurt ? 0xff9074 : 0xffffff,
        }),
      )
      flash.position.copy(pos)
      flash.renderOrder = 3
      this.animate(flash, e.heavy ? 0.195 : 0.128, (u) => {
        flash.scale.setScalar((e.heavy ? 2.85 : 1.86) * (0.67 + 0.57 * Math.sin(u * pi)))
        flash.material.opacity = 1 - u * u
        flash.material.rotation += 0.034
      })
      const point = pos.clone().project(camera)
      if (Math.abs(point.z) < 1) {
        const label = document.createElement('strong')
        label.className = 'number'
        label.textContent = (hurt ? '−' : '') + e.value
        label.style.left = (point.x + 1) * 50 + '%'
        label.style.top = (1 - point.y) * 50 + '%'
        if (hurt) label.style.color = '#ff5636'
        else if (e.heavy) {
          label.style.color = '#fffbed'
          label.style.fontSize = '2.74rem'
        }
        document.querySelector('#markers')!.append(label)
        const animation = label.animate(
          [
            { transform: 'translate(-50%, -85%) scale(.6)' },
            { transform: 'translate(-20%, -175%) scale(1.4)', offset: 0.26 },
            { transform: 'translate(20%, -310%) scale(1)', opacity: 0 },
          ],
          { duration: 630, easing: 'ease-out' },
        )
        animation.onfinish = () => label.remove()
      }
      if (hurt) document.getElementById('damage')!.animate([{ opacity: 1 }, { opacity: 0 }], 320)
    }
    if (e.name === 'punch') {
      const heavy = e.value === 3
      const side = e.value === 2 ? -1 : 1
      const slash = new T.Mesh(
        arcs[+heavy],
        new T.MeshBasicMaterial({
          color: heavy ? 0xffed80 : 0xfff8ce,
          transparent: true,
          side: T.DoubleSide,
          depthWrite: false,
        }),
      )
      slash.position.copy(pos)
      slash.position.y += heavy ? -0.12 : 0.12
      this.animate(slash, heavy ? 0.24 : 0.147, (u) => {
        slash.rotation.set(
          0.05,
          -e.yaw + side * (u - 0.32) * (heavy ? 2.46 : 1.6),
          side * (heavy ? 0.22 : -0.28),
          'YXZ',
        )
        slash.scale.setScalar(0.87 + u * 0.38)
        slash.material.opacity = (1 - u) ** 1.6
      })
      return
    }
    if (e.name === 'rush' || e.name === 'dash') {
      for (let i = 0; i < 12; i++) {
        const a = (i * pi) / 6
        const offset = 0.4 + Math.random() * 0.29
        const line = new T.Mesh(streak, fragments[i % 2 ? 1 : 4])
        line.quaternion.setFromUnitVectors(up, new T.Vector3(dir.x, 0, dir.z))
        const delay = Math.random() * 0.3
        this.animate(line, 0.26, (u) => {
          const distance = (u - delay) * 5
          line.position.set(
            e.x + distance * dir.x + dir.z * Math.cos(a) * offset,
            pos.y - 0.18 + Math.sin(a) * offset * 1.26,
            e.z + distance * dir.z - dir.x * Math.cos(a) * offset,
          )
          const w = 0.035 * (1 - u)
          line.scale.set(w, Math.sin(u * pi) * 1.6, w)
        })
      }
    }
    if (e.name === 'perfect') {
      const light = flare(0x39ffe5)
      light.position.copy(pos)
      this.animate(light, 0.32, (u) => {
        light.scale.setScalar(3 + u * 2)
        light.material.opacity = 0.9 * (1 - u)
      })
      return
    }
    if (e.name === 'charge') {
      const charge = flare(0xa35bff)
      charge.position.copy(pos)
      this.animate(charge, 0.158, (u) => {
        charge.scale.setScalar(5 * (1 - u))
        charge.material.opacity = 0.25 + u * 0.65
      })
      return
    }
    if (['burst', 'impact', 'jump', 'dash', 'land', 'rush'].includes(e.name)) {
      const burst = e.name === 'burst'
      const shock = new T.Mesh(
        ring,
        new T.MeshBasicMaterial({
          color: burst ? 0xe799ff : e.name === 'impact' ? 0xff3a19 : 0xfff9c9,
          transparent: true,
          depthWrite: false,
        }),
      )
      shock.rotation.x = -pi / 2
      shock.position.set(e.x, 0.15, e.z)
      this.animate(shock, burst ? 0.56 : 0.26, (u) => {
        shock.scale.setScalar(0.37 + u * (burst ? 9.63 : e.name === 'impact' ? e.value - 0.37 : 1.63))
        shock.material.opacity = 1 - u
      })
    }
    if (e.name === 'shot' || e.name === 'enemyShot') {
      pos.x += dir.x * 0.64
      pos.z += dir.z * 0.64
    }
    if (['wave', 'won', 'lost'].includes(e.name)) return
    const burst = e.name === 'burst',
      kill = e.name === 'kill',
      dust = ['dash', 'jump', 'rush', 'land'].includes(e.name)
    if (dust) pos.y = 0.22
    const light = flare(burst ? 0xb435ff : dust ? 0xffc787 : e.name === 'shot' ? 0x19dbff : 0xff8926)
    light.position.copy(pos)
    this.animate(light, burst ? 0.45 : 0.18, (u) => {
      light.scale.setScalar((1 - u) * (burst ? 9 : dust ? 0.84 : 2.8))
      light.material.opacity = 1 - u
    })
    const count = burst ? 38 : kill ? 18 : dust ? 7 : 12
    for (let i = 0; i < count; i++) {
      const v = new T.Vector3(
        Math.random() - 0.5,
        Math.random() - (dust ? 0.1 : 0.39),
        Math.random() - 0.5,
      ).normalize()
      const piece = new T.Mesh(
        streak,
        fragments[i % 2 === 0 ? 1 : burst ? 3 : e.name === 'shot' ? 4 : kill ? 2 : 0],
      )
      piece.quaternion.setFromUnitVectors(up, v)
      const range = (Math.random() + 0.68) * (burst ? 5 : kill ? 1.8 : 1.1)
      this.animate(piece, (kill || burst ? 0.58 : 0.28) * (0.68 + Math.random() * 0.55), (u) => {
        piece.position.copy(pos).addScaledVector(v, range * (1 - (1 - u) ** 2))
        piece.position.y -= u * u * 0.67
        piece.scale.set(0.07, (kill ? 0.17 : 0.41) * Math.sqrt(range), 0.07).multiplyScalar(1 - u)
      })
    }
  }

  tick(dt: number, shots: Projectile[]) {
    for (const [shot, model] of this.shots) {
      if (shots.includes(shot)) continue
      this.remove(model)
      this.shots.delete(shot)
      ;(model.children[2] as T.Sprite).material.dispose()
    }
    for (const s of shots) {
      if (!this.shots.has(s)) {
        const model = new T.Group()
        const core = new T.Mesh(orb, white)
        core.scale.set(0.185, 0.44, 0.185)
        const trail = new T.Mesh(streak, skins[+s.hostile])
        trail.position.y = -0.5
        trail.scale.set(0.26, 0.91, 0.26)
        const light = flare(shotColors[+s.hostile])
        light.scale.setScalar(1.5)
        model.add(core, trail, light)
        model.quaternion.setFromUnitVectors(up, new T.Vector3(s.vx, s.vy, s.vz).normalize())
        this.shots.set(s, model)
        this.add(model)
      }
      this.shots.get(s)!.position.set(s.x, s.y, s.z)
    }
    this.active = this.active.filter((f) => {
      f.elapsed += !f.elapsed && dt < 1 ? Math.min(dt, 0.018) : dt
      if (f.elapsed < f.duration) {
        f.update(f.elapsed / f.duration)
        return true
      }
      this.remove(f.obj)
      if (f.obj instanceof T.Sprite) f.obj.material.dispose()
      if (f.obj instanceof T.Mesh && f.obj.geometry !== streak) {
        f.obj.material.dispose()
        // Ring, arc and streak geometry is shared by all attacks.
      }
      return false
    })
  }
}
