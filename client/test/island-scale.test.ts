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
} from '../src/island/map.ts'
import { Navigation } from '../src/island/navigation.ts'
import { travelHeight } from '../src/island/pace.ts'
import { landmarkScale, sizeBag, sizes } from '../src/island/scale.ts'

test('decoration sizes are reproducible and evenly mixed in groups of five', () => {
  const pick = sizeBag(seed(47))
  assert.deepEqual(sizes, [0.25, 0.375, 0.5, 0.625, 0.75])
  assert.deepEqual(
    trees.map((t) => t.size),
    trees.map(() => pick()),
  )
  const counts = sizes.map((size) => trees.filter((t) => t.size === size).length)
  assert.ok(Math.min(...counts) > 0 && Math.max(...counts) - Math.min(...counts) <= 1)
  for (let i = 0; i + 5 <= trees.length; i += 5)
    assert.deepEqual(
      trees
        .slice(i, i + 5)
        .map((t) => t.size)
        .sort(),
      sizes,
    )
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
