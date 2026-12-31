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
  for (const p of [house, trees[0], stones[0], { x: limits.x + 10, z: 0 }, { x: 0, z: -limits.z - 20 }]) {
    assert.equal(nav.valid(p.x, p.z), false)
    const path = nav.route(spawn, p)
    assert.ok(path.length > 0)
    for (const t of path) assert.ok(nav.valid(t.x, t.z))
  }
})
