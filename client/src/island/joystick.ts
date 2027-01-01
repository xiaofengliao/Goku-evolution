// The thumb follows the finger. Outside the dead zone only the heading matters.
export function joystick(pad: HTMLElement, thumb: HTMLElement, takeControl: () => void) {
  const direction = { x: 0, z: 0 }
  let pointer: number | undefined
  let centerX = 0,
    centerY = 0,
    radius = 0

  function steer(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    const dx = e.clientX - centerX,
      dz = e.clientY - centerY
    const length = Math.hypot(dx, dz)
    const scale = length > radius * 0.16 ? 1 / length : 0
    direction.x = dx * scale
    direction.z = dz * scale
    const reach = Math.min(radius * 0.62, length)
    thumb.style.transform = `translate(${direction.x * reach}px, ${direction.z * reach}px)`
  }

  function reset() {
    if (pointer === undefined) return
    const id = pointer
    pointer = undefined
    direction.x = direction.z = 0
    pad.classList.remove('held')
    thumb.style.removeProperty('transform')
    if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id)
  }

  pad.onpointerdown = (e) => {
    if (e.button !== 0 || pointer !== undefined) return
    e.preventDefault()
    const box = pad.getBoundingClientRect()
    radius = box.width / 2
    centerX = box.left + radius
    centerY = box.top + radius
    pad.setPointerCapture(e.pointerId)
    pointer = e.pointerId
    pad.classList.add('held')
    takeControl()
    steer(e)
  }
  pad.onpointermove = steer
  const release = (e: PointerEvent) => {
    if (e.pointerId === pointer) reset()
  }
  pad.onpointerup = release
  pad.onpointercancel = release
  pad.onlostpointercapture = release
  return {
    direction,
    reset,
    get active() {
      return pointer !== undefined
    },
  }
}
