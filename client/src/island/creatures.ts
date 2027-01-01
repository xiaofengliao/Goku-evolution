import * as T from 'three'
import {
  windupSeconds,
  orbHpMultiplier,
  rhinoRange,
  rhinoDamage,
  strikePeriod,
  rhinoWindup,
  drillRange,
  drillAlertRange,
  drillDamage,
  type Monster,
} from './encounters'
import { Batch, solid, tau, type XYZ } from './batch'

export const species = [
  {
    name: '宝袋蟾',
    role: '收藏',
    height: 1.88,
    text: `惊醒时若 24 格内有落地龙珠，蓄力 ${windupSeconds} 秒后跳向最近的一颗。无珠可抢就巡逻。拿到一颗后原地守珠，当前体力与上限立刻变为 ${orbHpMultiplier} 倍。`,
  },
  {
    name: '疾风狸',
    role: '抢夺',
    height: 1.54,
    text: '红围巾和黑眼罩是它的标记。大尾巴在转弯时保持平衡，适合在树丛间抄近路。',
  },
  {
    name: '铁拳犀',
    role: '重拳',
    height: 2.5,
    text: `进入 ${rhinoRange} 格的红圈后，它会每隔 ${strikePeriod} 秒挥拳一次，造成 ${rhinoDamage} 点伤害。瞬移出圈避拳，或用太阳拳致盲。`,
  },
  {
    name: '巡光蝠',
    role: '侦察',
    height: 1.25,
    text: '独眼透过金色镜环观察地面。扇翼时露出的亮色翼膜让它在远处也容易辨认。',
  },
  {
    name: '裂岩钻兽',
    role: '钻击',
    height: 2.07,
    text: `进入 ${drillAlertRange} 格的虚线警戒圈后，它会以铁拳犀两倍的速度追击。靠近到 ${drillRange} 格的红圈内才会钻击，每击 ${drillDamage} 点。用气功远攻，或先致盲再靠近。`,
  },
  {
    name: '豆芽怪',
    role: '神水小怪',
    height: 1.25,
    text: '头顶的双叶会随呼吸轻轻摇摆。常在草甸和林边成对出没。',
  },
  {
    name: '野猪怪',
    role: '神水小怪',
    height: 1.56,
    text: '迎战时会停下巡逻，低头蓄力后用獠牙顶撞，短暂打断连拳。致盲期间无法还击。',
  },
  { name: '飞翼蜥', role: '药水小怪', height: 1.34, text: '展开蓝紫色的翼膜，在树梢和山路上空盘旋。' },
  {
    name: '岩甲兽',
    role: '药水小怪',
    height: 1.79,
    text: '背上长满叠起的晶岩甲片，金色背棘在阳光下格外醒目。',
  },
  {
    name: '信息怪',
    role: '情报',
    height: 1.44,
    text: '背着卷轴的猫头鹰。击败它有三分之一的概率获得一条未发现龙珠的线索，可选地形或最近的建筑。',
  },
] as const

const ink = '#23192d',
  ivory = '#ffefbf',
  gold = '#ffb323',
  shine = '#ffe375',
  white = '#fffcea',
  red = '#ed3c33'
const jade = '#37bba1',
  plum = '#62285c',
  night = '#303154',
  brass = '#ab5423'
const sides = [-1, 1]
const enamel = new T.MeshLambertMaterial({ vertexColors: true })
const outline = new T.MeshBasicMaterial({ color: '#281d35', side: T.BackSide })
outline.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <begin_vertex>',
    'vec3 transformed=position+normal*0.009;',
  )
}

// Each moving part is batched into a single painted mesh with a thin ink shell.
class Clay extends Batch {
  ball(c: string, x: number, y: number, z: number, w: number, h = w, d = w, tilt = 0, lean = 0) {
    this.add(new T.SphereGeometry(1, 24, 16).scale(w, h, d), c, x, y, z, new T.Euler(lean, 0, tilt))
  }
  ring(c: string, x: number, y: number, z: number, r: number, t: number, horizontal = false) {
    this.add(new T.TorusGeometry(r, t, 10, 36), c, x, y, z, new T.Euler(horizontal ? Math.PI / 2 : 0, 0, 0))
  }
  line(c: string, r: number, ...pts: XYZ[]) {
    this.add(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))),
        Math.max(10, pts.length * 3),
        r,
        8,
      ),
      c,
      0,
      0,
      0,
    )
  }
  // Curved, tapered appendages. Overlap joints to avoid cracks at the bends.
  horn(c: string, ...points: [number, number, number, number][]) {
    for (let i = 1; i < points.length; i++) {
      const [x, y, z, r] = points[i - 1],
        [u, v, w, t] = points[i]
      this.rod([x, y, z], [u, v, w], r, t, c, 16)
      if (i < points.length - 1) this.ball(c, u, v, w, t)
    }
  }
  eye(x: number, y: number, z: number, r: number, iris: string, angle = 0) {
    this.ball(ink, x, y, z, 1.04 * r, 1.15 * r, 0.46 * r, angle)
    this.ball(white, x, y, z + 0.12 * r, 0.96 * r, r, 0.46 * r, angle)
    const u = x - Math.sign(x) * r * 0.18
    this.ball(iris, u, y, z + 0.5 * r, 0.56 * r, 0.74 * r, 0.19 * r, angle)
    this.ball(ink, u, y - 0.02 * r, z + 0.64 * r, 0.32 * r, 0.56 * r, 0.1 * r, angle)
    this.ball(white, u - 0.14 * r, y + 0.26 * r, z + 0.73 * r, 0.14 * r)
  }
  part(parent: T.Group, name: string, at: XYZ = [0, 0, 0]) {
    const geometry = this.finish().translate(-at[0], -at[1], -at[2])
    const mesh = solid(geometry, enamel)
    mesh.add(new T.Mesh(geometry, outline))
    const joint = new T.Group()
    joint.name = name
    joint.position.set(...at)
    joint.add(mesh)
    parent.add(joint)
    return joint
  }
}

