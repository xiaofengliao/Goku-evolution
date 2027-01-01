import type { Clue } from './clues'
import { radiusOf, radarRange } from './placements'
import { cost, grid, screen, senseRange, clock, type Expedition } from './exploration'
import { activities, lootText, meleeSeconds, alertOpacity, driller, profiles, informant } from './encounters'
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

// Leave a little room beyond the radar so the north and south edges
// stay visible in the rectangular skill picker. Clicks use the same scale.
export function localScale(canvas: HTMLCanvasElement) {
  return Math.min(canvas.width, canvas.height) / (2.16 * radiusOf(radarRange))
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
  const step = 0.5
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
      c.fillRect(x, z, 0.51, 0.51)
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
  wildlife: (Point & { id: number })[],
  go: (p: Point, star?: number) => void,
  jump: (p: Point) => void,
  lock: (i: number) => void,
) {
  const base = chart()
  const orbIcon = new Image()
  orbIcon.src = orbImages[0]
  // Increase the displayed area by 50% without changing detection or skill ranges.
  const compassRange = 64 * Math.sqrt(1.5)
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
  let pickupStar: number | undefined
  const symbols: Record<number, string> = {
    0: '蟾',
    2: '犀',
    [driller]: '钻',
    5: '豆',
    6: '猪',
    7: '蜥',
    8: '甲',
    [informant]: '讯',
  }
  const layers = document.getElementById('samples')!
  const element = (id: string) => document.getElementById(id)!
  const preview = element('preview') as HTMLButtonElement,
    forecast = element('forecast'),
    inspect = element('inspect')
  const cast = element('castSense') as HTMLButtonElement
  const fog = mist()
  let run: Expedition | undefined
  let forecasting = false,
    quick = false
  let center: Point | undefined
  let clue: Clue | undefined
  let sweep = 0
  let showSamples = false
  let current: Point[] = []
  function drawSamples() {
    c.font = 'bold 29px system-ui,sans-serif'
    for (const m of wildlife) {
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
  function field(ctx: CanvasRenderingContext2D, p: Point, r: number, gold = false, flash = false) {
    const x = px(p.x),
      y = py(p.z)
    const rgb = gold ? '255,209,87' : '109,255,221'
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 1.065)
    const tint = (opacity: number) => 'rgba(' + rgb + ',' + opacity + ')'
    glow.addColorStop(0, tint(flash ? 0.01 : 0.06))
    glow.addColorStop(0.76, tint(gold ? 0.15 : 0.07))
    glow.addColorStop(0.92, tint(flash ? 0.55 : 0.24))
    glow.addColorStop(1 / 1.065, tint(flash ? 0.96 : 0.64))
    glow.addColorStop(1, tint(0))
    ctx.save()
    ctx.fillStyle = glow
    ctx.fillRect(x - r * 1.07, y - r * 1.07, r * 2.14, r * 2.14)
    if (gold && !flash) {
      ctx.beginPath()
      ctx.arc(x, y, 11, 0, Math.PI * 2)
      ctx.strokeStyle = '#ffe793'
      ctx.lineWidth = 5
      ctx.shadowColor = '#351e05'
      ctx.shadowBlur = 6
      ctx.stroke()
      ctx.fillStyle = '#fff2b3'
      ctx.fillRect(x - 3, y - 3, 6, 6)
    }
    ctx.restore()
  }
  // The atlas is paused. Composite only the pulses, without repainting
  // terrain or letting the new sightings leak ahead of a sense sweep.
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
    field(ctx, pos, radiusOf(radarRange) * scale)
    if (forecasting && !mini && center) field(ctx, center, radiusOf(senseRange) * scale, true)
    for (const m of run.monsters) {
      if (!m.seen) continue
      const { x, z, live, activity, blind } = m.seen
      // Skip distant sightings on the moving compass, including room for
      // the longest alert ellipse. The atlas still shows the entire record.
      if (compass && Math.hypot(x - pos.x, z - pos.z) > compassRange + screen.x) continue
      const asleep = activity === 'sleep'
      const danger = !blind && m.profile.attack
      if (asleep || danger) {
        const center = m.seen
        const rx = danger ? danger.range : screen.x * m.profile.alert
        const rz = danger ? danger.range : screen.z * m.profile.alert
        ctx.save()
        ctx.beginPath()
        if (danger && danger.alertRange > danger.range) {
          ctx.save()
          ctx.setLineDash([7, 5])
          ctx.globalAlpha = alertOpacity(compass && !reducedMotion.matches ? time : undefined)
          ctx.lineWidth = view === 'local' ? 1.4 : 2
          ctx.strokeStyle = live ? '#ffab48' : '#dec9ef9c'
          ctx.arc(px(x), py(z), danger.alertRange * scale, 0, Math.PI * 2)
          ctx.stroke()
          ctx.restore()
          ctx.beginPath()
        }
        ctx.ellipse(px(center.x), py(center.z), rx * scale, rz * scale, 0, 0, Math.PI * 2)
        if (asleep) {
          ctx.setLineDash([7, 5])
          ctx.globalAlpha = alertOpacity(compass && !reducedMotion.matches ? time : undefined)
        } else {
          ctx.fillStyle = '#ff453c42'
          ctx.fill()
        }
        ctx.lineWidth = view === 'local' ? 1.4 : 2
        ctx.strokeStyle = !live ? '#dec9ef9c' : danger ? '#ff7067' : '#ffcf79'
        ctx.stroke()
        ctx.restore()
      }
      if (activity === 'holding') continue
      const r = compass ? 20 : mini ? 11 : m.id === 0 || m.profile.attack ? 30 : 23
      ctx.beginPath()
      ctx.arc(px(x), py(z), r, 0, Math.PI * 2)
      ctx.fillStyle = !live
        ? '#514664'
        : asleep
          ? '#346880'
          : blind
            ? '#946114'
            : m.id === informant
              ? '#7251b4'
              : '#ad3651'
      ctx.fill()
      ctx.lineWidth = view === 'local' ? 2 : 3
      ctx.strokeStyle = live ? '#ffdfbf' : '#dbcce9'
      ctx.stroke()
      ctx.font = 'bold ' + Math.round(r * 1.22) + 'px system-ui,sans-serif'
      ctx.fillStyle = '#fff3e4'
      ctx.fillText(symbols[m.id], px(x), py(z))
    }
    for (const ball of run.balls) {
      if (!ball.seen || ball.taken !== undefined) continue
      const { x, z, live, state } = ball.seen
      if (compass && Math.hypot(x - pos.x, z - pos.z) > compassRange + 8) continue
      const r = compass ? 25 : mini ? 13 : 32
      drawOrb(ctx, ball.seen, r, live, state === 'carried', compass ? time : undefined)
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
      // Keep the clue on its landmark when the player moves the scan circle.
      if (forecasting && clue) {
        const x = px(clue.anchor.x),
          y = py(clue.anchor.z)
        const text = '龙珠线索 · ' + clue.text
        c.save()
        c.font = 'bold 37px system-ui,sans-serif'
        const wide = c.measureText(text).width + 52
        const cx = Math.max(wide / 2 + 10, Math.min(w - wide / 2 - 10, x))
        const cy = y < 220 ? y + 80 : y - 80
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(cx, cy)
        c.strokeStyle = '#e1beff'
        c.lineWidth = 5
        c.stroke()
        c.fillStyle = '#472f62ef'
        c.beginPath()
        c.roundRect(cx - wide / 2, cy - 36, wide, 72, 30)
        c.fill()
        c.stroke()
        c.fillStyle = '#ffedc2'
        c.fillText(text, cx, cy + 12)
        c.restore()
      }
      c.fillStyle = '#ecf6de'
      c.font = 'bold 35px system-ui,sans-serif'
      c.textAlign = 'left'
      c.fillText('陆地探索 ' + (run.coverage * 100).toFixed(1) + '%', 150, 76)
      c.textAlign = 'right'
      c.fillStyle = '#ffda81'
      c.fillText(forecasting ? '神识 · 半径 2.5 屏' : '雷达 · 半径 1 屏', w - 48, 76)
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
    arrow(c, px(pos.x), py(pos.z), heading, 1.43)
    c.fillStyle = '#fff4cf'
    c.font = 'bold 34px Georgia,serif'
    c.fillText('N', 66, 60)
    arrow(c, 66, 97, 0, 1.2)
  }
  function resetSelection(message?: string) {
    target = undefined
    pickupStar = undefined
    highlight()
    trip.textContent =
      message ??
      (run
        ? '犀、钻会主动攻击 · 讯为信息怪 · 暗色为上次记录'
        : showSamples
          ? '示例布点 · 点选龙珠看景'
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
    if (!active) {
      center = undefined
      clue = undefined
    }
    atlas.classList.toggle('aiming', active)
    forecast.hidden = !active
    trip.hidden = active
    preview.hidden = !run || active
    preview.disabled = !run?.canSense
    element('mapTitle').textContent = active ? '神识 · 选点' : '全岛地图'
    if (!run || !active) return
    cast.disabled = !center || !run.canSense
    cast.textContent = run.water < cost ? '打怪再得 ' + (cost - run.water) + ' 瓶' : '释放 · ' + cost + ' 瓶'
    if (!center) {
      element('yield').innerHTML = '<b>点击地图选择圆心</b><span>可选迷雾区 · 确认后消耗神水</span>'
      return
    }
    const { land, water, ridge, known, total } = run.preview(center)
    const pct = (n: number) => ((100 * n) / total).toFixed(0) + '%'
    element('yield').innerHTML =
      '<b>新陆地 ' +
      land +
      ' 格</b><span>已探 ' +
      pct(known) +
      ' · 水域 ' +
      pct(water) +
      ' · 山脊 ' +
      pct(ridge) +
      '</span>'
  }
  preview.onclick = () => {
    quick = false
    setForecast(true)
    resetSelection()
  }
  element('cancelSense').onclick = () => {
    if (quick) dialog.close()
    else {
      setForecast(false)
      resetSelection()
    }
  }
  function stopSweep() {
    cancelAnimationFrame(sweep)
    sweep = 0
    preview.hidden = !run
    element('notes').hidden = !run?.clues.length
  }
  cast.onclick = () => {
    if (!forecasting || !run || !center || sweep || cast.disabled) return
    const origin = center

    // Use snapshots so the map need not survey or draw every actor per frame.
    // The newly discovered markers appear only as the wave reaches them.
    function snapshot() {
      const image = document.createElement('canvas')
      image.width = w
      image.height = h
      image.getContext('2d')!.drawImage(atlas, 0, 0)
      return image
    }
    forecasting = false
    paint(current)
    const before = snapshot()
    const pulse = run.sense(origin)
    if (!pulse) {
      setForecast(true)
      paint(current)
      return
    }
    setForecast(false)
    resetSelection('神识扩散中…')
    const after = snapshot()
    preview.hidden = true
    element('notes').hidden = true
    const started = performance.now()
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 120 : 920
    const animate = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - started) / duration))
      c.drawImage(before, 0, 0)
      const radius = 1 + (radiusOf(senseRange) * scale + 36) * (1 - (1 - t) ** 2)
      c.save()
      c.beginPath()
      c.arc(px(origin.x), py(origin.z), radius, 0, Math.PI * 2)
      c.clip()
      c.drawImage(after, 0, 0)
      c.restore()
      c.save()
      c.globalAlpha = Math.min(1, (1 - t) * 4)
      field(c, origin, radius, true, true)
      c.restore()
      if (t < 1) sweep = requestAnimationFrame(animate)
      else {
        stopSweep()
        syncSignals()
        resetSelection('新探 ' + pulse.land + ' 格 · 发现 ' + pulse.found + ' 颗龙珠')
      }
    }
    animate(started)
  }
  dialog.onkeydown = (e) => {
    if (!forecasting || e.repeat) return
    if (
      (e.code === 'Enter' && e.target !== element('cancelSense') && e.target !== element('notes')) ||
      e.code === 'KeyF'
    ) {
      e.preventDefault()
      cast.click()
    }
  }
  dialog.addEventListener('close', () => {
    stopSweep()
    setForecast(false)
  })
  function select(p: Point, name?: string, details?: string, star?: number) {
    const path = nav.route(pos, p, run?.known),
      end = path[path.length - 1]
    const clipped = Math.hypot(p.x - end.x, p.z - end.z) > 0.75
    target = run ? end : name ? p : end
    pickupStar = clipped ? undefined : star
    element('depart').textContent = pickupStar === undefined ? '跑步前往' : '前往拾取'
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
      seen.state === 'ground' ? i : undefined,
    )
  }
  function open(path: Point[], sense = false, hint?: Clue) {
    stopSweep()
    clue = hint
    center = clue?.anchor
    current = path
    quick = !!run && sense
    syncSignals()
    if (!dialog.open) dialog.showModal()
    setForecast(quick)
    if (quick) dialog.focus()
    resetSelection()
  }
  element('closeMap').onclick = () => dialog.close()
  element('depart').onclick = () => {
    if (target && !forecasting) go(target, pickupStar)
    dialog.close()
  }
  inspect.onclick = () => {
    if (target && !run) jump(viewpoint(target))
    dialog.close()
  }
  atlas.onclick = (e) => {
    if (sweep) return
    const rect = atlas.getBoundingClientRect()
    const u = ((e.clientX - rect.left) / rect.width) * w,
      v = ((e.clientY - rect.top) / rect.height) * h
    const p = { x: (u - w / 2) / scale + midX, z: (v - h / 2) / scale + midZ }
    if (forecasting) {
      center = {
        x: Math.max(grid.west, Math.min(grid.west + grid.width - 0.01, p.x)),
        z: Math.max(grid.north, Math.min(grid.north + grid.height - 0.01, p.z)),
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
            lootText(m.profile) +
            (live ? '' : ' · ' + clock(at) + ' 记录'),
        )
      }
      return select(p)
    }
    if (showSamples) {
      const prize = orbs.find((q) => Math.hypot(px(q.x) - u, py(q.z) - v) < 45)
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
  function draw(yaw: number, path: Point[], time: number) {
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
    arrow(ctx, radius, radius, yaw, 1.1)
    ctx.fillStyle = '#fffad9'
    ctx.font = 'bold 22px system-ui'
    ctx.textAlign = 'center'
    ctx.strokeStyle = '#234130'
    ctx.lineWidth = 3
    ctx.strokeText('N', radius, 30)
    ctx.fillText('N', radius, 30)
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
  return { dialog, draw, open, setRun, localMap }
}
