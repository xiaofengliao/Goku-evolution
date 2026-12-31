import * as T from 'three'
import { Fighter, turn } from './combat'
import { Shapes, pi, tau, type XYZ } from './shapes'

const ease = T.MathUtils.smoothstep
const approach = T.MathUtils.damp
const ink = '#141328',
  fabric = '#253253',
  dark = '#191d39',
  gold = '#ffaf1d',
  trim = '#ffe364'
const skin = '#f99b5c',
  red = '#f6261b',
  scarf = '#b71320',
  bone = '#fff3c2',
  cyan = '#47faff'
const steel = '#556488'
const part = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
  const node = new T.Group()
  parent.add(node)
  node.position.set(x, y, z)
  return node
}

function hair(s: Shapes) {
  s.loft(
    [
      [-0.13, 0.232, 0.177, 0, 0.11],
      [0.12, 0.312, 0.26, 0, 0.049],
      [0.25, 0.23],
    ],
    '#707da4',
    10,
  )
  // Tapered, swept locks with individual cool shadow facets.
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 11; i++) {
      const a = (i * tau) / 11 + 0.2 + layer * 0.27,
        x = Math.sin(a),
        z = Math.cos(a)
      const r = 0.225 - layer * 0.054
      const extent = 0.38 + Math.sin(i * 12.23 + layer) * 0.064
      const h = -0.02 + layer * 0.108 + Math.max(0, -z) * 0.134
      const base: XYZ = [x * r, h - 0.058, z * r]
      const peak: XYZ = [
        x * extent * (1 - layer * 0.21) - 0.066,
        h + 0.07 + 0.13 * layer + 0.1 * z + 0.055 * Math.sin(i * 36),
        z * extent + 0.057 + layer * 0.035,
      ]
      const l: XYZ = [x * (r + 0.04) - z * 0.118, h + 0.13, z * (r + 0.04) + x * 0.118]
      const right: XYZ = [l[0] + z * 0.236, l[1], l[2] - x * 0.236]
      const mid: XYZ = [x * (r + 0.095), h + 0.045, z * (r + 0.095)]
      const tint = layer === 0 ? '#c8d7ef' : '#fffaff'
      s.face(l, peak, mid, tint)
      s.face(mid, peak, right, '#dceaff')
      s.face(base, l, mid, '#abbbe2')
      s.face(base, mid, right, '#a8b4d5')
      s.face(l, right, peak, '#fffaff')
    }
  }
  s.rod([0, 0.22, 0.03], [-0.16, 0.57, 0.2], 0.19, 0.004, '#f9fcff', 7)
}

function mask(s: Shapes, chief: boolean) {
  s.loft(
    [
      [-0.23, 0.13, 0.19, 0, -0.08],
      [-0.08, 0.275, 0.3, 0, -0.04],
      [0.16, 0.285, 0.29, 0, -0.04],
      [0.25, 0.15, 0.21],
    ],
    bone,
    8,
  )
  s.loft(
    [
      [-0.145, 0.29, 0.186, 0, 0.12],
      [0.18, 0.336, 0.28, 0, 0.09],
      [0.31, 0.23, 0.24, 0, 0.09],
    ],
    ink,
  )
  for (const a of [-1, 1]) {
    s.rod([a * 0.178, 0.13, -0.12], [a * 0.345, 0.28, -0.1], 0.135, 0.086, chief ? gold : red)
    s.rod([a * 0.345, 0.28, -0.1], [a * 0.36, 0.51, -0.12], 0.086, 0.002, chief ? trim : '#900d25')
    s.face([0.03 * a, -0.02, -0.329], [0.25 * a, 0.103, -0.26], [a * 0.16, -0.068, -0.328], ink)
    s.face([0.068 * a, -0.022, -0.334], [0.211 * a, 0.04, -0.29], [a * 0.136, -0.046, -0.335], '#ff211f')
    s.rod([a * 0.12, -0.095, -0.29], [a * 0.088, -0.254, -0.297], 0.058, 0, '#fffef2')
    s.rod([0, 0.11, -0.32], [a * 0.159, 0.21, -0.26], 0.038, 0.053, red)
  }
  s.loft(
    [
      [-0.198, 0.108, 0.055, 0, -0.25],
      [-0.1, 0.208, 0.06, 0, -0.273],
    ],
    ink,
    6,
  )
}

