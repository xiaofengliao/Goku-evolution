import { buildings, house, zone } from './map.ts'
import { sites, type Point } from './plan.ts'
import { distance } from './encounters.ts'
import type { Orb } from './exploration.ts'

export type ClueKind = 'terrain' | 'building'
export type Clue = { star: number; kind: ClueKind; text: string; anchor: Point }
const terrain = [
  '雪岭',
  '高原',
  '赤岩石林',
  '樱花林',
  '武场草地',
  '风车草原',
  '海岬',
  '溪畔草地',
  '焦土',
  '山湾',
]
const names = [
  '钟亭',
  '三重檐古殿',
  '日轮门',
  '灯笼门',
  '武场战鼓',
  '大风车',
  '灯塔',
  '红瓦小屋',
  '星海研究所',
  '月牙石',
]
const landmarks = [...buildings, house].map((p) => {
  const nearest = sites.reduce((a, b) => (distance(a, p) < distance(b, p) ? a : b))
  return { x: p.x, z: p.z, name: names[sites.indexOf(nearest)] }
})

// The suggested scan centre is public geography, never the star's coordinates.
export function clueFor(star: number, orb: Point, kind: ClueKind): Clue {
  const region = zone(orb.x, orb.z)
  const site = sites[region]
  if (kind === 'terrain')
    return { star, kind, text: site.name + ' · ' + terrain[region], anchor: { x: site.x, z: site.z } }
  const nearest = landmarks.reduce((a, b) => (distance(a, orb) < distance(b, orb) ? a : b))
  return { star, kind, text: '最近的地标是' + nearest.name, anchor: { x: nearest.x, z: nearest.z } }
}

export function rollClue(balls: Orb[], history: Clue[], random: () => number) {
  if (random() >= 1 / 3) return
  const candidates = balls.map((_, i) => i).filter((i) => !balls[i].seen && balls[i].state !== 'collected')
  if (!candidates.length) return
  const fresh = candidates.filter((i) => !history.some((c) => c.star === i))
  const pool = fresh.length ? fresh : candidates
  return pool[Math.floor(random() * pool.length)]
}
