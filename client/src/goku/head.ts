import * as T from 'three'
import {
  Sculpt,
  project,
  ink,
  warm,
  skin,
  light,
  shadow,
  type Point,
  type XY,
  type Section,
  type Shade,
} from './surface'

const black = '#07060e'
const hair: Shade = (n) =>
  n.y > 0.72 && n.x < 0.13 ? '#262338' : n.y > 0.35 && n.x < 0.49 ? '#151323' : black

// Each lock has its own curved spine and taper. The fringe sweeps forward
// independently from the silhouette and the shorter layers over the nape.
export function locks(s: Sculpt, kid = false) {
  const lock = (start: Point, control: Point, end: Point, w: number, d: number, bang = false) => {
    if (kid) {
      // A shorter, swept fringe leaves room for the round eyes.
      if (bang) {
        end[1] += 25
        control[1] += 14
        end[2] += 7
      } else if (end[1] > 200 && end[2] > -90) end[1] -= 25
    }
    const curve = new T.QuadraticBezierCurve3(
      new T.Vector3(...start),
      new T.Vector3(...control),
      new T.Vector3(...end),
    )
    const profile = bang
      ? [0.66, 0.89, 1, 0.97, 0.89, 0.78, 0.65, 0.49, 0.32, 0.16, 0.015]
      : [0.6, 0.86, 1, 0.99, 0.91, 0.82, 0.69, 0.54, 0.36, 0.18, 0.012]
    const rows = profile.map((r, i) => {
      const t = i / (profile.length - 1)
      const p = curve.getPoint(t),
        dir = curve.getTangent(t)
      const side = new T.Vector3(dir.y, -dir.x, 0).normalize()
      return { p, side: side.clone().multiplyScalar(r * w), front: side.cross(dir).multiplyScalar(r * d) }
    })
    s.sweep(
      rows.length,
      16,
      (i, a) => {
        const { p, side, front } = rows[i]
        return p.clone().addScaledVector(side, Math.sin(a)).addScaledVector(front, Math.cos(a)).toArray()
      },
      hair,
    )
  }
  s.oval([0, 112, -28], [126, 131, 123], hair, 0, 32)
  s.oval([0, 22, -54], [116, 111, 99], hair, 0, 28)
  // Tall crown leaning to his right, long lateral spines and low short tufts.
  lock([-9, 137, -20], [44, 263, -26], [-48, 371, -53], 55, 64)
  lock([-31, 134, 1], [-87, 298, 8], [-241, 309, 4], 74, 71)
  lock([-59, 101, 9], [-167, 209, 2], [-309, 150, 0], 66, 72)
  lock([-58, 59, -42], [-160, 87, -90], [-254, 29, -113], 53, 65)
  lock([-44, 12, -52], [-124, -7, -94], [-179, -52, -134], 37, 48)
  lock([34, 113, -34], [132, 172, -51], [239, 141, -92], 56, 65)
  lock([66, 78, -8], [168, 119, 31], [277, 69, -5], 50, 62)
  lock([64, 30, -38], [164, 39, -58], [205, -7, -78], 39, 53)
  lock([42, 4, -67], [116, -29, -93], [151, -42, -127], 30, 38)
  // Stagger the rear spikes so a profile isn't just an extrusion.
  lock([-27, 87, -67], [-80, 215, -161], [-136, 249, -222], 67, 65)
  lock([7, 81, -84], [105, 177, -147], [143, 182, -220], 61, 67)
  lock([-29, 44, -74], [-112, 103, -178], [-192, 87, -217], 48, 58)
  lock([16, 35, -78], [96, 93, -183], [139, 55, -237], 46, 58)
  lock([0, 26, -91], [-54, 45, -181], [-88, -23, -251], 45, 60)
  lock([3, 9, -72], [67, -33, -150], [82, -64, -200], 36, 38)
  lock([0, 0, -81], [-45, -39, -124], [-73, -93, -157], 31, 32)
  // The two main bangs leave the characteristic triangular gap over the brow.
  lock([-18, 123, 57], [-84, 99, 88], [-89, 9, 63], 30, 26, true)
  lock([19, 151, 63], [-56, 89, 132], [-37, -7, 114], 32, 22, true)
  lock([37, 146, 64], [83, 76, 119], [29, 10, 113], 30, 25, true)
  lock([75, 113, 20], [110, 55, 61], [64, 13, 83], 23, 22, true)
  for (const k of [-1, 1]) lock([89 * k, 59, 27], [107 * k, 39, 19], [94 * k, -6, 31], 17, 23, true)
}

export function ear(s: Sculpt, k: number) {
  const rows: Section[] = [
    [-49, 5, 7, k * 91, 2],
    [-44, 14, 9, k * 99, 4],
    [-24, 24, 14, k * 107, 5],
    [-1, 24, 16, k * 115, 7],
    [22, 18, 12, k * 119, 9],
    [30, 10, 7, k * 117, 9],
    [31, 5, 5, k * 116, 8],
  ]
  s.loft(rows, skin, 2.3, 20)
  const surface = project(rows)
  const mirror = (path: XY[]) => path.map(([x, y]): XY => [x * k, y])
  s.patch(
    surface,
    '#ba5536',
    mirror([
      [102, -24],
      [104, 1],
      [119, 20],
      [126, 15],
      [123, -3],
      [117, 0],
      [113, -17],
    ]),
    2,
    8,
  )
  s.stroke(
    surface,
    warm,
    mirror([
      [102, 2],
      [116, 19],
      [123, 19],
      [127, 12],
      [124, 1],
    ]),
    3,
    3,
    7,
  )
  s.stroke(
    surface,
    ink,
    mirror([
      [118, 3],
      [110, 4],
      [108, -5],
      [114, -12],
      [104, -24],
      [101, -20],
    ]),
    2.7,
    4,
    7,
  )
}

