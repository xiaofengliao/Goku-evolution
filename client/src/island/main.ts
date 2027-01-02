import { divineView, islandRelief } from './vision'
import { cloudRide } from './cloud-ride'
import { focusHeight, initialZoom, minZoom, zoomStep, viewport } from './view'
import { islandPlants } from './plants'
import { supplyText } from './supplies'
import { questUi } from './quest-ui'
import { techniqueMenu, shortcut } from './tech-menu'
import { techniqueEffects } from './tech-effects'
import { encounterDisplay } from './encounter-display'
import { distance, shownHp } from './encounters'
import { species } from './creatures'
import { techniques, type Aim, type Skill } from './techniques'
import { roamLayout, scatter, parseSeed, randomSeed } from './placements'
import { Expedition, type Collectible } from './exploration'
import { journal } from './journal'
import { journey } from './journey'
import { veil } from './fog'
import { ScenePick, type SceneTarget } from './picking'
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
import { Pace } from './pace'
import { joystick } from './joystick'
import { groundWindow, pitchControl } from './pitch'
import { radar } from './radar'
import './style.css'
import './hunt.css'
import './story.css'

const byId = (id: string) => document.getElementById(id)!
const canvas = byId('island') as HTMLCanvasElement
function start() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  scene.background = new T.Color(0x185678)
  const hero = new Walker(heroScale)
  const locate = playerLocator(scene)
  const landscape = terrain(hero.root.position)
  const ground = landscape.group
  scene.add(ground)
  const breeze = woodland(scene)
  landmarks(scene)
  const rotateMill = monuments(scene)
  const flutter = butterflies(scene)
  const prizes = islandOrbs(scene)
  const mist = veil(scene)
  let run: Expedition | undefined
  let roamSelection: number | undefined
  let repath = 0
  type Action = Exclude<Skill, 'cloud' | 'flare'>
  let aiming: Action | undefined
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
  const camera = new T.OrthographicCamera(-12, 12, 6.75, -6.75, 0.1, 350)
  const angle = pitchControl()
  const nav = new Navigation()
  const gallery = roamLayout(nav)
  const samples = gallery.wildlife
  const plants = islandPlants(scene, gallery.supplies)
  const encounters = encounterDisplay(scene, targetMonster, samples)

  const pos = { ...spawn }
  const pace = new Pace()
  let route: Point[] = [],
    zoom = initialZoom,
    time = 0
  const keys = new Set<string>()
  // Capture directional taps that begin and end between two render frames.
  const taps = new Set<string>()
  const overlay = byId('overlay')
  const pointers = new Map<number, T.Vector2>()
  let pressed: SceneTarget | undefined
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
    pressed = undefined
  }
  const book = inhabitants(scene, samples, () => {
    setAim()
    angle.close()
    releaseInputs()
  })
  const details = byId('openBook') as HTMLButtonElement
  const actions: Record<Action, HTMLButtonElement> = {
    warp: document.querySelector('#deck [data-skill="warp"]')!,
    beam: document.querySelector('#deck [data-skill="beam"]')!,
  }
  const locked = byId('locked')
  const touch = matchMedia('(any-pointer: coarse)').matches
  if (touch) {
    byId('controlsHelp').textContent = '左下拖动快跑，点怪选中，再点同一只怪追击连拳。'
    byId('skillHelp').textContent = '点地移动，轻触拾取或采集。瞬移可点小地图选落点。'
  }
  function resize() {
    releaseInputs()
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
  function go(target: Point, item?: Collectible) {
    if (stick.active) return
    if (run?.channeling) return notify('正在施放招式')
    if (run && item) {
      if (run.pickupTarget === item) return
      if (!run.requestPickup(item)) {
        return notify('kind' in item ? '植物已采集' : '龙珠已不在地面')
      }
      log.dismissHint()
      prizes.select('kind' in item ? undefined : run.balls.indexOf(item))
    } else {
      run?.cancelPickup()
      cancelAttack()
    }
    setAim()
    taps.clear()
    if (run?.pickup) {
      route = []
      pace.stop()
      return
    }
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
    gallery,
    go,
    (destination) => {
      route = []
      Object.assign(pos, destination)
      zoom = initialZoom
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      hero.reset()
      pace.stop()
      renderer.shadowMap.needsUpdate = true
    },
    select,
    () => onCast('cloud'),
  )
  const ride = cloudRide(scene)
  let relief: ReturnType<typeof islandRelief> | undefined
  const aerialTerrain = () => (relief ??= islandRelief(map.base, map.scale))
  const vision = divineView(scene, aerialTerrain, () => {
    mist(run)
    log.update()
  })
  let backdrop: ReturnType<typeof islandRelief> | undefined
  function activateSense() {
    if (!run?.canSense || vision.active) return
    pauseInput()
    log.dismissHint()
    vision.start(run, camera.zoom)
    overlay.hidden = true
  }
  const menu = techniqueMenu(
    () => run,
    map.localMap,
    () => {
      setAim()
      angle.close()
      releaseInputs()
    },
    onCast,
  )
  function onCast(skill: Skill) {
    setAim()
    if (skill !== 'flare') {
      cancelAttack()
      route = []
      pace.stop()
    }
    if (skill === 'cloud' && !backdrop) {
      // A low-resolution continuous mesh fills gaps between the two cached
      // sites. It draws behind the ordinary ground and never affects picking.
      backdrop = aerialTerrain().clone()
      backdrop.material = backdrop.material.clone()
      backdrop.material.depthWrite = false
      backdrop.renderOrder = -10
      backdrop.visible = false
      scene.add(backdrop)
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
  function solarFlare() {
    setAim()
    cast({ skill: 'flare' })
  }
  document.querySelector<HTMLButtonElement>('#deck [data-skill="flare"]')!.onclick = solarFlare
  function setAim(action?: Action) {
    if (action) {
      if (!run || run.respawning || run.channeling) return
      if (run.ki < techniques[action].cost) {
        setAim()
        return notify(techniques[action].name + '需要 ' + techniques[action].cost + ' 气')
      }
    }
    if (aiming === action) return
    if (aiming) actions[aiming].classList.remove('primed')
    aiming = action
    canvas.classList.toggle('aiming', !!action)
    canvas.classList.toggle('warp', action === 'warp')
    const chart = byId('chart')
    chart.title = action === 'warp' ? '点击小地图选择瞬移落点' : '打开全岛地图 (M)'
    chart.setAttribute('aria-label', chart.title)
    if (!action) {
      log.dismissHint()
      return
    }
    actions[action].classList.add('primed')
    const name = techniques[action].name
    const target = action === 'warp' ? '场景或小地图（' + techniques.warp.range + ' 格）' : '怪物'
    notify(name + (touch ? ' · 点选' : ' · 左键点选') + target + (touch ? '，再点招式取消' : '，右键取消'))
  }
  function cancelAttack() {
    if (run) run.pursuing = run.fighting = undefined
  }
  function selection() {
    if (run) return run.selected ? run.monsters.indexOf(run.selected) : undefined
    if (roamSelection !== undefined && !book.position(roamSelection)) roamSelection = undefined
    return roamSelection
  }
  function select(i?: number) {
    prizes.select()
    if (run) {
      const m = i === undefined ? undefined : run.monsters[i]
      const collecting = !!run.pickupTarget
      if (!run.select(m)) return
      if (collecting) route = []
      if (run.pursuing && run.pursuing !== m) {
        run.pursuing = undefined
        route = []
      }
    } else roamSelection = i
  }
  function inspect() {
    const i = selection()
    if (i === undefined) return notify('先点选一只怪物')
    book.details(i, run?.monsters[i])
  }
  details.onclick = () => (!run && selection() === undefined ? book.open() : inspect())
  function targetMonster(i: number, e: PointerEvent) {
    if (!run) return select(i)
    if (run.respawning || run.channeling) return
    if (aiming && e.button === 2) return setAim()
    const m = run.monsters[i]
    if (!m?.seen?.live || !m.hp) return notify('请重新选择目标')
    if (aiming === 'warp') return
    // Keep a single tap available for inspection. A second tap orders a combo.
    const attack = e.button === 2 || (e.pointerType !== 'mouse' && run.selected === m)
    select(i)
    if (aiming === 'beam') return cast({ skill: 'beam', target: m })
    if (!attack || run.fighting === m) return
    cancelAttack()
    releaseInputs()
    route = []
    run.pursuing = m
    repath = 0
    pursue(run)
  }
  function pursue(session: Expedition) {
    const chasing = session.pursuing
    if (!chasing) return
    if (chasing !== session.selected) {
      session.pursuing = undefined
      route = []
      return
    }
    if (session.engage(chasing)) {
      route = []
      pace.stop()
      return
    }
    if (session.elapsed < repath && route.length) return
    if (!route.length || distance(route[route.length - 1], chasing) > 0.75) {
      route = session.pursuitRoute(chasing)
      const end = route[route.length - 1]
      if (distance(pos, end) < 0.05) {
        session.pursuing = undefined
        route = []
        notify('通路未探明，请靠近目标')
        return
      }
      marker.position.set(end.x, floor(end.x, end.z) + 0.08, end.z)
    }
    repath = session.elapsed + 0.28
  }
  for (const action of Object.keys(actions) as Action[]) {
    actions[action].onclick = () => setAim(aiming === action ? undefined : action)
  }
  let lastSelection: number | undefined, lastMode: boolean | undefined
  function updateActions() {
    const i = selection()
    const focus = run?.selected
    locked.hidden = !focus
    if (focus) {
      const status =
        species[focus.id].name +
        ' · ' +
        shownHp(focus.hp) +
        ' / ' +
        focus.maxHp +
        ' · ' +
        // Keep half-tile attack limits readable without rounding a point outside the ring down.
        Math.ceil(distance(focus, pos) * 10) / 10 +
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
  }
  function openMap(fly = false) {
    if (run?.channeling || vision.active) return
    if (fly && (!run || run.ki < techniques.cloud.cost)) return notify('筋斗云需要 80 气')
    setAim()
    angle.close()
    releaseInputs()
    map.open(route, fly)
  }
  document.querySelector<HTMLButtonElement>('#deck [data-skill="cloud"]')!.onclick = () => openMap(true)
  byId('chart').onclick = (e) => {
    if (aiming !== 'warp' || !e.detail) return openMap()
    cast({ skill: 'warp', point: map.warpPoint(e), minimap: true })
  }
  byId('chart').oncontextmenu = (e) => {
    if (aiming !== 'warp') return
    e.preventDefault()
    setAim()
  }
  function focus(value: number) {
    zoom = clamp(value, minZoom, 2.24)
  }
  function home(point: Point = spawn) {
    setAim()
    roamSelection = undefined
    prizes.select()
    cancelAttack()
    route = []
    Object.assign(pos, point)
    zoom = initialZoom
    releaseInputs()
    hero.reset()
    pace.stop()
    renderer.shadowMap.needsUpdate = true
  }
  function pauseInput() {
    setAim()
    angle.close()
    releaseInputs()
  }
  const log = journal(
    activateSense,
    (mode, code) => {
      if (mode === 'hunt') story.retry(code)
      else reset(mode)
    },
    pauseInput,
  )
  const notify = log.hint
  const story = journey(
    (code) => reset('hunt', code),
    () => reset('title'),
    log.open,
  )
  const quest = questUi(() => run)
  function currentView(pitch = T.MathUtils.degToRad(angle.degrees)) {
    return viewport(camera.right - camera.left, camera.top - camera.bottom, camera.zoom, pitch)
  }
  function reset(mode: 'title' | 'hunt' | 'roam', code?: number) {
    camera.zoom = initialZoom
    run =
      mode === 'hunt'
        ? new Expedition(nav, scatter(nav, code ?? randomSeed(run?.seed)), toadVisible, currentView())
        : undefined
    home(run?.position)
    map.setRun(run)
    const name = byId('hunterName')
    name.title = name.textContent = run ? story.playerName : '自由漫游'
    log.setMode(mode, run)
    if (mode === 'title') story.title(code)
    notify(
      touch
        ? run
          ? '点选怪物，再点同一只怪连拳 · 点地移动 · 轻触物品采集'
          : '左下拖动快跑 · 轻触选怪 · 点地寻路'
        : run
          ? '右键点怪连拳、点地移动、点物品拾取 · 左键选择'
          : '右键移动 · 左键选目标 · Y 详情',
      6,
    )
    updateActions()
    skipClock = true
  }
  function hide() {
    angle.close()
    stick.reset()
    overlay.classList.toggle('hidden')
  }
  byId('near').onclick = () => focus(zoom * zoomStep)
  byId('far').onclick = () => focus(zoom / zoomStep)
  byId('home').onclick = () => {
    if (!run) home()
  }
  byId('hide').onclick = hide
  window.addEventListener('keydown', (e) => {
    if (vision.active) {
      // Keep native dialog focus, button activation and Escape. Never repeat a cast.
      if (e.repeat || !['Tab', 'Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) e.preventDefault()
      return
    }
    if (
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      log.launch.open ||
      story.busy() ||
      menu.dialog.open ||
      run?.respawning
    )
      return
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
    if (run && ['KeyT', 'Digit4', 'Numpad4'].includes(e.code)) {
      if (!e.repeat) openMap(true)
      return
    }
    const skill = shortcut(e.code)
    if (run && skill && !e.repeat) {
      if (e.shiftKey) menu.open(skill)
      else if (skill === 'flare') solarFlare()
      else setAim(skill)
      return
    }
    if (run && ['KeyW', 'KeyE', 'KeyR', 'KeyF', 'KeyS'].includes(e.code)) {
      e.preventDefault()
      if (e.repeat) return
      if (e.code === 'KeyF' && !run.canSense) return
      switch (e.code) {
        case 'KeyW':
          return setAim('warp')
        case 'KeyE':
          return setAim('beam')
        case 'KeyR':
          return solarFlare()
        case 'KeyF':
          return activateSense()
        case 'KeyS':
          setAim()
          run.cancelPickup()
          cancelAttack()
          route = []
          return
      }
    }
    if (angle.handleKey(e.code)) return
    if (e.code.startsWith('Arrow')) e.preventDefault()
    if (e.code === 'KeyH' && !e.repeat) hide()
    if (!run && e.code === 'KeyR') home()
    if (e.code === 'Escape') {
      if (aiming) return setAim()
      cancelAttack()
      route = []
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
  function targetAt(e: PointerEvent, hit?: T.Intersection) {
    const pixels = (innerHeight * camera.zoom) / (camera.top - camera.bottom)
    const pick = new ScenePick(ray, hit?.distance ?? Infinity, pixels, e.pointerType !== 'mouse')
    if (!aiming) {
      prizes.pick(pick)
      plants.pick(pick)
    }
    if (run || e.button === 0) book.pick(pick, run)
    return pick.target
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  byId('signs').oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (run?.respawning || (e.button !== 0 && e.button !== 2)) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new T.Vector2(e.clientX, e.clientY))
    dragged = pointers.size > 1
    pressed = undefined
    if (!dragged && aiming !== 'warp' && (!aiming || e.button === 0)) {
      pointAt(e)
      pressed = targetAt(e, groundHit())
    }
    if (pointers.size === 2) {
      stick.reset()
      pinch = spacing()
    } else if (pointers.size === 1 && !aiming && !overlay.classList.contains('hidden')) {
      stick.start(e)
    }
  }
  canvas.onpointermove = (e) => {
    pointAt(e)
    if (!pointers.has(e.pointerId)) return
    pointers.get(e.pointerId)!.set(e.clientX, e.clientY)
    stick.steer(e)
    if (pointers.size === 2) {
      const d = spacing()
      if (pinch > 0) focus((zoom * d) / pinch)
      pinch = d
    }
  }
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    stick.release(e)
    pointers.delete(e.pointerId)
  }
  canvas.onpointerup = (e) => {
    stick.release(e)
    if (!pointers.delete(e.pointerId) || dragged || run?.respawning || run?.channeling) return
    // Accept a tap only after ruling out a joystick drag or pinch. Prefer
    // the target under the original press even if it has since moved.
    const start = pressed
    pressed = undefined
    if (aiming && e.button === 2) return setAim()
    if (start?.kind === 'monster' && aiming !== 'warp') return targetMonster(start.index, e)
    pointAt(e)
    const hit = groundHit()
    if (aiming === 'warp') {
      if (hit) cast({ skill: 'warp', point: hit.point })
      return
    }
    const target = start ?? targetAt(e, hit)
    if (target?.kind === 'monster') return targetMonster(target.index, e)
    if (aiming) return notify('请点选怪物')
    // Right-click (or a direct touch) orders movement and collection together.
    // A mouse left-click only selects the object or inspects a plant.
    const order = e.button === 2 || e.pointerType === 'touch' || e.pointerType === 'pen'
    if (target?.kind === 'supply') {
      const item = run?.plants[target.index]
      const plant = item ?? gallery.supplies[target.index]
      if (!order) {
        if (run?.pickupTarget !== plant) select()
        return notify(supplyText(plant.kind, item && run?.harvestGain(item)) + (run ? ' · 右键采集' : ''))
      }
      return go(plant, item)
    }
    const orb = target && prizes.destination(target.index, run)
    if (orb && order) return go(orb, run?.balls[target.index])
    if (!order) {
      if (orb && run?.pickupTarget === orb) return
      select()
      if (orb) prizes.select(target.index)
      return
    }
    if (hit) go({ x: hit.point.x, z: hit.point.z })
  }
  window.addEventListener('blur', releaseInputs)
  document.addEventListener('visibilitychange', () => {
    skipClock = true
    if (document.hidden) {
      releaseInputs()
      if (
        run &&
        !vision.active &&
        !story.busy() &&
        !menu.dialog.open &&
        !log.dialog.open &&
        !map.dialog.open &&
        !book.dialog.open
      )
        log.open()
    }
  })
  const axis = (a: string, b: string) => {
    const down = (key: string) => keys.has(key) || taps.has(key)
    return Number(down(b) || (!run && down(a)))
  }
  function advance(dt: number, seconds: number) {
    if (run?.respawning) {
      run.advance(run.position, seconds, dt, false)
      if (!run.respawning) {
        Object.assign(pos, run.position)
        hero.reset()
        hero.update(pos, 0, 0, 0, time, Infinity)
      }
      return
    }
    if (run?.channeling) {
      const cast = run.lastCast!
      run.advance(pos, seconds, dt, false)
      if (cast.skill === 'cloud') {
        if (!run.channeling && !run.respawning) {
          const yaw = Math.atan2(cast.from.x - cast.to.x, cast.from.z - cast.to.z)
          Object.assign(pos, run.position)
          hero.reset(yaw)
          notify('筋斗云 · 已抵达')
        }
        hero.update(pos, 0, 0, dt, time, Infinity, run.channeling ? cast.to : undefined)
      } else hero.update(pos, 0, 0, dt, time, Infinity, cast.target ?? cast.to, run.elapsed - cast.at)
      return
    }
    const dx = stick.active ? stick.direction.x : axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft')
    const dz = stick.active ? stick.direction.z : axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp')
    if (dx || dz) {
      run?.cancelPickup()
      cancelAttack()
    }
    if (run?.pursuing) pursue(run)
    pace.multiplier = angle.speed
    const step = pace.advance(pos, dx, dz, route, nav, dt)
    const approaching = run?.pickupTarget && !run.pickup
    run?.advance(pos, seconds, dt, false)
    // Stop within reach and never leave an order armed at a clipped endpoint.
    if (approaching && run) {
      if (run.pickup || !run.pickupTarget) {
        route = []
        pace.stop()
      } else if (!route.length) run.cancelPickup()
    }
    hero.update(
      pos,
      step.dx,
      step.dz,
      dt,
      time,
      step.remaining,
      run?.fighting,
      undefined,
      run?.fighting?.recoil,
      run?.pickup,
    )
  }
  const projected = new T.Vector3()
  function toadVisible(p: Point) {
    const radius = species[0].height * 0.6
    projected.set(p.x, floor(p.x, p.z) + radius, p.z).project(camera)
    // Wait until the whole body has crossed an edge, including at high zoom.
    return (
      Math.abs(projected.x) <= 1 + (2 * radius * camera.zoom) / (camera.right - camera.left) &&
      Math.abs(projected.y) <= 1 + (2 * radius * camera.zoom) / (camera.top - camera.bottom)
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
    if (
      log.launch.open ||
      story.busy() ||
      menu.dialog.open ||
      map.dialog.open ||
      book.dialog.open ||
      log.dialog.open ||
      document.hidden
    ) {
      skipClock = true
      if (book.dialog.open) book.draw(now * 0.001)
      requestAnimationFrame(frame)
      return
    }
    if (vision.active && run) {
      skipClock = true
      const sky = vision.draw(camera, Math.min(elapsed, 0.14), T.MathUtils.degToRad(angle.degrees))
      if (vision.active) {
        renderer.render(sky ?? scene, camera)
        requestAnimationFrame(frame)
        return
      }
      overlay.hidden = false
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
    const alive = !run?.respawning
    if (hero.root.visible !== alive) {
      hero.root.visible = alive
      renderer.shadowMap.needsUpdate = true
      if (!alive) {
        pauseInput()
        route = []
        pace.stop()
        overlay.classList.remove('hidden')
      }
    }
    taps.clear()
    const aerial = ride(run, hero.root)
    if (backdrop) backdrop.visible = !!aerial
    const focus = aerial ?? pos
    const groundY = focusHeight(pos)
    const y = aerial?.y ?? groundY
    const pitch = T.MathUtils.degToRad(angle.degrees)
    camera.position.set(focus.x, y + 90 * Math.sin(pitch), focus.z + 90 * Math.cos(pitch))
    camera.lookAt(focus.x, y, focus.z)
    camera.zoom = T.MathUtils.damp(camera.zoom, zoom, 16, dt)
    if (Math.abs(camera.zoom - zoom) < 0.0001) camera.zoom = zoom
    camera.updateProjectionMatrix()
    const view = currentView(pitch)
    // Discover only once per displayed frame, never along simulation substeps.
    run?.setView(view)
    const destination = run?.channeling && run.lastCast?.skill === 'cloud' ? run.lastCast.to : undefined
    landscape.update(pos, groundWindow(camera, pitch, groundY), Math.max(18, view.halfX + 1), destination)
    locate(camera, hero.root.position, hero.root.visible && !overlay.classList.contains('hidden'))
    if (x !== pos.x || z !== pos.z) settle = time + 0.31
    if (time <= settle || run?.channeling || hero.gathering || run?.pickup)
      renderer.shadowMap.needsUpdate = true
    const sx = Math.round(focus.x),
      sz = Math.round(focus.z)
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
    camera.updateMatrixWorld()
    const pursued = run?.pursuing
    if (!aerial && run?.checkEscapes()) {
      if (pursued && !run.pursuing) route = []
      renderer.shadowMap.needsUpdate = true
    }
    if (book.animate(time, pos, run)) renderer.shadowMap.needsUpdate = true
    landing.visible = false
    if (aiming === 'warp' && run) {
      const hit = groundHit()
      if (hit) {
        landing.visible = true
        landing.position.copy(hit.point)
        const invalid = run.previewSkill({ skill: 'warp', point: hit.point }).error
        landing.material.color.setHex(invalid ? 0xff624f : 0x75ffce)
      }
    }
    updateActions()
    encounters(camera, time, book.position, run, selection())
    effects(run, hero.root, time)
    menu.update()
    flutter(time)
    prizes.update(time, run, hero.palms)
    plants.update(time, run, hero.palms)
    mist(run)
    log.update(activeSeconds)
    quest.update()
    rotateMill(time)
    breeze.value = time
    map.draw(hero.root.rotation.y, route, time, aiming === 'warp')
    renderer.render(scene, camera)
    if (run?.outcome) story.finish(run)
    requestAnimationFrame(frame)
  }
  const params = new URLSearchParams(location.search)
  const mode = params.get('mode')
  reset(mode === 'roam' ? mode : 'title', parseSeed(params.get('seed')))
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
