import assert from 'node:assert/strict'
import test from 'node:test'
import { joystick } from '../src/island/joystick.ts'

function controls() {
  const held = new Set<string>()
  const pad = {
    classList: { add: (s: string) => held.add(s), remove: (s: string) => held.delete(s) },
    style: {},
    getBoundingClientRect: () => ({ width: 120 }),
  } as unknown as HTMLElement
  const thumb = { style: { removeProperty() {} } } as unknown as HTMLElement
  let takeovers = 0
  const stick = joystick(pad, thumb, () => takeovers++)
  return { stick, pad, shown: () => held.has('held'), count: () => takeovers }
}
const touch = (clientX = 104, clientY = 310, pointerId = 1, pointerType = 'touch') =>
  ({ clientX, clientY, pointerId, pointerType, button: 0 }) as PointerEvent
Object.assign(globalThis, { innerWidth: 844, innerHeight: 390 })

test('only a touch in the left lower area reveals the stick and taps do not take over the route', () => {
  const { stick, pad, shown, count } = controls()
  for (const p of [touch(600), touch(120, 120), touch(100, 310, 1, 'mouse')]) {
    stick.start(p)
    assert.ok(!shown())
  }
  stick.start(touch())
  assert.ok(shown())
  assert.equal(pad.style.left, '104px')
  assert.equal(pad.style.top, '310px')
  stick.steer(touch(108, 314))
  assert.ok(!stick.active)
  stick.release(touch())
  assert.ok(!shown())
  assert.equal(count(), 0)
})

test('short and long drags share one speed with the origin at each new touch', () => {
  const { stick, count } = controls()
  for (const x of [104, 265]) {
    stick.start(touch(x))
    for (const r of [12, 50, 200]) {
      stick.steer(touch(x + r * 0.6, 310 - r * 0.8))
      assert.ok(Math.abs(stick.direction.x - 0.6) < 1e-6 && Math.abs(stick.direction.z + 0.8) < 1e-6)
    }
    stick.steer(touch(x))
    assert.deepEqual(stick.direction, { x: 0, z: 0 })
    stick.release(touch(x))
  }
  assert.equal(count(), 2)
})

test('only the held finger steers and every interruption hides the stick and clears its direction', () => {
  const { stick, shown } = controls()
  for (const finish of [() => stick.release(touch()), stick.reset]) {
    stick.start(touch())
    stick.steer(touch(136))
    stick.start(touch(72, 310, 2))
    stick.steer(touch(104, 342, 2))
    stick.release(touch(104, 310, 2))
    assert.ok(stick.active && shown())
    assert.deepEqual(stick.direction, { x: 1, z: 0 })
    finish()
    stick.steer(touch(104, 342))
    assert.ok(!stick.active && !shown())
    assert.deepEqual(stick.direction, { x: 0, z: 0 })
  }
})
