import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Expedition,
  cost,
  duration,
  screen,
  inRange,
  clock,
  pickupRadius,
} from '../src/island/exploration.ts'
import { orbs, displayLayout } from '../src/island/plan.ts'
import { spawn, bridges, onBridge } from '../src/island/map.ts'
import { Navigation } from '../src/island/navigation.ts'
import { Pace } from '../src/island/pace.ts'

const nav = new Navigation()
const start = { x: 0, z: 0 }

test('radar discovers a circle with soft inner edges and permanently records explored tiles', () => {
  const run = new Expedition(nav, displayLayout)
  assert.deepEqual(screen, { x: 24, z: 19 })
  assert.ok(Math.abs(run.fog.reduce((a, b) => a + b, 0) - Math.PI * 24 * 24) < 20)
  assert.ok(run.clarity.some((v) => v > 0 && v < 255))
  assert.ok(run.clarity.every((v, i) => !!v === !!run.fog[i]))
  assert.ok(!run.known(spawn.x + 20, spawn.z + 18))
  assert.ok(!inRange(start, { x: -24, z: 19 }))
  assert.ok(inRange(start, { x: 0, z: -24 }))
  assert.ok(!inRange(start, { x: 24.01, z: 0 }))
  assert.equal(
    run.balls.some((b) => b.seen),
    false,
  )
  assert.ok(!run.known(orbs[0].x, orbs[0].z))
  run.advance(orbs[0], 4)
  assert.ok(run.known(spawn.x, spawn.z))
  run.advance(spawn, 2)
  assert.ok(run.known(orbs[0].x, orbs[0].z))
  assert.equal(run.known(2000, -700), false)
})

test('a preview is repeatable, hides targets and does not consume water or lift fog', () => {
  const run = new Expedition(nav, displayLayout)
  run.balls[3].x = spawn.x + 60
  run.balls[3].z = spawn.z
  run.balls[4].x = spawn.x + 60.01
  run.balls[4].z = spawn.z
  const before = run.fog.slice(),
    seen = run.revealed
  const area = run.preview()
  assert.deepEqual(run.preview(), area)
  assert.deepEqual(run.fog, before)
  assert.ok(!('found' in area))
  assert.equal(run.balls[3].seen, undefined)
  assert.ok(Math.abs(area.total - Math.PI * 60 ** 2) < 30)
  assert.equal(area.land + area.water + area.known + area.ridge, area.total)
  assert.equal(
    area.known,
    before.reduce((a, b) => a + b, 0),
  )
  assert.equal(run.water, cost)
  assert.equal(run.pulses.length, 0)
  assert.equal(run.sense()?.found, 1)
  assert.equal(run.balls[3].source, 'sense')
  assert.equal(run.balls[4].found, undefined)
  assert.equal(run.water, 0)
  assert.equal(run.revealed - seen, area.land)
  assert.equal(run.sense(), undefined)
  assert.equal(run.pulses.length, 1)
  assert.equal(run.preview().land, 0)
  assert.equal(run.water, 0)
  run.water = cost - 1
  assert.equal(run.canSense, false)
  assert.equal(run.sense(), undefined)
  assert.equal(run.water, cost - 1)
  run.water = cost
  assert.equal(run.canSense, true)
  assert.equal(run.sense()?.found, 0)
  assert.equal(run.canSense, false)
  assert.equal(run.pulses.length, 2)
})

test('remote sightings keep the last observed position and ownership until scanned again', () => {
  const run = new Expedition(nav, displayLayout)
  const m = run.monsters[0],
    b = run.balls[1]
  Object.assign(m, { x: spawn.x + 30, z: spawn.z })
  Object.assign(b, { x: spawn.x + 31, z: spawn.z })
  run.advance(spawn, 1)
  assert.ok(!m.seen && !b.seen)
  run.sense()
  const memory = structuredClone([m.seen, b.seen])
  m.x += 4
  b.state = 'carried'
  b.x += 4
  run.advance(spawn, 2)
  assert.deepEqual([m.seen, b.seen], memory)
  run.advance(b, 2)
  assert.equal(b.taken, undefined)
  assert.equal(run.balls[1].seen?.state, 'carried')
  assert.equal(run.monsters[0].seen?.x, m.x)
  assert.ok(run.monsters[0].seen?.live)
  assert.equal(b.found, 1)
  b.state = 'ground'
  assert.ok(run.cast({ skill: 'flare' }))
  run.advance(b, 2)
  assert.equal(run.collected, 1)
  assert.ok(Math.abs(b.taken! - 7) < 1e-8)
})

test('discovery and pickup occur separately and each star counts exactly once', () => {
  const run = new Expedition(nav, displayLayout)
  const p = orbs[5]
  run.advance({ x: p.x - 10, z: p.z }, 15)
  assert.equal(run.balls[5].found, 15)
  assert.equal(run.balls[5].source, 'radar')
  assert.equal(run.balls[5].taken, undefined)
  run.advance({ x: p.x - pickupRadius - 0.01, z: p.z }, 1)
  assert.equal(run.collected, 0)
  run.advance(p, 1)
  assert.equal(run.collected, 0)
  run.advance(p, 1)
  assert.ok(Math.abs(run.balls[5].taken! - 18) < 1e-8)
  assert.equal(run.collected, 1)
  assert.ok(run.distance > 0 && run.retrace === 0)
  run.advance(spawn, 1)
  assert.ok(run.retrace > 0)
})

