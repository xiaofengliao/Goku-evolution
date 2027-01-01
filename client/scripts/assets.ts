// Runs only on the Vite development server. Keep exporters out of the game bundle.
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { strToU8, zipSync } from 'three/addons/libs/fflate.module.js'
import { imageSource, orbSVG, radarSVG, starCounts } from '../src/relics'
import { kid } from '../src/goku/kid'
import { character, motions } from '../src/goku/motion'
import { makeOrb } from '../src/treasure'
import { buildTournament } from '../src/tournament'

async function png(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG 导出失败')))),
  )
  return new Uint8Array(await blob.arrayBuffer())
}

async function model(object: T.Object3D, animations: T.AnimationClip[] = []) {
  const glb = await new GLTFExporter().parseAsync(object, { binary: true, animations })
  if (!(glb instanceof ArrayBuffer)) throw new Error('GLB 导出失败')
  return new Uint8Array(glb)
}

export async function pack() {
  const files: Record<string, Uint8Array> = {}
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')!
  async function icon(name: string, svg: string) {
    const img = new Image()
    img.src = imageSource(svg)
    await img.decode()
    c.clearRect(0, 0, 512, 512)
    c.drawImage(img, 0, 0, 512, 512)
    files['icons/' + name + '.svg'] = strToU8(svg)
    files['icons/' + name + '.png'] = await png(canvas)
    return img
  }
  await icon('radar', radarSVG)
  for (const n of starCounts) {
    const name = 'ball-' + n
    const img = await icon(name, orbSVG(n))
    const ball = makeOrb(n, new T.Texture(img))
    files['models/' + name + '.glb'] = await model(ball)
  }
  files['models/goku-base.glb'] = await model(character(), motions())
  files['models/goku-kid.glb'] = await model(kid())
  const arena = new T.Scene()
  buildTournament(arena)
  files['textures/sky.png'] = await png((arena.background as T.CanvasTexture).image)
  const maps = new Map<string, HTMLCanvasElement>()
  arena.traverse((node) => {
    if (!(node instanceof T.Mesh) || node.material instanceof T.ShadowMaterial) {
      if (node !== arena) node.visible = false
      return
    }
    if (node.material.map) maps.set(node.name, node.material.map.image)
    // glTF limits vertex colors to the unit interval.
    const color = node.geometry.getAttribute('color')
    if (color) for (let i = 0; i < color.array.length; i++) color.array[i] = Math.min(1, color.array[i])
  })
  for (const [name, map] of maps)
    files['textures/' + name.toLowerCase().replaceAll(' ', '-') + '.png'] = await png(map)
  files['models/tournament.glb'] = await model(arena)
  files['README.txt'] = strToU8(`裂空 · 武道会主题资源 0.4.0

models/goku-kid.glb 为龟仙岛的童年悟空，含可独立驱动的骨节与尾巴。游戏中的步态与战斗动作由控制器实时计算。
models/goku-base.glb 为普通形态孙悟空，正面朝 +Z，Y 轴向上。使用分段关节和顶点色，含 Guard、Run、Combo 三段原地动画。
models/ball-1.glb 至 ball-7.glb 为独立龙珠模型，直径 1，正面朝 +Z。材质带自发光，推荐加环境光和方向光。
models/tournament.glb 包含擂台、武馆、观众席、棕榈树和远山。中心在原点，Y 轴向上。场地 32 × 32，战斗范围半径 14。推荐相机位置 (0, 3.18, 12.15)，俯角 0.165 弧度，垂直视角 50°。游戏使用的天空背景、雾和角色阴影需由渲染器设置。
textures/ 为场景贴图和天空。GLB 模型已内嵌所需材质和贴图。
icons/ 提供七颗龙珠和寻珠雷达的 SVG 和透明 PNG（512 × 512）。雷达信号点由游戏实时绘制。

孙悟空造型基于用户提供的参考图制作。非官方作品。
`)
  return new Blob([new Uint8Array(zipSync(files, { level: 5 }))], { type: 'application/zip' })
}
