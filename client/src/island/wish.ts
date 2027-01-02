import { tempest } from './tempest'
import * as T from 'three'
import { Batch, tau } from './batch'

const ease = T.MathUtils.smoothstep

// The previous challenger is anonymous. The brim hides the face even on the close shot.
function pilgrim(material: T.Material) {
  const b = new Batch()
  const robe = '#233052',
    shadow = '#171933',
    trim = '#e69245'
  for (const s of [-1, 1]) {
    b.oval(s * 0.12, 0.065, 0.02, 0.098, 0.07, 0.155, shadow)
    b.rod([s * 0.12, 0.1, 0], [s * 0.1, 0.55, 0], 0.073, 0.115, robe)
    b.rod([s * 0.12, 0.11, 0], [s * 0.12, 0.16, 0], 0.08, 0.083, trim)
  }
  b.rod([0, 0.26, 0], [0, 0.83, 0], 0.286, 0.16, robe, 18)
  b.rod([0, 0.28, 0], [0, 0.31, 0], 0.288, 0.283, trim, 18)
  b.rod([0, 0.6, 0], [0, 0.69, 0], 0.226, 0.21, '#a13632')
  b.oval(0, 0.855, 0, 0.245, 0.244, 0.16, robe)
  for (const s of [-1, 1]) {
    b.rod([s * 0.19, 0.94, 0], [s * 0.27, 0.717, 0.054], 0.11, 0.145, robe)
    b.rod([s * 0.27, 0.74, 0.055], [s * 0.135, 0.92, 0.21], 0.115, 0.07, trim)
    b.oval(s * 0.079, 0.985, 0.19, 0.078, 0.11, 0.061, '#ed9960')
  }
  b.oval(0, 1.155, 0, 0.19, 0.207, 0.176, shadow)
  b.oval(0, 1.021, 0, 0.245, 0.095, 0.208, '#dd4736')
  b.oval(-0.168, 1.008, -0.125, 0.1, 0.063, 0.068, '#ff793b')
  const person = new T.Mesh(b.finish(), material)
  const hat = new Batch()
  hat.rod([0, 0, 0], [0, 0.224, 0], 0.49, 0.087, '#d48b3b', 32)
  hat.rod([0, -0.02, 0], [0, 0.005, 0], 0.493, 0.493, '#ffe396', 32)
  hat.rod([0, -0.022, 0], [0, -0.021, 0], 0.42, 0.466, '#60334a', 32)
  hat.rod([0, 0.189, 0], [0, 0.239, 0], 0.151, 0.07, '#8f3236', 24)
  for (let i = 0; i < 20; i++) {
    const a = (i * tau) / 20
    hat.rod(
      [Math.sin(a) * 0.48, 0.004, Math.cos(a) * 0.48],
      [Math.sin(a) * 0.09, 0.227, Math.cos(a) * 0.09],
      0.005,
      0.008,
      '#ffce6c',
      5,
    )
  }
  const brim = new T.Mesh(hat.finish(), material)
  brim.position.y = 1.26
  person.add(brim)
  const cloth = new T.PlaneGeometry(1, 0.105, 16, 1)
  const scarf = new T.Mesh(cloth, new T.MeshLambertMaterial({ color: 0xef4631, side: T.DoubleSide }))
  scarf.frustumCulled = false
  person.add(scarf)
  person.rotation.y = 2.48
  person.scale.setScalar(1.12)
  function animate(t: number) {
    const bow = ease(t, 15.75, 16.7) - ease(t, 19.4, 20.85)
    brim.rotation.x = -0.26 + 0.34 * bow + 0.025 * Math.cos(t * 3)
    person.rotation.x = 0.12 * bow
    const pos = cloth.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const u = (i % 17) / 16
      pos.setXYZ(
        i,
        -0.16 + 1.14 * u,
        1.02 - u * 0.21 + u * 0.084 * Math.sin(t * 4 - 7 * u) + (i < 17 ? 0 : -0.102),
        -0.17 - 0.39 * u,
      )
    }
    pos.needsUpdate = true
    cloth.computeVertexNormals()
  }
  return { person, animate }
}

