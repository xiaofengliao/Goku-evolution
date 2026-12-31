import test from 'node:test'
import assert from 'node:assert/strict'
import { Navigation } from '../src/island/navigation.ts'
import {
  bridge,
  falls,
  floor,
  house,
  immersed,
  limits,
  midZ,
  sites,
  bridges,
  rise,
  river,
  spawn,
  stairsX,
  trees,
  stones,
} from '../src/island/map.ts'

const nav = new Navigation()

test('the meadow, ford, forest, steps, uplands, bridge and cottage share a walkable route', () => {
  assert.ok(nav.valid(spawn.x, spawn.z))
  let from = spawn
  for (const [x, z] of [
    [-2, 1.5],
    [-16.7, 3],
    [stairsX, -3.75],
    [stairsX, -11],
    [17, -11],
    [8, 11],
    [river(bridge), bridge],
    [-6, 11],
    [9, 0.5],
    [spawn.x, spawn.z],
  ]) {
    const route = nav.route(from, { x, z })
    assert.deepEqual(route.at(-1), { x, z })
    for (const next of route) {
      assert.ok(nav.clear(from, next), JSON.stringify({ from, next }))
      from = next
    }
  }
})

test('the plunge pool is deep, the ford is wet and the bridge stays dry', () => {
  assert.ok(immersed(falls, -4) > 1)
  assert.equal(nav.valid(falls, -4), false)
  assert.ok(immersed(-2, 1.5) > 0.1)
  assert.ok(nav.clear({ x: -5, z: 1.5 }, { x: 1, z: 1.5 }))
  for (let x = river(bridge) - 3.6; x < river(bridge) + 3.6; x += 0.1) {
    assert.equal(immersed(x, bridge), 0)
    assert.ok(nav.valid(x, bridge))
  }
})

test('the staircase climbs the cliff with no large height jumps', () => {
  let y = floor(stairsX, -1.18)
  for (let z = -1.2; z >= -7.3; z -= 0.043) {
    const h = floor(stairsX, z)
    assert.ok(nav.valid(stairsX, z))
    assert.ok(Math.abs(h - y) < 0.3)
    y = h
  }
  assert.ok(Math.abs(y - (rise + 0.19)) < 0.02)
  assert.ok(!nav.valid(stairsX - 3, -5.4))
})

test('taps on obstacles or beyond the edge resolve to reachable tiles', () => {
  for (const p of [
    house,
    trees[0],
    stones[0],
    { x: limits.x + 10, z: 0 },
    { x: 0, z: midZ - limits.z - 20 },
  ]) {
    assert.equal(nav.valid(p.x, p.z), false)
    const path = nav.route(spawn, p)
    assert.ok(path.length > 0)
    for (const t of path) assert.ok(nav.valid(t.x, t.z))
  }
})

test('the island spans ten views in each direction and all nine landmarks are reachable', () => {
  assert.equal(limits.x * 2, 240)
  assert.equal(limits.z * 2, 190)
  assert.equal(sites.length, 9)
  let from = spawn
  for (const target of [...sites, spawn]) {
    const route = nav.route(from, target)
    assert.deepEqual(route.at(-1), { x: target.x, z: target.z })
    for (const end of route) {
      assert.ok(nav.clear(from, end))
      const distance = Math.hypot(from.x - end.x, from.z - end.z)
      // Sample independently of the line traversal used for path smoothing.
      for (let t = 0; t < distance; t += 0.044) {
        const x = from.x + ((end.x - from.x) * t) / distance
        const z = from.z + ((end.z - from.z) * t) / distance
        assert.ok(nav.valid(x, z), 'route clipped a corner')
      }
      from = end
    }
  }
})

test('the bridges meet the banks, and a tap in a lake stops on reachable land', () => {
  for (const z of bridges) {
    const x = river(z)
    assert.ok(nav.clear({ x: x - 3.75, z }, { x: x + 3.75, z }))
    for (const side of [-1, 1]) {
      assert.ok(Math.abs(floor(x + 3.81 * side, z) - floor(x + 3.83 * side, z)) < 0.25)
    }
    assert.equal(immersed(x, z), 0)
    assert.ok(!nav.valid(x, z + 2))
  }
  const lake = { x: -50, z: -99 }
  assert.ok(!nav.valid(lake.x, lake.z))
  const shore = nav.route(spawn, lake).at(-1)!
  assert.ok(nav.valid(shore.x, shore.z))
  assert.ok(Math.hypot(shore.x - lake.x, shore.z - lake.z) < 13)
  assert.ok(!nav.valid(110, 30))
})
