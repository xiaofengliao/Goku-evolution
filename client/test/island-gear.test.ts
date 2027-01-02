import test from 'node:test'
import assert from 'node:assert/strict'
import { Gear, partFor, parts } from '../src/island/gear.ts'

test('the device starts complete and rolls one to four different failures with equal probability', () => {
  for (let i = 0; i < 4; i++) {
    for (const roll of [i / 4, (i + 1) / 4 - 1e-6]) {
      const g = new Gear()
      assert.ok(g.complete)
      const broken = g.use(() => roll)!
      assert.equal(broken.length, i + 1)
      assert.equal(new Set(broken).size, i + 1)
      assert.ok(broken.every((k) => g.needs(k)))
      assert.equal(g.use(() => 0), undefined)
      assert.equal(g.broken, i + 1)
      assert.equal(g.repaired, 0)
    }
  }
})

test('each matching drop fixes one failure immediately, in any order, without changing scan history', () => {
  const g = new Gear()
  const lost = g.use(() => 0.5)!
  const history = [...lost]
  for (const [i, part] of [...lost].reverse().entries()) {
    assert.ok(!g.complete)
    assert.ok(g.install(part))
    assert.ok(!g.needs(part))
    assert.ok(!g.install(part))
    assert.equal(g.repaired, i + 1)
  }
  assert.ok(g.complete)
  assert.deepEqual(lost, history)
  assert.ok(g.use(() => 0))
  assert.ok(!g.complete)
  assert.equal(g.broken, 4)
  assert.equal(g.repaired, 3)
})

test('unneeded and duplicate drops cannot be saved for a future scan', () => {
  const g = new Gear()
  for (const { monster } of parts) assert.ok(!g.install(partFor(monster)))
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(g.use(() => 0), [0])
    assert.ok(!g.install(partFor(2)))
    assert.ok(!g.install(partFor(6)))
    assert.ok(g.needs(0))
    assert.ok(g.install(partFor(5)))
    assert.ok(!g.install(partFor(5)))
    assert.ok(g.complete)
  }
  assert.equal(g.repaired, 2)
})
