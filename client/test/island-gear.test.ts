import test from 'node:test'
import assert from 'node:assert/strict'
import { Gear, capacity, partFor } from '../src/island/gear.ts'

test('the device starts complete, weighs nothing and has four equally probable damage counts', () => {
  for (let i = 0; i < 4; i++) {
    for (const roll of [i / 4, (i + 1) / 4 - 1e-6]) {
      const g = new Gear()
      assert.ok(g.complete)
      assert.equal(g.load, 0)
      const broken = g.use(() => roll)!
      assert.equal(broken.length, i + 1)
      assert.equal(new Set(broken).size, i + 1)
      assert.ok(broken.every((k) => !g.installed[k]))
      assert.equal(g.load, 0)
      assert.equal(
        g.use(() => 0),
        undefined,
      )
      assert.equal(g.broken, i + 1)
      assert.deepEqual(g.repair(), [])
    }
  }
})
test('five spares cover any single scan. Repair consumes one matching spare per broken component', () => {
  for (const roll of [0, 0.25, 0.5, 0.9999]) {
    const g = new Gear()
    for (const id of [5, 6, 1, 3, 7]) assert.ok(g.take(partFor(id)))
    assert.equal(capacity, 5)
    assert.equal(g.load, 5)
    const lost = g.use(() => roll)!
    assert.equal(g.load, 5)
    assert.ok(g.canRepair)
    assert.deepEqual(g.repair(), lost.sort())
    assert.ok(g.complete)
    assert.equal(g.repaired, lost.length)
    assert.equal(g.load, 5 - lost.length)
    assert.deepEqual(
      g.spares,
      [0, 1, 2, 3, 4].map((k) => (lost.includes(k) ? 0 : 1)),
    )
    assert.ok(!g.canRepair)
    assert.ok(g.use(() => 0))
  }
})
test('a partial match cannot repair. A full pack can trade a duplicate for the missing spare', () => {
  const g = new Gear()
  const lost = g.use(() => 0.25)!
  for (let i = 0; i < 5; i++) assert.ok(g.take(lost[0]))
  assert.equal(g.take(lost[1]), false)
  assert.equal(g.load, 5)
  assert.equal(g.canRepair, false)
  const before = JSON.stringify(g)
  assert.deepEqual(g.repair(), [])
  assert.equal(JSON.stringify(g), before)
  assert.ok(g.discard(lost[0]))
  assert.equal(g.pending, undefined)
  assert.equal(g.load, 5)
  assert.deepEqual(g.repair(), lost.sort())
  assert.equal(g.load, 3)
})
test('pending drops never create a sixth slot and do not survive the next scan', () => {
  const g = new Gear()
  for (let i = 0; i < 5; i++) g.take(0)
  assert.equal(g.take(1), false)
  assert.equal(g.take(3), false)
  assert.equal(g.pending, 3)
  g.use(() => 0)
  assert.equal(g.pending, undefined)
  assert.equal(g.load, 5)
  g.take(2)
  g.repair()
  assert.deepEqual(g.spares, [4, 0, 1, 0, 0])
  assert.equal(g.pending, undefined)
  assert.equal(g.load, 5)
})
