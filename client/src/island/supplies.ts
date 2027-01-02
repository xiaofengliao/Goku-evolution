import type { Point } from './plan.ts'

export const supplies = {
  marigold: { seconds: 2, name: '金盏花', resource: 'spirit', amount: 6, count: 30 },
  largeMarigold: { seconds: 3, name: '大株金盏花', resource: 'spirit', amount: 12, count: 20 },
  bluegrass: { seconds: 2, name: '蓝晶草', resource: 'ki', amount: 20, count: 25 },
  largeBluegrass: { seconds: 3, name: '大丛蓝晶草', resource: 'ki', amount: 40, count: 20 },
  berry: { seconds: 3, name: '朱果', resource: 'hp', amount: 240, count: 15 },
} as const
export const resourceNames = { spirit: '灵力', ki: '气', hp: '生命' }
export type SupplyKind = keyof typeof supplies
export type Plant = Point & { kind: SupplyKind }
export const supplyKinds = Object.keys(supplies) as SupplyKind[]
export function supplyText(kind: SupplyKind, gain: number = supplies[kind].amount) {
  const { name, resource } = supplies[kind]
  return name + ' · ' + resourceNames[resource] + (gain ? ' +' + gain : '已满')
}
