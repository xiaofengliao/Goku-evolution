import {
  Sculpt,
  project,
  ink,
  warm,
  light,
  peach,
  shadow,
  orange,
  gi,
  rust,
  ochre,
  cobalt,
  navy,
  blue,
  sky,
  type Section,
  type Surface,
  type XY,
} from './surface'

// The turtle insignia is built from strokes, so it also works offline and
// in the exported mesh on devices without a Japanese font.
export function crest(s: Sculpt, panel: Surface, x: number, y: number, r: number, back = false) {
  const stamp: Surface = (u, v, lift) => panel(x + ((back ? -1 : 1) * r * u) / 100, y + (r * v) / 100, lift)
  const circle = (radius: number): XY[] =>
    Array.from({ length: 48 }, (_, i) => {
      const a = (i * Math.PI) / 24
      return [radius * Math.cos(a), radius * Math.sin(a)]
    })
  s.patch(stamp, ink, circle(100), 6, 22)
  s.patch(stamp, '#fff6dd', circle(93), 8, 22)
  const draw = (points: XY[], w = 10) => s.stroke(stamp, '#100f1c', points, w, 11, 13)
  draw(
    [
      [-48, 35],
      [-30, 52],
      [-15, 76],
    ],
    12,
  )
  draw(
    [
      [-28, 57],
      [21, 59],
      [6, 37],
    ],
    10,
  )
  draw(
    [
      [-42, 36],
      [43, 38],
      [39, 7],
      [-40, 6],
      [-42, 36],
    ],
    11,
  )
  draw(
    [
      [-38, 20],
      [39, 22],
    ],
    6,
  )
  draw(
    [
      [-53, -45],
      [-51, -7],
      [51, -5],
      [49, -42],
    ],
    11,
  )
  draw(
    [
      [-50, -22],
      [47, -21],
    ],
    7,
  )
  draw(
    [
      [-55, -40],
      [49, -38],
    ],
    9,
  )
  draw(
    [
      [-4, 36],
      [-6, -49],
      [-3, -58],
      [9, -61],
      [48, -59],
      [57, -52],
      [60, -38],
    ],
    12,
  )
}

