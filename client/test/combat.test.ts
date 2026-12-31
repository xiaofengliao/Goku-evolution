import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Battle, emptyInput, distance, radius, type Input } from '../src/combat.ts'

function run(b: Battle, seconds: number, actions: Partial<Input> = {}) {
  const input = { ...emptyInput(), ...actions }
  for (let i = 0; i < Math.round(seconds * 120); i++) b.step(1 / 120, input)
}

test('no damage or timer while waiting for first input', () => {
  const b = new Battle()
  b.cycle()
  run(b, 30)
  assert.equal(b.mode, 'ready')
  assert.equal(b.elapsed, 0)
  assert.equal(b.target, b.enemies[1])
  assert.equal(b.player.hp, 100)
})

test('shot respects lock, deals damage once and cannot be spammed for free', () => {
  const b = new Battle()
  b.cycle()
  const target = b.target!
  run(b, 0.3, { shot: true })
  assert.equal(target.hp, 36)
  assert.equal(b.enemies[0].hp, 55)
  assert.equal(b.shots.length, 0)
  assert.ok(b.energy < 88)
  b.energy = 0
  run(b, 0.4, { shot: true })
  assert.equal(b.events.filter((e) => e.name === 'shot').length, 1)
})

test('holding melee chains two strikes into a heavy finisher', () => {
  const b = new Battle()
  const enemy = b.enemies[0]
  enemy.z = b.player.z - 1.5
  enemy.x = b.player.x
  run(b, 0.8, { punch: true })
  assert.deepEqual(
    b.events.filter((e) => e.name === 'punch').map((e) => e.value),
    [1, 2, 3],
  )
  assert.equal(enemy.hp, 0)
  assert.equal(b.enemies.length, 2)
  assert.equal(b.combo, 3)
})

test('dash and jump can dodge an imminent hit, standing still takes damage', () => {
  for (const action of [{ dash: true }, { jump: true }, {}]) {
    const b = new Battle()
    const enemy = b.enemies[0]
    enemy.z = b.player.z - 1.5
    enemy.x = b.player.x
    enemy.aim = Math.PI
    enemy.windup = 0.25
    b.mode = 'playing'
    run(b, 0.3, action)
    assert.equal(b.player.hp, action.jump || action.dash ? 100 : 91)
    run(b, 1)
    assert.equal(b.player.y, 0)
  }
})

test('arena bounds contain knockback, jumps and repeated dashes', () => {
  const b = new Battle()
  for (let i = 0; i < 50; i++) {
    run(b, 0.1, { x: 1, z: 1, dash: true, jump: true })
    assert.ok(Math.hypot(b.player.x, b.player.z) <= radius + 1e-6)
  }
})

test('enemies can end the run and player input cannot resume a lost game', () => {
  const b = new Battle()
  run(b, 0.1, { z: -1 })
  run(b, 40)
  assert.equal(b.mode, 'lost')
  assert.equal(b.player.hp, 0)
  const elapsed = b.elapsed
  run(b, 1, { punch: true })
  assert.equal(b.elapsed, elapsed)
})

test('can beat all three waves including ranged attackers and the chief', () => {
  const b = new Battle()
  for (let i = 0; i < 120 * 90; i++) {
    const input = emptyInput()
    input.punch = true
    input.jump = b.enemies.some((f) => f.kind !== 'archer' && f.windup > 0 && f.windup < 0.35)
    input.burst = !!b.target && distance(b.target, b.player) < 7
    b.step(1 / 120, input)
    if (b.mode === 'won' || b.mode === 'lost') break
  }
  assert.equal(b.mode, 'won')
  assert.equal(b.kills, 9)
  assert.equal(b.wave, 2)
  assert.equal(b.events.filter((e) => e.name === 'wave').length, 2)
  assert.ok(b.events.some((e) => e.name === 'enemyShot'))
  assert.equal(b.shots.length, 0)
})
