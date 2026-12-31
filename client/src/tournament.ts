import * as T from 'three'
import { Shapes, canvasMap, pi, random, tau, type XYZ } from './shapes'
import { skyline, daylight } from './daylight'
import { radius } from './combat'

const brush = '"STKaiti", "KaiTi", "Noto Serif CJK SC", serif'
const vermilion = '#db3927'
const jade = '#12888a'
const gold = '#ffbd34'
const dark = '#442036'

function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}

function crest(c: CanvasRenderingContext2D, x: number, y: number, r: number, ink: string, paper: string) {
  circle(c, x, y, r, ink)
  circle(c, x, y, r * 0.935, paper)
  circle(c, x, y, r * 0.86, ink)
  circle(c, x, y, r * 0.83, paper)
  c.save()
  c.translate(x, y)
  c.transform(1, 0, -0.09, 1, 0, 0)
  c.fillStyle = ink
  c.font = '900 ' + Math.round(r * 1.34) + 'px ' + brush
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('武', 0, 0)
  c.restore()
}

function platform() {
  const rand = random(413)
  const map = canvasMap(2048, (c) => {
    c.fillStyle = '#9399a4'
    c.fillRect(0, 0, 2048, 2048)
    for (let x = 0; x < 2048; x += 128)
      for (let y = 0; y < 2048; y += 128) {
        c.fillStyle = '#fffefa'
        c.fillRect(x + 1, y + 1, 126, 126)
        c.fillStyle = ['#f3eada', '#f7efdf', '#eee8db', '#f6eddc', '#f5edde'][Math.floor(rand() * 5)]
        c.fillRect(x + 3, y + 3, 124, 124)
        for (let i = 0; i < 20; i++) {
          const u = x + 4 + rand() * 116,
            v = y + 4 + rand() * 116
          c.fillStyle = i % 2 ? '#fffeec77' : '#94715721'
          c.fillRect(u, v, rand() * 5 + 1, rand() * 2 + 1)
        }
        if (rand() < 0.2) {
          c.save()
          c.translate(x + 64, y + 64)
          c.rotate((Math.floor(rand() * 4) * pi) / 2)
          c.fillStyle = '#cbbba9'
          c.fill(new Path2D('M-64 -43L-59 -42L-42 -33L-43 -29L-28 -19L-46 -28L-45 -32L-64 -38Z'))
          c.restore()
        }
      }
    c.globalAlpha = 0.6
    crest(c, 1024, 1024, 246, '#cb5332', '#ffe9ae')
    c.globalAlpha = 1
    c.translate(1024, 1024)
    const rim = (2048 * radius) / 32
    for (const [r, w] of [
      [rim + 12, 5],
      [rim, 10],
      [rim - 15, 3],
    ]) {
      c.beginPath()
      c.arc(0, 0, r, 0, tau)
      c.strokeStyle = '#d36940'
      c.lineWidth = w
      c.stroke()
    }
    c.fillStyle = '#cf5237'
    for (let i = 0; i < 64; i++) {
      c.rotate(tau / 64)
      c.fillRect(-6, rim - 32, 12, i % 4 === 0 ? -27 : 8)
    }
  })
  map.anisotropy = 8
  const floor = new T.Mesh(new T.PlaneGeometry(32, 32), new T.MeshBasicMaterial({ map }))
  floor.rotation.x = -pi / 2
  floor.name = 'Tiled ring'
  const shadow = new T.Mesh(floor.geometry, new T.ShadowMaterial({ color: 0x482e5f, opacity: 0.49 }))
  shadow.receiveShadow = true
  shadow.position.z = 0.012
  floor.add(shadow)
  return floor
}

