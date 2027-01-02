// The device has its own slots. Only loose spares count toward capacity.
export const capacity = 5
export const maxBroken = 4
export const parts = [
  { key: 'A', name: '叶芯', color: '#99ed79', monster: 5 },
  { key: 'B', name: '兽牙', color: '#ffb275', monster: 6 },
  { key: 'C', name: '风轮', color: '#88e0ff', monster: 1 },
  { key: 'D', name: '镜片', color: '#eaabff', monster: 3 },
  { key: 'E', name: '翼膜', color: '#ffe16d', monster: 7 },
] as const
export const partFor = (monster: number) => parts.findIndex((p) => p.monster === monster)
export const partName = (i: number) => parts[i].key + '·' + parts[i].name

export class Gear {
  readonly installed = parts.map(() => true)
  readonly spares = parts.map(() => 0)
  pending?: number
  repaired = 0
  broken = 0
  get load() {
    return this.spares.reduce((a, b) => a + b, 0)
  }
  get complete() {
    return this.installed.every(Boolean)
  }
  get canRepair() {
    return !this.complete && this.installed.every((ok, i) => ok || this.spares[i] > 0)
  }
  use(random: () => number) {
    if (!this.complete) return
    const count = 1 + Math.floor(random() * maxBroken)
    const available = parts.map((_, i) => i),
      lost: number[] = []
    for (let i = 0; i < count; i++) {
      const [part] = available.splice(Math.floor(random() * available.length), 1)
      this.installed[part] = false
      lost.push(part)
    }
    this.broken += count
    // The exchange offer is outside the pack and cannot act as a sixth slot.
    this.pending = undefined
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
    this.storePending()
    return used
  }
}
