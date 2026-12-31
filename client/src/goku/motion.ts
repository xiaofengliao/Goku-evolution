import * as T from 'three'
import { Fighter, melee } from '../combat'
import { Rig } from '../rig'
import { tau } from '../shapes'

export function character() {
  const goku = new Rig(new Fighter('hero', 0, 0)).root
  goku.rotation.y = Math.PI
  return goku
}

// Bake the combat controller into portable joint tracks. Running is in-place,
// leaving translation and collision response under the host game's control.
export function motions() {
  function sample(name: string, duration: number, frames: number) {
    const fighter = new Fighter('hero', 0, 0)
    const rig = new Rig(fighter)
    const times: number[] = [],
      heights: number[] = []
    const tracks: T.KeyframeTrack[] = []
    const joints: { node: T.Group; keys: number[] }[] = []
    rig.root.traverse((node) => {
      if (node instanceof T.Group && node !== rig.root) joints.push({ node, keys: [] })
    })
    const dt = duration / frames
    const running = name === 'Run'
    fighter.moving = running
    let start = 0
    const combo = melee.map(({ contact, duration }) => {
      const strike = { start, contact, duration }
      start += duration
      return strike
    })
    for (let i = running ? -frames : 0; i < frames; i++) {
      const t = i * dt
      if (running) fighter.z -= tau / (frames * 2.72)
      if (name === 'Combo') {
        fighter.attack = 0
        for (const [j, hit] of combo.entries()) {
          if (t >= hit.start && t < hit.start + hit.duration) {
            fighter.start(j + 1, hit.contact, hit.duration)
            fighter.attack -= t - hit.start
          }
        }
      }
      rig.animate(fighter, t, dt)
      if (i < 0) continue
      times.push(t)
      heights.push(...rig.root.getObjectByName('Hips')!.position.toArray())
      for (const { node, keys } of joints) keys.push(...node.quaternion.toArray())
    }
    times.push(duration)
    heights.push(...heights.slice(0, 3))
    tracks.push(new T.VectorKeyframeTrack('Hips.position', times, heights))
    for (const { node, keys } of joints) {
      keys.push(...keys.slice(0, 4))
      tracks.push(new T.QuaternionKeyframeTrack(node.name + '.quaternion', times, keys))
    }
    rig.dispose()
    return new T.AnimationClip(name, duration, tracks).optimize()
  }
  return [sample('Guard', tau / 3.3, 60), sample('Run', 0.39, 24), sample('Combo', 1.36, 82)]
}
