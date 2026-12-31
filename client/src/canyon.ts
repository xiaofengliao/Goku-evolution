import * as T from 'three'
import { Shapes, canvasMap, pi, random, tau, type XYZ } from './shapes'
import { radius } from './combat'

function skyline() {
  const rand = random(2707)
  const sky = canvasMap(2048, (c) => {
    const gradient = c.createLinearGradient(0, 0, 0, 1050)
    gradient.addColorStop(0, '#147bdd')
    gradient.addColorStop(0.4, '#1da9ef')
    gradient.addColorStop(0.85, '#aeeaff')
    gradient.addColorStop(1, '#fff4c8')
    c.fillStyle = gradient
    c.fillRect(0, 0, 2048, 2048)
    for (let i = 0; i < 70; i++) {
      c.fillStyle = 'rgba(233,250,255,.23)'
      const x = rand() * 2400 - 350,
        y = rand() * 680 + 260
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 300, y - (x - 850) * 0.053)
      c.lineTo(x + 130, y + rand() * 9 - (x - 850) * 0.02)
      c.fill()
    }
    // Cumulus banks with sunlit rims and a flat wind-swept base.
    const cloud = (x: number, y: number, s: number) => {
      c.save()
      c.translate(x, y)
      c.scale(s, s)
      const puffs = Array.from({ length: 38 }, () => {
        const a = rand() * 2 - 1
        return [a * 240, -(1 - Math.abs(a)) * rand() * 95, 20 + rand() * 53]
      })
      for (const shade of [0, 1]) {
        c.fillStyle = shade ? '#d4f3ff' : '#fffef1'
        for (const [a, b, r] of puffs) {
          c.beginPath()
          c.ellipse(a + shade * 8, Math.min(-5, b + shade * 28), r, r * 0.89, 0, pi, tau)
          c.fill()
        }
        c.beginPath()
        c.moveTo(-380, 2)
        c.lineTo(-90, -58 + shade * 17)
        c.lineTo(150, -40 + shade * 15)
        c.lineTo(400, 2)
        c.fill()
      }
      c.restore()
    }
    for (let i = 0; i < 12; i++) cloud(rand() * 2200, 840 + rand() * 90, rand() * 0.8 + 0.45)
    cloud(390, 660, 1.35)
    cloud(1550, 624, 1.28)
    cloud(1120, 750, 0.57)
    cloud(770, 588, 0.34)
    for (const [x, y, s] of [
      [807, 612, 1],
      [870, 594, 0.68],
      [914, 650, 0.85],
      [762, 662, 0.59],
      [1220, 628, 0.58],
    ]) {
      c.save()
      c.translate(x, y)
      c.scale(s, s)
      c.fillStyle = '#305584'
      c.beginPath()
      c.moveTo(-19, -7)
      c.quadraticCurveTo(-5, -7, 0, 0)
      c.quadraticCurveTo(5, -8, 18, -9)
      c.quadraticCurveTo(5, -4, 0, 5)
      c.fill()
      c.restore()
    }
    cloud(1750, 440, 0.48)
    cloud(180, 465, 0.48)
  })
  sky.wrapS = T.RepeatWrapping
  return sky
}

function sandstone() {
  const rand = random(523)
  return canvasMap(2048, (c) => {
    c.fillStyle = '#f4b866'
    c.fillRect(0, 0, 2048, 2048)
    const fleck = (x: number, y: number, r: number, color: string) => {
      c.beginPath()
      for (let j = 0; j < 8; j++) {
        const a = (j * tau) / 8,
          d = r * (0.45 + rand() * 0.75)
        c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85)
      }
      c.fillStyle = color
      c.fill()
    }
    for (let i = 0; i < 4000; i++) {
      fleck(rand() * 2048, rand() * 2048, 8 + rand() ** 4 * 135, rand() < 0.5 ? '#ce5e2714' : '#ffec991b')
    }
    for (let i = 0; i < 1050; i++) {
      const x = rand() * 2048,
        y = rand() * 2048
      for (let j = 0; j < 22; j++) {
        const a = x + rand() * 85,
          b = y + rand() * 38
        const r = rand() ** 4 * 7 + 0.5
        fleck(a, b, r, '#b052322f')
        fleck(a, b - r * 0.45, r * 0.72, '#ffe79768')
      }
    }
    function crack(x: number, y: number, angle: number, len: number) {
      let a = angle
      for (let j = 0; j < len; j++) {
        a += rand() * 1.5 - 0.75
        const dx = x + Math.cos(a) * (rand() * 21 + 3),
          dy = y + Math.sin(a) * (rand() * 21 + 3)
        const width = rand() * 2.5 + 0.6
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(dx, dy)
        c.strokeStyle = '#ffdc8b9a'
        c.lineWidth = width + 2
        c.stroke()
        c.lineWidth = width
        c.strokeStyle = '#a04b2c9a'
        c.stroke()
        if (len > 5 && rand() < 0.24) crack(dx, dy, a + 1.3, 4)
        x = dx
        y = dy
      }
    }
    for (let i = 0; i < 245; i++) crack(rand() * 2048, rand() * 2048, rand() * tau, 4 + rand() * 9)
    const edge = c.createRadialGradient(1024, 1024, 480, 1024, 1024, 1000)
    edge.addColorStop(0, '#dd562000')
    edge.addColorStop(1, '#a5361bcf')
    c.fillStyle = edge
    c.fillRect(0, 0, 2048, 2048)
  })
}