export class Rig {
  root = new T.Group()
  private hips = part(this.root, 0, 1.06)
  private torso = part(this.hips, 0, 0.045)
  private head = part(this.torso, 0, 1, -0.035)
  private material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  private headMaterial = this.material.clone()
  private limbs: { arm: T.Group; elbow: T.Group; leg: T.Group; knee: T.Group; side: number }[] = []
  private ribbons: T.Group[][] = []
  private stride = 0
  private phase = 0
  private add(parent: T.Group, make: (s: Shapes) => void) {
    const shape = new Shapes()
    make(shape)
    const mesh = shape.mesh(this.material)
    mesh.castShadow = true
    parent.add(mesh)
  }
  constructor(f: Fighter) {
    const hero = f.kind === 'hero',
      chief = f.kind === 'chief'
    const color = hero ? fabric : chief ? '#781229' : f.kind === 'archer' ? '#532994' : '#362642'
    const edge = hero || chief ? gold : '#dd2633'
    this.phase = f.z * 1.7
    this.root.scale.setScalar(f.size)
    // Outlines are back-facing shells. The separate hair and mask facets are two-sided.
    this.material.side = T.FrontSide
    this.add(this.hips, (s) => {
      s.loft(
        [
          [-0.16, 0.31, 0.202],
          [0.01, 0.33, 0.203],
          [0.11, 0.25, 0.16],
        ],
        dark,
        9,
        0.014,
      )
      s.loft(
        [
          [-0.02, 0.34, 0.224],
          [0.09, 0.327, 0.22],
          [0.155, 0.31, 0.2],
        ],
        [hero ? scarf : ink, hero ? red : edge],
        10,
        0.009,
      )
    })
    this.add(this.torso, (s) => {
      s.loft(
        [
          [0.06, 0.26, 0.19],
          [0.26, 0.315, 0.21],
          [0.56, 0.42, 0.249],
          [0.702, 0.368, 0.21],
          [0.784, 0.212, 0.147],
        ],
        [dark, color, color, color],
        10,
        0.017,
      )
      for (const d of [-1, 1]) {
        s.rod([0.11 * d, 0.7, -0.22], [-0.24 * d, 0.16, -0.13], 0.059, 0.044, ink)
        s.rod([0.29 * d, 0.63, 0.151], [0.15 * d, 0.09, 0.169], 0.039, 0.022, edge)
      }
      if (hero) {
        // Double chevron and a lightning crest embroidered on the back.
        for (const a of [-1, 1]) {
          s.rod([0, 0.235, 0.222], [a * 0.195, 0.405, 0.222], 0.023, 0.024, gold, 5)
          s.rod([a * 0.195, 0.405, 0.222], [0, 0.622, 0.248], 0.024, 0.023, gold, 5)
        }
        s.face([0.075, 0.665, 0.27], [-0.11, 0.421, 0.27], [0.007, 0.421, 0.27], trim)
        s.face([-0.056, 0.21, 0.27], [0.113, 0.47, 0.27], [-0.004, 0.47, 0.27], gold)
      }
      s.loft(
        [
          [0.69, 0.25, 0.235],
          [0.748, 0.353, 0.265],
          [0.84, 0.31, 0.273],
          [0.89, 0.283, 0.24],
        ],
        hero ? [scarf, red, '#ff4924'] : [ink, edge, ink],
        10,
        0.012,
      )
    })
    const portrait = new Shapes()
    if (hero) {
      // Keep the eyes clear of the hair and scarf in a run toward the camera.
      this.head.position.set(0, 1.062, -0.086)
      portrait.loft(
        [
          [-0.223, 0.125, 0.162, 0, -0.085],
          [-0.072, 0.249, 0.247, 0, -0.033],
          [0.137, 0.249, 0.25, 0, -0.02],
        ],
        skin,
        8,
      )
      for (const a of [-1, 1]) {
        portrait.rod([a * 0.226, -0.084, -0.024], [a * 0.249, 0.011, -0.05], 0.038, 0.046, skin)
        portrait.face(
          [a * 0.034, -0.027, -0.273],
          [a * 0.193, 0.015, -0.203],
          [a * 0.142, -0.081, -0.252],
          '#fffdf7',
        )
        portrait.rod([a * 0.033, -0.02, -0.279], [a * 0.185, 0.026, -0.212], 0.018, 0.023, ink)
        portrait.rod([a * 0.101, -0.021, -0.274], [a * 0.107, -0.064, -0.271], 0.023, 0.018, ink)
      }
      portrait.loft(
        [
          [0.042, 0.254, 0.268, 0, -0.02],
          [0.114, 0.266, 0.274, 0, -0.02],
        ],
        dark,
      )
      hair(portrait)
    } else mask(portrait, chief)
    const headMat = this.headMaterial
    headMat.side = T.DoubleSide
    if (hero) headMat.emissive.setHex(0x615f76)
    // Only single sided surfaces can carry an expanded inverted outline.
    const head = portrait.mesh(headMat)
    head.castShadow = true
    this.head.add(head)

    for (const a of [-1, 1]) {
      const arm = part(this.torso, 0.4 * a, 0.607)
      const elbow = part(arm, 0, -0.397)
      const leg = part(this.hips, 0.177 * a, -0.025)
      const knee = part(leg, 0, -0.483)
      this.limbs.push({ arm, elbow, leg, knee, side: a })
      this.add(arm, (s) => {
        s.loft(
          [
            [-0.45, 0.109],
            [-0.31, 0.141],
            [-0.22, 0.165],
            [-0.06, 0.156],
            [0.084, 0.175],
            [0.14, 0.09],
          ],
          hero ? [skin, '#ef8144', skin, skin, skin] : ink,
          8,
          0.011,
        )
        s.loft(
          [
            [-0.31, 0.151],
            [-0.274, 0.157],
            [-0.196, 0.172],
          ],
          [edge, dark],
          8,
          0.009,
        )
        if (!hero) {
          s.loft(
            [
              [-0.139, 0.225],
              [-0.065, 0.256],
              [0.108, 0.194],
              [0.193, 0.119],
            ],
            [edge, color, edge],
            7,
            0.019,
          )
          s.rod([0, 0.06, 0], [a * 0.286, 0.233, 0], 0.121, 0, chief ? gold : bone)
        }
      })
      this.add(elbow, (s) => {
        s.loft(
          [
            [-0.383, 0.115],
            [-0.316, 0.147],
            [-0.126, 0.179],
            [-0.075, 0.174],
            [-0.031, 0.157],
            [0.06, 0.115],
          ],
          [ink, dark, edge, ink, hero ? skin : dark],
          8,
          0.012,
        )
        s.loft(
          [
            [-0.322, 0.15],
            [-0.284, 0.159],
            [-0.254, 0.164],
          ],
          [edge, hero ? cyan : red],
          8,
        )
        s.rod([a * 0.143, -0.115, 0], [a * 0.133, -0.27, 0], 0.044, 0.022, hero ? trim : edge, 4)
        s.loft(
          [
            [-0.585, 0.107],
            [-0.512, 0.155],
            [-0.397, 0.144],
            [-0.365, 0.09],
          ],
          [ink, hero ? '#39405d' : ink, dark],
          7,
          0.012,
        )
        s.rod([a * 0.038, -0.484, -0.089], [a * 0.022, -0.394, -0.142], 0.071, 0.056, ink)
      })
      this.add(leg, (s) => {
        s.loft(
          [
            [-0.537, 0.148],
            [-0.458, 0.203],
            [-0.309, 0.228],
            [-0.123, 0.213],
            [0.071, 0.154],
          ],
          [dark, color, color, dark],
          9,
          0.015,
        )
        s.rod([a * 0.164, -0.061, 0], [a * 0.194, -0.431, 0.018], 0.037, 0.025, edge)
      })
      this.add(knee, (s) => {
        s.loft(
          [
            [-0.439, 0.103],
            [-0.368, 0.125],
            [-0.181, 0.158],
            [-0.138, 0.179],
            [-0.063, 0.174],
            [0.025, 0.184],
          ],
          [ink, dark, edge, ink, color],
          8,
          0.014,
        )
        s.loft(
          [
            [-0.537, 0.148, 0.239, 0, -0.077],
            [-0.485, 0.151, 0.243, 0, -0.077],
            [-0.414, 0.14, 0.213, 0, -0.068],
            [-0.345, 0.119, 0.118],
          ],
          [ink, hero ? gold : edge, dark],
          8,
          0.009,
        )
        for (let j = 0; j < 2; j++)
          s.rod(
            [0, -0.221 - j * 0.061, 0],
            [0, -0.249 - j * 0.061, 0],
            0.152 - j * 0.009,
            0.15 - j * 0.009,
            hero ? steel : edge,
            8,
          )
      })
      if (hero) {
        const segments: T.Group[] = []
        let link = part(this.torso, -0.18, 0.79, 0.19)
        for (let j = 0; j < 7; j++) {
          const w = (a === 1 ? 0.106 : 0.075) * (1 - 0.024 * j),
            len = a === 1 ? 0.233 : 0.179
          this.add(link, (s) => {
            s.loft(
              [
                [-len, j === 6 ? 0.016 : w, 0.029],
                [-0.034, w, 0.031],
                [0.008, w, 0.033],
              ],
              [a === 1 ? red : scarf, red],
              5,
            )
          })
          segments.push(link)
          link = part(link, 0, -len)
        }
        this.ribbons.push(segments)
      }
    }
  }

