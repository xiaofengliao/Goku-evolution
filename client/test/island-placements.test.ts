import test from 'node:test'
import assert from 'node:assert/strict'
import { distance, guardRadius } from '../src/island/encounters.ts'
import { Expedition, pickupRadius } from '../src/island/exploration.ts'
import { trail, zone } from '../src/island/map.ts'
import { Navigation } from '../src/island/navigation.ts'
import { Pace } from '../src/island/pace.ts'
import { bridges, screen, spawn, tunnels, wildlife, type Point } from '../src/island/plan.ts'
import { scatter, parseSeed, formatSeed, inRange, radarRange, senseRange } from '../src/island/placements.ts'

const nav = new Navigation()

test('an eight-digit hunt code reproduces positions but not progress', () => {
  assert.equal(formatSeed(42), '00000042')
  assert.equal(parseSeed('00000000'), 0)
  assert.equal(parseSeed('42'), 42)
  for (const s of [null, '', ' 7', '-1', '12a', '1e3', '123456789']) assert.equal(parseSeed(s), undefined)
  const a = scatter(nav, 0)
  const first = new Expedition(nav, a)
  first.sense()
  first.advance(first.balls[0], 2)
  assert.equal(first.collected, 1)
  const replay = new Expedition(nav, a)
  assert.equal(replay.collected, 0)
  assert.equal(replay.elapsed, 0)
  assert.ok(replay.monsters.every((m) => (m.activity === 'sleep') === (m.id === 0) && !m.seen))
  assert.notDeepEqual(scatter(nav, 1).orbs, a.orbs)
  assert.deepEqual(a, scatter(nav, 0))
})

// A minimum enclosing circle has a diameter pair or three boundary points.
// Count stars around all such centres, independently of the placement logic.
function maxScan(points: Point[], radius: number) {
  let best = points.length ? 1 : 0
  const count = (p: Point) => {
    const n = points.filter((q) => distance(p, q) <= radius * screen.x + 1e-7).length
    best = Math.max(best, n)
  }
  for (const [i, a] of points.entries())
    for (const [j, b] of points.entries()) {
      if (j <= i) continue
      count({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })
      for (const c of points.slice(j + 1)) {
        const u = b.x - a.x,
          v = b.z - a.z,
          s = c.x - a.x,
          t = c.z - a.z
        const det = 2 * (u * t - v * s)
        if (!det) continue
        const m = u * u + v * v,
          n = s * s + t * t
        count({ x: a.x + (m * t - n * v) / det, z: a.z + (n * u - m * s) / det })
      }
    }
  return best
}

test('scattered hunts balance coverage, reachable clustered finds, races and supplies', () => {
  const zones = new Set<number>()
  const scans = new Set<number>()
  const unguarded = new Set<number>()
  for (let i = 0; i < 200; i++) {
    const layout = scatter(nav, i * 499979)
    const run = new Expedition(nav, layout)
    const { balls, monsters } = run
    assert.equal(balls.length, 7)
    assert.deepEqual(
      monsters.map((m) => m.id),
      Array.from({ length: 5 }, () => wildlife.map((m) => m.id)).flat(),
    )
    assert.ok([...balls, ...monsters].every((p) => nav.reachable(p.x, p.z) && !p.seen))
    assert.ok(run.sense()!.found <= 1)
    assert.ok(monsters.every((m) => (m.activity === 'sleep') === (m.id === 0) && !m.alerts(spawn)))
    assert.ok(monsters.filter((m) => m.id >= 5 && m.seen).length >= 2)
    const regions = new Set(balls.map((p) => zone(p.x, p.z)))
    assert.ok(regions.size >= 4)
    for (const axis of ['x', 'z'] as const) {
      const coords = balls.map((b) => b[axis])
      assert.ok(Math.max(...coords) - Math.min(...coords) >= screen[axis] * (axis === 'x' ? 8 : 6))
    }
    for (const region of regions) zones.add(region)
    for (const p of balls) {
      assert.ok(balls.every((q) => p === q || distance(p, q) >= 34))
      for (let x = -pickupRadius; x <= pickupRadius; x += 0.25)
        for (let z = -pickupRadius; z <= pickupRadius; z += 0.25) assert.ok(nav.valid(p.x + x, p.z + z))
    }
    assert.ok(maxScan(balls, radarRange) <= 2)
    assert.ok(maxScan(balls, senseRange) <= 4)
    const cluster = Math.max(...balls.map((b) => balls.filter((p) => inRange(b, p, senseRange)).length))
    assert.ok(cluster >= 2)
    scans.add(cluster)
    const quiet = balls.filter((b) => monsters.every((m) => distance(b, m) > 18)).length
    assert.ok(quiet <= 1)
    unguarded.add(quiet)
    const prizes = new Set()
    for (const m of monsters) {
      if (m.id === 0) {
        const choices = balls.filter((b) => distance(b, m) <= screen.x)
        assert.ok(choices.length <= 1)
        m.advance(m.home, nav, balls, 8)
        if (choices.length) {
          assert.ok(nav.clear(m, choices[0]))
          assert.ok(!prizes.has(choices[0]))
          prizes.add(choices[0])
          assert.equal(m.carrying, choices[0])
        } else {
          assert.equal(m.activity, 'patrol')
          assert.ok(m.walked > 0)
        }
      } else if (m.id >= 5) {
        m.advance(m.home, nav, balls, 2)
        assert.ok(m.walked > 0)
      }
    }
    assert.ok(prizes.size >= 3 && prizes.size <= 6)
    assert.equal(balls.filter((p) => p.state === 'carried').length, prizes.size)
    assert.equal(layout.wildlife.filter((m) => m.road).length, 8)
    for (const [i, m] of layout.wildlife.entries()) {
      if (!m.road) continue
      assert.equal(m.id, 2)
      assert.ok(trail(m.x, m.z) <= 0)
      assert.ok(trail(m.road.away.x, m.road.away.z) > 1)
      const actor = monsters[i]
      actor.advance(m, nav, balls, 0)
      assert.ok(actor.sealing)
      actor.advance(m, nav, balls, actor.untilOpening + 0.1)
      assert.ok(actor.opening > 4)
      assert.ok(distance(actor, actor.post!.gate) > guardRadius)
    }
  }
  assert.equal(zones.size, 10)
  assert.deepEqual(scans, new Set([2, 3, 4]))
  assert.deepEqual(unguarded, new Set([0, 1]))
})

