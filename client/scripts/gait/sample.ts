import { spawn } from '../../src/island/plan'
import { Group, Vector3, type Object3D } from 'three'
import { Pace } from '../../src/island/pace'
import { Walker } from '../../src/island/walker'

const { atan2, sin, cos, PI, abs } = Math
export const degrees = 180 / PI
export const delta = (a: number, b: number) => atan2(sin(b - a), cos(b - a))
export const fps = 60
const dt = 1 / (fps * 2)
// Use the flat foundation under the cottage without its collision shape.
// At 60 fps the island controller advances twice per rendered frame.
const free = { valid: () => true }
const start = 72 // 0.60 s at 120 Hz
const direction = (angle: number) => [cos(angle), sin(angle)]
const reverse = (interval: number) => (t: number) => [
  t < start || Math.floor((t - start) / interval) % 2 ? 1 : -1,
  0,
]
export const cases = [
  { name: '直走与停步', x: 6.7, z: -2.6, duration: 102, input: (t: number) => [t < 158 ? 1 : 0, 0] },
  { name: '左右折返', x: 8.05, z: -2.6, duration: 144, input: reverse(48) },
  { name: '快速交替', x: 8.05, z: -2.6, duration: 126, input: reverse(30) },
  {
    name: '直角转弯',
    x: 7.4,
    z: -3.8,
    duration: 100,
    input: (t: number) => (t < start ? [1, 0] : [0, t < 148 ? 1 : 0]),
  },
  {
    name: '八方向绕圈',
    x: 7.65,
    z: -3.8,
    duration: 156,
    input: (t: number) => {
      const step = t < start ? 0 : 1 + Math.floor((t - start) / 30)
      return direction((step * PI) / 4).map(Math.round)
    },
  },
  {
    name: '连续弧线',
    x: 7.17,
    z: -3.87,
    duration: 156,
    input: (t: number) => direction((Math.max(0, t - start + 1) * PI) / 120),
  },
  {
    name: '冲刺与停步',
    x: 6.7,
    z: -2.6,
    duration: 82,
    input: (t: number) => [t < 104 ? 1 : 0, 0],
    fast: true,
  },
]
export const joints = [
  'Hips',
  'Head',
  'UpperArm_L',
  'UpperArm_R',
  'Forearm_L',
  'Forearm_R',
  'Thigh_L',
  'Thigh_R',
  'Shin_L',
  'Shin_R',
  'Foot_L',
  'Foot_R',
]
export function bones(root: Object3D) {
  const nodes: Object3D[] = []
  root.traverse((b) => {
    if (b instanceof Group) nodes.push(b)
  })
  return nodes
}
export function replay(nodes: Object3D[], pose: number[]) {
  nodes.forEach((b, i) => {
    b.position.fromArray(pose, 7 * i)
    b.quaternion.fromArray(pose, 7 * i + 3)
  })
  nodes[0].updateMatrixWorld(true)
}
const at = (node: Object3D, y = 0, z = 0) => new Vector3(0, y, z).applyMatrix4(node.matrixWorld)
const yaw = (l: Vector3, r: Vector3) => atan2(l.z - r.z, r.x - l.x)
const fwd = (a: number) => new Vector3(-sin(a), 0, -cos(a))
export function sample(index: number, mirrored = false) {
  const spec = cases[index],
    pace = new Pace(spec.fast ? undefined : 4),
    avatar = new Walker()
  const p = { x: spawn.x - 2.9 + (mirrored ? 18.6 - spec.x : spec.x), z: spawn.z - 1.04 + spec.z }
  const root = avatar.root
  const nodes = bones(root)
  const parts = joints.map((name) => root.getObjectByName(name)!)
  const leg = parts[8].position.length() + parts[10].position.length()
  const frames = []
  let dx = 0,
    dz = 0,
    travel = 0,
    landings = 0,
    heading = 0
  for (let tick = 0; tick <= spec.duration * 2; tick++) {
    if (tick) {
      const input = spec.input(tick - 1)
      dx = mirrored ? -input[0] : input[0]
      dz = input[1]
      if (dx || dz) heading = atan2(-dx, -dz)
      const step = pace.advance(p, dx, dz, [], free, dt)
      travel += Math.hypot(step.dx, step.dz)
      if (avatar.update(p, step.dx, step.dz, dt, tick * dt, step.remaining)) landings++
    } else avatar.update(p, 0, 0, 0, 0)
    if (tick % 2) continue
    root.updateMatrixWorld(true)
    if (abs(root.position.y - 0.19) > 1e-5) throw Error('Replay left the flat test patch')
    const points = parts.map((b) => at(b))
    const [hips, , ls, rs, , , lh, rh, lk, rk, la, ra] = points
    const pelvis = yaw(lh, rh),
      shoulder = yaw(ls, rs)
    const look = new Vector3(0, 0, -1).transformDirection(parts[1].matrixWorld)
    const face = atan2(-look.x, -look.z)
    // Match the boot extents from gait.ts. Measure the rendered rig, not its IK targets.
    const toes = [10, 11].map((i) => at(parts[i], -0.137, -0.27))
    const heels = [10, 11].map((i) => at(parts[i], -0.137, 0.106))
    const wrists = [4, 5].map((i) => at(parts[i], -0.34))
    const axis = fwd(heading)
    const forward = (v: Vector3) => v.clone().sub(hips).dot(axis) / leg
    const bend = (h: Vector3, k: Vector3, a: Vector3) => k.clone().sub(h).angleTo(a.clone().sub(k)) * degrees
    const width =
      ra
        .clone()
        .sub(la)
        .dot(new Vector3(cos(pelvis), 0, -sin(pelvis))) / leg
    frames.push({
      tick: tick / 2,
      heading,
      dx,
      dz,
      travel,
      leg,
      landings,
      points,
      wrists,
      toes,
      heels,
      pelvis,
      shoulder,
      face,
      width,
      hipHeight: (hips.y - 0.19) / leg,
      knees: [bend(lh, lk, la), bend(rh, rk, ra)],
      ankles: [forward(la), forward(ra)],
      hands: wrists.map(forward),
      pose: nodes.flatMap((b) => [...b.position.toArray(), ...b.quaternion.toArray()]),
    })
    landings = 0
  }
  return frames
}
export type Frame = ReturnType<typeof sample>[number]
export function metrics(frames: Frame[]) {
  return frames.map((f, i) => {
    const prev = frames[Math.max(0, i - 1)]
    const turn = delta(frames[Math.max(0, i - 6)].pelvis, f.pelvis) * degrees

    const toeTravel = f.toes.map((v, j) => (100 * v.distanceTo(prev.toes[j])) / f.leg)
    const heelTravel = f.heels.map((v, j) => (100 * v.distanceTo(prev.heels[j])) / f.leg)
    return {
      turn,
      head: delta(f.pelvis, f.face) * degrees,
      shoulder: delta(f.pelvis, f.shoulder) * degrees,
      slowToe: Math.min(...toeTravel),
      slowPoint: Math.min(...toeTravel, ...heelTravel),
      toeTravel,
      heelTravel,
    }
  })
}