function collector(root: T.Group) {
  const b = new Clay()
  for (const s of sides) {
    b.ball('#168b79', s * 0.52, 0.34, 0, 0.4, 0.31, 0.45)
    for (let i = 0; i < 3; i++)
      b.ball(jade, s * (0.37 + i * 0.18), 0.105, 0.43 - 0.065 * i, 0.124, 0.092, 0.23)
    b.part(root, 'Foot' + s)
  }
  // Purse with a gathered fabric neck, metal frame and a kissing clasp.
  b.ball(plum, 0, 1.07, -0.58, 0.92, 0.91, 0.65)
  for (const s of sides) {
    b.line(
      '#b95c85',
      0.043,
      [0.26 * s, 1.89, -0.72],
      [0.57 * s, 1.41, -1.02],
      [0.55 * s, 0.83, -1.03],
      [0.27 * s, 0.27, -0.78],
    )
    b.ball('#8a4079', s * 0.26, 1.97, -0.66, 0.34, 0.19, 0.24, s * 0.4)
    b.ball(shine, s * 0.115, 2.12, -0.62, 0.123)
  }
  b.rod([0, 1.82, -0.64], [0, 1.96, -0.64], 0.49, 0.5, gold, 24)
  b.ball(jade, 0, 0.83, 0, 0.77, 0.69, 0.63)
  b.ball(ivory, 0, 0.77, 0.17, 0.68, 0.6, 0.56)
  for (const s of sides) {
    b.line('#66334f', 0.075, [s * 0.56, 1.28, -0.48], [s * 0.73, 1.05, 0], [s * 0.51, 0.72, 0.45])
    b.ball(jade, s * 0.72, 0.89, 0.24, 0.16, 0.34, 0.19, s * 0.36)
    for (let i = 0; i < 3; i++)
      b.ball('#79dc95', s * (0.63 + i * 0.115), 0.625, 0.4 - 0.048 * i, 0.067, 0.12, 0.085, 0.19 * s)
  }
  b.rod([0, 0.545, 0.06], [0, 0.76, 0.06], 0.71, 0.76, plum, 28)
  for (const i of [-1, 0, 1]) {
    const z = i ? 0.653 : 0.78
    b.ball(brass, 0.36 * i, 0.66, z, 0.176, 0.18, 0.064)
    b.ring(gold, 0.36 * i, 0.66, z + 0.042, 0.133, 0.031)
    b.ball('#56274c', 0.36 * i, 0.66, z + 0.046, 0.108, 0.108, 0.042)
    b.ball('#ff9e38', 0.36 * i - 0.026, 0.7, z + 0.09, 0.027)
  }
  b.part(root, 'Body', [0, 0.36, 0])
  b.ball('#21a68e', 0, 1.47, 0, 0.81, 0.47, 0.59)
  b.ball('#9fdf83', 0, 1.44, 0.123, 0.804, 0.399, 0.543)
  b.ball(ivory, 0, 1.315, 0.187, 0.744, 0.267, 0.526)
  for (const s of sides) {
    b.ball(jade, 0.465 * s, 1.793, 0.096, 0.3, 0.34, 0.34)
    b.eye(s * 0.46, 1.823, 0.35, 0.227, '#d87324')
    b.ball('#ff8466', 0.585 * s, 1.485, 0.5, 0.114, 0.057, 0.038, s * 0.12)
    b.ball(ink, 0.094 * s, 1.54, 0.65, 0.023, 0.032, 0.016)
    b.ball('#ffcf47', s * 0.742, 1.565, 0.24, 0.049)
  }
  b.line(
    ink,
    0.019,
    [-0.56, 1.398, 0.542],
    [-0.305, 1.38, 0.668],
    [0, 1.331, 0.721],
    [0.29, 1.38, 0.671],
    [0.56, 1.438, 0.54],
  )
  b.rod([0.28, 1.38, 0.693], [0.265, 1.29, 0.715], 0.055, 0.006, white)
  b.part(root, 'Head', [0, 1.21, 0])
}

