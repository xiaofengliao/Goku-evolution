import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, cost, screen, duration, fullHp } from '../src/island/exploration.ts'
import {
  distance,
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
  windupSeconds,
  leapSeconds,
  profiles,
} from '../src/island/encounters.ts'
import { Navigation } from '../src/island/navigation.ts'
import { Pace } from '../src/island/pace.ts'
import { spawn, wildlife, orbs, displayLayout } from '../src/island/plan.ts'

const nav = new Navigation()

test('all rhinos and small monsters are active outside radar from the start', () => {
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
test('only toads can wake, sensing cannot wake them and waking is permanent', () => {
  assert.ok(profiles[0].alert > 0 && profiles[0].alert < 1)
  for (const [i, home] of wildlife.entries()) {
    if (home.id !== 0) continue
    const run = new Expedition(nav, displayLayout)
    const m = run.monsters[i]
    const edge = (r: number) => ({ x: m.home.x + screen.x * r, z: m.home.z })
    run.advance(edge(1.5), 0.1)
    run.sense(m.home)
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
      m.advance(m.home, nav, run.balls, 1 / 30)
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
test('the player can win the race, permanently removing the toad’s target', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  run.advance({ x: b.x + 3, z: b.z + 3 }, 0.5)
  assert.equal(m.activity, 'charge')
  assert.ok(run.requestPickup(b))
  run.advance(b, 2)
  run.advance(spawn, 60)
  assert.equal(b.state, 'collected')
  assert.equal(run.collected, 1)
  assert.equal(m.activity, 'patrol')
  assert.equal(m.target, undefined)
})
test('toads charge in place for 3 seconds, leap once and gain fivefold health immediately even outside radar', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  Object.assign(run.balls[4], { x: m.x + 18, z: m.z })
  run.advance(m.home, 2.99, 0.09)
  assert.equal(m.activity, 'charge')
  assert.equal(distance(m.home, m), 0)
  assert.equal(m.target, undefined)
  assert.equal(b.state, 'ground')
  run.advance(m.home, 0.01)
  assert.equal(m.activity, 'leap')
  assert.equal(m.target, b)
  run.advance(m.home, leapSeconds / 2, 0.09)
  assert.ok(m.lift > 3)
  assert.ok(Math.abs(distance(m, b) - distance(m.home, b) / 2) < 1e-6)
  assert.equal(b.state, 'ground')
  const last = { ...m.seen }
  run.advance(spawn, 7)
  assert.equal(b.state, 'carried')
  assert.equal(m.carrying, b)
  assert.deepEqual(m.seen, { ...last, live: false })
  assert.equal(b.seen?.state, 'ground')
  assert.equal(m.hp, 300)
  assert.equal(m.maxHp, 300)
  run.advance(spawn, 25)
  assert.equal(m.activity, 'holding')
  assert.equal(m.hp, 300)
  assert.equal(distance(m, b), 0)
  assert.equal(run.balls[4].state, 'ground')
  run.advance(b, 0.01)
  assert.equal(b.seen?.state, 'carried')
  assert.equal(run.collected, 0)
  assert.ok(run.engage())
  run.advance(b, 29)
  assert.equal(b.state, 'carried')
  run.advance(b, 1)
  assert.equal(b.state, 'ground')
  assert.ok(run.requestPickup(b))
  run.advance(b, 2)
  assert.equal(b.state, 'collected')
  assert.equal(run.collected, 1)
})
test('reaching a star mid-leap leaves too little time to collect before the toad', () => {
  for (const t of [0.3, 0.6]) {
    const run = new Expedition(nav, displayLayout)
    const m = run.monsters[0],
      b = run.balls[1]
    run.advance(m.home, windupSeconds)
    assert.equal(m.target, b)
    assert.ok(run.requestPickup(b))
    run.advance(b, t)
    run.advance(b, 2)
    assert.equal(b.state, 'carried')
    assert.equal(run.collected, 0)
    assert.equal(m.carrying, b)
    assert.equal(run.pickup, undefined)
    assert.equal(run.pickupTarget, undefined)
    assert.equal(run.requestPickup(b), false)
  }
})
test('no ground prize in reach means immediate patrol on waking, including a beam attack', () => {
  for (const beam of [false, true]) {
    const run = new Expedition(nav, {
      orbs: [{ x: spawn.x + screen.x + 0.1, z: spawn.z }],
      wildlife: [{ ...spawn, id: 0 }],
    })
    const m = run.monsters[0]
    assert.equal(m.activity, 'sleep')
    if (beam) assert.ok(run.cast({ skill: 'beam', target: m }))
    else run.advance(spawn, 0)
    assert.equal(m.activity, 'patrol')
    assert.equal(m.chargeLeft, 0)
    assert.equal(m.pickupDelay, Infinity)
    run.advance(spawn, 0.1)
    assert.ok(m.walked > 0)
  }
})
test('a nearby prize in another toad’s bag cannot trigger a charge', () => {
  const run = new Expedition(nav, {
    orbs: [{ x: spawn.x + 4, z: spawn.z }],
    wildlife: [
      { ...spawn, id: 0 },
      { ...spawn, id: 0 },
    ],
  })
  const [holder, other] = run.monsters
  holder.advance(spawn, nav, run.balls, windupSeconds + leapSeconds)
  assert.equal(holder.carrying, run.balls[0])
  assert.ok(run.engage(other))
  assert.equal(other.activity, 'patrol')
  assert.equal(other.chargeLeft, 0)
})
test('a toad switches to the next available prize without restarting its windup', () => {
  const other = { x: spawn.x + screen.x, z: spawn.z }
  const run = new Expedition(nav, { orbs: [spawn, other], wildlife: [{ ...spawn, id: 0 }] })
  const m = run.monsters[0]
  assert.ok(run.requestPickup(run.balls[0]))
  run.advance(spawn, 2)
  assert.equal(run.balls[0].state, 'collected')
  assert.equal(m.activity, 'charge')
  run.advance(spawn, windupSeconds - 2)
  assert.equal(m.target, run.balls[1])
})
test('collecting the last nearby prize cancels the windup immediately', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0],
    b = run.balls[1]
  run.advance(m.home, 0.5)
  assert.ok(run.requestPickup(b))
  run.advance(b, 2)
  assert.equal(b.state, 'collected')
  assert.equal(m.activity, 'patrol')
  assert.equal(m.chargeLeft, 0)
  run.advance(b, 0.1)
  assert.ok(m.walked > 0)
})
test('punches during windup do not pin a toad or damage it in midair', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0],
    b = run.balls[1]
  run.advance(m.home, 0)
  assert.ok(run.engage(m))
  run.advance(m.home, windupSeconds + 0.1, 0.09)
  assert.equal(run.fighting, undefined)
  assert.equal(m.hp, m.maxHp - damagePerSecond * windupSeconds)
  assert.equal(m.airborne, true)
  assert.ok(!run.engage(m))
  run.advance(m.home, 0.5)
  assert.equal(m.lift, 0)
  assert.equal(m.carrying, b)
  assert.equal(m.maxHp, 300)
  assert.equal(m.hp, 150)
  assert.equal(m.seen?.hp, 150)
})
test('a toad without a prize stays in melee when the windup ends', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0]
  run.advance(run.balls[1], 0)
  assert.ok(run.requestPickup(run.balls[1]))
  run.advance(run.balls[1], 2)
  assert.equal(run.collected, 1)
  run.advance(m.home, 0)
  assert.ok(run.engage(m))
  run.advance(m.home, 4)
  assert.equal(m.activity, 'patrol')
  assert.equal(m.walked, 0)
  assert.equal(shownHp(m.hp), 20)
  assert.equal(run.fighting, m)
})
test('a beam can stop a toad mid-leap and leaves the orb on the ground', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0],
    b = run.balls[1]
  run.sense()
  run.advance(m.home, 2.5)
  assert.ok(run.cast({ skill: 'beam', target: m }))
  run.advance(m.home, 2, 0.09)
  assert.ok(run.lastCast!.lift! > 3)
  assert.equal(m.activity, 'defeated')
  assert.equal(b.state, 'ground')
  assert.equal(run.earned, m.profile.water)
})
test('a midair flash cannot leave a toad floating or allow a blinded pickup', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0],
    b = run.balls[1]
  run.advance(m.home, windupSeconds + 0.2)
  assert.ok(run.cast({ skill: 'flare' }))
  run.advance(m.home, 1)
  assert.equal(m.lift, 0)
  assert.equal(distance(m, b), 0)
  assert.equal(b.state, 'ground')
  assert.equal(m.hp, 60)
  run.advance(m.home, m.blind)
  assert.equal(m.carrying, b)
  assert.equal(m.hp, 300)
})
test('interrupting and resuming an encounter only awards water once, and recovery still requires proximity', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  assert.ok(!run.engage())
  assert.ok(run.sense())
  run.advance(m.home, 6)
  assert.equal(m.carrying, b)
  const p = { x: b.x + 1.8, z: b.z }
  run.advance(p, 0.1)
  assert.ok(run.engage())
  run.advance(p, 1)
  assert.equal(shownHp(m.hp), m.maxHp - damagePerSecond)
  run.advance({ ...p, x: p.x + 0.1 }, 1)
  assert.equal(run.fighting, undefined)
  assert.equal(run.earned, 0)
  assert.ok(run.engage())
  run.advance(run.position, 29)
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
  assert.equal(run.blocker({ x: spawn.x + 1, z: spawn.z }, spawn), undefined)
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
  assert.ok(run.sense(b)!.found >= 1)
  assert.equal(distance(b.seen!, b), 0)
  assert.ok(run.requestPickup(b))
  run.advance(b, 2)
  assert.equal(run.collected, 2)
  assert.equal(run.hp, fullHp)
})