export function wishScene(scene: T.Scene, material: T.Material, radiance: T.SpriteMaterial) {
  const { person, animate } = pilgrim(material)
  const ledge = new Batch()
  const edge = '#415983'
  ledge.rod([-0.33, -8, 0], [0, -0.11, 0], 0.47, 1.12, '#1b2547', 9)
  ledge.rod([0, -0.16, 0], [0, -0.02, 0], 1.145, 1.13, edge, 9)
  ledge.rod([-0.98, -10, 0], [-1, -0.32, 0], 1.05, 1.59, '#273960', 9)
  for (let i = 0; i < 14; i++) {
    const x = -2.5 + i * 0.17
    ledge.rod(
      [x, -10, 0.43],
      [x, -0.27 - 0.43 * Math.abs(Math.sin(i * 4.81)), 0.52],
      0.087,
      0.27,
      i % 3 ? '#172342' : '#273456',
      6,
    )
  }
  const cliff = new T.Mesh(ledge.finish(), material)
  const ground = new T.Group()
  ground.position.set(-3.37, -2.3, 4.6)
  ground.add(person, cliff)
  scene.add(ground)

  // A streak starts at the moving pearl, bends toward the traveller and bursts into circles of light.
  const streak = Array.from({ length: 28 }, () => new T.Sprite(radiance))
  const glow = new T.PointLight(0xffcd68, 0, 5, 1.6)
  const rings = [0, 1, 2].map(
    () =>
      new T.Mesh(
        new T.RingGeometry(0.978, 1, 80),
        new T.MeshBasicMaterial({
          color: 0xffe595,
          transparent: true,
          side: T.DoubleSide,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      ),
  )
  scene.add(...streak, ...rings, glow)
  const start = new T.Vector3(),
    end = new T.Vector3(),
    mid = new T.Vector3()
  const storm = tempest(scene, radiance)
  const arc = new T.QuadraticBezierCurve3(start, mid, end)
  return (t: number, head: T.Mesh, poster: boolean) => {
    ground.visible = !poster && t < 34.3
    ground.position.y = -2.3 - 3.6 * ease(t, 32.6, 34.3)
    if (ground.visible) animate(t)
    const casting = !poster && t > 22.5 && t < 30.6
    glow.visible = casting
    start.set(-0.68, 0.715, 0).applyQuaternion(head.quaternion).add(head.position)
    end.copy(ground.position).add(new T.Vector3(0, 1.19, 0.42))
    storm(poster ? 0 : t, start)
    mid.set(-3.94, 1.48, 4.4)
    const light = ease(t, 22.5, 27.35) * (1 - ease(t, 28.95, 30.5))
    for (const [i, star] of streak.entries()) {
      const progress = ease(t - i * 0.011, 27.5, 28.55)
      star.visible = casting && (!i || (progress > 0 && progress < 1))
      if (!star.visible) continue
      arc.getPoint(progress, star.position)
      star.position.z += 0.32
      star.scale.setScalar(
        i ? 0.53 * (1 - i / streak.length) : light * (2.32 + 1.97 * progress + 0.21 * Math.sin(t * 14)),
      )
    }
    glow.position.copy(streak[0].position)
    glow.intensity = light * 9
    for (const [i, ring] of rings.entries()) {
      const f = ease(t - 0.16 * i, 28.44, 30.14)
      ring.visible = casting && f > 0 && f < 1
      ring.position.copy(end)
      ring.rotation.x = i === 1 ? 1.12 : 0
      ring.scale.setScalar(f * (i === 1 ? 3.5 : 2.42))
      ring.material.opacity = (1 - f) * 0.94
    }
  }
}