function thief(root: T.Group) {
  const b = new Clay(),
    fur = '#e57632',
    cream = '#ffe4a2'
  for (const s of sides) {
    b.ball(night, 0.24 * s, 0.445, -0.04, 0.175, 0.32, 0.19, 0.24 * s)
    b.ball(ink, 0.32 * s, 0.185, 0.082, 0.176, 0.16, 0.235)
    b.ball('#aa4741', s * 0.32, 0.19, 0.156, 0.18, 0.116, 0.222)
    b.rod([0.32 * s, 0.24, 0.02], [0.32 * s, 0.32, 0.02], 0.181, 0.172, gold, 16)
  }
  b.part(root, 'Feet')
  const tail: [number, number, number, number][] = [
    [0, 0.47, -0.25, 0.119],
    [0.42, 0.48, -0.61, 0.197],
    [0.79, 0.69, -0.79, 0.275],
    [1.005, 1.05, -0.86, 0.294],
    [1.054, 1.43, -0.84, 0.258],
    [0.968, 1.71, -0.785, 0.179],
    [0.7, 2, -0.68, 0.01],
  ]
  for (let i = 0; i < tail.length - 1; i++) {
    const a = tail[i],
      d = tail[i + 1],
      c = i === 5 ? cream : i % 2 ? '#49283c' : fur
    b.rod([a[0], a[1], a[2]], [d[0], d[1], d[2]], a[3], d[3], c, 24)
    if (i < 5) b.ball(c, d[0], d[1], d[2], d[3])
  }
  b.part(root, 'Tail', [0, 0.47, -0.25])
  b.ball(fur, 0, 0.825, 0, 0.402, 0.46, 0.319)
  b.ball(cream, 0, 0.828, 0.216, 0.26, 0.355, 0.14)
  b.rod([0, 0.558, 0], [0, 0.707, 0], 0.338, 0.412, night, 20)
  b.box(0, 0.639, 0.395, 0.195, 0.143, 0.058, gold)
  b.box(0, 0.639, 0.435, 0.116, 0.072, 0.01, ink)
  for (const s of sides) {
    b.ball(fur, 0.435 * s, 0.901, 0.026, 0.145, 0.277, 0.147, s * 0.42)
    b.ball(ink, 0.544 * s, 0.736, 0.149, 0.158, 0.18, 0.179)
    b.ball('#623240', 0.515 * s, 0.76, 0.288, 0.128, 0.118, 0.091)
    b.ball(cream, 0.456 * s, 0.794, 0.27, 0.079)
  }
  b.ball(red, 0, 1.175, 0, 0.464, 0.158, 0.45)
  b.ball('#ff5f28', -0.376, 1.132, 0.345, 0.152)
  b.horn(
    red,
    [-0.376, 1.155, 0.26, 0.134],
    [-0.69, 1.08, 0, 0.119],
    [-0.963, 1.21, -0.246, 0.081],
    [-1.16, 1.16, -0.33, 0.002],
  )
  b.horn('#e83330', [-0.38, 1.147, 0.318, 0.12], [-0.726, 0.884, 0.139, 0.107], [-0.988, 0.91, -0.07, 0.005])
  b.part(root, 'Body', [0, 0.449, 0])
  b.ball(fur, 0, 1.596, 0, 0.56, 0.491, 0.478)
  for (const s of sides) {
    b.horn('#4b2434', [s * 0.36, 1.83, 0, 0.222], [s * 0.53, 2.302, -0.122, 0.019])
    b.horn('#fd9e7b', [s * 0.385, 1.844, 0.133, 0.132], [s * 0.508, 2.185, 0.009, 0.013])
    b.horn(cream, [0.343 * s, 1.5, 0.188, 0.199], [0.73 * s, 1.505, 0.111, 0.01])
    b.ball('#412339', 0.263 * s, 1.593, 0.365, 0.309, 0.177, 0.127, s * 0.203)
    b.eye(0.228 * s, 1.621, 0.468, 0.119, '#6694ad', s * 0.19)
    b.line(ink, 0.03, [s * 0.079, 1.686, 0.505], [s * 0.26, 1.769, 0.487], [s * 0.435, 1.813, 0.353])
    b.ball(cream, 0.092 * s, 1.444, 0.434, 0.163, 0.109, 0.144)
  }
  b.ball(ink, 0, 1.529, 0.586, 0.105, 0.071, 0.049)
  b.ball(white, -0.03, 1.56, 0.625, 0.026)
  b.horn('#ffac45', [-0.105, 1.92, 0.218, 0.161], [0.09, 2.074, 0.137, 0.096], [0.243, 2.113, 0.128, 0.006])
  b.part(root, 'Head', [0, 1.273, 0])
}

