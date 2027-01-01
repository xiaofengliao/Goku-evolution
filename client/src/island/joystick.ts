// The canvas owns pointer capture. A tap can still select or route through the
// stick area until the finger actually leaves the dead zone.
export function joystick(pad: HTMLElement, thumb: HTMLElement, takeControl: () => void) {
  const direction = { x: 0, z: 0 }
  let pointer: number | undefined
  let centerX = 0,
    centerY = 0,
    radius = 0,
    active = false

  function start(e: PointerEvent) {
    if (pointer !== undefined || e.pointerType !== 'touch' || e.button !== 0) return
    if (e.clientX > innerWidth * 0.45 || e.clientY < innerHeight * 0.52) return
    pointer = e.pointerId
    centerX = e.clientX
    centerY = e.clientY
    pad.style.left = centerX + 'px'
    pad.style.top = centerY + 'px'
    pad.classList.add('held')
    radius = pad.getBoundingClientRect().width / 2
  }

  function steer(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    const dx = e.clientX - centerX,
      dz = e.clientY - centerY
    const length = Math.hypot(dx, dz)
    const scale = length > radius * 0.16 ? 1 / length : 0
    if (scale && !active) {
      active = true
      takeControl()
    }
    direction.x = dx * scale
    direction.z = dz * scale
    const reach = Math.min(radius * 0.62, length)
    thumb.style.transform = `translate(${direction.x * reach}px, ${direction.z * reach}px)`
  }
  function reset() {
    if (pointer === undefined) return
    pointer = undefined
    active = false
    direction.x = direction.z = 0
    pad.classList.remove('held')
    thumb.style.removeProperty('transform')
  }
  return {
    start,
    steer,
    release(e: PointerEvent) {
      if (pointer === e.pointerId) reset()
    },
    direction,
    reset,
    get active() {
      return active
    },
  }
}
