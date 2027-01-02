import test from 'node:test'
import assert from 'node:assert/strict'
import { Navigation } from '../src/island/navigation.ts'
import { spline } from '../src/island/fields.ts'
import {
  destinations,
  ridges,
  orbs,
  point,
  rivers,
  trails,
  tunnels,
  viewpoint,
  type Point,
} from '../src/island/plan.ts'
import {
  bridges,
  crossing,
  deckLength,
  floor,
  house,
  immersed,
  limits,
  midX,
  midZ,
  onBridge,
  rise,
  shrine,
  sites,
  spawn,
  trail,
  trees,
  stones,
} from '../src/island/map.ts'

import { roamLayout } from '../src/island/placements.ts'
const nav = new Navigation()
const { wildlife } = roamLayout(nav)

test('the 600 by 450 tile map links every landmark, lookout and sample orb', () => {
  assert.equal(limits.x * 2, 600)
  assert.equal(limits.z * 2, 450)
  assert.equal(sites.length, 8)
  assert.equal(destinations.length, 14)
  assert.equal(orbs.length, 7)
  assert.ok(nav.valid(spawn.x, spawn.z))
  let from = spawn
  for (const p of [...destinations, ...orbs]) {
    const { x, z } = viewpoint(p)
    assert.ok(nav.valid(x, z), p.name)
    assert.ok(
      wildlife.every((m) => Math.hypot(x - m.x, z - m.z) > 1.8),
      p.name,
    )
  }
  for (const { x, z } of [...destinations, ...orbs, spawn]) {
    const route = nav.route(from, { x, z })
    assert.deepEqual(route.at(-1), { x, z })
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

test('open ground has no painted paths, while bridges and tunnels retain their surfaces', () => {
  for (const { x, z } of [point(203, 214), point(260, 331), point(352, 211)]) assert.ok(trail(x, z) > 1)
  for (const { x, z } of [...bridges, ...tunnels]) assert.ok(trail(x, z) < 0)
})

test('the open travel corridors stay clear of rails, walls and obstacles', () => {
  for (const trail of trails) {
    const line = spline(trail)
    for (let i = 1; i < line.length; i++) assert.ok(nav.clear(line[i - 1], line[i]), JSON.stringify(line[i]))
  }
})

test('each curved river has exactly one traversable bridge', () => {
  assert.deepEqual(
    bridges.map((b) => b.name),
    ['北溪桥', '南溪桥'],
  )
  for (const b of bridges) {
    assert.ok(nav.clear(onBridge(b, -15), onBridge(b, 15)))
    for (const side of [-1, 1]) {
      const rail = onBridge(b, 0, side * 1.25)
      assert.ok(!nav.valid(rail.x, rail.z))
      const a = onBridge(b, side * (deckLength - 0.002)),
        c = onBridge(b, side * (deckLength + 0.002))
      assert.ok(Math.abs(floor(a.x, a.z) - floor(c.x, c.z)) < 0.003)
    }
    for (let u = -15; u <= 15; u += 0.1) {
      const { x, z } = onBridge(b, u)
      assert.equal(immersed(x, z), 0)
    }
  }
  for (const p of [point(322, 181), point(205, 282), point(281, 185)]) {
    assert.ok(immersed(p.x, p.z) > 0.5 && !nav.valid(p.x, p.z))
  }
  for (const river of rivers) {
    const line = spline(river)
    for (let i = 1; i < line.length; i++)
      for (let t = 0; t < 1; t += 0.05) {
        const a = line[i - 1],
          b = line[i],
          x = a.x + (b.x - a.x) * t,
          z = a.z + (b.z - a.z) * t
        if (nav.valid(x, z)) assert.ok(crossing(x, z))
      }
  }
})

test('the 18 stone treads climb the shrine terrace without large height jumps', () => {
  const { x, z } = shrine
  let y = floor(x, z + 6.1)
  for (let v = 6; v >= 0; v -= 0.043) {
    const h = floor(x, z + v)
    assert.ok(nav.valid(x, z + v))
    assert.ok(Math.abs(h - y) < 0.1)
    y = h
  }
  assert.ok(Math.abs(y - (rise + 0.19)) < 0.02)
  assert.ok(!nav.valid(x - 1.35, z + 3))
})

test('taps on obstacles, rivers or beyond the coast resolve to reachable tiles', () => {
  const shore = (p: Point) => {
    assert.equal(nav.valid(p.x, p.z), false)
    const path = nav.route(spawn, p)
    assert.ok(path.length > 0)
    for (const t of path) assert.ok(nav.valid(t.x, t.z))
    return path.at(-1)!
  }
  for (const p of [
    house,
    trees[0],
    stones.find((s) => !s.passable)!,
    { x: midX + limits.x + 10, z: 0 },
    { x: midX, z: midZ - limits.z - 20 },
  ])
    shore(p)
  assert.equal(ridges.length, 4)
  for (const p of [point(322, 181), point(205, 282)]) {
    const bank = shore(p)
    assert.ok(Math.hypot(bank.x - p.x, bank.z - p.z) < 30)
  }
})