function guard(root: T.Group) {
  const b = new Clay(),
    hide = '#cb4540',
    cheek = '#f27050',
    iron = '#404259',
    edge = '#7d879e'
  for (const s of sides) {
    b.ball(iron, 0.404 * s, 0.357, 0.004, 0.243, 0.38, 0.255)
    b.ball(night, 0.47 * s, 0.187, 0.083, 0.306, 0.18, 0.374)
    b.rod([s * 0.455, 0.25, 0.04], [s * 0.455, 0.344, 0.04], 0.283, 0.276, gold, 20)
    for (let i = 0; i < 3; i++)
      b.ball(ivory, s * (0.276 + i * 0.185), 0.129, 0.357 - 0.11 * Math.abs(i - 1), 0.101, 0.082, 0.161)
    b.part(root, 'Foot' + s)
  }
  b.ball(hide, 0, 1.112, -0.025, 0.89, 0.796, 0.539)
  b.ball(iron, 0, 0.949, 0.098, 0.78, 0.556, 0.47)
  for (let i = 0; i < 3; i++)
    b.ball(i === 0 ? '#686783' : night, 0, 0.817 + 0.177 * i, 0.406, 0.42 + i * 0.055, 0.147, 0.183)
  b.rod([0, 0.556, 0], [0, 0.733, 0], 0.654, 0.735, '#682834', 24)
  b.box(0, 0.664, 0.665, 0.263, 0.263, 0.081, gold, Math.PI / 4)
  b.box(0, 0.664, 0.71, 0.138, 0.138, 0.031, red, Math.PI / 4)
  for (const s of sides) {
    b.ball(cheek, s * 0.425, 1.409, 0.307, 0.477, 0.266, 0.226, s * 0.129)
    b.ball(hide, s * 0.873, 1.245, 0, 0.381, 0.503, 0.357, 0.43 * s)
    b.ball(iron, 0.948 * s, 1.513, 0, 0.43, 0.266, 0.424, s * -0.18)
    b.ball(gold, 0.949 * s, 1.445, 0, 0.459, 0.18, 0.457, s * -0.18)
    b.ball(iron, 0.95 * s, 1.425, 0, 0.46, 0.145, 0.46, s * -0.18)
    for (let j = 0; j < 3; j++) {
      const x = s * (0.741 + 0.241 * j)
      b.horn(ivory, [x, 1.69, 0, 0.115], [x + s * (0.046 + 0.097 * j), 1.979 - j * 0.033, -0.056, 0.012])
    }
    b.part(root, 'Shoulder' + s, [0.6 * s, 1.35, 0])
    b.rod([1.113 * s, 0.634, 0.26], [1.1 * s, 1.296, 0.051], 0.475, 0.39, iron, 12)
    for (const y of [0.66, 1.2]) {
      b.rod(
        [s * 1.1, y, 0.243 - (y - 0.66) * 0.33],
        [s * 1.1, y + 0.083, 0.218 - (y - 0.66) * 0.33],
        0.479 - (y - 0.66) * 0.123,
        0.478 - (y - 0.66) * 0.123,
        gold,
        16,
      )
    }
    for (const i of [-1, 0, 1]) {
      b.ball(edge, s * (1.11 + i * 0.243), 0.954, 0.594 - 0.079 * Math.abs(i), 0.117, 0.216, 0.068)
      b.ball(shine, s * (1.11 + i * 0.243), 0.969, 0.658 - 0.08 * Math.abs(i), 0.046)
      b.ball('#922d36', s * (1.11 + i * 0.197), 0.498, 0.37, 0.132, 0.195, 0.208)
    }
    b.ball(hide, s * 1.11, 0.52, 0.175, 0.345, 0.268, 0.31)
    b.ball(cheek, s * 0.852, 0.578, 0.52, 0.142, 0.168, 0.143)
    b.part(root, 'Fist' + s, [1.11 * s, 1.33, 0.044])
  }
  b.ball(hide, 0, 1.918, 0.047, 0.605, 0.511, 0.487)
  b.ball('#851e34', 0, 1.664, 0.392, 0.524, 0.262, 0.375)
  b.ball(cheek, 0, 1.794, 0.481, 0.521, 0.233, 0.353)
  for (const s of sides) {
    b.horn(hide, [s * 0.415, 2.048, 0.011, 0.19], [s * 0.789, 2.266, -0.127, 0.025])
    b.ball('#852843', s * 0.55, 2.116, 0.116, 0.169, 0.072, 0.041, 0.57 * s)
    b.eye(s * 0.282, 2.032, 0.481, 0.132, '#ffad19')
    b.ball('#4f2032', s * 0.295, 2.19, 0.488, 0.241, 0.068, 0.073, 0.35 * s)
    b.ball(ink, s * 0.21, 1.831, 0.808, 0.059, 0.035, 0.018, 0.4 * s)
    b.horn(ivory, [s * 0.383, 1.6, 0.647, 0.083], [s * 0.443, 1.822, 0.702, 0.007])
  }
  b.horn(ivory, [0, 1.928, 0.656, 0.152], [0, 2.089, 0.823, 0.113], [0, 2.335, 0.888, 0.007])
  b.line(ink, 0.019, [-0.306, 1.638, 0.718], [0, 1.598, 0.78], [0.306, 1.638, 0.718])
  for (let j = 0; j < 4; j++)
    b.horn(
      '#352741',
      [0, 2.324 - j * 0.038, 0.254 - j * 0.163, 0.138],
      [0, 2.621 - j * 0.057, 0.12 - j * 0.185, 0.007],
    )
  b.part(root, 'Head', [0, 1.62, 0.08])
}

