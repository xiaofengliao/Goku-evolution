// Coordinates refer to the original design drawing. Wrapping its edges
// toward the poles preserves the districts on the new oval island.
export interface Point {
  x: number
  z: number
}
export type Line = [number, number][]
export const scale = 1200 / 1700
// Fixed design screen in world units, independent of camera and display.
export const screen = { x: 24, z: 19 }
export const limits = { x: 600, z: 450 }
export const midX = 18.5
export const midZ = -94

export function point(u: number, v: number): Point {
  const y = (v - 475) / (152 / 0.24)
  return { x: midX + (u - 850) * scale * (1 - 0.46 * y * y), z: midZ + y * limits.z }
}

function bridge(u: number, v: number, degrees: number, name: string) {
  const angle = (degrees * Math.PI) / 180
  return { ...point(u, v), name, angle, dx: Math.cos(angle), dz: Math.sin(angle) }
}

// Round the outline of the island, keeping its ten districts in the same
// order. Converting back to plan coordinates keeps all spline fields aligned.
export const shoreline: Line = (() => {
  const pts = Array.from({ length: 160 }, (_, i) => {
    const a = (i * Math.PI) / 80
    const r =
      1 +
      0.033 * Math.sin(6 * a + 0.4) +
      0.036 * Math.cos(9 * a - 0.9) +
      0.014 * Math.sin(13 * a + 1.1) +
      0.012 * Math.cos(3 * a - 0.2)
    return [r * Math.cos(a), r * Math.sin(a)]
  })
  function normalize(axis: number) {
    const values = pts.map((p) => p[axis])
    const lo = Math.min(...values),
      hi = Math.max(...values)
    return (v: number) => 0.997 * ((2 * (v - lo)) / (hi - lo) - 1)
  }
  const horizontal = normalize(0),
    vertical = normalize(1)
  return pts.map(([x, y]): [number, number] => {
    const t = vertical(y)
    return [850 + (850 * horizontal(x)) / (1 - 0.46 * t * t), 475 + (t * 152) / 0.24]
  })
})()
// prettier-ignore
export const rivers: Line[] = [
  [[868,-186],[950,-82],[876,24],[925, 143], [922, 219], [874, 261], [826, 297], [845, 347], [930, 387], [942, 444], [906, 489],
    [844, 512], [800, 558], [819, 612], [903, 649], [969, 685], [966, 739], [985, 786], [1033, 840],[996,899],[938,961],[960,1049],[910,1140]],
  [[914, 652], [1003, 636], [1092, 583], [1171, 584], [1242, 640], [1292, 677], [1406, 643], [1454, 650],[1555,690],[1640,647],[1720,630]]
]
export const bridges = [
  bridge(943.7, 425.6, -7, '云顶桥'),
  bridge(969.4, 753.6, -10, '南渡桥'),
  bridge(1147.7, 578.3, 85, '风车桥'),
]
// prettier-ignore
export const lakes: Line[] = [
  [[708, 192], [750, 174], [784, 195], [763, 225], [720, 231], [690, 218]],
  [[706, 571], [748, 552], [764, 588], [721, 631], [672, 613]],
  [[121, 455], [156, 429], [184, 449], [175, 480], [119, 491]],
  [[1272, 786], [1302, 741], [1353, 739], [1378, 783], [1327, 806]]
]
// prettier-ignore
export const ridges: [number, number, number][][] = [
  [[345, 557, 34], [327, 498, 37], [334, 437, 33], [342, 389, 35], [356, 334, 38], [385, 292, 30],
    [431, 294, 33], [493, 293, 34], [555, 298, 37], [610, 336, 39], [656, 387, 35], [666, 443, 33],
    [649, 508, 33], [621, 545, 27]],
  [[1051, 265, 24], [1067, 319, 30], [1126, 350, 43], [1171, 355, 38], [1224, 329, 31], [1284, 335, 42],
    [1327, 373, 35], [1301, 426, 31], [1282, 482, 30]],
  [[348, 119, 22], [306, 157, 27], [278, 205, 25], [304, 236, 28], [337, 230, 19]],
  [[352, 646, 24], [386, 681, 25], [443, 691, 26], [493, 665, 27], [564, 659, 36], [619, 712, 29],
    [657, 753, 23]],
  [[1068, 675, 18], [1105, 716, 25], [1163, 732, 23], [1194, 755, 24], [1212, 802, 22]],
  [[1405, 472, 19], [1443, 484, 22], [1472, 512, 21]],
  [[1406, 804, 19], [1434, 829, 24], [1476, 841, 23], [1486, 881, 18]],
  [[1410, 952, 18], [1435, 987, 22], [1464, 1009, 17]]
]
export const tunnels = [
  { ...point(356, 334), eastWest: true, length: 59 * scale, name: '西岚隧道' },
  { ...point(1159, 352), eastWest: false, length: 58 * scale, name: '穿云隧道' },
]
// prettier-ignore
export const trails: Line[] = [
  [[85, 847], [117, 862], [167, 861], [325, 875], [468, 909], [587, 874], [675, 856], [785, 871], [850, 824],
    [889, 766], [969.4, 753.6], [1025, 741], [1102, 804], [1172, 858], [1281, 877]],
  [[704, 859], [739, 795], [701, 713], [719, 668]],
  [[1120, 475], [1154.1, 420], [1156, 392], [1159, 352], [1163.2, 312], [1167.5, 277], [1174, 255], [1268, 222], [1378, 220]],
  [[719, 668], [774, 610], [777, 572], [774, 535], [807, 466], [861, 437], [914, 429], [943.7, 425.6],
    [974, 422], [1017, 430], [1018, 492], [1050, 538], [1128, 535], [1146, 553], [1147, 568], [1147.7, 578.3],
    [1150, 611], [1152, 655], [1234, 725], [1252, 829], [1281, 877]],
  [[1018, 492], [1120, 475], [1209, 511], [1268, 561], [1362, 550], [1459, 562], [1544, 483]],
  [[784, 257], [674, 228], [639, 185], [710, 124], [739, 74], [692, 29], [678, -8], [745, 1], [846, -32],
    [860, 19], [812, 72], [739, 74]],
  [[974, 422], [979, 362], [969, 284], [1010, 240], [1056, 211], [1102, 183], [1159, 276]],
  [[674, 228], [544, 222], [465, 205], [404, 151], [437, 104]],
  [[465, 205], [410, 224], [378, 246], [324, 282], [267, 334], [222, 404], [229, 456], [215, 490], [258, 567],
    [347, 605], [409, 570], [501, 501], [518, 414]],
  [[267, 334], [297, 334], [356, 334], [415, 334], [475, 343], [517, 374], [518, 414]],
  [[409, 570], [487, 585], [591, 583], [620, 595], [664, 574], [687, 527], [721, 488], [807, 466]],
  [[591, 583], [661, 655], [719, 668]],
  [[784, 257], [761, 322], [765, 405], [766, 447], [807, 466]],
  [[812, 72], [840, 134], [821, 202], [784, 257]],
  [[1234, 725], [1298, 709], [1396, 741], [1485, 756], [1517, 791]],
  [[1281, 877], [1357, 894], [1422, 912]]
]