// Faces are shaded in the vertex colors, including the overhangs under each roof.
class Scenery extends Shapes {
  block(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2,
      n = z + d / 2,
      f = z - d / 2
    this.quad([l, b, n], [r, b, n], [r, t, n], [l, t, n], color)
    this.quad([r, b, f], [l, b, f], [l, t, f], [r, t, f], color, 0.6)
    this.quad([l, t, n], [r, t, n], [r, t, f], [l, t, f], color, 1.32)
    this.quad([l, b, f], [r, b, f], [r, b, n], [l, b, n], color, 0.38)
    this.quad([l, b, f], [l, b, n], [l, t, n], [l, t, f], color, 1.12)
    this.quad([r, b, n], [r, b, f], [r, t, f], [r, t, n], color, 0.58)
  }
  // Hipped roof, with a flared edge and alternating strips of sunlit thatch or clay tile.
  roof(cx: number, y: number, z: number, w: number, d: number, h: number, straw: boolean) {
    const colors = straw
      ? ['#e99721', '#ffb32a', '#ffc538', '#ffb827', '#f8aa23']
      : ['#146779', '#23abb3', '#51d6cc', '#168f99', '#22adb4']
    const corner = (x: number, depth: number, v: number): XYZ => [
      cx + x * w * (1 - 0.48 * v),
      y + h * v ** 1.45 + 0.075 * w * Math.abs(x * depth) ** 3 * (1 - v),
      z + depth * d * (1 - v),
    ]
    for (let i = 0; i < 4; i++) {
      const point = (k: number, v: number): XYZ => {
        if (i === 0) return corner(k, 1, v)
        if (i === 1) return corner(1, -k, v)
        if (i === 2) return corner(-k, -1, v)
        return corner(-1, k, v)
      }
      const n = Math.ceil((i % 2 ? d : w) * (straw ? 8 : 6))
      for (let j = 0; j < n; j++) {
        const a = point((j * 2) / n - 1, 0),
          b = point(((j + 1) * 2) / n - 1, 0)
        const under = (p: XYZ, dy: number): XYZ => [p[0], p[1] - dy, p[2]]
        this.quad(under(a, 0.24), under(b, 0.24), under(b, 0.42), under(a, 0.42), dark)
        this.quad(a, b, under(b, 0.24), under(a, 0.24), straw ? '#a85122' : '#144960')
        for (let k = 0; k < 4; k++) {
          const pt = (offset: number, row: number) => point(((j + offset) * 2) / n - 1, row / 4)
          const shade = (i === 1 ? 0.68 : 1) * (0.85 + 0.1 * k)
          // The last row on either hip tapers to a single point on the ridge.
          if (i % 2 && k === 3) this.face(pt(0, k), pt(1, k), pt(1, k + 1), colors[j % 5], shade)
          else this.quad(pt(0, k), pt(1, k), pt(1, k + 1), pt(0, k + 1), colors[j % 5], shade)
        }
      }
      for (let k = 0; k < 4; k++)
        this.rod(point(-1, k / 4), point(-1, (k + 1) / 4), 0.15, 0.15, straw ? '#ef811d' : '#07617a')
    }
    this.block(cx, y + h + 0.1, z, w * 1.1, 0.22, 0.38, straw ? '#ab4920' : jade)
    this.block(cx, y + h + 0.27, z, w * 1.12, 0.11, 0.45, straw ? gold : '#6fe5ca')
  }
}

function panel(
  scene: T.Scene,
  name: string,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
) {
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, side: T.DoubleSide }))
  mesh.position.set(x, y, z)
  mesh.name = name
  scene.add(mesh)
  return mesh
}