function scout(root: T.Group) {
  const b = new Clay(),
    blue = '#374780',
    violet = '#8e5bc9',
    cyan = '#38e4ef'
  b.ball(blue, 0, 1, 0.013, 0.573, 0.563, 0.529)
  b.ball('#7342a3', 0, 0.834, 0.04, 0.53, 0.407, 0.493)
  for (const s of sides) {
    b.horn(blue, [s * 0.372, 1.306, 0, 0.193], [s * 0.618, 1.836, -0.084, 0.016])
    b.horn('#ff687b', [s * 0.404, 1.34, 0.122, 0.107], [s * 0.574, 1.679, 0.042, 0.007])
    b.ring(gold, s * 0.514, 1.247, 0.087, 0.114, 0.035)
    b.ball(blue, s * 0.207, 0.451, 0.03, 0.139, 0.262, 0.145, s * -0.22)
    b.ball(cyan, s * 0.24, 0.271, 0.085, 0.082, 0.089, 0.092)
  }
  b.ring(brass, 0, 1.053, 0.366, 0.412, 0.099)
  b.ring(shine, 0, 1.066, 0.401, 0.412, 0.055)
  b.eye(0, 1.063, 0.429, 0.356, '#16a9bf')
  b.ball(ink, 0, 0.592, 0.41, 0.136, 0.066, 0.047)
  for (const s of sides) b.rod([s * 0.071, 0.62, 0.46], [s * 0.079, 0.518, 0.468], 0.039, 0.003, white)
  b.line(blue, 0.031, [0, 1.471, -0.035], [-0.088, 1.74, 0.009], [0.066, 1.904, 0.047])
  b.ball(cyan, 0.093, 1.932, 0.043, 0.113)
  b.ball(white, 0.062, 1.978, 0.127, 0.035)
  b.part(root, 'Head', [0, 0.83, 0])
  for (const s of sides) {
    // Thick bat wings with a scalloped trailing edge and raised ribs.
    const outline = new T.Shape()
    outline.moveTo(0.394 * s, 1.049)
    outline.quadraticCurveTo(1.17 * s, 1.846, 1.847 * s, 1.615)
    outline.quadraticCurveTo(1.563 * s, 1.411, 1.81 * s, 0.916)
    outline.quadraticCurveTo(1.34 * s, 1.117, 1.274 * s, 0.653)
    outline.quadraticCurveTo(0.957 * s, 0.886, 0.803 * s, 0.469)
    outline.lineTo(0.396 * s, 0.85)
    const wing = new T.ExtrudeGeometry(outline, {
      depth: 0.047,
      bevelThickness: 0.02,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 10,
    })
    b.add(wing, violet, 0, 0, -0.108)
    b.line(
      blue,
      0.063,
      [0.371 * s, 0.947, 0],
      [1.092 * s, 1.447, -0.006],
      [1.56 * s, 1.619, -0.049],
      [1.827 * s, 1.617, -0.065],
    )
    for (const [x, y] of [
      [0.813, 0.466],
      [1.288, 0.677],
      [1.81, 0.927],
    ]) {
      b.line(
        '#573b92',
        0.033,
        [1.133 * s, 1.462, 0],
        [(s * (x + 1.066)) / 2, (y + 1.54) / 2, -0.009],
        [x * s, y, 0],
      )
    }
    b.ball(gold, s * 1.122, 1.493, 0.045, 0.082)
    for (let i = 0; i < 3; i++) b.ball(cyan, s * (1.513 + 0.081 * i), 1.149 + 0.099 * i, -0.02, 0.043)
    b.part(root, 'Wing' + s, [0.39 * s, 1, 0])
  }
}

function digger(root: T.Group) {
  const b = new Clay(),
    hide = '#285676',
    plate = '#249599',
    rim = '#83e3cc',
    sand = '#ffd372'
  for (const s of sides) {
    b.ball(hide, s * 0.337, 0.229, 0.02, 0.25, 0.221, 0.307)
    for (let i = 0; i < 3; i++)
      b.ball(ivory, s * (0.195 + 0.135 * i), 0.109, 0.286 - 0.027 * i, 0.086, 0.087, 0.123)
  }
  b.part(root, 'Feet')
  b.ball(plate, 0, 0.921, -0.148, 0.732, 0.836, 0.829)
  for (let j = 0; j < 5; j++) {
    const a = 0.09 + 0.539 * j
    const x = 0,
      y = 0.93 + 0.39 * Math.sin(a),
      z = -0.192 - 0.571 * Math.cos(a)
    b.ball(j % 2 ? plate : '#31888a', x, y, z, 0.798, 0.608, 0.413, 0, -a)
    b.ball(rim, x, y + 0.012, z - 0.089, 0.818, 0.614, 0.189, 0, -a)
  }
  for (const s of sides) {
    b.ball(night, 0.686 * s, 1.182, -0.07, 0.197, 0.217, 0.221)
    b.ball(gold, 0.79 * s, 1.206, -0.075, 0.11, 0.15, 0.147)
    b.ball(hide, s * 0.821, 0.78, 0.267, 0.249, 0.329, 0.245, -0.32 * s)
    b.ball(plate, s * 0.862, 0.572, 0.497, 0.32, 0.235, 0.337)
    for (let i = 0; i < 3; i++) {
      const x = (0.664 + i * 0.191) * s
      b.horn(sand, [x, 0.573, 0.635, 0.112], [x + 0.013 * s, 0.343, 0.841, 0.09], [x, 0.156, 0.88, 0.01])
    }
  }
  b.part(root, 'Body', [0, 0.401, 0])
  b.ball(hide, 0, 0.981, 0.584, 0.636, 0.568, 0.544)
  b.ball('#95dccd', 0, 0.771, 0.795, 0.535, 0.311, 0.306)
  for (const s of sides) {
    b.eye(s * 0.301, 1.039, 1.019, 0.117, '#ee6429')
    b.ball(ink, s * 0.32, 1.166, 1.02, 0.184, 0.05, 0.046, s * 0.24)
    b.ball(sand, s * 0.461, 0.886, 0.934, 0.074, 0.032, 0.016, 0.35 * s)
  }
  b.ball(plate, 0, 1.367, 0.633, 0.697, 0.316, 0.598)
  b.ball(rim, 0, 1.313, 0.637, 0.721, 0.157, 0.639)
  b.ball(night, 0, 1.538, 1.113, 0.173, 0.171, 0.122)
  b.ball(shine, 0, 1.54, 1.179, 0.128, 0.131, 0.096)
  b.ball(white, -0.034, 1.591, 1.254, 0.05)
  b.part(root, 'Head', [0, 0.78, 0.246])
  b.rod([0, 0.87, 1.02], [0, 0.87, 1.702], 0.236, 0.004, brass, 32)
  // A continuous raised helical cutting edge on the drill.
  const edge: XYZ[] = []
  for (let i = 0; i <= 38; i++) {
    const a = i * 0.5,
      r = 0.229 * (1 - i / 42)
    edge.push([Math.sin(a) * r, 0.87 + Math.cos(a) * r, 1.064 + 0.0155 * i])
  }
  b.line(gold, 0.033, ...edge)
  b.part(root, 'Drill', [0, 0.87, 1.02])
}

