// Headless island balance probes. No WebGL, player records or live telemetry.
// Run with Node 22.18+ from client/. Alternate yields exist only in this process.
import { Navigation } from '../src/island/navigation.ts'
import { Expedition, initialSpirit, cost, duration } from '../src/island/exploration.ts'
import { scatter, inRange, senseRange } from '../src/island/placements.ts'
import { Pace, defaultSpeed } from '../src/island/pace.ts'
import { distance, profiles, driller, earthshaker } from '../src/island/encounters.ts'
import { supplies } from '../src/island/supplies.ts'
import { techniques } from '../src/island/techniques.ts'
import { viewport, initialZoom, minZoom, inFrame, focusHeight } from '../src/island/view.ts'
import { midX, midZ, limits, spawn } from '../src/island/plan.ts'

const nav = new Navigation()
const byDistance = (p) => (a, b) => distance(p, a) - distance(p, b)
const probes = []
for (let x = midX - limits.x + 9; x < midX + limits.x; x += 18)
  for (let z = midZ - limits.z + 9; z < midZ + limits.z; z += 18)
    if (nav.reachable(x, z)) probes.push({ x, z })

// A fixed, repeatable scouting policy. It knows the static terrain (like a
// player who knows the bridges) but never targets undiscovered resources.
// No input delay, cloud or warp. Stun active guards; punch carriers.
function scout(
  layout,
  {
    speed = defaultSpeed,
    zoom = initialZoom,
    survey = true,
    legacy = false,
    flare = true,
    beam = false,
    wait = false,
    swap = false,
    large = supplies.largeMarigold.amount,
    small = supplies.marigold.amount,
  },
) {
  const pos = { ...layout.start },
    camera = viewport(24, 13.5, zoom)
  if (swap) {
    // Swap the second assigned rhino with the first driller. Both use the same patrol radius.
    const wildlife = layout.wildlife.map((m) => ({ ...m }))
    const guard = wildlife.filter((m) => m.id === 2)[1]
    const patrol = wildlife.find((m) => m.id === driller)
    guard.id = driller
    patrol.id = 2
    layout = { ...layout, wildlife }
  }
  const run = new Expedition(nav, layout, (p) => inFrame(camera, pos, focusHeight(pos), p, 1), camera)
  if (legacy) run.spirit = cost
  const pace = new Pace()
  pace.multiplier = speed
  const unavailable = new Map()
  let route = [],
    goal,
    kind,
    firstReady,
    firstStar,
    firstFind,
    interruptions = 0,
    lastHit,
    at240
  const dt = 0.1
  let nextSurveyCheck = 0
  function travel(item, type, where) {
    goal = item
    kind = type
    route = nav.route(pos, where)
  }
  function reset() {
    run.cancelPickup()
    goal = kind = undefined
    route = []
  }
  // Ignore hidden state when restocking. The last seen position of a
  // carrier is the only information the search policy can use.
  function decide() {
    if (run.canSense) firstReady ??= run.elapsed
    if (run.pickup || run.fighting) return
    if (goal && kind === 'star' && !run.balls.includes(goal)) reset()
    if (goal && (kind === 'plant' || kind === 'star') && goal.seen.state === 'collected') reset()
    if (survey && run.canSense && run.balls.some((b) => !b.seen) && run.elapsed >= nextSurveyCheck) {
      if (legacy) run.spirit = cost
      if (!wait || run.remaining <= 60 || run.preview().land >= 4000) run.sense()
      else nextSurveyCheck = run.elapsed + 1
    }
    const usable = (b) => b.seen && b.seen.state !== 'collected' && !(unavailable.get(b) > run.elapsed)
    const near = (a, b) => distance(pos, a.seen) - distance(pos, b.seen)
    const star = run.balls.filter(usable).sort(near)[0]
    if (star && kind !== 'star') {
      reset()
      travel(star, 'star', star.seen)
    }
    if (kind === 'star') {
      if (goal.seen.state === 'ground') {
        if (!run.pickupTarget) run.requestPickup(goal)
        if (!run.pickup && !route.length) travel(goal, 'star', goal.seen)
      } else {
        const m = run.monsters.find((m) => m.seen?.live && m.carrying === goal)
        if (beam && m && run.cast({ skill: 'beam', target: m })) {
          route = []
          return
        }
        if (m && run.engage(m)) {
          route = []
          return
        }
        if (!route.length || distance(goal.seen, route.at(-1)) > 1) travel(goal, 'star', goal.seen)
      }
    } else if (kind !== 'plant') {
      const plant = run.plants
        .filter((p) => {
          if (!usable(p) || distance(pos, p.seen) > 13 || !nav.clear(pos, p.seen)) return false
          const r = supplies[p.kind].resource
          return r === 'spirit' ? survey && !run.canSense : r === 'ki' ? run.ki <= 75 : run.hp <= 460
        })
        .sort(near)[0]
      if (plant) {
        travel(plant, 'plant', plant.seen)
        run.requestPickup(plant)
      } else if (!route.length || run.known(goal.x, goal.z)) {
        const next = probes.filter((p) => !run.known(p.x, p.z)).sort(byDistance(pos))[0]
        if (!next) {
          route = []
          return
        }
        travel(next, 'explore', next)
      }
    }
  }
  const original = supplies.marigold.amount,
    originalLarge = supplies.largeMarigold.amount
  supplies.largeMarigold.amount = large
  supplies.marigold.amount = small
  try {
    for (let i = 0; !run.outcome; i++) {
      if (run.respawning) {
        reset()
        run.advance(pos, dt)
        continue
      }
      if (run.lastHit !== lastHit) {
        lastHit = run.lastHit
        if (lastHit.interrupted && goal) {
          interruptions++
          unavailable.set(goal, run.elapsed + 15)
          reset()
        }
      }
      if (
        flare &&
        !run.channeling &&
        run.ki >= techniques.flare.cost &&
        run.monsters.some((m) => m.seen?.live && m.activity === 'attack')
      )
        run.cast({ skill: 'flare' })
      if (i % 2 === 0 && !run.channeling) decide()
      if (!run.channeling && !run.pickup && !run.fighting) pace.advance(pos, 0, 0, route, nav, dt)
      else pace.stop()
      run.advance(pos, dt, dt, i % 2 === 1)
      run.checkEscapes()
      if (run.collected) firstStar ??= run.elapsed
      if (run.balls.some((b) => b.seen)) firstFind ??= run.elapsed
      if (run.elapsed >= duration / 2) at240 ??= run.collected
    }
  } finally {
    supplies.marigold.amount = original
    supplies.largeMarigold.amount = originalLarge
  }
  return {
    seed: layout.seed,
    score: run.collected,
    mid: at240 ?? run.collected,
    found: run.balls.filter((b) => b.found !== undefined).length,
    firstFind,
    firstStar,
    firstReady,
    walked: run.distance,
    scans: run.pulses.length,
    scanHits: run.pulses.reduce((s, p) => s + p.found, 0),
    empty: run.pulses.filter((p) => !p.found).length,
    cover: run.coverage,
    seconds: run.elapsed,
    deaths: run.deaths,
    interruptions,
    beams: run.uses.beam,
    flares: run.uses.flare,
    plants: run.plants.filter((p) => p.taken !== undefined).length,
  }
}

