import * as T from 'three'
import { floor, midX, midZ } from './map'
// The overhead camera sees dozens of terrain tiles at once. Use the island's
// public terrain colours on a coarse relief mesh instead of baking distant
// high-resolution tiles just for this brief shot.
export function islandRelief(base: HTMLCanvasElement, scale: number) {
  const width = base.width / scale,
    height = base.height / scale
  const geo = new T.PlaneGeometry(width, height, width / 5, height / 5).rotateX(-Math.PI / 2)
  geo.translate(midX, 0, midZ)
  const points = geo.attributes.position
  for (let i = 0; i < points.count; i++) points.setY(i, Math.max(0, floor(points.getX(i), points.getZ(i))))
  geo.computeVertexNormals()
  const texture = new T.CanvasTexture(base)
  texture.colorSpace = T.SRGBColorSpace
  return new T.Mesh(geo, new T.MeshLambertMaterial({ map: texture }))
}
