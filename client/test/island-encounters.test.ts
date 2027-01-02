import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, cost, screen, duration, fullHp } from '../src/island/exploration.ts'
import {
  distance,
  lootText,
  toadWindup,
  rhinoDamage,
  driller,
  drillDamage,
  drillRange,
  drillAlertRange,
  rhinoRange,
  strikePeriod,
  rhinoWindup,
  damagePerSecond,
  meleeSeconds,
  alertOpacity,
  shownHp,
  profiles,
} from '../src/island/encounters.ts'
import { Navigation } from '../src/island/navigation.ts'
import { Pace } from '../src/island/pace.ts'
import { spawn, wildlife, orbs, displayLayout } from '../src/island/plan.ts'

const nav = new Navigation()

test('all rhinos and small monsters are active off camera from the start', () => {
  const run = new Expedition(nav, displayLayout)
  run.advance(spawn, 1)
  for (const m of run.monsters) {
    if (m.id === 0) {
      assert.equal(m.activity, 'sleep')
      continue
    }
    assert.equal(m.profile.alert, 0)
    assert.equal(m.alerts(m.home), false)
    assert.equal(m.activity, 'patrol')
    assert.ok(m.walked > 0)
  }
})
test('only toads can wake, sensing cannot wake them and leaving the alert alone does not put them back to sleep', () => {
  assert.equal(profiles[0].alert, 0.36)
  assert.equal(profiles[0].speed, 6.3)
  for (const [i, home] of wildlife.entries()) {
    if (home.id !== 0) continue
    const run = new Expedition(nav, displayLayout)
    const m = run.monsters[i]
    const edge = (r: number) => ({ x: m.home.x + screen.x * r, z: m.home.z })
    run.advance(edge(1.5), 0.1)
    run.sense()
    assert.equal(m.seen?.activity, 'sleep')
    assert.equal(m.seen?.live, false)
    run.advance(edge(m.profile.alert + 0.01), 1)
    assert.equal(m.seen?.live, true)
    assert.equal(m.activity, 'sleep')
    run.advance(edge(m.profile.alert - 0.01), 0.01)
    assert.notEqual(m.activity, 'sleep')
    run.advance(edge(4), 25)
    assert.notEqual(m.activity, 'sleep')
    assert.equal(m.seen?.live, false)
  }
})
test('patrol routes stay on navigable ground with bounded, distinct small monster patrols', () => {
  const run = new Expedition(nav, displayLayout)
  const small = new Set<number>()
  for (const m of run.monsters) {
    if (m.id === 0) continue
    let far = 0
    for (let step = 0; step < 720; step++) {
      const from = { x: m.x, z: m.z }
      m.advance(m.home, nav, 1 / 30)
      assert.ok(nav.clear(from, m))
      far = Math.max(far, distance(m.home, m))
    }
    assert.ok(m.walked > 1)
    if (m.id >= 5) {
      small.add(m.id)
      assert.ok(Math.abs(m.profile.radius - far) < 1e-5)
    }
  }
  for (const property of ['hp', 'radius'] as const)
    assert.equal(new Set([...small].map((id) => profiles[id][property])).size, 4)
})
test('each sleeping carrier flees on open terrain with its own prize and stays on navigable ground', () => {
  const run = new Expedition(nav, displayLayout)
  for (const m of run.monsters.filter((m) => m.id === 0)) {
    const b = m.carrying!
    assert.equal(b.state, 'carried')
    assert.equal(m.hp, 60)
    assert.equal(distance(m, b), 0)
    const player = { x: m.x + 2, z: m.z }
    m.advance(player, nav, 2.1)
    assert.equal(m.activity, 'flee')
    assert.ok(distance(m, player) > 2)
    assert.ok(Math.abs(m.walked - 0.63) < 1e-6)
    for (let tick = 0; tick < 600; tick++) {
      const prev = { x: m.x, z: m.z }
      m.advance(player, nav, 1 / 30)
      assert.ok(nav.clear(prev, m))
      assert.equal(distance(m, b), 0)
    }
    assert.ok(m.walked > 70)
  }
})
test('carriers stop and sleep at the screen edge, keeping the prize, injury and sightings through repeated pursuits', () => {
  let visible = false
  const run = new Expedition(nav, displayLayout, () => visible)
  const m = run.monsters[0],
    b = m.carrying!
  const initial = { ...m.home }
  run.advance(initial, 0.1)
  assert.equal(m.activity, 'sleep')
  assert.equal(run.checkEscapes(), false)
  run.clues.push({ star: run.balls.indexOf(b), kind: 'terrain', text: '地形', anchor: initial })
  m.damage(initial, 20)
  assert.equal(toadWindup, 2)
  for (let i = 0; i < 3; i++) {
    const start = { ...m.home }
    visible = true
    run.advance(start, 1.99)
    assert.equal(m.activity, 'windup')
    assert.equal(distance(start, m), 0)
    assert.ok(Math.abs(m.windupLeft - 0.01) < 1e-6)
    run.advance(start, 0.11)
    assert.equal(m.activity, 'flee')
    assert.ok(Math.abs(distance(start, m) - 0.63) < 1e-6)
    assert.equal(run.checkEscapes(), false)
    assert.ok(run.select(m))
    run.pursuing = m
    assert.ok(!run.requestPickup(b))
    const stop = { x: m.x, z: m.z }
    visible = false
    assert.ok(run.checkEscapes())
    assert.equal(run.pursuing, undefined)
    assert.equal(run.selected, undefined)
    assert.equal(run.clues.length, 1)
    assert.equal(m.hp, 40)
    assert.equal(m.carrying, b)
    assert.equal(b.seen?.state, 'carried')
    assert.equal(m.seen?.activity, 'sleep')
    assert.equal(distance(m.home, stop), 0)
    run.advance(start, 4)
    assert.equal(m.activity, 'sleep')
    assert.equal(distance(m, stop), 0)
    assert.equal(distance(b, stop), 0)
    assert.equal(run.checkEscapes(), false)
    run.advance(spawn, 0.1)
    assert.equal(b.seen?.live, false)
    assert.equal(distance(b.seen!, stop), 0)
    assert.equal(distance(m.seen!, stop), 0)
  }
})

