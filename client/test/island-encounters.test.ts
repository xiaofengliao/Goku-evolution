import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, fullHp } from '../src/island/exploration.ts'
import {
  distance,
  earthshaker,
  rhinoDamage,
  driller,
  drillDamage,
  drillRange,
  drillAlertRange,
  strikePeriod,
  rhinoWindup,
  damagePerSecond,
  meleeSeconds,
  lootText,
  profiles,
} from '../src/island/encounters.ts'
import { scatter } from '../src/island/placements.ts'
import { Navigation } from '../src/island/navigation.ts'
import { spawn, orbs } from '../src/island/plan.ts'

const nav = new Navigation()

const displayLayout = {
  orbs,
  wildlife: [5, 6, 2, 9, 4].map((id, i) => ({ ...spawn, x: spawn.x + 1 + i * 0.1, id })),
}
test('patrol routes stay on navigable ground with distinct movement and damage profiles', () => {
  const run = new Expedition(nav, scatter(nav, 42))
  for (const m of run.monsters) {
    let far = 0
    for (let i = 0; i < 60; i++) {
      const from = { x: m.x, z: m.z }
      m.advance(m.home, nav, 0.2)
      assert.ok(nav.clear(from, m))
      far = Math.max(far, distance(m.home, m))
    }
    assert.ok(far > 1 && far <= m.profile.radius + 0.01)
  }
})
test('all three patrolling guards rest for 4.5 seconds at both ends of a longer route but react immediately during a stop', () => {
  const run = new Expedition(nav, scatter(nav, 42))
  for (const m of run.monsters.filter((m) => m.profile.attack)) {
    assert.equal(m.profile.radius, 7.5)
    const leg = m.profile.radius / m.profile.speed
    m.advance(spawn, nav, leg + 0.01)
    assert.ok(Math.abs(distance(m, m.home) - 7.5) < 1e-6)
    const stop = { x: m.x, z: m.z }
    m.advance(spawn, nav, 4.48)
    assert.equal(distance(m, stop), 0)
    assert.equal(m.moving, false)
    m.advance(spawn, nav, 0.02)
    assert.ok(m.moving && distance(m, stop) > 0)
    m.advance(spawn, nav, leg)
    assert.ok(distance(m, m.home) < 1e-6)
    m.advance(spawn, nav, 4.48)
    assert.equal(m.moving, false)
    assert.equal(distance(m, m.home), 0)
    assert.equal(m.strike(m.home, nav, 0.01, false), 0)
    assert.equal(m.activity, 'attack')
    assert.equal(m.strike(m.home, nav, m.profile.attack!.windup - 0.01, false), m.profile.attack!.damage)
  }
})

test('drillers detect and chase in the outer circle, but must close before winding up', () => {
  const run = new Expedition(nav, { orbs, wildlife: [{ ...spawn, id: driller }] })
  const m = run.monsters[0]
  assert.equal(drillAlertRange, 9.375)
  const edge = { x: spawn.x + drillAlertRange, z: spawn.z }
  const outside = { ...edge, x: edge.x + 0.01 }
  run.advance(spawn, 0)
  assert.deepEqual(run.previewSkill({ skill: 'warp', point: outside }).targets, [])
  assert.deepEqual(run.previewSkill({ skill: 'warp', point: edge }).targets, [m])
  run.advance(edge, 1)
  assert.equal(m.activity, 'chase')
  assert.ok(Math.abs(distance(m, spawn) - m.profile.speed) < 1e-6)
  assert.equal(m.attackLeft, 0)
  assert.equal(run.hp, fullHp)
  run.advance(edge, 0.45)
  assert.ok(distance(m, edge) <= drillRange)
  assert.equal(m.activity, 'attack')
  assert.equal(run.hp, fullHp)
  run.advance(edge, rhinoWindup)
  assert.equal(run.hp, fullHp - drillDamage)
  run.advance({ x: m.x + drillAlertRange + 0.1, z: m.z }, 0.1)
  assert.equal(m.activity, 'patrol')
  assert.equal(m.attackLeft, 0)
})

test('a blocked path and blindness prevent a driller from pursuing or hitting the player', () => {
  const run = new Expedition(nav, { orbs, wildlife: [{ ...spawn, id: driller }] })
  const m = run.monsters[0]
  const blocked = Object.create(nav)
  blocked.clear = () => false
  const player = { ...spawn, x: spawn.x + 5 }
  assert.equal(m.strike(player, blocked, 1, false), 0)
  assert.equal(m.activity, 'patrol')
  run.advance(player, 0.1)
  assert.equal(m.activity, 'chase')
  assert.ok(run.cast({ skill: 'flare' }))
  const walked = m.walked
  run.advance(player, 1)
  assert.equal(m.walked, walked)
  assert.equal(m.attackLeft, 0)
  assert.equal(run.hp, fullHp)
})

