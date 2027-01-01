import { techniqueMenu, shortcut } from './tech-menu'
import { techniqueEffects } from './tech-effects'
import { encounterDisplay } from './encounter-display'
import { distance, type Monster } from './encounters'
import { species } from './creatures'
import { bolt as shotSpec, techniques, type Aim, type Skill } from './techniques'
import { roamLayout, scatter, parseSeed, randomSeed } from './placements'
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
  let roamSelection: number | undefined
  let chasing: Monster | undefined,
    repath = 0
  let aiming = false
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
  const samples = roamLayout(nav).wildlife
  const encounters = encounterDisplay(scene, select, samples)
  const farZoom = 0.84
  const pos = { ...spawn }
  const pace = new Pace()
  let route: Point[] = [],
    zoom = farZoom,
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
  const book = inhabitants(scene, samples, () => {
    aimWarp(false)
    angle.close()
    releaseInputs()
  })
  const hint = byId('hint')
  const details = byId('openBook') as HTMLButtonElement
  const melee = byId('melee') as HTMLButtonElement
  const bolt = byId('bolt') as HTMLButtonElement
  const blink = document.querySelector<HTMLButtonElement>('#deck [data-skill="warp"]')!
  const proceed = byId('proceed')
  const locked = byId('locked')
  const touch = matchMedia('(any-pointer: coarse)').matches
  if (touch) {
    byId('controlsHelp').textContent = '摇杆快跑，轻触选怪，再点详情。'
    byId('skillHelp').textContent = '点招式攻击，点神识在地图选点。'
  }
  let expires = 8
  if (touch) hint.textContent = '摇杆快跑　·　轻触寻路　·　双指缩放'
  function notify(text: string) {
    hint.classList.add('feedback')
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
    cancelAttack()
    aimWarp(false)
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
  const map = radar(
    byId('map') as HTMLCanvasElement,
    pos,
    nav,
    samples,
    go,
    (destination) => {
      route = []
      Object.assign(pos, destination)
      zoom = farZoom
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      hero.reset()
      pace.stop()
      renderer.shadowMap.needsUpdate = true
    },
    select,
  )
  const menu = techniqueMenu(
    () => run,
    map.localMap,
    () => {
      aimWarp(false)
      angle.close()
      releaseInputs()
    },
    onCast,
  )
  function onCast(skill: Skill) {
    aimWarp(false)
    if (skill !== 'flare') {
      cancelAttack()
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
  }
  function cast(aim: Aim) {
    if (!run) return
    const message = run.previewSkill(aim).error
    if (message) return notify(message)
    if (run.cast(aim)) onCast(aim.skill)
  }
  function aimWarp(active: boolean) {
    if (aiming === active) return
    if (active && run && (run.channeling || run.ki < techniques.warp.cost)) {
      notify(run.channeling ? '正在蓄力' : '瞬移需要 ' + techniques.warp.cost + ' 气')
      return
    }
    aiming = active
    blink.classList.toggle('primed', active)
    canvas.classList.toggle('aiming', active)
    if (active) notify('瞬移 · 左键选择落点，右键取消')
    else hint.style.opacity = '0'
  }
  function cancelAttack() {
    chasing = undefined
    if (run) run.fighting = undefined
  }
  function selection() {
    if (run) return run.selected ? run.monsters.indexOf(run.selected) : undefined
    if (roamSelection !== undefined && !book.visible(roamSelection)) roamSelection = undefined
    return roamSelection
  }
  function select(i?: number) {
    if (run) {
      const m = i === undefined ? undefined : run.monsters[i]
      if (!run.select(m)) return
      if (chasing && chasing !== m) {
        chasing = undefined
        route = []
        warning = accepted = undefined
      }
    } else roamSelection = i
  }
  function inspect() {
    const i = selection()
    if (i === undefined) return notify('先点选一只怪物')
    book.details(i, run?.monsters[i])
  }
  details.onclick = () => (!run && selection() === undefined ? book.open() : inspect())
  function strike() {
    if (!run || run.channeling) return
    const m = run.selected
    if (chasing || run.fighting) {
      const stop = !m || chasing === m || run.fighting === m
      cancelAttack()
      route = []
      if (stop) return
    }
    if (!m) return notify('先选怪，再按连拳')
    aimWarp(false)
    releaseInputs()
    route = []
    warning = accepted = undefined
    chasing = m
    repath = 0
    pursue(run)
  }
  function pursue(session: Expedition) {
    if (!chasing) return
    if (chasing !== session.selected) {
      chasing = undefined
      route = []
      return
    }
    if (session.engage(chasing)) {
      chasing = undefined
      route = []
      pace.stop()
      return
    }
    if (session.elapsed < repath && route.length) return
    if (!route.length || distance(route[route.length - 1], chasing) > 0.75) {
      route = nav.route(pos, chasing, session.known)
      const end = route[route.length - 1]
      if (distance(pos, end) < 0.05) {
        chasing = undefined
        route = []
        notify('通路未探明，请靠近目标')
        return
      }
      marker.position.set(end.x, floor(end.x, end.z) + 0.08, end.z)
    }
    repath = session.elapsed + 0.28
  }
  function shoot() {
    if (!run) return
    const error = run.shoot()
    if (error) return notify(error)
    if (chasing) {
      chasing = undefined
      route = []
    }
    aimWarp(false)
    renderer.shadowMap.needsUpdate = true
  }
  function beam() {
    if (!run?.selected) return notify('先选怪，再释放龟派气功')
    cast({ skill: 'beam', target: run.selected })
  }
  function proceedPastWarning() {
    if (warning && route.length) {
      accepted = warning
      warning = undefined
    }
  }
  proceed.onclick = proceedPastWarning
  melee.onclick = strike
  bolt.onclick = shoot
  blink.onclick = () => menu.open('warp')
  document.querySelector<HTMLButtonElement>('#deck [data-skill="beam"]')!.onclick = beam
  document.querySelector<HTMLButtonElement>('#deck [data-skill="flare"]')!.onclick = () =>
    cast({ skill: 'flare' })
  let lastSelection: number | undefined, lastMode: boolean | undefined
  function updateActions() {
    const i = selection()
    const focus = run?.selected
    locked.hidden = !focus
    if (focus) {
      const status =
        species[focus.id].name +
        ' · ' +
        Math.ceil(focus.hp) +
        ' / ' +
        focus.maxHp +
        ' · ' +
        Math.ceil(distance(focus, pos)) +
        ' 格'
      if (locked.textContent !== status) locked.textContent = status
    }
    if (lastSelection !== i || lastMode !== !!run) {
      lastSelection = i
      lastMode = !!run
      byId('bookLabel').textContent =
        i === undefined ? (run ? '选怪详情' : '怪物图鉴') : touch ? '怪物详情' : '详情 · Y'
      details.disabled = !!run && i === undefined
      details.classList.toggle('locked', i !== undefined)
      details.title =
        i === undefined
          ? run
            ? '先选中怪物，再按 Y 查看详情'
            : '怪物图鉴 (B)'
          : species[samples[i].id].name + ' · 详情 (Y)'
    }
    const stopped = !!warning && !!route.length
    if (proceed.hidden === stopped) proceed.hidden = !stopped
    if (warning && !proceed.hidden)
      proceed.querySelector('span')!.textContent = '将惊醒' + species[warning.id].name + ' · 继续'
    if (!run) return
    const active = !!(run.fighting || chasing)
    melee.classList.toggle('primed', active)
    const set = (button: HTMLElement, label: string) => {
      const span = button.querySelector('span')!
      if (span.textContent !== label) span.textContent = label
    }
    set(melee, run.fighting ? '停手' : chasing ? '停止' : '连拳')
    set(bolt, run.boltCooldown ? run.boltCooldown.toFixed(1) + 's' : '气弹')
    if (melee.disabled !== run.channeling) melee.disabled = run.channeling
    const cooling = run.channeling || run.boltCooldown > 0
    if (bolt.disabled !== cooling) bolt.disabled = cooling
  }
  function openMap(sense = false) {
    aimWarp(false)
    angle.close()
    releaseInputs()
    map.open(route, sense)
  }
  byId('chart').onclick = () => openMap()
  function focus(value: number) {
    zoom = clamp(value, farZoom, 2.24)
  }
  function home() {
    aimWarp(false)
    roamSelection = undefined
    cancelAttack()
    route = []
    warning = accepted = undefined
    Object.assign(pos, spawn)
    zoom = farZoom
    releaseInputs()
    hero.reset()
    pace.stop()
    renderer.shadowMap.needsUpdate = true
  }
  const log = journal(openMap, reset, () => {
    aimWarp(false)
    angle.close()
    releaseInputs()
  })
  function reset(mode: 'title' | 'hunt' | 'roam', code?: number) {
    home()
    camera.zoom = farZoom
    run = mode === 'hunt' ? new Expedition(nav, scatter(nav, code ?? randomSeed(run?.seed))) : undefined
    map.setRun(run)
    log.setMode(mode, run)
    notify(
      touch
        ? '摇杆快跑 · 轻触选怪 · 点空地寻路'
        : run
          ? '右键移动 · 左键选怪 · Y 详情 · F 神识'
          : '右键移动 · 左键选怪 · Y 详情',
    )
    updateActions()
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
    if (!run && e.code === 'KeyB' && !e.repeat) {
      if (book.dialog.open) book.dialog.close()
      else book.open()
      return
    }
    if (book.dialog.open) return
    if (e.code === 'KeyY' && !e.repeat) return inspect()
    if (e.code === 'KeyP' && !e.repeat) {
      log.open()
      return
    }
    const skill = shortcut(e.code)
    if (run && skill && !e.repeat) {
      menu.open(skill)
      return
    }
    if (run && ['KeyA', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyF', 'Space', 'KeyS'].includes(e.code)) {
      e.preventDefault()
      if (e.repeat) return
      if (e.code !== 'KeyW') aimWarp(false)
      switch (e.code) {
        case 'KeyA':
          return strike()
        case 'KeyQ':
          return shoot()
        case 'KeyW':
          return aimWarp(!aiming)
        case 'KeyE':
          return beam()
        case 'KeyR':
          return cast({ skill: 'flare' })
        case 'KeyF':
          return openMap(true)
        case 'Space':
          return proceedPastWarning()
        case 'KeyS':
          cancelAttack()
          route = []
          warning = accepted = undefined
          return
      }
    }
    if (angle.handleKey(e.code)) return
    if (e.code.startsWith('Arrow')) e.preventDefault()
    if (e.code === 'KeyH' && !e.repeat) hide()
    if (!run && e.code === 'KeyR') home()
    if (e.code === 'Escape') {
      if (aiming) return aimWarp(false)
      cancelAttack()
      route = []
      warning = accepted = undefined
      select()
    }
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
  const pointer = new T.Vector2()
  const ray = new T.Raycaster()
  const landing = new T.Mesh(
    new T.RingGeometry(0.58, 0.68, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false }),
  )
  landing.renderOrder = 6
  scene.add(landing)
  function pointAt(e: PointerEvent) {
    pointer.set((2 * e.clientX) / innerWidth - 1, 1 - (2 * e.clientY) / innerHeight)
  }
  function groundHit() {
    ray.setFromCamera(pointer, camera)
    return ray.intersectObject(ground, true)[0]
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  byId('signs').oncontextmenu = (e) => {
    e.preventDefault()
    pointAt(e)
    const hit = groundHit()
    if (hit) go({ x: hit.point.x, z: hit.point.z })
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 && e.button !== 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
    dragged = stick.active || pointers.size > 1
    if (pointers.size === 2) pinch = spacing()
  }
  canvas.onpointermove = (e) => {
    pointAt(e)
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
    pointAt(e)
    const hit = groundHit()
    if (aiming) {
      if (e.button === 2) return aimWarp(false)
      if (hit) cast({ skill: 'warp', point: hit.point })
      return
    }
    if (e.button === 0) {
      const i = book.pick(ray, hit?.distance ?? Infinity)
      if (i !== undefined) return select(i)
      if (run) select()
    }
    if (hit) go({ x: hit.point.x, z: hit.point.z })
  }
  window.addEventListener('blur', releaseInputs)
  document.addEventListener('visibilitychange', () => {
    skipClock = true
    if (document.hidden) {
      releaseInputs()
      if (run && !menu.dialog.open && !log.dialog.open && !map.dialog.open && !book.dialog.open) log.open()
    }
  })
  const axis = (a: string, b: string) => {
    const down = (key: string) => keys.has(key) || taps.has(key)
    return Number(down(b) || (!run && down(a)))
  }
  function permit(from: Point, to: Point) {
    if (!run) return true
    if (run.blocker(from, to)) return false
    if (route.length) {
      warning = run.monsters.find((m) => m.id <= 2 && m !== accepted && m !== chasing && m.alerts(to))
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
    if (dx || dz) {
      cancelAttack()
      aimWarp(false)
    }
    if (dx || dz || !route.length) warning = accepted = undefined
    if (run && chasing && !warning) pursue(run)
    const step = pace.advance(pos, dx, dz, route, nav, dt, run ? permit : undefined)
    run?.advance(pos, seconds, dt)
    const shot = run?.lastShot
    const age = shot && run ? (run.elapsed - shot.at) / shotSpec.duration : Infinity
    const firing = age < 1 && !run?.fighting && !step.dx && !step.dz
    hero.update(
      pos,
      step.dx,
      step.dz,
      dt,
      time,
      step.remaining,
      firing ? shot!.to : run?.fighting,
      undefined,
      firing ? age : undefined,
    )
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
    if (
      time <= settle ||
      run?.channeling ||
      (run?.lastShot && run.elapsed - run.lastShot.at < shotSpec.duration + 0.08)
    )
      renderer.shadowMap.needsUpdate = true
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
    landing.visible = false
    if (aiming && run) {
      const hit = groundHit()
      if (hit) {
        landing.visible = true
        landing.position.copy(hit.point)
        const invalid = run.previewSkill({ skill: 'warp', point: hit.point }).error
        landing.material.color.setHex(invalid ? 0xff624f : 0x75ffce)
      }
    }
    updateActions()
    encounters(camera, time, book.visible, run, selection())
    effects(run, hero.root, time)
    menu.update()
    flutter(time)
    glimmer(time, run)
    mist(run)
    log.update()
    rotateMill(time)
    breeze.value = time
    map.draw(hero.root.rotation.y, route, time)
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