test('windup uses game time even during melee and slow frames, and only the remaining time moves the toad', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0]
  run.advance(m.home, 0)
  assert.ok(run.engage(m))
  run.advance(m.home, 1.75)
  assert.equal(m.activity, 'windup')
  assert.ok(Math.abs(m.windupLeft - 0.25) < 1e-6)
  run.advance({ ...m.home, x: m.x + 1 }, 0.5, 0.1)
  assert.equal(m.activity, 'flee')
  assert.ok(Math.abs(m.walked - 0.05 * m.profile.speed) < 1e-6)
})

test('the three large species never award bottles, energy or informant clues', () => {
  for (const [id, hp] of [
    [0, 60],
    [2, 320],
    [driller, 80],
  ]) {
    const run = new Expedition(nav, { orbs: [spawn], wildlife: [{ ...spawn, id }] })
    const m = run.monsters[0]
    assert.equal(m.hp, hp)
    assert.equal(m.profile.water, 0)
    assert.equal(m.profile.ki, 0)
    assert.equal(lootText(id), id === 0 ? '掉落龙珠' : '无掉落')
    run.sense()
    run.ki = 30
    run.advance(spawn, 0)
    m.damage(spawn, hp - 1)
    assert.ok(run.engage(m))
    run.advance(spawn, 0.2)
    assert.equal(run.defeated, 1)
    assert.equal(run.earned, 0)
    assert.equal(run.water, 0)
    assert.equal(run.ki, 30)
    assert.equal(run.offer, false)
    assert.equal(run.balls[0].state, 'ground')
  }
})
test('leaving view mid-windup puts the carrier to sleep and releases the targeting lock', () => {
  let visible = true
  const run = new Expedition(nav, displayLayout, () => visible)
  const m = run.monsters[0]
  run.advance(m.home, 0)
  assert.ok(run.cast({ skill: 'beam', target: m }))
  run.advance(m.home, 0.1)
  visible = false
  assert.ok(run.checkEscapes())
  run.advance(run.position, 2)
  assert.equal(m.hp, m.maxHp)
  assert.equal(m.activity, 'sleep')
  assert.equal(run.lastCast?.target, undefined)
  assert.equal(run.channeling, false)
})
test('resuming melee drops the star only once, and recovery still requires proximity', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  assert.ok(!run.engage())
  assert.ok(run.sense())
  run.advance(m.home, 0)
  assert.equal(m.carrying, b)
  const p = { x: b.x + 0.5, z: b.z }
  run.advance(p, 0.1)
  assert.ok(run.engage())
  run.advance(p, 1)
  assert.equal(shownHp(m.hp), m.maxHp - damagePerSecond)
  run.advance({ ...p, x: p.x + 0.1 }, 0.1)
  assert.equal(run.fighting, undefined)
  assert.equal(run.earned, 0)
  assert.ok(run.engage())
  run.advance(run.position, 5)
  assert.equal(run.water, m.profile.water)
  assert.equal(m.seen, undefined)
  assert.equal(b.state, 'ground')
  assert.equal(run.collected, 0)
  assert.ok(!run.engage())
  run.advance(b, 3)
  assert.equal(run.collected, 0)
  assert.ok(run.requestPickup(b))
  run.advance(b, 20)
  assert.equal(run.collected, 1)
  assert.equal(run.defeated, 1)
  assert.equal(run.earned, m.profile.water)
  assert.equal(run.sense(), undefined)
  assert.equal(run.water, m.profile.water)
})
test('rhinos do not block movement, interrupt collection and knock the player out after eighteen hits', () => {
  const run = new Expedition(nav, { orbs: [spawn, orbs[1]], wildlife: [{ ...spawn, id: 2 }] })
  const m = run.monsters[0]
  assert.equal(rhinoWindup, 0.45)
  assert.equal(strikePeriod, 0.8)
  assert.ok(run.requestPickup(run.balls[0]))
  run.advance(spawn, rhinoWindup - 0.01)
  assert.ok(run.pickup)
  assert.equal(m.activity, 'attack')
  run.advance(spawn, 0.01)
  assert.equal(fullHp, 600)
  assert.equal(run.hp, fullHp - rhinoDamage)
  assert.equal(run.lastHit?.interrupted, true)
  assert.equal(run.pickup, undefined)
  assert.equal(run.pickupTarget, undefined)
  run.advance(spawn, 16 * strikePeriod)
  assert.equal(run.hp, 22)
  run.advance(spawn, strikePeriod)
  assert.equal(run.hp, 0)
  assert.equal(run.lost, undefined)
  assert.equal(run.collected, 0)
  assert.equal(run.deaths, 1)
  assert.equal(run.sense(), undefined)
  assert.ok(!run.cast({ skill: 'flare' }))
  assert.ok(!run.engage(m))
  run.advance(orbs[1], 4.99)
  assert.equal(run.hp, 0)
  run.advance(orbs[1], 0.01)
  assert.equal(run.hp, fullHp)
  assert.equal(run.respawning, 0)
  assert.deepEqual(run.position, spawn)
  assert.ok(Math.abs(run.elapsed - (rhinoWindup + 17 * strikePeriod + 5)) < 1e-7)
})
test('an interrupted pickup does not restart after the attacker is blinded', () => {
  const run = new Expedition(nav, { orbs: [spawn], wildlife: [{ ...spawn, id: 2 }] })
  assert.ok(run.requestPickup(run.balls[0]))
  run.advance(spawn, rhinoWindup)
  assert.ok(run.lastHit?.interrupted)
  assert.ok(run.cast({ skill: 'flare' }))
  run.advance(spawn, 3)
  assert.equal(run.pickup, undefined)
  assert.equal(run.collected, 0)
  assert.ok(run.requestPickup(run.balls[0]))
  run.advance(spawn, 2)
  assert.equal(run.outcome, 'complete')
})

