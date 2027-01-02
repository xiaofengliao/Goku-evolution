import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, cost, fullHp, duration, maxSpirit, initialSpirit } from '../src/island/exploration.ts'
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

test('small herbs take two seconds and large herbs take three, each granting one harvest', () => {
  for (const [kind, spirit, ki, seconds] of [
    ['marigold', 6, 0, 2],
    ['largeMarigold', 12, 0, 3],
    ['bluegrass', 0, 20, 2],
    ['largeBluegrass', 0, 40, 3],
  ] as const) {
    const run = session(kind)
    const [b] = run.plants
    run.advance(spawn, 4)
    assert.equal(b.state, 'ground')
    assert.equal(run.pickup, undefined)
    assert.ok(run.requestPickup(b))
    run.advance(spawn, seconds - 0.01)
    assert.equal(b.state, 'ground')
    assert.equal(run.spirit, 0)
    assert.equal(run.ki, 13 + seconds)
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 0.01)
    assert.equal(b.state, 'collected')
    assert.equal(run.collected, 0)
    assert.equal(run.earned, spirit)
    assert.equal(run.spirit, spirit)
    assert.equal(run.ki, 14 + seconds + ki)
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
  run.advance(spawn, 1.5)
  run.cancelPickup()
  run.advance(spawn, 1)
  assert.ok(run.requestPickup(b))
  run.advance(spawn, 1.99)
  assert.equal(run.spirit, 0)
  run.advance(spawn, duration)
  assert.equal(run.spirit, 0)
  assert.equal(b.state, 'ground')
})
test('full meters still consume each plant exactly once without overfill or phantom gains', () => {
  for (const kind of ['marigold', 'largeMarigold', 'bluegrass', 'largeBluegrass', 'berry'] as const) {
    const run = session(kind)
    run.spirit = maxSpirit
    run.ki = 150
    const [plant] = run.plants
    assert.equal(run.harvestGain(plant), 0)
    assert.ok(run.requestPickup(plant))
    run.advance(spawn, kind === 'marigold' || kind === 'bluegrass' ? 1.99 : 2.99)
    assert.equal(plant.state, 'ground')
    run.advance(spawn, 0.01)
    assert.equal(plant.state, 'collected')
    assert.equal(run.requestPickup(plant), false)
    assert.deepEqual(run.lastHarvest, { kind, amount: 0 })
    assert.equal(run.earned, 0)
    assert.equal(run.spirit, 40)
    assert.equal(run.ki, 150)
    assert.equal(run.hp, 600)
    assert.equal(run.collected, 0)
  }
})

test('passive regeneration during gathering can reduce the actual gain to zero', () => {
  for (const ki of [140, 149]) {
    const run = session('largeBluegrass')
    const [plant] = run.plants
    run.ki = ki
    assert.ok(run.requestPickup(plant))
    run.advance(spawn, 3)
    assert.equal(run.ki, 150)
    assert.equal(run.lastHarvest?.amount, ki === 149 ? 0 : 7)
    assert.equal(plant.state, 'collected')
  }
})

test('partial spirit gains cap at forty, leaving ten after using divine sight', () => {
  const run = session('largeMarigold')
  run.spirit = 39
  const [flower] = run.plants
  assert.equal(run.harvestGain(flower), 1)
  assert.ok(run.requestPickup(flower))
  run.advance(spawn, 3)
  assert.equal(run.spirit, 40)
  assert.equal(run.earned, 1)
  assert.ok(run.sense())
  assert.equal(run.spirit, 10)
  assert.equal(run.sense(), undefined)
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

test('healing fills at most 240 HP after three seconds and caps partial gains', () => {
  for (const hp of [100, fullHp - 12]) {
    const run = session('berry')
    const [b] = run.plants
    run.hp = hp
    assert.ok(run.requestPickup(b))
    run.advance(spawn, 2.99)
    assert.equal(run.hp, hp)
    run.advance(spawn, 0.01)
    assert.equal(run.hp, Math.min(fullHp, hp + 240))
    assert.equal(run.spirit, 0)
    assert.equal(run.ki, 13)
    assert.equal(run.earned, 0)
    assert.equal(run.lastHarvest?.amount, run.hp - hp)
    assert.equal(run.collected, 0)
    assert.equal(b.state, 'collected')
    assert.equal(run.requestPickup(b), false)
  }
})
test('divine sight unlocks at thirty, carries excess over and spends exactly thirty', () => {
  const run = session('marigold')
  assert.equal(cost, 30)
  run.spirit = 29
  assert.equal(run.canSense, false)
  assert.equal(run.sense(), undefined)
  assert.ok(run.requestPickup(run.plants[0]))
  run.advance(spawn, 3)
  assert.equal(run.spirit, 35)
  assert.ok(run.sense())
  assert.equal(run.spirit, 5)
  run.spirit = 30
  assert.ok(run.canSense)
  assert.ok(run.sense())
  assert.equal(run.spirit, 0)
})

test('a hunt starts half charged and the first flower is reachable without divine sight', () => {
  const run = new Expedition(nav, scatter(nav, 148))
  const flower = run.plants.find((p) => p.kind === 'marigold' && p.seen?.live)!
  const pos = { ...run.position }
  assert.equal(run.spirit, 20)
  assert.equal(initialSpirit, maxSpirit / 2)
  assert.equal(run.canSense, false)
  assert.equal(run.sense(), undefined)
  assert.equal(run.pulses.length, 0)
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
  assert.equal(run.spirit, 26)
  assert.equal(flower.state, 'collected')
  assert.equal(run.earned, 6)
})
