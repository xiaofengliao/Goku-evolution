import type { Point } from './plan.ts'

export const harvestSeconds = 3
export const supplies = {
  marigold: { name: '金盏花', resource: 'spirit', amount: 3, count: 30 },
  largeMarigold: { name: '大株金盏花', resource: 'spirit', amount: 6, count: 20 },
  bluegrass: { name: '蓝晶草', resource: 'ki', amount: 10, count: 25 },
  largeBluegrass: { name: '大丛蓝晶草', resource: 'ki', amount: 20, count: 20 },
  berry: { name: '朱果', resource: 'hp', amount: 120, count: 15 },
} as const
export const resourceNames = { spirit: '灵力', ki: '气', hp: '生命' }
export type SupplyKind = keyof typeof supplies
export type Plant = Point & { kind: SupplyKind }
export const supplyKinds = Object.keys(supplies) as SupplyKind[]
export function supplyText(kind: SupplyKind) {
  const { name, resource, amount } = supplies[kind]
  return name + ' · ' + resourceNames[resource] + ' +' + amount
}

export function fullMessage(kind: SupplyKind) {
  const { resource } = supplies[kind]
  return resource === 'spirit' ? '灵力已满，先释放神识再采花' : resourceNames[resource] + '已满，植物已保留'
}
