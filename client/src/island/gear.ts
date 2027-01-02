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
  private readonly damaged = new Set<number>()
  broken = 0
  get complete() {
    return this.damaged.size === 0
  }
  get repaired() {
    return this.broken - this.damaged.size
  }
  needs(part: number) {
    return this.damaged.has(part)
  }
  use(random: () => number) {
    if (!this.complete) return
    const count = 1 + Math.floor(random() * maxBroken)
    const available = parts.map((_, i) => i)
    for (let i = 0; i < count; i++) {
      const [part] = available.splice(Math.floor(random() * available.length), 1)
      this.damaged.add(part)
    }
    this.broken += count
    return [...this.damaged]
  }
  // Only a currently missing part can be installed. Extra drops never carry over.
  install(part: number) {
    return this.damaged.delete(part)
  }
}
