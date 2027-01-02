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
test('two back-to-back scans break all five parts, repair preserves mass and durability', () => {
  const g = new Gear()
  for (const id of [5, 6, 4, 9, 2]) assert.ok(g.take(partFor(id)))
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
  g.tick(14.99)
  assert.equal(g.charge, 0)
  g.tick(0.01)
  assert.equal(g.charge, 1)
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
