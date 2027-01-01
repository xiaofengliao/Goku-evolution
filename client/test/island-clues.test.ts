import test from 'node:test'
import assert from 'node:assert/strict'
import { clueFor, rollClue } from '../src/island/clues.ts'
import { informant, distance } from '../src/island/encounters.ts'
import { Expedition, cost, fullHp } from '../src/island/exploration.ts'
import { sites, orbs, spawn } from '../src/island/plan.ts'
import { house, buildings, zone } from '../src/island/map.ts'
import { Navigation } from '../src/island/navigation.ts'
const nav = new Navigation()
const layout = { orbs, wildlife: [{ ...spawn, id: informant }] }
function kill(seed: number) {
  const run = new Expedition(nav, { ...layout, seed })
  assert.ok(run.engage(run.monsters[0]))
  run.advance(spawn, 2)
  assert.equal(run.defeated, 1)
  return run
}

test('one third of rolls lead to clues, with priority for unhinted, undiscovered stars', () => {
  const { balls } = new Expedition(nav, layout)
  assert.equal(
    rollClue(balls, [], () => 1 / 3),
    undefined,
  )
  assert.equal(
    rollClue(balls, [], () => 0),
    0,
  )
  balls[0].state = 'collected'
  balls[1].seen = { x: 0, z: 0, at: 0, live: false, state: 'carried' }
  const history = [clueFor(2, balls[2], 'terrain')]
  assert.equal(
    rollClue(balls, history, () => 0),
    3,
  )
  assert.equal(
    rollClue(balls.slice(0, 2), history, () => 0),
    undefined,
  )
})

test('terrain and nearest building come from the map and do not expose exact star positions', () => {
  for (const [i, p] of orbs.entries()) {
    const terrain = clueFor(i, p, 'terrain')
    const place = sites[zone(p.x, p.z)]
    assert.ok(terrain.text.includes(place.name))
    assert.equal(distance(terrain.anchor, place), 0)
    const building = clueFor(i, p, 'building')
    assert.equal(distance(building.anchor, p), Math.min(...[...buildings, house].map((q) => distance(p, q))))
    assert.ok(distance(building.anchor, p) > 0)
  }
})

test('a successful informant gives exactly one choice and preview costs nothing until confirmed', () => {
  const outcomes = Array.from({ length: 16 }, (_, i) => kill(i))
  const seed = outcomes.findIndex((r) => r.offer)
  assert.ok(seed >= 0 && outcomes.some((r) => !r.offer))
  const run = outcomes[seed]
  const { elapsed, water } = run
  const fog = run.fog.slice()
  assert.equal(run.hp, fullHp - 2)
  assert.equal(water, cost)
  assert.equal(run.earned, 0)
  run.advance(orbs[0], 10)
  assert.equal(run.elapsed, elapsed)
  assert.equal(run.sense(), undefined)
  const clue = run.chooseClue('terrain')!
  assert.equal(run.offer, false)
  assert.equal(run.clues.length, 1)
  assert.equal(run.chooseClue('building'), undefined)
  assert.deepEqual(kill(seed).chooseClue('terrain'), clue)
  const alt = kill(seed).chooseClue('building')!
  assert.equal(alt.star, clue.star)
  assert.notEqual(alt.text, clue.text)
  run.preview(clue.anchor)
  assert.equal(run.balls[clue.star].seen, undefined)
  assert.equal(run.water, cost)
  assert.deepEqual(run.fog, fog)
  assert.ok(run.sense(clue.anchor))
  assert.equal(run.water, 0)
  assert.equal(run.pulses.length, 1)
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
