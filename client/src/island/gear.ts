// One installed part and any spare of that type each occupy one slot.
export const capacity = 10
export const recharge = 30
export const maxCharge = 10
export const senseCost = 5
export const sparesPerPoint = 2
export const parts = [
  { key: 'A', name: '叶芯', color: '#99ed79', monster: 5 },
  { key: 'B', name: '兽牙', color: '#ffb275', monster: 6 },
  { key: 'C', name: '风轮', color: '#88e0ff', monster: 1 },
  { key: 'D', name: '镜片', color: '#eaabff', monster: 3 },
  { key: 'E', name: '翼膜', color: '#ffe16d', monster: 7 },
] as const
export const partFor = (monster: number) => parts.findIndex((p) => p.monster === monster)
export const partName = (i: number) => parts[i].key + '·' + parts[i].name

export function damageRange(before: number): [number, number] {
  const left = Math.max(0, before - senseCost)
  if (left >= senseCost) return [0, 0]
  if (left === 0) return [5, 5]
  return [4 - left, 6 - left]
}
export class Gear {
  charge = maxCharge
  private fraction = 0
  readonly installed = parts.map(() => true)
  readonly spares = parts.map(() => 0)
  pending?: number
  repaired = 0
  broken = 0
  get spareCount() {
    return this.spares.reduce((a, b) => a + b, 0)
  }
  get load() {
    return this.installed.filter(Boolean).length + this.spareCount
  }
  get missingCharge() {
    return maxCharge - this.charge
  }
  // Only whole pairs can be spent. Never offer to spend past full charge.
  get refillLimit() {
    if (!this.complete) return 0
    return Math.min(this.missingCharge, Math.floor(this.spareCount / sparesPerPoint)) * sparesPerPoint
  }
  get canRefill() {
    return this.refillLimit > 0
  }
  refill(selected: readonly number[]) {
    if (!this.canRefill || selected.length !== parts.length) return false
    // Validate the entire selection before consuming any spare. Installed
    // pieces and a pending exchange are never available as materials.
    let total = 0
    for (let i = 0; i < parts.length; i++) {
      const count = selected[i]
      if (!Number.isInteger(count) || count < 0 || count > this.spares[i]) return false
      total += count
    }
    if (!total || total % sparesPerPoint !== 0 || total > this.refillLimit) return false
    for (let i = 0; i < parts.length; i++) this.spares[i] -= selected[i]
    this.charge += total / sparesPerPoint
    // A partial refill keeps progress toward the next automatic point.
    if (this.charge === maxCharge) this.fraction = 0
    this.storePending()
    return true
  }
  get complete() {
    return this.installed.every(Boolean)
  }
  get canRepair() {
    return !this.complete && this.installed.every((ok, i) => ok || this.spares[i] > 0)
  }
  get nextPoint() {
    return this.complete && this.charge < maxCharge ? Math.ceil(recharge - this.fraction) : 0
  }
  tick(seconds: number) {
    if (!this.complete || this.charge >= maxCharge) return
    this.fraction += seconds
    const points = Math.floor((this.fraction + 1e-8) / recharge)
    this.charge = Math.min(maxCharge, this.charge + points)
    this.fraction = this.charge === maxCharge ? 0 : Math.max(0, this.fraction - points * recharge)
  }
  use(random: () => number) {
    if (!this.complete) return
    const [min, max] = damageRange(this.charge)
    this.charge = Math.max(0, this.charge - senseCost)
    const count = min === max ? min : min + Math.floor(random() * (max - min + 1))
    const available = parts.map((_, i) => i),
      lost: number[] = []
    for (let i = 0; i < count; i++) {
      const [part] = available.splice(Math.floor(random() * available.length), 1)
      this.installed[part] = false
      lost.push(part)
    }
    this.broken += count
    // The exchange offer is outside the pack and cannot act as an 11th slot.
    if (count) this.pending = undefined
    return lost
  }
  private storePending() {
    if (this.pending !== undefined && this.load < capacity) {
      this.spares[this.pending]++
      this.pending = undefined
    }
  }
  take(i: number) {
    if (!parts[i]) return false
    // A full pack can exchange one spare for the latest unclaimed drop.
    this.pending = i
    this.storePending()
    return this.pending === undefined
  }
  discard(i: number) {
    if (!this.spares[i]) return false
    this.spares[i]--
    this.storePending()
    return true
  }
  repair() {
    if (!this.canRepair) return []
    const used: number[] = []
    for (let i = 0; i < parts.length; i++)
      if (!this.installed[i]) {
        this.installed[i] = true
        this.spares[i]--
        used.push(i)
      }
    this.repaired += used.length
    this.charge = maxCharge
    this.fraction = 0
    return used
  }
}