test('knockout scatters the newest prize, clears stale intel and revives in place', () => {
  const site = orbs[3]
  const run = new Expedition(nav, { orbs: [orbs[1], orbs[2], orbs[4]], wildlife: [{ ...site, id: 2 }] })
  run.clues.push({ star: 0, kind: 'terrain', text: 'old', anchor: orbs[1] })
  for (const i of [1, 0]) {
    const ball = run.balls[i]
    run.advance(ball, 0)
    assert.ok(run.requestPickup(ball))
    run.advance(ball, 2)
  }
  assert.equal(run.collected, 2)
  const m = run.monsters[0]
  const p = { x: m.x, z: m.z }
  run.advance(p, rhinoWindup + 17 * strikePeriod)
  assert.equal(run.hp, 0)
  assert.equal(run.collected, 1)
  assert.equal(run.lost, 0)
  const b = run.balls[0]
  assert.equal(b.state, 'ground')
  assert.equal(b.taken, undefined)
  assert.ok(distance(b, p) > screen.x)
  assert.ok(nav.reachable(b.x, b.z))
  assert.equal(b.seen, undefined)
  assert.equal(run.clues.length, 0)
  assert.equal(run.balls[1].state, 'collected')
  run.advance(spawn, 5)
  assert.deepEqual(run.position, p)
  assert.equal(run.hp, 600)
  assert.equal(b.seen, undefined)
  run.advance({ x: b.x - 31, z: b.z }, 0)
  assert.ok(run.sense()!.found >= 1)
  assert.equal(distance(b.seen!, b), 0)
  assert.ok(run.requestPickup(b))
  run.advance(b, 2)
  assert.equal(run.collected, 2)
  assert.equal(run.hp, fullHp)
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

test('drillers patrol at double speed and strike for triple damage only inside the smaller ring', () => {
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
  assert.equal(run.hp, 396)
})

test('timeout freezes an unfinished fight and a fresh hunt restores the original positions and ownership', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0]
  run.advance(m.home, 0)
  assert.ok(run.engage())
  run.advance(orbs[1], duration)
  assert.equal(run.outcome, 'timeout')
  assert.equal(run.earned, 0)
  assert.equal(run.collected, 0)
  assert.equal(run.balls[1].state, 'carried')
  const fresh = new Expedition(nav, displayLayout)
  assert.ok(
    fresh.monsters.every((m) => (m.activity === 'sleep') === (m.id === 0) && distance(m, m.home) === 0),
  )
  assert.equal(fresh.balls.filter((b) => b.state === 'ground').length, 4)
})
test('water from small monsters alone can pay for a second scan, without a free refill', () => {
  const wildlife = Array.from({ length: 9 }, () => ({ ...spawn, id: 6 }))
  const run = new Expedition(nav, { orbs, wildlife })
  assert.ok(run.sense())
  for (const m of run.monsters) {
    const p = { x: m.x, z: m.z }
    run.advance(p, 0)
    assert.ok(!run.sense())
    assert.ok(run.engage(m))
    run.advance(p, 3)
  }
  assert.equal(run.water, 50)
  assert.equal(cost, 50)
  assert.ok(run.sense())
  assert.equal(run.water, 0)
  assert.equal(run.pulses.length, 2)
})