function hall(s: Scenery, scene: T.Scene) {
  const sign = canvasMap(1024, (c) => {
    c.canvas.height = 188
    c.fillStyle = dark
    c.fillRect(0, 0, 1024, 188)
    c.fillStyle = '#ffc149'
    c.fillRect(6, 6, 1012, 176)
    c.fillStyle = '#a91d1b'
    c.fillRect(10, 10, 1004, 168)
    c.fillStyle = '#fff1bf'
    c.fillRect(20, 20, 984, 148)
    c.font = '900 121px ' + brush
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.transform(1, 0, -0.1, 1, 10, 0)
    c.strokeStyle = c.fillStyle = '#32192a'
    c.lineWidth = 2
    for (const [i, ch] of [...'天下第一武道会'].entries()) {
      c.strokeText(ch, 512 + (i - 3) * 132, 94)
      c.fillText(ch, 512 + (i - 3) * 132, 94)
    }
  })
  const banner = canvasMap(256, (c) => {
    c.canvas.height = 576
    c.fillStyle = '#b61726'
    c.fillRect(0, 0, 256, 576)
    c.fillStyle = '#ef3326'
    c.fillRect(12, 0, 232, 576)
    c.strokeStyle = '#ffd15b'
    c.lineWidth = 5
    c.strokeRect(21, 10, 214, 555)
    crest(c, 128, 158, 93, '#452136', '#fff6d1')
    for (let j = 0; j < 3; j++) {
      c.translate(0, 49)
      c.fillStyle = '#ffb733'
      c.fill(new Path2D('M48 282L128 324 208 282 128 354Z'))
    }
  })
  s.block(0, 2.6, -29, 17, 7, 7, '#ffda8a')
  s.block(0, 2.25, -25.42, 7.1, 6, 0.2, '#471833')
  s.block(0, 1.55, -25.3, 5.9, 4.8, 0.2, '#231932')
  s.block(0, 5.6, -25.34, 17.4, 1, 0.4, '#8f2731')
  s.block(0, 4.32, -25.04, 17.7, 0.45, 0.58, vermilion)
  s.block(0, 4.58, -25, 17.9, 0.12, 0.7, gold)
  s.roof(0, 6.06, -29, 10.05, 5.35, 4.08, true)
  for (let i = 0; i < 6; i++) s.block(0, -0.78 + i * 0.17, -21.6 - i * 0.59, 8, 0.21, 0.64, '#f5cf9a')
  for (const side of [-1, 1]) {
    s.block(5.88 * side, 2, -25.14, 3.2, 3.7, 0.28, '#bf3326')
    for (let j = -2; j <= 2; j++) s.block((5.88 + j * 0.55) * side, 2, -24.96, 0.12, 3.64, 0.15, '#ffab4a')
    for (const x of [3.83, 8.04]) {
      s.block(x * side, 2.65, -24.6, 0.72, 6.6, 0.68, vermilion)
      s.block(x * side - 0.2, 2.65, -24.25, 0.12, 6.6, 0.05, '#ff6a29')
      for (const y of [0.43, 3.85, 5.57]) {
        s.block(x * side, y, -24.6, 0.93, 0.32, 0.98, dark)
        s.block(x * side, y + 0.21, -24.6, 0.98, 0.14, 1, gold)
      }
    }
    // Ribbed lantern, with a brass cap and tassel in the doorway.
    const lx = 5.88 * side
    s.rod([lx, 4.35, -24], [lx, 1.7, -24], 0.048, 0.05, dark)
    s.loft(
      [
        [1.59, 0.12, 0.12, lx, -24],
        [2.2, 0.05, 0.05, lx, -24],
      ],
      gold,
    )
    for (let i = 0; i < 8; i++) {
      const w = 0.3 + 0.27 * Math.sin((pi * i) / 7),
        y = 2.23 + i * 0.17
      s.loft(
        [
          [y, w - 0.05, w - 0.05, lx, -24],
          [y + 0.078, w, w, lx, -24],
          [y + 0.17, w - 0.03, w - 0.03, lx, -24],
        ],
        ['#ff6b1b', '#e72916'],
        12,
      )
    }
    for (const y of [2.16, 3.56])
      s.loft(
        [
          [y, 0.29, 0.29, lx, -24],
          [y + 0.09, 0.29, 0.29, lx, -24],
        ],
        dark,
      )
    const x = 9.1 * side
    s.rod([x, -1, -21.9], [x, 5.8, -21.9], 0.086, 0.08, dark)
    s.rod([x - 1.23, 5.34, -21.88], [x + 1.23, 5.34, -21.88], 0.08, 0.08, gold)
    s.loft(
      [
        [5.74, 0.02, 0.02, x, -21.9],
        [6.02, 0.23, 0.23, x, -21.9],
        [6.31, 0.01, 0.01, x, -21.9],
      ],
      gold,
    )
    panel(scene, 'Festival standard', banner, x, 3.12, -21.77, 1.96, 4.4)
    s.block(18 * side, 1.2, -27, 20, 4.2, 3, '#fff1c5')
    s.block(18 * side, 0.4, -25.4, 20, 0.42, 0.25, '#e56738')
    s.roof(18 * side, 3.27, -27, 10, 2.44, 1.25, false)
    for (let j = 0; j < 6; j++) s.block((10.6 + 3.14 * j) * side, 1.2, -25.42, 0.25, 4.2, 0.39, vermilion)
  }
  panel(scene, 'Tournament sign', sign, 0, 5.44, -23.36, 11.4, 2.1)
}

