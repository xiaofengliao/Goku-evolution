import { senseRadius as compassRange } from './placements'
import { supplyText, supplies, type Plant } from './supplies'
import { drawPlant } from './plants'
import { techniques, cloudCharge } from './techniques'
import { grid, screen, clock, type Expedition, type Collectible } from './exploration'
import {
  activities,
  lootText,
  meleeSeconds,
  alertOpacity,
  driller,
  earthshaker,
  profiles,
} from './encounters'
import { mist, fogOpacity } from './fog'
import { orbImages, orbReticle } from '../relics'
import { species } from './creatures'
import { relief } from './ridges'
import { destinations, sites, tunnels, orbs, viewpoint } from './plan'
import {
  bank,
  bridges,
  coast,
  house,
  lake,
  midX,
  midZ,
  region,
  seed,
  stones,
  trail,
  trees,
  zone,
  type Point,
} from './map'
import { routeDistance } from './pace'
import type { Navigation } from './navigation'

// Leave a little room around attack ranges so the north and south edges
// stay visible in the rectangular skill picker. Clicks use the same scale.
export function localScale(canvas: HTMLCanvasElement) {
  return Math.min(canvas.width, canvas.height) / (2.16 * Math.max(screen.x, techniques.warp.range))
}

// One north-up chart for both the moving compass and the full island.
const scale = 5,
  w = 2120,
  h = 1600
const px = (x: number) => w / 2 + (x - midX) * scale
const py = (z: number) => h / 2 + (z - midZ) * scale
const colors = [
  '#d6e3dc',
  '#6aa975',
  '#de9152',
  '#b2b669',
  '#91ba60',
  '#dac164',
  '#8cbe62',
  '#96bd62',
  '#4b3741',
  '#89b474',
]