// Upper gi, undershirt, exposed collar and trapezius.
export function torso(s: Sculpt) {
  const fabric: Section[] = [
    [22, 185, 126],
    [64, 202, 146],
    [92, 252, 178],
    [132, 273, 184],
    [209, 260, 175],
    [300, 294, 194],
    [403, 336, 218],
    [498, 352, 223],
    [554, 347, 212],
    [603, 338, 195],
    [660, 313, 162],
    [702, 251, 127],
    [721, 172, 91],
  ]
  s.loft(fabric, gi, 5.5, 48)
  const front = project(fabric),
    back = project(fabric, -1)
  const p = (tint: string, pts: XY[], offset = 4) => s.patch(front, tint, pts, offset, 28)
  for (const a of [-1, 1]) {
    const m = (pts: XY[]) => pts.map(([x, y]): XY => [x * a, y])
    p(
      rust,
      m([
        [23, 83],
        [182, 176],
        [275, 298],
        [243, 189],
        [261, 124],
        [200, 98],
      ]),
    )
    p(
      ochre,
      m([
        [7, 91],
        [97, 135],
        [152, 183],
        [118, 128],
        [188, 143],
        [116, 106],
      ]),
      5,
    )
    p(
      '#ffad2e',
      m([
        [12, 117],
        [32, 130],
        [144, 271],
      ]),
    )
    p(
      '#9d2812',
      m([
        [264, 323],
        [291, 414],
        [304, 532],
        [278, 441],
      ]),
    )
    p(
      rust,
      m([
        [202, 631],
        [177, 523],
        [129, 430],
        [166, 576],
        [204, 691],
      ]),
    )
    p(
      '#ffba45',
      m([
        [182, 594],
        [216, 678],
        [252, 659],
        [216, 641],
      ]),
      5,
    )
    p(
      ochre,
      m([
        [12, 89],
        [48, 185],
        [54, 214],
        [45, 136],
      ]),
    )
    s.patch(
      back,
      rust,
      m([
        [10, 91],
        [166, 169],
        [260, 278],
        [243, 186],
        [195, 124],
        [78, 83],
      ]),
    )
    s.patch(
      back,
      ochre,
      m([
        [56, 88],
        [168, 139],
        [214, 190],
        [175, 126],
      ]),
      4,
    )
    s.patch(
      back,
      '#ffb63a',
      m([
        [45, 127],
        [85, 157],
        [148, 222],
        [117, 169],
      ]),
    )
    s.patch(
      back,
      '#aa2c0e',
      m([
        [284, 341],
        [291, 487],
        [261, 598],
        [265, 500],
      ]),
    )
    s.patch(
      back,
      '#ffbc36',
      m([
        [212, 637],
        [150, 628],
        [247, 683],
        [271, 647],
      ]),
    )
    s.patch(
      back,
      '#9d2915',
      m([
        [80, 124],
        [6, 99],
        [28, 178],
        [34, 127],
      ]),
    )
  }
  p(rust, [
    [-245, 465],
    [-201, 368],
    [-104, 238],
    [18, 91],
    [-149, 221],
    [-236, 349],
  ])
  p('#ffb231', [
    [-273, 574],
    [-222, 472],
    [-146, 395],
    [-54, 263],
    [-204, 398],
  ])
  p(
    ochre,
    [
      [-211, 659],
      [-191, 508],
      [-94, 335],
      [1, 246],
      [131, 390],
      [197, 524],
      [214, 680],
      [140, 693],
      [-169, 706],
    ],
    5,
  )
  p(
    navy,
    [
      [-200, 676],
      [-180, 528],
      [-116, 403],
      [0, 270],
      [101, 383],
      [173, 518],
      [202, 681],
      [153, 704],
      [-146, 705],
    ],
    7,
  )
  p(
    cobalt,
    [
      [-190, 656],
      [-167, 554],
      [-104, 508],
      [15, 504],
      [117, 538],
      [179, 616],
      [181, 697],
      [-155, 696],
    ],
    9,
  )
  p(
    sky,
    [
      [-184, 651],
      [-155, 603],
      [-105, 580],
      [25, 564],
      [-101, 567],
      [-174, 597],
    ],
    10,
  )
  p(
    '#101b4a',
    [
      [-158, 538],
      [-95, 480],
      [55, 471],
      [125, 505],
      [45, 452],
      [-55, 442],
    ],
    10,
  )
  p(
    '#29458d',
    [
      [-132, 464],
      [-70, 422],
      [65, 425],
      [139, 474],
      [68, 406],
      [-26, 374],
    ],
    11,
  )
  p(
    '#080f2e',
    [
      [-122, 417],
      [-37, 362],
      [39, 353],
      [89, 385],
      [1, 279],
    ],
    10,
  )
  p(
    '#ffa62c',
    [
      [-180, 468],
      [-128, 378],
      [5, 252],
      [72, 323],
      [12, 232],
      [-137, 355],
    ],
    6,
  )
  p(
    '#ffb039',
    [
      [173, 462],
      [133, 384],
      [30, 264],
      [100, 324],
    ],
    6,
  )
  // The neckline curves around the trapezius. End the shirt just below it.
  p(
    ink,
    [
      [-175, 685],
      [-167, 637],
      [-104, 603],
      [-5, 585],
      [110, 603],
      [177, 646],
      [174, 686],
    ],
    11,
  )
  const neck: Section[] = [
    [558, 159, 128, 0, 32],
    [604, 197, 154, 0, 45],
    [650, 222, 143, 0, 53],
    [681, 217, 129, 0, 50],
    [715, 182, 116, 0, 34],
    [758, 127, 112, 0, 18],
    [813, 112, 105, 0, 21],
    [881, 104, 99, 0, 36],
  ]
  s.loft(neck, (n, p) => (p[1] > 785 ? '#bf5b40' : n.x > 0.52 ? shadow : peach), 2)
  const chest = project(neck)
  s.patch(
    chest,
    shadow,
    [
      [-103, 793],
      [98, 799],
      [9, 682],
      [-48, 747],
    ],
    4,
    22,
  )
  for (const a of [-1, 1]) {
    const m = (pts: XY[]) => pts.map(([x, y]): XY => [x * a, y])
    s.patch(
      chest,
      warm,
      m([
        [14, 646],
        [32, 689],
        [94, 781],
        [37, 667],
      ]),
      6,
      18,
    )
    s.patch(
      chest,
      light,
      m([
        [23, 651],
        [163, 682],
        [134, 636],
        [19, 616],
      ]),
      5,
      18,
    )
    s.stroke(
      chest,
      warm,
      m([
        [8, 633],
        [36, 654],
        [159, 680],
      ]),
      4,
      8,
      16,
    )
  }
  s.patch(
    chest,
    ink,
    [
      [-8, 625],
      [0, 614],
      [7, 625],
      [0, 633],
    ],
    5,
    7,
  )
  s.patch(
    back,
    navy,
    [
      [-184, 696],
      [-106, 655],
      [0, 646],
      [106, 655],
      [184, 696],
      [96, 675],
      [0, 666],
      [-96, 675],
    ],
    5,
    19,
  )
  for (const side of [-1, 1]) {
    const mirror = (pts: XY[]) => pts.map(([x, y]): XY => [x * side, y])
    // Raised lapels cover the join between the undershirt and the collar.
    p(
      navy,
      mirror([
        [132, 615],
        [156, 649],
        [159, 696],
        [188, 690],
        [176, 642],
        [159, 606],
        [111, 587],
      ]),
      30,
    )
    p(
      orange,
      mirror([
        [193, 690],
        [215, 677],
        [186, 563],
        [149, 491],
        [176, 610],
      ]),
      29,
    )
    p(
      '#ffb430',
      mirror([
        [208, 679],
        [238, 673],
        [209, 657],
        [183, 582],
      ]),
      32,
    )
  }
  crest(s, front, 191, 424, 72)
  crest(s, back, 0, 428, 184, true)
}

