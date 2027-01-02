import test from 'node:test'
import assert from 'node:assert/strict'
import { Navigation } from '../src/island/navigation.ts'
import { spawn, orbs } from '../src/island/plan.ts'
const nav = new Navigation()
import { Expedition, senseCenter, grid, clock, duration } from '../src/island/exploration.ts'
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
test('50 by 50 square radar, range bands, nearest signal and permanent negative coverage', () => {
  for (const [x, z, n] of [
    [25, 25, 1],
    [-25, -25, 1],
    [0, 25.01, 0],
    [-25.01, 0, 0],
    [20, 0, 2],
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
  assert.ok(covered > 2300 && covered <= 2500)
  run.advance(spawn, 0.1)
  assert.equal(
    run.cleared.reduce((a, b) => a + b),
    covered,
  )
})
test('300-square survey at the edge covers whole 30-tile cells, preview is free and repeated surveys cannot narrow the hint', () => {
  const at = (x: number, z: number) => ({ x: grid.west + x, z: grid.north + z })
  const run = new Expedition(nav, { orbs: [at(299.9, 298), at(300, 145), at(100, 50)], wildlife: [] })
  assert.deepEqual(senseCenter(at(1, 3)), at(150, 150))
  assert.deepEqual(senseCenter(at(1199, 899)), at(1050, 750))
  assert.equal(run.pulses.length, 0)
  assert.equal(run.sense(at(-1, 20)), undefined)
  assert.equal(run.gear.charge, 10)
  const pulse = run.sense(at(2, 2))!
  assert.equal(pulse.found, 2)
  assert.deepEqual(pulse.lost, [])
  assert.equal(run.gear.charge, 5)
  assert.deepEqual(run.balls[0].hint, at(285, 285))
  assert.equal(run.balls[1].hint, undefined)
  assert.deepEqual(run.balls[2].hint, at(105, 45))
  let cleared = 0
  for (let z = 0; z < 300; z++) for (let x = 0; x < 300; x++) cleared += run.cleared[z * grid.width + x]
  assert.equal(cleared, 90000 - 1800)
  assert.equal(run.sense(at(180, 150))?.lost.length, 5)
  assert.deepEqual(run.balls[0].hint, at(285, 285))
  assert.ok(!run.canSense)
  assert.equal(run.sense(spawn), undefined)
})
test('monster memory is last seen, not a live position beyond view', () => {
  const run = new Expedition(nav, { orbs: [], wildlife: [{ ...orbs[0], id: 5 }] })
  const m = run.monsters[0]
  assert.equal(m.seen, undefined)
  run.sense(orbs[0])
  const memory = { ...m.seen }
  run.advance(spawn, 1)
  assert.equal(m.seen?.live, false)
  assert.notEqual(m.x, memory.x)
  assert.deepEqual(m.seen, memory)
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
  run.sense(spawn)
  assert.ok(run.balls[0].hint)
  assert.ok(run.dig())
  run.advance(local(1), 1.49)
  assert.equal(run.collected, 0)
  run.advance(local(1), 0.01)
  assert.equal(run.collected, 1)
  assert.equal(run.balls[0].hint, undefined)
  assert.equal(run.signal, 0)
})
test('all seven are diggable without equipment and both endings freeze play', () => {
  const run = new Expedition(nav, { orbs, wildlife: [] })
  run.sense(spawn)
  run.sense(spawn)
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