test('locking a visible sleeper does not wake it, and leaving the camera clears the lock', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0]
  assert.equal(run.select(m), false)
  run.advance({ x: m.x + 12, z: m.z }, 0)
  assert.ok(run.select(m))
  assert.equal(m.activity, 'sleep')
  assert.ok(!run.engage())
  assert.equal(m.activity, 'sleep')
  run.advance(spawn, 0)
  assert.equal(run.selected, undefined)
  run.advance({ x: m.x + 12, z: m.z }, 0)
  assert.equal(run.selected, undefined)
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
  assert.equal(b.hp, b.maxHp - damagePerSecond)
  run.advance({ ...spawn, x: spawn.x + 0.15 }, 0.1)
  assert.equal(run.fighting, undefined)
})

function boarEncounter() {
  const run = new Expedition(nav, displayLayout)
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

test('a boar leaves patrol to face its pursuer and resumes it after disengagement', () => {
  const { run, m, p } = boarEncounter()
  run.advance(p, 0.8)
  assert.ok(m.moving)
  const walked = m.walked
  run.pursuing = m
  run.advance(p, 0.4)
  assert.equal(m.activity, 'counter')
  assert.equal(m.yaw, Math.atan2(p.x - m.x, p.z - m.z))
  assert.equal(m.walked, walked)
  assert.ok(!m.moving)
  assert.ok(!run.engage())
  p.x = (m.x + p.x) / 2
  p.z = (m.z + p.z) / 2
  run.advance(p, 0.1)
  assert.ok(run.engage())
  assert.equal(run.pursuing, undefined)
  run.advance(p, 1.18)
  assert.ok(m.recoil !== undefined)
  const hp = m.hp
  run.advance(p, 0.3)
  assert.equal(m.hp, hp)
  assert.equal(m.walked, walked)
  run.advance(p, 0.15)
  assert.ok(m.hp < hp)
  assert.ok(!m.moving)
  run.advance({ ...p, x: p.x - 0.5 }, 0.25)
  assert.equal(m.activity, 'patrol')
  assert.equal(m.recoil, undefined)
  assert.ok(m.walked > walked)
})

test('one boar counter delays melee by 0.35 seconds across frame rates unless blinded', () => {
  for (const blind of [true, false])
    for (const n of [1, 120]) {
      const { run, m, p } = boarEncounter()
      assert.ok(run.sense())
      if (blind) assert.ok(run.cast({ skill: 'flare' }))
      const duration = blind ? 1.5 : 1.85
      assert.equal(meleeSeconds(m.id, m.hp, m.blind), blind ? 1.5 : 1.9)
      assert.ok(run.engage())
      for (let i = 0; i < n; i++) run.advance(p, (duration - 0.02) / n)
      assert.ok(m.hp > 0 && m.hp < 0.21)
      run.advance(p, 0.03)
      assert.equal(m.hp, 0)
      assert.equal(run.earned, 6)
      assert.equal(run.defeated, 1)
    }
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

test('the alert fades and crossing the dashed line wakes a sleeping toad without stopping travel', () => {
  assert.ok(alertOpacity(0) > alertOpacity(0.5) && alertOpacity(0.5) > alertOpacity(1))
  assert.ok(alertOpacity(1) > 0 && alertOpacity(2) === alertOpacity(0))
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0]
  const pos = { x: m.x, z: m.z + 16 },
    end = { x: m.x, z: m.z + 6 }
  const path = nav.route(pos, end)
  const pace = new Pace()
  run.advance(pos, 0)
  assert.equal(m.activity, 'sleep')
  for (let i = 0; i < 180; i++) {
    pace.advance(pos, 0, 0, path, nav, 1 / 60)
    run.advance(pos, 1 / 60)
  }
  assert.notEqual(m.activity, 'sleep')
  assert.ok(distance(pos, end) < 0.1)
})

test('small and large monsters retaliate and give only their water or potion reward', () => {
  for (const [id, hp, water, ki] of [
    [5, 7.5, 3, 0],
    [7, 12.5, 0, 10],
    [6, 15, 6, 0],
    [8, 25, 0, 20],
  ]) {
    const run = new Expedition(nav, displayLayout)
    const m = run.monsters.find((m) => m.id === id)!
    assert.equal(m.maxHp, hp)
    assert.equal(shownHp(m.hp), hp)
    assert.ok(run.sense())
    run.advance(m.home, 0)
    run.ki = 40
    assert.ok(run.engage(m))
    run.advance(m.home, 3)
    assert.equal(m.hp, 0)
    assert.equal(run.ki, 40 + 3 + ki)
    assert.equal(run.water, water)
    assert.deepEqual(run.lastReward, { id, water, ki })
    assert.ok(run.hp < fullHp && run.hp >= fullHp - 4)
    run.advance(m.home, 1)
    assert.equal(run.ki, 40 + 4 + ki)
    assert.equal(run.defeated, 1)
    assert.equal(run.earned, water)
  }
})

test('water and ki are capped independently and only credited rewards count', () => {
  const run = new Expedition(nav, displayLayout)
  assert.equal(run.water, 50)
  const first = run.monsters.find((m) => m.id === 8)!,
    second = run.monsters.find((m) => m.id === 6)!
  run.advance(first.home, 0)
  run.ki = 90
  assert.ok(run.engage(first))
  run.advance(first.home, 2.5)
  assert.equal(run.ki, 100)
  assert.equal(run.water, 50)
  assert.equal(run.earned, 0)
  assert.deepEqual(run.lastReward, { id: 8, water: 0, ki: 8 })
  run.ki = 99
  run.advance(first.home, 0.5)
  assert.equal(run.ki, 99)
  assert.ok(run.sense())
  run.water = 49
  assert.equal(run.sense(), undefined)
  assert.equal(run.water, 49)
  const p = { x: second.x, z: second.z }
  run.advance(p, 0)
  assert.ok(run.engage(second))
  run.advance(p, 3)
  assert.equal(run.ki, 100)
  assert.equal(run.water, 50)
  assert.equal(run.earned, 1)
  assert.deepEqual(run.lastReward, { id: 6, water: 1, ki: 0 })
  assert.ok(run.sense())
  assert.equal(run.water, 0)
  assert.equal(run.sense(), undefined)
})
