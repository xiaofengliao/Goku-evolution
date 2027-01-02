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
  patrolArea,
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
test('scattered balls, patrols and random starts are reachable on the oval island', () => {
  const demo = roamLayout(nav)
  assert.ok(Math.abs(sectorWidth - 58.64) < 2 && Math.abs(sectorHeight - 65.96) < 2)
  for (let i = 0; i < 32; i++) {
    const { start, orbs: balls, wildlife } = scatter(nav, i)
    assert.ok(start && nav.reachable(start.x, start.z))
    assert.equal(balls.length, 7)
    assert.ok(balls.filter((p) => distance(p, start) <= 100).length <= 1)
    assert.ok(new Set(balls.map((b) => zone(b.x, b.z))).size >= 4)
    assert.ok(balls.some((p, j) => j > 0 && distance(p, balls[0]) <= 90))
    for (const b of balls) {
      assert.ok(nav.reachable(b.x, b.z) && distance(b, start) >= 38)
      assert.ok(balls.every((q) => q === b || distance(q, b) >= 50))
    }
    // An actor slot keeps its species across roaming and every new seed.
    assert.deepEqual(
      wildlife.map((m) => m.id),
      demo.wildlife.map((m) => m.id),
    )
    const counts = new Map<number, number>()
    for (const m of wildlife) counts.set(m.id, (counts.get(m.id) ?? 0) + 1)
    assert.deepEqual(Object.fromEntries(counts), {
      5: 48,
      6: 48,
      1: 48,
      3: 48,
      7: 48,
      2: 74,
      4: 74,
      9: 44,
    })
    const areas = new Map<ReturnType<typeof patrolArea>, number[]>()
    for (const p of wildlife) {
      assert.ok(nav.reachable(p.x, p.z) && distance(start, p) > 10)
      const area = patrolArea(nav, p)
      if (!areas.has(area)) areas.set(area, [])
      const ids = areas.get(area)!
      ids.push(p.id)
    }
    assert.equal(areas.size, 48)
    for (const ids of areas.values()) {
      assert.equal(ids.length, 9)
      const guards = ids.filter((id) => [2, 4, 9].includes(id))
      assert.equal(guards.length, 4)
      assert.ok(new Set(guards).size >= 2)
      assert.ok([5, 6, 1, 3, 7].every((id) => ids.includes(id)))
    }
  }
})
