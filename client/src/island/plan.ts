// The sketch uses tile coordinates measured from the north-west of the atlas.
// Only point() converts to game coordinates. North is always -Z.
export interface Point {
  x: number
  z: number
}
export type Line = [number, number][]
export const screen = { x: 24, z: 19 }
export const limits = { x: 300, z: 225 }
export const midX = 0
export const midZ = 0
export function point(u: number, v: number): Point {
  return { x: u - limits.x, z: v - limits.z }
}

// Broad bays, with the extrema kept just inside the navigable grid.
export const shoreline: Line = (() => {
  const pts = Array.from({ length: 160 }, (_, i) => {
    const a = (i * Math.PI) / 80
    const r =
      1 +
      0.025 * Math.sin(6 * a + 0.4) +
      0.029 * Math.cos(9 * a - 0.9) +
      0.013 * Math.sin(13 * a + 1.1) +
      0.012 * Math.cos(3 * a - 0.2)
    return [r * Math.cos(a), r * Math.sin(a)]
  })
  function normalize(axis: number, size: number) {
    const values = pts.map((p) => p[axis])
    const lo = Math.min(...values),
      hi = Math.max(...values)
    return (v: number) => 1 + ((size - 2) * (v - lo)) / (hi - lo)
  }
  const u = normalize(0, limits.x * 2),
    v = normalize(1, limits.z * 2)
  return pts.map(([x, y]): [number, number] => [u(x), v(y)])
})()

// Each circled crossing in the sketch is a knot in its own centreline.
// prettier-ignore
export const ridges: Line[] = [
  [[97,211],[110,176],[130,145],[154,119],[184,100],[222,86],[260,77]],
  [[344,77],[386,83],[425,93],[455,105],[482,129],[504,160],[521,193]],
  [[97,270],[118,304],[148,334],[184,356],[225,372],[269,379],[310,382]],
  [[358,382],[397,375],[432,361],[465,340],[491,318],[510,290],[522,263]],
]
// Width of each section at the seven knots, in tiles. Keep the pass
// aligned to its knot even when the two flanks meander independently.
export const ridgeWidths = [
  [20, 32, 44, 56, 47, 35, 24],
  [26, 46, 60, 36, 32, 42, 20],
  [22, 31, 42, 49, 60, 33, 20],
  [20, 32, 37, 45, 54, 39, 24],
]
export const passKnot = 3
// prettier-ignore
export const rivers: Line[] = [
  [[176,178],[208,171],[245,178],[281,185],[322,181],[359,170],[396,172],[435,179]],
  [[168,276],[205,282],[247,279],[290,269],[326,265],[362,271],[399,277],[436,268]],
]

function crossingAt(line: Line, i: number, name: string) {
  const a = line[i - 1],
    b = line[i + 1]
  const angle = Math.atan2(b[0] - a[0], a[1] - b[1])
  return { ...point(...line[i]), angle, dx: Math.cos(angle), dz: Math.sin(angle), name }
}
export const bridges = [crossingAt(rivers[0], 2, '北溪桥'), crossingAt(rivers[1], 5, '南溪桥')]
export const tunnels = ridges.map((line, i) => ({
  ...crossingAt(line, passKnot, ['西北隧道', '东北隧道', '西南隧道', '东南隧道'][i]),
  // The open lane extends beyond both portals and the mountain footprint.
  length: ridgeWidths[i][passKnot] / 2 + 5,
  depth: ridgeWidths[i][passKnot] / 2 - 2.6,
}))
export function along(p: Point & { dx: number; dz: number }, distance: number, offset = 0) {
  return { x: p.x + p.dx * distance - p.dz * offset, z: p.z + p.dz * distance + p.dx * offset }
}
// Clear both approaches. Open grassland has no painted roads.
export const trails: Line[] = [...tunnels, ...bridges.map((b) => ({ ...b, length: 15 }))].map((p) =>
  [-1, 1].map((side): [number, number] => {
    const q = along(p, side * (p.length + 3))
    return [q.x + limits.x, q.z + limits.z]
  }),
)

export const spawn = point(252, 229)
export const sites = [
  { ...point(457, 63), name: '霜松雪岭' },
  { ...point(301, 51), name: '星泉古殿' },
  { ...point(543, 225), name: '东望石门' },
  { ...point(458, 386), name: '绯樱林' },
  { ...point(313, 227), name: '中原草原' },
  { ...point(134, 74), name: '北风车原野' },
  { ...point(139, 380), name: '南风车原野' },
  { ...spawn, name: '草原小屋' },
]
export const lookouts = tunnels.map((t) => ({ ...along(t, t.length - 0.5), name: t.name }))
export const destinations = [...sites, ...lookouts, ...bridges]
export const orbs = [
  [56, 228],
  [192, 60],
  [301, 124],
  [390, 219],
  [544, 165],
  [388, 405],
  [213, 317],
].map(([u, v], i) => ({ ...point(u, v), name: '一二三四五六七'[i] + '星珠' }))
export function viewpoint(p: Point): Point {
  return p === bridges[1] ? along(bridges[1], -3.35) : p
}