// Arrival coordinates, not the centres of the buildings.
export const spawn = point(785, 871)
export const sites = [
  { ...point(437, 104), name: '霜松雪岭' },
  { ...point(745, -23), name: '星泉古殿' },
  { ...point(1301, 215), name: '赤霞石林' },
  { ...point(211, 457), name: '绯樱林' },
  { ...point(766, 447), name: '云顶武场' },
  { ...point(1364, 531), name: '风车原野' },
  { ...point(115, 857), name: '潮汐长岬' },
  { ...spawn, name: '溪畔小径' },
  { ...point(1335, 942), name: '灰烬荒原' },
  { ...point(502, 431), name: '回月山湾' },
]
export const lookouts = tunnels.map((t) => ({
  x: t.x + (t.eastWest ? t.length - 0.5 : 0),
  z: t.z + (t.eastWest ? 0 : t.length - 0.5),
  name: t.name,
}))
export const destinations = [...sites, ...lookouts, ...bridges]

// Authored display positions for free roam. The order also fixes the roster and star numbers.
export const orbs = [
  [215, 864],
  [210, 349],
  [432, 245],
  [583, 410],
  [855, -41],
  [1275, 214],
  [1350, 916],
].map(([u, v], i) => ({ ...point(u, v), name: '一二三四五六七'[i] + '星珠' }))
// Stand clear of the display models when inspecting the bridge or an orb.
export function viewpoint(p: Point): Point {
  const south = bridges[1]
  if (p === south) return { x: p.x - south.dx * 3.35, z: p.z - south.dz * 3.35 }
  return p
}