test('drillers patrol at double speed and strike for triple damage only within attack reach', () => {
  assert.equal(profiles[driller].speed, 2 * profiles[2].speed)
  assert.equal(drillDamage, 3 * rhinoDamage)
  assert.equal(drillRange, 3.75)
  const run = new Expedition(nav, { orbs, wildlife: [{ ...spawn, id: driller }] })
  const m = run.monsters[0]
  const edge = { x: spawn.x + drillRange, z: spawn.z }
  const outside = { ...edge, x: edge.x + 0.1 }
  assert.deepEqual(run.previewSkill({ skill: 'warp', point: outside }).targets, [m])
  assert.deepEqual(run.previewSkill({ skill: 'warp', point: edge }).targets, [m])
  run.advance(outside, 1, 0)
  assert.equal(run.hp, 600)
  run.advance(edge, rhinoWindup)
  assert.equal(run.hp, 498)
  run.advance(edge, strikePeriod)
  assert.equal(run.hp, 396)
  run.advance(outside, strikePeriod, 0)
  assert.equal(m.attackLeft, 0)
  assert.equal(run.hp, 396)
  assert.ok(run.cast({ skill: 'flare' }))
  run.advance(edge, 7.5)
  assert.ok(run.hp > 396 && run.hp < 457)
})

test('melee obeys an explicit lock even if another monster is closer', () => {
  const run = new Expedition(nav, displayLayout)
  const [a, b] = run.monsters
  Object.assign(a, { x: spawn.x + 0.5, z: spawn.z })
  Object.assign(b, { x: spawn.x + 1, z: spawn.z })
  run.advance(spawn, 0)
  assert.equal(run.nearby(), a)
  assert.ok(run.select(b))
  assert.ok(run.engage())
  run.advance(spawn, 1)
  assert.equal(a.hp, a.maxHp)
  assert.ok(Math.abs(b.hp - (b.maxHp - damagePerSecond)) < 1e-7)
  run.advance({ ...spawn, x: spawn.x + 0.15 }, 0.1)
  assert.equal(run.fighting, undefined)
})

function boarEncounter() {
  const run = new Expedition(nav, { orbs, wildlife: [{ ...spawn, id: 6 }] })
  const m = run.monsters.find((m) => m.id === 6)!
  const p = { x: m.x + 1, z: m.z }
  run.advance(p, 0)
  assert.ok(run.select(m))
  return { run, m, p }
}

test('combo range ends at two tiles without shrinking the driller attack radius', () => {
  const run = new Expedition(nav, { orbs, wildlife: [{ ...spawn, id: driller }] })
  const m = run.monsters[0]
  run.advance({ ...spawn, x: spawn.x + 2.01 }, rhinoWindup)
  assert.equal(run.hp, fullHp - drillDamage)
  assert.equal(run.nearby(), undefined)
  assert.ok(run.select(m))
  assert.ok(!run.engage())
  run.advance({ ...spawn, x: spawn.x + 2 }, 0)
  assert.equal(run.nearby(), m)
  assert.ok(run.engage())
})

test('boars face a charging beam and cannot counter a remote hit', () => {
  const { run, m, p } = boarEncounter()
  assert.ok(run.cast({ skill: 'beam', target: m }))
  run.advance(p, 0.79)
  assert.equal(m.activity, 'counter')
  assert.equal(m.walked, 0)
  run.advance(p, 0.05)
  assert.equal(m.hp, 0)
  assert.equal(m.recoil, undefined)
})

test('earthshaker stops to wind up, slams every 1.6 seconds and resets after a dodge', () => {
  const run = new Expedition(nav, { orbs, wildlife: [{ ...spawn, id: earthshaker }] })
  const m = run.monsters[0]
  const outside = { ...spawn, x: spawn.x + 6.01 }
  assert.equal(m.strike(outside, nav, 1, false), 0)
  assert.equal(m.strike(spawn, nav, 0.89, false), 0)
  assert.equal(m.strike(outside, nav, 0.1, false), 0)
  assert.equal(m.strike(spawn, nav, 0.89, false), 0)
  assert.equal(m.strike(spawn, nav, 0.01, false), 48)
  assert.ok(Math.abs(m.impactAge) < 1e-8)
  assert.equal(m.strike(spawn, nav, 1.59, false), 0)
  assert.equal(m.strike(spawn, nav, 0.01, false), 48)
})

