import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
export type XYZ = [number, number, number]
export const C = (color: string) => new T.Color(color)
export const tau = 2 * Math.PI

// Build static props once per material so tiles and trim don't need individual draw calls.
export class Batch {
  private parts: T.BufferGeometry[] = []
  add(
    g: T.BufferGeometry,
    c: string | T.Color,
    x: number,
    y: number,
    z: number,
    rotation?: T.Euler | T.Quaternion,
  ) {
    if (rotation instanceof T.Quaternion) g.applyQuaternion(rotation)
    else if (rotation) g.applyQuaternion(new T.Quaternion().setFromEuler(rotation))
    g.translate(x, y, z)
    const color = new T.Color(c),
      n = g.attributes.position.count
    const tint = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) color.toArray(tint, 3 * i)
    g.setAttribute('color', new T.BufferAttribute(tint, 3))
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
    this.parts.push(g)
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string | T.Color,
    angle = 0,
    tilt = 0,
  ) {
    this.add(new T.BoxGeometry(w, h, d), c, x, y, z, new T.Euler(tilt, 0, angle))
  }
  oval(x: number, y: number, z: number, a: number, b: number, d: number, c: string | T.Color) {
    this.add(new T.SphereGeometry(1, 12, 8).scale(a, b, d), c, x, y, z)
  }
  rod(start: XYZ, end: XYZ, r: number, t: number, c: string | T.Color, sides = 10) {
    const d = new T.Vector3(...end).sub(new T.Vector3(...start))
    const mid = new T.Vector3(...start).addScaledVector(d, 0.5)
    this.add(
      new T.CylinderGeometry(t, r, d.length(), sides),
      c,
      mid.x,
      mid.y,
      mid.z,
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()),
    )
  }
  finish() {
    const geometry = mergeGeometries(this.parts)
    this.parts = []
    return geometry
  }
}

export function solid(g: T.BufferGeometry, mat: T.Material) {
  const mesh = new T.Mesh(g, mat)
  mesh.receiveShadow = mesh.castShadow = true
  return mesh
}

// Dither only the patch directly between the camera and the walker.
export function cutaway(mat: T.MeshLambertMaterial) {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `
    #include <clipping_planes_fragment>
    float front=36.0-vViewPosition.z;
    if(front>0.55){
      float oval=length(vViewPosition.xy/vec2(1.08,1.58));
      float mask=smoothstep(.55,1.12,front)*(1.0-smoothstep(.63,1.06,oval));
      if(mask>fract(dot(floor(gl_FragCoord.xy),vec2(.5,.25))))discard;
    }
  `,
    )
  }
  return mat
}
