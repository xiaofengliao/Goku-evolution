import * as T from 'three'
import { basins, falls, height, lake, lip, rise, river, seed, smooth, width, water } from './map'

function strip(steps: number, cols: number, location: (t: number, u: number) => number[]) {
  const g = new T.BufferGeometry(),
    positions: number[] = [],
    params: number[] = [],
    indices: number[] = []
  for (let i = 0; i <= steps; i++)
    for (let j = 0; j <= cols; j++) {
      const u = j / cols,
        t = i / steps
      const [x, y, z, depth, coverage = u] = location(t, u)
      positions.push(x, y, z)
      params.push(depth, coverage, t)
      const k = i * (cols + 1) + j
      if (i && j) indices.push(k - cols - 2, k - 1, k, k, k - cols - 1, k - cols - 2)
    }
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('params', new T.Float32BufferAttribute(params, 3))
  return g
}
export function creek(scene: T.Scene) {
  const time = { value: 0 }
  function waterMesh(g: T.BufferGeometry, fragment: string) {
    const m = new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      uniforms: { time },
      vertexShader: `
      attribute vec3 params;
      varying vec3 p,uvd;
      void main(){
        uvd=params;
        p=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
      fragmentShader: `
      uniform float time;
      varying vec3 p,uvd;
      void main(){
       ${fragment}
       #include <colorspace_fragment>
      }
    `,
    })
    m.forceSinglePass = true
    const mesh = new T.Mesh(g, m)
    mesh.renderOrder = 1
    scene.add(mesh)
  }
  for (const upper of [true, false]) {
    const g = strip(upper ? 1024 : 256, 28, (t, u) => {
      const z = upper ? -145 + t * 139.18 : lip + t * 42,
        x = river(z) + (width(z) + 0.66) * (u * 2 - 1),
        y = upper ? rise : 0
      return [x, y, z, y - height(x, z)]
    })
    waterMesh(
      g,
      `
    float d=uvd.x;
    float x=p.x, z=p.z-time*0.68;
    float wave=sin(z*9.0+sin(x*6.0+z*1.2)*1.6)+sin(18.0*z-4.0*x+time*2.0)+sin(3.0*z+9.0*x);
    float blue=smoothstep(.0,.86,d+wave*.035);
    float ford=1.-smoothstep(.4,1.25,min(abs(p.z-1.4),min(abs(p.z+55.),abs(p.z+107.))));
    vec3 col=mix(vec3(.24,.89,.74),vec3(.007,.26,.57),blue);
    float glint=smoothstep(2.49,2.81,wave);
    float foam=1.-smoothstep(.025,.068,d+wave*.024);
    float pool=distance(p.xz,vec2(-2.,-4.62));
    float ripple=sin(pool*16.-time*5.0+wave);
    float spray=(1.-smoothstep(.72,1.64,pool+wave*.06))*(.63+.36*ripple);
    col=mix(col,vec3(.84,1.,1.),clamp(foam+.035*wave+glint*.68+spray,0.,1.));
    float mouth = 1.-smoothstep(24.,30.,p.z);
    gl_FragColor=vec4(col,mouth*(.61+blue*.24+foam*.17+glint*.23-ford*.28));
  `,
    )
  }
  // Sunlit shallows and foam at the shoreline. The ocean sits just below
  // the river mouth, and the high lakes sit at the headwater level.
  function pool(cx: number, cz: number, w: number, h: number, y: number) {
    const g = strip(Math.ceil(h * 4), Math.ceil(w * 4), (t, u) => {
      const x = cx + (u * 2 - 1) * w,
        z = cz + (t * 2 - 1) * h
      // Lower beaches can expose the rectangular margins of an upland
      // lake. Confine the water to the basin and fade sea tiles in at
      // the river mouth, clear of the shallow ford upstream.
      const coverage =
        y > 0 ? smooth(0.5, 0, lake(x, z)) : Math.abs(x) < 16 && z >= 0 ? smooth(19, 25, z) : 1
      return [x, y, z, Math.max(-1, Math.min(2, y - height(x, z))), coverage]
    })
    waterMesh(
      g,
      `
      float ripples = sin(5.0*p.z + time*1.3 + sin(2.3*p.x+p.z)) + .7*sin(p.x*3.7-time*1.24+sin(p.z*3.2));
      float d=uvd.x+.047*ripples;
      vec3 col = mix(vec3(.33,.89,.78), vec3(.025,.39,.74),smoothstep(.0,1.45,d));
      float surf = (1.-smoothstep(.01,.09,abs(d-.11+.072*sin(time*1.8+p.x))));
      float sparkle = smoothstep(1.57,1.7,ripples);
      col=mix(col,vec3(.98,1.,.99),surf*.89+sparkle*.56);
      gl_FragColor=vec4(col,uvd.y*(.74+smoothstep(.15,.9,d)*.21+surf*.2));
    `,
    )
  }
  // A shallow portrait view from the northern ridge can see past z = -193.
  for (let x = -128; x <= 128; x += 32)
    for (let z = -207; z <= 49; z += 32) {
      if (Math.abs(x) >= 96 || z <= -143 || z >= 17) pool(x, z, 16, 16, -0.045)
    }
  for (const [x, z, w, h] of basins) if (z < -13) pool(x, z, w + 3, h + 3, rise - 0.012)
  const curtain = strip(48, 44, (t, u) => {
    const z = lip - 0.47 + t * 1.82
    return [
      falls + (u - 0.5) * (2.61 - 0.56 * t + 0.12 * Math.sin(7 * t + 3 * u)),
      rise + 0.045 - (rise + 0.16) * t * t,
      z,
      0,
    ]
  })
  waterMesh(
    curtain,
    `
   float u=uvd.y,t=uvd.z;
   float line=sin(98.*u+sin(5.*t+u*3.+time))+sin(39.*u+2.*t)+sin(159.*u-t*6.+2.*time);
   float mist=smoothstep(1.35,2.44,line+sin(t*34.-time*10.))+.14*line+.18+.54*pow(t,6.);
   vec3 water=mix(vec3(.02,.53,.71),vec3(.68,.99,1.),smoothstep(-.75,1.,sin(18.*u+3.*t)));
   gl_FragColor=vec4(mix(water,vec3(1.),clamp(mist,0.,1.)),.91);
 `,
  )
  const spray = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshBasicMaterial({ color: 0xd7ffff, transparent: true, opacity: 0.74, depthWrite: false }),
    94,
  )
  const rand = seed(453)
  const droplets = Array.from({ length: spray.count }, () => [rand(), rand(), rand(), rand()])
  spray.renderOrder = 2
  spray.frustumCulled = false
  scene.add(spray)
  const matrix = new T.Matrix4()
  const rings = Array.from({ length: 3 }, () => {
    const m = new T.Mesh(
      new T.RingGeometry(0.91, 1, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xeeffff, transparent: true, opacity: 0, depthWrite: false }),
    )
    m.renderOrder = 3
    scene.add(m)
    return m
  })
  let k = 0
  function splash(t: number, x: number, z: number) {
    const ring = rings[k++ % rings.length]
    ring.position.set(x, water(z) + 0.026, z)
    ring.userData.start = t
  }
  function update(t: number) {
    time.value = t
    for (const [i, [a, b, c, d]] of droplets.entries()) {
      const f = (a + t * (0.54 + b)) % 1
      const s = i % 3 === 0 ? 0.027 + 0.05 * d : 0.13 + 0.21 * d
      matrix.makeScale(s, s * 0.82, s)
      matrix.setPosition(
        falls + (c - 0.5) * 2.55,
        0.055 + Math.sin(f * Math.PI) * (i % 3 === 0 ? 0.9 * b : 0.25 * b),
        lip + 1.26 + d * 0.45 + f * 0.67,
      )
      spray.setMatrixAt(i, matrix)
    }
    spray.instanceMatrix.needsUpdate = true
    for (const ring of rings) {
      const f = t - (ring.userData.start ?? -2)
      ring.visible = f < 0.69
      ring.material.opacity = Math.max(0, 0.8 - f * 1.17)
      ring.scale.setScalar(0.23 + f * 0.79)
    }
  }
  return { splash, update }
}
