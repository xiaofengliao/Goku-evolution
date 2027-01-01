import assert from 'node:assert/strict'
import test from 'node:test'
import { joystick } from '../src/island/joystick.ts'

function controls() {
  let captured: number | undefined
  const pad = {
    classList: { add() {}, remove() {} },
    getBoundingClientRect: () => ({ left: 10, top: 210, width: 120 }),
    setPointerCapture(id: number) {
      captured = id
    },
    hasPointerCapture(id: number) {
      return captured === id
    },
    releasePointerCapture() {
      captured = undefined
    },
  } as unknown as HTMLElement
  const thumb = { style: { removeProperty() {} } } as unknown as HTMLElement
  const route = [{ x: 8, z: 1 }]
  const stick = joystick(pad, thumb, () => {
    route.length = 0
  })
  function send(
    type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture',
    x = 0,
    z = 0,
    pointerId = 1,
  ) {
    const e = {
      pointerId,
      button: 0,
      preventDefault() {},
      clientX: 70 + x,
      clientY: 270 + z,
    } as PointerEvent
    pad[`on${type}`]!.call(pad, e)
  }
  return { stick, route, send, pad }
}

test('the stick takes over the route and sends the same unit heading for short and long drags', () => {
  const { stick, route, send } = controls()
  send('pointerdown', 4, 4)
  assert.equal(route.length, 0)
  assert.equal(Math.hypot(stick.direction.x, stick.direction.z), 0)
  for (const r of [12, 50, 200]) {
    send('pointermove', r * 0.6, -r * 0.8)
    const { x, z } = stick.direction
    assert.ok(Math.abs(x - 0.6) < 1e-6 && Math.abs(z + 0.8) < 1e-6)
  }
  send('pointermove')
  assert.deepEqual(stick.direction, { x: 0, z: 0 })
})

test('only the captured finger steers, and every interruption releases movement', () => {
  const { stick, send, pad } = controls()
  for (const stop of ['pointerup', 'pointercancel', 'lostpointercapture', 'reset'] as const) {
    send('pointerdown', 32, 0)
    send('pointerdown', -32, 0, 2)
    send('pointermove', 0, 32, 2)
    send('pointerup', 0, 0, 2)
    assert.ok(stick.active && pad.hasPointerCapture(1))
    assert.deepEqual(stick.direction, { x: 1, z: 0 })
    if (stop === 'reset') stick.reset()
    else send(stop)
    send('pointermove', 0, 32)
    assert.ok(!stick.active && !pad.hasPointerCapture(1))
    assert.deepEqual(stick.direction, { x: 0, z: 0 })
  }
})
