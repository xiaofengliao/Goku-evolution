import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, cost, fullHp, duration } from '../src/island/exploration.ts'
import { Navigation } from '../src/island/navigation.ts'
import { spawn, orbs } from '../src/island/plan.ts'
import { scatter } from '../src/island/placements.ts'
import type { SupplyKind } from '../src/island/supplies.ts'

const nav = new Navigation()
function session(kind: SupplyKind = 'dew', guard = false) {
  const run = new Expedition(nav, {
    orbs,
    wildlife: guard ? [{ ...spawn, id: 2 }] : [],
    supplies: [{ ...spawn, kind }],
  })
  run.water = 0
  run.ki = 10
  return run
}

test('each kind takes three seconds after an explicit order and grants its own resource only once', () => {
  for (const [kind, water, ki] of [
    ['dew', 3, 0],
    ['spring', 6, 0],
    ['tonic', 0, 10],
    ['elixir', 0, 20],
  ] as const) {
    const run = session(kind)
    const [b] = run.bottles
    run.advance(spawn, 4)
    assert.equal(b.state, 'ground')
    assert.equal(run.pickup, undefined)
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 2.99)
    assert.equal(b.state, 'ground')
    assert.equal(run.water, 0)
    assert.equal(run.ki, 16)
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 0.01)
    assert.equal(b.state, 'collected')
    assert.equal(run.collected, 0)
    assert.equal(run.earned, water)
    assert.equal(run.water, water)
    assert.equal(run.ki, 17 + ki)
    assert.deepEqual(run.lastHarvest, { kind, amount: water + ki })
    assert.equal(run.requestPickup(b), false)
    assert.equal(run.pickupTarget, undefined)
    assert.equal(run.outcome, undefined)
  }
})

test('only discovered items can be ordered remotely and the walk does not count as gathering', () => {
  const run = new Expedition(nav, scatter(nav, 42))
  const hidden = run.bottles.filter((b) => !b.seen)
  run.water = 0
  for (const b of hidden) assert.equal(run.requestPickup(b), false)
  run.water = cost
  run.sense()
  const far = hidden.find((b) => b.seen && !b.seen.live)!
  assert.ok(far)
  run.ki = 0
  assert.ok(run.requestPickup(far))
  run.advance(run.position, 4)
  assert.equal(run.pickup, undefined)
  run.advance(far, 0)
  assert.equal(run.pickup?.seconds, 0)
  assert.equal(far.state, 'ground')
  run.advance(far, 1)
  run.advance(spawn, 0)
  assert.equal(run.pickupTarget, undefined)
  run.advance(far, 3)
  assert.equal(far.state, 'ground')
})

test('damage, cancellation and timeout discard unfinished harvests', () => {
  const guarded = session('dew', true)
  assert.ok(guarded.requestPickup(guarded.bottles[0]))
  guarded.advance(spawn, 3.5)
  assert.ok(guarded.hp < fullHp)
  assert.equal(guarded.water, 0)
  assert.equal(guarded.pickupTarget, undefined)
  const run = session()
  const [b] = run.bottles
  assert.ok(run.requestPickup(b))
  run.advance(spawn, 2.5)
  run.cancelPickup()
  run.advance(spawn, 1)
  assert.ok(run.requestPickup(b))
  run.advance(spawn, 2)
  assert.equal(run.water, 0)
  run.advance(spawn, duration)
  assert.equal(run.water, 0)
  assert.equal(b.state, 'ground')
})
test('full meters keep bottles on the map, partial gains are capped, and water can pay for another scan', () => {
  const run = session('spring')
  const [water] = run.bottles
  run.water = cost
  assert.equal(run.requestPickup(water), false)
  run.water = 29
  assert.ok(run.requestPickup(water))
  run.advance(spawn, 3)
  assert.equal(run.water, 30)
  assert.equal(run.earned, 1)
  assert.ok(run.sense())
  assert.equal(run.water, 0)
  assert.equal(run.sense(), undefined)
  const other = session('elixir')
  const [potion] = other.bottles
  other.ki = 99
  assert.ok(other.requestPickup(potion))
  other.advance(spawn, 3)
  assert.equal(other.ki, 100)
  assert.equal(potion.state, 'ground')
  assert.equal(other.requestPickup(potion), false)
  other.ki = 90
  assert.ok(other.requestPickup(potion))
  other.advance(spawn, 3)
  assert.equal(other.ki, 100)
  assert.equal(other.lastHarvest?.amount, 7)
  assert.equal(potion.state, 'collected')
})

test('leaving the pickup radius discards progress and a second attempt requires two full seconds', () => {
  const run = new Expedition(nav, { orbs, wildlife: [] })
  const b = run.balls[0]
  run.advance(b, 0)
  assert.ok(run.requestPickup(b))
  run.advance(b, 1.99)
  assert.ok(run.pickup)
  run.advance(spawn, 0.1)
  assert.equal(run.pickup, undefined)
  run.advance(b, 3)
  assert.equal(run.collected, 0)
  assert.ok(run.requestPickup(b))
  run.advance(b, 1.99)
  assert.equal(run.collected, 0)
  run.advance(b, 0.01)
  assert.equal(run.collected, 1)
})

test('healing fills at most 120 HP after three seconds and preserves a full-health bottle', () => {
  for (const hp of [100, fullHp - 12]) {
    const run = session('remedy')
    const [b] = run.bottles
    assert.equal(run.requestPickup(b), false)
    assert.equal(b.state, 'ground')
    run.hp = hp
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 2.99)
    assert.equal(run.hp, hp)
    run.advance(spawn, 0.01)
    assert.equal(run.hp, Math.min(fullHp, hp + 120))
    assert.equal(run.water, 0)
    assert.equal(run.ki, 13)
    assert.equal(run.earned, 0)
    assert.equal(run.lastHarvest?.amount, run.hp - hp)
    assert.equal(run.collected, 0)
    assert.equal(b.state, 'collected')
    assert.equal(run.requestPickup(b), false)
  }
})
test('only thirty bottles can be held and each survey spends the whole reserve', () => {
  const run = session('dew')
  assert.equal(cost, 30)
  run.water = 29
  assert.equal(run.canSense, false)
  assert.equal(run.sense(), undefined)
  assert.ok(run.requestPickup(run.bottles[0]))
  run.advance(spawn, 3)
  assert.equal(run.water, 30)
  assert.ok(run.sense())
  assert.equal(run.water, 0)
})
