import { landmarkScale } from './scale'
import * as T from 'three'
import { Batch, solid, tau } from './batch'
import { floor, sites } from './map'

const wood = '#6f3c2e',
  red = '#cc3c27',
  gold = '#ffbf42',
  jade = '#147667',
  ink = '#263650',
  cream = '#ffedbf',
  stone = '#a9927c'
const { sin, cos } = Math

// Local north is -Z. Every map pin lands in the open space in front.
export function monuments(scene: T.Scene) {
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const blades = new T.Group()
  for (const [i, site] of sites.entries()) {
    if (i === 7) continue
    const b = new Batch(),
      x = site.x - (i === 9 ? 1 : 0),
      z = site.z - 4,
      y = floor(x, z)
    function disk(h: number, r: number, top: number, depth: number, c: string, sides = 36) {
      b.rod([0, h, 0], [0, h + depth, 0], r, top, c, sides)
    }
    function post(u: number, v: number, h: number, r: number, c: string) {
      b.rod([u, 0, v], [u, h, v], r * 1.15, r, c, 14)
      for (const a of [0.16, h - 0.26]) b.rod([u, a, v], [u, a + 0.14, v], r * 1.33, r * 1.33, gold, 16)
    }
    function lantern(u: number, h: number, v: number) {
      b.rod([u, h + 0.3, v], [u, h + 0.75, v], 0.026, 0.026, wood)
      b.oval(u, h, v, 0.24, 0.34, 0.24, '#ff5024')
      for (const k of [-1, 1])
        b.rod([u, h + k * 0.25 - 0.055, v], [u, h + k * 0.25 + 0.055, v], 0.18, 0.18, gold)
      b.rod([u, h - 0.71, v], [u, h - 0.26, v], 0.05, 0.026, red)
    }
    function eaves(h: number, r: number, c: string) {
      disk(h - 0.16, r * 0.94, r, 0.2, wood, 8)
      disk(h, r, r * 1.025, 0.09, gold, 8)
      disk(h + 0.09, r, 0.32, 1.28, c, 8)
      for (let j = 0; j < 32; j++) {
        const a = (tau * j) / 32
        b.rod(
          [sin(a) * r * 0.93, h + 0.074, cos(a) * r * 0.93],
          [sin(a) * 0.25, h + 1.37, cos(a) * 0.25],
          0.071,
          0.05,
          j % 4 ? c : gold,
          8,
        )
        if (j % 4 === 0) {
          b.rod(
            [sin(a) * r * 0.86, h + 0.17, cos(a) * r * 0.86],
            [sin(a) * r * 1.09, h + 0.45, cos(a) * r * 1.09],
            0.14,
            0.036,
            gold,
          )
          lantern(sin(a) * r * 0.85, h - 0.72, cos(a) * r * 0.85)
        }
      }
    }
    if (i === 0) {
      // Bronze bell hanging under a snowbound pavilion.
      disk(-0.4, 2.46, 2.35, 0.72, stone, 8)
      disk(0.3, 2.4, 2.4, 0.14, cream, 8)
      for (const s of [-1, 1]) for (const t of [-1, 1]) post(1.48 * s, 1.48 * t, 4.06, 0.19, red)
      b.box(0, 3.76, 0, 4.15, 0.35, 0.36, wood)
      disk(1.25, 1.04, 0.75, 1.4, '#aa702a')
      for (const a of [1.22, 1.46, 2.37, 2.57]) disk(a, a < 2 ? 1.09 : 0.85, a < 2 ? 1.06 : 0.82, 0.12, gold)
      b.oval(0, 2.67, 0, 0.76, 0.54, 0.76, '#d99538')
      disk(3.04, 0.16, 0.16, 0.63, ink)
      eaves(4.05, 3.24, '#bcdfed')
      b.oval(0, 5.5, 0, 0.23, 0.29, 0.23, gold)
    }
    if (i === 1) {
      // Three diminishing tiers, vertical timberwork and ridged jade roofs.
      disk(-0.24, 3.29, 3.03, 0.59, stone, 8)
      for (let j = 0; j < 3; j++) {
        const r = 2.33 - 0.46 * j,
          h = 0.3 + j * 2.27
        disk(h, r, r, 1.89, cream, 8)
        for (let k = 0; k < 8; k++) {
          const a = (k * tau) / 8,
            u = sin(a) * r,
            v = cos(a) * r
          b.rod([u, h, v], [u, h + 1.98, v], 0.133, 0.118, red)
          if (v > 0) b.oval(u * 0.8, h + 1, v + 0.08, 0.11, 0.48, 0.12, gold)
        }
        b.box(0, h + 0.86, r, 0.92, 1.61, 0.12, j ? ink : red)
        for (const u of [-0.46, 0, 0.46]) b.box(u, h + 0.86, r + 0.084, 0.04, 1.64, 0.06, gold)
        eaves(h + 1.89, r + 1.13, j === 1 ? '#168681' : jade)
      }
      disk(7.95, 0.31, 0.04, 1.37, gold)
      for (let j = 0; j < 3; j++) disk(8 + j * 0.29, 0.52 - 0.09 * j, 0.18, 0.18, gold)
    }
    if (i === 2) {
      // A sun gate cut into twin sandstone pillars.
      for (const s of [-1, 1]) {
        const u = 3 * s
        for (let j = 0; j < 9; j++)
          b.rod(
            [u, j * 0.53, 1],
            [u, j * 0.53 + 0.55, 1],
            1.33 - 0.06 * j,
            1.23 - 0.061 * j,
            j % 3 === 0 ? '#a84529' : '#e08c47',
            7,
          )
        for (let j = 0; j < 5; j++)
          b.box(u, 1.1 + j * 0.74, 2.15 - j * 0.062, 0.45, 0.45, 0.12, j % 2 ? gold : jade, Math.PI / 4)
      }
      for (const [r, w, c] of [
        [3.1, 0.27, wood],
        [3.08, 0.18, gold],
        [2.84, 0.065, '#ffea9b'],
      ] as const)
        b.add(new T.TorusGeometry(r, w, 12, 72), c, 0, 3.34, 1 + (r < 3.1 ? 0.18 : 0))
      for (let j = -6; j <= 6; j++) {
        const a = j * 0.22
        b.rod(
          [3.28 * sin(a), 3.34 + 3.28 * cos(a), 1],
          [4 * sin(a), 3.34 + 4 * cos(a), 1],
          0.22,
          0.016,
          j % 2 ? gold : red,
        )
      }
      b.oval(0, 6.42, 1.32, 0.48, 0.48, 0.16, jade)
    }
    if (i === 3) {
      for (const s of [-1, 1]) {
        post(3 * s, 1, 4.64, 0.235, red)
        b.box(3 * s, 0.32, 1, 0.84, 0.68, 0.84, ink)
        lantern(2.28 * s, 3.57, 1)
        b.box(4 * s, 4.88, 1, 1.6, 0.26, 0.68, ink, 0.29 * s)
      }
      b.box(0, 3.7, 1, 7.75, 0.28, 0.42, red)
      b.box(0, 4.43, 1, 8, 0.37, 0.54, red)
      b.box(0, 4.68, 1, 6.75, 0.26, 0.69, ink)
      b.box(0, 4.17, 1.37, 1.14, 1.57, 0.16, gold)
      b.box(0, 4.17, 1.48, 0.98, 1.41, 0.12, ink)
      for (let k = 0; k < 5; k++)
        b.oval(
          0.22 * sin((k * tau) / 5),
          4.17 + 0.22 * cos((k * tau) / 5),
          1.56,
          0.164,
          0.164,
          0.075,
          '#ffc7ae',
        )
      for (let j = 0; j < 22; j++) {
        const a = j / 22,
          u = 5.5 * a - 2.75,
          h = 3.37 - 0.45 * cos(u * 0.55)
        b.rod([u, h, 1], [u + 0.25, 3.37 - 0.45 * cos((u + 0.25) * 0.55), 1], 0.044, 0.044, gold)
        if (j % 3 === 0) b.box(u, h - 0.18, 1, 0.11, 0.31, 0.05, cream, 0.23)
      }
    }
    if (i === 4) {
      // Training terrace, twin drums and standards.
      for (let j = -5; j <= 5; j++)
        for (let k = -5; k <= 5; k++)
          b.box(
            j,
            -0.066,
            k + 2,
            0.975,
            0.165,
            0.975,
            Math.abs(j) === 5 || Math.abs(k) === 5 ? '#9a5d46' : (j + k) % 2 ? '#e8c990' : '#edd7ae',
          )
      for (const r of [2.92, 3.14, 4])
        b.add(new T.TorusGeometry(r, 0.045, 6, 72).rotateX(Math.PI / 2), red, 0, 0.026, 2)
      for (const s of [-1, 1]) {
        const u = s * 4.5
        post(u, 1, 5.5, 0.105, wood)
        b.box(u, 5.16, 1, 1.86, 0.13, 0.15, gold)
        b.box(u, 3.97, 1, 1.46, 2.36, 0.08, red)
        b.box(u, 2.84, 1, 1.48, 0.11, 0.09, gold)
        b.oval(u, 4.05, 1.06, 0.56, 0.56, 0.045, cream)
        b.box(u, 4.05, 1.14, 0.59, 0.59, 0.06, red, Math.PI / 4)
        b.box(u, 0.58, 1, 1.35, 1.16, 0.8, wood)
        b.rod([u, 1.43, 0.44], [u, 1.43, 1.5], 0.75, 0.75, red, 26)
        b.rod([u, 1.43, 1.49], [u, 1.43, 1.58], 0.69, 0.69, cream, 26)
        for (let j = 0; j < 16; j++)
          b.oval(
            u + 0.58 * sin((j * tau) / 16),
            1.43 + 0.58 * cos((j * tau) / 16),
            1.6,
            0.048,
            0.048,
            0.04,
            ink,
          )
      }
    }
    if (i === 5) {
      disk(-0.29, 2.23, 1.28, 5.32, cream, 16)
      for (const h of [0, 0.55, 3.13, 4.88]) disk(h, 2.26 - 0.18 * h, 2.26 - 0.18 * h, 0.21, wood, 16)
      disk(5, 1.89, 0, 1.82, red, 16)
      b.box(0, 1.04, 2.02, 1.04, 2.1, 0.23, jade)
      for (const s of [-1, 1]) b.box(s * 1.1, 2.29, 1.49, 0.49, 0.8, 0.2, ink)
      const rotor = new Batch()
      rotor.rod([0, 0, -1.45], [0, 0, 0.16], 0.26, 0.23, wood, 16)
      rotor.oval(0, 0, 0.23, 0.33, 0.33, 0.19, gold)
      for (let j = 0; j < 4; j++) {
        const a = (tau * j) / 4,
          u = cos(a),
          v = sin(a)
        rotor.rod([0, 0, 0], [4.11 * u, 4.11 * v, 0], 0.108, 0.07, wood)
        rotor.box(2.52 * u - 0.49 * v, 2.52 * v + 0.49 * u, 0, 2.94, 0.92, 0.08, cream, a)
        for (const t of [1.12, 1.98, 2.85, 3.73])
          rotor.box(t * u - 0.5 * v, t * v + 0.5 * u, 0.051, 0.085, 1.11, 0.07, wood, a)
        rotor.box(3.87 * u - 0.49 * v, 3.87 * v + 0.49 * u, 0.05, 0.23, 0.94, 0.06, red, a)
      }
      blades.scale.setScalar(landmarkScale)
      blades.position.set(x, y + 4.45 * landmarkScale, z + 2.37 * landmarkScale)
      blades.add(solid(rotor.finish(), material))
      scene.add(blades)
    }
    if (i === 6) {
      for (let j = 0; j < 6; j++) disk(j * 1.07, 1.84 - j * 0.12, 1.72 - j * 0.12, 1.08, j % 2 ? red : cream)
      disk(6.35, 1.66, 1.66, 0.26, ink)
      disk(6.61, 1.02, 1.02, 1.23, '#ffcf52', 12)
      for (let j = 0; j < 12; j++) {
        const a = (tau * j) / 12
        b.rod([sin(a), 6.6, cos(a)], [sin(a), 7.91, cos(a)], 0.059, 0.052, ink)
        b.rod([sin(a) * 1.56, 6.5, cos(a) * 1.56], [sin(a) * 1.56, 7.12, cos(a) * 1.56], 0.038, 0.038, ink)
      }
      b.add(new T.TorusGeometry(1.56, 0.06, 8, 32).rotateX(Math.PI / 2), ink, 0, 7.11, 0)
      disk(7.85, 1.51, 0.09, 1.15, red)
      b.oval(0, 9, 0, 0.13, 0.19, 0.13, gold)
      b.box(0, 0.89, 1.75, 0.95, 1.79, 0.17, jade)
    }
    if (i === 8) {
      disk(-0.25, 3.4, 3.28, 0.8, ink)
      disk(0.55, 3.28, 3.28, 1.84, cream)
      disk(1.14, 3.36, 3.36, 0.91, '#14577b')
      for (let j = 0; j < 22; j++) {
        const a = (j * tau) / 22
        b.rod([3.35 * sin(a), 1.13, 3.35 * cos(a)], [3.35 * sin(a), 2.12, 3.35 * cos(a)], 0.063, 0.063, cream)
      }
      disk(2.26, 3.58, 3.35, 0.34, '#fc6840')
      b.add(
        new T.SphereGeometry(1, 42, 18, 0, tau, 0, Math.PI / 2).scale(3.18, 2.18, 3.18),
        '#58c3d2',
        0,
        2.53,
        0,
      )
      b.box(0, 1.12, 3.29, 1.6, 2.27, 0.52, cream)
      b.box(0, 1.1, 3.56, 1.32, 2.18, 0.11, '#1675a0')
      b.box(0, 1.1, 3.63, 0.05, 2.18, 0.06, cream)
      disk(4.35, 0.56, 0.22, 0.74, ink)
      b.add(new T.SphereGeometry(1.26, 32, 8, 0, tau, 1.71, 1.43).rotateZ(-0.66), cream, 0.69, 6, 0)
      b.rod([0.35, 5.62, 0], [1.37, 6.87, 0], 0.055, 0.082, red)
      b.oval(1.37, 6.87, 0, 0.165, 0.165, 0.165, red)
    }
    if (i === 9) {
      // A moonstone beside the bend. The open crescent frames a suspended star.
      disk(-0.24, 2.65, 2.49, 0.56, '#435563', 10)
      disk(0.32, 2.32, 2.09, 0.22, '#8da79f', 10)
      disk(0.54, 1.86, 1.7, 0.5, jade, 10)
      disk(1.02, 1.91, 1.91, 0.12, gold, 10)
      disk(1.14, 1.94, 1.57, 0.29, '#e2dec3', 10)
      for (let j = 0; j < 10; j++) {
        const a = (tau * j) / 10
        b.oval(1.76 * sin(a), 0.79, 1.76 * cos(a), 0.13, 0.14, 0.13, gold)
      }
      const moon = new T.Shape()
      moon.moveTo(0.98, 2.02)
      moon.bezierCurveTo(-2.93, 2.67, -3.26, -1.93, -0.48, -2.26)
      moon.bezierCurveTo(0.83, -2.52, 1.97, -1.51, 2.12, -0.33)
      moon.bezierCurveTo(1.09, -1.69, -0.96, -0.99, -0.77, 0.51)
      moon.bezierCurveTo(-0.73, 1.27, -0.02, 1.91, 0.98, 2.02)
      for (const [factor, c] of [
        [1, '#238483'],
        [0.93, gold],
        [0.89, cream],
      ] as const) {
        const shape = new T.ExtrudeGeometry(moon, {
          depth: 0.56,
          bevelThickness: 0.085,
          bevelSize: 0.07,
          bevelSegments: 3,
        })
        b.add(
          shape.scale(factor, factor, 1),
          c,
          0,
          3.66,
          -0.31 + (1 - factor) * 2.2,
          new T.Euler(-0.29, 0, 0),
        )
      }
      const gem = new T.OctahedronGeometry(0.69).scale(0.82, 1.32, 0.82)
      b.add(gem, gold, 0.83, 3.94, 0.22)
      b.add(new T.OctahedronGeometry(0.49).scale(0.82, 1.32, 0.82), '#63eddd', 0.83, 3.99, 0.44)
      for (const side of [-1, 1]) {
        const u = side * 2
        post(u, 0.85, 1.81, 0.19, ink)
        b.box(u, 1.91, 0.85, 0.71, 0.11, 0.71, gold)
        b.oval(u, 2.14, 0.85, 0.24, 0.32, 0.24, '#ffa339')
        b.rod([u, 2.39, 0.85], [u, 2.78, 0.85], 0.56, 0.1, jade, 6)
        b.oval(u, 2.81, 0.85, 0.08, 0.13, 0.08, gold)
      }
    }
    const mesh = solid(b.finish(), material)
    mesh.scale.setScalar(landmarkScale)
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }
  return (time: number) => {
    blades.rotation.z = time * 0.62
  }
}
