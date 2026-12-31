import * as T from 'three'
import { angle, distance, turn, forward, type Battle, type Fighter, type BattleEvent } from './combat'
import { buildCanyon } from './canyon'
import { Rig } from './rig'
import { Effects } from './effects'
import { pi } from './shapes'

const toScreen = new T.Vector3()

type Visual = { rig: Rig; label: HTMLDivElement; warning: T.Mesh }
export class View {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(50, 1, 0.1, 150)
  renderer: T.WebGLRenderer
  canyon = buildCanyon(this.scene)
  rigs = new Map<Fighter, Visual>()
  effects = new Effects()
  yaw = 0
  cameraHeading = 0
  private active = 0
  private scale = 1
  private slowFrames = 0
  private time = 0
  private near = 0
  private shake = 0
  private warningGeo = new T.RingGeometry(0.93, 1, 64)
  private warningMat = new T.MeshBasicMaterial({ color: 0xff3311, transparent: true, opacity: 0.92 })
  constructor(canvas: HTMLCanvasElement) {
    this.scene.add(this.effects)
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.BasicShadowMap
    this.resize()
    window.addEventListener('resize', () => this.resize())
  }

  private resize() {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.fov = 50 + Math.max(0, 1.3 - this.camera.aspect) * 22
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(
      Math.min(1.6, Math.max(1.2, devicePixelRatio), Math.sqrt(2600000 / (innerWidth * innerHeight))) *
        this.scale,
    )
    this.renderer.setSize(innerWidth, innerHeight)
  }

  private add(f: Fighter) {
    const rig = new Rig(f)
    const label = document.createElement('div')
    label.className = 'enemy ' + f.kind
    label.innerHTML = '<i></i><b></b><span></span>'
    if (f.kind !== 'hero') document.querySelector('#markers')!.append(label)
    const warning = new T.Mesh(this.warningGeo, this.warningMat)
    warning.rotation.x = -pi / 2
    this.rigs.set(f, { rig, label, warning })
    this.scene.add(rig.root, warning)
  }

  private follow(b: Battle, dt: number) {
    const p = b.player
    const aspect = this.camera.aspect
    const screen = Math.max(0, 1.35 - aspect)
    if (b.mode === 'ready') {
      this.active = 0
      this.near = 0
      this.yaw = 0
    }
    if (b.mode === 'playing') {
      this.active = T.MathUtils.damp(this.active, 1, 3, dt)
      if (b.target) {
        const delta = turn(this.yaw, angle(p, b.target))
        this.yaw += Math.sign(delta) * Math.min(Math.abs(delta) * (1 - Math.exp(-4 * dt)), dt * 3.5)
      }
    }
    // Shoulder offset keeps both silhouettes visible in close combat.
    const nearTurn = -(0.25 + 0.68 * this.near) * this.active * Math.min(1, aspect)
    this.cameraHeading = this.yaw + nearTurn
    const dir = forward(this.cameraHeading)
    const near = (this.near = T.MathUtils.damp(
      this.near,
      b.target ? Math.max(0, 1 - distance(p, b.target) / 7) : 0,
      6,
      dt,
    ))
    const range = 5.65 + this.active * (1.25 + near) + screen * 3.2
    const offset = (1 - this.active) * Math.min(1.45, aspect * 2.35) + this.active * 1.0 * Math.min(1, aspect)
    const pitch = 0.165 + this.active * (0.16 + near * 0.18) + screen * 0.014
    this.shake = Math.max(0, this.shake - dt * 0.79)
    this.camera.position.set(
      p.x - range * dir.x - offset * dir.z,
      3.18 + this.active * (1.67 + near * 1.86) + p.y * 0.48 + screen * 1.4,
      p.z - range * dir.z + offset * dir.x,
    )
    this.camera.position.x += this.shake * (Math.random() - 0.5)
    this.camera.position.y += this.shake * (Math.random() - 0.5)
    this.camera.rotation.set(-pitch, -this.cameraHeading, 0, 'YXZ')
    this.camera.updateMatrixWorld()
    this.canyon(this.time, this.cameraHeading, pitch, this.camera)
  }

  effect(e: BattleEvent) {
    this.effects.trigger(e, this.camera)
    if (e.name === 'hurt' || e.name === 'burst') this.shake = 0.24
    if (e.name === 'strike') this.shake = 0.105
    if (e.name === 'wave') this.yaw = 0
  }

  draw(b: Battle, dt: number) {
    // Reduce fill rate on slow GPUs during combat without downscaling the HUD.
    if (dt > 0.046) this.slowFrames = Math.min(12, this.slowFrames + 1)
    else this.slowFrames = Math.max(0, this.slowFrames - 1)
    const scale =
      b.mode === 'ready'
        ? 1
        : this.slowFrames > 6
          ? Math.min(0.62, Math.sqrt(320000 / (innerWidth * innerHeight)))
          : this.scale
    if (scale !== this.scale) {
      this.scale = scale
      this.resize()
    }
    this.effects.tick(dt, b.shots)
    this.time += dt
    this.follow(b, dt)
    const fighters = [b.player, ...b.enemies]
    for (const [f, { rig, label, warning }] of this.rigs) {
      if (!fighters.includes(f)) {
        this.scene.remove(rig.root, warning)
        rig.dispose()
        label.remove()
        this.rigs.delete(f)
      }
    }
    for (const f of fighters) {
      if (!this.rigs.has(f)) this.add(f)
      const { rig, label, warning } = this.rigs.get(f)!
      rig.animate(f, this.time, dt, f === b.player && !!b.dash)
      warning.visible = !!f.windup
      if (f === b.player) continue
      warning.position.set(f.x, 0.046, f.z)
      warning.scale.setScalar(f.kind === 'chief' ? 3.9 : f.kind === 'guard' ? 2.5 : 0.97)
      toScreen.set(f.x, f.size * 2.84, f.z).project(this.camera)
      label.hidden = Math.abs(toScreen.z) > 1 || Math.abs(toScreen.x) > 1.05
      label.style.transform =
        'translate(' +
        Math.round(((toScreen.x + 1) * innerWidth) / 2) +
        'px,' +
        Math.round(((1 - toScreen.y) * innerHeight) / 2) +
        'px) translate(-50%,-100%)'
      label.classList.toggle('target', f === b.target)
      label.classList.toggle('alert', !!f.windup)
      label.style.setProperty('--hp', (100 * f.hp) / f.maxHp + '%')
    }
    this.renderer.render(this.scene, this.camera)
  }
}
