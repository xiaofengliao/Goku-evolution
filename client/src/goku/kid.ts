import * as T from 'three'
import { type Point, type XY, type Section, Sculpt, project, ink, skin, blue, gi, cel, warm } from './surface'
import { locks, ear } from './head'
import { crest, sash, waist } from './outfit'
import { forearm, thigh, lowerLeg } from './limbs'

export type Expression = 'grin' | 'cheer' | 'oops' | 'laugh' | 'wish' | 'hungry' | 'focus'
const colors: Record<string, string> = {
  '#791b13': '#92321a',
  '#bb3612': '#ec6a11',
  '#842112': '#ae3e14',
  '#ff8214': '#ffb50e',
  '#ffb435': '#ffdf48',
  '#ffb836': '#ffe467',
  '#ffbd83': '#ffcb97',
  '#ffdfb0': '#ffe5c6',
  '#d97851': '#e68c65',
  '#a44432': '#ad5341',
  '#203b83': '#193693',
  '#446abf': '#395ce2',
}
const ellipse = (x: number, y: number, w: number, h: number, n = 36): XY[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n
    return [x + Math.cos(a) * w, y + Math.sin(a) * h]
  })

function face(s: Sculpt, mood: Expression) {
  const profile: Section[] = [
    [-93, 11, 14, 0, 60],
    [-90, 34, 32, 0, 48],
    [-83, 53, 51, 0, 36],
    [-72, 72, 71, 0, 23],
    [-55, 88, 86, 0, 15],
    [-33, 99, 98, 0, 8],
    [-12, 103, 103, 0, 5],
    [18, 104, 104, 0, 3],
    [58, 105, 101],
    [96, 100, 95],
    [126, 87, 83],
    [160, 44, 51],
    [174, 10, 12],
  ]
  s.loft(profile, (n) => (n.x > 0.73 || n.z < 0.1 ? '#e58b6c' : n.x < -0.48 ? '#ffe1bb' : '#ffd5ac'), 2.5, 64)
  const surface = project(profile)
  const fill = (color: string, points: XY[], o = 3) => s.patch(surface, color, points, o, 8)
  const draw = (color: string, points: XY[], width: number, o = 4) =>
    s.stroke(surface, color, points, width, o, 6)
  for (const k of [-1, 1]) {
    ear(s, k)
    const flip = (p: XY[]): XY[] => p.map(([x, y]) => [x * k, y])
    fill('#ffa181', ellipse(k * 63, -38, 19, 5.4), 2)
    for (const x of [52, 60, 68])
      draw(
        '#d86b53',
        flip([
          [x, -42],
          [x + 4, -35],
        ]),
        1.45,
      )
    if (mood === 'laugh' || mood === 'wish') {
      draw(
        ink,
        flip(
          mood === 'laugh'
            ? [
                [11, -17],
                [21, -5],
                [37, 1],
                [48, 0],
                [61, -9],
                [65, -16],
              ]
            : [
                [11, -11],
                [26, -17],
                [41, -18],
                [54, -15],
                [62, -9],
              ],
        ),
        5,
      )
    } else {
      const eye = ellipse(k * 36, 0, mood === 'oops' ? 31 : 30, 34, 48)
      fill(ink, eye)
      fill('#fffdf2', ellipse(k * 36, -1, 28.2, 32.6, 48), 4.45)
      if (mood === 'hungry') {
        fill(
          '#ff8515',
          flip([
            [27, 23],
            [33, 5],
            [49, 1],
            [34, -4],
            [27, -23],
            [22, -4],
            [7, 1],
            [21, 6],
          ]),
          6,
        )
      } else {
        fill('#140f1d', ellipse(k * 23, -1, mood === 'oops' ? 3.2 : 6.5, mood === 'oops' ? 6 : 12.3), 6)
        if (mood !== 'oops') fill('#fff', ellipse(k * 23 - 1.4, 5, 2.1, 3), 7)
      }
    }
    fill(
      ink,
      flip(
        mood === 'focus'
          ? [
              [6, 10],
              [12, 10],
              [61, 38],
              [74, 44],
              [65, 31],
              [18, 6],
              [11, 4],
            ]
          : [
              [9, 32],
              [24, 45],
              [41, 50],
              [56, 48],
              [68, 39],
              [47, 44],
              [31, 43],
              [18, 37],
            ],
      ),
      7,
    )
  }
  draw(
    warm,
    [
      [-3, -34],
      [-1, -30],
      [4, -30],
    ],
    1.8,
  )
  if (mood === 'grin' || mood === 'wish' || mood === 'focus') {
    draw(
      ink,
      [
        [-17, -52],
        [-10, -55],
        [2, -55],
        [16, -51],
        [22, -45],
      ],
      2.3,
    )
  } else if (mood === 'oops') {
    fill(ink, ellipse(0, -59, 8, 10))
    fill('#c85b55', ellipse(0, -62, 5, 5), 4)
  } else {
    fill(ink, [
      [-36, -45],
      [-17, -47],
      [6, -47],
      [35, -43],
      [29, -61],
      [19, -73],
      [6, -78],
      [-8, -78],
      [-23, -72],
      [-31, -61],
    ])
    fill(
      '#7d2534',
      [
        [-33, -47],
        [31, -46],
        [26, -60],
        [14, -72],
        [-9, -75],
        [-25, -66],
      ],
      4,
    )
    fill(
      '#ff6970',
      [
        [-23, -67],
        [-13, -61],
        [5, -59],
        [19, -62],
        [24, -65],
        [16, -72],
        [4, -76],
        [-11, -75],
      ],
      5,
    )
    fill(
      '#fffdf0',
      [
        [-33, -47],
        [-11, -49],
        [12, -49],
        [32, -46],
        [27, -54],
        [10, -56],
        [-21, -56],
        [-30, -53],
      ],
      5,
    )
  }
  locks(s, true)
}