test('a toad in flight lands at the old site when a newly collected star scatters', () => {
  const run = new Expedition(nav, {
    orbs: [spawn, orbs[2]],
    wildlife: [
      { x: spawn.x + 4, z: spawn.z, id: 0 },
      { ...orbs[3], id: 2 },
    ],
  })
  const [toad, rhino] = run.monsters
  assert.ok(run.requestPickup(run.balls[0]))
  toad.advance(spawn, nav, run.balls, 1.1)
  run.advance(spawn, 2)
  assert.ok(toad.airborne)
  assert.equal(run.collected, 1)
  run.hp = 1
  Object.assign(rhino, spawn)
  run.advance(spawn, rhinoWindup + 0.1)
  assert.equal(run.lost, 0)
  assert.equal(toad.activity, 'patrol')
  assert.ok(distance(toad, spawn) < 1)
  assert.equal(run.balls[0].state, 'ground')
  assert.ok(distance(run.balls[0], spawn) > 3)
})

test('drillers detect and chase in the outer circle, but must close before winding up', () => {
  const run = new Expedition(nav, { orbs, wildlife: [{ ...spawn, id: driller }] })
  const m = run.monsters[0]
  assert.equal(drillAlertRange, 7.5)
  assert.equal(drillAlertRange, 3 * drillRange)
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
  run.advance(edge, 0.3)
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
  const player = { ...spawn, x: spawn.x + 4 }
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
  assert.equal(drillRange, rhinoRange / 3)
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
  run.advance(m.home, 5)
  run.advance(orbs[1], 0.1)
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
  assert.ok(fresh.balls.every((b) => b.state === 'ground'))
})
test('automatic travel to a guarded star stops short of the toad and allows an immediate challenge', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  run.advance(m.home, 6)
  const pos = { ...m.home },
    path = nav.route(pos, b),
    pace = new Pace()
  for (let i = 0; i < 200; i++) {
    pace.advance(pos, 0, 0, path, nav, 1 / 60, (from, to) => !run.blocker(from, to))
    run.advance(pos, 1 / 60)
  }
  assert.ok(distance(pos, b) > 1.6 && distance(pos, b) < 1.75)
  assert.equal(b.state, 'carried')
  assert.ok(run.engage())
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

test('changing only the route can win or lose each contested star from the same start', () => {
  for (const [toad, star] of [
    [0, 1],
    [1, 3],
    [2, 6],
  ]) {
    const home = wildlife[toad]
    let routeMatters = false
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8
      const start = {
        x: home.x + 0.82 * screen.x * Math.sin(angle),
        z: home.z - 0.82 * screen.z * Math.cos(angle),
      }
      if (!nav.valid(start.x, start.z)) continue
      // Near the coast, a direct approach can avoid the smaller alert area
      // from every walkable direction. Also run via the sleeping toad.
      const race = (viaToad: boolean) => {
        const pos = { ...start }
        const run = new Expedition(nav, displayLayout)
        const ball = run.balls[star]
        const path = viaToad ? [...nav.route(pos, home), ...nav.route(home, ball)] : nav.route(pos, ball)
        const pace = new Pace()
        run.advance(pos, 0)
        for (let tick = 0; tick < 60 * 60 && ball.state === 'ground'; tick++) {
          if (ball.seen?.live && !run.pickupTarget) assert.ok(run.requestPickup(ball))
          if (!run.pickup) pace.advance(pos, 0, 0, path, nav, 1 / 60, (from, to) => !run.blocker(from, to))
          run.advance(pos, 1 / 60)
        }
        return ball.state
      }
      const direct = race(false)
      const detour = race(true)
      if (direct === 'collected' && detour === 'carried') routeMatters = true
    }
    assert.ok(routeMatters, orbs[star].name)
  }
})

test('locking a visible sleeper does not wake it, and losing radar clears the lock', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0]
  assert.equal(run.select(m), false)
  run.advance({ x: m.x + 21, z: m.z }, 0)
  assert.ok(run.select(m))
  assert.equal(m.activity, 'sleep')
  assert.ok(!run.engage())
  assert.equal(m.activity, 'sleep')
  run.advance(spawn, 0)
  assert.equal(run.selected, undefined)
  run.advance({ x: m.x + 21, z: m.z }, 0)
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
    pace.advance(pos, 0, 0, path, nav, 1 / 60, (from, to) => !run.blocker(from, to))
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
