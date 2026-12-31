import assert from 'node:assert/strict'
import { test } from 'node:test'
import { angle, Battle, distance, emptyInput, radius, turn, type Input, type Point } from '../src/combat.ts'

const tick = 1 / 120
function advance(b: Battle, ticks: number, keys: Partial<Input> = {}) {
  const input = { ...emptyInput(), ...keys }
  for (let i = 0; i < ticks; i++) b.step(tick, input)
}

function aligned(yaw: number, expected: number) {
  const error = (Math.abs(turn(yaw, expected)) * 180) / Math.PI
  assert.ok(error < 1, `facing off by ${error} degrees`)
}

test('all eight travel directions turn the player, even when an enemy is pinned', () => {
  for (const x of [-1, 0, 1])
    for (const z of [-1, 0, 1]) {
      if (!x && !z) continue
      const b = new Battle()
      b.cycle()
      const start = { ...b.player }
      advance(b, 30, { x, z })
      assert.ok(distance(start, b.player) > 1)
      aligned(b.player.yaw, Math.atan2(x, -z))
      aligned(b.player.yaw, angle(start, b.player))
      assert.ok(b.freeMovement)
    }
})

test('reversing, switching target and releasing the stick do not immediately swing the camera', () => {
  const b = new Battle()
  advance(b, 28, { x: -1 })
  b.cycle()
  advance(b, 28, { x: 1 })
  aligned(b.player.yaw, Math.PI / 2)
  advance(b, 14)
  assert.ok(b.freeMovement)
  aligned(b.player.yaw, Math.PI / 2)
  advance(b, 80)
  assert.ok(!b.freeMovement)
  aligned(b.player.yaw, angle(b.player, b.target!))
})

test('jumping keeps the last travel heading until landing', () => {
  const b = new Battle()
  advance(b, 24, { x: -1, jump: true })
  advance(b, 32)
  assert.ok(b.player.y > 0)
  aligned(b.player.yaw, -Math.PI / 2)
  assert.ok(b.freeMovement)
})

test('a side dash faces its route but a neutral backstep faces the opponent', () => {
  const b = new Battle()
  const start: Point = { ...b.player }
  advance(b, 16, { x: 1, dash: true })
  assert.equal(b.backstep, false)
  aligned(b.player.yaw, angle(start, b.player))
  const close = new Battle()
  const enemy = close.enemies[0]
  enemy.x = close.player.x
  enemy.z = close.player.z - 1.6
  close.player.yaw = Math.PI / 2
  const origin = { ...close.player }
  advance(close, 16, { dash: true })
  assert.equal(close.backstep, true)
  aligned(close.player.yaw, angle(close.player, enemy))
  aligned(close.player.yaw + Math.PI, angle(origin, close.player))
})

test('pushing straight into the rim stops the gait and glancing along it faces the tangent', () => {
  const b = new Battle()
  b.player.x = radius
  b.player.z = 0
  advance(b, 22, { x: 1 })
  assert.equal(b.player.moving, false)
  advance(b, 28, { x: 1, z: 1 })
  const from = { ...b.player }
  advance(b, 1, { x: 1, z: 1 })
  assert.ok(b.player.moving)
  assert.ok(Math.abs(turn(b.player.yaw, angle(from, b.player))) < 0.04)
})

test('a full reversal aligns the shot and the actual projectile hits the selected enemy', () => {
  const b = new Battle()
  const target = b.enemies[0]
  target.x = b.player.x
  b.locked = true
  advance(b, 28, { z: 1 })
  aligned(b.player.yaw, Math.PI)
  advance(b, 8, { shot: true })
  assert.equal(b.shots.length, 1)
  const s = b.shots[0]
  aligned(Math.atan2(s.vx, -s.vz), angle(b.player, target))
  aligned(b.player.yaw, angle(b.player, target))
  advance(b, 50)
  assert.equal(target.hp, target.maxHp - 19)
})

test('a punch turns from running away into a lunge and the trail follows it', () => {
  const b = new Battle()
  const target = b.enemies[0]
  target.z = b.player.z - 4
  target.x = b.player.x
  advance(b, 24, { z: 1 })
  advance(b, 1, { punch: true })
  const trail = b.events.find((e) => e.name === 'rush')
  assert.ok(trail)
  aligned(trail.yaw, angle(b.player, target))
  advance(b, 34)
  assert.equal(target.hp, target.maxHp - 16)
  aligned(b.player.yaw, angle(b.player, target))
})

test('a buffered side dodge retains its direction across hit-stop', () => {
  const b = new Battle()
  b.mode = 'playing'
  b.stop = 0.066
  advance(b, 1, { x: 1, dash: true })
  advance(b, 22)
  aligned(b.player.yaw, Math.PI / 2)
  assert.equal(b.dashDir.x, 1)
  assert.equal(b.dashDir.z, 0)
})

test('a released punch allows movement out of recovery without an extra attack', () => {
  const b = new Battle()
  b.enemies[0].z = b.player.z - 1.6
  b.enemies[0].x = b.player.x
  advance(b, 1, { punch: true })
  advance(b, 29, { x: 1 })
  assert.ok(b.freeMovement)
  assert.ok(b.player.moving)
  assert.equal(b.events.filter((e) => e.name === 'punch').length, 1)
  advance(b, 17, { x: 1 })
  aligned(b.player.yaw, Math.PI / 2)
})

test('sustained fire keeps aim between shots while allowing guarded steps', () => {
  const b = new Battle()
  b.locked = true
  const x = b.player.x
  advance(b, 9, { shot: true, x: 1 })
  for (let i = 0; i < 70; i++) {
    advance(b, 1, { shot: true, x: 1 })
    assert.ok(Math.abs(turn(b.player.yaw, angle(b.player, b.target!))) < 0.1)
  }
  assert.ok(b.player.x > x + 1)
  assert.equal(b.events.filter((e) => e.name === 'shot').length, 2)
})
