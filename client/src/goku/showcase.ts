import * as T from 'three'
import { character, motions } from './motion'
import { orbImages } from '../relics'
import './showcase.css'

export class Showcase {
  readonly dialog = document.createElement('dialog')
  private scene = new T.Scene()
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 25)
  private root = character()
  private mixer = new T.AnimationMixer(this.root)
  private clips = motions()
  private renderer: T.WebGLRenderer
  private pitch = 0
  private angle = 0
  private zoom = 1
  private pose = 0
  private dirty = true
  private buttons: HTMLButtonElement[]

  constructor() {
    const d = this.dialog
    d.id = 'showcase'
    d.setAttribute('aria-label', '角色查看')
    d.innerHTML = `
      <div class="sun-disc"></div><div class="foot-shadow"></div>
      <canvas aria-label="可拖动旋转的孙悟空模型"></canvas>
      <header><strong>孙悟空</strong><small><img src="${orbImages[3]}" alt=""> 普通形态</small></header>
      <button class="leave">×　返回战场</button>
      <footer>
        <p>拖动旋转<span>　·　滚轮缩放</span></p>
        <nav>${['站立', '防守', '跑步', '连招', '特写'].map((name) => `<button>${name}</button>`).join('')}</nav>
      </footer>`
    document.body.appendChild(d)
    const canvas = d.querySelector('canvas')!
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.scene.add(this.root)
    this.buttons = Array.from(d.querySelectorAll<HTMLButtonElement>('nav button'))
    this.buttons.forEach((button, i) => (button.onclick = () => this.choose(i)))
    d.querySelector<HTMLButtonElement>('.leave')!.onclick = () => d.close()
    let lastX = 0,
      lastY = 0
    canvas.onpointerdown = (e) => {
      lastX = e.clientX
      lastY = e.clientY
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return
      this.angle += (e.clientX - lastX) * 0.012
      this.pitch = T.MathUtils.clamp(this.pitch + (e.clientY - lastY) * 0.006, -0.45, 0.45)
      lastX = e.clientX
      lastY = e.clientY
      this.dirty = true
    }
    canvas.onwheel = (e) => {
      e.preventDefault()
      this.zoom = T.MathUtils.clamp(this.zoom * Math.exp(-e.deltaY * 0.001), 1, 3.1)
      this.dirty = true
    }
    window.addEventListener('resize', () => {
      if (d.open) this.resize()
    })
  }
  private choose(i: number) {
    this.mixer.stopAllAction()
    this.pose = i
    this.zoom = i === 4 ? 2.6 : 1
    this.pitch = 0
    this.angle = [0, 0.3, 0.95, 0.62, 0.18][i]
    this.buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
    const clip = this.clips[i - 1]
    if (clip)
      this.mixer
        .clipAction(clip)
        .setEffectiveTimeScale(i === 3 ? 0.56 : 1)
        .play()
    this.dirty = true
  }
  private resize() {
    this.renderer.setPixelRatio(Math.min(2, Math.sqrt(3000000 / (innerWidth * innerHeight))))
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.dirty = true
  }
  open() {
    this.dialog.showModal()
    this.choose(0)
    this.resize()
    this.draw(0)
  }
  draw(dt: number) {
    if (!this.dirty && (this.pose === 0 || this.pose === 4)) return
    this.dirty = false
    this.mixer.update(dt)
    const ratio = innerWidth / innerHeight
    const span = this.pose === 0 || this.pose === 4 ? 1.58 : 2.15
    const height = Math.max(3.37 / this.zoom, span / (ratio * this.zoom), 0.99 / ratio)
    const w = (height * ratio) / 2
    const mid = T.MathUtils.lerp(1.19, 2.045, T.MathUtils.smoothstep(this.zoom, 1, 2.6))
    this.dialog.classList.toggle('zoomed', this.zoom > 1.25)
    const camera = this.camera
    camera.left = -w
    camera.right = w
    camera.top = height / 2
    camera.bottom = -height / 2
    camera.position.set(0, mid + 6 * Math.sin(this.pitch), 6 * Math.cos(this.pitch))
    camera.lookAt(0, mid, 0)
    camera.updateProjectionMatrix()
    this.root.rotation.y = Math.PI + this.angle
    this.renderer.render(this.scene, camera)
    const shadow = this.dialog.querySelector<HTMLElement>('.foot-shadow')!
    shadow.style.top = 50 + ((100 * mid) / height) * Math.cos(this.pitch) + '%'
    shadow.style.width = 140 / height + 'vh'
  }
}
