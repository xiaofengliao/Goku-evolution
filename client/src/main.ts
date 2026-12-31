import { Showcase } from './goku/showcase'
import { Battle, emptyInput, type Action, type Point } from './combat'
import { View } from './view'
import { byId, menu, refresh, stageInfo } from './hud'
import { icon } from './icons'
import { sound, toggle, wake } from './sound'

function createView() {
  try {
    return new View(byId('game') as HTMLCanvasElement)
  } catch (error) {
    byId('hud').innerHTML =
      '<div id="overlay"><section class="dialog">无法启动 3D 战场，请使用支持 WebGL 2 的浏览器，并开启硬件加速。</section></div>'
    throw error
  }
}
const view = createView()
stageInfo(view.tournament)
let battle = new Battle()
let paused = false
let stickId: number | undefined
let joystick: Point = { x: 0, z: 0 }
const stick = byId('stick')
const keys = new Set<string>()
const held = new Map<string, Action>()
const pending = new Set<Action>()
const actions: Record<string, Action> = {
  Space: 'jump',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyQ: 'burst',
  KeyJ: 'punch',
  KeyK: 'shot',
}
const finished = () => battle.mode === 'lost' || battle.mode === 'won'
function resetStick() {
  stickId = undefined
  joystick = { x: 0, z: 0 }
  stick.firstElementChild!.removeAttribute('style')
}
function clearInput() {
  resetStick()
  battle.clearInput()
  held.clear()
  keys.clear()
  pending.clear()
}
function pause() {
  if (finished()) return
  clearInput()
  paused = !paused
  menu(battle, paused)
}
function restart() {
  clearInput()
  paused = false
  battle = new Battle()
  endDelay = 0
  view.effects.tick(2, [])
  menu(battle, false)
}
function press(key: string, action: Action) {
  if (paused || finished()) return
  // Keep even a click shorter than one animation frame.
  held.set(key, action)
  pending.add(action)
}
let showcase: Showcase | undefined
function inspect() {
  if (paused || finished() || showcase?.dialog.open) return
  clearInput()
  showcase ??= new Showcase()
  showcase.open()
}
byId('character').onclick = inspect
byId('pause').onclick = pause
byId('resume').onclick = pause
byId('retry').onclick = restart
byId('switch').onclick = () => {
  if (!paused) return
  view.switchStage()
  stageInfo(view.tournament)
  pause()
}
byId('audio').onclick = () => {
  const on = toggle()
  byId('audio').innerHTML = icon(on ? 'audio' : 'mute')
  byId('audio').setAttribute('aria-label', on ? '关闭音效' : '开启音效')
}
byId('lock').onclick = () => battle.cycle()
window.addEventListener('keydown', (e) => {
  if (showcase?.dialog.open) {
    if (e.code === 'KeyC' && !e.repeat) showcase.dialog.close()
    return
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code === 'Tab' || e.code === 'Space') e.preventDefault()
  if (e.repeat) return
  wake()
  if (e.code === 'KeyC') return inspect()
  if (e.code === 'Escape' || e.code === 'KeyP') return pause()
  if (finished() && e.code === 'Enter') return restart()
  if (paused || finished()) return
  if (e.code === 'Tab') return battle.cycle()
  keys.add(e.code)
  if (actions[e.code]) press(e.code, actions[e.code])
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.code)
  held.delete(e.code)
})
window.addEventListener('blur', () => {
  clearInput()
  if (!paused && !showcase?.dialog.open && battle.mode === 'playing') pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !paused && !showcase?.dialog.open && battle.mode === 'playing') pause()
})
document.addEventListener('contextmenu', (e) => e.preventDefault())
document.addEventListener('pointerdown', (e) => {
  wake()
  const t = e.target as HTMLElement
  if (t.closest('button')) e.preventDefault()
  const skill = t.closest<HTMLElement>('[data-action]')?.dataset.action as Action | undefined
  if (skill) press('ptr' + e.pointerId, skill)
  else if (t === byId('game') && (e.button === 2 || e.button === 0)) {
    press('ptr' + e.pointerId, e.button === 2 ? 'shot' : 'punch')
  }
})
function release(e: PointerEvent) {
  held.delete('ptr' + e.pointerId)
  if (stickId === e.pointerId) resetStick()
}
window.addEventListener('pointerup', release)
window.addEventListener('pointercancel', release)
function steer(e: PointerEvent) {
  if (stickId !== e.pointerId) return
  const { x, y, width } = stick.getBoundingClientRect()
  const u = e.clientX - x - width / 2,
    v = e.clientY - y - width / 2
  // A tap near the center should not change facing or turn a backstep into a dash.
  const distance = Math.hypot(u, v)
  const radius = width * 0.32
  const deadZone = radius * 0.16
  const amount = Math.min(1, Math.max(0, (distance - deadZone) / (radius - deadZone)))
  const scale = distance ? amount / distance : 0
  joystick = { x: u * scale, z: v * scale }
  ;(stick.firstElementChild as HTMLElement).style.transform =
    'translate(' + joystick.x * 78 + '%,' + joystick.z * 78 + '%)'
}
stick.onpointerdown = (e) => {
  stickId = e.pointerId
  stick.setPointerCapture(e.pointerId)
  steer(e)
}
stick.onpointermove = steer

function input() {
  const x = +keys.has('KeyD') - +keys.has('KeyA') + joystick.x
  const z = +keys.has('KeyS') - +keys.has('KeyW') + joystick.z
  const c = Math.cos(view.cameraHeading),
    s = Math.sin(view.cameraHeading)
  const state = emptyInput()
  state.x = x * c - z * s
  state.z = x * s + z * c
  for (const action of held.values()) state[action] = true
  for (const action of pending) state[action] = true
  return state
}

const step = 1 / 120
let endDelay = 0
let last = performance.now(),
  debt = 0
function frame(now: number) {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.12))
  last = now
  if (showcase?.dialog.open) showcase.draw(dt)
  else if (!paused && (!finished() || endDelay > 0)) {
    if (battle.mode === 'ready') battle.frameOpening(innerWidth / innerHeight)
    debt += dt
    while (debt >= step) {
      battle.step(step, input())
      debt -= step
      pending.clear()
    }
    for (const event of battle.events) {
      view.effect(event)
      sound(event)
      if (event.name === 'lost' || event.name === 'won') endDelay = 0.94
    }
    if (endDelay > 0) {
      endDelay -= dt
      if (endDelay <= 0) menu(battle, false)
    }
    battle.events.length = 0
    view.draw(battle, dt)
    refresh(battle, new Set(held.values()), view.cameraHeading)
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