export function sculptHead(s: Sculpt) {
  const jaw: Section[] = [
    [-100, 10, 17, 0, 63],
    [-96, 21, 31, 0, 52],
    [-87, 36, 48, 0, 39],
    [-65, 66, 72, 0, 20],
    [-39, 87, 89, 0, 6],
    [-14, 97, 96, 0, 1],
    [12, 100, 100],
    [43, 102, 100],
    [79, 103, 97],
    [120, 94, 92],
    [154, 62, 67],
    [173, 19, 25],
  ]
  s.loft(jaw, (n) => (n.x > 0.77 || n.z < 0.15 ? shadow : '#ffce9d'), 2.4, 48)
  const face = project(jaw)
  const paint = (color: string, shape: XY[], offset = 2) => s.patch(face, color, shape, offset, 9)
  const line = (color: string, shape: XY[], w = 2, offset = 4) => s.stroke(face, color, shape, w, offset, 8)
  paint(black, [
    [-73, 39],
    [-22, 72],
    [36, 96],
    [40, 112],
    [-60, 109],
  ])
  paint(black, [
    [32, 100],
    [83, 70],
    [61, 37],
  ])
  paint(light, [
    [-71, 31],
    [-41, 33],
    [-8, 18],
    [-12, -29],
    [-26, -75],
    [-57, -57],
    [-76, -37],
  ])
  paint('#f59f6e', [
    [56, 66],
    [94, 28],
    [85, -33],
    [64, -55],
    [69, -23],
    [43, -6],
  ])
  for (const k of [-1, 1]) {
    ear(s, k)
    const m = (points: XY[]) => points.map(([x, y]): XY => [x * k, y])
    paint(
      '#e98959',
      m([
        [4, -7],
        [23, 15],
        [85, 51],
        [79, 21],
        [66, 14],
        [35, -8],
        [12, -17],
      ]),
      3,
    )
    paint(
      '#371921',
      m([
        [8, -4],
        [34, 10],
        [79, 27],
        [71, -10],
        [19, -12],
        [12, -8],
      ]),
      4.3,
    )
    paint(
      '#fffcf2',
      m([
        [13, -4],
        [45, 8],
        [74, 21],
        [69, -7],
        [21, -10],
        [13, -7],
      ]),
      5.6,
    )
    paint(
      '#cbbec6',
      m([
        [13, -4],
        [73, 21],
        [72, 15],
        [41, 3],
        [19, -5],
      ]),
      6,
    )
    // Black irises sit against the top eyelid, never in the middle of the whites.
    paint(
      '#100c17',
      m([
        [21, 0],
        [24, 6],
        [35, 7],
        [36, 0],
        [33, -5],
        [28, -7],
        [24, -6],
      ]),
      7,
    )
    paint(
      black,
      m([
        [4, -2],
        [10, 4],
        [26, 13],
        [51, 29],
        [87, 42],
        [76, 17],
        [68, 20],
        [36, 7],
        [14, -5],
        [7, -6],
      ]),
      8,
    )
    line(
      warm,
      m([
        [3, 24],
        [4, 6],
        [7, -2],
      ]),
      1.7,
      5,
    )
    line(
      warm,
      m([
        [10, 10],
        [18, 19],
        [30, 27],
      ]),
      1.4,
      5,
    )
    paint(
      '#c16a4c',
      m([
        [25, -17],
        [65, -13],
        [50, -19],
        [34, -19],
      ]),
      3,
    )
    line(
      warm,
      m([
        [31, -17],
        [57, -14],
      ]),
      1.35,
      4,
    )
    line(
      warm,
      m([
        [57, -21],
        [66, -17],
      ]),
      1.25,
      4,
    )
  }
  // Projecting nose bridge, nostril and lip lines.
  const tip: Point = [0, -31, 119],
    left: Point = [-8, -35, 96],
    right: Point = [9, -34, 96]
  s.face([0, 2, 99], left, tip, light)
  s.face([0, 2, 99], tip, right, '#f6a371')
  s.face(left, right, tip, '#aa4736')
  s.face([-4, -28, 99], left, tip, '#ffca90')
  s.face([-1, -33, 119], [1, -33, 119], [1, -17, 110], warm)
  s.face(left, tip, [-1, -32, 117], warm)
  s.face(right, tip, [0, -32, 117], warm)
  s.face([-2, -17, 111], tip, [-2, -30, 119], warm)
  line(
    ink,
    [
      [-9, -35],
      [-2, -39],
      [7, -36],
    ],
    2,
    4,
  )
  paint(
    '#e79563',
    [
      [-19, -56],
      [1, -55],
      [18, -57],
      [5, -61],
      [-7, -60],
    ],
    2.4,
  )
  line(
    ink,
    [
      [-21, -57],
      [-8, -54],
      [9, -54],
      [21, -57],
    ],
    2.5,
  )
  line(
    warm,
    [
      [-7, -65],
      [6, -65],
    ],
    1.6,
  )
  locks(s)
}
