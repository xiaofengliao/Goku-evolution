import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, duration, fullHp } from '../src/island/exploration.ts'
import { spawn, orbs } from '../src/island/plan.ts'
import { Navigation } from '../src/island/navigation.ts'
import { cloudCharge, cloudDuration, cloudFlight, flightPhase, techniques } from '../src/island/techniques.ts'
const nav = new Navigation()
test('cloud flight keeps the destination in view throughout the final descent', () => {
  assert.equal(cloudCharge, 1.5)
  assert.deepEqual(flightPhase(cloudCharge), { travel: 0, lift: 0 })
  assert.deepEqual(flightPhase(cloudDuration), { travel: 1, lift: 0 })
  let previous = 0
  for (let i = 0; i <= 100; i++) {
    const { travel, lift } = flightPhase(cloudCharge + (cloudFlight * i) / 100)
    assert.ok(travel >= previous && travel - previous < 0.03)
    if (travel > 0 && travel < 1) assert.ok(lift > 0.5)
    previous = travel
  }
  const landing = flightPhase(cloudDuration - 0.25)
  assert.equal(landing.travel, 1)
  assert.ok(landing.lift > 0.45 && landing.lift < 0.55)
})

test('invalid previews spend nothing, warp cancels a windup and has its own cooldown', () => {
  const run = new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id: 2 }] })
  const point = { ...spawn, x: spawn.x + 11 }
  assert.equal(run.cast({ skill: 'warp', point: orbs[0] }), false)
  assert.ok(!run.previewSkill({ skill: 'warp', point }).error)
  assert.equal(run.cooldown('warp'), 0)
  run.advance(spawn, 0.44)
  assert.ok(run.cast({ skill: 'warp', point }))
  assert.equal(run.cooldown('warp'), 12)
  assert.equal(run.cast({ skill: 'warp', point: spawn }), false)
  run.advance(point, 1, 0)
  assert.equal(run.hp, fullHp)
  assert.ok(run.gear.complete)
  assert.ok(run.cast({ skill: 'flare' }))
  assert.equal(run.cooldown('flare'), 30)
  run.advance(point, 11.01, 0)
  assert.ok(run.cast({ skill: 'warp', point: { ...spawn, x: spawn.x + 3 } }))
})
test('a beam needs a live target, locks movement and repairs a matching component', () => {
  const run = new Expedition(nav, {
    seed: 0,
    orbs: [],
    wildlife: [
      { ...spawn, id: 5 },
      { ...orbs[6], id: 5 },
    ],
  })
  const [near, far] = run.monsters
  const pulse = run.sense()!
  assert.ok(pulse.lost.includes(0) && pulse.lost.length > 1)
  assert.ok(far.seen && !far.seen.live)
  assert.ok(!run.cast({ skill: 'beam', target: far }))
  assert.ok(run.cast({ skill: 'beam', target: near }))
  run.advance(orbs[0], 1.19)
  assert.equal(near.hp, 20)
  assert.deepEqual(run.position, spawn)
  run.advance(spawn, 0.02)
  assert.equal(near.hp, 0)
  assert.equal(run.gear.repaired, 1)
  assert.ok(!run.gear.needs(0))
  assert.ok(!run.canSense)
  assert.ok(run.dig())
  assert.equal(run.cooldown('beam'), 0)
})
test('beam range includes twelve tiles and rejects a visible target just beyond it without starting cooldown', () => {
  const run = new Expedition(nav, {
    orbs: [],
    wildlife: [12, 12.01].map((d) => ({ ...spawn, x: spawn.x + d, id: 5 })),
  })
  const [edge, beyond] = run.monsters
  assert.ok(edge.seen?.live && beyond.seen?.live)
  assert.ok(!run.cast({ skill: 'beam', target: beyond }))
  assert.equal(run.cooldown('beam'), 0)
  assert.ok(run.cast({ skill: 'beam', target: edge }))
})
test('five successive beams can hit a full guard in six seconds with no recovery lock', () => {
  const run = new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id: 2 }] })
  const target = run.monsters[0]
  const aim = { skill: 'beam', target } as const
  assert.equal(target.hp, 100)
  assert.equal(techniques.beam.cooldown, 1.2)
  for (let i = 0; i < 5; i++) {
    assert.ok(run.cast(aim))
    run.advance(spawn, 1.19)
    assert.ok(run.channeling)
    assert.ok(!run.cast(aim))
    assert.equal(target.hp, 100 - i * 20)
    run.advance(spawn, 0.01)
    assert.equal(target.hp, 80 - i * 20)
    assert.equal(run.cooldown('beam'), 0)
    assert.ok(!run.channeling)
  }
  assert.ok(Math.abs(run.elapsed - 6) < 1e-8)
  assert.equal(run.uses.beam, 5)
  assert.equal(run.defeated, 1)
})
test('cloud flies through unknown space without triggering radar or auto collecting', () => {
  const run = new Expedition(nav, { orbs: [orbs[0]], wildlife: [] })
  assert.equal(run.signal, 0)
  assert.ok(!run.cast({ skill: 'cloud', point: { x: Infinity, z: 0 } }))
  assert.ok(run.cast({ skill: 'cloud', point: orbs[0] }))
  assert.equal(run.cooldown('cloud'), 90)
  run.advance(spawn, 2)
  assert.ok(run.airborne)
  assert.equal(run.signal, 0)
  assert.ok(!run.canSense)
  run.advance(spawn, 0.75)
  assert.equal(run.signal, 5)
  assert.equal(run.collected, 0)
  assert.equal(run.balls[0].found, undefined)
  assert.equal(run.uses.cloud, 1)
})
test('death cancels takeoff, timeout cancels attacks', () => {
  const setup = () => new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id: 2 }] })
  const run = setup()
  run.hp = 1
  run.cast({ skill: 'cloud', point: orbs[0] })
  run.advance(spawn, 3)
  assert.ok(run.respawning > 0)
  assert.deepEqual(run.position, spawn)
  const final = setup()
  final.elapsed = duration - 0.1
  final.cast({ skill: 'beam', target: final.monsters[0] })
  final.advance(spawn, 1)
  assert.equal(final.outcome, 'timeout')
  assert.equal(final.monsters[0].hp, 100)
})
