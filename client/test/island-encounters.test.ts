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
  guardRange,
  chaseRadius,
  slam,
  alertOpacity,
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
    if (m.profile.radius) assert.ok(far > 1 && far <= m.profile.radius + 0.01)
    else assert.equal(far, 0)
  }
})
test('patrolling rhinos rest for 4.5 seconds at both ends of a longer route but react immediately during a stop', () => {
  const run = new Expedition(nav, scatter(nav, 42))
  for (const m of run.monsters.filter((m) => m.id === 2)) {
    assert.equal(m.profile.radius, 20)
    const leg = m.profile.radius / m.profile.speed
    m.advance(spawn, nav, leg + 0.01)
    assert.ok(Math.abs(distance(m, m.home) - 20) < 1e-6)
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

const east = (x: number) => ({ ...spawn, x: spawn.x + x })
const guardRun = (id: number) => new Expedition(nav, { orbs: [spawn], wildlife: [{ ...spawn, id }] })

test('the three red warning circles use one pulsing twelve-tile trigger and twenty-tile chase limit', () => {
  assert.equal(guardRange, 12)
  assert.equal(chaseRadius, 20)
  assert.ok(alertOpacity(0) > alertOpacity(1))
  assert.equal(alertOpacity(0), alertOpacity(2))
  for (const id of [2, earthshaker, driller]) {
    const run = guardRun(id)
    const m = run.monsters[0]
    assert.equal(m.maxHp, 100)
    assert.equal(m.profile.alert, 12)
    assert.equal(m.profile.attack!.range, id === driller ? 4 : 10)
    assert.deepEqual(run.previewSkill({ skill: 'warp', point: east(12.01) }).targets, [])
    assert.deepEqual(run.previewSkill({ skill: 'warp', point: east(12) }).targets, [m])
    run.advance(east(12.01), 0)
    assert.equal(m.activity, id === 2 ? 'patrol' : 'guard')
    run.advance(east(12), 0)
    assert.equal(m.activity, 'chase')
    assert.equal(m.attackLeft, 0)
    run.advance(east(12), 0.5)
    assert.equal(m.activity, 'chase')
    assert.ok(distance(m, m.home) > 0)
    run.advance(east(20), 0.1)
    assert.equal(m.activity, 'chase')
    run.advance(east(20.1), 0.05)
    assert.equal(m.activity, 'return')
    run.advance(east(35), 3)
    assert.equal(distance(m, m.home), 0)
    assert.equal(m.activity, id === 2 ? 'patrol' : 'guard')
  }
})

test('rhino shoots from ten tiles once per second without walking closer', () => {
  const run = guardRun(2)
  assert.equal(rhinoDamage, 30)
  assert.equal(strikePeriod, 1)
  run.advance(east(10), rhinoWindup - 0.01)
  assert.equal(run.hp, fullHp)
  run.advance(east(10), 0.01)
  assert.equal(run.hp, 570)
  run.advance(east(10), 0.99)
  assert.equal(run.hp, 570)
  run.advance(east(10), 0.01)
  assert.equal(run.hp, 540)
  assert.equal(run.monsters[0].walked, 0)
})

test('sentries stand still until alerted. The driller closes at 6.3 tiles/s then drills once per two seconds', () => {
  const run = guardRun(driller)
  const m = run.monsters[0]
  assert.equal(m.profile.speed, 6.3)
  assert.equal(drillRange, 4)
  assert.equal(drillDamage, 150)
  run.advance(east(12.01), 12)
  assert.equal(m.walked, 0)
  run.advance(east(10), 0.9)
  assert.ok(Math.abs(m.walked - 6.3 * 0.9) < 1e-6)
  assert.equal(m.activity, 'chase')
  assert.equal(run.hp, 600)
  run.advance(east(10), 0.2)
  assert.equal(m.activity, 'attack')
  assert.ok(distance(m, east(10)) <= 4)
  run.advance(east(10), 0.35)
  assert.equal(run.hp, 450)
  run.advance(east(10), 1.99)
  assert.equal(run.hp, 450)
  run.advance(east(10), 0.01)
  assert.equal(run.hp, 300)
  run.advance(east(11), 1, 0)
  assert.equal(m.activity, 'chase')
  assert.equal(m.attackLeft, 0)
  assert.ok(run.cast({ skill: 'flare' }))
  const walked = m.walked
  run.advance(east(11), 1)
  assert.equal(m.walked, walked)
  assert.equal(run.hp, 300)
})

test('a driller routes around cover, respects the leash and returns home on walkable ground', () => {
  const run = new Expedition(nav, scatter(nav, 11))
  const m = run.monsters.find(
    (m) =>
      m.id === driller &&
      nav.reachable(m.x + 9, m.z) &&
      !nav.clear(m, { x: m.x + 9, z: m.z }) &&
      nav.route(m, { x: m.x + 9, z: m.z }).every((p) => distance(p, m.home) < 15),
  )!
  assert.ok(m)
  const target = { x: m.x + 9, z: m.z }
  for (let i = 0; i < 100; i++) {
    const from = { x: m.x, z: m.z }
    m.strike(target, nav, 0.05, false)
    m.advance(target, nav, 0.05)
    assert.ok(nav.clear(from, m))
    assert.ok(distance(m, m.home) <= chaseRadius)
    if (m.activity === 'attack') break
  }
  assert.equal(m.activity, 'attack')
  const far = { x: m.home.x + 30, z: m.home.z }
  for (let i = 0; i < 100; i++) {
    const from = { x: m.x, z: m.z }
    m.strike(far, nav, 0.05, false)
    m.advance(far, nav, 0.05)
    assert.ok(nav.clear(from, m))
  }
  assert.equal(m.activity, 'guard')
  assert.equal(distance(m, m.home), 0)
})

test('stepping out of reach and back in cannot shorten the drill cooldown', () => {
  const run = guardRun(driller)
  run.advance(east(4), 0.45)
  assert.equal(run.hp, 450)
  run.advance(east(4.01), 0.25, 0)
  assert.equal(run.monsters[0].activity, 'chase')
  run.advance(east(2), 1.74)
  assert.equal(run.hp, 450)
  run.advance(east(2), 0.01)
  assert.equal(run.hp, 300)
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
  run.advance(p, 1.19)
  assert.equal(m.activity, 'counter')
  assert.equal(m.walked, 0)
  run.advance(p, 0.05)
  assert.equal(m.hp, 0)
  assert.equal(m.recoil, undefined)
})

test('earthshaker winds up for 1.5 seconds then stuns for one second, with two seconds between slams', () => {
  const run = guardRun(earthshaker)
  const m = run.monsters[0]
  run.advance(east(12.01), 5)
  assert.equal(m.walked, 0)
  run.advance(east(10), 1.49)
  assert.equal(run.hp, 600)
  run.advance(east(10), 0.01)
  assert.equal(run.hp, 520)
  assert.equal(run.stunLeft, slam.stun)
  assert.ok(!run.dig() && !run.canSense && !run.engage(m))
  for (const skill of ['cloud', 'warp', 'flare', 'beam'] as const)
    assert.ok(!run.cast({ skill, point: east(5), target: m }))
  run.advance(east(11), 0.99)
  assert.equal(run.position.x, east(10).x)
  assert.equal(run.stunned, true)
  run.advance(east(10), 0.01)
  assert.equal(run.stunned, false)
  assert.ok(run.canSense)
  run.advance(east(10), 0.99)
  assert.equal(run.hp, 520)
  run.advance(east(10), 0.01)
  assert.equal(run.hp, 440)
  assert.equal(run.stunned, true)
})
test('a dodge interrupts the stomp and a stun cancels digging, melee, a pending beam or takeoff', () => {
  const dodge = guardRun(earthshaker)
  dodge.advance(spawn, 1.49)
  dodge.advance(east(11), 0.1)
  assert.equal(dodge.hp, 600)
  assert.equal(dodge.monsters[0].activity, 'chase')
  for (const action of ['cloud', 'beam', 'melee', 'dig']) {
    const run = guardRun(earthshaker)
    const m = run.monsters[0]
    run.advance(spawn, 0.8)
    if (action === 'cloud') assert.ok(run.cast({ skill: 'cloud', point: orbs[0] }))
    if (action === 'beam') assert.ok(run.cast({ skill: 'beam', target: m }))
    if (action === 'melee') assert.ok(run.engage(m))
    if (action === 'dig') assert.ok(run.dig())
    run.advance(spawn, 0.8)
    assert.ok(run.stunned && !run.channeling && !run.digging && !run.fighting)
    assert.ok(!run.engage(m))
    assert.equal(run.lastCast, undefined)
    if (action === 'beam') assert.equal(m.hp, m.maxHp)
    assert.equal(run.collected, 0)
  }
})

test('all five species patch their own missing part on defeat and respawn after 20 seconds', () => {
  for (const [i, id] of [5, 6, 1, 3, 7].entries()) {
    const run = new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id }] })
    const m = run.monsters[0]
    const rolls = [0, (i + 0.5) / 5]
    assert.deepEqual(run.gear.use(() => rolls.shift()!), [i])
    assert.ok(!run.canSense)
    m.hp = 10
    assert.ok(run.engage())
    run.advance(spawn, 1.01)
    assert.equal(m.hp, 0)
    assert.deepEqual(run.lastDefeat, { id, repairedPart: i })
    assert.ok(run.canSense)
    assert.equal(run.gear.repaired, 1)
    run.advance(spawn, 19.98)
    assert.equal(run.monsters[0], m)
    run.advance(spawn, 0.02)
    const replacement = run.monsters[0]
    assert.notEqual(replacement, m)
    assert.equal(replacement.id, id)
    assert.equal(replacement.hp, profiles[id].hp)
    assert.equal(run.defeated, 1)
    assert.equal(run.gear.repaired, 1)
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
    assert.deepEqual(run.lastDefeat, { id })
    assert.equal(run.gear.repaired, 0)
    assert.equal(lootText(id)[0], 'ABCDE'[part])
  }
})

