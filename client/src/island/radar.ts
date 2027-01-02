import { routeDistance } from './pace'
import { grid, senseRadius, clueRadius, radarRadius, type Expedition } from './exploration'
import { maxBroken, parts, partFor } from './gear'
import { cloudCharge, techniques } from './techniques'
import { relief } from './ridges'
import { sites, tunnels, orbs } from './plan'
import {
  bank,
  bridges,
  coast,
  house,
  deckLength,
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
import type { Navigation } from './navigation'

const guardMark = { key: '!', color: '#ff816a' }
const scale = 4,
  w = grid.width * scale,
  h = grid.height * scale
const px = (x: number) => w / 2 + (x - midX) * scale
const py = (z: number) => h / 2 + (z - midZ) * scale
const colors = [
  '#d6e3dc',
  '#6aa975',
  '#de9152',
  '#e494a5',
  '#91ba60',
  '#dac164',
  '#e6a150',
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
  // Two physical pixels per sample keep terrain shading on the pixel grid.
  const tile = 2 / scale,
    step = tile
  const cliff = ['#62434a', '#97614b', '#ba8761', '#d59f6e', '#ebbd86', '#ffdb9f', '#ffedc5']
  const ice = ['#4a4655', '#686b87', '#7793ac', '#9ebfd1', '#b6dbe5', '#def5ff', '#f7fdfe']
  for (let z = grid.north; z < grid.north + grid.height; z += step)
    for (let x = grid.west; x < grid.west + grid.width; x += step) {
      const land = coast(x, z)
      if (land < -5) continue
      const edge = bank(x, z)
      let tint = colors[zone(x, z)]
      if (land < -2.7) tint = '#2d9ea6'
      else if (land < -0.3) tint = '#55c5bf'
      else if (land < 1.8) tint = '#f2d58f'
      else if (edge < 0) tint = edge < -0.58 ? '#3397b2' : '#78d8c2'
      else if (edge < 0.76 || trail(x, z) < 0) tint = '#f4d896'
      const h = relief(x, z)
      if (h > -0.28) {
        const tones = zone(x, z) === 0 ? ice : cliff
        const band = h < 0.8 ? 0 : h < 2.3 ? 1 : h < 3.8 ? 2 : h < 4.7 ? 3 : h < 5.4 ? 4 : h < 6.1 ? 5 : 6
        tint = tones[band]
      }
      c.fillStyle = tint
      c.fillRect(x, z, tile, tile)
      if (h > 0) {
        const slope = relief(x + 1, z + 1.5) - relief(x - 1, z - 1.5)
        c.fillStyle = slope > 0 ? '#fff3c9' : '#322035'
        c.globalAlpha = Math.min(0.4, Math.abs(slope) * 0.21)
        c.fillRect(x, z, tile, tile)
        c.globalAlpha = 1
      }
    }
  for (const t of tunnels) {
    c.save()
    c.translate(t.x, t.z)
    c.rotate(t.angle)
    c.fillStyle = '#553c32'
    c.fillRect(-t.length, -2.4, t.length * 2, 4.8)
    c.fillStyle = '#fcd178'
    for (let j = -t.length; j <= t.length; j += 3) c.fillRect(j, -0.4, 1.6, 0.8)
    c.restore()
  }
  for (const b of bridges) {
    c.save()
    c.translate(b.x, b.z)
    c.rotate(b.angle)
    c.fillStyle = '#663929'
    c.fillRect(-deckLength, -1.55, deckLength * 2, 3.1)
    c.fillStyle = '#f2ae55'
    for (let j = -deckLength; j < deckLength; j++) c.fillRect(j, -1, 0.85, 2)
    c.restore()
  }
  // Save a clean, low-resolution terrain layer before adding props and markers.
  const terrain = document.createElement('canvas')
  terrain.width = grid.width
  terrain.height = grid.height
  const terrainCtx = terrain.getContext('2d')!
  terrainCtx.imageSmoothingQuality = 'high'
  terrainCtx.drawImage(base, 0, 0, grid.width, grid.height)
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
  // The same fixed landmarks exist before and after a scan. Ink them into
  // the base once, independently of the randomized spawns and sightings.
  for (const [i, site] of sites.entries()) {
    c.save()
    const point = i === 7 ? house : { x: site.x, z: site.z - 4 }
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
    const red = i === 6 ? '#51d4ff' : '#fb6947'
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
    } else if (i === 5 || i === 6) {
      shape('M-6 10L-3 -4H3L6 10Z', red)
      for (let j = 0; j < 4; j++) {
        shape('M0 -2L6 -12L10 -9Z', i === 6 ? '#87e3ff' : '#ff845e')
        c.translate(0, -2)
        c.rotate(Math.PI / 2)
        c.translate(0, 2)
      }
      dot(0, -2, 2.4, red)
    } else {
      shape('M-7 8V-4H7V8Z')
      shape('M-2 8V2H2V8Z', '#844a35')
      if (i === 1) shape('M-8 -5L0 -13L8 -5Z', gold)
      shape('M-11 0L0 -9L11 0Z', red)
    }
    c.restore()
  }
  return { base, terrain }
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
// Compass is independent of the hero's facing. Both maps are north-up.
function compass(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, mini = false) {
  ctx.save()
  ctx.translate(x, y)
  if (!mini) {
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.67, 0, 2 * Math.PI)
    ctx.fillStyle = '#0a293acc'
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = '#f9d485'
    ctx.stroke()
    for (let i = 0; i < 4; i++) {
      ctx.beginPath()
      ctx.moveTo(0, -r * 0.62)
      ctx.lineTo(r * 0.13, 0)
      ctx.lineTo(0, -r * 0.09)
      ctx.lineTo(-r * 0.13, 0)
      ctx.closePath()
      ctx.fillStyle = i === 0 ? '#ff684d' : '#ffe3a0'
      ctx.fill()
      ctx.rotate(Math.PI / 2)
    }
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = mini ? '900 28px system-ui' : '900 42px system-ui'
  ctx.lineJoin = 'round'
  ctx.lineWidth = mini ? 7 : 9
  ctx.strokeStyle = '#123240'
  for (const [i, label] of ['北', '东', '南', '西'].entries()) {
    const u = [0, r, 0, -r][i],
      v = [-r, 0, r, 0][i]
    ctx.fillStyle = i === 0 ? '#ffd461' : '#fff6d6'
    ctx.strokeText(label, u, v)
    ctx.fillText(label, u, v)
  }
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
type Mode = 'sense' | 'cloud' | 'walk'
const button = (id: string) => document.getElementById(id) as HTMLButtonElement
const localWidth = senseRadius * 2
export function radar(
  canvas: HTMLCanvasElement,
  pos: Point,
  nav: Navigation,
  go: (p: Point, planned?: Point[]) => void,
  jump: (p: Point) => void,
  onFly: () => void,
) {
  const { base, terrain } = chart(),
    mini = canvas.getContext('2d')!
  const dialog = document.getElementById('surveyMap') as HTMLDialogElement
  const sheet = document.getElementById('atlasMap') as HTMLCanvasElement
  const atlas = sheet.getContext('2d')!
  const info = document.getElementById('surveyInfo')!,
    note = document.getElementById('mapNote')!
  const title = document.getElementById('mapTitle')!
  const filterPanel = document.getElementById('partFilter')!
  const legend = document.getElementById('legend')!
  const commit = button('mapCommit')
  let run: Expedition | undefined,
    mode: Mode = 'walk',
    target: Point | undefined,
    path: Point[] = [],
    facing = 0
  const film = document.createElement('canvas')
  film.width = grid.width
  film.height = grid.height
  const paint = film.getContext('2d')!
  const mask = paint.createImageData(grid.width, grid.height)
  const pixels = new Uint32Array(mask.data.buffer)
  const dark = new Uint32Array(Uint8Array.of(9, 31, 51, 138).buffer)[0]
  let last = -1,
    atlasMask = false,
    filter = -1
  let planned: Point[] | undefined
  let waveFrame = 0
  // The atlas pauses play, so both views can reuse the same fog canvas.
  function shade(all: boolean) {
    if (!run || (atlasMask === all && last === run.revision)) return
    last = run.revision
    atlasMask = all
    if (!all) {
      for (let k = 0; k < pixels.length; k++) pixels[k] = run.fog[k] || run.cleared[k] ? 0 : dark
    } else {
      for (let k = 0; k < run.clarity.length; k++) {
        const blue = run.cleared[k] === 1
        mask.data[k * 4] = blue ? 20 : 12
        mask.data[k * 4 + 1] = blue ? 185 : 37
        mask.data[k * 4 + 2] = blue ? 255 : 55
        mask.data[k * 4 + 3] = blue
          ? ((k % grid.width) + Math.floor(k / grid.width)) % 12 < 3
            ? 158
            : 90
          : Math.round((255 - run.clarity[k]) * 0.48)
      }
    }
    paint.putImageData(mask, 0, 0)
  }
  function circle(
    c: CanvasRenderingContext2D,
    p: Point,
    radius: number,
    color: string,
    fill: string,
    lw: number,
  ) {
    c.beginPath()
    c.arc(px(p.x), py(p.z), radius * scale, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
    c.lineWidth = lw
    c.strokeStyle = color
    c.stroke()
  }
  // Only draw the offset survey clues. The same live hint is removed on
  // excavation, so neither map needs a separate cache of discoveries.
  function drawClues(c: CanvasRenderingContext2D, cx: number, cy: number, factor: number) {
    if (!run) return
    const small = c === mini
    c.save()
    c.shadowColor = '#ff9b0b'
    c.shadowBlur = small ? 4 : 8
    for (const { hint } of run.balls) {
      if (!hint) continue
      const x = cx + (hint.x - pos.x) * factor
      const y = cy + (hint.z - pos.z) * factor
      const r = clueRadius * factor
      if (small && Math.hypot(x - cx, y - cy) > cx + r + 4) continue
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fillStyle = '#ffbf1585'
      c.fill()
      c.lineWidth = small ? 7 : 12
      c.strokeStyle = '#6b3600'
      c.stroke()
      c.lineWidth = small ? 4 : 7
      c.strokeStyle = '#fff57c'
      c.stroke()
    }
    c.restore()
  }
  function atlasMarks(c: CanvasRenderingContext2D) {
    if (run) c.drawImage(film, 0, 0, w, h)
    itinerary(c, pos, planned ?? path)
    if (mode === 'sense' && run?.canSense) {
      circle(c, run.position, senseRadius, '#3f3019', '#ffdf6720', 12)
      circle(c, run.position, senseRadius, '#ffeb85', 'transparent', 7)
    }
    const markers = run?.mapMonsters(filter) ?? []
    const r = filter >= 0 ? 22 : 13
    // Try nearby label positions, keeping markers exactly on their world coordinates.
    const occupied = markers.map((m) => ({ x: px(m.x), y: py(m.z), w: r, h: r }))
    occupied.push({ x: px(pos.x), y: py(pos.z), w: 30, h: 30 })
    function label(p: Point & { name: string }, size: number) {
      const x = px(p.x),
        y = py(p.z)
      const half = c.measureText(p.name).width / 2 + 4
      const near = occupied.filter(
        (b) => Math.abs(b.x - x) < 2 * half + b.w && Math.abs(b.y - y) < 150 + b.h,
      )
      let best = Infinity,
        u = x,
        v = y
      for (const dy of [-56, 50, -72, 66, -88, 82, -104, 98, -120, 114]) {
        for (let i = -4; i <= 4; i++) {
          const dx = (i * half) / 4
          let score = dx * dx + dy * dy
          for (const b of near) {
            const overlapX = half + b.w - Math.abs(b.x - x - dx)
            const overlapY = size / 2 + b.h - Math.abs(b.y - y - dy)
            if (overlapX > 0 && overlapY > 0) score += 5000 * Math.min(overlapX, overlapY)
          }
          if (score >= best) continue
          best = score
          u = x + dx
          v = y + dy
        }
      }
      occupied.push({ x: u, y: v, w: half, h: size / 2 + 6 })
      c.strokeText(p.name, u, v)
      c.fillText(p.name, u, v)
    }
    c.save()
    c.textBaseline = 'middle'
    c.font = 'bold 40px system-ui'
    c.lineWidth = 7
    c.lineJoin = 'round'
    c.textAlign = 'center'
    for (const p of sites) {
      c.fillStyle = '#fffad8'
      c.strokeStyle = '#153538bf'
      label(p, 40)
    }
    c.font = 'bold 34px system-ui'
    c.lineWidth = 6
    for (const p of [...bridges, ...tunnels]) {
      c.fillStyle = '#ffdf82'
      c.strokeStyle = '#163133'
      label(p, 34)
      const tunnel = 'length' in p
      circle(c, p, 7, '#ffe7a0', tunnel ? '#592f27' : '#164c65', 4)
      c.save()
      c.translate(px(p.x), py(p.z))
      c.fillStyle = '#fff3c9'
      if (tunnel) {
        c.fill(new Path2D('M-17 13V0A17 17 0 0 1 17 0V13H9V0A9 9 0 0 0 -9 0V13Z'))
      } else {
        c.fill(new Path2D('M-19 11V-3Q0 -17 19 -3V11H12V1Q0 -7 -12 1V11Z M-17 17H17V13H-17Z'))
      }
      c.restore()
    }
    c.restore()
    if (run) {
      drawClues(c, px(pos.x), py(pos.z), scale)
      c.setLineDash([14, 10])
      circle(c, pos, radarRadius, '#ccfff3', 'transparent', 4)
      c.setLineDash([])
      for (const m of markers) {
        const id = partFor(m.id)
        const part = id < 0 ? guardMark : parts[id]
        c.beginPath()
        c.arc(px(m.x), py(m.z), r, 0, Math.PI * 2)
        c.fillStyle = '#172831'
        c.fill()
        c.strokeStyle = part.color
        c.lineWidth = r * 0.15
        c.stroke()
        c.font = '900 ' + r * 1.48 + 'px system-ui'
        c.fillStyle = part.color
        c.textAlign = 'center'
        c.fillText(part.key, px(m.x), py(m.z) + r * 0.52)
      }
    } else
      for (const p of orbs) {
        c.fillStyle = '#ff8531'
        c.beginPath()
        c.arc(px(p.x), py(p.z), 14, 0, Math.PI * 2)
        c.fill()
      }
    arrow(c, px(pos.x), py(pos.z), facing, 1.7)
  }
  function miniMonsters(session: Expedition, cx: number, cy: number, factor: number) {
    mini.save()
    mini.strokeStyle = '#10222c'
    mini.lineWidth = 2.6
    mini.lineJoin = 'round'
    for (const m of session.mapMonsters()) {
      const dx = (m.x - pos.x) * factor,
        dy = (m.z - pos.z) * factor
      if (dx * dx + dy * dy > cx * cx) continue
      const x = cx + dx,
        y = cy + dy
      const id = partFor(m.id)
      mini.beginPath()
      if (id < 0) {
        mini.moveTo(x, y - 7)
        mini.lineTo(x + 7, y)
        mini.lineTo(x, y + 7)
        mini.lineTo(x - 7, y)
        mini.closePath()
        mini.fillStyle = '#ff5544'
      } else {
        mini.arc(x, y, 4.5, 0, Math.PI * 2)
        mini.fillStyle = parts[id].color
      }
      mini.fill()
      mini.stroke()
    }
    mini.restore()
  }
  function draw(yaw: number, warp: boolean) {
    facing = yaw
    shade(false)
    mini.fillStyle = '#195b73'
    mini.fillRect(0, 0, canvas.width, canvas.height)
    const cx = canvas.width / 2,
      cy = canvas.height / 2
    const factor = canvas.width / localWidth
    const left = pos.x - grid.west - localWidth / 2,
      top = pos.z - grid.north - localWidth / 2
    const layer = (image: HTMLCanvasElement) =>
      mini.drawImage(image, left, top, localWidth, localWidth, 0, 0, canvas.width, canvas.height)
    layer(terrain)
    if (run) {
      layer(film)
      drawClues(mini, cx, cy, factor)
      miniMonsters(run, cx, cy, factor)
    }
    if (warp) {
      mini.strokeStyle = '#8ffffa'
      mini.lineWidth = 2
      mini.beginPath()
      mini.arc(cx, cy, factor * techniques.warp.range, 0, Math.PI * 2)
      mini.stroke()
    }
    arrow(mini, cx, cy, facing, 0.75)
    compass(mini, canvas.width / 2, canvas.height / 2, canvas.width / 2 - 20, true)
  }
  function warpPoint(e: MouseEvent) {
    const b = canvas.getBoundingClientRect()
    return {
      x: pos.x + ((e.clientX - b.left) / b.width - 0.5) * localWidth,
      z: pos.z + ((e.clientY - b.top) / b.height - 0.5) * localWidth,
    }
  }
  function redraw() {
    shade(true)
    atlas.drawImage(base, 0, 0)
    atlasMarks(atlas)
    compass(atlas, 156, 156, 105)
    if (!target) return
    const x = px(target.x),
      y = py(target.z)
    atlas.beginPath()
    atlas.arc(x, y, 21, 0, Math.PI * 2)
    atlas.moveTo(x - 35, y)
    atlas.lineTo(x + 35, y)
    atlas.moveTo(x, y - 35)
    atlas.lineTo(x, y + 35)
    atlas.strokeStyle = '#3f3019'
    atlas.lineWidth = 11
    atlas.stroke()
    atlas.strokeStyle = '#ffefae'
    atlas.lineWidth = 6
    atlas.stroke()
  }
  function status() {
    planned = target && mode === 'walk' ? nav.route(pos, target) : undefined
    commit.hidden = false
    if (mode === 'sense') {
      info.textContent = '探查自身周围 ' + senseRadius + ' 格\n每次随机损坏 1–' + maxBroken + ' 个组件'
      commit.textContent = '确认探查'
    } else if (mode === 'cloud') {
      info.textContent =
        '点选可降落的空地\n蓄力 ' + cloudCharge + ' 秒，冷却 ' + techniques.cloud.cooldown + ' 秒'
      commit.textContent = '起飞'
    } else {
      info.textContent = run
        ? '点地图预览路线，右键出发。A–E 筛选已探查区域内的小怪。'
        : '自由漫游 · 点选空地，步行或直接传送。'
      commit.textContent = run ? '前往' : '传送'
    }
    note.textContent = target
      ? region(target.x, target.z) +
        ' · 直线 ' +
        Math.round(Math.hypot(target.x - pos.x, target.z - pos.z)) +
        ' 格'
      : mode === 'cloud'
        ? '尚未选择落点'
        : '轻触地图选择位置'
    if (mode === 'sense') note.textContent = '圆心固定在你脚下。想换个位置，请先返回移动。'
    if (target && planned)
      note.textContent =
        region(target.x, target.z) + ' · 步行 ' + Math.round(routeDistance(pos, planned)) + ' 格'
    commit.disabled = mode === 'sense' ? !run?.canSense : !target
    button('roamWalk').hidden = !!run
    button('roamWalk').disabled = !target
    if (target && mode === 'cloud') {
      const err = run?.previewSkill({ skill: 'cloud', point: target }).error
      if (err) {
        note.textContent = err
        commit.disabled = true
      }
    }
    redraw()
  }
  // Each entry point owns the dialog until it closes. Skill maps must never
  // fall through to navigation, including after a successful scan.
  function open(route: Point[], next: Mode) {
    mode = next
    path = route
    target = undefined
    sheet.classList.toggle('fixed-center', mode === 'sense')
    sheet.setAttribute('aria-label', mode === 'sense' ? '以自身为中心的神识探查地图' : '点选目标位置')
    title.textContent =
      mode === 'sense' ? '神识探查' : mode === 'cloud' ? '筋斗云' : run ? '全岛寻路' : '自由漫游'
    legend.hidden = !run || mode === 'cloud'
    document.getElementById('radarKey')!.hidden = mode !== 'walk'
    document.getElementById('guardKey')!.hidden = mode !== 'walk'
    filterPanel.hidden = !run || mode !== 'walk'
    setFilter(-1)
    status()
    dialog.showModal()
  }
  button('roamWalk').onclick = () => {
    if (!run && target && planned) {
      go(target, planned)
      dialog.close()
    }
  }
  function setFilter(id: number) {
    filter = id
    Array.from(filterPanel.children).forEach((btn, j) =>
      btn.classList.toggle('chosen', j === (filter < 0 ? parts.length : filter)),
    )
  }
  const options = [...parts, { name: '全部', key: '全', color: '#fff4ae' }]
  options.forEach((part, index) => {
    const i = index === parts.length ? -1 : index
    const key = document.createElement('button')
    key.textContent = part.key
    key.title = i === -1 ? '已探查区域内的所有怪物' : '只看' + part.name + '掉落位置'
    key.style.borderBottom = '3px solid ' + part.color
    key.onclick = () => {
      setFilter(filter === i ? -1 : i)
      note.textContent =
        filter === -1
          ? '显示已探查区域内的所有怪物'
          : '仅显示 ' + part.key + ' · ' + part.name + '，再点一次取消筛选'
      redraw()
    }
    filterPanel.append(key)
  })
  button('mapBack').onclick = button('exitMap').onclick = () => dialog.close()
  function locate(e: MouseEvent) {
    if (mode === 'sense') return
    cancelAnimationFrame(waveFrame)
    const b = sheet.getBoundingClientRect()
    const p = {
      x: grid.west + ((e.clientX - b.left) / b.width) * grid.width,
      z: grid.north + ((e.clientY - b.top) / b.height) * grid.height,
    }
    target = p
    if (!nav.reachable(p.x, p.z)) {
      // A fingertip obscures several tiles. Snap tiny obstructions only.
      outer: for (let r = 1; r <= 6; r++)
        for (let i = 0; i < 16; i++) {
          const t = { x: p.x + Math.cos((i * Math.PI) / 8) * r, z: p.z + Math.sin((i * Math.PI) / 8) * r }
          if (nav.reachable(t.x, t.z)) {
            target = t
            break outer
          }
        }
    }
    if (!run && !nav.reachable(target.x, target.z)) target = undefined
    status()
  }
  sheet.onclick = locate
  sheet.oncontextmenu = (e) => {
    e.preventDefault()
    if (mode === 'walk') {
      locate(e)
      commit.click()
    }
  }
  commit.onclick = () => {
    if (mode === 'sense') {
      const pulse = run?.sense()
      if (!pulse) return
      const begin = performance.now()
      commit.hidden = true
      redraw()
      info.textContent =
        '探查完成 · ' +
        pulse.found +
        ' 颗\n已损坏 ' +
        pulse.lost
          .sort()
          .map((i) => parts[i].key + '·' + parts[i].name)
          .join('、')
      note.textContent = pulse.found ? '到半径 ' + clueRadius + ' 格的黄圈内用雷达定位' : '蓝色区域已排查'
      function wave(now: number) {
        if (!dialog.open || mode !== 'sense' || !pulse) return
        const t = Math.max(0, (now - begin) / 680)
        redraw()
        if (t >= 1) return
        atlas.globalAlpha = 1 - t
        circle(atlas, pulse, senseRadius * Math.sqrt(t), '#fff5c4', '#ffe27955', 9)
        atlas.globalAlpha = 1
        waveFrame = requestAnimationFrame(wave)
      }
      waveFrame = requestAnimationFrame(wave)
      return
    }
    if (!target) return
    if (run && mode === 'cloud') {
      if (!run.cast({ skill: 'cloud', point: target })) return
      onFly()
    } else if (run) go(target, planned)
    else jump(target)
    dialog.close()
  }
  dialog.onclose = () => cancelAnimationFrame(waveFrame)
  return {
    base,
    scale,
    draw,
    dialog,
    open,
    warpPoint,
    setRun(session?: Expedition) {
      run = session
      last = -1
    },
  }
}