function duel(id, skill) {
  const run = new Expedition(nav, { orbs: [spawn], wildlife: [{ id, ...spawn }] })
  const m = run.monsters[0]
  run.advance(spawn, 0)
  if (skill && !run.cast({ skill, target: m })) throw new Error('Invalid duel setup')
  for (let i = 0; i < 4000 && m.hp && run.hp; i++) {
    if (!run.channeling && !run.fighting) run.engage(m)
    run.advance(spawn, 0.01, 0.01, false)
  }
  return {
    id,
    skill: skill ?? 'punch',
    seconds: +run.elapsed.toFixed(2),
    hp: run.hp,
    enemy: +m.hp.toFixed(1),
  }
}

// Uniform grid of reachable points, independent of planting and pearl seeds.
// These counts are potential hits on a fresh map, not new hits after exploration.
function mapStats(count) {
  const grid = []
  for (let x = midX - limits.x + 1; x < midX + limits.x; x += 8)
    for (let z = midZ - limits.z + 1; z < midZ + limits.z; z += 8)
      if (nav.reachable(x, z)) grid.push({ x, z })
  const hist = () => Array(5).fill(0)
  const random = hist(),
    spawn = hist(),
    onStar = hist(),
    guarded = [0, 0],
    flowerCap = [0, 0]
  const countIn = (p, balls) => balls.filter((b) => inRange(b, p, senseRange)).length
  let starter = 0,
    firstPair = 0,
    nearDrill = 0
  for (let i = 0; i < count; i++) {
    const { start, orbs, wildlife, supplies: plants } = scatter(nav, i * 499979)
    spawn[countIn(start, orbs)]++
    for (const p of grid) random[countIn(p, orbs)]++
    const flowers = plants.filter((p) => supplies[p.kind].resource === 'spirit').sort(byDistance(start))
    if (inFrame(viewport(), start, focusHeight(start), flowers[0])) starter++
    const value = (p) => supplies[p.kind].amount
    if (initialSpirit + value(flowers[0]) + value(flowers[1]) === cost - 1) firstPair++
    const nearby = flowers.filter((p) => inRange(p, start, senseRange))
    for (const [index, small] of [supplies.marigold.amount, 4].entries()) {
      if (nearby.reduce((n, p) => n + (p.kind === 'marigold' ? small : value(p)), initialSpirit) >= cost)
        flowerCap[index]++
    }
    for (const b of orbs) {
      onStar[countIn(b, orbs) - 1]++
      const loose = !wildlife.some((m) => m.id === 0 && distance(m, b) < 0.01)
      if (loose && wildlife.some((m) => m.id === 2 && distance(m, b) <= profiles[2].attack.range))
        guarded[0]++
      if (
        loose &&
        wildlife.some((m) => m.id === driller && distance(m, b) <= profiles[driller].attack.alertRange)
      )
        nearDrill++
      if (loose && wildlife.every((m) => distance(m, b) > 18)) guarded[1]++
    }
  }
  return {
    count,
    grid: grid.length,
    random,
    spawn,
    onStar,
    starter,
    firstPair,
    flowerCap,
    guarded,
    nearDrill,
  }
}

