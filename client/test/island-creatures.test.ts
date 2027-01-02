import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Box3, type Group } from 'three'
import { Navigation } from '../src/island/navigation.ts'
import { immersed } from '../src/island/map.ts'

test('all models animate independently and the eight active species stand on accessible land', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { species, creature } = await vite.ssrLoadModule('/src/island/creatures.ts')
    const { roamLayout } = await vite.ssrLoadModule('/src/island/placements.ts')
    const heights = []
    assert.equal(species.length, 10)
    for (const [index, info] of species.entries()) {
      const actor = creature(index),
        other = creature(index)
      const bbox = (root: Group) => new Box3().setFromObject(root, true)
      const rest = bbox(actor.root)
      assert.ok(Math.abs(rest.min.y) < 1e-5)
      assert.ok(Math.abs(rest.max.y - info.height) < 1e-5)
      heights.push(info.height)
      actor.animate(0.5)
      assert.notDeepEqual(bbox(actor.root), rest)
      assert.deepEqual(bbox(other.root), rest)
    }
    assert.equal(Math.max(...heights), Math.min(...heights) * 2)
    const nav = new Navigation()
    const encounters = roamLayout(nav).wildlife
    assert.equal(encounters.length, 133)
    assert.deepEqual(
      new Set(encounters.map(({ id }: { id: number }) => id)),
      new Set([0, 2, 4, 5, 6, 7, 8, 9]),
    )
    for (const { x, z } of encounters) {
      assert.ok(nav.valid(x, z), [x, z].join(','))
      assert.equal(immersed(x, z), 0)
    }
  } finally {
    await vite.close()
  }
})
