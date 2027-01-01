import * as T from 'three'
import { kid, type Expression } from '../goku/kid'
import { creature } from './creatures'

// The cover, portraits and manga panels all use the actual game meshes.
export function pose(mood: Expression) {
  const actor = kid(mood)
  const joint = (name: string) => actor.getObjectByName(name)!
  const left = joint('UpperArm_L'),
    right = joint('UpperArm_R'),
    head = joint('Head'),
    hips = joint('Hips')
  const elbow = joint('Forearm_L'),
    other = joint('Forearm_R')
  const spine = joint('Spine')
  const hands = (x: number, out: number, bend: number) => {
    left.rotation.set(x, 0, -out, 'ZXY')
    right.rotation.set(x, 0, out, 'ZXY')
    elbow.rotation.x = other.rotation.x = bend
  }
  joint('Thigh_L').rotation.z = -0.2
  joint('Thigh_R').rotation.z = 0.2
  switch (mood) {
    case 'cheer':
      actor.rotation.y -= 0.52
      hips.rotation.z = -0.22
      head.rotation.set(0.053, 0.23, 0.08)
      left.rotation.set(0.44, 0, -2.21, 'ZXY')
      elbow.rotation.x = 0.24
      right.rotation.set(-0.1, 0, 1.02, 'ZXY')
      other.rotation.x = 0.51
      joint('Thigh_L').rotation.set(1.36, 0.11, -0.49)
      joint('Shin_L').rotation.x = -1.23
      joint('Foot_L').rotation.x = 0.28
      joint('Thigh_R').rotation.set(-0.12, 0, 0.44)
      joint('Shin_R').rotation.x = -0.76
      joint('Sash_R').rotation.z = 1.17
      joint('Sash_L').rotation.z = 0.49
      joint('PowerPole').rotation.z = 0.88
      joint('Tail0').rotation.y = -0.94
      joint('Tail0').rotation.x = 0.39
      break
    case 'oops':
      head.rotation.z = -0.19
      spine.rotation.x = -0.15
      left.rotation.z = -2.1
      elbow.rotation.x = -1.95
      break
    case 'laugh':
      hands(0.68, 1.97, 0.75)
      head.rotation.x = 0.12
      break
    case 'wish':
      hands(0.81, -0.35, 1.35)
      elbow.rotation.z = 0.68
      other.rotation.z = -0.68
      head.rotation.x = -0.12
      break
    case 'focus':
      hands(0.75, 0.21, 1.72)
      head.rotation.y = 0.15
      actor.rotation.y -= 0.46
      break
    case 'hungry':
      hands(0.76, 0.55, 1.64)
      break
  }
  return actor
}
export function studio(renderer: T.WebGLRenderer) {
  const cache = new Map<string, string>()
  function render(key: string, build: () => T.Group, size: number, half: number, y: number) {
    if (!cache.has(key)) {
      const figure = build()
      const stage = new T.Scene()
      const sun = new T.DirectionalLight(0xfff4da, 2.12)
      sun.position.set(-4, 6, 5)
      stage.add(figure, sun, new T.HemisphereLight(0xfffaff, 0xc5bdfe, 1.67))
      const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 22)
      camera.position.set(0, y, 8)
      renderer.setSize(size, size, false)
      renderer.render(stage, camera)
      cache.set(key, renderer.domElement.toDataURL())
      // The bestiary owns both materials on creature clones. Only the kid's
      // vertex-color material is unique to this portrait.
      if (figure.name === 'KidGoku') {
        const mesh = figure.getObjectByName('Head_surface') as T.Mesh<T.BufferGeometry, T.Material>
        mesh.material.dispose()
      }
    }
    return cache.get(key)!
  }
  return {
    portrait: () => render('icon', () => kid(), 224, 0.502, 2.038),
    art: (mood: Expression) =>
      render(
        mood,
        () => pose(mood),
        mood === 'cheer' ? 1024 : 768,
        mood === 'cheer' ? 1.56 : 1.02,
        mood === 'cheer' ? 1.53 : 1.975,
      ),
    monster: (id: number) =>
      render(
        'enemy' + id,
        () => {
          const model = creature(id).root
          model.rotation.y = -0.48
          model.rotation.x = 0.17
          const box = new T.Box3().setFromObject(model, true)
          const scale = 1.86 / Math.max(...box.getSize(new T.Vector3()).toArray().slice(0, 2))
          model.scale.multiplyScalar(scale)
          model.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale)
          return model
        },
        144,
        1,
        0,
      ),
  }
}
