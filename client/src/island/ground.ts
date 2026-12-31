/// <reference types="vite/client" />
import * as T from 'three'
import Tiles from './tiles.worker?worker&inline'
import { paint, elevations, span, steps, gap } from './surface'
import type { Point } from './map'

const { abs, floor } = Math
interface Prepared extends Point {
  bitmap: ImageBitmap
  heights: Float32Array
}
function tile(x: number, z: number, feet: T.Vector3, ready?: Prepared) {
  const canvas = document.createElement('canvas')
  if (ready) {
    // Copy to the same orientation as the synchronous CanvasTexture path.
    canvas.width = ready.bitmap.width
    canvas.height = ready.bitmap.height
    canvas.getContext('2d', { alpha: false })!.drawImage(ready.bitmap, 0, 0)
    ready.bitmap.close()
  } else paint(canvas, x, z)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const geo = new T.PlaneGeometry(span, span, steps, steps).rotateX(-Math.PI / 2)
  geo.translate(x + span / 2, 0, z + span / 2)
  const p = geo.attributes.position,
    normal = geo.attributes.normal
  const heights = ready?.heights ?? elevations(x, z)
  const dir = new T.Vector3()
  for (let j = 0; j <= steps; j++)
    for (let i = 0; i <= steps; i++) {
      const k = (j + 1) * (steps + 3) + i + 1,
        a = j * (steps + 1) + i
      p.setY(a, heights[k])
      dir
        .set(heights[k - 1] - heights[k + 1], 2 * gap, heights[k - steps - 3] - heights[k + steps + 3])
        .normalize()
      normal.setXYZ(a, dir.x, dir.y, dir.z)
    }
  const material = new T.MeshLambertMaterial({ map: texture })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.feet = { value: feet }
    shader.vertexShader =
      'varying vec2 offsets; uniform vec3 feet;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
     #include <begin_vertex>
     offsets=position.xz-feet.xz;
    `,
      )
    shader.fragmentShader =
      'varying vec2 offsets;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
     #include <color_fragment>
     float d=dot(offsets,offsets);
     diffuseColor.rgb*=1.-.63*exp(-d*5.);
    `,
      )
  }
  const mesh = new T.Mesh(geo, material)
  mesh.receiveShadow = true
  return mesh
}
// Keep only the visible terrain and a small rolling margin. The worker is
// bundled into the offline HTML. Initial loads, preview jumps and browsers
// without OffscreenCanvas always have a synchronous fallback.
export function terrain(feet: T.Vector3) {
  const group = new T.Group(),
    cache = new Map<number, ReturnType<typeof tile>>()
  const key = (x: number, z: number) => 100 * z + x
  function add(x: number, z: number, ready?: Prepared) {
    const mesh = tile(x, z, feet, ready)
    cache.set(key(x, z), mesh)
    group.add(mesh)
  }
  let worker: Worker | undefined,
    busy = false
  const center = { x: 0, z: 0 }
  function prefetch() {
    if (!worker || busy) return
    let distance = 45,
      next: Point | undefined
    for (let j = floor((center.z - 33) / span); j <= floor((center.z + 33) / span); j++)
      for (let i = floor((center.x - 33) / span); i <= floor((center.x + 33) / span); i++) {
        const x = i * span,
          z = j * span
        const d = Math.max(abs(center.x - x - span / 2), abs(center.z - z - span / 2))
        if (d >= distance || cache.has(key(x, z))) continue
        distance = d
        next = { x, z }
      }
    if (next) {
      busy = true
      worker.postMessage(next)
    }
  }
  if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined') {
    try {
      worker = new Tiles()
      worker.onmessage = ({ data }: MessageEvent<Prepared>) => {
        const { x, z } = data
        busy = false
        if (cache.has(key(x, z)) || abs(center.x - x - span / 2) > 50 || abs(center.z - z - span / 2) > 50)
          data.bitmap.close()
        else add(x, z, data)
        prefetch()
      }
      worker.onerror = () => {
        worker?.terminate()
        worker = undefined
      }
    } catch {
      worker = undefined
    }
  }
  function update(p: Point) {
    Object.assign(center, p)
    for (let j = floor((p.z - 21) / span); j <= floor((p.z + 19) / span); j++) {
      for (let i = floor((p.x - 18) / span); i <= floor((p.x + 18) / span); i++) {
        const x = i * span,
          z = j * span
        if (!cache.has(key(x, z))) add(x, z)
      }
    }
    for (const [id, mesh] of cache) {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
      const c = mesh.geometry.boundingSphere!.center
      if (abs(c.x - p.x) < 51 && abs(c.z - p.z) < 51) continue
      group.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.map?.dispose()
      mesh.material.dispose()
      cache.delete(id)
    }
    prefetch()
  }
  return { group, update }
}
