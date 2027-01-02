import type { Point } from './plan.ts'

export const harvestSeconds = 3
export const supplies = {
  dew: { name: '小瓶神水', resource: 'water', amount: 3, count: 30 },
  spring: { name: '大瓶神水', resource: 'water', amount: 6, count: 20 },
  tonic: { name: '小瓶药水', resource: 'ki', amount: 10, count: 25 },
  elixir: { name: '大瓶药水', resource: 'ki', amount: 20, count: 20 },
  remedy: { name: '回血药水', resource: 'hp', amount: 120, count: 15 },
} as const
export const resourceNames = { water: '神水', ki: '气', hp: '生命' }
export type SupplyKind = keyof typeof supplies
export type Bottle = Point & { kind: SupplyKind }
export const supplyKinds = Object.keys(supplies) as SupplyKind[]
export function supplyText(kind: SupplyKind) {
  const { name, resource, amount } = supplies[kind]
  return name + ' · ' + resourceNames[resource] + ' +' + amount
}
