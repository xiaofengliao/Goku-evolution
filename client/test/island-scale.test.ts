import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bank,
  basins,
  height,
  house,
  immersed,
  lake,
  limits,
  midZ,
  rise,
  seed,
  sites,
  stones,
  trees,
  zone,
} from '../src/island/map.ts'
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
  assert.equal(pink.filter((t) => t.size < 0.5).length, 93)
  assert.equal(pink.filter((t) => t.size > 0.5).length, 43)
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
  assert.deepEqual(
    sizes.map((k) => red.filter((s) => s.tier === k).length),
    [12, 11, 7, 8, 7],
  )
  const gold = trees.filter((t) => t.variety === 10)
  assert.equal(gold.filter((t) => t.size < 0.5).length, 39)
  const ash = trees.filter((t) => zone(t.x, t.z) === 8)
  assert.ok(ash.length > 50 && ash.every((t) => t.variety === 11))
})
test('small rock spires keep the same silhouette as the taller ones', () => {
  const peaks = stones.filter((s) => s.spire)
  assert.ok(peaks.some((s) => s.h < 3.5) && peaks.some((s) => s.h > 3.5))
})

test('coastal slopes stop short of the upland lake shores', () => {
  for (const [cx, cz, rx, rz] of basins) {
    if (cz > -13) continue
    assert.ok(height(cx, cz) < rise)
    for (let x = cx - rx - 4; x <= cx + rx + 4; x += 0.5)
      for (let z = cz - rz - 4; z <= cz + rz + 4; z += 0.5) {
        const rim = lake(x, z)
        if (rim >= 0.35 && rim <= 0.6 && bank(x, z) > 1) assert.ok(height(x, z) > rise)
      }
  }
})

const nav = new Navigation()
test('the tunnel is open both ways, the ridge walls require real detours', () => {
  const south = { x: -45, z: -59 },
    north = { x: -45, z: -77 }
  for (const [a, b] of [
    [north, south],
    [south, north],
  ]) {
    assert.ok(nav.clear(a, b))
    assert.deepEqual(nav.route(a, b), [b])
  }
  for (const [x, start, end] of [
    [-56, -77, -59],
    [39, -79, -63],
    [-92, -123, -108],
  ]) {
    let from = { x, z: start }
    const to = { x, z: end }
    assert.ok(!nav.clear(from, to))
    const route = nav.route(from, to)
    assert.ok(route.length > 1)
    assert.deepEqual(route.at(-1), to)
    for (const p of route) {
      assert.ok(nav.clear(from, p))
      from = p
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
  for (let x = -limits.x; x <= limits.x; x += 0.5)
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
