import type { Point } from './plan.ts'

export const harvestSeconds = 3
export const supplies = {
  dew: { name: '小瓶神水', resource: 'water', amount: 3, count: 30 },
  spring: { name: '大瓶神水', resource: 'water', amount: 6, count: 20 },
  tonic: { name: '小瓶药水', resource: 'ki', amount: 10, count: 25 },
  elixir: { name: '大瓶药水', resource: 'ki', amount: 20, count: 20 },
} as const
export type SupplyKind = keyof typeof supplies
export type Bottle = Point & { kind: SupplyKind }
export const supplyKinds = Object.keys(supplies) as SupplyKind[]
export function supplyText(kind: SupplyKind) {
  const { name, resource, amount } = supplies[kind]
  return name + ' · ' + (resource === 'water' ? '神水' : '气') + ' +' + amount
}
