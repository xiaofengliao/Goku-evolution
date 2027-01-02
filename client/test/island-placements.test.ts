import test from 'node:test'
import assert from 'node:assert/strict'
import { Navigation } from '../src/island/navigation.ts'
import { spawn, orbs } from '../src/island/plan.ts'
const nav = new Navigation()
import {
  formatSeed,
  parseSeed,
  randomSeed,
  scatter,
  roamLayout,
  sectorWidth,
  sectorHeight,
} from '../src/island/placements.ts'
import { distance } from '../src/island/encounters.ts'
import { zone } from '../src/island/map.ts'
test('seeds replay identically and retries can request new layouts', () => {
  assert.equal(formatSeed(42), '00000042')
  assert.equal(parseSeed('00000042'), 42)
  for (const bad of ['', '-1', '123456789', '47.1', null]) assert.equal(parseSeed(bad), undefined)
  assert.notEqual(randomSeed(22), 22)
  assert.deepEqual(scatter(nav, 20), scatter(nav, 20))
  assert.notDeepEqual(scatter(nav, 20).orbs, scatter(nav, 21).orbs)
})
test('scattered balls, patrols and random starts are reachable on the enlarged island', () => {
  const demo = roamLayout(nav)
  assert.ok(Math.abs(sectorWidth - 58.64) < 2 && Math.abs(sectorHeight - 65.96) < 2)
  for (let i = 0; i < 32; i++) {
    const { start, orbs: balls, wildlife } = scatter(nav, i)
    assert.ok(start && nav.reachable(start.x, start.z))
    assert.equal(balls.length, 7)
    assert.ok(new Set(balls.map((b) => zone(b.x, b.z))).size >= 4)
    assert.ok(balls.some((p, j) => j > 0 && distance(p, balls[0]) <= 180))
    for (const b of balls) {
      assert.ok(nav.reachable(b.x, b.z) && distance(b, start) >= 75)
      assert.ok(balls.every((q) => q === b || distance(q, b) >= 100))
    }
    assert.equal(wildlife.length, demo.wildlife.length)
    for (let j = 0; j < wildlife.length; j += 10) {
      assert.deepEqual(
        wildlife.slice(j, j + 10).map((m) => m.id),
        [5, 6, 4, 9, 2, 5, 6, 4, 9, 2],
      )
    }
    for (const p of wildlife) assert.ok(nav.reachable(p.x, p.z) && distance(start, p) > 10)
  }
})