function chart() {
  const base = document.createElement('canvas')
  base.width = w
  base.height = h
  const c = base.getContext('2d')!
  const ocean = c.createLinearGradient(0, 0, w * 0.5, h)
  ocean.addColorStop(0, '#144e6e')
  ocean.addColorStop(0.63, '#258899')
  ocean.addColorStop(1, '#136b88')
  c.fillStyle = ocean
  c.fillRect(0, 0, w, h)
  const rand = seed(1909)
  c.globalAlpha = 0.23
  c.fillStyle = '#96efe5'
  for (let i = 0; i < 5300; i++) c.fillRect(rand() * w, rand() * h, 7 + rand() * 33, 1 + rand() * 2)
  c.globalAlpha = 1
  c.translate(w / 2 - midX * scale, h / 2 - midZ * scale)
  c.scale(scale, scale)
  // Overlap fractional cells by one pixel to avoid seams in the aerial texture.
  const step = 0.5,
    tile = step + 1 / scale
  for (let z = midZ - 160; z < midZ + 160; z += step)
    for (let x = midX - 212; x < midX + 212; x += step) {
      const land = coast(x, z)
      if (land < -5) continue
      const edge = bank(x, z),
        shore = lake(x, z)
      let tint = colors[zone(x, z)]
      if (land < -2.7) tint = '#2d9ea6'
      else if (land < -0.3) tint = '#55c5bf'
      else if (land < 1.8) tint = '#f2d58f'
      else if (shore < 0.35 || edge < 0) tint = shore < -0.5 || edge < -0.58 ? '#3397b2' : '#78d8c2'
      else if (shore < 1 || edge < 0.76 || trail(x, z) < 0) tint = '#f4d896'
      const h = relief(x, z)
      if (h > -0.28) tint = h > 4 ? (zone(x, z) === 0 ? '#ffffff' : '#e4c592') : h > 2 ? '#b38d65' : '#725550'
      if (zone(x, z) === 8 && tint === '#f4d896') tint = '#c78c70'
      c.fillStyle = tint
      c.fillRect(x, z, tile, tile)
      if (h > 0) {
        c.fillStyle = relief(x - 0.5, z - 0.3) > h ? '#45233438' : '#fffad444'
        c.fillRect(x, z, 0.51, 0.51)
      }
    }
  const dot = (x: number, z: number, r: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, z, r, 0, 2 * Math.PI)
    c.fill()
  }
  for (const s of stones) {
    const peak = s.spire
    dot(s.x, s.z, s.rx, peak ? '#954528' : '#77644d')
    dot(
      s.x - 0.13,
      s.z - 0.22,
      s.rx * 0.74,
      peak ? (zone(s.x, s.z) === 0 ? '#ffffff' : '#fbb95f') : '#aba478',
    )
  }
  for (const t of trees) {
    const r = t.size * 1.6
    if (t.variety === 11) {
      dot(t.x, t.z, r, '#241c2c')
      dot(t.x, t.z, r * 0.5, '#fb7435')
      continue
    }
    dot(t.x + 0.23, t.z + 0.23, r, '#25463575')
    dot(t.x, t.z, r, t.variety === 4 ? '#d76768' : t.variety === 10 ? '#b86826' : '#2e744c')
    dot(
      t.x - 0.23,
      t.z - 0.32,
      r * 0.78,
      t.variety === 4 ? '#ffafa0' : t.variety === 10 ? '#f59832' : t.variety === 7 ? '#669694' : '#56974a',
    )
  }
  for (const t of tunnels) {
    c.save()
    c.translate(t.x, t.z)
    if (!t.eastWest) c.rotate(Math.PI / 2)
    c.fillStyle = '#553c32'
    c.fillRect(-9, -1.8, 18, 3.6)
    c.fillStyle = '#fcd178'
    for (let j = -8; j <= 8; j += 3) c.fillRect(j, -0.4, 1.6, 0.8)
    c.restore()
  }
  for (const b of bridges) {
    c.save()
    c.translate(b.x, b.z)
    c.rotate(b.angle)
    c.fillStyle = '#663929'
    c.fillRect(-5, -1.55, 10, 3.1)
    c.fillStyle = '#f2ae55'
    for (let j = -5; j < 5; j++) c.fillRect(j, -1, 0.85, 2)
    c.restore()
  }
  // The same fixed landmarks exist before and after a scan. Ink them into
  // the base once, independently of the randomized spawns and sightings.
  for (const [i, site] of sites.entries()) {
    c.save()
    const point = i === 7 ? house : { x: site.x - (i === 9 ? 1 : 0), z: site.z - 4 }
    c.translate(point.x, point.z)
    c.scale(0.43, 0.43)
    c.strokeStyle = '#392434'
    c.lineWidth = 1.6
    c.lineJoin = 'round'
    const shape = (d: string, fill = '#fff3c9') => {
      const path = new Path2D(d)
      c.fillStyle = fill
      c.fill(path)
      c.stroke(path)
    }
    const red = '#fb6947'
    const gold = '#ffc44b'
    if (i === 2 || i === 3) {
      shape('M-7 10V-7H-4V10Z M4 10V-7H7V10Z', red)
      shape('M-9 -2H9V1H-9Z', gold)
      shape('M-12 -10Q0 -7 12 -10L10 -5H-10Z', red)
    } else if (i === 4) {
      shape('M-7 10L5 -5M7 10L-5 -5')
      dot(0, -2, 9, '#472931')
      dot(0, -2, 7.5, red)
      dot(0, -2, 5, gold)
    } else if (i === 5) {
      shape('M-6 10L-3 -4H3L6 10Z')
      for (let j = 0; j < 4; j++) {
        shape('M0 -2L6 -12L10 -9Z', gold)
        c.translate(0, -2)
        c.rotate(Math.PI / 2)
        c.translate(0, 2)
      }
      dot(0, -2, 2.4, red)
    } else if (i === 6) {
      shape('M-6 10L-3 -7H3L6 10Z')
      shape('M-5 6L-4 1H4L5 6Z M-6 -6L0 -12L6 -6Z', red)
      shape('M-4 -6H4V-2H-4Z', gold)
    } else if (i === 8) {
      shape('M-10 8V-1A10 10 0 0 1 10 -1V8Z')
      shape('M-10 -1A10 10 0 0 1 10 -1Z', '#65dde0')
      shape('M-3 8V2H3V8Z', red)
    } else if (i === 9) {
      shape('M4 -11A11 11 0 1 0 10 6Q-7 7 4 -11Z', gold)
    } else {
      shape('M-7 8V-4H7V8Z')
      shape('M-2 8V2H2V8Z', '#844a35')
      if (i === 1) shape('M-8 -5L0 -13L8 -5Z', gold)
      shape('M-11 0L0 -9L11 0Z', red)
    }
    c.restore()
  }
  return base
}
function arrow(ctx: CanvasRenderingContext2D, x: number, y: number, yaw: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-yaw)
  ctx.scale(s, s)
  ctx.beginPath()
  ctx.moveTo(0, -20)
  ctx.lineTo(12, 11)
  ctx.lineTo(0, 7)
  ctx.lineTo(-12, 11)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#173742'
  ctx.lineWidth = 8
  ctx.stroke()
  ctx.fillStyle = '#ff7e1b'
  ctx.fill()
  ctx.strokeStyle = '#fffbe4'
  ctx.lineWidth = 3.8
  ctx.stroke()
  ctx.restore()
}
function itinerary(c: CanvasRenderingContext2D, pos: Point, path: Point[]) {
  if (!path.length) return
  c.beginPath()
  c.moveTo(px(pos.x), py(pos.z))
  for (const p of path) c.lineTo(px(p.x), py(p.z))
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.strokeStyle = '#173937'
  c.lineWidth = 10
  c.stroke()
  c.strokeStyle = '#fff5be'
  c.lineWidth = 5
  c.stroke()
  const end = path[path.length - 1]
  c.beginPath()
  c.arc(px(end.x), py(end.z), 9, 0, Math.PI * 2)
  c.fillStyle = '#ff8118'
  c.fill()
  c.stroke()
}
export function radar(
  canvas: HTMLCanvasElement,
  pos: Point,
  nav: Navigation,
  gallery: { wildlife: (Point & { id: number })[]; supplies: Plant[] },
  go: (p: Point, item?: Collectible) => void,
  jump: (p: Point) => void,
  lock: (i: number) => void,
  onFly: () => void,
) {
  const base = chart()
  const orbIcon = new Image()
  orbIcon.src = orbImages[0]
  const radius = canvas.width / 2
  const zoom = radius / (compassRange * scale)
  const ctx = canvas.getContext('2d')!
  const dialog = document.getElementById('atlas') as HTMLDialogElement
  const atlas = document.getElementById('atlasMap') as HTMLCanvasElement
  const c = atlas.getContext('2d')!
  const trip = document.getElementById('trip')!,
    travel = document.getElementById('travel')!
  let heading = 0
  let target: Point | undefined
  let pickupItem: Collectible | undefined
  const symbols: Record<number, string> = {
    0: '蟾',
    2: '犀',
    [driller]: '钻',
    [earthshaker]: '震',
  }
  const layers = document.getElementById('samples')!
  const element = (id: string) => document.getElementById(id)!
  const preview = element('cloudPlan') as HTMLButtonElement,
    forecast = element('forecast'),
    inspect = element('inspect')
  const cast = element('castCloud') as HTMLButtonElement
  const fog = mist()
  let run: Expedition | undefined
  let forecasting = false,
    quick = false
  let center: Point | undefined

  let showSamples = false
  let current: Point[] = []
  function drawSamples() {
    c.font = 'bold 29px system-ui,sans-serif'
    for (const b of gallery.supplies) drawPlant(c, b.kind, px(b.x), py(b.z), 18)
    for (const m of gallery.wildlife) {
      const x = px(m.x),
        y = py(m.z)
      c.fillStyle = m.id === 0 ? '#175851' : profiles[m.id].attack ? '#9c3430' : '#493858'
      c.beginPath()
      c.arc(x, y, m.id === 0 || profiles[m.id].attack ? 29 : 22, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = '#fff6d7'
      c.lineWidth = 3
      c.stroke()
      c.fillStyle = '#fff6d7'
      c.fillText(symbols[m.id], x, y + 10)
    }
  }
  const pin = (site: Point) => ({ x: px(site.x), y: py(site.z) - 69 })
  // Roads, bridges, mountain passes and buildings remain legible in the mist.
  // Only intelligence() draws encounters, using the last observed coordinates.
  function paper(ctx: CanvasRenderingContext2D, path: Point[]) {
    if (run) {
      const left = px(grid.west),
        top = py(grid.north)
      const width = grid.width * scale,
        height = grid.height * scale
      ctx.fillStyle = '#123446'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(base, left, top, width, height, left, top, width, height)
      ctx.save()
      ctx.imageSmoothingEnabled = true
      ctx.globalAlpha = fogOpacity
      ctx.drawImage(fog(run), left, top, width, height)
      ctx.restore()
      if (ctx === c) {
        ctx.fillStyle = '#d6fff824'
        for (let x = (w / 2) % 120; x < w; x += 120)
          for (let y = (h / 2) % 95; y < h; y += 95) {
            ctx.fillRect(x - 6, y - 1, 12, 2)
            ctx.fillRect(x - 1, y - 6, 2, 12)
          }
      }
    } else ctx.drawImage(base, 0, 0)
    itinerary(ctx, pos, path)
  }
  // Keep the orb highlights independent of the terrain layer.
  const signals = element('atlasSignals')
  signals.style.setProperty('--orb-reticle', 'url("' + orbReticle + '")')
  // The route can stop at a fog boundary. Highlight the actual sighting,
  // independently of the last reachable waypoint.
  const rings = new Map<Point, HTMLElement>()
  function highlight(point?: Point) {
    for (const [site, ring] of rings) ring.classList.toggle('selected', site === point)
  }
  function syncSignals() {
    rings.clear()
    signals.replaceChildren()
    function add(p: Point, carried = false) {
      const ring = document.createElement('i')
      ring.style.left = (px(p.x) / w) * 100 + '%'
      ring.style.top = (py(p.z) / h) * 100 + '%'
      if (carried) ring.classList.add('carried')
      rings.set(p, ring)
      signals.append(ring)
    }
    if (run) {
      for (const ball of run.balls) {
        if (ball.seen && ball.taken === undefined) add(ball.seen, ball.seen.state === 'carried')
      }
    } else if (showSamples) for (const p of orbs) add(p)
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  function beacon(ctx: CanvasRenderingContext2D, time: number, carried: boolean) {
    const phase = reducedMotion.matches ? 0.55 : 0.5 - 0.5 * Math.cos(5.2 * time)
    const size = 25 + phase * 12
    const glow = ctx.createRadialGradient(0, 0, 9, 0, 0, size)
    glow.addColorStop(0, carried ? '#ff5045' : '#fffab2')
    glow.addColorStop(0.42, carried ? '#ff4b3699' : '#ffad238c')
    glow.addColorStop(1, '#ff922000')
    ctx.fillStyle = glow
    ctx.fillRect(-size, -size, 2 * size, 2 * size)
    ctx.beginPath()
    ctx.arc(0, 0, 16 + phase * 8, 0, Math.PI * 2)
    ctx.strokeStyle = carried ? '#ff6c58' : '#fff5a4'
    ctx.lineWidth = 3
    ctx.globalAlpha = 1 - 0.76 * phase
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  function drawOrb(
    ctx: CanvasRenderingContext2D,
    point: Point,
    r: number,
    live: boolean,
    carried: boolean,
    time?: number,
  ) {
    ctx.save()
    ctx.translate(px(point.x), py(point.z))
    if (time !== undefined) {
      ctx.save()
      ctx.scale(r / 13, r / 13)
      beacon(ctx, time, carried)
      ctx.restore()
    }
    ctx.shadowColor = '#37190b'
    ctx.shadowBlur = 5
    ctx.fillStyle = carried ? '#ff3c36' : live ? '#fff9c7' : '#60341e'
    ctx.beginPath()
    ctx.arc(0, 0, r * (carried ? 1.22 : 1.06), 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowBlur = 0
    if (!live) ctx.globalAlpha = 0.74
    ctx.drawImage(orbIcon, -r, -r, 2 * r, 2 * r)
    ctx.restore()
  }
  function intelligence(ctx: CanvasRenderingContext2D, view: 'atlas' | 'compass' | 'local', time = 0) {
    if (!run) return
    const mini = view !== 'atlas'
    const compass = view === 'compass'
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const b of run.plants) {
      if (!b.seen || b.state !== 'ground') continue
      if (compass && Math.hypot(b.x - pos.x, b.z - pos.z) > compassRange + 6) continue
      drawPlant(ctx, b.kind, px(b.x), py(b.z), compass ? 14 : mini ? 7 : 21)
    }
    for (const m of run.monsters) {
      if (!m.seen) continue
      const { x, z, live, activity, blind } = m.seen
      // Skip distant sightings on the moving compass, including room for
      // the longest alert ellipse. The atlas still shows the entire record.
      if (compass && Math.hypot(x - pos.x, z - pos.z) > compassRange + screen.x) continue
      const asleep = activity === 'sleep'
      const danger = !blind && m.profile.attack
      if (asleep || danger) {
        // Show the pursuit boundary only for enemies with a separate attack reach.
        const warning = danger && danger.alertRange > danger.range
        const rx = danger ? danger.alertRange : screen.x * m.profile.alert
        const rz = danger ? danger.alertRange : screen.z * m.profile.alert
        ctx.save()
        ctx.beginPath()
        ctx.ellipse(px(x), py(z), rx * scale, rz * scale, 0, 0, Math.PI * 2)
        if (asleep || warning) {
          ctx.setLineDash([7, 5])
          ctx.globalAlpha = alertOpacity(compass && !reducedMotion.matches ? time : undefined)
        } else {
          ctx.fillStyle = '#ff453c42'
          ctx.fill()
        }
        ctx.lineWidth = view === 'local' ? 1.4 : 2
        ctx.strokeStyle = !live ? '#dec9ef9c' : warning ? '#ffdb42' : danger ? '#ff7067' : '#ffcf79'
        ctx.stroke()
        ctx.restore()
      }
      if (m.id === 0) continue
      const r = compass ? 20 : mini ? 11 : m.id === 0 || m.profile.attack ? 30 : 23
      ctx.beginPath()
      ctx.arc(px(x), py(z), r, 0, Math.PI * 2)
      ctx.fillStyle = !live ? '#514664' : asleep ? '#346880' : blind ? '#946114' : '#ad3651'
      ctx.fill()
      ctx.lineWidth = view === 'local' ? 2 : 3
      ctx.strokeStyle = live ? '#ffdfbf' : '#dbcce9'
      ctx.stroke()
      ctx.font = 'bold ' + Math.round(r * 1.22) + 'px system-ui,sans-serif'
      ctx.fillStyle = '#fff3e4'
      ctx.fillText(symbols[m.id], px(x), py(z))
    }
    const bearings: number[] = []
    for (const ball of run.balls) {
      if (!ball.seen || ball.taken !== undefined) continue
      const { x, z, live, state } = ball.seen
      // Keep a bearing for every discovered pearl, even beyond the compass.
      // Separate coincident arrows without changing the actual atlas coordinates.
      const rim = compassRange - 10
      const dist = Math.hypot(x - pos.x, z - pos.z)
      if (compass && dist > compassRange) {
        const dir = Math.atan2(z - pos.z, x - pos.x)
        let angle = dir
        for (let k = 1; k <= 12 && bearings.some((a) => Math.cos(a - angle) > 0.984); k++) {
          angle = dir + (k % 2 === 0 ? -1 : 1) * Math.ceil(k / 2) * 0.19
        }
        bearings.push(angle)
        const marker = { x: pos.x + rim * Math.cos(angle), z: pos.z + rim * Math.sin(angle) }
        drawOrb(ctx, marker, 21, true, state === 'carried', time)
        ctx.save()
        ctx.translate(px(marker.x), py(marker.z))
        ctx.rotate(dir)
        ctx.fillStyle = '#fff6a6'
        ctx.strokeStyle = '#633412'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(42, 0)
        ctx.lineTo(22, 14)
        ctx.lineTo(22, -14)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.restore()
        continue
      }
      const r = compass ? 25 : mini ? 13 : 32
      // Keep the complete icon inside the circular clip, including edge hits
      // from divine sight. Only genuine off-map contacts get a direction arrow.
      const inset = compassRange - (1.25 * r) / scale
      const point =
        compass && dist > inset
          ? { x: pos.x + ((x - pos.x) * inset) / dist, z: pos.z + ((z - pos.z) * inset) / dist }
          : ball.seen
      drawOrb(ctx, point, r, live, state === 'carried', compass ? time : undefined)
    }
    const selected = run.selected
    if (selected) {
      ctx.strokeStyle = '#ffeb80'
      ctx.lineWidth = view === 'local' ? 4 : 6
      ctx.beginPath()
      ctx.arc(px(selected.x), py(selected.z), compass ? 32 : mini ? 17 : 40, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }
  function paint(path: Point[]) {
    paper(c, path)
    c.textAlign = 'center'
    if (run) {
      intelligence(c, 'atlas')
      c.fillStyle = '#ecf6de'
      c.font = 'bold 35px system-ui,sans-serif'
      c.textAlign = 'left'
      c.fillText('陆地探索 ' + (run.coverage * 100).toFixed(1) + '%', 150, 76)
      c.textAlign = 'right'
      c.fillStyle = '#ffda81'
      c.fillText(forecasting ? '筋斗云 · 跨越山海' : '亮色为已探索区域', w - 48, 76)
      c.textAlign = 'center'
    } else if (showSamples) {
      drawSamples()
      for (const p of orbs) drawOrb(c, p, 32, true, false)
    } else {
      for (const site of destinations) {
        const span = site.name.endsWith('桥')
        c.font = span ? 'bold 36px system-ui,sans-serif' : 'bold 44px system-ui,sans-serif'
        const { x, y } = pin(site),
          wide = c.measureText(site.name).width + 34
        const active = target === site
        c.beginPath()
        c.roundRect(x - wide / 2, y - 31, wide, 62, 24)
        c.fillStyle = active ? '#ffcf69' : span ? '#764330ed' : '#113e36ea'
        c.fill()
        c.strokeStyle = '#ffe3a8'
        c.lineWidth = 3
        c.stroke()
        c.fillStyle = active ? '#163c37' : '#fff6d6'
        c.fillText(site.name, x, y + 14)
        c.beginPath()
        c.moveTo(x, y + 56)
        c.lineTo(x + 12, y + 69)
        c.lineTo(x, y + 82)
        c.lineTo(x - 12, y + 69)
        c.closePath()
        c.fillStyle = active ? '#ff7625' : '#ffdc70'
        c.fill()
        c.strokeStyle = '#583717'
        c.lineWidth = 4
        c.stroke()
      }
    }
    if (forecasting && center) {
      c.save()
      const x = px(center.x),
        y = py(center.z)
      c.beginPath()
      c.moveTo(px(pos.x), py(pos.z))
      c.quadraticCurveTo((px(pos.x) + x) / 2, Math.max(30, (py(pos.z) + y) / 2 - 150), x, y)
      c.strokeStyle = '#ffeb99'
      c.lineWidth = 8
      c.shadowColor = '#3c1611'
      c.shadowBlur = 8
      c.setLineDash([20, 14])
      c.stroke()
      c.setLineDash([])
      c.strokeStyle = cast.disabled ? '#ff6542' : '#fff194'
      for (const r of [15, 42]) {
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.stroke()
      }
      c.restore()
    }
    arrow(c, px(pos.x), py(pos.z), heading, 1.43)
    c.fillStyle = '#fff4cf'
    c.font = 'bold 34px Georgia,serif'
    c.fillText('N', 66, 60)
    arrow(c, 66, 97, 0, 1.2)
  }
  function resetSelection(message?: string) {
    target = undefined
    pickupItem = undefined
    highlight()
    trip.textContent =
      message ??
      (run
        ? '金盏花补灵力 · 蓝晶草回气 · 朱果回血'
        : showSamples
          ? '示例布点 · 点选龙珠或植物看景'
          : '点击地名或空地规划路线')
    travel.hidden = true
    paint(current)
  }
  layers.onclick = () => {
    if (run) return
    showSamples = !showSamples
    layers.textContent = showSamples ? '返回地标' : '查看布点'
    layers.setAttribute('aria-pressed', String(showSamples))
    syncSignals()
    resetSelection()
  }
  function setForecast(active: boolean) {
    forecasting = active
    if (!active) center = undefined
    atlas.classList.toggle('aiming', active)
    forecast.hidden = !active
    trip.hidden = active
    preview.hidden = !run || active
    preview.disabled = !run || run.channeling || run.ki < techniques.cloud.cost
    element('mapTitle').textContent = active ? '筋斗云 · 选落点' : '全岛地图'
    if (!run || !active) return
    const error = center ? run.previewSkill({ skill: 'cloud', point: center }).error : '点击地图选择落点'
    cast.disabled = !!error
    cast.textContent = '起飞 · ' + techniques.cloud.cost + ' 气'
    element('yield').innerHTML =
      '<b>' +
      (error ??
        region(center!.x, center!.z) +
          ' · ' +
          Math.round(Math.hypot(pos.x - center!.x, pos.z - center!.z)) +
          ' 格') +
      '</b><span>可飞入迷雾 · 蓄力 ' +
      cloudCharge +
      ' 秒</span>'
  }
  preview.onclick = () => {
    quick = false
    setForecast(true)
    resetSelection()
  }
  element('cancelCloud').onclick = () => {
    if (quick) dialog.close()
    else {
      setForecast(false)
      resetSelection()
    }
  }
  cast.onclick = () => {
    if (!run || !forecasting || !center || cast.disabled) return
    if (!run.cast({ skill: 'cloud', point: center })) return
    dialog.close()
    onFly()
  }
  dialog.onkeydown = (e) => {
    if (!forecasting || e.repeat) return
    if (
      (e.code === 'Enter' && e.target !== element('cancelCloud') && e.target !== element('closeMap')) ||
      e.code === 'KeyT'
    ) {
      e.preventDefault()
      cast.click()
    }
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) setForecast(false)
  })
  function select(p: Point, name?: string, details?: string, item?: Collectible) {
    const path = nav.route(pos, p, run?.known),
      end = path[path.length - 1]
    const clipped = Math.hypot(p.x - end.x, p.z - end.z) > 0.75
    target = run ? end : name ? p : end
    pickupItem = clipped ? undefined : item
    element('depart').textContent = !pickupItem ? '跑步前往' : 'kind' in pickupItem ? '前往采集' : '前往拾取'
    highlight(p)
    const title = run && clipped ? '探明边界' : (name ?? region(end.x, end.z))
    trip.textContent =
      title + ' · ' + Math.round(routeDistance(pos, path)) + ' 格' + (details ? ' · ' + details : '')
    travel.hidden = false
    inspect.hidden = !!run || !name
    paint(path)
  }
  function selectOrb(i: number) {
    const seen = run?.balls[i]?.seen
    if (!seen || seen.state === 'collected') return
    select(
      seen,
      '龙珠',
      (seen.state === 'carried' ? '宝袋蟾持有 · ' : '') + (seen.live ? '实时' : '记录于 ' + clock(seen.at)),
      seen.state === 'ground' ? run?.balls[i] : undefined,
    )
  }
  function open(path: Point[], fly = false) {
    center = undefined
    current = path
    quick = !!run && fly
    syncSignals()
    if (!dialog.open) dialog.showModal()
    setForecast(quick)
    if (quick) dialog.focus()
    resetSelection()
  }
  element('closeMap').onclick = () => dialog.close()
  element('depart').onclick = () => {
    if (target && !forecasting) go(target, pickupItem)
    dialog.close()
  }
  inspect.onclick = () => {
    if (target && !run) jump(viewpoint(target))
    dialog.close()
  }
  atlas.onclick = (e) => pointOnMap(e, false)
  atlas.oncontextmenu = (e) => {
    e.preventDefault()
    if (run && !forecasting) pointOnMap(e, true)
  }
  function pointOnMap(e: MouseEvent, order: boolean) {
    const rect = atlas.getBoundingClientRect()
    const u = ((e.clientX - rect.left) / rect.width) * w,
      v = ((e.clientY - rect.top) / rect.height) * h
    const p = { x: (u - w / 2) / scale + midX, z: (v - h / 2) / scale + midZ }
    if (forecasting) {
      center = p
      // Allow a small miss on the densely scaled chart, using only static terrain.
      if (!nav.reachable(p.x, p.z)) {
        outer: for (let r = 0.5; r <= 2.5; r += 0.5)
          for (let i = 0; i < 16; i++) {
            const x = p.x + r * Math.cos((i * Math.PI) / 8),
              z = p.z + r * Math.sin((i * Math.PI) / 8)
            if (nav.reachable(x, z)) {
              center = { x, z }
              break outer
            }
          }
      }
      setForecast(true)
      paint(current)
      return
    }
    if (run) {
      const near = (q: Point) => Math.hypot(q.x - p.x, q.z - p.z) < 9
      const dist = (q: Point) => Math.hypot(q.x - p.x, q.z - p.z)
      const nearest = <T extends { seen?: Point }>(items: T[]) =>
        items.filter((item) => item.seen && near(item.seen)).sort((a, b) => dist(a.seen!) - dist(b.seen!))[0]
      const b = nearest(run.balls.filter((b) => b.taken === undefined))
      const m = nearest(run.monsters)
      const plant = nearest(run.plants.filter((b) => b.state === 'ground'))
      if (order) {
        const item = plant?.seen && (!b?.seen || dist(plant.seen) < dist(b.seen)) ? plant : b
        if (item?.seen?.state === 'ground') {
          go(item.seen, item)
          dialog.close()
        }
        return
      }
      if (
        plant?.seen &&
        (!m?.seen || dist(plant.seen) < dist(m.seen)) &&
        (!b?.seen || dist(plant.seen) < dist(b.seen))
      ) {
        return select(
          plant.seen,
          supplyText(plant.kind, run.harvestGain(plant)),
          '采集 ' + supplies[plant.kind].seconds + ' 秒',
          plant,
        )
      }
      if (b?.seen && (!m?.seen || dist(b.seen) <= dist(m.seen))) return selectOrb(run.balls.indexOf(b))
      if (m?.seen) {
        const { activity, hp, blind, live, at } = m.seen
        if (live) lock(run.monsters.indexOf(m))
        return select(
          m.seen,
          species[m.id].name,
          activities[activity] +
            ' · ' +
            meleeSeconds(m.id, hp, blind) +
            ' 秒 / ' +
            lootText(m.id) +
            (live ? '' : ' · ' + clock(at) + ' 记录'),
        )
      }
      return select(p)
    }
    if (showSamples) {
      const prize = orbs.find((q) => Math.hypot(px(q.x) - u, py(q.z) - v) < 45)
      const plant = gallery.supplies.find((q) => Math.hypot(px(q.x) - u, py(q.z) - v) < 30)
      if (
        plant &&
        (!prize || Math.hypot(plant.x - p.x, plant.z - p.z) < Math.hypot(prize.x - p.x, prize.z - p.z))
      )
        return select(plant, supplyText(plant.kind))
      return select(prize ?? p, prize ? '龙珠' : undefined)
    }
    const site = destinations.find((p) => {
      const { x, y } = pin(p)
      return (
        (Math.abs(x - u) < (p.name.endsWith('桥') ? 79 : 108) && Math.abs(y - v) < 47) ||
        Math.hypot(x - u, y + 69 - v) < 38
      )
    })
    select(site ?? p, site?.name)
  }
  function setRun(session?: Expedition) {
    run = session
    layers.hidden = !!run
    showSamples = false
    layers.textContent = '查看布点'
    layers.setAttribute('aria-pressed', 'false')
    forecasting = false
  }
  function warpPoint(e: MouseEvent): Point {
    const rect = canvas.getBoundingClientRect()
    return {
      x: pos.x + ((e.clientX - rect.left) / rect.width - 0.5) * 2 * compassRange,
      z: pos.z + ((e.clientY - rect.top) / rect.height - 0.5) * 2 * compassRange,
    }
  }
  function draw(yaw: number, path: Point[], time: number, warping: boolean) {
    heading = yaw
    ctx.fillStyle = run ? '#123446' : '#1b7589'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    ctx.translate(radius, radius)
    ctx.scale(zoom, zoom)
    ctx.translate(-px(pos.x), -py(pos.z))
    paper(ctx, path)
    intelligence(ctx, 'compass', time)
    ctx.restore()
    if (warping) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(radius, radius, (radius * techniques.warp.range) / compassRange, 0, 2 * Math.PI)
      ctx.lineWidth = 7
      ctx.strokeStyle = '#123730'
      ctx.stroke()
      ctx.lineWidth = 4
      ctx.strokeStyle = '#83ffce'
      ctx.setLineDash([10, 5])
      ctx.stroke()
      ctx.restore()
    }
    arrow(ctx, radius, radius, yaw, 1.1)
    ctx.fillStyle = '#fffad9'
    ctx.font = 'bold 22px system-ui'
    ctx.textAlign = 'center'
    ctx.strokeStyle = '#234130'
    ctx.lineWidth = 3
    if (
      !run?.balls.some(
        (b) =>
          b.seen &&
          b.state !== 'collected' &&
          Math.abs(b.seen.x - pos.x) < 9 &&
          b.seen.z < pos.z - compassRange + 21,
      )
    ) {
      ctx.strokeText('N', radius, 30)
      ctx.fillText('N', radius, 30)
    }
  }
  function localMap(surface: HTMLCanvasElement) {
    const g = surface.getContext('2d')!
    g.save()
    g.fillStyle = '#123446'
    g.fillRect(0, 0, surface.width, surface.height)
    g.translate(surface.width / 2, surface.height / 2)
    const localZoom = localScale(surface) / scale
    g.scale(localZoom, localZoom)
    g.translate(-px(pos.x), -py(pos.z))
    paper(g, [])
    arrow(g, px(pos.x), py(pos.z), heading, 0.42)
    intelligence(g, 'local')
    g.restore()
  }
  return { dialog, draw, open, setRun, localMap, warpPoint, base, scale }
}
