import * as T from 'three'
import { height, seed } from './map'
import { sizeBag } from './scale'

// The two lobes of each wing pivot together along the body.
export function butterflies(scene: T.Scene) {
  const geometry = new T.SphereGeometry(1, 8, 6)
  const mounts = [
    [1.96, -1.42],
    [6.38, 4.12],
    [-5.5, -1.74],
    [-12.9, 1.82],
    [-18.9, 7.2],
    [14, 3.44],
    [4, 10.24],
    [2, -10.2],
    [-9, -9.52],
  ]
  const nextSize = sizeBag(seed(73))
  const bodies = mounts.map(([x, z], i) => {
    const group = new T.Group()
    const mat = new T.MeshBasicMaterial({ color: [0xffdb48, 0xfffaf2, 0xff9445][i % 3] })
    const wings = [-1, 1].map((side) => {
      const pivot = new T.Group()
      for (const [dx, dz, s] of [
        [0.09, 0.02, 0.092],
        [0.058, -0.064, 0.066],
      ]) {
        const lobe = new T.Mesh(geometry, mat)
        lobe.position.set(side * dx, 0, dz)
        lobe.scale.set(s, 0.021, s * 0.71)
        pivot.add(lobe)
      }
      group.add(pivot)
      return pivot
    })
    group.scale.setScalar(nextSize())
    scene.add(group)
    return { x, z, wings, group }
  })
  return (time: number) => {
    for (const [i, { x, z, wings, group }] of bodies.entries()) {
      const a = i * 5 + time * (1.1 + 0.08 * i)
      const u = x + 0.78 * Math.cos(a),
        v = z + 0.56 * Math.sin(a)
      group.position.set(u, 0.64 + height(u, v) + 0.22 * Math.sin(a * 2.7), v)
      group.rotation.y = -a
      wings[0].rotation.z = -(wings[1].rotation.z = 0.4 + 0.89 * Math.cos(time * 25 + i))
    }
  }
}
