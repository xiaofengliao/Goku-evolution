import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bank,
  midX,
  height,
  house,
  immersed,
  limits,
  midZ,
  seed,
  sites,
  stones,
  trees,
  zone,
} from '../src/island/map.ts'
import { along, point, tunnels, ridges, rivers } from '../src/island/plan.ts'
import { spline } from '../src/island/fields.ts'
import { relief, passage } from '../src/island/ridges.ts'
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

test('the four corners frame central grassland with broad, continuous transitions', () => {
  assert.deepEqual(
    [5, 0, 6, 3, 4].map((i) => zone(sites[i].x, sites[i].z)),
    [5, 0, 6, 3, 4],
  )
  const gold = trees.filter((t) => t.variety === 10)
  assert.ok(gold.filter((t) => t.size < 0.5).length > gold.length / 2)
  for (const z of [-150, -75, 0, 75, 150]) {
    let changes = 0
    for (let x = -299; x <= 299; x++) if (zone(x, z) !== zone(x - 1, z)) changes++
    assert.ok(changes >= 2 && changes <= 4)
  }
})
test('small rock spires keep the same silhouette as the taller ones', () => {
  const peaks = stones.filter((s) => s.spire)
  assert.ok(peaks.some((s) => s.h < 3.5) && peaks.some((s) => s.h > 3.5))
})

test('normal sections measure 20–60 for ridges and 10–30 for rivers, with a 2:1 mean', () => {
  function measure(lines: typeof rivers, mountain: boolean) {
    const widths: number[] = []
    for (const line of lines) {
      const path = spline(line)
      for (let i = 1; i < path.length - 1; i++) {
        const a = path[i - 1],
          b = path[i + 1],
          p = path[i]
        if (mountain && passage(p.x, p.z)) continue
        const angle = Math.atan2(b.z - a.z, b.x - a.x)
        const edge = (s: number) => {
          let lo = 0,
            hi = 33
          for (let k = 0; k < 14; k++) {
            const r = (hi + lo) / 2,
              x = p.x - s * r * Math.sin(angle),
              z = p.z + s * r * Math.cos(angle)
            if (mountain ? relief(x, z) > 0 : bank(x, z) < 0) lo = r
            else hi = r
          }
          return lo
        }
        widths.push(edge(1) + edge(-1))
      }
    }
    const min = mountain ? 20 : 10
    assert.ok(Math.abs(Math.min(...widths) - min) < 0.4, String(Math.min(...widths)))
    assert.ok(Math.abs(Math.max(...widths) - min * 3) < 0.4, String(Math.max(...widths)))
    return widths.reduce((s, w) => s + w, 0) / widths.length
  }
  const rock = measure(ridges, true),
    water = measure(rivers, false)
  assert.ok(Math.abs(water / rock - 0.5) < 0.02, [water, rock].join('/'))
})

const nav = new Navigation()
test('passes span different wide sections, with level floors and solid rock beside each portal', () => {
  const spans = tunnels.map((t) => 2 * t.depth)
  assert.equal(new Set(spans).size, 4)
  assert.ok(Math.min(...spans) > 25 && Math.max(...spans) > 45)
  for (const t of tunnels) {
    const y = height(t.x, t.z)
    for (let d = -t.depth; d <= t.depth; d += 0.5) {
      const p = along(t, d)
      assert.ok(Math.abs(height(p.x, p.z) - y) < 0.001)
    }
    for (const face of [-1, 1]) {
      const outside = along(t, face * t.length)
      assert.ok(relief(outside.x, outside.z) < -2)
      for (const side of [-1, 1]) {
        const wall = along(t, face * t.depth, side * 3)
        assert.ok(relief(wall.x, wall.z) > 0)
      }
    }
  }
})

test('all four tunnels are open in both directions and ridge walls require detours', () => {
  assert.equal(tunnels.length, 4)
  for (const t of tunnels) {
    const portal = (side: number, offset = 0) => {
      const d = side * (t.length - 0.5)
      return along(t, d, offset)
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
    [sites[5], sites[4]],
    [sites[0], sites[4]],
    [sites[6], sites[4]],
    [sites[3], sites[4]],
  ]) {
    assert.ok(nav.valid(a.x, a.z) && nav.valid(b.x, b.z), JSON.stringify([a, b]))
    assert.ok(!nav.clear(a, b))
    const route = nav.route(a, b)
    assert.ok(route.length > 1)
    assert.deepEqual(route.at(-1), { x: b.x, z: b.z })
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
