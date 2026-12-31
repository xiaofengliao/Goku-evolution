const storageKey = 'island.camera.pitch'

export function pitchControl() {
  const toggle = document.getElementById('pitchToggle')!
  const panel = document.getElementById('pitchPanel')!
  const readout = document.getElementById('pitchValue')!
  const slider = document.getElementById('pitch') as HTMLInputElement
  let degrees = Number(slider.defaultValue)

  function display() {
    degrees = slider.valueAsNumber
    readout.textContent = degrees + '°'
    slider.setAttribute('aria-valuetext', degrees + ' 度')
  }
  function save() {
    try {
      localStorage.setItem(storageKey, slider.value)
    } catch {
      // Standalone files may be denied access to browser storage.
    }
  }
  try {
    const saved = Number(localStorage.getItem(storageKey))
    if (Number.isInteger(saved) && saved >= Number(slider.min) && saved <= Number(slider.max))
      slider.valueAsNumber = saved
  } catch {
    // Use the original view when storage is unavailable.
  }
  display()
  slider.oninput = display
  slider.onchange = save
  // Keep native range keys when tabbing, but hand movement back after dragging.
  slider.onkeydown = (e) => {
    if (e.code.startsWith('Arrow')) e.stopPropagation()
  }
  slider.onpointerup = () => slider.blur()
  document.getElementById('pitchReset')!.onclick = () => {
    slider.value = slider.defaultValue
    display()
    save()
  }

  function setOpen(open: boolean) {
    panel.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
  }
  toggle.onclick = (e) => {
    setOpen(panel.hidden)
    if (!panel.hidden && e.detail === 0) slider.focus()
  }
  window.addEventListener('pointerdown', (e) => {
    const target = e.target as Node
    if (!panel.hidden && !panel.contains(target) && !toggle.contains(target)) setOpen(false)
  })

  return {
    get degrees() {
      return degrees
    },
    close: () => setOpen(false),
    handleKey(code: string) {
      if (code === 'Escape' && !panel.hidden) {
        setOpen(false)
        toggle.focus()
        return true
      }
      if (code !== 'BracketLeft' && code !== 'BracketRight') return false
      slider.stepUp(code === 'BracketLeft' ? -1 : 1)
      display()
      save()
      return true
    },
  }
}
