import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bank,
  midX,
  height,
  house,
  immersed,
  lake,
  limits,
  midZ,
  seed,
  sites,
  stones,
  trees,
  zone,
} from '../src/island/map.ts'
import { lakes, point, tunnels } from '../src/island/plan.ts'
import { Navigation } from '../src/island/navigation.ts'
import { travelHeight } from '../src/island/pace.ts'
import { landmarkScale, sizeBag, sizes } from '../src/island/scale.ts'

test('decoration sizes are reproducible and evenly mixed in groups of five', () => {
  const pick = sizeBag(seed(47))
  assert.deepEqual(sizes, [0.25, 0.375, 0.5, 0.625, 0.75])
  for (let i = 0; i < 20; i++) assert.deepEqual(Array.from({ length: 5 }, pick).sort(), sizes)
  assert.ok(trees.every((t) => sizes.some((s) => s === t.size)))
})
test('cherry saplings outnumber large crowns', () => {
  const pink = trees.filter((t) => t.variety === 4)
  const small = pink.filter((t) => t.size < 0.5).length
  const large = pink.filter((t) => t.size > 0.5).length
  assert.ok(small >= 2 * large && large >= 30)
})
test('the smallest stones are traversable while the new outcrops block travel', () => {
  const nav = new Navigation()
  const pebbles = stones.filter((t) => t.passable)
  assert.ok(
    pebbles.filter((p) => nav.clear({ x: p.x - 0.35, z: p.z }, { x: p.x + 0.35, z: p.z })).length > 10,
  )
  const big = stones.filter((t) => t.outcrop)
  assert.ok(big.length >= 5)
  for (const p of big) assert.ok(!nav.valid(p.x, p.z))
})

test('the two smallest sandstone tiers and yellow saplings each have their own quotas', () => {
  const red = stones.filter((s) => s.spire && zone(s.x, s.z) === 2)
  const [tiny, small, medium, regular, large] = sizes.map((k) => red.filter((s) => s.tier === k).length)
  const baseline = (medium + regular + large) / 3
  assert.ok(baseline >= 7 && tiny >= 1.8 * baseline && small >= 1.35 * baseline)
  const gold = trees.filter((t) => t.variety === 10)
  assert.ok(gold.filter((t) => t.size < 0.5).length > gold.length / 2)
  const ash = trees.filter((t) => zone(t.x, t.z) === 8)
  assert.ok(ash.length > 50 && ash.every((t) => t.variety === 11))
})
test('small rock spires keep the same silhouette as the taller ones', () => {
  const peaks = stones.filter((s) => s.spire)
  assert.ok(peaks.some((s) => s.h < 3.5) && peaks.some((s) => s.h > 3.5))
})

test('the shores of the four irregular lakes stay above water', () => {
  for (const shape of lakes) {
    const outline = shape.map(([u, v]) => point(u, v))
    const xs = outline.map((p) => p.x),
      zs = outline.map((p) => p.z)
    let rim = 0
    for (let x = Math.min(...xs) - 4; x <= Math.max(...xs) + 4; x += 0.5)
      for (let z = Math.min(...zs) - 4; z <= Math.max(...zs) + 4; z += 0.5) {
        const d = lake(x, z)
        if (d >= 0.35 && d <= 0.6 && bank(x, z) > 1) {
          rim++
          assert.ok(height(x, z) > 0)
        }
      }
    assert.ok(rim > 20)
  }
})

const nav = new Navigation()
test('both tunnels are open in both directions and ridge walls require detours', () => {
  assert.equal(tunnels.length, 2)
  for (const t of tunnels) {
    const portal = (side: number, offset = 0) => {
      const d = side * (t.length - 0.5)
      return { x: t.x + (t.eastWest ? d : offset), z: t.z + (t.eastWest ? offset : d) }
    }
    for (const side of [-1, 1]) {
      const a = portal(side),
        b = portal(-side)
      assert.ok(nav.clear(a, b))
      assert.deepEqual(nav.route(a, b), [b])
      assert.ok(!nav.valid(portal(0, 5 * side).x, portal(0, 5 * side).z))
    }
  }
  for (const [a, b] of [
    [point(500, 235), point(500, 360)],
    [point(487, 585), point(468, 909)],
    [point(1102, 183), point(1120, 475)],
  ]) {
    assert.ok(nav.valid(a.x, a.z) && nav.valid(b.x, b.z), JSON.stringify([a, b]))
    assert.ok(!nav.clear(a, b))
    const route = nav.route(a, b)
    assert.ok(route.length > 1)
    assert.deepEqual(route.at(-1), b)
    let from = a
    for (const next of route) {
      assert.ok(nav.clear(from, next))
      from = next
    }
  }
})

test('scaled solid footprints leave space beside buildings and under the garden gate', () => {
  assert.equal(landmarkScale, 2 / 3)
  assert.ok(!nav.valid(house.x, house.z))
  assert.ok(nav.valid(house.x + 2.5, house.z))
  const gate = sites[3]
  for (const side of [-1, 1]) {
    assert.ok(!nav.valid(gate.x + side * 3 * landmarkScale, gate.z - 4 + landmarkScale))
    assert.ok(nav.valid(gate.x + side * 3, gate.z - 3))
  }
  assert.ok(nav.clear(gate, { x: gate.x, z: gate.z - 6 }))
})

test('most walkable land across the island is level with few steep sections', () => {
  let dry = 0,
    flat = 0,
    steep = 0
  for (let x = midX - limits.x; x <= midX + limits.x; x += 0.5)
    for (let z = midZ - limits.z; z <= midZ + limits.z; z += 0.5) {
      if (!nav.valid(x, z) || immersed(x, z) > 0.01) continue
      dry++
      const grade =
        (Math.atan(
          2 *
            Math.hypot(
              travelHeight(x + 0.25, z) - travelHeight(x - 0.25, z),
              travelHeight(x, z + 0.25) - travelHeight(x, z - 0.25),
            ),
        ) *
          180) /
        Math.PI
      if (grade <= 5) flat++
      if (grade > 15) steep++
    }
  assert.ok(dry > 130000)
  assert.ok(flat / dry > 0.65 && steep / dry < 0.06)
})
