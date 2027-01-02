import test from 'node:test'
import assert from 'node:assert/strict'
import { Navigation } from '../src/island/navigation.ts'
import { spawn, orbs } from '../src/island/plan.ts'
const nav = new Navigation()
import {
  Expedition,
  senseRadius,
  clueRadius,
  radarRadius,
  grid,
  clock,
  duration,
} from '../src/island/exploration.ts'
import { viewport } from '../src/island/view.ts'
const local = (x: number, z = 0) => ({ x: spawn.x + x, z: spawn.z + z })
const runAt = (x: number, z = 0) => new Expedition(nav, { orbs: [local(x, z)], wildlife: [] })
test('terrain fog persists but zoom and proximity never expose buried orbs', () => {
  const run = runAt(0)
  assert.ok(run.known(spawn.x, spawn.z))
  assert.ok(run.clarity.some((n) => n > 0 && n < 255))
  assert.equal(run.signal, 5)
  const seen = run.revealed
  run.setView(viewport(30, 17, 0.55))
  assert.ok(run.revealed > seen)
  run.advance(spawn, 50)
  assert.equal(run.balls[0].state, 'buried')
  assert.equal(run.balls[0].hint, undefined)
  assert.equal(run.balls[0].found, undefined)
  assert.equal(run.collected, 0)
})
test('circular radar, range bands, nearest signal and permanent negative coverage', () => {
  for (const [x, z, n] of [
    [20, 20, 0],
    [12, 16, 1],
    [12.01, 16, 0],
    [-20, -20, 0],
    [0, 20.01, 0],
    [-20.01, 0, 0],
    [20, 0, 1],
    [16, 0, 2],
    [0, -12, 3],
    [6, 0, 4],
    [0, 2, 5],
    [1.5, 1.5, 4],
  ]) {
    const run = runAt(x, z)
    assert.equal(run.signal, n)
    assert.equal(run.cleared.some(Boolean), !n)
  }
  const run = new Expedition(nav, { orbs: [local(18), local(3)], wildlife: [] })
  assert.equal(run.signal, 4)
  run.advance(orbs[3], 0.1)
  const covered = run.cleared.reduce((a, b) => a + b)
  assert.ok(Math.abs(covered - Math.PI * radarRadius ** 2) < 25)
  run.advance(spawn, 0.1)
  assert.equal(
    run.cleared.reduce((a, b) => a + b),
    covered,
  )
})
test('survey follows the player, tests exact radius and keeps one offset clue per burial', () => {
  assert.deepEqual([senseRadius, radarRadius, clueRadius], [100, 20, 15])
  const center = { x: 0, z: 0 }
  const a = { x: 60, z: 80 },
    b = { x: 60, z: 80.01 },
    corner = { x: 85, z: 85 }
  const run = new Expedition(nav, {
    orbs: [a, b, corner],
    wildlife: [
      { ...a, id: 5 },
      { ...corner, id: 6 },
    ],
  })
  run.advance(center, 0)
  assert.ok(run.gear.complete)
  const pulse = run.sense()!
  assert.deepEqual([pulse.x, pulse.z], [center.x, center.z])
  assert.equal(pulse.found, 1)
  assert.ok(!run.gear.complete)
  assert.ok(pulse.lost.length >= 1 && pulse.lost.length <= 4)
  assert.equal(run.balls[1].hint, undefined)
  assert.equal(run.balls[2].hint, undefined)
  assert.ok(run.monsters[0].seen)
  assert.equal(run.monsters[1].seen, undefined)
  const hint = { ...run.balls[0].hint! }
  const d = Math.hypot(hint.x - a.x, hint.z - a.z)
  assert.ok(d > 0 && d <= 15)
  assert.equal(run.sense(), undefined)
  for (const part of pulse.lost) assert.ok(run.gear.install(part))
  assert.ok(run.canSense)
  run.advance({ x: 1.35, z: 0.4 }, 0)
  const second = run.sense()!
  assert.deepEqual([second.x, second.z], [1.35, 0.4])
  assert.deepEqual([pulse.x, pulse.z], [0, 0])
  assert.deepEqual(run.balls[0].hint, hint)
  assert.equal(run.sense(), undefined)
})
test('cleared and revealed tiles follow a circular scan clipped at each map edge', () => {
  for (const p of [
    { x: 0, z: 0 },
    { x: -299.2, z: -224.9 },
    { x: 299, z: 224 },
  ]) {
    const run = new Expedition(nav, { start: p, orbs: [spawn], wildlife: [] })
    const before = run.fog.slice()
    const cast = run.sense()!
    assert.equal(cast.x, p.x)
    assert.equal(cast.z, p.z)
    const hint = run.balls[0].hint
    for (let i = 0; i < run.fog.length; i++) {
      const x = grid.west + (i % grid.width) + 0.5,
        z = grid.north + Math.floor(i / grid.width) + 0.5
      const inside = Math.hypot(x - p.x, z - p.z) <= 100
      assert.equal(!!run.fog[i], !!before[i] || inside)
      assert.equal(!!run.cleared[i], inside && (!hint || Math.hypot(x - hint.x, z - hint.z) > 15))
    }
  }
})
test('both maps and part filters reveal only living monsters currently inside explored terrain', () => {
  const run = new Expedition(nav, {
    orbs: [],
    wildlife: [
      { ...local(5), id: 5 },
      { ...local(60), id: 4 },
      { ...local(120), id: 6 },
    ],
  })
  const [near, guard, distant] = run.monsters
  assert.deepEqual(run.mapMonsters(), [near])
  assert.deepEqual(run.mapMonsters(1), [])
  run.sense()
  assert.deepEqual(run.mapMonsters(), [near, guard])
  assert.deepEqual(run.mapMonsters(0), [near])
  assert.deepEqual(run.mapMonsters(1), [])
  Object.assign(guard, local(110))
  Object.assign(distant, local(70))
  near.hp = 0
  assert.deepEqual(run.mapMonsters(), [distant])
  assert.deepEqual(run.mapMonsters(1), [distant])
  run.advance(local(120), 0)
  assert.deepEqual(run.mapMonsters(), [guard, distant])
})
test('out-of-view monsters remain unavailable for combat even when surveyed', () => {
  const run = new Expedition(nav, { orbs: [], wildlife: [{ ...orbs[6], id: 5 }] })
  const m = run.monsters[0]
  assert.equal(m.seen, undefined)
  run.sense()
  const memory = { ...m.seen }
  run.advance(spawn, 1)
  assert.equal(m.seen?.live, false)
  assert.notEqual(m.x, memory.x)
  assert.deepEqual(m.seen, memory)
  assert.ok(!run.select(m))
})
test('misses and interrupted digs spend 10 seconds, a successful dig removes the hint', () => {
  const run = runAt(2.1)
  assert.ok(run.dig())
  run.advance(spawn, 1.5)
  assert.equal(run.lastDig?.index, -1)
  assert.ok(!run.dig())
  run.advance(spawn, 8.5)
  assert.ok(run.dig())
  run.advance(local(1), 1)
  assert.equal(run.digging, undefined)
  run.advance(local(1), 9)
  run.sense()
  assert.ok(run.balls[0].hint)
  assert.ok(run.dig())
  run.advance(local(1), 1.49)
  assert.equal(run.collected, 0)
  run.advance(local(1), 0.01)
  assert.equal(run.collected, 1)
  assert.equal(run.balls[0].hint, undefined)
  assert.equal(run.signal, 0)
})
test('excavating one surveyed ball removes only its own map clue', () => {
  const run = new Expedition(nav, { orbs: [spawn, local(60), local(120)], wildlife: [] })
  assert.equal(run.sense()?.found, 2)
  const other = run.balls[1].hint
  assert.ok(other)
  assert.ok(run.dig())
  run.advance(spawn, 1.5)
  assert.equal(run.collected, 1)
  assert.deepEqual(
    run.balls.map((b) => b.hint),
    [undefined, other, undefined],
  )
})
test('all seven are diggable without equipment and both endings freeze play', () => {
  const run = new Expedition(nav, { orbs, wildlife: [] })
  run.sense()
  assert.equal(run.canSense, false)
  for (const [i, b] of orbs.entries()) {
    run.advance(b, 10.01)
    assert.equal(run.signal, 5)
    assert.ok(run.dig())
    run.advance(b, 1.5)
    assert.equal(run.collected, i + 1)
  }
  assert.equal(run.outcome, 'complete')
  const t = run.elapsed
  run.advance(spawn, 500)
  assert.equal(run.elapsed, t)
  assert.ok(!run.dig())
  const other = runAt(0)
  assert.equal(clock(duration), '08:00')
  other.advance(spawn, duration - 0.2)
  other.dig()
  other.advance(spawn, 1)
  assert.equal(other.outcome, 'timeout')
  assert.equal(other.collected, 0)
  assert.equal(other.remaining, 0)
})

test('a final dig before the deadline counts even when one slow frame spans both events', () => {
  const run = new Expedition(nav, { orbs, wildlife: [] })
  for (const p of orbs.slice(0, 6)) {
    run.advance(p, 11)
    run.dig()
    run.advance(p, 2)
  }
  run.advance(orbs[6], duration - run.elapsed - 1.6)
  assert.ok(run.dig())
  run.advance(orbs[6], 2)
  assert.equal(run.outcome, 'complete')
  assert.ok(run.elapsed < duration)
})
