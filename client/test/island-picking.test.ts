import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { ScenePick } from '../src/island/picking.ts'

const ray = new T.Raycaster(new T.Vector3(0, 0, 10), new T.Vector3(0, 0, -1))
function actor(x: number, z = 0) {
  const body = new T.Mesh(new T.SphereGeometry(0.4))
  body.position.set(x, 0, z)
  body.rotation.y = Math.PI / 2
  body.updateMatrixWorld()
  return body
}
const orb = { kind: 'orb', index: 0 } as const
const monster = { kind: 'monster', index: 1 } as const

test('a direct hit beats an assisted pick in either order, with depth breaking direct ties', () => {
  const a = actor(0, 0)
  const b = actor(0.54, 1)
  const c = actor(0, 1)
  for (const first of [true, false]) {
    const pick = new ScenePick(ray, 12, 40, false)
    if (first) pick.consider(orb, a, a.position, 0.4)
    pick.consider(monster, b, b.position, 0.4, 4)
    if (!first) pick.consider(orb, a, a.position, 0.4)
    assert.deepEqual(pick.target, orb)
    pick.consider(monster, c, c.position, 0.4)
    assert.deepEqual(pick.target, monster)
  }
})

test('only recent motion behind a running monster gets extra tolerance, with a limit at high zoom', () => {
  const pickAt = (x: number, pixels: number, speed = 0) => {
    const obj = actor(x)
    const pick = new ScenePick(ray, 12, pixels, false)
    pick.consider(monster, obj, obj.position, 0.4, speed)
    return pick.target
  }
  assert.equal(pickAt(0.95, 40), undefined)
  assert.deepEqual(pickAt(0.95, 40, 4.2), monster)
  assert.equal(pickAt(-0.95, 40, 4.2), undefined)
  assert.equal(pickAt(0.95, 100, 4.2), undefined)
})

test('a nearby body wins over a passing trail and hidden objects cannot be picked through the ground', () => {
  const pick = new ScenePick(ray, 11, 40, false)
  const behind = actor(0, -3)
  pick.consider(orb, behind, behind.position, 0.4)
  assert.equal(pick.target, undefined)
  const a = actor(0.89),
    b = actor(-0.48)
  pick.consider(monster, a, a.position, 0.4, 4.2)
  pick.consider(orb, b, b.position, 0.4)
  assert.deepEqual(pick.target, orb)
})

test('touch gets a larger minimum hit area and the halo alone never counts as a direct hit', () => {
  const a = actor(1)
  a.add(actor(-1))
  a.updateMatrixWorld()
  for (const touch of [false, true]) {
    const pick = new ScenePick(ray, 12, 20, touch)
    pick.consider(orb, a, a.position, 0.4)
    assert.deepEqual(pick.target, touch ? orb : undefined)
  }
})
