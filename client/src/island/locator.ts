import { passage } from './ridges'
import { floor } from './map'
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
  // Only the section of the tunnel floor hidden by the mountain is outlined.
  // Its wider transparent margins also make a usable touch target.
  const strip = document.createElement('canvas')
  strip.width = strip.height = 64
  const ink = strip.getContext('2d')!
  ink.fillStyle = '#442419b0'
  ink.fillRect(0, 26, 64, 12)
  ink.fillStyle = '#ffdf86'
  ink.fillRect(9, 29, 39, 6)
  const stripe = new T.CanvasTexture(strip)
  stripe.wrapS = T.RepeatWrapping
  stripe.colorSpace = T.SRGBColorSpace
  const guide = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: stripe, transparent: true, depthFunc: T.GreaterDepth, depthWrite: false }),
  )
  guide.renderOrder = 4
  guide.visible = false
  scene.add(guide)
  const direction = new T.Vector3()
  function update(camera: T.OrthographicCamera, feet: T.Vector3, visible: boolean) {
    const tunnel = visible && passage(feet.x, feet.z)
    guide.visible = false
    if (tunnel) {
      const y = floor(tunnel.x, tunnel.z)
      guide.visible = feet.y < y + 1
      guide.position.set(tunnel.x, y + 0.06, tunnel.z)
      guide.scale.set(2 * tunnel.length, 1, 2.2)
      guide.rotation.y = -tunnel.angle
      stripe.repeat.x = Math.round(1.45 * tunnel.length)
    }
    arrow.visible = visible
    if (!visible) return
    // Move the depth test toward the eye, clear of the player's own head and arms.
    arrow.position.copy(feet)
    arrow.position.y += 1.94 * heroScale
    arrow.position.addScaledVector(camera.getWorldDirection(direction), -1.2 * heroScale)
    arrow.scale.setScalar((26 * (camera.top - camera.bottom)) / (camera.zoom * innerHeight))
  }
  function walkTarget(ray: T.Raycaster, ground: T.Intersection) {
    const hit = guide.visible && ray.intersectObject(guide)[0]
    return hit && hit.distance > ground.distance ? hit.point : ground.point
  }
  return { update, walkTarget }
}
