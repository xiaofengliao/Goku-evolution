import * as T from 'three'

const ease = T.MathUtils.smoothstep

// Forks are fixed for the lifetime of a strike. Only brightness varies, so
// skipping frames and the stills used with reduced motion give the same sky.
export function tempest(scene: T.Scene, halo: T.SpriteMaterial) {
  const storm = new T.Group()
  scene.add(storm)
  const sky = new T.Mesh(
    new T.PlaneGeometry(65, 65),
    new T.MeshBasicMaterial({ color: 0x010418, transparent: true, depthWrite: false }),
  )
  sky.position.z = -8
  sky.renderOrder = -5
  storm.add(sky)
  const light = new T.PointLight(0x76caff, 0, 16)
  light.position.set(1.2, 4, 2.5)
  storm.add(light)
  const bolts = [-5, 4.5, -2, 2.7, -3.6, 6].map((x, k) => {
    const geometry = new T.BufferGeometry(),
      points: number[] = []
    const strike = (a: number, b: number, dx: number, dy: number, width: number, n: number) => {
      let px = a,
        py = b
      for (let i = 1; i <= n; i++) {
        const t = i / n
        const qx = a + dx * t + Math.sin((i * 17 + k * 53) * 1.41) * 0.33 * Math.sin(Math.PI * t)
        const qy = b + dy * t
        const w = width * (1 - 0.85 * t)
        points.push(px - w, py, 0, px + w, py, 0, qx + w, qy, 0, px - w, py, 0, qx + w, qy, 0, qx - w, qy, 0)
        if (n > 10 && (i === 4 || i === 8)) strike(qx, qy, i === 4 ? -1.26 : 1.65, -1.1, width * 0.5, 7)
        px = qx
        py = qy
      }
    }
    strike(x, 5, -x * 0.18, -6.5, 0.053, 19)
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    const bolt = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        color: 0xb7efff,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    bolt.position.z = -4
    storm.add(bolt)
    return bolt
  })
  // Two tilted orbits wind around the body and collapse onto the pearl.
  const sparks = Array.from({ length: 94 }, () => new T.Sprite(halo))
  storm.add(...sparks)
  const aurora = [0, 1, 2].map((i) => {
    const band = new T.Mesh(
      new T.RingGeometry(0.994, 1, 128),
      new T.MeshBasicMaterial({
        color: i === 1 ? 0xffbc47 : 0x6df9ff,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
      }),
    )
    storm.add(band)
    return band
  })
  return (t: number, pearl: T.Vector3) => {
    storm.visible = t > 17.5 && t < 26.1
    if (!storm.visible) return
    const charge = ease(t, 17.5, 20.2),
      collapse = ease(t, 22.25, 23.68)
    const power = charge * (1 - collapse)
    const dark = charge * (1 - ease(t, 24.38, 26.1))
    let flash = 0
    for (const [i, bolt] of bolts.entries()) {
      const age = t - [19.42, 19.54, 20.95, 21.09, 22.5, 22.58][i]
      const s = age < 0 ? 0 : 1 - ease(age, 0.045, 0.59)
      bolt.visible = s > 0
      bolt.material.opacity = s
      flash = Math.max(flash, s)
    }
    sky.material.opacity = dark * (0.958 - 0.14 * flash)
    light.intensity = power * 17 + flash * 90
    for (const [i, band] of aurora.entries()) {
      band.rotation.set(0.85 + i * 0.16, Math.sin(t + i) * 0.47, 0.4 * t + i, 'ZYX')
      band.position.copy(pearl).multiplyScalar(collapse)
      band.scale.setScalar((4.8 + 0.31 * i) * (1 - collapse) + 0.03)
      band.material.opacity = 0.49 * power
    }
    for (const [i, dot] of sparks.entries()) {
      const a = i * 2.39996 + t * (1.6 + (i % 5) * 0.25)
      const r = 3.75 + 1.55 * Math.sin(i * 78 + t * 2)
      dot.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.66, Math.sin(a + i) * 2.9)
      dot.position.lerp(pearl, collapse)
      dot.scale.setScalar(power * (0.11 + 0.29 * Math.pow(Math.cos(4 * t + i), 6)))
    }
  }
}
