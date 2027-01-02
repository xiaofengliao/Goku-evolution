import assert from 'node:assert/strict'
import test from 'node:test'
import {
  spawn,
  bridges,
  deckLength,
  floor,
  height,
  onBridge,
  rise,
  shrine,
  type Point,
} from '../src/island/map.ts'
import { Navigation } from '../src/island/navigation.ts'
import { Pace, routeDistance, travelHeight } from '../src/island/pace.ts'

const nav = new Navigation()
const stairsX = shrine.x
function moving(p: Point, dx: number, dz: number, speed = 6.5) {
  const pace = new Pace(speed)
  for (let i = 0; i < 40; i++) pace.distance(p, dx, dz, Infinity, 1 / 120)
  return pace
}

test('different speeds use the surface distance in both directions', () => {
  for (const hz of [90, 120, 144]) {
    for (const speed of [4, 6.5]) {
      for (const [x, z, dx, dz] of [
        [-295, 13, 1, 0],
        [-294, 13, -1, 0],
        [stairsX, shrine.z + 3, 0, -1],
        [stairsX, shrine.z + 1, 0, 1],
        [stairsX, shrine.z + 2, 1, -1],
        [spawn.x, spawn.z, 1, 0],
      ]) {
        const p = { x, z }
        const pace = moving(p, dx, dz, speed)
        for (let i = 0; i < hz * 0.12; i++) {
          const y = height(p.x, p.z)
          const step = pace.advance(p, dx, dz, [], nav, 1 / hz)
          const actual = Math.hypot(step.dx, step.dz, height(p.x, p.z) - y) * hz
          assert.ok(Math.abs(actual - speed) < 0.05, JSON.stringify({ p, dx, dz, actual, speed }))
        }
      }
    }
  }
})

test('route turns consume the remaining surface distance and finish exactly on a slope', () => {
  const p = { x: stairsX, z: shrine.z + 3 }
  const pace = moving(p, 1, 0)
  const turn = { x: stairsX + 0.01, z: shrine.z + 3 }
  const end = { x: turn.x, z: shrine.z + 1 }
  const route = [turn, end]
  const distance = (a: Point, b: Point) =>
    Math.hypot(a.x - b.x, a.z - b.z, height(a.x, a.z) - height(b.x, b.z))
  const first = distance(p, turn)
  pace.advance(p, 0, 0, route, nav, 1 / 100)
  assert.equal(route.length, 1)
  assert.ok(Math.abs(first + distance(turn, p) - 0.065) < 0.0002)
  for (let i = 0; i < 180; i++) pace.advance(p, 0, 0, route, nav, 1 / 100)
  assert.deepEqual(p, end)
  assert.equal(route.length, 0)
})

test('sliding along a wall uses the grade of the open axis', () => {
  const p = { x: stairsX, z: shrine.z + 3 }
  const pace = moving(p, 1, -1)
  const y = height(p.x, p.z)
  const wall = { valid: (x: number) => x <= stairsX }
  const step = pace.advance(p, 1, -1, [], wall, 1 / 100)
  assert.equal(step.dx, 0)
  assert.ok(Math.abs(Math.hypot(step.dz, height(p.x, p.z) - y) - 0.065 / Math.SQRT2) < 0.0002)
})

test('the camera follows the stair ramp and bridge deck, independent of tread contacts', () => {
  const z = shrine.z + 2
  assert.ok(Math.abs(floor(stairsX, z - 0.002) - floor(stairsX, z + 0.002) - rise / 18) < 1e-6)
  assert.ok(Math.abs(travelHeight(stairsX, z + 0.002) - travelHeight(stairsX, z - 0.002)) < 0.003)
  for (const b of bridges) {
    assert.equal(travelHeight(b.x, b.z), floor(b.x, b.z))
    const a = onBridge(b, deckLength - 0.002),
      c = onBridge(b, deckLength + 0.002)
    assert.ok(Math.abs(travelHeight(a.x, a.z) - travelHeight(c.x, c.z)) < 0.003)
  }
})

test('the western coastal slope has the same travel speed in both directions', () => {
  const lower = { x: -295, z: 13 }
  const upper = { x: -294, z: 13 }
  assert.ok(nav.clear(lower, upper))
  const distance = routeDistance(lower, [upper])
  assert.ok(distance > 1.01 && distance < 1.12)
  assert.ok(Math.abs(routeDistance(lower, [upper, lower]) - 2 * distance) < 1e-6)
  for (const speed of [4, 6.5]) {
    for (const dx of [-1, 1]) {
      const p = { ...(dx > 0 ? lower : upper) }
      const pace = moving(p, dx, 0, speed)
      // Stop at the end of this surveyed tile, just before the waterline.
      for (let i = 0; i < Math.floor((distance * 120) / speed); i++) {
        const y = floor(p.x, p.z)
        const step = pace.advance(p, dx, 0, [], nav, 1 / 120)
        const actual = Math.hypot(step.dx, floor(p.x, p.z) - y) * 120
        assert.ok(Math.abs(actual - speed) < 0.02, JSON.stringify({ p, speed, actual }))
      }
    }
  }
})

test('manual directions and auto-routing share a single running speed and stop without coasting', () => {
  for (const [x, z] of [
    [1, 0],
    [1, 1],
    [0.6, -0.8],
    [0, 0],
  ]) {
    const pace = new Pace()
    const p = { x: spawn.x + 5, z: spawn.z - 3.6 }
    // Use the flat test area near the house, with its walls disabled.
    const free = { valid: () => true }
    const route = [{ x: spawn.x + 9, z: spawn.z - 3.6 }]
    const tick = () => pace.advance(p, x, z, route, free, 1 / 120)
    for (let i = 0; i < 42; i++) tick()
    const step = tick()
    assert.ok(Math.abs(Math.hypot(step.dx, step.dz) * 120 - 6.5) < 1e-6)
    assert.equal(route.length, x || z ? 0 : 1)
    const end = { ...p }
    pace.advance(p, 0, 0, [], free, 1 / 120)
    assert.deepEqual(p, end)
  }
})

test('live speed controls clamp both direct movement and route following to half through twice normal speed', () => {
  const pos = { x: 3, z: 1 }
  const dt = 1 / 120
  for (const manual of [true, false]) {
    const pace = new Pace()
    const route = manual ? [] : [{ x: 50, z: 1 }]
    const tick = () => pace.advance(pos, manual ? 1 : 0, 0, route, { valid: () => true }, dt)
    for (const factor of [1, 2, 3, 0.5, 0.1, 1.3]) {
      pace.multiplier = factor
      for (let i = 0; i < 90; i++) pace.distance(pos, 1, 0, Infinity, dt)
      const start = { ...pos }
      tick()
      assert.ok(Math.abs(routeDistance(start, [pos]) / dt - 6.5 * Math.min(2, Math.max(0.5, factor))) < 0.02)
    }
  }
})
