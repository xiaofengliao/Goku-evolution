import * as T from 'three'
import { charge } from './techniques'
import { character } from '../goku/motion'
import { clamp, floor, trees, type Point } from './map'
import { horizontalScale } from './pace'
import { ankleHeight, Gait } from './gait'

const { sin, cos, hypot, sqrt, atan2, acos, min, max } = Math
const rotation = new T.Quaternion()
const footAngles = new T.Euler(0, 0, 0, 'YXZ')
const bend = (n: number) => acos(clamp(n, -1, 1))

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
  private gait: Gait
  private readonly scale: number
  private mat = (this.root.getObjectByName('Spine_surface') as T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>)
    .material
  constructor(scale = 1) {
    this.scale = scale
    this.root.scale.setScalar(scale)
    this.gait = new Gait(scale)
  }
  reset(yaw?: number) {
    this.gait = new Gait(this.scale)
    if (yaw !== undefined) this.gait.yaw = yaw
  }
  update(
    p: Point,
    dx: number,
    dz: number,
    dt: number,
    time: number,
    remaining = Infinity,
    target?: Point,
    charging?: number,
    shot?: number,
  ) {
    if (target) {
      const face = atan2(p.x - target.x, p.z - target.z)
      if (this.gait.yaw !== face) {
        this.reset(face)
      }
    }
    const gait = this.gait
    // Keep the rig and its IK dimensions in model units, including planted
    // feet. Navigation, terrain, and splash effects use world coordinates.
    const k = this.scale
    const local = { x: p.x / k, z: p.z / k }
    gait.update(local, dx / k, dz / k, dt, remaining / k, horizontalScale(p, -dx, -dz))
    const { activity: f, run, yaw } = gait
    const stride = gait.stride * f,
      breath = sin(time * 3.1)
    this.root.position.set(p.x, floor(p.x, p.z), p.z)
    this.root.rotation.y = yaw
    const shift = gait.weightShift
    this.hips.position.x = gait.sway + shift.x * cos(yaw) - shift.z * sin(yaw)
    this.hips.position.z = shift.x * sin(yaw) + shift.z * cos(yaw)
    this.hips.rotation.y = 0.12 * stride
    this.torso.rotation.set(-(0.08 + 0.21 * run) * f - 0.015 * breath, -0.24 * stride, 0.021 * stride)
    this.head.rotation.x = 0.21 + (0.065 + 0.15 * run) * f + 0.017 * sin(time * 2.3)
    this.head.rotation.y = 0.082 * (1 - f) * sin(time * 1.43) + 0.12 * stride
    this.placeLegs(local)
    for (const [i, [thigh, , , arm, elbow, belt]] of this.limbs.entries()) {
      const side = i ? 1 : -1,
        step = stride * side
      arm.rotation.set(
        -step * (0.28 + 0.22 * run) - (0.08 + 0.16 * run) * f,
        0,
        side * (0.17 + 0.052 * f + 0.023 * breath),
      )
      elbow.rotation.x = 0.105 + f * (0.32 + 0.55 * run) - 0.08 * step
      if (charging !== undefined) {
        const thrust = T.MathUtils.smoothstep(charging, charge - 0.16, charge + 0.04)
        this.torso.rotation.y = 0.55 * (1 - thrust)
        this.torso.rotation.x = -0.07 - 0.18 * thrust
        this.head.rotation.y = -this.torso.rotation.y
        arm.rotation.set(0.14 + 1.41 * thrust, side * 0.37, -side * 0.11)
        elbow.rotation.x = 1.84 - 1.65 * thrust
      } else if (shot !== undefined) {
        // A quick one-handed release. Let the arm settle as the orb hits.
        const extend = 1 - T.MathUtils.smoothstep(shot, 0.38, 1)
        this.torso.rotation.y = 0.32 * extend
        this.head.rotation.y = -this.torso.rotation.y
        arm.rotation.set(0.5 + (i ? 1.03 : 0.03) * extend, side * 0.16, side * 0.21)
        elbow.rotation.x = i ? 1.2 - 1.04 * extend : 1.48
      } else if (target) {
        // Alternate shoulders while the other arm stays in guard.
        const beat = sin(3 * Math.PI * time)
        const thrust = max(0, side * beat) ** 2
        this.torso.rotation.y = 0.29 * beat
        this.torso.rotation.x = -0.12 - 0.1 * beat ** 2
        this.head.rotation.y = -this.torso.rotation.y
        arm.rotation.set(0.79 + 0.74 * thrust, side * 0.14, side * 0.18)
        elbow.rotation.x = 1.63 - 1.46 * thrust
      }
      belt.rotation.set(
        0.08 * sin(time * 1.9 + i) + f * max(0.17, thigh.rotation.x),
        0,
        0.13 * sin(time * 1.54 + i) + 0.2 * step,
      )
    }
    let shade = 0
    for (const t of trees) {
      if (Math.abs(p.x - t.x) > 5 || Math.abs(p.z - t.z) > 4) continue
      const distance = hypot(p.x - t.x - 1.23 * t.size, p.z - t.z + 0.56 * t.size)
      shade = max(shade, 1 - T.MathUtils.smoothstep(distance, t.size, 2.48 * t.size))
    }
    this.mat.color.setRGB(1 - 0.37 * shade, 1 - 0.26 * shade, 1 - 0.068 * shade)
    const hit = gait.touchdown
    return hit && { ...hit, x: hit.x * k, y: hit.y * k, z: hit.z * k }
  }
  private placeLegs(p: Point) {
    const { feet, yaw, compression, run } = this.gait
    const hip = this.hips.position
    const twist = yaw + this.hips.rotation.y
    // Derive hip height from leg extension. Leave a small bend at full support
    // so the knee never snaps into a locked position.
    const cosKnee = cos(0.145 + compression)
    // Limit the rise of the hips as steps get faster.
    const ground = this.root.position.y / this.scale
    let pelvis = ground + 1.115 - 0.05 * run ** 2
    // Transform the ankle targets into the hip frame before choosing pelvis height.
    for (const [i, [thigh, knee, foot]] of this.limbs.entries()) {
      const boot = feet[i]
      const x = boot.x - p.x - hip.x * cos(yaw) - hip.z * sin(yaw),
        z = boot.z - p.z + hip.x * sin(yaw) - hip.z * cos(yaw)
      const lateral = x * cos(twist) - z * sin(twist) - thigh.position.x
      const along = z * cos(twist) + x * sin(twist)
      // Keep the toe clear of the ground while the heel is raised.
      const y = boot.y + ankleHeight(boot.pitch)
      const upper = -knee.position.y,
        lower = -foot.position.y
      const reachSquared = upper ** 2 + lower ** 2 + 2 * upper * lower * cosKnee
      const height = sqrt(max(0.49, reachSquared - lateral * lateral - along * along))
      pelvis = min(pelvis, y + height - thigh.position.y)
      this.targets[i].set(lateral, y - thigh.position.y, along)
    }
    hip.y = pelvis - ground
    for (const [i, [thigh, knee, foot]] of this.limbs.entries()) {
      const target = this.targets[i]
      target.y -= pelvis
      const upper = -knee.position.y,
        lower = -foot.position.y
      const d = max(0.001, target.length())
      // Resolve abduction first, then solve the two-link chain in the knee plane.
      const lift = bend((upper * upper + d * d - lower * lower) / (2 * upper * d))
      thigh.rotation.set(
        atan2(-target.z, hypot(target.x, target.y)) + lift,
        0,
        atan2(target.x, -target.y),
        'ZXY',
      )
      knee.rotation.x = -bend((d * d - upper * upper - lower * lower) / (2 * upper * lower))
      // Cancel the parent rotations so a planted sole retains its world heading.
      knee.getWorldQuaternion(rotation)
      foot.quaternion
        .setFromEuler(footAngles.set(feet[i].pitch, feet[i].yaw, 0, 'YXZ'))
        .premultiply(rotation.invert())
    }
  }
  private targets = [new T.Vector3(), new T.Vector3()]
}