  private gait = 0
  private dashBlend = 0
  private strafe = 0
  private drive = 0
  private facing?: number

  animate(f: Fighter, time: number, dt: number, dash = false, backstep = false) {
    // The same contact time drives the striking limb and the damage window.
    const age = f.duration - f.attack
    const winding = f.windup > 0 && f.windup < 0.082
    const until = winding ? f.windup : f.contact - age
    const swing = winding ? (f.kind === 'archer' ? 5 : 6) : f.attack > 0 ? f.swing : 0
    const kick = swing === 3
    const burst = swing === 4
    const turnTime = kick ? 0.118 : burst ? 0.079 : swing === 6 ? 0.082 : 0.05
    const recovery = Math.max(0.001, f.duration - f.contact)
    const returnToGuard = ease(-until, 0.026, recovery)
    const extend = swing ? ease(-until, -turnTime, 0) * (1 - returnToGuard) : 0
    const prep =
      swing && !winding
        ? ease(age, 0, Math.max(0.01, f.contact - turnTime)) * (1 - ease(-until, -turnTime, 0))
        : 0
    const chase =
      f.contact > 0.18 && swing > 0 && swing <= 3
        ? ease(age, 0, 0.065) * (1 - ease(-until, -turnTime - 0.024, 0))
        : 0
    const guard = f.windup ? ease(0.54 - f.windup, 0, 0.29) * (1 - extend) : 0
    const releasing = swing === 6
    const side = swing === 2 || releasing ? -1 : 1
    const recoil = f.hit / f.hitDuration
    const landing = Math.sin((pi * f.landing) / 0.18)
    const fall = ease(f.down, 0, 0.42)
    const airborne = f.hp && !f.hit ? ease(f.y, 0, 0.43) : 0
    const t = time * 3.3 + this.phase
    const breathing = Math.sin(t)
    const stepping = f.moving && !dash && f.hp && !f.hit && !f.y && !guard
    const dx = f.x - this.root.position.x,
      dz = f.z - this.root.position.z
    const travel = Math.hypot(dx, dz)
    const speed = stepping && dt ? travel / dt : 0
    if (speed > 0.15) {
      this.strafe = approach(this.strafe, (dx * Math.cos(f.yaw) + dz * Math.sin(f.yaw)) / travel, 22, dt)
      this.drive = approach(this.drive, (dx * Math.sin(f.yaw) - dz * Math.cos(f.yaw)) / travel, 22, dt)
      this.stride += travel * 2.72
    }
    this.gait = approach(this.gait, ease(speed, 0.15, f.kind === 'hero' ? 5 : 2.3), stepping ? 20 : 29, dt)
    this.dashBlend = approach(this.dashBlend, dash ? 1 : 0, dash ? 42 : 20, dt)
    const run = this.gait,
      dodge = this.dashBlend
    const step = run * Math.sin(this.stride)
    const retreat = backstep ? dodge : 0
    const lean = dodge * 0.78 - retreat * 1.04 + chase * 0.62 + this.drive * run * 0.28
    const crouch = 0.145 * prep + 0.17 * guard + 0.16 * landing + 0.17 * dodge
    this.root.position.set(f.x, f.y, f.z)
    this.facing =
      f.kind === 'hero' || this.facing === undefined
        ? f.yaw
        : this.facing + turn(this.facing, f.yaw) * (1 - Math.exp(-(swing ? 50 : 24) * dt))
    this.root.rotation.y = -this.facing
    this.root.scale.setScalar(f.size * (1 - ease(f.down, 0.61, 0.84)))
    this.material.emissive.setHex(
      recoil > 0.94
        ? 0xffe1a0
        : recoil > 0.48
          ? 0x961e15
          : guard > 0.35
            ? 0x680400
            : f.kind === 'chief' && f.hp <= f.maxHp * 0.5
              ? 0x500007
              : 0,
    )
    if (f.kind !== 'hero') this.headMaterial.emissive.copy(this.material.emissive)
    const slam = f.kind === 'chief'
    const twist = side * (extend * 0.76 - prep * 0.67)
    const pivot = kick ? 1.39 * extend - 0.54 * prep : twist * 0.32
    this.hips.position.y =
      0.987 + breathing * 0.018 + 0.06 * Math.abs(step) - crouch + 0.045 * extend - 0.68 * fall
    this.hips.rotation.set(
      1.3 * fall,
      -0.2 * (1 - run) + step * 0.14 + pivot,
      -0.2 * this.strafe * run + 0.16 * recoil,
      'YXZ',
    )
    this.torso.rotation.x =
      -0.091 -
      lean +
      0.52 * recoil -
      0.36 * landing -
      0.22 * guard +
      (kick ? 0.37 : burst ? 0.21 : -0.21) * extend
    this.torso.rotation.y =
      0.51 * (1 - run - extend) - 0.39 * step + (kick ? -0.69 * extend : burst ? 0 : twist) + guard * 0.81
    this.torso.rotation.z = -0.18 * this.strafe * run + side * 0.14 * prep + (kick ? 0.34 : 0.08) * extend
    if (slam) {
      this.torso.rotation.y *= 1 - guard - extend
      this.torso.rotation.x += 0.46 * guard - 0.57 * extend
      this.hips.position.y -= 0.12 * extend
    }
    this.head.rotation.y = -0.74 * (this.torso.rotation.y + pivot)
    this.head.rotation.x = 0.09 + 0.024 * breathing + lean * 0.6 + 0.24 * recoil + 0.2 * run
    for (const { arm, leg, knee, elbow, side: a } of this.limbs) {
      const activeArm = swing && !kick && (side === a || swing === 5 || burst)
      const reach = activeArm ? extend : 0
      const load = activeArm ? prep : 0
      const back = 1 - reach
      arm.rotation.order = 'YXZ'
      arm.rotation.x =
        (0.17 + a * 0.13 + 0.053 * Math.sin(t)) * (1 - run) -
        a * step * 1.01 -
        0.92 * dodge +
        1.38 * retreat -
        0.63 * guard -
        0.9 * load -
        0.54 * recoil -
        0.72 * chase -
        0.55 * fall -
        0.49 * (kick ? extend : 0)
      arm.rotation.x = arm.rotation.x * back + reach * (burst ? 1.33 : 1.69)
      arm.rotation.y = reach * (-this.torso.rotation.y - this.hips.rotation.y + a * 0.29)
      arm.rotation.z =
        a *
        ((0.32 +
          0.043 * Math.cos(t) +
          0.38 * recoil +
          0.66 * guard +
          0.41 * load +
          0.49 * (kick ? extend : 0)) *
          back +
          (burst ? 1.35 : 0.09) * reach)
      elbow.rotation.x =
        (1.79 +
          a * 0.24 -
          0.62 * run -
          1.22 * dodge +
          0.94 * retreat -
          0.74 * chase -
          0.64 * recoil -
          0.92 * fall) *
          back +
        0.075 * reach
      elbow.rotation.z = -a * 0.21 * back
      if (slam) {
        const rest = 1 - guard - extend
        arm.rotation.x = arm.rotation.x * rest + 2.76 * guard + 1.13 * extend
        arm.rotation.y = arm.rotation.y * rest
        arm.rotation.z = arm.rotation.z * rest + a * 0.16 * (1 - rest)
        elbow.rotation.x = elbow.rotation.x * rest + 0.68 * guard + 0.18 * extend
      }
      leg.rotation.order = 'YXZ'
      leg.rotation.y = 0
      leg.rotation.z = a * (0.37 - 0.22 * run + 0.1 * prep) + this.strafe * step * a * 0.62
      leg.rotation.x =
        0.26 +
        a * 0.27 +
        run * (0.09 - a * 0.21) +
        a * step * 0.85 * this.drive +
        0.66 * crouch +
        (a * 0.57 + 0.47) * airborne +
        a * 0.62 * dodge +
        0.23 * extend +
        a * 0.94 * chase
      knee.rotation.x =
        -0.52 -
        0.49 * Math.cos(this.stride) * a * run -
        0.64 * airborne -
        1.06 * crouch -
        0.36 * dodge -
        0.37 * chase
      if (kick && a === 1) {
        const chamber = prep + extend
        leg.rotation.x = leg.rotation.x * (1 - chamber) + 1.25 * prep + 1.97 * extend
        leg.rotation.y = -1.05 * extend
        knee.rotation.x = knee.rotation.x * (1 - chamber) - 1.65 * prep - 0.09 * extend
      }
    }
    this.ribbons.forEach((ribbon, k) =>
      ribbon.forEach((bone, j) => {
        bone.rotation.order = 'YXZ'
        bone.rotation.z =
          j === 0 ? -1.55 : 0.134 + Math.sin(t * 1.78 - j * 0.95 + k) * 0.18 - 0.12 * (run + dodge + chase)
        bone.rotation.y = j === 0 ? 0.74 + k * 0.23 + lean * 0.68 - 0.62 * twist : 0.07 * Math.sin(j + t)
        bone.rotation.x = j === 0 ? -0.36 - lean * 0.55 : 0.07
      }),
    )
  }
  dispose() {
    this.root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
  }
}
