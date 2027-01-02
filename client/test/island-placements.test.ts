import test from 'node:test'
import assert from 'node:assert/strict'
import { distance, driller, earthshaker } from '../src/island/encounters.ts'
import { Expedition, cost, pickupRadius } from '../src/island/exploration.ts'
import { zone, seed as randomSource } from '../src/island/map.ts'
import { Navigation } from '../src/island/navigation.ts'
import { Pace, defaultSpeed } from '../src/island/pace.ts'
import { bridges, screen, tunnels, midX, midZ, limits, type Point } from '../src/island/plan.ts'
import {
  scatter,
  roamLayout,
  parseSeed,
  formatSeed,
  inRange,
  clusterRange,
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
  first.spirit = cost
  first.sense()
  const loose = first.balls.find((b) => b.state === 'ground')!
  first.advance(loose, 0)
  // The first loose star in this seed is guarded by a rhino.
  assert.ok(first.cast({ skill: 'flare' }))
  assert.ok(first.requestPickup(loose))
  first.advance(loose, 2)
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

test('scattered hunts balance coverage, reachable clustered finds, carriers and supplies', () => {
  // The renderer builds the plant meshes once from free roam and reuses them by index in every hunt.
  const meshKinds = roamLayout(nav).supplies.map((p) => p.kind)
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
      [0, 0, 0, ...Array(14).fill(2), ...Array(14).fill(driller), ...Array(8).fill(earthshaker)],
    )
    assert.equal(run.plants.length, 165)
    assert.deepEqual(
      run.plants.map((b) => b.kind),
      meshKinds,
    )
    for (const [kind, count] of Object.entries({
      marigold: 45,
      largeMarigold: 30,
      bluegrass: 38,
      largeBluegrass: 30,
      berry: 22,
    }))
      assert.equal(run.plants.filter((b) => b.kind === kind).length, count)
    for (const [index, b] of run.plants.entries()) {
      assert.ok(nav.reachable(b.x, b.z))
      assert.ok(distance(spawn, b) > 4)
      assert.ok(monsters.every((m) => distance(m.home, b) > 5))
      assert.ok(run.plants.slice(0, index).every((other) => distance(other, b) >= 11))
      assert.ok(balls.every((other) => distance(other, b) > 4))
    }
    assert.ok([...balls, ...monsters].every((p) => nav.reachable(p.x, p.z) && !p.seen))
    run.spirit = cost
    assert.ok(run.sense()!.found <= 1)
    assert.ok(monsters.every((m) => (m.activity === 'sleep') === (m.id === 0) && !m.alerts(spawn)))
    assert.ok(
      run.plants.filter((b) => (b.kind === 'marigold' || b.kind === 'largeMarigold') && b.seen).length >= 2,
    )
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
    assert.ok(maxScan(balls, clusterRange) <= 2)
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
        assert.ok(m.carrying)
        assert.equal(distance(m, m.carrying), 0)
        assert.ok(!prizes.has(m.carrying))
        prizes.add(m.carrying)
      }
    }
    assert.equal(prizes.size, 3)
    assert.equal(balls.filter((p) => p.state === 'carried').length, prizes.size)
    assert.equal(monsters.filter((m) => m.id === 2).length, 14)
    assert.equal(monsters.filter((m) => m.id === driller).length, 14)
    for (const m of monsters.filter((m) => m.profile.attack)) {
      assert.ok([...bridges, ...tunnels].every((p) => distance(p, m) > m.profile.radius + 10))
      m.advance(m.home, nav, 2)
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

test('known routes allow a full hunt on foot, stunning dangerous patrols instead of fighting them', () => {
  for (const seed of [0, 42, 12345678, 52576917, 99999999]) {
    const layout = scatter(nav, seed)
    const pos = { ...layout.start! }
    // Approximate the default landscape camera, including the body at either edge.
    const run = new Expedition(nav, layout, (p) => Math.abs(p.x - pos.x) < 15.5 && Math.abs(p.z - pos.z) < 17)
    const pace = new Pace()
    pace.multiplier = defaultSpeed
    // Visit the nearest remaining prize instead of following the arbitrary star numbers.
    const remaining = [...run.balls]
    while (remaining.length) {
      remaining.sort((a, b) => distance(pos, a) - distance(pos, b))
      const ball = remaining.shift()!
      let path = nav.route(pos, { x: ball.x, z: ball.z })
      while (ball.state !== 'collected' && !run.outcome) {
        // Rest well outside patrol routes. A blinded rhino can still wake up during a long rest.
        if (
          run.ki < 60 &&
          !run.pickupTarget &&
          !run.fighting &&
          distance(pos, ball) > 24 &&
          run.monsters.every(
            (m) =>
              !m.profile.attack ||
              (distance(m, pos) > m.profile.attack.alertRange + 10 &&
                distance(m.home, pos) > m.profile.attack.alertRange + 10),
          )
        ) {
          run.advance(pos, 60 - run.ki)
        }
        const danger = run.monsters.find((m) => m.activity === 'attack' && m.attackLeft < 0.4)
        if (danger && (danger.id === driller || run.hp < 260 || distance(danger, ball) < 10))
          run.cast({ skill: 'flare' })
        assert.equal(run.deaths, 0, 'seed ' + seed)
        if (
          !run.fighting &&
          ball.state === 'carried' &&
          ball.seen?.live &&
          (!path.length || distance(path.at(-1)!, ball) > 1)
        )
          path = nav.route(pos, { x: ball.x, z: ball.z })
        if (!run.fighting && !run.pickupTarget && ball.state === 'ground' && ball.seen?.live)
          assert.ok(run.requestPickup(ball))
        if (!run.fighting && !run.pickup) {
          pace.advance(pos, 0, 0, path, nav, 1 / 30)
        }
        run.advance(pos, 1 / 30)
        run.checkEscapes()
        const carrier = run.monsters.find((m) => m.carrying === ball)
        if (!run.fighting && carrier) run.engage(carrier)
      }
      assert.equal(ball.state, 'collected', 'seed ' + seed)
    }
    assert.equal(run.outcome, 'complete')
  }
})

test('plant coverage leaves few walkable places more than one screen from a harvest', () => {
  const samples: Point[] = []
  for (let x = midX - limits.x + 1; x < midX + limits.x; x += 8)
    for (let z = midZ - limits.z + 1; z < midZ + limits.z; z += 8)
      if (nav.reachable(x, z)) samples.push({ x, z })
  for (let i = 0; i < 20; i++) {
    const plants = scatter(nav, i * 499979).supplies!
    const nearest = samples.map((p) =>
      plants.reduce((d, b) => Math.min(d, (p.x - b.x) ** 2 + (p.z - b.z) ** 2), Infinity),
    )
    assert.ok(nearest.every((d) => d <= (1.5 * screen.x) ** 2))
    assert.ok(nearest.filter((d) => d > screen.x ** 2).length < samples.length * 0.02)
  }
})
