import { bank, bridge, height, house, river, stairsX, trail, trees, type Point } from './map'
import { landmarkScale } from './scale'

const scale = 5
// North is always up, matching the camera. The static layer is painted once.
export function radar(canvas: HTMLCanvasElement, go: (p: Point) => void) {
  const ctx = canvas.getContext('2d')!
  const base = document.createElement('canvas')
  base.width = base.height = 320
  const c = base.getContext('2d')!
  c.translate(160, 160)
  c.scale(scale, scale)
  c.fillStyle = '#143d36'
  c.fillRect(-32, -32, 64, 64)
  for (let z = -25; z < 25; z += 0.4)
    for (let x = -28; x < 28; x += 0.4) {
      c.fillStyle =
        bank(x, z) < 0
          ? '#5ad6dc'
          : trail(x, z) < 0.2
            ? '#efd285'
            : height(x, z) > 2
              ? '#909457'
              : '#92b758'
      c.fillRect(x, z, 0.44, 0.44)
    }
  for (const t of trees) {
    c.beginPath()
    c.arc(t.x, t.z, t.size * 1.86, 0, 2 * Math.PI)
    c.fillStyle = t.variety === 4 ? '#c97556' : '#327548'
    c.fill()
  }
  c.fillStyle = '#c6844a'
  c.fillRect(river(bridge) - 4, bridge - 1.2, 8, 2.4)
  c.save()
  c.translate(house.x, house.z)
  c.scale(landmarkScale, landmarkScale)
  c.fillStyle = '#fff2ce'
  c.fillRect(-2.6, -2, 5.2, 4.7)
  c.fillStyle = '#ec5b36'
  c.fillRect(-3.1, -2.35, 6.2, 3.7)
  c.restore()
  c.fillStyle = '#ec5b36'
  for (let i = 0; i < 7; i++) c.fillRect(stairsX - 1, -2 - 0.81 * i, 2, 0.39)
  c.strokeStyle = '#13322c77'
  c.lineWidth = 8
  c.strokeRect(-28, -23, 56, 46)
  c.fillStyle = '#fff3bc'
  c.font = 'bold 3.7px sans-serif'
  c.textAlign = 'center'
  c.fillText('N', 0, -26)
  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect()
    go({
      x: ((e.clientX - rect.left) / rect.width - 0.5) * 64,
      z: ((e.clientY - rect.top) / rect.height - 0.5) * 64,
    })
  }
  return (p: Point, yaw: number, path: Point[]) => {
    ctx.drawImage(base, 0, 0)
    ctx.save()
    ctx.translate(160, 160)
    ctx.scale(scale, scale)
    if (path.length) {
      ctx.beginPath()
      ctx.moveTo(p.x, p.z)
      for (const t of path) ctx.lineTo(t.x, t.z)
      ctx.lineWidth = 0.74
      ctx.strokeStyle = '#fff7de'
      ctx.stroke()
      ctx.beginPath()
      const end = path[path.length - 1]
      ctx.arc(end.x, end.z, 1.3, 0, Math.PI * 2)
      ctx.fillStyle = '#ffac19'
      ctx.fill()
      ctx.stroke()
    }
    ctx.translate(p.x, p.z)
    ctx.rotate(-yaw)
    ctx.beginPath()
    ctx.moveTo(0, -3.7)
    ctx.lineTo(2.1, 2)
    ctx.lineTo(0, 1.32)
    ctx.lineTo(-2.1, 2)
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#133233'
    ctx.lineWidth = 1.54
    ctx.stroke()
    ctx.fillStyle = '#ff9022'
    ctx.fill()
    ctx.lineWidth = 0.69
    ctx.strokeStyle = 'white'
    ctx.stroke()
    ctx.restore()
  }
}
