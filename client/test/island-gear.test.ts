import test from 'node:test'
import assert from 'node:assert/strict'
import { Gear, damageRange, capacity, partFor, recharge } from '../src/island/gear.ts'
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
  g.tick(29.99)
  assert.equal(g.charge, 5)
  g.tick(0.01)
  assert.equal(g.charge, 6)
  g.tick(300)
  assert.equal(g.charge, 10)
})
test('a full power scan takes 150 seconds to regenerate in 30-second steps', () => {
  const g = new Gear()
  g.use(() => 0)
  for (let point = 5; point < 10; point++) {
    assert.equal(g.nextPoint, 30)
    g.tick(29.99)
    assert.equal(g.charge, point)
    assert.equal(g.nextPoint, 1)
    g.tick(0.01)
  }
  assert.equal(g.charge, 10)
  assert.equal(g.nextPoint, 0)
})
test('overflow allows exchanging a duplicate, incomplete sets cannot be spent', () => {
  const g = new Gear()
  for (let i = 0; i < 5; i++) assert.ok(g.take(0))
  assert.equal(g.take(4), false)
  assert.equal(g.load, 10)
  assert.ok(g.discard(0))
  assert.deepEqual(g.spares, [4, 0, 0, 0, 1])
  assert.equal(g.pending, undefined)
  g.use(() => 0)
  g.use(() => 0)
  assert.deepEqual(g.repair(), [])
  assert.deepEqual(g.spares, [4, 0, 0, 0, 1])
  assert.equal(g.repaired, 0)
  assert.equal(g.load, 5)
  assert.equal(g.canRepair, false)
  g.tick(30)
  assert.equal(g.charge, 0)
  assert.ok(!g.discard(1))
})

test('any mix of spares can fill the remaining durability at two per point', () => {
  for (const mix of [
    [4, 0, 0, 0, 0],
    [2, 2, 0, 0, 0],
    [0, 1, 1, 1, 1],
  ]) {
    const g = new Gear()
    g.use(() => 0)
    g.tick(3 * recharge)
    assert.equal(g.charge, 8)
    assert.equal(g.missingCharge, 2)
    mix.forEach((n, i) => {
      for (let j = 0; j < n; j++) g.take(i)
    })
    g.take(4)
    assert.ok(g.canRefill)
    assert.equal(g.refillLimit, 4)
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
  g.tick(2 * recharge)
  assert.equal(g.charge, 7)
  assert.equal(g.refillLimit, 4)
  assert.equal(g.canRefill, true)
  assert.ok(!g.refill([5, 0, 0, 1, 0]))
  g.tick(recharge)
  const initial = JSON.stringify(g)
  for (const mix of [
    [4],
    [0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0],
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
test('reaching maximum durability resets the automatic regeneration timer', () => {
  const g = new Gear()
  g.use(() => 0)
  g.take(2)
  g.take(4)
  g.tick(5 * recharge - 0.1)
  assert.equal(g.refillLimit, 2)
  assert.equal(g.refill([0, 0, 1, 0, 1]), true)
  g.use(() => 0)
  g.tick(0.2)
  assert.equal(g.charge, 5)
  assert.equal(g.nextPoint, recharge)
})
test('repair requires every broken part even if the pack holds plenty of other spares', () => {
  const g = new Gear()
  g.use(() => 0)
  g.tick(3 * recharge + 4)
  const lost = g.use(() => 0.5)!
  assert.equal(lost.length, 2)
  assert.equal(g.charge, 3)
  const wrong = g.installed.findIndex(Boolean)
  for (let i = 0; i < 4; i++) g.take(wrong)
  assert.deepEqual(g.repair(), [])
  assert.equal(g.canRefill, false)
  g.take(lost[0])
  assert.equal(g.canRepair, false)
  assert.equal(g.canRefill, false)
  const before = JSON.stringify(g)
  assert.deepEqual(g.repair(), [])
  assert.equal(g.refill(g.spares.map((n) => (n > 1 ? 2 : 0))), false)
  assert.equal(JSON.stringify(g), before)
  g.tick(90)
  assert.equal(g.charge, 3)
  assert.ok(!g.complete)
  assert.equal(
    g.use(() => 0),
    undefined,
  )
  g.take(lost[1])
  assert.equal(g.canRepair, true)
  assert.deepEqual(g.repair(), lost.sort())
  assert.equal(g.canRepair, false)
  assert.deepEqual(g.repair(), [])
  assert.equal(g.spares[lost[0]], 0)
  assert.equal(g.spares[lost[1]], 0)
  assert.equal(g.spares[wrong], 4)
  assert.equal(g.load, 9)
  assert.equal(g.repaired, 2)
  assert.equal(g.charge, 10)
  assert.deepEqual(
    g.use(() => 0),
    [],
  )
  assert.equal(g.nextPoint, recharge)
})

test('choose two or four spares independently of the deficit and preserve the running timer', () => {
  const g = new Gear()
  g.use(() => 0)
  g.tick(recharge - 2)
  g.take(1)
  assert.equal(g.canRefill, false)
  g.take(4)
  assert.equal(g.canRefill, true)
  assert.equal(g.refillLimit, 2)
  for (const i of [1, 2, 2]) g.take(i)
  assert.equal(g.refillLimit, 4)
  assert.ok(g.refill([0, 1, 0, 0, 1]))
  assert.deepEqual(g.spares, [0, 1, 2, 0, 0])
  assert.equal(g.charge, 6)
  assert.equal(g.refillLimit, 2)
  assert.equal(g.nextPoint, 2)
  g.tick(2)
  assert.equal(g.charge, 7)
  g.take(0)
  assert.ok(g.refill([1, 1, 2, 0, 0]))
  assert.equal(g.charge, 9)
  assert.equal(g.spareCount, 0)
  assert.ok(!g.canRefill)
})

test('a stale selection cannot overfill charge, spend unused spares or consume the pending drop', () => {
  const g = new Gear()
  g.use(() => 0)
  for (const i of [0, 0, 0, 0, 0, 3]) g.take(i)
  assert.equal(g.refillLimit, 4)
  g.tick(4 * recharge)
  assert.equal(g.charge, 9)
  assert.equal(g.refillLimit, 2)
  assert.ok(!g.refill([4, 0, 0, 0, 0]))
  assert.equal(g.spares[0], 5)
  assert.equal(g.pending, 3)
  assert.ok(g.refill([2, 0, 0, 0, 0]))
  assert.equal(g.charge, 10)
  assert.equal(g.pending, undefined)
  assert.equal(g.refillLimit, 0)
  assert.ok(!g.refill([2, 0, 0, 0, 0]))
  assert.deepEqual(g.spares, [3, 0, 0, 1, 0])
})
