import { techniqueMenu, shortcut } from './tech-menu'
import { techniqueEffects } from './tech-effects'
import { encounterDisplay } from './encounter-display'
import type { Monster } from './encounters'
import { scatter, parseSeed, randomSeed } from './placements'
import { Expedition } from './exploration'
import { journal } from './journal'
import { veil } from './fog'
import { islandOrbs } from './finds'
import { inhabitants } from './bestiary'
import { heroScale } from './scale'
import * as T from 'three'
import { clamp, floor, limits, midX, midZ, region, spawn, type Point } from './map'
import { Navigation } from './navigation'
import { terrain } from './ground'
import { woodland } from './nature'
import { landmarks } from './landmarks'
import { monuments } from './monuments'
import { butterflies } from './wildlife'
import { playerLocator } from './locator'
import { Walker } from './walker'
import { Pace, travelHeight } from './pace'
import { joystick } from './joystick'
import { groundWindow, pitchControl } from './pitch'
import { radar } from './radar'
import './style.css'
import './hunt.css'

const byId = (id: string) => document.getElementById(id)!
const canvas = byId('island') as HTMLCanvasElement
function start() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  const hero = new Walker(heroScale)
  const locate = playerLocator(scene)
  const landscape = terrain(hero.root.position)
  const ground = landscape.group
  scene.add(ground)
  const breeze = woodland(scene)
  landmarks(scene)
  const rotateMill = monuments(scene)
  const flutter = butterflies(scene)
  const glimmer = islandOrbs(scene)
  const mist = veil(scene)
  let run: Expedition | undefined
  let warning: Monster | undefined, accepted: Monster | undefined
  const encounters = encounterDisplay(scene, act)
  const effects = techniqueEffects(scene)
  scene.add(hero.root)
  renderer.shadowMap.autoUpdate = false
  const sun = new T.DirectionalLight(0xffefcb, 2.12)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -18, right: 18, bottom: -18, top: 18, near: 0.2, far: 70 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.017
  sun.shadow.bias = -0.00019
  scene.add(sun, sun.target, new T.HemisphereLight(0xfff9ff, 0xb9bdf4, 1.65))
  const camera = new T.OrthographicCamera(-12, 12, 6.75, -6.75, 0.1, 95)
  const angle = pitchControl()
  const nav = new Navigation()
  const pos = { ...spawn }
  const pace = new Pace()
  let route: Point[] = [],
    zoom = 1,
    time = 0
  const keys = new Set<string>()
  // Capture directional taps that begin and end between two render frames.
  const taps = new Set<string>()
  const overlay = byId('overlay')
  const pointers = new Map<number, T.Vector2>()
  let pinch = 0,
    dragged = false
  const stick = joystick(byId('joystick'), byId('thumb'), () => {
    route.length = 0
    taps.clear()
    dragged = true
  })
  function releaseInputs() {
    keys.clear()
    taps.clear()
    stick.reset()
    pointers.clear()
  }
  const book = inhabitants(scene, () => {
    angle.close()
    releaseInputs()
  })
  const hint = byId('hint')
  let expires = 8
  if (matchMedia('(any-pointer: coarse)').matches) hint.textContent = '摇杆快跑　·　轻触寻路　·　双指缩放'
  function notify(text: string) {
    expires = time + 2.5
    hint.textContent = text
    hint.style.opacity = '1'
  }
  function resize() {
    stick.reset()
    const ratio = innerWidth / innerHeight
    const width = clamp(13.5 * ratio, 10, 25)
    const h = Math.min(width / ratio, 17, 27 / ratio)
    camera.top = h * 0.58
    camera.bottom = -h * 0.42
    camera.right = (h * ratio) / 2
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(2400000 / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  window.addEventListener('resize', resize)
  const marker = new T.Mesh(
    new T.RingGeometry(0.26, 0.33, 36).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xfff2a6, transparent: true, opacity: 0.95, depthTest: false }),
  )
  marker.renderOrder = 5
  scene.add(marker)
  function go(target: Point) {
    if (stick.active) return
    taps.clear()
    warning = accepted = undefined
    route = nav.route(pos, target, run?.known)
    const end = route[route.length - 1]
    if (Math.abs(target.x - midX) > limits.x || Math.abs(target.z - midZ) > limits.z)
      notify('目的地在区域外，前往最近的边界')
    else if (Math.hypot(end.x - target.x, end.z - target.z) > 0.74)
      notify(run ? '先前往已探明的可达位置' : '前往最近可站立的位置')
    marker.position.set(end.x, Math.max(0, floor(end.x, end.z)) + 0.08, end.z)
  }
  const map = radar(byId('map') as HTMLCanvasElement, pos, nav, go, (destination) => {
    route = []
    Object.assign(pos, destination)
    zoom = 0.87
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    hero.reset()
    pace.stop()
    renderer.shadowMap.needsUpdate = true
  })
  const menu = techniqueMenu(
    () => run,
    map.localMap,
    () => {
      angle.close()
      releaseInputs()
    },
    (skill) => {
      if (skill !== 'flare') {
        route = []
        warning = accepted = undefined
        pace.stop()
      }
      if (skill === 'warp') {
        const dest = run!.position
        hero.reset(Math.atan2(pos.x - dest.x, pos.z - dest.z))
        Object.assign(pos, dest)
      }
      renderer.shadowMap.needsUpdate = true
    },
  )
  function openMap(sense = false, slot?: number) {
    angle.close()
    releaseInputs()
    map.open(route, sense, slot)
  }
  byId('openMap').onclick = () => openMap()
  function focus(value: number) {
    zoom = clamp(value, 0.84, 2.24)
  }
  function home() {
    route = []
    warning = accepted = undefined
    Object.assign(pos, spawn)
    zoom = 1
    releaseInputs()
    hero.reset()
    pace.stop()
    renderer.shadowMap.needsUpdate = true
  }
  const log = journal(openMap, reset, () => {
    angle.close()
    releaseInputs()
  })
  function reset(mode: 'title' | 'hunt' | 'roam', code?: number) {
    home()
    camera.zoom = 1
    run = mode === 'hunt' ? new Expedition(nav, scatter(nav, code ?? randomSeed(run?.seed))) : undefined
    map.setRun(run)
    log.setMode(mode, run)
    notify(run ? '虚线内会惊醒怪物　·　靠近后可交战' : '自由漫游　·　打开全岛地图看景')
    expires = time + 5
    skipClock = true
  }
  function hide() {
    angle.close()
    stick.reset()
    overlay.classList.toggle('hidden')
  }
  byId('near').onclick = () => focus(zoom * 1.22)
  byId('far').onclick = () => focus(zoom / 1.22)
  byId('home').onclick = () => {
    if (!run) home()
  }
  byId('hide').onclick = hide
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || log.launch.open || menu.dialog.open) return
    if (log.dialog.open) {
      if (e.code === 'KeyP' && !e.repeat && !run?.outcome) log.dialog.close()
      return
    }
    if (e.code === 'KeyM' && !e.repeat && !book.dialog.open) {
      if (map.dialog.open) map.dialog.close()
      else openMap()
      return
    }
    if (map.dialog.open) return
    if (e.code === 'KeyB' && !e.repeat) {
      if (book.dialog.open) book.dialog.close()
      else book.open()
      return
    }
    if (book.dialog.open) return
    if (e.code === 'KeyP' && !e.repeat) {
      log.open()
      return
    }
    const skill = shortcut(e.code)
    if (run && skill && !e.repeat) {
      menu.open(skill)
      return
    }
    if (run && e.code === 'KeyF' && !e.repeat) act()
    if (run && e.code === 'KeyQ' && !e.repeat) {
      openMap(true)
      return
    }
    if (angle.handleKey(e.code)) return
    if (e.code.startsWith('Arrow')) e.preventDefault()
    if (e.code === 'KeyH' && !e.repeat) hide()
    if (!run && e.code === 'KeyR') home()
    if (e.code === 'Escape') route = []
    if (e.key === '+' || e.key === '=') focus(zoom * 1.16)
    if (e.key === '-') focus(zoom / 1.16)
    if (!e.repeat && /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) taps.add(e.code)
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  canvas.onwheel = (e) => {
    e.preventDefault()
    focus(zoom * Math.exp(-e.deltaY * 0.0013))
  }
  const spacing = () => {
    const [a, b] = pointers.values()
    return a.distanceTo(b)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
    dragged = stick.active || pointers.size > 1
    if (pointers.size === 2) pinch = spacing()
  }
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return
    pointers.get(e.pointerId)!.set(e.clientX, e.clientY)
    if (pointers.size === 2) {
      const d = spacing()
      if (pinch > 0) focus((zoom * d) / pinch)
      pinch = d
    }
  }
  canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId)
  }
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId) || dragged) return
    const cast = new T.Raycaster()
    cast.setFromCamera(
      new T.Vector2((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight),
      camera,
    )
    const hit = cast.intersectObject(ground, true)[0]
    if (book.pick(cast, hit?.distance ?? Infinity)) return
    if (hit) go(hit.point)
  }
  window.addEventListener('blur', releaseInputs)
  document.addEventListener('visibilitychange', () => {
    skipClock = true
    if (document.hidden) {
      releaseInputs()
      if (run && !menu.dialog.open && !log.dialog.open && !map.dialog.open && !book.dialog.open) log.open()
    }
  })
  const axis = (a: string, b: string) => Number(keys.has(a) || keys.has(b) || taps.has(a) || taps.has(b))
  function act() {
    if (!run || run.outcome) return
    if (warning && route.length) {
      accepted = warning
      warning = undefined
    } else if (run.fighting) run.fighting = undefined
    else if (run.engage()) {
      route = []
      releaseInputs()
      pace.stop()
    }
  }
  function permit(from: Point, to: Point) {
    if (!run) return true
    if (run.blocker(from, to)) return false
    if (route.length) {
      warning = run.monsters.find((m) => m.id <= 2 && m !== accepted && m.alerts(to))
      if (warning) return false
    }
    return true
  }
  function advance(dt: number, seconds: number) {
    if (run?.channeling) {
      const cast = run.lastCast!
      run.advance(pos, seconds, dt)
      hero.update(pos, 0, 0, dt, time, Infinity, cast.target ?? cast.to, run.elapsed - cast.at)
      return
    }
    const dx = stick.active ? stick.direction.x : axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft')
    const dz = stick.active ? stick.direction.z : axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp')
    if (dx || dz || !route.length) warning = accepted = undefined
    const step = pace.advance(pos, dx, dz, route, nav, dt, run ? permit : undefined)
    run?.advance(pos, seconds, dt)
    hero.update(pos, step.dx, step.dz, dt, time, step.remaining, run?.fighting)
  }
  let skipClock = true
  for (const dialog of [menu.dialog, map.dialog, book.dialog, log.dialog, log.launch]) {
    dialog.addEventListener('close', () => {
      skipClock = true
    })
  }
  let settle = 0,
    then = performance.now(),
    label = ''
  function frame(now: number) {
    // A slow GPU must not buy extra play time. Cap only the movement integrator.
    const elapsed = Math.max(0, (now - then) * 0.001)
    const dt = Math.min(elapsed, 0.09)
    then = now
    if (menu.dialog.open || map.dialog.open || book.dialog.open || log.dialog.open || document.hidden) {
      skipClock = true
      if (book.dialog.open) book.draw(now * 0.001)
      requestAnimationFrame(frame)
      return
    }
    const activeSeconds = skipClock ? 0 : elapsed
    skipClock = false
    const x = pos.x,
      z = pos.z
    // Keep step events and changes of heading even on a slow render frame.
    const ticks = Math.max(1, Math.ceil(dt * 90))
    for (let tick = 0; tick < ticks; tick++) {
      time += dt / ticks
      advance(dt / ticks, activeSeconds / ticks)
      if (run?.outcome) break
    }
    taps.clear()
    const y = travelHeight(pos.x, pos.z) + 1.19 * heroScale
    const pitch = T.MathUtils.degToRad(angle.degrees)
    camera.position.set(pos.x, y + 36 * Math.sin(pitch), pos.z + 36 * Math.cos(pitch))
    camera.lookAt(pos.x, y, pos.z)
    camera.zoom = T.MathUtils.damp(camera.zoom, zoom, 16, dt)
    camera.updateProjectionMatrix()
    landscape.update(pos, groundWindow(camera, pitch, y))
    locate(camera, hero.root.position, !overlay.classList.contains('hidden'))
    if (x !== pos.x || z !== pos.z) settle = time + 0.31
    if (time <= settle || run?.channeling) renderer.shadowMap.needsUpdate = true
    const sx = Math.round(pos.x),
      sz = Math.round(pos.z)
    sun.position.set(sx - 15, 24, sz + 6)
    sun.target.position.set(sx, 0, sz)
    marker.visible = route.length > 0
    marker.scale.setScalar(1 + 0.17 * Math.sin(7 * time))
    landscape.time.value = time
    const current = region(pos.x, pos.z)
    if (label !== current) {
      label = current
      byId('region').textContent = current
    }
    if (time > expires && hint.style.opacity !== '0') hint.style.opacity = '0'
    if (book.animate(time, pos, run)) renderer.shadowMap.needsUpdate = true
    camera.updateMatrixWorld()
    encounters(camera, time, run, warning)
    effects(run, hero.root, time)
    menu.update()
    flutter(time)
    glimmer(time, run)
    mist(run)
    log.update()
    rotateMill(time)
    breeze.value = time
    map.draw(hero.root.rotation.y, route)
    renderer.render(scene, camera)
    if (run?.outcome) log.open()
    requestAnimationFrame(frame)
  }
  const params = new URLSearchParams(location.search)
  const mode = params.get('mode')
  reset(mode === 'roam' || mode === 'hunt' ? mode : 'title', parseSeed(params.get('seed')))
  frame(then)
  byId('loading').remove()
}
requestAnimationFrame(() => {
  try {
    start()
  } catch (e) {
    byId('loading').textContent = '无法启动场景，请使用支持 WebGL 2 且开启硬件加速的浏览器。'
    throw e
  }
})
