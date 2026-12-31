import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { createServer } from 'vite'

test('the gait viewer replays the measured joints and compares turns at equal speed', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { sample, cases, metrics, bones, replay, joints, delta } = (await vite.ssrLoadModule(
      '/scripts/gait/sample.ts',
    )) as typeof import('../scripts/gait/sample.ts')
    const { character } = await vite.ssrLoadModule('/src/goku/motion.ts')
    const root = character()
    const nodes = bones(root)
    assert.ok(Math.abs(delta(Math.PI - 0.05, -Math.PI + 0.05) - 0.1) < 1e-8)

    for (const [i, spec] of cases.entries()) {
      const clip = sample(i)
      assert.equal(clip.length, spec.duration + 1)
      const data = metrics(clip)
      for (const [k, frame] of clip.entries()) {
        assert.ok(frame.pose.every(Number.isFinite))
        assert.equal(frame.tick, k)
        assert.ok(frame.landings >= 0 && frame.landings <= 2)
        const prev = clip[Math.max(0, k - 1)]
        const lengths = frame.toes.map((p, j) => p.distanceTo(prev.toes[j]))
        assert.ok(Math.abs(data[k].slowToe - (100 * Math.min(...lengths)) / frame.leg) < 1e-7)
        if (k % 12 === 0 || k === 37 || k === spec.duration) {
          replay(nodes, frame.pose)
          for (const [j, name] of joints.entries()) {
            const position = root.getObjectByName(name).getWorldPosition(new Vector3())
            assert.ok(position.distanceTo(frame.points[j]) < 1e-6, spec.name + ' ' + k + ' ' + name)
          }
        }
      }
    }

    const keyboard = sample(4),
      curve = sample(5)
    const turn = (clip: typeof curve) =>
      clip.slice(37).reduce((sum, f, j) => sum + delta(clip[j + 36].heading, f.heading), 0)
    // Integrate both 120 Hz steps. A chord between display frames cuts the bend.
    const length = (clip: typeof curve) => clip.at(-1)!.travel - clip[36].travel
    assert.ok(Math.abs(turn(keyboard) + 2 * Math.PI) < 1e-6)
    assert.ok(Math.abs(turn(curve) - turn(keyboard)) < 1e-6)
    assert.ok(Math.abs(length(keyboard) - length(curve)) < 1e-6)
    assert.ok(sample(1, true)[36].dx < 0)
  } finally {
    await vite.close()
  }
})
