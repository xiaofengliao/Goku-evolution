import test from 'node:test'
import assert from 'node:assert/strict'
import { MathUtils, OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'
import { initialZoom } from '../src/island/view.ts'
import { groundWindow } from '../src/island/pitch.ts'

test('loaded terrain covers the camera edges from the coast to the uplands', () => {
  for (const height of [13.5, 17])
    for (const zoom of [initialZoom, 1, 2.24])
      for (const targetY of [0.9, 4.6, 8.2])
        for (const degrees of [25, 30, 34, 46, 70]) {
          const camera = new OrthographicCamera(-12, 12, height * 0.58, -height * 0.42, 0.1, 95)
          const pitch = MathUtils.degToRad(degrees)
          camera.position.set(0, targetY + 36 * Math.sin(pitch), 36 * Math.cos(pitch))
          camera.lookAt(0, targetY, 0)
          camera.zoom = zoom
          camera.updateProjectionMatrix()
          camera.updateMatrixWorld()
          const { north, south } = groundWindow(camera, pitch, targetY)
          const cast = new Raycaster()
          for (const [edge, level] of [
            [1, -1.9],
            [-1, 7.5],
          ]) {
            cast.setFromCamera(new Vector2(0, edge), camera)
            const hit = cast.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -level), new Vector3())
            assert.ok(hit && hit.z >= -north && hit.z <= south)
            assert.ok(hit.distanceTo(cast.ray.origin) < camera.far)
          }
        }
})
