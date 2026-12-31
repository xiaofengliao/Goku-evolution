import * as T from 'three'
import { Sculpt } from './surface'
import { sculptHead } from './head'
import { waist, torso as jacket, sash } from './outfit'
import { upperArm, forearm, thigh, lowerLeg, foot } from './limbs'

export type Limb = {
  arm: T.Group
  elbow: T.Group
  leg: T.Group
  knee: T.Group
  side: number
  ankle?: T.Group
}

// Individual joint groups let the combat controller and the glTF clips
// share pivots. One draw per rigid segment, including the ink outlines.
const parts = new Map<string, T.BufferGeometry>()
export function dressGoku(hips: T.Group, torso: T.Group, head: T.Group, limbs: Limb[]) {
  const mat = new T.MeshBasicMaterial({ vertexColors: true })
  mat.name = 'Goku_Cel'
  const tails: T.Group[] = []
  function attach(parent: T.Group, name: string, draw: (s: Sculpt) => void, unit = 0.001) {
    let geometry = parts.get(name)
    if (!geometry) {
      const s = new Sculpt()
      draw(s)
      geometry = s.geometry(unit)
      parts.set(name, geometry)
    }
    const mesh = new T.Mesh(geometry, mat)
    mesh.castShadow = true
    parent.name = name
    mesh.name = name + '_surface'
    parent.add(mesh)
  }
  function joint(parent: T.Group, x: number, y: number, z = 0) {
    const group = new T.Group()
    group.position.set(x, y, z)
    parent.add(group)
    return group
  }
  hips.position.y = 1.104
  head.position.set(0, 0.927, -0.064)
  attach(head, 'Head', sculptHead, 0.00146)
  attach(torso, 'Spine', jacket)
  attach(hips, 'Hips', waist)
  for (const side of [-1, 1]) {
    const sign = -side
    const suffix = side > 0 ? '_R' : '_L'
    const arm = joint(torso, side * 0.344, 0.597)
    const elbow = joint(arm, 0, -0.401)
    const leg = joint(hips, side * 0.134, -0.012)
    const knee = joint(leg, 0, -0.533)
    const ankle = joint(knee, 0, -0.433)
    const tail = joint(hips, side * 0.018, 0.064, -0.194)
    arm.rotation.z = side * 0.165
    elbow.rotation.x = 0.105
    elbow.rotation.z = -side * 0.082
    leg.rotation.z = side * 0.162
    ankle.rotation.z = -side * 0.162
    ankle.rotation.y = -side * 0.18
    limbs.push({ arm, elbow, leg, knee, ankle, side })
    tails.push(tail)
    attach(arm, 'UpperArm' + suffix, (s) => upperArm(s, sign))
    attach(elbow, 'Forearm' + suffix, (s) => forearm(s, sign))
    attach(leg, 'Thigh' + suffix, (s) => thigh(s, sign))
    attach(knee, 'Shin' + suffix, (s) => lowerLeg(s, sign))
    attach(ankle, 'Foot' + suffix, foot)
    attach(tail, 'Sash' + suffix, (s) => sash(s, sign))
  }
  return (time: number, recoil: number, step: number, dash: number, twist: number) => {
    mat.color.setRGB(1 + recoil * 1.55, 1 - recoil * 0.5, 1 - recoil * 0.57)
    tails.forEach((tail, i) => {
      const leg = limbs[i].leg
      tail.rotation.x = Math.max(0, leg.rotation.x - 0.12) + 0.08 * Math.sin(time * 1.6 + i) - 0.3 * dash
      tail.rotation.z = 0.12 * Math.sin(time * 1.5 + i) + step * 0.27 - twist * 0.38
    })
  }
}
