import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { AnimationMixer, Box3, Mesh, Vector3, type AnimationClip, type Group } from 'three'

test('the playable model has a stable rest pose and portable motion tracks', async () => {
  // Load the same TS entry and dependency graph as the development exporter.
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const model = await vite.ssrLoadModule('/src/goku/motion.ts')
    const root: Group = model.character()
    const size = new Box3().setFromObject(root, true).getSize(new Vector3())
    assert.ok(size.y > 2.5 && size.y < 2.8)
    let triangles = 0
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      const mesh = node.geometry
      const pos = mesh.getAttribute('position')
      assert.ok(pos.array.every(Number.isFinite))
      assert.equal(pos.count, mesh.getAttribute('color').count)
      assert.ok(mesh.index!.array.every((n: number) => n < pos.count))
      triangles += mesh.index!.count / 3
    })
    assert.ok(triangles > 0 && triangles < 80000)
    const clips: AnimationClip[] = model.motions()
    assert.deepEqual(
      clips.map((c) => c.name),
      ['Guard', 'Run', 'Combo'],
    )
    const mixer = new AnimationMixer(root)
    for (const clip of clips) {
      assert.ok(clip.validate())
      for (const track of clip.tracks) {
        assert.ok(root.getObjectByName(track.name.split('.')[0]))
      }
      mixer.clipAction(clip).play()
      for (let i = 0; i < 36; i++) {
        mixer.setTime((clip.duration * i) / 36)
        const bounds = new Box3().setFromObject(root, true)
        assert.ok(bounds.min.y > -0.01, clip.name + ' sinks through floor at ' + i + ': ' + bounds.min.y)
      }
      mixer.stopAllAction()
    }
  } finally {
    await vite.close()
  }
})