test('time expires at eight minutes and closing the run freezes all results', () => {
  const run = new Expedition(nav, displayLayout)
  assert.equal(clock(run.remaining), '08:00')
  run.advance(orbs[0], duration - 1)
  assert.equal(clock(run.remaining), '00:01')
  run.advance(orbs[1], 1)
  assert.equal(run.outcome, 'timeout')
  assert.equal(run.collected, 1)
  run.advance(orbs[2], 100)
  assert.equal(run.elapsed, duration)
  assert.equal(run.sense(), undefined)
  assert.equal(run.balls[2].found, undefined)
  const again = new Expedition(nav, displayLayout)
  assert.equal(again.collected, 0)
  assert.equal(again.elapsed, 0)
  assert.equal(again.known(orbs[0].x, orbs[0].z), false)
})

test('planning cannot expose an uncharted route or cut across an unknown strip', () => {
  const run = new Expedition(nav, displayLayout)
  const far = orbs[4]
  const before = run.fog.slice()
  const path = nav.route(spawn, far, run.known)
  assert.notDeepEqual(path.at(-1), far)
  assert.ok(path.every((p) => run.known(p.x, p.z)))
  assert.deepEqual(run.fog, before)
  // The bridge is clear in free roam. In a hunt its middle remains unknown.
  const b = bridges[0],
    a = onBridge(b, -4),
    c = onBridge(b, 4)
  const seen = (x: number) => Math.abs(x - b.x) > 1
  assert.ok(nav.clear(a, c))
  assert.ok(!nav.clear(a, c, seen))
  assert.ok(nav.route(a, c, seen).every((p) => p.x < b.x - 1))
})

test('every star is collectable on foot in one run without teleportation or divine water', () => {
  const run = new Expedition(nav, displayLayout)
  const pos = { ...spawn },
    pace = new Pace()
  for (const [i, p] of orbs.entries()) {
    const steps = nav.route(pos, p)
    for (let tick = 0; run.balls[i].state !== 'collected' && tick < 90 * duration; tick++) {
      if (!run.fighting) {
        pace.advance(pos, 0, 0, steps, nav, 1 / 90, (from, to) => !run.blocker(from, to))
        if (run.balls[i].state === 'carried' && run.nearby()?.carrying === run.balls[i]) {
          assert.ok(run.engage())
          assert.equal(run.fighting?.carrying, run.balls[i])
        }
      }
      run.advance(pos, 1 / 90)
      if (run.outcome) break
    }
    assert.equal(run.balls[i].state, 'collected')
  }
  assert.equal(run.outcome, 'complete')
  assert.ok(
    run.balls.every(
      (b) => b.source === 'radar' && b.found !== undefined && b.taken !== undefined && b.found <= b.taken,
    ),
  )
  assert.equal(run.pulses.length, 0)
  assert.equal(run.collected, 7)
  const at = run.elapsed
  run.advance(spawn, duration)
  assert.equal(run.outcome, 'complete')
  assert.equal(run.elapsed, at)
})

test('remote divine sense previews the chosen disc without moving, provoking, collecting or granting live targets', () => {
  const run = new Expedition(nav, displayLayout)
  const center = { x: 0, z: -155 }
  const [a, b, c] = run.balls
  Object.assign(a, center)
  Object.assign(b, { x: 36, z: center.z + 48 })
  Object.assign(c, { x: 36.01, z: center.z + 48 })
  const rival = run.monsters[0]
  Object.assign(rival, center)
  const original = run.clarity.slice()
  const preview = run.preview(center)
  assert.deepEqual(run.clarity, original)
  assert.equal(a.seen, undefined)
  assert.equal(rival.seen, undefined)
  assert.equal(run.sense({ x: Infinity, z: 0 }), undefined)
  assert.equal(run.sense({ x: 1e6, z: 1e6 }), undefined)
  assert.equal(run.water, cost)
  const pulse = run.sense(center)!
  assert.equal(pulse.land, preview.land)
  assert.equal(pulse.x, center.x)
  assert.equal(pulse.z, center.z)
  assert.deepEqual(run.position, spawn)
  assert.equal(run.collected, 0)
  assert.equal(a.source, 'sense')
  assert.equal(b.source, 'sense')
  assert.equal(c.seen, undefined)
  assert.equal(rival.seen?.live, false)
  assert.equal(rival.activity, 'sleep')
  assert.ok(!run.select(rival))
  assert.ok(run.known(center.x, center.z))
  assert.ok(!run.known(center.x + 47, center.z - 47))
  assert.equal(run.water, 0)
  assert.equal(run.sense(center), undefined)
  assert.equal(run.preview(center).land, 0)
})