export function waist(s: Sculpt) {
  // One continuous seat attached to the pelvis. The fabric rounds over
  // the back of both thighs and tucks under them as the legs swing apart.
  const seat: Section[] = [
    [-137, 30, 47, 0, -24],
    [-115, 102, 97, 0, -13],
    [-94, 167, 131, 0, -26],
    [-78, 208, 158, 0, -28],
    [-60, 233, 171, 0, -33],
    [-39, 252, 179, 0, -28],
    [-14, 233, 169, 0, -12],
    [6, 224, 163, 0, -2],
    [78, 207, 144],
  ]
  function seam(x: number, y: number) {
    return 20 * Math.exp(-((x / 51) ** 2) - ((y + 87) / 70) ** 2)
  }
  s.sweep(
    seat.length,
    44,
    (i, a) => {
      const [y, w, d, , z = 0] = seat[i]
      const x = w * Math.sin(a)
      const depth = Math.cos(a)
      return [x, y, z + d * depth + (depth < 0 ? seam(x, y) : 0)]
    },
    (normal, point) => (point[2] < -60 && point[1] > -111 ? orange : gi(normal, point)),
    3,
  )
  const band: Section[] = [
    [4, 230, 170],
    [10, 234, 172],
    [35, 232, 171],
    [61, 219, 165],
    [100, 226, 168],
    [119, 229, 171],
    [125, 219, 163],
  ]
  s.loft(band, blue, 4.5)
  for (let i = 0; i < 3; i++) {
    const h = 10 + 34 * i
    s.sweep(
      4,
      36,
      (j, a) => {
        const r = [224, 238, 235, 226][j] + (i === 1 ? -6 : 0)
        return [
          r * Math.sin(a),
          h + [0, 10, 23, 38][j] + Math.sin(2 * a + i * 2.3) * 7,
          r * 0.746 * Math.cos(a),
        ]
      },
      blue,
      1.6,
    )
  }
  s.oval([0, 67, 171], [49, 48, 38], blue, 3.5)
  for (const k of [-1, 1]) {
    s.loft(
      [
        [43, 21, 28, 17 * k, 175],
        [56, 27, 26, 26 * k, 184],
        [91, 26, 28, 25 * k, 181],
        [107, 13, 20, 19 * k, 178],
      ],
      blue,
      2,
      16,
    )
  }
}

export function sash(s: Sculpt, side: number) {
  const len = side === 1 ? 343 : 425
  s.sweep(
    13,
    14,
    (i, a) => {
      const t = 1 - i / 12
      const x = (32 + 13 * t) * Math.sin(a)
      return [
        x + side * (49 + 34 * t) * t,
        -t * len + Math.sin(a) * t ** 5 * 22,
        16 * Math.cos(a) + 55 * Math.sin(t * 2.32) + 11 * Math.sin(3 * a),
      ]
    },
    blue,
    3.5,
  )
}
