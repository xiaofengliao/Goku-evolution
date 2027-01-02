import * as T from 'three'
import { cloudCharge, cloudDuration } from './techniques'
import { grid, type Expedition } from './exploration'
import { coast, midX, midZ } from './map'

// Tint the public terrain without changing survey coverage. Actor markers and
// 3D meshes use sightings, never the opacity of this decorative mask.
export const fogOpacity = 0.56
export function mist() {
  const sheet = document.createElement('canvas')
  sheet.width = grid.width
  sheet.height = grid.height
  const ctx = sheet.getContext('2d')!
  const pixels = ctx.createImageData(grid.width, grid.height)
  const { sin, cos } = Math
  for (let i = 0; i < grid.width * grid.height; i++) {
    const x = i % grid.width,
      z = Math.floor(i / grid.width)
    const d = coast(grid.west + x + 0.5, grid.north + z + 0.5)
    const wind = z + 3 * sin(x * 0.13) + 7 * cos(0.07 * z + 0.04 * x)
    const cloud =
      4 * sin(0.051 * x + 0.12 * wind) + 2 * cos(wind * 0.24 - x * 0.04) + sin(x * 0.09 + wind * 0.61)
    const depth = d < 0 ? (d < -2 ? -12 : -6) : d < 1.1 ? 27 : cloud
    pixels.data[4 * i] = 30 + depth
    pixels.data[4 * i + 1] = 70 + depth * 1.5
    pixels.data[4 * i + 2] = 80 + depth * 1.4
  }
  let owner: Expedition | undefined,
    version = -1
  return (run: Expedition) => {
    if (owner !== run || version !== run.revision) {
      owner = run
      version = run.revision
      for (let i = 0; i < run.fog.length; i++) pixels.data[i * 4 + 3] = 255 - run.clarity[i]
      ctx.putImageData(pixels, 0, 0)
    }
    return sheet
  }
}

// Fade the edge of newly explored terrain at the border of the camera.
// Tint it from the same world-space survey grid, never from screen pixels.
export function veil(scene: T.Scene) {
  const mask = new T.DataTexture(
    new Uint8Array(grid.width * grid.height),
    grid.width,
    grid.height,
    T.RedFormat,
  )
  mask.magFilter = mask.minFilter = T.LinearFilter
  const mat = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    uniforms: { survey: { value: mask }, opacity: { value: fogOpacity } },
    vertexShader: `varying vec2 tile;
    void main(){
      tile=vec2(uv.x,1.-uv.y);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: `varying vec2 tile;
    uniform sampler2D survey;
    uniform float opacity;
    void main(){
      float known=texture2D(survey,tile).r;
      if(known>.999) discard;
      gl_FragColor=vec4(.019,.067,.082,opacity*(1.-smoothstep(.0,1.,known)));
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(grid.width, grid.height).rotateX(-Math.PI / 2), mat)
  mesh.position.set(midX, 0, midZ)
  mesh.renderOrder = 4
  scene.add(mesh)
  let owner: Expedition | undefined,
    version = -1
  return (run?: Expedition) => {
    // The camera passes above the mist. Only fade the decorative sheet:
    // the expedition still records no sightings until the cloud lands.
    let fade = 1
    if (run?.lastCast?.skill === 'cloud') {
      const age = run.elapsed - run.lastCast.at
      fade =
        1 -
        T.MathUtils.smoothstep(age, cloudCharge, cloudCharge + 0.24) +
        T.MathUtils.smoothstep(age, cloudDuration, cloudDuration + 0.25)
    }
    mat.uniforms.opacity.value = fogOpacity * fade
    mesh.visible = !!run && fade > 0
    if (run && (run !== owner || version !== run.revision)) {
      owner = run
      version = run.revision
      mask.image.data.set(run.clarity)
      mask.needsUpdate = true
    }
  }
}
