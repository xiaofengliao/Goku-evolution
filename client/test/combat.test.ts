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
  assert.deepEqual([...b.collected].sort(), [1, 2, 3, 4, 5, 6, 7])
  const rewards = b.events.filter((e) => e.name === 'kill').map((e) => e.value)
  assert.equal(rewards.at(-1), 7)
  assert.deepEqual(rewards.sort(), [0, 0, 1, 2, 3, 4, 5, 6, 7])
  assert.equal(b.wave, 2)
  assert.equal(b.events.filter((e) => e.name === 'wave').length, 2)
  assert.ok(b.events.some((e) => e.name === 'enemyShot'))
  assert.equal(b.shots.length, 0)
})

function closeFight() {
  const b = new Battle()
  const enemy = b.enemies[0]
  enemy.x = b.player.x
  enemy.z = b.player.z - 1.5
  return { b, enemy }
}

test('contact follows the wind-up, pauses both fighters and cannot hit twice', () => {
  const { b, enemy } = closeFight()
  run(b, 0.05, { punch: true })
  assert.equal(enemy.hp, 55)
  assert.equal(b.player.connected, false)
  run(b, 0.033)
  assert.equal(enemy.hp, 39)
  assert.ok(b.stop > 0)
  const { z, hit } = enemy
  const pose = b.player.attack
  run(b, 0.0084)
  assert.equal(enemy.z, z)
  assert.equal(enemy.hit, hit)
  assert.equal(b.player.attack, pose)
  run(b, 0.14)
  assert.ok(enemy.z < z)
  assert.equal(enemy.hp, 39)
})

test('a short tap during recovery chains exactly once, releasing a held button does not', () => {
  for (const tap of [false, true]) {
    const { b } = closeFight()
    run(b, 0.1, { punch: true })
    run(b, 0.04)
    run(b, 1 / 120, { punch: tap })
    run(b, 0.54)
    assert.deepEqual(
      b.events.filter((e) => e.name === 'punch').map((e) => e.value),
      tap ? [1, 2] : [1],
    )
  }
})

test('opener covers the gap without teleporting, and a dodge cancels the pending hit', () => {
  const b = new Battle()
  const from = { x: b.player.x, z: b.player.z }
  run(b, 0.1, { punch: true })
  assert.ok(distance(from, b.player) > 0 && distance(from, b.player) < 3)
  run(b, 0.2, { dash: true, x: -1 })
  run(b, 0.2)
  assert.equal(b.enemies[0].hp, 55)
  assert.ok(!b.events.some((e) => e.name === 'punch'))
})

test('light attacks interrupt guards, but do not cancel the chief’s telegraph', () => {
  for (const kind of ['guard', 'chief'] as const) {
    const { b, enemy } = closeFight()
    enemy.kind = kind
    enemy.windup = 0.42
    run(b, 0.14, { punch: true })
    assert.equal(enemy.hp, 39)
    assert.equal(enemy.windup > 0, kind === 'chief')
  }
})

test('only a late dodge inside a melee attack awards a single counter', () => {
  for (const timing of [0.32, 0.12]) {
    const { b, enemy } = closeFight()
    b.energy = 40
    enemy.aim = Math.PI
    enemy.windup = timing
    run(b, 0.21, { dash: true })
    assert.ok(b.player.z > 6.5)
    assert.equal(b.counter > 0, timing === 0.12)
    assert.equal(Math.floor(b.energy), timing === 0.12 ? 56 : 41)
    run(b, 0.015, { punch: true })
    run(b, 0.35)
    assert.equal(b.player.hp, 100)
    assert.equal(enemy.hp, timing === 0.12 ? 23 : 39)
    assert.equal(b.counter, 0)
    run(b, 0.017, { punch: true })
    run(b, 0.34)
    assert.equal(enemy.hp, timing === 0.12 ? 7 : 23)
  }
})

test('KO preserves a visible airborne body, then removes it without repeated kills', () => {
  const { b, enemy } = closeFight()
  run(b, 0.8, { punch: true })
  assert.deepEqual(b.fallen, [enemy])
  assert.equal(b.enemies.includes(enemy), false)
  run(b, 0.2)
  assert.ok(enemy.y > 0)
  run(b, 1)
  assert.equal(b.fallen.length, 0)
  assert.equal(b.kills, 1)
})

test('timed dodges and melee attacks can defeat the chief without spending energy', () => {
  const b = new Battle()
  let perfect = false
  for (let i = 0; i < 120 * 45; i++) {
    const input = emptyInput()
    input.punch = true
    const boss = b.enemies.find((f) => f.kind === 'chief')
    input.dash = !!boss && boss.windup > 0 && boss.windup < 0.15
    b.step(1 / 120, input)
    if (b.counter > 0) perfect = true
    if (b.mode === 'won' || b.mode === 'lost') break
  }
  assert.ok(perfect)
  assert.equal(b.mode, 'won')
})

test('the first opponent drops the four-star ball only once and retry starts empty', () => {
  const { b, enemy } = closeFight()
  assert.equal(enemy.orb, 4)
  run(b, 1, { punch: true })
  assert.deepEqual([...b.collected], [4])
  run(b, 2)
  assert.equal(b.events.filter((e) => e.name === 'kill' && e.value === 4).length, 1)
  assert.equal(new Battle().collected.size, 0)
})
