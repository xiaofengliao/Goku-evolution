// Reproducible population, travel coverage and equipment audit, no rendering required.
import assert from 'node:assert/strict'
import { Navigation } from '../src/island/navigation.ts'
import { guards, scatter, sectorHeight, sectorWidth } from '../src/island/placements.ts'
import { grid, duration, senseHalf, radarHalf, senseCenter, clueSize } from '../src/island/exploration.ts'
import { damageRange, parts, maxCharge, recharge, senseCost } from '../src/island/gear.ts'
import { distance } from '../src/island/encounters.ts'
import { defaultSpeed, runSpeed } from '../src/island/pace.ts'

const nav = new Navigation()
const samples = Number(process.argv[2] ?? 200)
assert.ok(Number.isInteger(samples) && samples > 0)
const histogram = Array(8).fill(0)
const roster = [...parts.map((p) => p.monster), ...guards.map((g) => g.id)]
const bySpecies = roster.map(() => 0)
let accessible = 0
for (let x = grid.west + 0.5; x < grid.west + grid.width; x++) {
  for (let z = grid.north + 0.5; z < grid.north + grid.height; z++) if (nav.reachable(x, z)) accessible++
}
let total = 0
for (let seed = 0; seed < samples; seed++) {
  const { orbs, start, wildlife } = scatter(nav, seed)
  const bins = roster.map(() => 0)
  assert.equal(orbs.length, 7)
  assert.ok(nav.reachable(start.x, start.z))
  for (const m of wildlife) {
    assert.ok(nav.reachable(m.x, m.z))
    const index = roster.indexOf(m.id)
    assert.notEqual(index, -1)
    bins[index]++
  }
  for (const [i, value] of bins.entries()) {
    if (!seed) bySpecies[i] = value
    assert.equal(value, bySpecies[i])
  }
  for (const p of orbs) {
    assert.ok(nav.reachable(p.x, p.z))
    assert.ok(orbs.every((q) => p === q || distance(p, q) >= 100))
  }
  const c = senseCenter(start)
  const found = orbs.filter(
    (p) => p.x >= c.x - senseHalf && p.x < c.x + senseHalf && p.z >= c.z - senseHalf && p.z < c.z + senseHalf,
  ).length
  histogram[found]++
  total += found
  if (process.argv.includes('--jsonl'))
    console.log(JSON.stringify({ seed, start, found, monsters: wildlife.length }))
}
const maxTravel = duration * runSpeed * defaultSpeed
console.log(
  JSON.stringify(
    {
      samples,
      grid,
      accessible,
      sectorWidth,
      sectorHeight,
      population: Object.fromEntries(parts.map((p, i) => [p.key, bySpecies[i]])),
      guardsById: Object.fromEntries(guards.map((g, i) => [g.id, bySpecies[i + parts.length]])),
      totalMonsters: bySpecies.reduce((sum, n) => sum + n, 0),
      startingScan: { histogram, mean: total / samples },
      clueSize,
      areaRatio: (senseHalf / radarHalf) ** 2,
      maxTravel,
      radarStrip: 2 * radarHalf * (maxTravel + 2 * radarHalf),
      fullChargeCasts: 1 + Math.floor((duration - 1) / (senseCost * recharge)),
      damageByRemaining: Array.from({ length: senseCost + 1 }, (_, r) => damageRange(r + senseCost)),
      regenToFull: maxCharge * recharge,
    },
    null,
    2,
  ),
)
