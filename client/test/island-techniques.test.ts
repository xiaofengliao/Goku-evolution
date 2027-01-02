import assert from 'node:assert/strict'
import test from 'node:test'
import { displayLayout } from '../src/island/plan.ts'
import { Expedition, cost, duration, fullHp } from '../src/island/exploration.ts'
import { distance, rhinoDamage } from '../src/island/encounters.ts'
import { Navigation } from '../src/island/navigation.ts'
import { bridges, onBridge, spawn } from '../src/island/map.ts'
import {
  beamDamage,
  beamDuration,
  blindDuration,
  charge,
  maxKi,
  techniques,
} from '../src/island/techniques.ts'

const nav = new Navigation()
const bridge = (along: number) => onBridge(bridges[1], along)

test('preview and invalid casts cannot spend energy, reveal terrain, cancel an encounter or pass time', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[4]
  run.advance(bridge(3), 0.1)
  assert.ok(run.engage())
  const fog = run.fog.slice()
  assert.equal(run.previewSkill({ skill: 'beam', target: m }).error, undefined)
  assert.equal(run.previewSkill({ skill: 'flare' }).targets[0], m)
  assert.equal(run.previewSkill({ skill: 'warp', point: bridge(-5) }).error, undefined)
  for (const point of [bridge(0), bridge(3), bridge(-22), onBridge(bridges[1], 0, 2), { x: NaN, z: 0 }]) {
    assert.ok(!run.cast({ skill: 'warp', point }))
  }
  assert.ok(!run.cast({ skill: 'warp' }))
  assert.ok(!run.cast({ skill: 'beam' }))
  assert.equal(run.fighting, m)
  assert.equal(run.elapsed, 0.1)
  assert.equal(run.ki, maxKi)
  assert.equal(run.lastCast, undefined)
  assert.deepEqual(run.fog, fog)
  assert.equal(m.hp, m.maxHp)
})
test('warping out of a rhino windup avoids the hit without adding walking distance or refunding ki', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[4]
  run.advance(bridge(4), 0.1)
  const walked = run.distance
  assert.equal(m.activity, 'attack')
  assert.ok(run.cast({ skill: 'warp', point: bridge(-7) }))
  assert.equal(m.attackLeft, 0)
  assert.equal(run.distance, walked)
  assert.deepEqual(run.position, bridge(-7))
  assert.equal(run.ki, maxKi - techniques.warp.cost)
  assert.equal(run.uses.warp, 1)
  assert.equal(techniques.warp.cost, 30)
  assert.equal(techniques.flare.cost, 60)
  assert.equal(run.previewSkill({ skill: 'warp', point: bridge(6) }).error, undefined)
  assert.equal(run.previewSkill({ skill: 'beam', target: m }).error, undefined)
  assert.equal(run.uses.warp, 1)
  assert.ok(run.cast({ skill: 'flare' }))
  assert.equal(run.ki, 10)
  run.advance(run.position, 1)
  assert.equal(run.hp, fullHp)
})
test('a warp onto an orb cancels the previous approach and does not start a pickup', () => {
  const run = new Expedition(nav, { orbs: [{ ...spawn, x: spawn.x + 4 }], wildlife: [] })
  const [star] = run.balls
  assert.ok(run.requestPickup(star))
  assert.ok(run.cast({ skill: 'warp', point: star }))
  run.advance(star, 4)
  assert.equal(run.pickupTarget, undefined)
  assert.equal(run.collected, 0)
})