test('big guards cannot fix a broken device, but still count as defeats and respawn', () => {
  for (const id of [2, driller, earthshaker]) {
    for (const beam of [false, true]) {
      const run = new Expedition(nav, { orbs: [], wildlife: [{ ...spawn, id }] })
      const m = run.monsters[0]
      m.hp = 10
      assert.ok(run.sense())
      if (beam) {
        m.dazzle(2)
        assert.ok(run.cast({ skill: 'beam', target: m }))
      } else assert.ok(run.engage())
      run.advance(spawn, beam ? 1.2 : 1.01)
      assert.equal(run.defeated, 1)
      assert.equal(m.hp, 0)
      assert.equal(lootText(id), '无掉落')
      assert.deepEqual(run.lastDefeat, { id })
      assert.equal(run.gear.repaired, 0)
      assert.ok(!run.canSense)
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
    assert.equal(run.gear.repaired, 0)
  }
})
test('a lethal hit interrupts a dig, reburies one prize, then revives on the same spot', () => {
  const run = new Expedition(nav, { start: spawn, orbs: [spawn, orbs[1]], wildlife: [{ ...orbs[0], id: 2 }] })
  run.dig()
  run.advance(spawn, 10)
  assert.equal(run.collected, 1)
  run.hp = 1
  assert.ok(run.dig())
  // The sentry now patrols 20 tiles from home. Approach its actual position.
  const { x, z } = run.monsters[0]
  const death = { x, z }
  run.advance(death, 0.01, 0)
  assert.ok(!run.digging)
  run.advance(death, 0.45, 0)
  assert.equal(run.hp, 0)
  assert.equal(run.lost, 0)
  assert.equal(run.collected, 0)
  assert.equal(run.balls[0].state, 'buried')
  assert.ok(distance(run.balls[0], death) > 50)
  assert.ok(!run.dig())
  run.advance(spawn, 5, 0)
  assert.ok(distance(run.position, death) < 0.01)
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