function tunic(s: Sculpt) {
  const top: Section[] = [
    [50, 200, 145],
    [84, 233, 169],
    [122, 264, 189],
    [168, 275, 191],
    [217, 255, 187],
    [318, 285, 203],
    [403, 299, 199],
    [463, 286, 178],
    [512, 265, 144],
    [537, 214, 117],
    [548, 135, 98],
  ]
  s.loft(top, gi, 5.5, 48)
  const a = project(top),
    b = project(top, -1)
  s.loft(
    [
      [432, 82, 86],
      [495, 136, 112],
      [602, 125, 114],
      [665, 113, 102],
    ],
    skin,
    3,
  )
  s.patch(
    a,
    ink,
    [
      [-155, 540],
      [147, 540],
      [0, 274],
    ],
    4,
  )
  s.patch(
    a,
    '#ffcc9e',
    [
      [-147, 540],
      [140, 540],
      [1, 296],
    ],
    6,
    16,
  )
  s.patch(
    a,
    '#da7956',
    [
      [-144, 540],
      [140, 540],
      [99, 468],
      [12, 419],
      [-84, 460],
    ],
    8,
  )
  for (const side of [1, -1]) {
    const mirror = (points: XY[]) => points.map(([x, y]): XY => [side * x, y])
    s.patch(
      a,
      '#f27614',
      mirror([
        [148, 538],
        [189, 528],
        [60, 306],
        [0, 266],
      ]),
      5,
      20,
    )
    s.patch(
      a,
      '#ffe558',
      mirror([
        [151, 538],
        [164, 532],
        [100, 408],
        [0, 282],
      ]),
      7,
    )
    s.patch(
      a,
      '#bb4014',
      mirror([
        [6, 94],
        [222, 150],
        [253, 207],
        [90, 144],
        [175, 205],
        [15, 135],
      ]),
    )
    s.patch(
      b,
      '#ef7311',
      mirror([
        [218, 176],
        [54, 99],
        [24, 122],
      ]),
    )
    s.stroke(
      a,
      ink,
      mirror([
        [231, 421],
        [223, 483],
        [196, 535],
      ]),
      4,
    )
  }
  crest(s, a, 166, 348, 86)
  crest(s, b, 0, 350, 153, true)
  s.stroke(
    b,
    ink,
    [
      [-259, 489],
      [247, 133],
    ],
    45,
    14,
    14,
  )
  s.stroke(
    b,
    '#edc995',
    [
      [-259, 489],
      [247, 133],
    ],
    33,
    16,
    14,
  )
  s.stroke(
    a,
    ink,
    [
      [-214, 523],
      [28, 255],
      [169, 117],
    ],
    23,
    14,
    14,
  )
  s.stroke(
    a,
    '#ffe7bf',
    [
      [-214, 523],
      [28, 255],
      [169, 117],
    ],
    16,
    16,
    14,
  )
  s.oval([27, 253, 206], [23, 19, 15], '#ffd296', 3)
}

