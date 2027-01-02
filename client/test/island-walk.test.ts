import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3, type Mesh } from 'three'
import { createServer } from 'vite'
import type { Walker } from '../src/island/walker.ts'
import type { Gait as IslandGait } from '../src/island/gait.ts'
import { heroScale } from '../src/island/scale.ts'
import { spawn, point } from '../src/island/plan.ts'
import { floor, shrine } from '../src/island/map.ts'

function bootReader(avatar: Walker, ground: number) {
  const boots = ['L', 'R'].map((s) => avatar.root.getObjectByName('Foot_' + s + '_surface') as Mesh)
  const vertex = new Vector3()
  return () =>
    boots.map((mesh) => {
      const position = mesh.geometry.getAttribute('position')
      let clearance = Infinity
      for (let i = 0; i < position.count; i++) {
        vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
        clearance = Math.min(clearance, vertex.y - ground)
      }
      // The sole's middle rises at push-off. The toe should stay planted.
      const toe = new Vector3(0, -0.137, -0.27).applyMatrix4(mesh.matrixWorld)
      return { clearance, toe }
    })
}

// Exercise the actual Three.js joints, not just the requested ankle positions.
test('island footwork', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { Walker: Avatar } = await vite.ssrLoadModule('/src/island/walker.ts')
    const { Pace } = await vite.ssrLoadModule('/src/island/pace.ts')
    const { Gait } = await vite.ssrLoadModule('/src/island/gait.ts')
    const dt = 1 / 120

    await t.test(
      'a short tap lifts one boot while keeping the other planted, then stops at the target',
      () => {
        const pace = new Pace(),
          gait: IslandGait = new Gait()
        gait.yaw = 0
        const p = { x: spawn.x - 2.9 + 9.3, z: spawn.z - 1.04 + 0 }
        const stopZ = p.z - 0.24
        gait.update(p, 0, 0, 0)
        const start = gait.feet.map((f) => ({ ...f }))
        let peak = 0,
          frames = 0
        for (let i = 0; i < 80; i++) {
          const d = pace.distance(p, 0, -1, p.z - stopZ, dt)
          p.z -= d
          gait.update(p, 0, -d, dt, p.z - stopZ)
          if (d > 0) {
            frames++
            const offset = gait.feet.map((f, j) => Math.hypot(f.x - start[j].x, f.z - start[j].z))
            assert.ok(Math.min(...offset) < 0.00001)
            peak = Math.max(peak, gait.feet[0].y - 0.19, gait.feet[1].y - 0.19)
          }
        }
        assert.ok(frames > 12 && frames < 40)
        assert.ok(peak > 0.05)
        assert.equal(p.z, stopZ)
        for (const foot of gait.feet)
          assert.ok(Math.abs(foot.y - 0.19) < 0.001 && Math.abs(foot.z - p.z) < 0.001)
      },
    )

    await t.test('tapping again before a foot lands still lets both feet take steps', () => {
      for (const [on, off] of [
        [2, 4],
        [6, 6],
        [10, 15],
        [16, 12],
      ]) {
        const pace = new Pace(),
          gait: IslandGait = new Gait(),
          p = { x: spawn.x - 2.9 + 9.3, z: spawn.z - 1.04 + 0.3 }
        gait.yaw = 0
        const peak = [0, 0]
        for (let i = 0; i < 240; i++) {
          const pressed = i % (on + off) < on
          const d = pace.distance(p, 0, pressed ? -1 : 0, Infinity, dt)
          if (!pressed) assert.equal(d, 0)
          p.z -= d
          gait.update(p, 0, -d, dt)
          for (const [j, foot] of gait.feet.entries()) {
            assert.ok(Math.abs(foot.z - p.z) < 0.5)
            peak[j] = Math.max(peak[j], foot.y - 0.19)
          }
        }
        assert.ok(peak.every((y) => y > 0.025))
      }
    })

    await t.test('stride length and cadence rise together with speed and do not depend on frame rate', () => {
      for (const hz of [30, 60, 120]) {
        const lengths: number[] = []
        for (const speed of [2.76, 4, 6.5]) {
          const gait = new Gait(),
            p = { x: spawn.x - 2.9 + 0, z: spawn.z - 1.04 + 0 }
          gait.yaw = -Math.PI / 2
          const landings: number[] = []
          for (let i = 0; i < hz * 3; i++) {
            p.x += speed / hz
            gait.update(p, speed / hz, 0, 1 / hz)
            if (gait.touchdown) landings.push(gait.touchdown.x)
          }
          const gaps = landings.slice(3).map((x, i) => x - landings[i + 2])
          assert.ok(gaps.length >= 4)
          assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.01)
          lengths.push(gaps.reduce((a, b) => a + b, 0) / gaps.length)
        }
        const [wet, jog, sprint] = lengths
        assert.ok(wet < jog && jog < sprint)
        assert.ok(2.76 / wet < 4 / jog && 4 / jog < 6.5 / sprint)
      }
    })

    await t.test('scaled boots plant in map coordinates and report splashes at the actual step', () => {
      const avatar: Walker = new Avatar(heroScale)
      const p = { x: spawn.x - 2.9 + 6.54, z: spawn.z - 1.04 + -2.6 }
      assert.equal(avatar.root.scale.x, 5 / 6)
      const read = bootReader(avatar, floor(p.x, p.z))
      avatar.update(p, 0, 0, 0, 0)
      let hits = 0
      for (let i = 1; i <= 160; i++) {
        const d = 4 * dt
        p.x += d
        const hit = avatar.update(p, d, 0, dt, i * dt)
        avatar.root.updateMatrixWorld(true)
        const feet = read()
        assert.ok(feet.some((f) => Math.abs(f.clearance) < 0.01))
        if (hit) {
          hits++
          assert.ok(Math.abs(hit.y - floor(hit.x, hit.z)) < 1e-6)
          assert.ok(
            ['L', 'R'].some((side) => {
              const ankle = avatar.root.getObjectByName('Foot_' + side)!.getWorldPosition(new Vector3())
              return Math.hypot(ankle.x - hit.x, ankle.z - hit.z) < 0.001
            }),
          )
        }
      }
      assert.ok(hits >= 6 && hits <= 9)
    })

    await t.test('flat-ground boot vertices stay close to the floor and contact points stay put', () => {
      // Use a level section of the foundation as a test plane without navigation.
      const avatar: Walker = new Avatar(),
        p = { x: spawn.x - 2.9 + 6.42, z: spawn.z - 1.04 + -2.6 }
      const read = bootReader(avatar, floor(p.x, p.z))
      avatar.update(p, 0, 0, dt, 0)
      avatar.root.updateMatrixWorld(true)
      let last = read(),
        still = 0,
        near = 0,
        slide = 0
      for (const f of last) assert.ok(f.clearance >= 0 && f.clearance < 0.01)
      for (let i = 1; i <= 160; i++) {
        p.x += 4 * dt
        avatar.update(p, 4 * dt, 0, dt, i * dt)
        avatar.root.updateMatrixWorld(true)
        const now = read()
        assert.ok(Math.min(now[0].clearance, now[1].clearance) < 0.01, 'walking needs ground contact')
        for (const [j, foot] of now.entries()) {
          assert.ok(foot.clearance >= -0.001)
          if (i > 24 && foot.clearance < 0.03 && last[j].clearance < 0.03) {
            const diff = foot.toe.distanceTo(last[j].toe)
            near++
            slide += diff
            if (diff < 0.00001) still++
          }
        }
        last = now
      }
      assert.ok(still > 120)
      assert.ok(slide / (near * dt) < 0.4)
    })

    await t.test('accelerating and braking to a nearby destination always leave a boot on the ground', () => {
      const avatar: Walker = new Avatar()
      // Replay the 5.52-tile dash, including the last slow step and the recovery.
      for (const hz of [90, 120]) {
        const p = { x: spawn.x - 2.9 + 6.54, z: spawn.z - 1.04 + -2.6 },
          end = p.x + 5.52
        const pace = new Pace(),
          read = bootReader(avatar, floor(p.x, p.z))
        avatar.reset()
        avatar.update(p, 0, 0, 0, 0)
        let peak = 0
        for (let i = 1; i <= hz * 1.6; i++) {
          const d = pace.distance(p, 1, 0, end - p.x, 1 / hz)
          p.x += d
          peak = Math.max(peak, d * hz)
          avatar.update(p, d, 0, 1 / hz, i / hz, end - p.x)
          avatar.root.updateMatrixWorld(true)
          const [a, b] = read()
          const gap = Math.min(a.clearance, b.clearance)
          assert.ok(gap >= -0.001 && gap < 0.01, `support gap ${gap} at ${i}/${hz}`)
        }
        assert.ok(Math.abs(peak - 6.5) < 1e-6)
        assert.equal(p.x, end)
        assert.ok(read().every((foot) => foot.clearance < 0.01))
      }
    })

    await t.test('key release brings the rear boot level without retracting the front boot', () => {
      const avatar: Walker = new Avatar()
      const ankles = ['L', 'R'].map((side) => avatar.root.getObjectByName('Foot_' + side)!)
      const positions = () => ankles.map((ankle) => new Vector3().setFromMatrixPosition(ankle.matrixWorld).x)
      for (const speed of [4, 6.5]) {
        let planted = 0,
          airborne = 0
        // Sample a whole stride, including both sides of each weight transfer.
        for (let release = 48; release <= 120; release += 4) {
          const p = { x: spawn.x - 2.9 + 6.54, z: spawn.z - 1.04 + -2.6 },
            pace = new Pace(speed)
          const read = bootReader(avatar, floor(p.x, p.z))
          avatar.reset()
          avatar.update(p, 0, 0, 0, 0)
          for (let i = 1; i <= release; i++) {
            const d = pace.distance(p, 1, 0, Infinity, dt)
            p.x += d
            avatar.update(p, d, 0, dt, i * dt)
          }
          avatar.root.updateMatrixWorld(true)
          const start = positions(),
            front = start[0] > start[1] ? 0 : 1,
            rear = 1 - front
          if (start[front] < p.x + 0.15) continue
          const contact = read()[front]
          const anchored = Math.abs(contact.toe.y - floor(p.x, p.z)) < 0.001
          if (anchored) planted++
          else airborne++
          const stop = avatar.root.position.clone()
          for (let j = 1; j <= 36; j++) {
            avatar.update(p, 0, 0, dt, (release + j) * dt)
            avatar.root.updateMatrixWorld(true)
            const boots = read()
            assert.ok(boots.some((boot) => Math.abs(boot.clearance) < 0.01))
            assert.ok(positions()[front] >= start[front] - 0.001, 'front ankle retreated')
            if (anchored) assert.ok(boots[front].toe.distanceTo(contact.toe) < 0.001)
            assert.equal(avatar.root.position.distanceTo(stop), 0)
          }
          const end = positions()
          assert.ok(end[rear] > start[rear] + 0.2)
          assert.ok(Math.abs(end[rear] - end[front]) < 0.001, 'ankles must finish side by side')
          assert.ok(read().every((boot) => Math.abs(boot.clearance) < 0.01))
        }
        assert.ok(planted && airborne, 'cover both planted and airborne leading feet')
      }
    })

    await t.test('releasing mid-pass sets the swing foot down without a second lift', () => {
      const avatar: Walker = new Avatar()
      for (const ticks of [123, 158]) {
        const p = { x: spawn.x - 2.9 + 6.7, z: spawn.z - 1.04 + -2.6 },
          pace = new Pace(4)
        avatar.reset()
        avatar.update(p, 0, 0, 0, 0)
        const read = bootReader(avatar, floor(p.x, p.z))
        for (let i = 1; i <= ticks; i++) {
          const d = pace.distance(p, 1, 0, Infinity, dt)
          p.x += d
          avatar.update(p, d, 0, dt, i * dt)
        }
        avatar.root.updateMatrixWorld(true)
        const start = read()
        const support = start[0].clearance < start[1].clearance ? 0 : 1
        assert.ok(start[1 - support].clearance > 0.05)
        let contacts = 0
        for (let i = 1; i <= 40; i++) {
          if (avatar.update(p, 0, 0, dt, (ticks + i) * dt)) contacts++
          avatar.root.updateMatrixWorld(true)
          const boots = read()
          assert.ok(boots[support].toe.distanceTo(start[support].toe) < 1e-5)
          if (contacts) assert.ok(boots.every((b) => b.clearance < 0.01))
        }
        assert.equal(contacts, 1)
        const [left, right] = ['L', 'R'].map((s) =>
          avatar.root.getObjectByName('Foot_' + s)!.getWorldPosition(new Vector3()),
        )
        assert.ok(Math.abs(left.x - right.x) < 0.001)
      }
    })

    for (const scale of [1, heroScale])
      await t.test(
        `about-faces transfer weight without sliding or crossing either boot at scale ${scale}`,
        () => {
          const avatar: Walker = new Avatar(scale)
          const feet = ['L', 'R'].map((s) => avatar.root.getObjectByName('Foot_' + s)!)
          const hips = avatar.root.getObjectByName('Hips')!
          const toes = () => feet.map((foot) => new Vector3(0, -0.137, -0.27).applyMatrix4(foot.matrixWorld))
          function check(hz: number, sign: number, hold: number, start: number, speed: number) {
            const p = { x: spawn.x - 2.9 + 9.3 - sign * 1.5, z: spawn.z - 1.04 + -2.6 },
              pace = new Pace(speed)
            avatar.reset()
            avatar.update(p, 0, 0, 0, 0)
            const first = Math.round(start * hz)
            const interval = Math.round(hold * hz)
            let prev = toes(),
              last = first,
              contacts = 0
            for (let i = 0; i < first + 4 * interval; i++) {
              const j = i - first
              const direction = j < 0 || Math.floor(j / interval) % 2 ? sign : -sign
              const d = pace.distance(p, direction, 0, Infinity, 1 / hz) * direction
              p.x += d
              const landed = avatar.update(p, d, 0, 1 / hz, (i + 1) / hz)
              avatar.root.updateMatrixWorld(true)
              const now = toes()
              if (j >= 0) {
                if (landed) {
                  assert.ok((i + 1 - last) / hz >= 0.045, 'two contacts too close together')
                  last = i + 1
                  contacts++
                }
                const right = new Vector3().setFromMatrixColumn(hips.matrixWorld, 0).normalize()
                const ankles = feet.map((f) => new Vector3().setFromMatrixPosition(f.matrixWorld))
                for (const pair of [ankles, now]) {
                  assert.ok(pair[1].clone().sub(pair[0]).dot(right) > 0.12 * scale, 'feet crossed')
                }
                assert.ok(
                  now.some((toe, k) => Math.abs(toe.y - 0.19) < 0.001 && toe.distanceTo(prev[k]) < 1e-5),
                  `no fixed ground contact at ${i}, hz=${hz}, sign=${sign}, hold=${hold}, start=${start}`,
                )
                if ((j + 1) % interval === 0) {
                  assert.ok(-Math.sin(avatar.root.rotation.y) * direction > 0.98, 'did not finish turning')
                }
              }
              prev = now
            }
            assert.ok(contacts >= 8, 'each reversal should have a weight transfer and exit step')
          }

          // Vary the side, gait phase and length of time each key is held.
          for (const hz of [90, 120]) {
            for (const sign of [-1, 1]) {
              for (const hold of [0.25, 0.4]) {
                for (const start of [0.53, 0.6, 0.69, 0.78]) check(hz, sign, hold, start, 4)
                // At full speed turn earlier to stay on the same flat patch.
                for (const start of [0.48, 0.55, 0.6]) check(hz, sign, hold, start, 6.5)
              }
            }
          }
        },
      )

    await t.test('rapid left/right turns unwind, including a key-up before the transfer', () => {
      const avatar: Walker = new Avatar()
      for (const release of [4, 13, 21, 30]) {
        const p = { x: spawn.x - 2.9 + 8.05, z: spawn.z - 1.04 + -2.6 },
          pace = new Pace(4)
        avatar.reset()
        avatar.update(p, 0, 0, 0, 0)
        const turns: number[] = []
        for (let i = 0; i < 72 + 4 * 30 + release + 60; i++) {
          const j = i - 72
          const dir = j < 0 ? 1 : j >= 4 * 30 + release ? 0 : Math.floor(j / 30) % 2 ? 1 : -1
          const d = pace.distance(p, dir, 0, Infinity, dt) * dir
          p.x += d
          avatar.update(p, d, 0, dt, (i + 1) * dt)
          if (j >= 0 && j < 120 && j % 30 === 29) turns.push(avatar.root.rotation.y)
        }
        // A full spin can face the correct direction at every endpoint.
        for (let i = 2; i < turns.length; i++) assert.ok(Math.abs(turns[i] - turns[i - 2]) < 0.1)
        const [left, right] = ['L', 'R'].map((side) =>
          avatar.root.getObjectByName('Foot_' + side)!.getWorldPosition(new Vector3()),
        )
        assert.ok(Math.abs(left.x - right.x) < 0.001 && left.z - right.z > 0.3)
        assert.ok(Math.sin(avatar.root.rotation.y) > 0.99)
      }
    })

    await t.test('both ankles and hips settle on the same line after a tap, turn or reversal', () => {
      const avatar: Walker = new Avatar()
      const joints = ['Foot_L', 'Foot_R', 'Hips'].map((name) => avatar.root.getObjectByName(name)!)
      for (const hz of [90, 120]) {
        const p = { x: spawn.x - 2.9 + 9.3, z: spawn.z - 1.04 + -1.5 },
          pace = new Pace()
        avatar.reset()
        let time = 0
        for (const [angle, duration] of [
          [0, 0.53],
          [Math.PI, 0.18],
          [Math.PI / 4, 0.04],
          [-Math.PI / 2, 0.3],
        ]) {
          const x = -Math.sin(angle),
            z = -Math.cos(angle)
          for (let i = 0; i < (duration + 0.4) * hz; i++) {
            const moving = i < duration * hz
            const d = pace.distance(p, moving ? x : 0, moving ? z : 0, Infinity, 1 / hz)
            p.x += d * x
            p.z += d * z
            avatar.update(p, d * x, d * z, 1 / hz, (time += 1 / hz))
          }
          const [left, right, hips] = joints.map((joint) => joint.getWorldPosition(new Vector3()))
          const forward = new Vector3(x, 0, z)
          assert.ok(Math.abs(left.dot(forward) - right.dot(forward)) < 0.001)
          assert.ok(Math.abs(hips.dot(forward) - right.dot(forward)) < 0.001)
          assert.ok(Math.abs((right.x - left.x) * z - (right.z - left.z) * x) > 0.3, 'keep lateral spacing')
        }
      }
    })

    await t.test('arm swing stays compact at a walk and opens up at speed', () => {
      const avatar: Walker = new Avatar()
      const arm = avatar.root.getObjectByName('UpperArm_R')!
      for (const speed of [4, 6.5]) {
        const p = { x: spawn.x - 2.9 + 6.54, z: spawn.z - 1.04 + -2.6 },
          pace = new Pace(speed)
        avatar.reset()
        const angles: number[] = []
        for (let i = 1; i <= 125; i++) {
          const d = pace.distance(p, 1, 0, Infinity, dt)
          p.x += d
          avatar.update(p, d, 0, dt, i * dt)
          if (i > 45) angles.push(arm.rotation.x)
        }
        const span = ((Math.max(...angles) - Math.min(...angles)) * 180) / Math.PI
        assert.ok(
          speed === 6.5 ? span > 48 && span < 63 : span > 30 && span < 42,
          'upper arm arc in degrees: ' + span,
        )
      }
    })

    await t.test('turning during a fast step keeps the planted leg within reach', () => {
      const avatar: Walker = new Avatar()
      for (const angle of [-Math.PI / 3, Math.PI / 4, Math.PI / 2]) {
        const p = { x: spawn.x - 2.9 + 9.3, z: spawn.z - 1.04 + -2.6 },
          pace = new Pace(),
          read = bootReader(avatar, floor(p.x, p.z))
        avatar.reset()
        avatar.update(p, 0, 0, 0, 0)
        for (let i = 1; i <= 70; i++) {
          const yaw = i < 41 ? 0 : angle
          const x = -Math.sin(yaw),
            z = -Math.cos(yaw)
          const d = pace.distance(p, x, z, Infinity, dt)
          p.x += x * d
          p.z += z * d
          avatar.update(p, x * d, z * d, dt, i * dt)
          avatar.root.updateMatrixWorld(true)
          assert.ok(read().some((boot) => Math.abs(boot.clearance) < 0.01))
        }
      }
    })

    await t.test('the supporting knee extends while the opposite leg swings through', () => {
      const avatar: Walker = new Avatar()
      const legs = ['L', 'R'].map((side) => ({
        knee: avatar.root.getObjectByName('Shin_' + side)!,
        ankle: avatar.root.getObjectByName('Foot_' + side)!,
      }))
      const foot = new Vector3(),
        free = new Vector3()
      const toe = new Vector3(),
        heel = new Vector3()
      for (const speed of [2.76, 4]) {
        avatar.reset()
        const p = { x: spawn.x - 2.9 + 9.3, z: spawn.z - 1.04 + 0.3 }
        const ground = floor(p.x, p.z)
        const passes = [0, 0]
        const rolls = [0, 0]
        for (let i = 1; i * speed * dt < 5.35; i++) {
          const d = speed * dt
          p.z -= d
          avatar.update(p, 0, -d, dt, i * dt)
          if (i * d < 1.5) continue
          avatar.root.updateMatrixWorld(true)
          for (const [j, leg] of legs.entries()) {
            const other = legs[1 - j]
            foot.setFromMatrixPosition(leg.ankle.matrixWorld)
            free.setFromMatrixPosition(other.ankle.matrixWorld)
            toe.set(0, -0.137, -0.27).applyMatrix4(leg.ankle.matrixWorld)
            heel.set(0, -0.137, 0.106).applyMatrix4(leg.ankle.matrixWorld)
            if (Math.abs(toe.y - ground) > 0.001) continue
            // The opposite boot passes under the hips while this foot carries weight.
            if (free.y > ground + 0.21 && Math.abs(free.z - p.z) < 0.14) {
              const flex = (-leg.knee.rotation.x * 180) / Math.PI
              assert.ok(flex > 3 && flex < 16, 'support should be nearly straight without locking')
              assert.ok(-other.knee.rotation.x > Math.PI / 4, 'swinging leg should fold')
              passes[j]++
            }
            if (heel.y > ground + 0.06 && foot.z > p.z && free.z < p.z) rolls[j]++
          }
        }
        assert.ok(
          passes.every((n) => n >= 3),
          'both legs should take weight',
        )
        assert.ok(
          rolls.every((n) => n >= 3),
          'each heel should rise before toe-off',
        )
      }
    })

    await t.test('direction changes, a stop on the stairs, and reset leave no stale step', () => {
      const avatar: Walker = new Avatar(),
        p = { x: shrine.x - 0.45, z: shrine.z + 3.54 }
      let time = 0
      for (const dx of [0.02, -0.02, 0]) {
        for (let j = 0; j < 45; j++) {
          p.x += dx
          avatar.update(p, dx, 0, dt, (time += dt))
        }
        if (dx) assert.ok(-Math.sin(avatar.root.rotation.y) * Math.sign(dx) > 0.99)
      }
      const before = avatar.root.position.clone()
      for (let j = 0; j < 30; j++) avatar.update(p, 0, 0, dt, (time += dt))
      assert.equal(avatar.root.position.distanceTo(before), 0)
      assert.equal(avatar.root.position.y, floor(p.x, p.z))
      avatar.reset()
      avatar.update({ x: spawn.x - 2.9 + 3, z: spawn.z - 1.04 + 1.05 }, 0, 0, dt, time)
      assert.ok(Math.abs(avatar.root.rotation.y - (Math.PI - 0.45)) < 0.001)
    })

    await t.test('pace brakes on reversal and honours water and sprint limits', () => {
      const pace = new Pace()
      for (let i = 0; i < 50; i++)
        pace.distance({ x: spawn.x - 2.9 + 3, z: spawn.z - 1.04 + 1 }, 1, 0, Infinity, dt)
      assert.equal(
        pace.distance({ x: spawn.x - 2.9 + 3, z: spawn.z - 1.04 + 1 }, 1, 0, Infinity, dt),
        6.5 * dt,
      )
      assert.equal(pace.distance(point(322, 181), 1, 0, Infinity, dt), 6.5 * 0.69 * dt)
      assert.ok(pace.distance(point(322, 181), -1, 0, Infinity, dt) < 1.5 * dt)
      assert.equal(pace.distance(point(322, 181), 0, 0, Infinity, dt), 0)
    })
  } finally {
    await vite.close()
  }
})