test('one part per small kill, no duplicate drops, same species returns by 20 seconds', () => {
  for (const [i, id] of [5, 6, 1, 3, 7].entries()) {
    const run = new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id }] })
    const m = run.monsters[0]
    m.hp = 10
    assert.ok(run.engage())
    run.advance(spawn, 1.01)
    assert.equal(m.hp, 0)
    assert.equal(run.gear.spares[i], 1)
    assert.equal(run.gear.load, 6)
    run.advance(spawn, 19.98)
    assert.equal(run.monsters[0], m)
    run.advance(spawn, 0.02)
    const replacement = run.monsters[0]
    assert.notEqual(replacement, m)
    assert.equal(replacement.id, id)
    assert.equal(replacement.hp, profiles[id].hp)
    assert.equal(run.defeated, 1)
    assert.equal(run.gear.load, 6)
  }
})
test('all five small species have the same health and only retaliate for two damage', () => {
  for (const [part, id] of [5, 6, 1, 3, 7].entries()) {
    const run = new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id }] })
    const m = run.monsters[0]
    assert.equal(m.hp, 20)
    assert.equal(m.strike(spawn, nav, 2, false), 0)
    assert.ok(run.engage())
    run.advance(spawn, 2.4)
    assert.equal(run.hp, fullHp - 2)
    assert.equal(m.hp, 0)
    assert.deepEqual(run.lastDefeat, { id, part, stored: true })
    assert.equal(lootText(id)[0], 'ABCDE'[part])
  }
})

test('big guards give no parts or exchange offers, but still count as defeats and respawn', () => {
  for (const id of [2, driller, earthshaker]) {
    for (const beam of [false, true]) {
      const run = new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id }] })
      const m = run.monsters[0]
      m.hp = 10
      if (beam) {
        for (let i = 0; i < 5; i++) run.gear.take(i)
        run.gear.take(3)
        assert.ok(run.cast({ skill: 'beam', target: m }))
      } else assert.ok(run.engage())
      const before = JSON.stringify(run.gear)
      run.advance(spawn, 1.01)
      assert.equal(run.defeated, 1)
      assert.equal(m.hp, 0)
      assert.equal(lootText(id), '无掉落')
      assert.deepEqual(run.lastDefeat, { id, stored: false })
      assert.equal(JSON.stringify(run.gear), before)
      run.advance(spawn, 20)
      assert.notEqual(run.monsters[0], m)
      assert.equal(run.monsters[0].id, id)
      assert.equal(run.monsters[0].hp, profiles[id].hp)
    }
  }
})
test('boar counter delays punches unless blinded', () => {
  for (const blind of [false, true]) {
    const { run, m, p } = boarEncounter()
    if (blind) assert.ok(run.cast({ skill: 'flare' }))
    const duration = meleeSeconds(m.id, m.hp, m.blind)
    assert.ok(run.engage())
    run.advance(p, duration - 0.15)
    assert.ok(m.hp > 0)
    run.advance(p, 0.16)
    assert.equal(m.hp, 0)
    assert.equal(run.gear.spares[1], 1)
  }
})
test('a lethal hit interrupts a dig, reburies one prize, then revives on the same spot', () => {
  const run = new Expedition(nav, { start: spawn, orbs: [spawn, orbs[1]], wildlife: [{ ...orbs[0], id: 2 }] })
  run.dig()
  run.advance(spawn, 10)
  assert.equal(run.collected, 1)
  run.hp = 1
  assert.ok(run.dig())
  run.advance(orbs[0], 0.01, 0)
  assert.ok(!run.digging)
  run.advance(orbs[0], 0.45, 0)
  assert.equal(run.hp, 0)
  assert.equal(run.lost, 0)
  assert.equal(run.collected, 0)
  assert.equal(run.balls[0].state, 'buried')
  assert.ok(distance(run.balls[0], orbs[0]) > 50)
  assert.ok(!run.dig())
  run.advance(spawn, 5, 0)
  assert.ok(distance(run.position, orbs[0]) < 0.01)
  assert.equal(run.hp, fullHp)
})
test('taking damage during an excavation cancels it and leaves the dig cooldown running', () => {
  const run = new Expedition(nav, { orbs: [spawn], wildlife: [{ ...spawn, id: 2 }] })
  run.dig()
  run.advance(spawn, 0.5)
  assert.equal(run.lastHit?.interrupted, true)
  run.advance(spawn, 1.5)
  assert.equal(run.collected, 0)
  assert.equal(run.digging, undefined)
  assert.equal(run.digReady, 10)
})
