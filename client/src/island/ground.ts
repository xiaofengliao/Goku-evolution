import * as T from 'three'
import { heroScale, landmarkScale } from './scale'
import { bank, height, trail, trees, stones, house, seed } from './map'

const { sin, cos } = Math
const colors = ['#648d54', '#acd355', '#587d44', '#b4c546', '#618d45', '#93b958']

// Paint a coarse wash first and break up the grass/soil boundary with smaller strokes.
function surface() {
  const canvas = document.createElement('canvas')
  const pixels = 3072
  canvas.width = canvas.height = pixels
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.translate(pixels / 2, pixels / 2)
  ctx.scale(pixels / 80, pixels / 80)
  const random = seed(7644)
  ctx.fillStyle = '#87af50'
  ctx.fillRect(-40, -40, 80, 80)
  const dab = (
    x: number,
    z: number,
    w: number,
    h: number,
    c: string | CanvasGradient,
    a: number,
    tilt = 0,
  ) => {
    ctx.fillStyle = c
    ctx.globalAlpha = a
    ctx.beginPath()
    ctx.ellipse(x, z, w, h, tilt, 0, Math.PI * 2)
    ctx.fill()
  }
  // Cache the expensive map lookups across multiple layers.
  const cells = 512
  const zones = new Float32Array(cells * cells),
    banks = zones.slice()
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const x = ((i + 0.5) * 80) / cells - 40,
        z = ((j + 0.5) * 80) / cells - 40
      zones[i + j * cells] = trail(x, z)
      banks[i + j * cells] = bank(x, z)
    }
  for (const [count, size, alpha] of [
    [40000, 1.1, 0.95],
    [113000, 0.32, 0.67],
    [215000, 0.14, 0.48],
    [315000, 0.067, 0.46],
  ]) {
    for (let i = 0; i < count; i++) {
      const x = random() * 80 - 40,
        z = random() * 80 - 40
      const idx = Math.floor(((x + 40) * cells) / 80) + cells * Math.floor(((z + 40) * cells) / 80)
      const edge = 0.14 * random() + 0.15 * sin(9 * x + 7 * z) + 0.08 * cos(x * 14 - z * 27)
      const light = sin(x * 2 + z * 0.8) + cos(x * 4 - z * 3) + sin(2 * z - 3 * x) + 2 * random()
      const d = banks[idx]
      let color = light < 0 ? '#50845c' : colors[Math.floor(random() * colors.length)]
      if (zones[idx] < edge || d < edge + 0.21)
        color = light > 2 ? '#edcd88' : light < -0.6 ? '#c89657' : light > 0.5 ? '#e7bc78' : '#d8ad66'
      if (d < -0.03) color = light > 1 ? '#a5c59a' : '#659a84'
      const r = (0.4 + 0.85 * random()) * size
      dab(x, z, r, r * (0.3 + 0.6 * random()), color, alpha, random() - 0.52)
    }
  }
  function shade(x: number, z: number, r: number, opacity: number) {
    const g = ctx.createRadialGradient(x, z, 0, x, z, r)
    g.addColorStop(0, '#10203a')
    g.addColorStop(0.45, '#1a3035aa')
    g.addColorStop(1, '#2a483300')
    dab(x, z, r, r, g, opacity)
  }
  for (const p of stones) shade(p.x, p.z, p.rx * 1.74, 0.89)
  for (const p of trees) {
    shade(p.x, p.z, p.size * 2.65, 0.78)
    shade(p.x, p.z, p.size, 0.9)
  }
  for (let i = -2; i <= 2; i++) shade(house.x + i * landmarkScale, house.z, 3.7 * landmarkScale, 0.8)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
export function terrain(feet: T.Vector3) {
  // At 25° in portrait the far edge can reach 30 units north of the player.
  // Add two rows beyond the painted clearing without changing its UV scale.
  const rows = 480
  const depth = rows * 0.2
  const geo = new T.PlaneGeometry(80, depth, 400, rows)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, 40 - depth / 2)
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)))
  geo.computeVertexNormals()
  // Keep common normals and UVs at tile boundaries. Share attributes, cull indices by tile.
  const ground = new T.Group()
  const map = surface()
  map.wrapT = T.MirroredRepeatWrapping
  map.repeat.y = depth / 80
  const material = new T.MeshLambertMaterial({ map })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.feet = { value: feet }
    shader.vertexShader =
      'varying vec2 offsets; uniform vec3 feet;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    offsets=(position.xz-feet.xz)/${heroScale};
  `,
      )
    shader.fragmentShader =
      'varying vec2 offsets;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    float d=dot(offsets,offsets);
    diffuseColor.rgb*=1.-.63*exp(-d*5.);
  `,
      )
  }
  for (let j = 0; j < rows; j += 40)
    for (let i = 0; i < 400; i += 40) {
      const tile = new T.BufferGeometry()
      for (const [name, attr] of Object.entries(geo.attributes)) tile.setAttribute(name, attr)
      const indices: number[] = []
      for (let z = j; z < j + 40; z++)
        for (let x = i; x < i + 40; x++) {
          const a = z * 401 + x
          indices.push(a, a + 401, a + 1, a + 401, a + 402, a + 1)
        }
      tile.setIndex(indices)
      tile.boundingSphere = new T.Sphere(
        new T.Vector3((i + 20) * 0.2 - 40, 1, (j + 20) * 0.2 + 40 - depth),
        7,
      )
      const mesh = new T.Mesh(tile, material)
      mesh.receiveShadow = true
      ground.add(mesh)
    }
  return ground
}