const modes = {
  legacy: { legacy: true },
  walk: { survey: false },
  standard: {},
  flower4: { small: 4 },
  noFlare: { flare: false },
  beam: { beam: true },
  fast: { speed: 2 },
  slow: { speed: 0.5 },
  wide: { zoom: minZoom },
  large7: { large: 7 },
  reserve: { wait: true },
  switchGuard: { swap: true },
}

function summary(mode, rows) {
  const mean = (key) => +(rows.reduce((n, r) => n + r[key], 0) / rows.length).toFixed(2)
  const ready = rows
    .map((r) => r.firstReady)
    .filter(Number.isFinite)
    .sort((a, b) => a - b)
  const middle = Math.floor(ready.length / 2)
  const median = ready.length % 2 ? ready[middle] : (ready[middle - 1] + ready[middle]) / 2
  return {
    mode,
    rounds: rows.length,
    score: mean('score'),
    seven: rows.filter((r) => r.score === 7).length,
    readySec: ready.length ? +median.toFixed(1) : '-',
    scans: mean('scans'),
    scanHits: mean('scanHits'),
    deaths: mean('deaths'),
    interruptions: mean('interruptions'),
  }
}

if (process.argv[2] === 'probes') {
  console.log(
    JSON.stringify(
      {
        maps: mapStats(200),
        duels: [0, 2, driller, earthshaker].flatMap((id) =>
          [undefined, 'beam', 'flare'].map((skill) => duel(id, skill)),
        ),
      },
      null,
      2,
    ),
  )
} else {
  const count = Number(process.argv[2] ?? 48)
  if (!Number.isSafeInteger(count) || count < 1 || count > 200)
    throw new Error('Choose 1–200 layouts or probes')
  const raw = process.argv.includes('--jsonl')
  const selected =
    process.argv
      .slice(3)
      .find((arg) => arg !== '--jsonl')
      ?.split(',') ?? Object.keys(modes)
  const groups = new Map(
    selected.map((mode) => {
      if (!Object.hasOwn(modes, mode)) throw new Error('Unknown mode: ' + mode)
      return [mode, []]
    }),
  )
  for (let i = 0; i < count; i++) {
    const layout = scatter(nav, i * 499979)
    for (const [mode, rows] of groups) {
      const result = scout(layout, modes[mode])
      if (raw) console.log(JSON.stringify({ mode, ...result }))
      else rows.push(result)
    }
  }
  if (!raw) console.table([...groups].map(([mode, rows]) => summary(mode, rows)))
}
