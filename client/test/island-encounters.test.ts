import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition, cost, screen, duration } from '../src/island/exploration.ts'
import {
  distance,
  guardRadius,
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
import { onBridge, bridges } from '../src/island/map.ts'

const nav = new Navigation()

test('all guards and small monsters are active outside radar from the start', () => {
  const run = new Expedition(nav, displayLayout)
  run.advance(spawn, 1)
  for (const m of run.monsters) {
    if (m.id === 0) {
      assert.equal(m.activity, 'sleep')
      continue
    }
    assert.equal(m.profile.alert, 0)
    assert.equal(m.alerts(m.home), false)
    assert.equal(m.activity, m.post ? 'guard' : 'patrol')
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
  for (const property of ['water', 'hp', 'radius'] as const)
    assert.equal(new Set([...small].map((id) => profiles[id][property])).size, 4)
})
test('the player can win the race, permanently removing the toad’s target', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[0],
    b = run.balls[1]
  run.advance({ x: b.x + 3, z: b.z + 3 }, 0.5)
  assert.equal(m.activity, 'charge')
  run.advance(b, 0.55)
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
  assert.equal(b.state, 'collected')
  assert.equal(run.collected, 1)
})
test('a player can collect mid-leap or on the landing frame, without a duplicate pickup', () => {
  for (const t of [0.3, 0.6]) {
    const run = new Expedition(nav, displayLayout)
    const m = run.monsters[0],
      b = run.balls[1]
    run.advance(m.home, windupSeconds)
    assert.equal(m.target, b)
    run.advance(b, t)
    run.advance(spawn, 1)
    assert.equal(b.state, 'collected')
    assert.equal(run.collected, 1)
    assert.equal(m.activity, 'patrol')
    assert.equal(m.carrying, undefined)
    assert.equal(m.maxHp, 60)
  }
})
test('the launch checks for remaining ground stars, including the empty case', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0],
    b = run.balls[1]
  run.advance(m.home, 1)
  run.advance(b, 1)
  assert.equal(b.state, 'collected')
  assert.equal(m.activity, 'charge')
  run.advance(b, 1)
  assert.equal(m.activity, 'patrol')
  assert.equal(distance(m.home, m), 0)
  run.advance(b, 1)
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
  run.advance(m.home, 0)
  assert.ok(run.engage(m))
  run.advance(m.home, 4)
  assert.equal(m.activity, 'patrol')
  assert.equal(m.walked, 0)
  assert.equal(m.hp, 20)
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
  const p = { x: b.x + 2, z: b.z + 2 }
  run.advance(p, 0.1)
  assert.ok(run.engage())
  run.advance(p, 1)
  assert.equal(m.hp, m.maxHp - damagePerSecond)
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
  run.advance(b, 1)
  run.advance(b, 20)
  assert.equal(run.collected, 1)
  assert.equal(run.defeated, 1)
  assert.equal(run.earned, m.profile.water)
  assert.equal(run.sense(), undefined)
  assert.equal(run.water, m.profile.water)
})
test('a blocking gate halts both running and automatic travel from both sides, then opens long enough to cross', () => {
  for (const i of [3, 4])
    for (const sign of [-1, 1])
      for (const manual of [false, true]) {
        const run = new Expedition(nav, displayLayout),
          m = run.monsters[i],
          pace = new Pace()
        const gate = m.post!.gate
        const at = (s: number) => (i === 4 ? onBridge(bridges[1], s) : { x: gate.x, z: gate.z + s })
        const pos = at(4 * sign),
          end = at(-4 * sign),
          path = [end]
        const dx = manual ? end.x - pos.x : 0,
          dz = manual ? end.z - pos.z : 0
        const tick = () => {
          pace.advance(pos, dx, dz, path, nav, 1 / 60, (from, to) => !run.blocker(from, to))
          run.advance(pos, 1 / 60)
        }
        run.advance(pos, 0.01)
        for (let t = 0; t < 180; t++) tick()
        assert.ok(distance(pos, gate) >= guardRadius)
        assert.ok(distance(pos, gate) < guardRadius + 0.1)
        if (!manual) assert.equal(path.length, 1)
        const expected = run.elapsed + m.untilOpening
        for (let t = 0; t < 1200 && !m.opening; t++) tick()
        assert.ok(m.opening > 4)
        assert.ok(Math.abs(run.elapsed - expected) < 1 / 60)
        for (let t = 0; t < 120 && distance(pos, end) > 0.15; t++) tick()
        assert.ok(distance(pos, end) < 0.15)
        assert.ok(m.opening > 0)
        run.advance(pos, 6)
        assert.equal(m.activity, 'guard')
      }
})
test('defeating a guard clears its crossing for the rest of the run', () => {
  const run = new Expedition(nav, displayLayout),
    m = run.monsters[4],
    p = onBridge(bridges[1], 3)
  run.advance(p, 0.1)
  assert.equal(run.blocker(p, m.post!.gate), m)
  assert.ok(run.engage())
  run.advance(p, 9)
  run.advance(spawn, 60)
  assert.equal(run.blocker(p, m.post!.gate), undefined)
  assert.equal(m.activity, 'defeated')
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
  const run = new Expedition(nav, displayLayout)
  assert.ok(run.sense())
  const armadillos = run.monsters.filter((m) => m.id === 8)
  assert.equal(armadillos.length, 4)
  for (const m of armadillos) {
    run.advance(m.home, 0.1)
    assert.ok(!run.sense())
    assert.ok(run.engage())
    assert.equal(run.fighting, m)
    run.advance(m.home, 5)
  }
  assert.equal(run.water, 20)
  assert.equal(cost, 20)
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
          pace.advance(pos, 0, 0, path, nav, 1 / 60, (from, to) => !run.blocker(from, to))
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
      assert.equal(run.earned, 2)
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

test('all four small monsters have half health, unchanged water and species-specific ki drops', () => {
  for (const [id, hp, water, ki] of [
    [5, 7.5, 1, 0],
    [7, 12.5, 3, 0],
    [6, 15, 2, 10],
    [8, 25, 5, 20],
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
    assert.deepEqual(run.lastReward, { water, ki })
    run.advance(m.home, 1)
    assert.equal(run.ki, 40 + 4 + ki)
    assert.equal(run.defeated, 1)
    assert.equal(run.earned, water)
  }
})

test('water and ki are capped independently and only credited rewards count', () => {
  const run = new Expedition(nav, displayLayout)
  assert.equal(run.water, 20)
  const [first, second] = run.monsters.filter((m) => m.id === 8)
  run.advance(first.home, 0)
  run.ki = 90
  assert.ok(run.engage(first))
  run.advance(first.home, 2.5)
  assert.equal(run.ki, 100)
  assert.equal(run.water, 20)
  assert.equal(run.earned, 0)
  assert.deepEqual(run.lastReward, { water: 0, ki: 8 })
  run.ki = 99
  run.advance(first.home, 0.5)
  assert.equal(run.ki, 99)
  assert.ok(run.sense())
  run.water = 19
  assert.equal(run.sense(), undefined)
  assert.equal(run.water, 19)
  run.advance(second.home, 0)
  assert.ok(run.engage(second))
  run.advance(second.home, 3)
  assert.equal(run.ki, 100)
  assert.equal(run.water, 20)
  assert.equal(run.earned, 1)
  assert.deepEqual(run.lastReward, { water: 1, ki: 0 })
  assert.ok(run.sense())
  assert.equal(run.water, 0)
  assert.equal(run.sense(), undefined)
})