test('warping close wakes a carrier but cannot take the prize from its bag', () => {
  const run = new Expedition(nav, { orbs: [spawn], wildlife: [{ ...spawn, id: 0 }] })
  const m = run.monsters[0]
  run.advance({ ...spawn, x: spawn.x + 16 }, 0)
  assert.equal(m.activity, 'sleep')
  const aim = { skill: 'warp', point: { ...spawn, x: spawn.x + 2 } } as const
  assert.ok(run.previewSkill(aim).targets.includes(m))
  assert.ok(run.cast(aim))
  assert.equal(m.activity, 'flee')
  assert.ok(!run.requestPickup(run.balls[0]))
  assert.equal(run.pickup, undefined)
})
test('only stationary game time restores ki at 1/s, including partial seconds across stops', () => {
  const run = new Expedition(nav, displayLayout)
  run.ki = 50
  for (let i = 0; i < 60; i++) run.advance(spawn, 1 / 60)
  assert.equal(run.ki, 51)
  run.advance(spawn, 0.25)
  run.advance({ ...spawn, x: spawn.x + 2 }, 2, 0.09)
  run.advance(spawn, 2, 0.09)
  assert.equal(run.ki, 51)
  run.advance(spawn, 0.75)
  assert.equal(run.ki, 52)
  run.advance(run.position, 0)
  assert.equal(run.ki, 52)
  run.advance(run.position, 60.9)
  assert.equal(run.ki, maxKi)
  run.ki -= 1
  run.advance(run.position, 0.15)
  assert.equal(run.ki, maxKi - 1)
})
test('beam costs exactly 60 ki and a ranged kill returns the same drops as melee', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters.find((m) => m.id === 8)!
  assert.ok(run.sense())
  run.advance(m.home, 0)
  run.ki = 59
  assert.ok(!run.cast({ skill: 'beam', target: m }))
  assert.equal(run.ki, 59)
  run.ki = 60
  assert.ok(run.cast({ skill: 'beam', target: m }))
  assert.equal(run.ki, 0)
  run.advance(m.home, charge)
  assert.equal(run.ki, 20)
  assert.equal(run.water, 0)
  run.advance(m.home, 1)
  assert.equal(run.ki, 21)
  assert.equal(run.water, 0)
})
test('beam targets must be live and belong to this run, never a remote sensing record', () => {
  const run = new Expedition(nav, displayLayout),
    other = new Expedition(nav, displayLayout)
  const m = run.monsters[0]
  const p = { x: m.x + 32, z: m.z }
  run.advance(p, 1)
  run.sense()
  assert.equal(m.seen?.live, false)
  assert.ok(!run.cast({ skill: 'beam', target: m }))
  other.advance(m.home, 0.1)
  assert.ok(!run.cast({ skill: 'beam', target: other.monsters[0] }))
  assert.ok(!run.cast({ skill: 'flare' }))
  assert.equal(run.ki, maxKi)
})
test('charging wakes the target, commits movement and releases damage exactly once across frame boundaries', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0]
  const p = { x: m.x, z: m.z + 16 }
  run.advance(p, 0.1)
  assert.equal(m.activity, 'sleep')
  assert.ok(run.cast({ skill: 'beam', target: m }))
  assert.equal(m.activity, 'flee')
  assert.equal(m.maxHp, 5 * beamDamage)
  assert.ok(run.channeling)
  assert.ok(!run.cast({ skill: 'flare' }))
  assert.ok(!run.engage())
  run.advance(spawn, charge - 0.01)
  assert.equal(m.hp, m.maxHp)
  assert.deepEqual(run.position, p)
  assert.ok(m.walked > 0)
  run.advance(p, 0.02)
  assert.equal(m.hp, m.maxHp - beamDamage)
  assert.equal(run.defeated, 0)
  assert.equal(run.earned, 0)
  assert.ok(run.channeling)
  run.advance(p, beamDuration + 1)
  assert.ok(!run.channeling)
  assert.equal(m.hp, m.maxHp - beamDamage)
  assert.ok(!run.cast({ skill: 'beam', target: m }))
  assert.equal(run.water, cost)
  assert.equal(run.ki, maxKi - techniques.beam.cost + 3)
})
test('a remote finishing blow drops a stolen orb, pickup and water are not duplicated', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  assert.ok(run.sense())
  run.advance(m.home, 0.1)
  m.damage(run.position, m.hp - beamDamage)
  assert.equal(b.state, 'carried')
  assert.ok(run.cast({ skill: 'beam', target: m }))
  run.advance(m.home, 3)
  assert.equal(b.state, 'ground')
  assert.equal(b.seen?.state, 'ground')
  assert.equal(run.collected, 0)
  assert.equal(run.earned, m.profile.water)
  assert.ok(run.requestPickup(b))
  run.advance(b, 2)
  assert.equal(run.collected, 1)
  assert.equal(run.earned, m.profile.water)
})
test('a full-health carrier survives a beam and still holds its orb until defeated', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  assert.ok(run.sense())
  run.advance(m.home, 0.1)
  assert.equal(m.activity, 'flee')
  assert.ok(run.cast({ skill: 'beam', target: m }))
  run.advance(m.home, 2)
  assert.equal(m.hp, m.maxHp - beamDamage)
  assert.equal(b.state, 'carried')
  assert.equal(run.earned, 0)
  run.advance({ x: b.x + 0.2, z: b.z }, 0.01)
  assert.ok(run.engage())
  run.advance(run.position, 24)
  assert.equal(b.state, 'ground')
  assert.equal(run.earned, m.profile.water)
})
test('solar flare interrupts the rhino windup and suppresses attacks for its full duration', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[4],
    p = bridge(4)
  run.advance(p, 0.4)
  assert.equal(m.activity, 'attack')
  assert.ok(run.cast({ skill: 'flare' }))
  assert.equal(blindDuration, 7.5)
  assert.equal(m.attackLeft, 0)
  run.advance(p, blindDuration)
  assert.equal(run.hp, fullHp)
  run.advance(p, 1)
  assert.equal(run.hp, fullHp - rhinoDamage)
  assert.equal(m.hp, m.maxHp)
  assert.equal(run.water, cost)
})
test('solar flare arrests a fleeing carrier for its full duration without waking other sleepers', () => {
  const run = new Expedition(nav, displayLayout)
  const [m, sleeper] = run.monsters
  sleeper.hideWith(sleeper.carrying!, { x: m.x + 14, z: m.z })
  run.advance(m.home, 0.4)
  assert.equal(m.activity, 'flee')
  assert.ok(run.cast({ skill: 'flare' }))
  const paused = { x: m.x, z: m.z }
  run.advance(m.home, blindDuration, 0.09)
  assert.ok(distance(m, paused) < 1e-6)
  assert.equal(sleeper.activity, 'sleep')
  assert.equal(sleeper.blind, 0)
  assert.ok(!run.requestPickup(m.carrying!))
  run.advance(m.home, 0.2)
  assert.ok(distance(m, paused) > 0.8)
  assert.equal(distance(m, m.carrying!), 0)
})
test('an attack cannot settle after timeout and new hunts reset all skill state', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[4]
  run.advance(spawn, duration - 0.5)
  run.advance(bridge(4), 0)
  assert.ok(run.cast({ skill: 'beam', target: m }))
  run.advance(bridge(4), 1)
  assert.equal(run.outcome, 'timeout')
  assert.equal(m.hp, m.maxHp)
  assert.ok(!run.cast({ skill: 'flare' }))
  const fresh = new Expedition(nav, displayLayout)
  assert.equal(fresh.ki, maxKi)
  assert.equal(fresh.lastCast, undefined)
  assert.equal(fresh.monsters[4].blind, 0)
  assert.deepEqual(fresh.uses, { warp: 0, beam: 0, flare: 0 })
})

test('a visible monster on the other side of a mountain cannot be shot or woken through it', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0]
  m.hideWith(m.carrying!, displayLayout.wildlife[0])
  const p = { x: m.x + 17, z: m.z - 12 }
  assert.ok(nav.valid(p.x, p.z))
  run.advance(p, 0.1)
  assert.equal(m.seen?.live, true)
  assert.ok(distance(m, p) < techniques.beam.range)
  assert.match(run.previewSkill({ skill: 'beam', target: m }).error!, /山脊/)
  assert.ok(!run.cast({ skill: 'beam', target: m }))
  assert.equal(m.activity, 'sleep')
  assert.equal(run.ki, maxKi)
})