function sprout(root: T.Group) {
  const b = new Clay()
  const leaf = '#52bc56',
    pea = '#b7df57'
  for (const s of sides) {
    b.ball('#14594a', s * 0.19, 0.15, 0.04, 0.17, 0.13, 0.24)
    b.ball(leaf, s * 0.39, 0.46, 0.04, 0.13, 0.21, 0.13, s * 0.64)
  }
  b.ball(leaf, 0, 0.47, 0, 0.39, 0.35, 0.31)
  b.ball('#f5efb4', 0, 0.46, 0.22, 0.26, 0.24, 0.12)
  b.part(root, 'Body')
  b.ball(pea, 0, 0.88, 0, 0.52, 0.41, 0.43)
  b.ball('#fff1ae', 0, 0.82, 0.26, 0.455, 0.31, 0.19)
  for (const s of sides) {
    b.eye(s * 0.188, 0.865, 0.428, 0.099, '#0d8072')
    b.ball('#ff8976', s * 0.31, 0.76, 0.39, 0.069, 0.033, 0.03)
    b.ball(leaf, s * 0.185, 1.41, 0, 0.26, 0.091, 0.14, s * 0.48)
    b.line('#b6e954', 0.015, [0, 1.32, 0.065], [s * 0.2, 1.41, 0.14], [s * 0.36, 1.53, 0.066])
  }
  b.line('#355441', 0.02, [-0.066, 0.77, 0.46], [0, 0.73, 0.465], [0.066, 0.77, 0.46])
  b.horn('#208753', [0, 1.13, 0, 0.065], [0, 1.36, 0, 0.037])
  b.part(root, 'Head', [0, 0.68, 0])
}
function boar(root: T.Group) {
  const b = new Clay(),
    coat = '#a64b30',
    fur = '#68303a'
  for (const s of sides) {
    for (const z of [-0.64, 0.31]) {
      b.ball(fur, s * 0.39, 0.275, z, 0.195, 0.25, 0.186)
      b.ball(ink, s * 0.39, 0.108, z + 0.064, 0.207, 0.112, 0.23)
      b.part(root, (z > 0 ? 'Foot' : 'Hind') + s)
    }
  }
  b.ball(coat, 0, 0.63, -0.22, 0.68, 0.55, 0.86)
  for (const s of sides) {
    for (let i = 0; i < 3; i++)
      b.ball('#ffac58', s * 0.61, 0.79, -0.59 + i * 0.24, 0.059, 0.215, 0.069, 0, 0.42)
  }
  b.part(root, 'Body')
  b.line(
    '#dc7460',
    0.043,
    [0, 0.62, -0.95],
    [0, 0.82, -1.17],
    [0.16, 0.91, -1.14],
    [0.145, 0.78, -1.11],
    [0.065, 0.8, -1.12],
  )
  b.part(root, 'Tail', [0, 0.62, -0.95])
  b.ball(coat, 0, 0.75, 0.49, 0.66, 0.57, 0.61)
  for (const s of sides) {
    b.ball(fur, s * 0.494, 1.14, 0.36, 0.194, 0.29, 0.11, -s * 0.5)
    b.ball('#f7826a', s * 0.52, 1.14, 0.44, 0.104, 0.19, 0.07, -s * 0.5)
    b.eye(s * 0.31, 0.846, 0.981, 0.116, '#ff9926')
    b.ball(fur, s * 0.31, 0.99, 0.948, 0.216, 0.062, 0.091, s * 0.27)
    b.horn(
      ivory,
      [s * 0.365, 0.56, 0.98, 0.106],
      [s * 0.505, 0.73, 1.123, 0.072],
      [s * 0.49, 0.902, 1.196, 0.006],
    )
  }
  b.ball('#f8876a', 0, 0.653, 1.094, 0.322, 0.201, 0.163)
  for (const s of sides) b.ball(fur, s * 0.116, 0.647, 1.246, 0.061, 0.082, 0.037)
  for (let i = -1; i <= 1; i++)
    b.horn(fur, [i * 0.172, 1.217, 0.45, 0.146], [i * 0.2, 1.54 - 0.104 * Math.abs(i), 0.218, 0.008])
  b.part(root, 'Head', [0, 0.66, 0.17])
}
function glider(root: T.Group) {
  const b = new Clay(),
    blue = '#4651c2',
    mint = '#74e1dd'
  b.ball(blue, 0, 0.61, -0.14, 0.36, 0.43, 0.48)
  b.ball(mint, 0, 0.58, 0.11, 0.3, 0.36, 0.29)
  for (const s of sides) b.ball(gold, 0.205 * s, 0.246, 0.05, 0.13, 0.11, 0.191)
  b.part(root, 'Body')
  b.horn(
    blue,
    [0, 0.52, -0.3, 0.209],
    [0, 0.39, -0.91, 0.124],
    [0, 0.57, -1.27, 0.08],
    [0, 0.83, -1.46, 0.018],
  )
  b.part(root, 'Tail', [0, 0.52, -0.3])
  b.ball(blue, 0, 1, 0.29, 0.475, 0.44, 0.437)
  b.ball(mint, 0, 0.891, 0.62, 0.382, 0.208, 0.28)
  for (const s of sides) {
    b.horn('#ff7935', [s * 0.33, 1.19, 0.18, 0.122], [s * 0.425, 1.51, -0.01, 0.019])
    b.eye(0.251 * s, 1.097, 0.62, 0.139, '#fd913f')
    b.ball(ink, 0.126 * s, 0.959, 0.855, 0.023)
    b.horn(white, [s * 0.24, 0.859, 0.791, 0.044], [s * 0.23, 0.737, 0.8, 0.007])
  }
  b.part(root, 'Head', [0, 0.77, 0.12])
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      const u = 0.7 + j * 0.157,
        v = 1.412 - j * 0.227
      b.horn(
        j % 2 ? '#56cbe7' : '#7392ff',
        [s * 0.24, 0.752, -0.06, 0.097],
        [s * u, v - 0.33, -0.05, 0.15],
        [s * (u + 0.23), v, 0.03, 0.005],
      )
    }
    b.horn(
      night,
      [s * 0.23, 0.71, -0.05, 0.094],
      [s * 0.576, 1.371, 0.015, 0.072],
      [s * 0.98, 1.528, 0.03, 0.01],
    )
    b.ball(gold, s * 0.576, 1.371, 0.015, 0.092)
    b.part(root, 'Wing' + s, [s * 0.27, 0.73, -0.04])
  }
}
function armadillo(root: T.Group) {
  const b = new Clay(),
    shell = '#585073',
    hide = '#449394'
  for (const s of sides)
    for (const z of [-0.51, 0.36]) {
      b.ball('#245563', s * 0.499, 0.236, z, 0.2, 0.22, 0.218)
      for (let i = 0; i < 3; i++) b.ball(ivory, s * (0.368 + 0.126 * i), 0.11, z + 0.182, 0.073, 0.062, 0.125)
      b.part(root, (z > 0 ? 'Foot' : 'Hind') + s)
    }
  b.ball(hide, 0, 0.53, -0.07, 0.66, 0.396, 0.84)
  for (let j = -2; j <= 2; j++) {
    const width = 0.83 - 0.063 * j * j
    b.ball(shell, 0, 0.652, j * 0.289 - 0.2, width, width, 0.29)
    b.ball(j % 2 ? '#84739b' : '#9d87ae', 0, 0.715, j * 0.289 - 0.2, width * 0.971, width, 0.207)
    b.horn(gold, [0, width + 0.57, j * 0.289 - 0.2, 0.118], [0, width + 0.88, j * 0.289 - 0.3, 0.008])
  }
  b.part(root, 'Body')
  b.ball(hide, 0, 0.653, 0.725, 0.47, 0.42, 0.513)
  b.ball('#e3cfa5', 0, 0.521, 1.001, 0.384, 0.216, 0.323)
  for (const s of sides) {
    b.eye(s * 0.248, 0.738, 1.102, 0.104, '#f37e20')
    b.ball(shell, s * 0.206, 0.901, 1.015, 0.211, 0.071, 0.14, s * 0.26)
  }
  b.ball(ink, 0, 0.56, 1.293, 0.157, 0.094, 0.063)
  b.part(root, 'Head', [0, 0.56, 0.46])
}