function spectators(scene: T.Scene, s: Scenery) {
  const rand = random(916)
  const colors = ['#ff4932', '#26e3ca', '#ffbe27', '#ff7989', '#efefc5', '#567cd3', '#f69f50']
  const crowd = canvasMap(2048, (c) => {
    c.canvas.height = 384
    c.fillStyle = '#314062'
    c.fillRect(0, 0, 2048, 384)
    for (let j = 0; j < 7; j++) {
      c.fillStyle = '#748492'
      c.fillRect(0, j * 56 + 10, 2048, 10)
      for (let i = -1; i < 43; i++) {
        const x = i * 49 + rand() * 18,
          y = j * 56 + 16 + rand() * 18
        const skin = ['#ffe2aa', '#efa26b', '#c77959'][Math.floor(rand() * 3)]
        const shirt = colors[Math.floor(rand() * colors.length)]
        if (rand() < 0.33) {
          c.strokeStyle = skin
          c.lineWidth = 9
          c.beginPath()
          c.moveTo(x - 32, y - 15)
          c.lineTo(x - 14, y + 28)
          c.lineTo(x + 14, y + 28)
          c.lineTo(x + 32, y - 16)
          c.stroke()
        }
        circle(c, x, y + 40, 26, shirt)
        circle(c, x, y, 19, rand() < 0.8 ? '#362646' : '#c85439')
        circle(c, x, y + 5, 15, skin)
        circle(c, x + 5, y + 4, 1.7, dark)
        circle(c, x - 5, y + 4, 1.7, dark)
        if (rand() < 0.21) {
          c.fillStyle = colors[Math.floor(rand() * colors.length)]
          c.fillRect(x - 20, y - 12, 40, 9)
        }
      }
    }
  })
  for (let side = 0; side < 4; side++) {
    const a = (side * pi) / 2
    const pt = (x: number, y: number, z: number): XYZ => [
      x * Math.cos(a) + z * Math.sin(a),
      y,
      z * Math.cos(a) - x * Math.sin(a),
    ]
    const sections = side === 0 ? [-1, 1] : [-1, 0, 1]
    for (const i of sections) {
      const width = i && side === 0 ? 15 : 16,
        center = i * (side === 0 ? 17.9 : 16)
      const stands = panel(scene, 'Grandstand', crowd, ...pt(center, 1.45, -22.7), width, 4.35)
      stands.rotation.set(-0.44, a, 0, 'YXZ')
      const edge = (x: number, y: number) => pt(center + x, y, -21.6)
      s.quad(
        edge(-width / 2, -1),
        edge(width / 2, -1),
        edge(width / 2, 0.53),
        edge(-width / 2, 0.53),
        '#fff4c5',
      )
      s.rod(edge(-width / 2, 0.53), edge(width / 2, 0.53), 0.09, 0.09, vermilion)
    }
    // Suspended triangular pennants.
    for (const offset of [-17, 0, 17]) {
      if (side === 0 && offset === 0) continue
      // Keep the rope and flagpoles outside the maximum mobile camera orbit.
      const p = (k: number) => pt(offset + k * 8.5, 5.8 + 1.4 * k * k, -24.7)
      if (side === 0) {
        const end = offset > 0 ? 1 : -1
        s.rod(pt(offset + 8.5 * end, -1, -24.7), p(end), 0.07, 0.06, dark)
        s.rod(pt(offset - 8.5 * end, 5.34, -21.88), p(-end), 0.07, 0.06, dark)
      } else s.rod(pt(offset + 8.5, -1, -24.7), p(1), 0.07, 0.06, dark)
      for (let j = 0; j < 15; j++) {
        const k = (j * 2) / 15 - 1,
          l = k + 2 / 15
        s.rod(p(k), p(l), 0.021, 0.021, dark, 3)
        const v = p((k + l) * 0.5)
        v[1] -= 0.9
        s.face(p(k + 0.018), p(l - 0.018), v, colors[(j + side) % colors.length])
      }
    }
  }
}

