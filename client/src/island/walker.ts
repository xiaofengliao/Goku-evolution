import * as T from 'three'
import { character } from '../goku/motion'
import { floor, trees, type Point } from './map'

const { sin, cos, PI, max, hypot } = Math
export class Walker {
  root = character()
  private head = this.root.getObjectByName('Head')!
  private hips = this.root.getObjectByName('Hips')!
  private torso = this.root.getObjectByName('Spine')!
  private limbs = ['L', 'R'].map((s) =>
    ['Thigh', 'Shin', 'Foot', 'UpperArm', 'Forearm', 'Sash'].map((n) =>
      this.root.getObjectByName(n + '_' + s)!,
    ),
  )
  private phase = 0
  private blend = 0
  private mat = (
    this.root.getObjectByName('Spine_surface') as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>
  ).material
  private yaw = PI - 0.45
  constructor() {
    this.reset()
  }
  reset() {
    this.phase = this.blend = 0
    this.root.rotation.y = this.yaw = PI - 0.45
  }
  update(p: Point, dx: number, dz: number, dt: number, time: number) {
    const dist = hypot(dx, dz)
    if (dist > 0.00001) this.yaw = Math.atan2(-dx, -dz)
    const delta = this.yaw - this.root.rotation.y
    this.root.rotation.y += Math.atan2(sin(delta), cos(delta)) * (1 - Math.exp(-24 * dt))
    this.blend = T.MathUtils.damp(this.blend, dist > 0.0001 ? 1 : 0, 19, dt)
    this.phase += dist * 2.86
    const f = this.blend,
      phase = this.phase
    const breathe = sin(time * 3.1)
    this.root.position.set(p.x, floor(p.x, p.z), p.z)
    this.hips.position.y = 1.104 - 0.09 * f + 0.054 * f * Math.abs(sin(phase))
    this.hips.rotation.y = sin(phase) * 0.13 * f
    this.torso.rotation.set(-0.22 * f - 0.015 * breathe, -0.31 * sin(phase) * f, 0.028 * f * cos(phase))
    this.head.rotation.x = 0.21 + 0.16 * f + 0.017 * sin(time * 2.3)
    this.head.rotation.y = 0.082 * (1 - f) * sin(time * 1.43)
    for (const [i, [thigh, knee, foot, arm, elbow, belt]] of this.limbs.entries()) {
      const side = i ? 1 : -1,
        step = sin(phase) * side
      thigh.rotation.set((0.22 + 0.72 * step) * f, 0, side * (0.162 - 0.082 * f))
      knee.rotation.x = -(0.34 + 0.96 * max(0, side * cos(phase))) * f
      foot.rotation.set(
        -(thigh.rotation.x + knee.rotation.x) * (1 - 0.63 * f),
        -0.18 * side,
        -thigh.rotation.z,
      )
      arm.rotation.set(-step * 0.89 * f - 0.1 * f, 0, side * (0.17 + 0.052 * f + 0.023 * breathe))
      elbow.rotation.x = 0.105 + f * (0.84 - 0.16 * step)
      belt.rotation.set(
        0.08 * sin(time * 1.9 + i) + f * max(0.17, thigh.rotation.x),
        0,
        0.13 * sin(time * 1.54 + i) + 0.2 * f * step,
      )
    }
    // Plant the lowest boot sole without shifting the underlying map position.
    let lowest = Infinity
    for (const limbs of this.limbs) {
      const ankle = limbs[2]
      ankle.updateWorldMatrix(true, false)
      const m = ankle.matrixWorld.elements
      lowest = Math.min(lowest, m[13] - 0.131 * m[5] - 0.082 * m[9] - hypot(0.11 * m[5], 0.188 * m[9]))
    }
    this.hips.position.y += T.MathUtils.clamp(this.root.position.y - lowest + 0.008, 0, 0.13)
    // Keep the cel colors while picking up cool shade below the canopy.
    let shade = 0
    for (const t of trees) {
      const distance = hypot(p.x - t.x - 1.23 * t.size, p.z - t.z + 0.56 * t.size)
      shade = max(shade, 1 - T.MathUtils.smoothstep(distance, t.size, 2.48 * t.size))
    }
    this.mat.color.setRGB(1 - 0.37 * shade, 1 - 0.26 * shade, 1 - 0.068 * shade)
  }
}
