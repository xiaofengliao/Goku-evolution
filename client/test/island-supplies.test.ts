import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, cost, fullHp, duration } from '../src/island/exploration.ts'
import { Pace } from '../src/island/pace.ts'
import { Navigation } from '../src/island/navigation.ts'
import { spawn, orbs } from '../src/island/plan.ts'
import { scatter } from '../src/island/placements.ts'
import type { SupplyKind } from '../src/island/supplies.ts'

const nav = new Navigation()
function session(kind: SupplyKind = 'marigold', guard = false) {
  const run = new Expedition(nav, {
    orbs,
    wildlife: guard ? [{ ...spawn, id: 2 }] : [],
    supplies: [{ ...spawn, kind }],
  })
  run.spirit = 0
  run.ki = 10
  return run
}

test('each kind takes three seconds after an explicit order and grants its own resource only once', () => {
  for (const [kind, spirit, ki] of [
    ['marigold', 3, 0],
    ['largeMarigold', 6, 0],
    ['bluegrass', 0, 10],
    ['largeBluegrass', 0, 20],
  ] as const) {
    const run = session(kind)
    const [b] = run.plants
    run.advance(spawn, 4)
    assert.equal(b.state, 'ground')
    assert.equal(run.pickup, undefined)
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 2.99)
    assert.equal(b.state, 'ground')
    assert.equal(run.spirit, 0)
    assert.equal(run.ki, 16)
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 0.01)
    assert.equal(b.state, 'collected')
    assert.equal(run.collected, 0)
    assert.equal(run.earned, spirit)
    assert.equal(run.spirit, spirit)
    assert.equal(run.ki, 17 + ki)
    assert.deepEqual(run.lastHarvest, { kind, amount: spirit + ki })
    assert.equal(run.requestPickup(b), false)
    assert.equal(run.pickupTarget, undefined)
    assert.equal(run.outcome, undefined)
  }
})

test('only discovered items can be ordered remotely and the walk does not count as gathering', () => {
  const run = new Expedition(nav, scatter(nav, 42))
  const hidden = run.plants.filter((b) => !b.seen)
  run.spirit = 0
  for (const b of hidden) assert.equal(run.requestPickup(b), false)
  run.spirit = cost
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
  const guarded = session('marigold', true)
  assert.ok(guarded.requestPickup(guarded.plants[0]))
  guarded.advance(spawn, 3.5)
  assert.ok(guarded.hp < fullHp)
  assert.equal(guarded.spirit, 0)
  assert.equal(guarded.pickupTarget, undefined)
  const run = session()
  const [b] = run.plants
  assert.ok(run.requestPickup(b))
  run.advance(spawn, 2.5)
  run.cancelPickup()
  run.advance(spawn, 1)
  assert.ok(run.requestPickup(b))
  run.advance(spawn, 2)
  assert.equal(run.spirit, 0)
  run.advance(spawn, duration)
  assert.equal(run.spirit, 0)
  assert.equal(b.state, 'ground')
})
test('full meters keep plants on the map, partial gains are capped, and spirit can pay for another scan', () => {
  const run = session('largeMarigold')
  const [flower] = run.plants
  run.spirit = cost
  assert.equal(run.requestPickup(flower), false)
  run.spirit = 29
  assert.ok(run.requestPickup(flower))
  run.advance(spawn, 3)
  assert.equal(run.spirit, 30)
  assert.equal(run.earned, 1)
  assert.ok(run.sense())
  assert.equal(run.spirit, 0)
  assert.equal(run.sense(), undefined)
  const other = session('largeBluegrass')
  const [herb] = other.plants
  other.ki = 99
  assert.ok(other.requestPickup(herb))
  other.advance(spawn, 3)
  assert.equal(other.ki, 100)
  assert.equal(herb.state, 'ground')
  assert.equal(other.requestPickup(herb), false)
  other.ki = 90
  assert.ok(other.requestPickup(herb))
  other.advance(spawn, 3)
  assert.equal(other.ki, 100)
  assert.equal(other.lastHarvest?.amount, 7)
  assert.equal(herb.state, 'collected')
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

test('healing fills at most 120 HP after three seconds and preserves a full-health plant', () => {
  for (const hp of [100, fullHp - 12]) {
    const run = session('berry')
    const [b] = run.plants
    assert.equal(run.requestPickup(b), false)
    assert.equal(b.state, 'ground')
    run.hp = hp
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 2.99)
    assert.equal(run.hp, hp)
    run.advance(spawn, 0.01)
    assert.equal(run.hp, Math.min(fullHp, hp + 120))
    assert.equal(run.spirit, 0)
    assert.equal(run.ki, 13)
    assert.equal(run.earned, 0)
    assert.equal(run.lastHarvest?.amount, run.hp - hp)
    assert.equal(run.collected, 0)
    assert.equal(b.state, 'collected')
    assert.equal(run.requestPickup(b), false)
  }
})
test('only thirty spirit points can be held and each survey spends the whole reserve', () => {
  const run = session('marigold')
  assert.equal(cost, 30)
  run.spirit = 29
  assert.equal(run.canSense, false)
  assert.equal(run.sense(), undefined)
  assert.ok(run.requestPickup(run.plants[0]))
  run.advance(spawn, 3)
  assert.equal(run.spirit, 30)
  assert.ok(run.sense())
  assert.equal(run.spirit, 0)
})

test('a full start preserves the nearby flower, then one order walks and harvests after a survey', () => {
  const run = new Expedition(nav, scatter(nav, 148))
  const flower = run.plants.find((p) => p.kind === 'marigold' && p.seen?.live)!
  const pos = { ...run.position }
  assert.equal(run.requestPickup(flower), false)
  assert.equal(flower.state, 'ground')
  assert.ok(run.sense())
  assert.equal(run.spirit, 0)
  const path = nav.route(pos, flower, run.known)
  const pace = new Pace()
  assert.ok(run.requestPickup(flower))
  assert.equal(run.pickup, undefined)
  for (let i = 0; i < 90 && !run.pickup; i++) {
    pace.advance(pos, 0, 0, path, nav, 1 / 30)
    run.advance(pos, 1 / 30)
  }
  assert.ok(run.pickup)
  run.advance(pos, 3)
  assert.equal(run.spirit, 3)
  assert.equal(flower.state, 'collected')
  assert.equal(run.earned, 3)
})
