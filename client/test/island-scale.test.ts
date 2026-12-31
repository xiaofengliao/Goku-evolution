import assert from 'node:assert/strict'
import test from 'node:test'
import { house, immersed, seed, trees, stones } from '../src/island/map.ts'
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
  assert.equal(pink.filter((t) => t.size < 0.5).length, 18)
  assert.equal(pink.filter((t) => t.size > 0.5).length, 7)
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

test('the cottage has a smaller footprint and the meadow has broad level stretches', () => {
  const nav = new Navigation()
  assert.equal(landmarkScale, 2 / 3)
  assert.ok(!nav.valid(house.x, house.z))
  assert.ok(nav.valid(house.x + 2.5, house.z))
  let dry = 0,
    flat = 0,
    steep = 0
  for (let x = -24; x <= 24; x += 0.5)
    for (let z = -19; z <= 19; z += 0.5) {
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
  assert.ok(dry > 5000)
  assert.ok(flat / dry > 0.65 && steep / dry < 0.09)
})
