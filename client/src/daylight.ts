import * as T from 'three'
import { canvasMap, pi, random, tau } from './shapes'

export function skyline() {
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

export function daylight(scene: T.Scene) {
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
}
