/// <reference types="vite/client" />
import { waterMaterial } from './stream'
import { heroScale } from './scale'
import * as T from 'three'
import Tiles from './tiles.worker?worker&inline'
import { paint, elevations, span, steps, gap } from './surface'
import type { Point } from './map'

const { abs, floor } = Math
interface Prepared extends Point {
  bitmap: ImageBitmap
  heights: Float32Array
}
function tile(x: number, z: number, feet: T.Vector3, water: T.ShaderMaterial, ready?: Prepared) {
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
     offsets=(position.xz-feet.xz)/${heroScale};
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
  if (heights.some((y) => y < 0)) {
    const surface = new T.Mesh(geo, water)
    surface.raycast = () => {}
    surface.renderOrder = 1
    mesh.add(surface)
  }
  return mesh
}
// Keep only the visible terrain and a small rolling margin. The worker is
// bundled into the offline HTML. Initial loads, preview jumps and browsers
// without OffscreenCanvas always have a synchronous fallback.
export function terrain(feet: T.Vector3) {
  const water = waterMaterial()
  const group = new T.Group(),
    cache = new Map<number, ReturnType<typeof tile>>()
  const key = (x: number, z: number) => 4096 * z + x
  function add(x: number, z: number, ready?: Prepared) {
    const mesh = tile(x, z, feet, water, ready)
    cache.set(key(x, z), mesh)
    group.add(mesh)
  }
  let worker: Worker | undefined,
    busy = false
  const center = { x: 0, z: 0 }
  // While the cloud charges keep the current view and warm the landing site.
  // Never paint every tile between them on the main thread.
  let destination: Point | undefined
  let preload = 33
  function retained(x: number, z: number) {
    const near = (p: Point) => abs(p.x - x) < 51 && abs(p.z - z) < preload + span / 2 + 6
    return near(center) || (!!destination && near(destination))
  }
  function prefetch() {
    if (!worker || busy) return
    const focus = destination ?? center
    let distance = Infinity,
      next: Point | undefined
    for (let j = floor((focus.z - preload) / span); j <= floor((focus.z + preload) / span); j++)
      for (let i = floor((focus.x - 33) / span); i <= floor((focus.x + 33) / span); i++) {
        const x = i * span,
          z = j * span
        const d = Math.max(abs(focus.x - x - span / 2), abs(focus.z - z - span / 2))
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
        if (cache.has(key(x, z)) || !retained(x + span / 2, z + span / 2)) data.bitmap.close()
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
  function update(
    p: Point,
    { north, south }: { north: number; south: number },
    halfWidth: number,
    landing?: Point,
  ) {
    // Center the tile cache on the visible ground, which shifts north at low pitches.
    destination = landing && { x: landing.x, z: landing.z + (south - north) / 2 }
    center.x = p.x
    center.z = p.z + (south - north) / 2
    preload = Math.max(33, (north + south) / 2 + 10)
    for (let j = floor((p.z - north) / span); j <= floor((p.z + south) / span); j++) {
      for (let i = floor((p.x - halfWidth) / span); i <= floor((p.x + halfWidth) / span); i++) {
        const x = i * span,
          z = j * span
        if (!cache.has(key(x, z))) add(x, z)
      }
    }
    for (const [id, mesh] of cache) {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
      const c = mesh.geometry.boundingSphere!.center
      if (retained(c.x, c.z)) continue
      group.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.map?.dispose()
      mesh.material.dispose()
      cache.delete(id)
    }
    prefetch()
  }
  return { group, update, time: water.uniforms.time }
}