function islands(s: Scenery) {
  const rand = random(1949)
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      x = Math.cos(a) * 58,
      z = Math.sin(a) * 58
    const h = 5 + rand() ** 2 * 10
    s.loft(
      [
        [-3, 13, 13, x, z],
        [0.68 * h, 7, 7, x, z],
        [h, 2, 2, x, z],
      ],
      i % 2 ? '#3ca1b3' : '#2586ae',
      7,
    )
  }
  function palm(x: number, z: number, h: number) {
    const lean = rand() * 4 - 2
    const stem = (t: number): XYZ => [x + lean * t * t, t * (h + 1) - 1, z]
    for (let j = 0; j < 14; j++) {
      const a = stem(j / 14),
        b = stem((j + 1) / 14)
      s.rod(a, b, 0.29 - j * 0.008, 0.24 - j * 0.008, j % 3 ? '#ae5832' : '#c36e39')
      a[0] -= 0.12
      b[0] -= 0.12
      a[2] += 0.1
      b[2] += 0.1
      s.rod(a, b, 0.15, 0.1, '#edaa5c', 4)
    }
    for (let j = 0; j < 12; j++) {
      const a = j * 2.4,
        len = 2.4 + rand() * 1.9,
        rise = j % 2 ? 3.1 : 1.6
      const leaf = (t: number, sign: number): XYZ => {
        const d = t * len,
          w = sign * (0.04 + 0.56 * Math.sin(pi * t))
        return [
          x + lean + Math.sin(a) * d + Math.cos(a) * w,
          h + rise * t * (2.2 - t) - 3.1 * t * t - Math.abs(w) * 0.62,
          z + Math.cos(a) * d - Math.sin(a) * w,
        ]
      }
      for (const side of [-1, 1]) {
        const color = j % 2 ? (side > 0 ? '#37b948' : '#84d82c') : side > 0 ? '#008951' : '#21ac51'
        for (let k = 0; k < 7; k++) {
          const t = k / 7,
            u = (k + 1) / 7
          s.quad(leaf(t, 0), leaf(u, 0), leaf(u, side), leaf(t, side * 0.68), color)
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    palm(12 * side, -24, side < 0 ? 8.5 : 9.6)
    palm(17 * side, -26, 7.2)
    for (let j = 0; j < 7; j++) palm((25 + rand() * 2) * side, -23 + j * 7, 6 + rand() * 5)
    for (let j = 0; j < 3; j++) palm((4 + 7 * j) * side, 25, 7 + rand() * 4)
  }
}

export function buildTournament(scene: T.Scene) {
  const sky = skyline()
  scene.background = sky
  scene.fog = new T.FogExp2('#b7eaff', 0.012)
  daylight(scene)
  const s = new Scenery()
  s.block(0, -1.2, 0, 100, 0.4, 100, '#80c948')
  s.block(0, -0.55, 0, 32, 1.08, 32, '#b89486')
  scene.add(platform())
  hall(s, scene)
  spectators(scene, s)
  islands(s)
  const world = s.mesh(new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  world.name = 'Island dojo'
  scene.add(world)
  return (_time: number, yaw: number, pitch: number) => {
    sky.offset.set(yaw / tau, (pitch - 0.31) * 0.98)
  }
}
