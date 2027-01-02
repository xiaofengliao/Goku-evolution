import type { Point, Rock, Tree } from './map.ts'
import { sizes } from './scale.ts'

// Change the mix after the original distribution. Keep the middle tier and
// reuse existing clearings before planting new saplings.
export function thinCherries(trees: Tree[]) {
  const blossom = trees.filter((t) => t.variety === 4)
  let extras = Math.round(blossom.filter((t) => t.size < 0.5).length / 2)
  for (const [i, size] of sizes.slice(3).entries()) {
    const big = blossom.filter((t) => t.size === size)
    const small = sizes[i]
    const remove = Math.round(big.length / 3)
    for (let j = 0; j < remove; j++) big[Math.floor(((j + 0.5) * big.length) / remove)].size = small
    extras -= remove
  }
  return extras
}

export function spaceFor(p: Point, r: number, trees: Tree[], rocks: Rock[]) {
  return (
    trees.every(
      (t) =>
        Math.abs(t.x - p.x) > 6 ||
        Math.abs(t.z - p.z) > 6 ||
        Math.hypot(t.x - p.x, t.z - p.z) > r + 1.75 * t.size + 0.3,
    ) &&
    rocks.every(
      (t) =>
        Math.abs(t.x - p.x) > 6 ||
        Math.abs(t.z - p.z) > 6 ||
        Math.hypot(t.x - p.x, t.z - p.z) > r + t.rx + 0.3,
    )
  )
}

// A limited number of large mossy outcrops, away from trails and water.
export function addOutcrops(
  trees: Tree[],
  rocks: Rock[],
  count: number,
  random: () => number,
  sample: () => Point,
  allows: (p: Point, radius: number) => boolean,
) {
  for (let i = 0; i < count * 200 && count > 0; i++) {
    const p = sample(),
      rx = 1.26 + 0.69 * random()
    if (!allows(p, rx) || !spaceFor(p, rx, trees, rocks)) continue
    rocks.push({
      ...p,
      rx,
      rz: rx * (0.68 + 0.2 * random()),
      h: rx * (0.79 + 0.34 * random()),
      outcrop: true,
    })
    count--
  }
}
