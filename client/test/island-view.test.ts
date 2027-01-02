import test from 'node:test'
import assert from 'node:assert/strict'
import { OrthographicCamera, Vector3 } from 'three'
import { floor, spawn } from '../src/island/map.ts'
import { focusHeight, inFrame, viewport, orbHeight, initialZoom, minZoom } from '../src/island/view.ts'

test('object visibility matches the rendered camera at all pitches and zoom limits', () => {
  assert.equal(initialZoom, 0.55 * 1.22 * 1.22)
  assert.ok(minZoom < initialZoom)
  for (const [width, height] of [
    [24, 13.5],
    [8, 17],
    [25, 11],
  ]) {
    for (const degrees of [25, 30, 70]) {
      const pitch = (degrees * Math.PI) / 180
      for (const zoom of [minZoom, initialZoom, 2.24]) {
        const view = viewport(width, height, zoom, pitch)
        const camera = new OrthographicCamera(-width / 2, width / 2, height * 0.58, -height * 0.42, 0.1, 350)
        camera.zoom = zoom
        const y = focusHeight(spawn)
        camera.position.set(spawn.x, y + 90 * Math.sin(pitch), spawn.z + 90 * Math.cos(pitch))
        camera.lookAt(spawn.x, y, spawn.z)
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        for (let i = 0; i < 250; i++) {
          const x = spawn.x + Math.sin(i * 73.42) * view.halfX * 1.1
          const z = spawn.z + (Math.cos(i * 1.03) * view.halfY * 1.4) / view.sin
          const point = new Vector3(x, floor(x, z) + orbHeight, z).project(camera)
          assert.equal(inFrame(view, spawn, y, { x, z }), Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1)
        }
      }
    }
  }
})