function staff(s: Sculpt) {
  const lacquer = cel('#790c24', '#ba1822', '#f53125', '#ff9360')
  s.loft(
    [
      [-917, 32, 32],
      [-910, 44, 44],
      [-883, 46, 46],
      [883, 46, 46],
      [910, 44, 44],
      [917, 32, 32],
    ],
    lacquer,
    5,
    24,
  )
  for (const k of [-1, 1]) {
    for (const pos of [746, 790]) {
      const y = pos * k
      s.loft(
        [
          [y - 10, 46, 46],
          [y - 7, 49, 49],
          [y + 8, 49, 49],
          [y + 11, 46, 46],
        ],
        '#ffbc31',
        2,
      )
    }
  }
}
function slippers(s: Sculpt) {
  s.loft(
    [
      [-124, 112, 184, 0, 82],
      [-102, 112, 183, 0, 82],
      [-65, 110, 176, 0, 76],
      [-29, 101, 151, 0, 54],
      [2, 93, 111, 0, 22],
      [18, 86, 94, 0, 4],
    ],
    blue,
    4,
    32,
  )
  s.loft(
    [
      [-131, 106, 184, 0, 82],
      [-126, 113, 190, 0, 82],
      [-109, 115, 191, 0, 82],
      [-98, 112, 189, 0, 82],
    ],
    cel('#8a5c42', '#d49b67', '#ffdc98', '#fff4cf'),
    2.5,
    32,
  )
}
const parts = new Map<string, T.BufferGeometry>()
export function kid(mood: Expression = 'grin') {
  const root = new T.Group()
  root.name = 'KidGoku'
  root.rotation.y = Math.PI
  const material = new T.MeshBasicMaterial({ vertexColors: true })
  const add = (parent: T.Object3D, name: string, offset: Point, make: (s: Sculpt) => void, scale = 0.001) => {
    const key = name === 'Head' ? name + mood : name
    if (!parts.has(key)) {
      const s = new Sculpt(colors)
      make(s)
      parts.set(key, s.geometry(scale))
    }
    const group = name === 'PowerPole' ? new T.Object3D() : new T.Group()
    group.position.set(...offset)
    group.name = name
    const mesh = new T.Mesh(parts.get(key), material)
    mesh.name = name + '_surface'
    mesh.castShadow = true
    group.add(mesh)
    parent.add(group)
    return group
  }
  const hips = add(root, 'Hips', [0, 1.104, 0], waist)
  const torso = add(hips, 'Spine', [0, 0.045, 0], tunic)
  add(torso, 'Head', [0, 0.765, -0.098], (s) => face(s, mood), 0.00272)
  for (const k of [-1, 1]) {
    const suffix = k === 1 ? '_R' : '_L'
    const arm = add(torso, 'UpperArm' + suffix, [k * 0.294, 0.438, 0], (s) => {
      s.loft(
        [
          [-357, 42, 49],
          [-335, 71, 71],
          [-268, 85, 82],
          [-166, 95, 98],
          [-72, 99, 103],
          [0, 104, 105],
          [54, 86, 94],
          [79, 46, 54],
        ],
        skin,
        5,
      )
      s.loft(
        [
          [-47, 104, 119],
          [-23, 125, 132],
          [28, 120, 128],
          [72, 106, 113, 17 * k],
          [103, 48, 49, 55 * k],
        ],
        gi,
        4,
      )
    })
    arm.rotation.z = k * 0.18
    const elbow = add(arm, 'Forearm' + suffix, [0, -0.318, 0], (s) => forearm(s, -k))
    elbow.children[0].scale.set(1, 0.8, 1)
    elbow.rotation.x = 0.19
    const leg = add(hips, 'Thigh' + suffix, [k * 0.134, -0.012, 0], (s) => thigh(s, -k))
    const knee = add(leg, 'Shin' + suffix, [0, -0.533, 0], (s) => lowerLeg(s, -k, true))
    add(knee, 'Foot' + suffix, [0, -0.433, 0], slippers)
    add(hips, 'Sash' + suffix, [k * 0.018, 0.064, -0.194], (s) => sash(s, -k))
  }
  const pole = add(torso, 'PowerPole', [0, 0.295, 0.285], staff)
  pole.rotation.z = -1.12
  // An articulated chain follows a curve from the sacrum. Mesh children keep the
  // main skeleton's joint order compatible with the existing gait recordings.
  let parent: T.Object3D = hips
  for (let i = 0; i < 16; i++) {
    const key = i === 15 ? 'tip' : 'fur'
    if (!parts.has(key)) {
      const s = new Sculpt()
      s.oval([0, 0, -51], [i === 15 ? 54 : 47, 47, 80], cel('#451b1c', '#672d21', '#965133', '#c37946'), 3.2)
      parts.set(key, s.geometry())
    }
    const link = new T.Mesh(parts.get(key), material)
    link.position.set(0, i ? 0 : -0.032, i ? 0.096 : 0.138)
    link.castShadow = true
    link.name = 'Tail' + i
    parent.add(link)
    parent = link
  }
  wag(root, 0, 0, 0)
  return root
}

export function wag(root: T.Group, time: number, run: number, stride: number) {
  let link = root.getObjectByName('Tail0')!
  const wave = Math.sin(time * 3.6)
  for (let i = 0; i < 16; i++) {
    const u = i / 15
    const rise =
      i === 0
        ? 0.31 - 0.23 * run
        : -0.155 * Math.sin(u * 2.7) + 0.069 * run + 0.037 * Math.sin(5 * u - 3 * time)
    const swing =
      i === 0
        ? 0.44 + 0.17 * stride + 0.08 * wave
        : 0.122 * Math.cos(u * 2.54) - 0.055 * run + 0.064 * Math.sin(u * 5 - time * 3.6)
    link.rotation.set(rise, swing, 0)
    link = link.children[0]
  }
}
