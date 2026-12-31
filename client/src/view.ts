import * as T from 'three'
import {
  threatRadius,
  windupTime,
  perfectWindow,
  angle,
  distance,
  turn,
  forward,
  type Battle,
  type Fighter,
  type BattleEvent,
} from './combat'
import { buildTournament } from './tournament'
import { buildCanyon } from './canyon'
import { Treasure } from './treasure'
import { Rig } from './rig'
import { Effects } from './effects'
import { pickup } from './hud'
import { orbImages } from './relics'
import { pi } from './shapes'

const toScreen = new T.Vector3()

type Visual = { rig: Rig; label: HTMLDivElement; warning: T.Mesh }
export class View {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(50, 1, 0.1, 150)
  renderer: T.WebGLRenderer
  private stage = this.createStage(buildTournament)
  private alternate?: ReturnType<View['createStage']>
  tournament = true

  private createStage(build: typeof buildCanyon) {
    const world = new T.Scene()
    const update = build(world)
    return { world, update }
  }

  private mountStage() {
    const { world } = this.stage
    this.scene.add(world)
    this.scene.background = world.background
    this.scene.fog = world.fog
  }

  switchStage() {
    this.scene.remove(this.stage.world)
    const next = this.alternate ?? this.createStage(buildCanyon)
    this.alternate = this.stage
    this.stage = next
    this.tournament = !this.tournament
    this.mountStage()
  }
  rigs = new Map<Fighter, Visual>()
  effects = new Effects()
  private treasure = new Treasure()
  cameraHeading = 0
  private active = 0
  private lowResolution = false
  private slowFrames = 0
  private time = 0
  private near = 0
  private warningGeo = new T.RingGeometry(0.93, 1, 64)
  private warningMat = new T.MeshBasicMaterial({ color: 0xff3311, transparent: true, opacity: 0.92 })
  private timingMat = new T.MeshBasicMaterial({
    color: 0xffaa47,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  })
  private perfectMat = new T.MeshBasicMaterial({
    color: 0xfff6ac,
    transparent: true,
    opacity: 0.97,
    depthWrite: false,
  })
  constructor(canvas: HTMLCanvasElement) {
    this.mountStage()
    this.scene.add(this.effects, this.treasure)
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
      Math.min(
        1.6,
        Math.max(1.2, devicePixelRatio),
        Math.sqrt((this.lowResolution ? 380000 : 2600000) / (innerWidth * innerHeight)),
      ),
    )
    this.renderer.setSize(innerWidth, innerHeight)
  }

  private add(f: Fighter) {
    const rig = new Rig(f)
    const label = document.createElement('div')
    label.className = 'enemy ' + f.kind
    label.innerHTML = '<i></i><b></b><span></span>'
    if (f.orb) label.innerHTML += `<img alt="${f.orb}星球" src="${orbImages[f.orb - 1]}" />`
    if (f.kind !== 'hero') document.querySelector('#markers')!.append(label)
    const warning = new T.Mesh(this.warningGeo, this.warningMat)
    warning.rotation.x = -pi / 2
    if (f.kind !== 'archer') warning.add(new T.Mesh(this.warningGeo, this.timingMat))
    this.rigs.set(f, { rig, label, warning })
    this.scene.add(rig.root, warning)
  }

  private focus = new T.Vector3()
  private snap = true
  private impulse = 0
  private hand = 1
  private zoom = 0
  private sprint = 0
  private follow(b: Battle, dt: number) {
    const p = b.player,
      aspect = this.camera.aspect
    const screen = Math.max(0, 1.35 - aspect)
    const ready = b.mode === 'ready'
    if (ready || this.snap) {
      this.active = this.near = this.zoom = this.sprint = this.impulse = this.cameraHeading = 0
      this.focus.set(p.x, p.y, p.z)
      this.snap = false
    }
    const damp = T.MathUtils.damp
    if (!ready) {
      this.active = damp(this.active, 1, 4, dt)
      // Absorb short root-motion impulses without leaving the player behind.
      this.focus.x = damp(this.focus.x, p.x, 18, dt)
      this.focus.z = damp(this.focus.z, p.z, 18, dt)
      this.focus.y = damp(this.focus.y, p.y, 10, dt)
    }
    const proximity = b.target ? 1 - T.MathUtils.smoothstep(distance(p, b.target), 1.55, 7.2) : 0
    this.near = damp(this.near, ready ? 0 : proximity, 5, dt)
    const active = this.active,
      near = this.near
    // Movement is relative to the camera. Orbiting here while the stick is
    // held would turn straight runs into circles around the current target.
    if (!ready && b.target && !b.stop && !b.freeMovement) {
      const shoulder = (0.28 + 0.78 * near) * active * Math.min(1, aspect)
      const delta = turn(this.cameraHeading, angle(p, b.target) - shoulder)
      const limit = dt * (p.attack ? 5 : 2.6)
      this.cameraHeading += T.MathUtils.clamp(delta * (1 - Math.exp(-5.5 * dt)), -limit, limit)
    }
    const dir = forward(this.cameraHeading)
    const range = 5.65 + active * (1.15 + 0.18 * near) + screen * 3.2
    const offset =
      (1 - active) * Math.min(1.45, aspect * 2.35) + active * (1 + 0.12 * near) * Math.min(1, aspect)
    const pitch = 0.165 + active * (0.145 + near * 0.08) + screen * 0.014
    const rushing = b.dash || (p.attack && !p.connected && p.contact > 0.18)
    this.sprint = damp(this.sprint, rushing ? 1 : 0, 16, dt)
    this.zoom = damp(this.zoom, active * (-0.9 - near * 1.6) + this.sprint * 5 - this.impulse * 2.7, 24, dt)
    this.camera.fov = 50 + Math.max(0, 1.3 - aspect) * 22 + this.zoom
    this.camera.updateProjectionMatrix()
    // One decaying, directional kick per contact instead of frame noise.
    const recoil = this.impulse * Math.sin(this.impulse * 9)
    this.camera.position.set(
      this.focus.x - range * dir.x - offset * dir.z + recoil * 0.11 * this.hand,
      3.18 + active * (1.39 + near * 0.59) + this.focus.y * 0.46 + screen * 1.4 + recoil * 0.093,
      this.focus.z - range * dir.z + offset * dir.x,
    )
    this.camera.rotation.set(-pitch, -this.cameraHeading, recoil * 0.017 * this.hand, 'YXZ')
    this.impulse *= Math.exp(-dt * 11)
    this.camera.updateMatrixWorld()
    this.stage.update(this.time, this.cameraHeading, pitch, this.camera)
  }

  effect(e: BattleEvent) {
    this.effects.trigger(e, this.camera)
    if (e.name === 'kill' && e.value) {
      toScreen.set(e.x, e.y + 0.9, e.z).project(this.camera)
      pickup(
        e.value,
        ((1 + T.MathUtils.clamp(toScreen.x, -1, 1)) * innerWidth) / 2,
        ((1 - T.MathUtils.clamp(toScreen.y, -1, 1)) * innerHeight) / 2,
      )
    }
    if (e.name === 'punch') this.hand = e.value === 2 ? -1 : 1
    if (e.name === 'hurt' || e.name === 'strike' || e.name === 'burst') {
      const power = e.heavy || e.name === 'burst' ? 1 : e.name === 'hurt' ? 0.72 : 0.43
      this.impulse = Math.max(this.impulse, power)
    }
    if (e.name === 'wave') this.snap = true
  }
  draw(b: Battle, dt: number) {
    // Reduce fill rate on slow GPUs during combat without downscaling the HUD.
    if (dt > 0.046) this.slowFrames = Math.min(12, this.slowFrames + 1)
    else this.slowFrames = Math.max(0, this.slowFrames - 1)
    const low = b.mode !== 'ready' && (this.slowFrames > 5 || this.lowResolution)
    if (low !== this.lowResolution) {
      this.lowResolution = low
      this.resize()
    }
    this.effects.tick(dt, b.shots)
    const motion = b.stop > 0 ? 0 : dt
    this.time += motion
    this.follow(b, dt)
    this.treasure.update(b, dt, this.cameraHeading)
    const fighters = [b.player, ...b.enemies, ...b.fallen]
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
      rig.animate(f, this.time, motion, f === b.player && !!b.dash, f === b.player && b.backstep)
      warning.visible = !!f.windup
      if (f === b.player) continue
      if (!f.hp) {
        label.hidden = true
        continue
      }
      warning.position.set(f.x, 0.046, f.z)
      warning.scale.setScalar(threatRadius(f))
      const timer = warning.children[0] as T.Mesh | undefined
      if (timer && f.windup) {
        timer.scale.setScalar(1 - f.windup / windupTime(f))
        timer.material = f.windup <= perfectWindow ? this.perfectMat : this.timingMat
      }
      toScreen.set(f.x, f.y + f.size * 2.84, f.z).project(this.camera)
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
