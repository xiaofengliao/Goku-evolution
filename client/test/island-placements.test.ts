import test from 'node:test'
import assert from 'node:assert/strict'
import { distance, informant, driller } from '../src/island/encounters.ts'
import { Expedition, pickupRadius } from '../src/island/exploration.ts'
import { zone, seed as randomSource } from '../src/island/map.ts'
import { Navigation } from '../src/island/navigation.ts'
import { Pace } from '../src/island/pace.ts'
import { bridges, screen, tunnels, wildlife, type Point } from '../src/island/plan.ts'
import {
  scatter,
  parseSeed,
  formatSeed,
  inRange,
  radarRange,
  senseRange,
  dropSite,
} from '../src/island/placements.ts'

const nav = new Navigation()

test('an eight-digit hunt code reproduces positions but not progress', () => {
  assert.equal(formatSeed(42), '00000042')
  assert.equal(parseSeed('00000000'), 0)
  assert.equal(parseSeed('42'), 42)
  for (const s of [null, '', ' 7', '-1', '12a', '1e3', '123456789']) assert.equal(parseSeed(s), undefined)
  const a = scatter(nav, 0)
  const first = new Expedition(nav, a)
  first.sense()
  first.advance(first.balls[0], 0)
  assert.ok(first.requestPickup(first.balls[0]))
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
  const starts = new Set<number>()
  const zones = new Set<number>()
  const scans = new Set<number>()
  const unguarded = new Set<number>()
  for (let i = 0; i < 200; i++) {
    const layout = scatter(nav, i * 499979)
    const run = new Expedition(nav, layout)
    const { balls, monsters, position: spawn } = run
    assert.deepEqual(spawn, layout.start)
    assert.ok(nav.reachable(spawn.x, spawn.z))
    assert.ok(run.known(spawn.x, spawn.z))
    starts.add(zone(spawn.x, spawn.z))
    assert.equal(balls.length, 7)
    assert.deepEqual(
      monsters.map((m) => m.id),
      Array.from({ length: 5 }, () => wildlife.map((m) => m.id))
        .flat()
        .concat(Array(15).fill(informant), Array(10).fill(driller)),
    )
    assert.ok([...balls, ...monsters].every((p) => nav.reachable(p.x, p.z) && !p.seen))
    assert.ok(run.sense()!.found <= 1)
    assert.ok(monsters.every((m) => (m.activity === 'sleep') === (m.id === 0) && !m.alerts(spawn)))
    assert.ok(monsters.filter((m) => m.id >= 5 && m.profile.water && m.seen).length >= 2)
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
    assert.ok(monsters.some((m) => m.id === informant && m.seen))
    assert.equal(monsters.filter((m) => m.id === 2).length, 10)
    assert.equal(monsters.filter((m) => m.id === driller).length, 10)
    for (const m of monsters.filter((m) => m.profile.attack)) {
      assert.ok([...bridges, ...tunnels].every((p) => distance(p, m) > 15))
      assert.equal(run.blocker(spawn, m), undefined)
      m.advance(m.home, nav, balls, 2)
      assert.ok(m.walked > 0)
    }
  }
  assert.equal(starts.size, 10)
  assert.equal(zones.size, 10)
  assert.deepEqual(scans, new Set([2, 3, 4]))
  assert.deepEqual(unguarded, new Set([0, 1]))
})

test('lost stars scatter across all regions on open land away from the fall and other stars', () => {
  const zones = new Set<number>()
  const run = new Expedition(nav, scatter(nav, 42))
  const random = randomSource(7)
  for (let i = 0; i < 300; i++) {
    const p = dropSite(nav, run.position, run.balls, random)
    assert.ok(nav.reachable(p.x, p.z))
    assert.ok(distance(p, run.position) > pickupRadius)
    assert.ok(run.balls.every((b) => distance(b, p) > 2 * pickupRadius))
    zones.add(zone(p.x, p.z))
  }
  assert.equal(zones.size, 10)
})

test('a toad winning a close race stops the player stepping through it but allows retreat', () => {
  const run = new Expedition(nav, scatter(nav, 52576917))
  const m = run.monsters[0]
  m.advance(m.home, nav, run.balls, 8)
  const p = { x: m.x + 1.45, z: m.z }
  assert.equal(run.blocker(p, { ...p, x: p.x - 0.04 }), m)
  assert.equal(run.blocker(p, { ...p, x: p.x + 0.04 }), undefined)
})

test('known routes allow a full hunt on foot, prioritizing attackers before holders', () => {
  for (const seed of [0, 42, 12345678, 52576917, 99999999]) {
    const run = new Expedition(nav, scatter(nav, seed))
    const pos = { ...run.position },
      pace = new Pace()
    for (const ball of run.balls) {
      if (ball.state === 'collected') continue
      let path = nav.route(pos, ball)
      let target: (typeof run.monsters)[number] | undefined
      while (ball.state !== 'collected' && !run.outcome) {
        const danger = run.monsters.find((m) => m.activity === 'attack' && m.attackLeft < 0.4)
        // Save 60 ki for dangerous fights. Don't let an attacker strike
        // uninterrupted through a 30-second combo on a fortified toad.
        if (!target && danger && (run.fighting?.carrying || distance(danger, ball) < 10)) {
          run.cast({ skill: 'flare' })
          run.fighting = undefined
          target = danger
          path = run.pursuitRoute(target)
        } else if (danger && run.hp < 260) run.cast({ skill: 'flare' })
        assert.equal(run.deaths, 0, 'seed ' + seed)
        if (target && !target.hp) {
          target = undefined
          path = nav.route(pos, ball)
        }
        if (!target && !run.fighting && !run.pickupTarget && ball.state === 'ground' && ball.seen?.live)
          assert.ok(run.requestPickup(ball))
        if (!run.fighting && (!run.pickup || target)) {
          pace.advance(pos, 0, 0, path, nav, 1 / 30, (from, to) => !run.blocker(from, to))
        }
        run.advance(pos, 1 / 30)
        if (!run.fighting && target) run.engage(target)
        if (!target && !run.fighting && run.nearby()?.carrying) assert.ok(run.engage())
      }
      assert.equal(ball.state, 'collected', 'seed ' + seed)
    }
    assert.equal(run.outcome, 'complete')
  }
})