// A courier owl with round brass spectacles, a map case and a sealed letter.
function courier(root: T.Group) {
  const b = new Clay(),
    plumage = '#4354a0',
    light = '#8e93ec',
    paper = '#fff1c4'
  b.ball(plumage, 0, 0.54, 0, 0.53, 0.53, 0.45)
  b.ball(paper, 0, 0.52, 0.19, 0.44, 0.47, 0.32)
  for (const s of sides) {
    b.ball(gold, s * 0.2, 0.08, 0.1, 0.15, 0.09, 0.17)
    b.ball('#168983', s * 0.39, 0.69, 0.24, 0.16, 0.28, 0.14)
  }
  b.rod([-0.7, 0.81, -0.4], [0.7, 0.81, -0.4], 0.15, 0.15, paper, 20)
  for (const s of sides) {
    b.rod([s * 0.54, 0.81, -0.4], [s * 0.62, 0.81, -0.4], 0.17, 0.17, brass, 20)
    b.rod([s * 0.7, 0.81, -0.4], [s * 0.77, 0.81, -0.4], 0.09, 0.09, gold, 16)
  }
  b.box(0, 0.43, 0.52, 0.65, 0.36, 0.07, paper)
  b.line('#c77745', 0.021, [-0.31, 0.58, 0.56], [0, 0.4, 0.56], [0.31, 0.58, 0.56])
  b.ball(red, 0, 0.41, 0.58, 0.083, 0.083, 0.044)
  b.part(root, 'Body')
  for (const s of sides) {
    for (let j = 0; j < 4; j++)
      b.ball(
        j % 2 ? light : plumage,
        s * (0.65 + j * 0.096),
        0.59 + 0.062 * j,
        -0.15 + j * 0.11,
        0.38,
        0.11,
        0.128,
        s * 0.38,
      )
    b.part(root, 'Wing' + s, [s * 0.42, 0.64, 0])
  }
  b.ball(plumage, 0, 1.13, 0, 0.69, 0.54, 0.52)
  for (const s of sides) {
    b.horn(plumage, [s * 0.39, 1.47, 0, 0.21], [s * 0.66, 1.79, -0.09, 0.018])
    b.ball(paper, s * 0.267, 1.14, 0.31, 0.353, 0.36, 0.24)
    b.eye(s * 0.264, 1.13, 0.534, 0.185, '#0a948c')
    b.ring(gold, s * 0.264, 1.13, 0.58, 0.229, 0.033)
    b.ball(light, s * 0.262, 1.434, 0.38, 0.235, 0.061, 0.084, s * 0.25)
  }
  b.horn(gold, [0, 1.04, 0.55, 0.117], [0, 0.91, 0.7, 0.018])
  b.part(root, 'Head', [0, 1, 0])
}
const builders = [collector, thief, guard, scout, digger, sprout, boar, glider, armadillo, courier]
const forms = new Map<number, T.Group>()
export function creature(index: number) {
  let form = forms.get(index)
  if (!form) {
    form = new T.Group()
    builders[index](form)
    const box = new T.Box3().setFromObject(form, true)
    const k = species[index].height / (box.max.y - box.min.y)
    form.scale.setScalar(k)
    form.position.y = -box.min.y * k
    forms.set(index, form)
  }
  const rig = form.clone(),
    root = new T.Group()
  root.name = species[index].name
  root.add(rig)
  const head = rig.getObjectByName('Head')!
  const tail = rig.getObjectByName('Tail'),
    drill = rig.getObjectByName('Drill')
  const wings = sides.map((s) => rig.getObjectByName('Wing' + s))
  const fists = sides.map((s) => rig.getObjectByName('Fist' + s))
  const rest = rig.position.y
  const drillRest = drill?.position.z ?? 0
  const feet = sides.flatMap((s) =>
    ['Foot', 'Hind'].map((key, i) => ({ joint: rig.getObjectByName(key + s), side: i ? -s : s })),
  )
  function animate(t: number, m?: Monster, fighting = false, gap = 0) {
    const sleep = m?.activity === 'sleep'
    const hop = index === 0 || index === 5
    const phase = (m?.walked ?? 0) * (hop ? Math.PI / 1.42 : 5.6)
    const motion = m?.moving && !m.airborne ? 1 : 0
    const lift = motion * Math.abs(Math.sin(phase))
    const boar = index === 6 && fighting && m && !m.blind
    const phaseInFight = boar ? m.counter : -1
    const windup = T.MathUtils.smoothstep(phaseInFight, -0.55, -0.16)
    const strike = T.MathUtils.smoothstep(phaseInFight, -0.16, 0)
    const recovery = m?.recoil ?? 0
    const lunge = strike * (1 - T.MathUtils.smoothstep(recovery, 0.14, 1))
    const crouch = windup - strike
    const kick = fighting && !boar ? Math.pow(Math.max(0, Math.cos(4 * Math.PI * t)), 5) : 0
    for (const { joint, side } of feet)
      if (joint) {
        joint.position.z = motion * side * Math.cos(phase) * 0.19
        joint.position.y = motion * Math.max(0, side * Math.sin(phase)) * 0.14
      }
    rig.rotation.x = (sleep ? 0.1 : 0) - kick * 0.13
    rig.rotation.z = motion * 0.048 * Math.sin(phase)
    rig.position.y = rest + (hop ? 0.37 : 0.045) * lift
    const breath = Math.sin(t * 2.7)
    head.rotation.y = 0.115 * Math.sin(1.87 * t)
    head.rotation.x = (sleep ? 0.4 : -0.13) + 0.047 * breath
    if (index === 6) {
      rig.position.y += 0.17 * Math.sin(lunge * Math.PI)
      rig.rotation.x += 0.08 * crouch - 0.12 * lunge
      if (boar) {
        head.rotation.y = 0
        head.rotation.x = 0.32 * crouch - 0.4 * lunge
      }
    }
    if (tail) tail.rotation.z = 0.16 * Math.sin(t * 3)
    if (drill) {
      drill.rotation.z = t * 3.3
      drill.position.z = drillRest
      head.rotation.set(0, 0, 0)
    }
    for (const [i, s] of sides.entries()) {
      const wing = wings[i],
        fist = fists[i]
      if (wing) wing.rotation.z = sleep ? s * 0.48 : s * 0.39 * Math.sin(t * 6.7)
      if (fist)
        fist.rotation.x = motion * s * Math.cos(phase) * 0.45 - 0.18 + 0.15 * Math.sin(t * 2.1 + i * 2)
    }
    if (m?.activity === 'attack') {
      const draw = 1 - T.MathUtils.smoothstep(m.attackLeft, 0, rhinoWindup)
      const punch = 1 - T.MathUtils.smoothstep(m.impactAge, 0.06, 0.32)
      if (drill) {
        drill.position.z += 0.36 * punch - 0.12 * draw
        drill.rotation.z += (draw - punch) * Math.PI * 2
        rig.rotation.x += 0.1 * punch - 0.08 * draw
      } else {
        rig.rotation.x += 0.21 * punch - 0.13 * draw
        for (const fist of fists) if (fist) fist.rotation.x += 0.6 * draw - 1.54 * punch
      }
    }
    if (wings[0] && !sleep) rig.position.y = rest + 0.63 + 0.12 * breath
    rig.scale.y = form!.scale.y * ((sleep ? 0.72 : 1) + 0.017 * breath - 0.065 * kick)
    if (index === 0 && m) {
      const tense = m.activity === 'charge' ? 1 - m.chargeLeft / windupSeconds : 0
      const arc = Math.sin(Math.PI * m.leapProgress)
      rig.scale.y *= 1 - 0.27 * tense + 0.12 * arc
      rig.rotation.x += 0.14 * tense - 0.32 * Math.sin(2 * Math.PI * m.leapProgress)
      head.rotation.x -= 0.24 * tense
      for (const { joint } of feet) {
        if (!joint) continue
        joint.position.z -= 0.35 * arc
        joint.position.y += 0.16 * arc
      }
    }
    // A brief lunge changes the rendered position, never the patrol route.
    return Math.max(0, gap - 1.82) * lunge - 0.1 * crouch
  }
  return {
    root,
    animate,
    get lift() {
      return rig.position.y - rest
    },
  }
}
