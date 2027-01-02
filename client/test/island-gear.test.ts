import test from 'node:test'
import assert from 'node:assert/strict'
import { Gear, damageRange, capacity, partFor } from '../src/island/gear.ts'
test('damage uses remaining durability and selects distinct installed parts', () => {
  const low = [5, 5, 5, 5, 5, 5, 3, 2, 1, 0, 0]
  const high = [5, 5, 5, 5, 5, 5, 5, 4, 3, 2, 0]
  for (let i = 0; i <= 10; i++) {
    assert.deepEqual(damageRange(i), [low[i], high[i]])
    for (const roll of [0, 0.999999]) {
      const g = new Gear()
      g.charge = i
      const lost = g.use(() => roll)!
      assert.equal(g.charge, Math.max(0, i - 5))
      assert.equal(lost.length, roll ? high[i] : low[i])
      assert.equal(new Set(lost).size, lost.length)
      assert.equal(g.load, 5 - lost.length)
      for (const k of lost) assert.ok(!g.installed[k])
    }
  }
})
test('two back-to-back scans break all five parts, repair keeps the load and restores full durability', () => {
  const g = new Gear()
  for (const id of [5, 6, 1, 3, 7]) assert.ok(g.take(partFor(id)))
  assert.equal(g.load, capacity)
  assert.deepEqual(g.use(Math.random), [])
  assert.equal(g.charge, 5)
  assert.equal(g.use(Math.random)!.length, 5)
  assert.equal(g.charge, 0)
  g.tick(75)
  assert.equal(g.charge, 0)
  assert.equal(g.load, 5)
  assert.equal(g.use(Math.random), undefined)
  assert.equal(g.repair().length, 5)
  assert.equal(g.load, 5)
  assert.ok(g.complete)
  assert.equal(g.charge, 10)
  assert.deepEqual(g.use(Math.random), [])
  g.tick(14.99)
  assert.equal(g.charge, 5)
  g.tick(0.01)
  assert.equal(g.charge, 6)
  g.tick(300)
  assert.equal(g.charge, 10)
})
test('overflow allows exchanging a duplicate, partial repairs do not regenerate', () => {
  const g = new Gear()
  for (let i = 0; i < 5; i++) assert.ok(g.take(0))
  assert.equal(g.take(4), false)
  assert.equal(g.load, 10)
  assert.ok(g.discard(0))
  assert.deepEqual(g.spares, [4, 0, 0, 0, 1])
  assert.equal(g.pending, undefined)
  g.use(() => 0)
  g.use(() => 0)
  assert.deepEqual(g.repair(), [0, 4])
  assert.equal(g.load, 5)
  assert.equal(g.canRepair, false)
  g.tick(30)
  assert.equal(g.charge, 0)
  assert.ok(!g.discard(1))
})

test('a working finder takes exactly two spare parts per missing point, with any mix', () => {
  for (const mix of [
    [4, 0, 0, 0, 0],
    [2, 2, 0, 0, 0],
    [0, 1, 1, 1, 1],
  ]) {
    const g = new Gear()
    g.use(() => 0)
    g.tick(45)
    assert.equal(g.charge, 8)
    assert.equal(g.refillCost, 4)
    mix.forEach((n, i) => {
      for (let j = 0; j < n; j++) g.take(i)
    })
    g.take(4)
    assert.ok(g.canRefill)
    assert.ok(g.refill(mix))
    assert.deepEqual(g.spares, [0, 0, 0, 0, 1])
    assert.equal(g.load, 6)
    assert.equal(g.charge, 10)
    assert.equal(g.repaired, 0)
    assert.equal(g.canRefill, false)
    assert.equal(g.refill([0, 0, 0, 0, 0]), false)
    assert.equal(g.refill([0, 0, 0, 0, 1]), false)
  }
})
test('refill never consumes installed pieces, invalid mixes or the unclaimed drop', () => {
  const g = new Gear()
  g.use(() => 0)
  for (let i = 0; i < 5; i++) g.take(0)
  assert.equal(g.take(3), false)
  g.tick(30)
  assert.equal(g.charge, 7)
  assert.equal(g.refillCost, 6)
  assert.equal(g.canRefill, false)
  assert.ok(!g.refill([5, 0, 0, 1, 0]))
  g.tick(15)
  const initial = JSON.stringify(g)
  for (const mix of [
    [4],
    [3, 0, 0, 0, 0],
    [5, 0, 0, 0, 0],
    [3, 0, 0, 1, 0],
    [5, -1, 0, 0, 0],
    [3.5, 0.5, 0, 0, 0],
    [4, 0, 0, 0, 0, 1],
  ]) {
    assert.equal(g.refill(mix), false)
    assert.equal(JSON.stringify(g), initial)
  }
  assert.deepEqual(g.repair(), [])
  assert.equal(g.charge, 8)
  assert.ok(g.refill([4, 0, 0, 0, 0]))
  assert.equal(g.pending, undefined)
  assert.deepEqual(g.spares, [1, 0, 0, 1, 0])
})
test('manual refill discards fractional regeneration time and checks the live price', () => {
  const g = new Gear()
  g.use(() => 0)
  g.take(2)
  g.take(4)
  g.tick(74.9)
  assert.equal(g.refillCost, 2)
  assert.equal(g.refill([0, 0, 1, 0, 1]), true)
  g.use(() => 0)
  g.tick(0.2)
  assert.equal(g.charge, 5)
  assert.equal(g.nextPoint, 15)
})
test('partial repairs require matching parts and only the final piece fills the finder', () => {
  const g = new Gear()
  g.use(() => 0)
  g.tick(49)
  const lost = g.use(() => 0.5)!
  assert.equal(lost.length, 2)
  assert.equal(g.charge, 3)
  const wrong = g.installed.findIndex(Boolean)
  for (let i = 0; i < 4; i++) g.take(wrong)
  assert.deepEqual(g.repair(), [])
  assert.equal(g.canRefill, false)
  g.take(lost[0])
  assert.deepEqual(g.repair(), [lost[0]])
  g.tick(90)
  assert.equal(g.charge, 3)
  assert.ok(!g.complete)
  assert.equal(
    g.use(() => 0),
    undefined,
  )
  g.take(lost[1])
  assert.deepEqual(g.repair(), [lost[1]])
  assert.equal(g.spares[wrong], 4)
  assert.equal(g.load, 9)
  assert.equal(g.repaired, 2)
  assert.equal(g.charge, 10)
  assert.deepEqual(
    g.use(() => 0),
    [],
  )
  assert.equal(g.nextPoint, 15)
})
