import { heroScale } from './scale'
import * as T from 'three'

// Use the opaque scene's depth buffer to show the arrow only where scenery
// hides the player. Never change a wall, roof or tree to expose the avatar.
export function playerLocator(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')!
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(12, 24)
  ctx.lineTo(48, 34)
  ctx.lineTo(84, 24)
  ctx.lineTo(48, 78)
  ctx.closePath()
  ctx.strokeStyle = '#352010'
  ctx.lineWidth = 17
  ctx.stroke()
  ctx.strokeStyle = '#fff5c0'
  ctx.lineWidth = 9
  ctx.stroke()
  ctx.fillStyle = '#ffab17'
  ctx.fill()
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const arrow = new T.Sprite(new T.SpriteMaterial({ map, depthFunc: T.GreaterDepth, depthWrite: false }))
  arrow.renderOrder = 6
  scene.add(arrow)
  const direction = new T.Vector3()
  return (camera: T.OrthographicCamera, feet: T.Vector3, visible: boolean) => {
    arrow.visible = visible
    if (!visible) return
    // Move the depth test toward the eye, clear of the player's own head and arms.
    arrow.position.copy(feet)
    arrow.position.y += 1.94 * heroScale
    arrow.position.addScaledVector(camera.getWorldDirection(direction), -1.2 * heroScale)
    arrow.scale.setScalar((26 * (camera.top - camera.bottom)) / (camera.zoom * innerHeight))
  }
}