export function buildCanyon(scene: T.Scene) {
  const sky = skyline()
  scene.background = sky
  scene.fog = new T.FogExp2('#ffe1d1', 0.0185)
  const sun = new T.DirectionalLight('#fff1ce', 2.25)
  sun.position.set(-12, 19, 8)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  const sc = sun.shadow.camera
  sc.left = sc.bottom = -21
  sc.right = sc.top = 21
  sc.near = 0.1
  sc.far = 60
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.025
  scene.add(sun, new T.HemisphereLight('#fff9ff', '#ffb0a0', 1.8))
  const sand = sandstone()
  sand.anisotropy = 4
  const ground = new T.Mesh(new T.CircleGeometry(26, 128), new T.MeshBasicMaterial({ map: sand }))
  ground.rotation.x = -pi / 2
  scene.add(ground)
  const shade = new T.Mesh(ground.geometry, new T.ShadowMaterial({ color: 0x703045, opacity: 0.58 }))
  shade.rotation.x = -pi / 2
  shade.position.y = 0.012
  shade.receiveShadow = true
  scene.add(shade)

  const rand = random(125)
  const between = (a: number, b: number) => a + (b - a) * rand()
  const pick = (arr: string[]) => arr[Math.floor(arr.length * rand())]
  // Allow frustum culling to skip the rock walls and plants behind the camera.
  const sectors = Array.from({ length: 12 }, () => ({
    cliff: new Shapes(),
    rocks: new Shapes(),
    plants: new Shapes(),
  }))
  const sector = (x: number, z: number) =>
    sectors[Math.floor(((Math.atan2(z, x) + pi) * sectors.length) / tau) % sectors.length]
  // Each eroded pillar has an irregular footprint, undercuts and strata.
  function mesa(x: number, z: number, r: number, h: number, base = -1) {
    const terrain = sector(x, z).cliff
    const sides = Math.floor(between(7, 12)),
      phase = rand() * tau
    const far = Math.hypot(x, z) > 47
    if (z < 0) {
      const gap = Math.min(1, Math.abs(x / z) * 2.5)
      h *= 0.36 + 0.64 * gap
      if (far) h += 2
    }
    const rim = Array.from({ length: sides }, (_, i) => {
      const a = (i * tau) / sides + phase
      const d = between(0.73, 1.21)
      return { x: Math.sin(a) * d, z: Math.cos(a) * d, y: between(-0.057, 0.057) }
    })
    let prev: XYZ[] = []
    const ledges = [
      [0, 1.36],
      [0.17, 1.08],
      [0.22, 1.05],
      [0.23, 0.94],
      [0.46, 0.92],
      [0.48, 0.98],
      [0.56, 1],
      [0.57, 0.89],
      [0.79, 0.88],
      [0.81, 0.92],
      [0.94, 0.95],
      [0.96, 1.02],
      [1, 1],
      [1.015, 0.86],
    ]
    const tones = [
      '#ba4927',
      '#d45a2c',
      '#fd9143',
      '#d95a29',
      '#973330',
      '#da5524',
      '#ff9d4f',
      '#e87236',
      '#b93b21',
      '#ed7632',
      '#aa381f',
      '#f58031',
      '#ffb75a',
    ]
    const lean = between(-0.31, 0.31)
    for (const [k, [e, w]] of ledges.entries()) {
      const row: XYZ[] = rim.map((v) => [x + (v.x * w + e * lean) * r, base + (e + v.y) * h, z + v.z * w * r])
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides
        if (k) {
          const dir = Math.atan2(row[j][2] - row[i][2], row[j][0] - row[i][0])
          const shade = Math.cos(dir - 0.92)
          const tint = far ? '#594c86' : shade < -0.04 ? (k % 3 === 0 ? '#803242' : '#b1392a') : tones[k - 1]
          terrain.quad(prev[i], prev[j], row[j], row[i], tint, (0.76 + shade * 0.41) * between(0.87, 1.07))
        }
        if (k === ledges.length - 1) terrain.face(row[i], row[j], [x, base + 1.02 * h, z], '#ffb961')
      }
      prev = row
    }
  }
  for (let i = 0; i < 74; i++) {
    const a = (tau * i) / 74,
      d = between(48, 78)
    mesa(
      Math.sin(a) * d,
      Math.cos(a) * d,
      between(4, 11),
      between(4, 12) + Math.pow(Math.sin(a * 7), 6) * 9,
      -4,
    )
  }
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32,
      d = between(30, 42)
    if (Math.cos(a) < -0.63) continue
    mesa(Math.sin(a) * d, Math.cos(a) * d, between(3, 7), between(6, 20))
  }
  for (const [x, z, w, h] of [
    [-31, -21, 8, 21],
    [-24, -17, 4, 12],
    [-20, -27, 5, 13],
    [-14, -27, 2, 9],
    [-11, -38, 3.6, 14],
    [-7, -39, 1.6, 12],
    [4, -47, 4, 7],
    [13, -31, 4, 12],
    [18, -30, 3, 10],
    [23, -24, 6, 13],
    [26, -18, 4, 9],
    [32, -16, 7, 21],
  ])
    mesa(x, z, w, h)
  for (let i = 0; i < 70; i++) {
    const a = i * 2.39,
      d = between(24, 29)
    mesa(Math.sin(a) * d, Math.cos(a) * d, between(2, 5), between(2, 6))
  }
  function stone(x: number, z: number, r: number) {
    const terrain = sector(x, z).rocks
    const h = r * between(0.46, 1.1),
      a = rand() * tau
    const points: XYZ[] = [],
      top: XYZ[] = []
    for (let i = 0; i < 6; i++) {
      const t = a + (i * tau) / 6,
        u = Math.cos(t) * r,
        v = Math.sin(t) * r
      points.push([x + u, -0.08 * r, z + v])
      top.push([x + u * 0.68, h * between(0.6, 1), z + v * 0.7])
    }
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6
      terrain.quad(
        points[j],
        points[i],
        top[i],
        top[j],
        Math.cos(a + (i * tau) / 6) < -0.15 ? '#dc7133' : '#a43e28',
        between(0.75, 1.18),
      )
      terrain.face(top[j], top[i], [x, h, z], '#ffac54', between(0.79, 1.09))
      const extend = (p: XYZ): XYZ => [p[0] + r * 0.69, 0.018, p[2] - r * 0.32]
      terrain.face(extend(points[j]), extend(points[i]), [x, 0.018, z], '#b85b35')
    }
  }
  function agave(x: number, z: number, h: number, dry: boolean) {
    const props = sector(x, z).plants
    for (let i = 0; i < 10; i++) {
      const a = rand() * tau,
        s = Math.sin(a),
        c = Math.cos(a),
        u = rand() * 0.85 + 0.1,
        w = h * between(0.06, 0.2)
      const tip: XYZ = [x + c * u * h, h * (1.2 - u) * between(0.67, 1.24), z + s * u * h]
      const knee: XYZ = [x + c * 0.23 * h, h * 0.3, z + s * 0.23 * h]
      const base: XYZ = [x, 0, z]
      for (const sign of [-1, 1]) {
        const b: XYZ = [x + s * w * sign, 0.09 * h, z - c * w * sign]
        const color = dry
          ? pick(['#ffdc4c', '#fff084', '#ef9021'])
          : pick(['#227061', '#73a230', '#a6b735', '#396b42'])
        props.face(base, b, knee, color, 0.6)
        props.face(b, tip, knee, color, between(0.8, 1.24))
      }
    }
  }
  for (let i = 0; i < 205; i++) {
    const a = rand() * tau,
      d = between(15, 23),
      x = Math.sin(a) * d,
      z = Math.cos(a) * d
    stone(x, z, between(0.22, 1.25) + (d - 15) * 0.17)
    agave(x + 1, z, between(0.5, 1.8), i % 3 === 1)
  }
  for (let i = 0; i < 380; i++) {
    const a = rand() * tau,
      d = between(4, 16)
    const r = between(0.03, 0.17)
    const x = d * Math.sin(a),
      z = d * Math.cos(a)
    stone(x, z, r)
    if (i % 7 === 0) agave(x + 0.16, z, between(0.13, 0.45), true)
  }
  const fabric = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const standards: T.Mesh[] = []
  function flags(x: number, z: number, dir: number) {
    const banners = new Shapes()
    const h = between(6.5, 8)
    for (let i = 0; i < 3; i++) {
      const u = x + i * dir * 5,
        v = z + i * 1.5,
        height = h - i * 0.8
      banners.rod([u, 0, v], [u, height, v], 0.13, 0.093, '#492531')
      for (const off of [0.22, 0.4, 1.05])
        banners.rod([u, height - off - 0.12, v], [u, height - off, v], 0.145, 0.135, '#f1b040')
      if (i === 0) {
        banners.rod([u - 1.15, height - 0.8, v], [u + 1.15, height - 0.8, v], 0.076, 0.06, '#41252d')
        banners.quad(
          [u - 0.88, height - 0.8, v],
          [u + 0.88, height - 0.8, v],
          [u + 0.86, height - 3.8, v],
          [u - 0.88, height - 4.15, v],
          '#d52119',
        )
        for (const sign of [-1, 1]) {
          banners.face(
            [u + 0.88 * sign, height - 3.6, v],
            [u, height - 3.6, v],
            [u + 0.86 * sign, height - 4.7, v],
            '#d52119',
          )
          banners.rod(
            [u, height - 1.23, v + 0.02],
            [u + sign * 0.57, height - 2, v + 0.02],
            0.065,
            0.065,
            '#ffd163',
          )
          banners.rod(
            [u, height - 2.85, v + 0.02],
            [u + sign * 0.57, height - 2, v + 0.02],
            0.065,
            0.065,
            '#ffd163',
          )
        }
        banners.face(
          [u, height - 1.57, v + 0.04],
          [u - 0.26, height - 2.23, v + 0.04],
          [u + 0.26, height - 2.23, v + 0.04],
          '#fff1b5',
        )
      }
      if (i === 2) break
      const line = (t: number): XYZ => [
        u + dir * t * 5,
        height - 0.44 - t * 0.8 - Math.sin(t * pi) * 0.96,
        v + t * 1.5,
      ]
      for (let j = 0; j < 10; j++) {
        const a = line(j * 0.1),
          b = line((j + 1) * 0.1)
        banners.rod(a, b, 0.025, 0.024, '#562920', 4)
        if (j % 2)
          banners.face(
            a,
            [b[0] + dir * 0.22, b[1], b[2]],
            [b[0] + 0.13, b[1] - 0.82, b[2] + 0.19],
            pick(['#f43920', '#ffbb24', '#13878d']),
          )
      }
    }
    const mesh = banners.mesh(fabric)
    mesh.geometry.computeBoundingSphere()
    standards.push(mesh)
    scene.add(mesh)
  }
  flags(-14.5, -10, -1)
  flags(14.5, -10, 1)
  flags(-16, 6, -1)
  flags(16, 6, 1)
  flags(0, 18, 1)
  const stoneMat = new T.MeshBasicMaterial({ vertexColors: true })
  for (const s of sectors) {
    scene.add(s.cliff.mesh(stoneMat), s.rocks.mesh(stoneMat), s.plants.mesh(fabric))
  }
  const boundary = new T.Mesh(
    new T.RingGeometry(radius + 0.3, radius + 0.37, 180),
    new T.MeshBasicMaterial({ color: '#fff4af', transparent: true, opacity: 0.68 }),
  )
  boundary.rotation.x = -pi / 2
  boundary.position.y = 0.023
  scene.add(boundary)
  const motes = new T.BufferGeometry()
  const dust = Array.from({ length: 280 }, () => [between(-18, 18), rand() ** 2 * 5, between(-18, 18)]).flat()
  motes.setAttribute('position', new T.Float32BufferAttribute(dust, 3))
  const speck = canvasMap(32, (c) => {
    c.fillStyle = 'white'
    c.beginPath()
    c.moveTo(16, 0)
    c.lineTo(23, 16)
    c.lineTo(16, 32)
    c.lineTo(9, 16)
    c.fill()
  })
  const particles = new T.Points(
    motes,
    new T.PointsMaterial({
      map: speck,
      size: 0.038,
      color: '#fff4b3',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  )
  scene.add(particles)
  return (t: number, yaw: number, pitch: number, camera: T.Camera) => {
    for (const flag of standards)
      flag.visible = flag.geometry.boundingSphere!.center.distanceTo(camera.position) > 10
    // Avoid a banner between the fighters and the camera on the outer rim.
    sky.offset.set(yaw / tau, (pitch - 0.31) * 0.98)
    particles.rotation.y = t * 0.026
    particles.position.y = Math.sin(t) * 0.14
  }
}