test('all bridge and tunnel posts block both approaches and can be crossed by waiting', () => {
  const gates = new Set<string>()
  for (let seed = 0; seed < 80; seed++) {
    const layout = scatter(nav, seed)
    for (const [i, m] of layout.wildlife.entries()) {
      if (m.id !== 2 || m.road) continue
      const gate = new Expedition(nav, layout).monsters[i].post!.gate
      const key = JSON.stringify(gate)
      if (gates.has(key)) continue
      gates.add(key)
      const d = distance(m, gate)
      const at = (n: number) => ({
        x: gate.x + ((m.x - gate.x) * n) / d,
        z: gate.z + ((m.z - gate.z) * n) / d,
      })
      for (const dir of [-1, 1]) {
        const run = new Expedition(nav, layout)
        const pos = at(-4 * dir),
          end = at(4 * dir)
        assert.ok(nav.clear(pos, end), key)
        const pace = new Pace()
        const path = [end]
        for (let tick = 0; tick < 30 * 30 && path.length; tick++) {
          run.advance(pos, 1 / 30)
          pace.advance(pos, 0, 0, path, nav, 1 / 30, (from, to) => !run.blocker(from, to))
          if (tick === 90) {
            assert.ok(run.monsters[i].sealing)
            assert.ok(Math.abs(distance(pos, gate) - guardRadius) < 0.2)
          }
        }
        assert.equal(path.length, 0, key)
        assert.ok(run.monsters[i].opening > 0)
      }
    }
  }
  assert.equal(gates.size, bridges.length + 2 * tunnels.length)
})

test('a toad winning a close race stops the player stepping through it but allows retreat', () => {
  const run = new Expedition(nav, scatter(nav, 52576917))
  const m = run.monsters[0]
  m.advance(m.home, nav, run.balls, 8)
  const p = { x: m.x + 1.45, z: m.z }
  assert.equal(run.blocker(p, { ...p, x: p.x - 0.04 }), m)
  assert.equal(run.blocker(p, { ...p, x: p.x + 0.04 }), undefined)
})

test('known routes allow a full hunt on foot, waiting for guards and fighting holders', () => {
  for (const seed of [0, 42, 12345678, 52576917, 99999999]) {
    const run = new Expedition(nav, scatter(nav, seed))
    const pos = { ...spawn },
      pace = new Pace()
    for (const ball of run.balls) {
      if (ball.state === 'collected') continue
      const path = nav.route(pos, ball)
      while ((path.length || run.fighting) && !run.outcome) {
        if (!run.fighting) {
          pace.advance(pos, 0, 0, path, nav, 1 / 30, (from, to) => !run.blocker(from, to))
        }
        run.advance(pos, 1 / 30)
        if (!run.fighting && run.nearby()?.carrying) assert.ok(run.engage())
      }
      assert.equal(ball.state, 'collected', 'seed ' + seed)
    }
    assert.equal(run.outcome, 'complete')
  }
})
