import { relief } from './ridges'
import { destinations, tunnels, orbs, wildlife, viewpoint } from './plan'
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
  shrine,
  stones,
  trail,
  trees,
  zone,
  type Point,
} from './map'
import { routeDistance } from './pace'
import type { Navigation } from './navigation'
import { landmarkScale } from './scale'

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
  c.save()
  c.translate(house.x, house.z)
  c.scale(landmarkScale, landmarkScale)
  c.fillStyle = '#fff2ce'
  c.fillRect(-2.6, -2, 5.2, 4.7)
  c.fillStyle = '#ec5b36'
  c.fillRect(-3.1, -2.35, 6.2, 3.7)
  c.restore()
  c.fillStyle = '#ec5b36'
  for (let i = 0; i < 7; i++) c.fillRect(shrine.x - 1, shrine.z + 1 + 0.81 * i, 2, 0.39)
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
  go: (p: Point) => void,
  jump: (p: Point) => void,
) {
  const base = chart()
  const ctx = canvas.getContext('2d')!
  const dialog = document.getElementById('atlas') as HTMLDialogElement
  const atlas = document.getElementById('atlasMap') as HTMLCanvasElement
  const c = atlas.getContext('2d')!
  const trip = document.getElementById('trip')!,
    travel = document.getElementById('travel')!
  let heading = 0
  let target: Point | undefined
  const symbols: Record<number, string> = { 0: '蟾', 2: '犀', 5: '豆', 6: '猪', 7: '蜥', 8: '甲' }
  const layers = document.getElementById('samples')!
  let showSamples = false
  let current: Point[] = []
  function drawSamples() {
    c.font = 'bold 29px system-ui,sans-serif'
    for (const m of wildlife) {
      const x = px(m.x),
        y = py(m.z)
      c.fillStyle = m.id === 0 ? '#175851' : m.id === 2 ? '#9c3430' : '#493858'
      c.beginPath()
      c.arc(x, y, m.id < 3 ? 29 : 22, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = '#fff6d7'
      c.lineWidth = 3
      c.stroke()
      c.fillStyle = '#fff6d7'
      c.fillText(symbols[m.id], x, y + 10)
    }
  }
  const pin = (site: Point) => ({ x: px(site.x), y: py(site.z) - 69 })
  function paint(path: Point[]) {
    c.drawImage(base, 0, 0)
    itinerary(c, pos, path)
    c.textAlign = 'center'
    if (showSamples) drawSamples()
    for (const site of showSamples ? orbs : destinations) {
      const span = site.name.endsWith('桥')
      c.font = span ? 'bold 36px system-ui,sans-serif' : 'bold 44px system-ui,sans-serif'
      const { x, y } = pin(site),
        wide = c.measureText(site.name).width + 34
      const active = target === site
      c.beginPath()
      c.roundRect(x - wide / 2, y - 31, wide, 62, 24)
      c.fillStyle = active ? '#ffcf69' : showSamples ? '#aa510e' : span ? '#764330ed' : '#113e36ea'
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
    arrow(c, px(pos.x), py(pos.z), heading, 1.43)
    c.fillStyle = '#fff4cf'
    c.font = 'bold 34px Georgia,serif'
    c.fillText('N', 66, 60)
    arrow(c, 66, 97, 0, 1.2)
  }
  function resetSelection() {
    target = undefined
    trip.textContent = showSamples ? '示例布点 · 点选龙珠看景' : '点击地名或空地规划路线'
    travel.hidden = true
    paint(current)
  }
  layers.onclick = () => {
    showSamples = !showSamples
    layers.textContent = showSamples ? '返回地标' : '查看布点'
    layers.setAttribute('aria-pressed', String(showSamples))
    resetSelection()
  }
  function open(path: Point[]) {
    current = path
    dialog.showModal()
    resetSelection()
  }
  document.getElementById('closeMap')!.onclick = () => dialog.close()
  document.getElementById('depart')!.onclick = () => {
    if (target) go(target)
    dialog.close()
  }
  document.getElementById('inspect')!.onclick = () => {
    if (target) jump(viewpoint(target))
    dialog.close()
  }
  atlas.onclick = (e) => {
    const rect = atlas.getBoundingClientRect()
    const u = ((e.clientX - rect.left) / rect.width) * w,
      v = ((e.clientY - rect.top) / rect.height) * h
    // Labels and the diamonds below them both work as touch targets.
    const site = (showSamples ? orbs : destinations).find((p) => {
      const { x, y } = pin(p)
      return (
        (Math.abs(x - u) < (p.name.endsWith('桥') ? 79 : 108) && Math.abs(y - v) < 47) ||
        Math.hypot(x - u, y + 69 - v) < 38
      )
    })
    const path = nav.route(pos, site ?? { x: (u - w / 2) / scale + midX, z: (v - h / 2) / scale + midZ })
    target = site ?? path[path.length - 1]
    const distance = routeDistance(pos, path)
    trip.textContent = (site?.name ?? region(target.x, target.z)) + ' · ' + Math.round(distance) + ' 格'
    travel.hidden = false
    document.getElementById('inspect')!.hidden = !site
    paint(path)
  }
  const radius = 160
  canvas.onclick = (e) => {
    const r = canvas.getBoundingClientRect()
    go({
      x: pos.x + (((e.clientX - r.left) / r.width - 0.5) * 2 * radius) / scale,
      z: pos.z + (((e.clientY - r.top) / r.height - 0.5) * 2 * radius) / scale,
    })
  }
  function draw(yaw: number, path: Point[]) {
    heading = yaw
    ctx.fillStyle = '#1b7589'
    ctx.fillRect(0, 0, 320, 320)
    ctx.save()
    ctx.translate(radius - px(pos.x), radius - py(pos.z))
    ctx.drawImage(base, 0, 0)
    itinerary(ctx, pos, path)
    ctx.restore()
    arrow(ctx, radius, radius, yaw, 1.1)
    ctx.fillStyle = '#fffad9'
    ctx.font = 'bold 22px system-ui'
    ctx.textAlign = 'center'
    ctx.strokeStyle = '#234130'
    ctx.lineWidth = 3
    ctx.strokeText('N', 160, 30)
    ctx.fillText('N', 160, 30)
  }
  return { dialog, draw, open }
}
