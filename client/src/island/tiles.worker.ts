import { paint, elevations } from './surface'

self.onmessage = (event: MessageEvent<{ x: number; z: number }>) => {
  const { x, z } = event.data
  const canvas = new OffscreenCanvas(1, 1)
  paint(canvas, x, z)
  const heights = elevations(x, z)
  const bitmap = canvas.transferToImageBitmap()
  self.postMessage({ x, z, bitmap, heights }, { transfer: [bitmap, heights.buffer] })
}
