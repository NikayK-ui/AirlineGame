// Sky, light and ground surfaces for the 3D airport view.
import * as THREE from 'three'

/** Smooth random hills between 0 and 1 that repeat every `period` cells. */
function noise(seed: number, period: number) {
  const rnd = (x: number, y: number) => {
    const a = Math.sin(((x % period) + period) % period * 127.1 + (((y % period) + period) % period) * 311.7 + seed * 74.7) * 43758.5453
    return a - Math.floor(a)
  }
  return (x: number, y: number) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const f = (t: number) => t * t * (3 - 2 * t)
    const u = f(x - xi)
    const v = f(y - yi)
    return (rnd(xi, yi) * (1 - u) + rnd(xi + 1, yi) * u) * (1 - v) + (rnd(xi, yi + 1) * (1 - u) + rnd(xi + 1, yi + 1) * u) * v
  }
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

/** A round picture of the sky with soft clouds: the background, and what the glass and the paint reflect. */
export function skyTexture(night: boolean, dark: boolean): THREE.Texture {
  const W = 1024
  const H = 512
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const img = g.createImageData(W, H)
  const [top, mid, low, ground, cloud] = (night ? ['#02050c', '#070d18', '#141d2e', '#0b1210', '#1a2333'] : dark ? ['#0f1c2c', '#1c2f42', '#33485c', '#1c2a1c', '#4a5c6e'] : ['#2f7fd0', '#79b8ea', '#d6eaf7', '#98a09a', '#ffffff']).map(rgb)
  const layers = [noise(1, 12), noise(2, 24), noise(3, 48), noise(4, 96)]
  for (let y = 0; y < H; y++) {
    const e = 1 - (y / H) * 2 // 1 straight up, 0 horizon, -1 straight down
    const t = Math.max(0, e)
    for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4
      const a = Math.min(1, t / 0.28)
      const b = Math.min(1, Math.max(0, (t - 0.28) / 0.6))
      let cl = 0
      if (e > 0.015 && e < 0.75) {
        // Clouds get flatter towards the horizon.
        const v = 1.6 / (e + 0.14)
        let s = 0
        layers.forEach((n, i) => { s += n((x / W) * 12 * 2 ** i, v * 1.1 * 2 ** i) / 2 ** (i + 1) })
        cl = Math.min(1, Math.max(0, (s - 0.5) * 4.2)) * Math.min(1, e * 9) * (1 - e / 0.75) * 0.9
      }
      for (let q = 0; q < 3; q++) {
        const sky = e < 0 ? low[q] + (ground[q] - low[q]) * Math.min(1, -e * 14) : (low[q] + (mid[q] - low[q]) * a) * (1 - b) + top[q] * b
        img.data[k + q] = sky + (cloud[q] - sky) * cl
      }
      img.data[k + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export const horizonColor = (night: boolean, dark: boolean) => (night ? '#141d2e' : dark ? '#33485c' : '#d6eaf7')

export type Surface = 'grass' | 'concrete' | 'asphalt'

/** Tiling light-and-dark pictures that give plain ground colours some life. One tile covers TILE metres. */
export const TILE: Record<Surface, number> = { grass: 260, concrete: 30, asphalt: 24 }

export function groundTexture(kind: Surface): THREE.Texture {
  const N = 512
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  const img = g.createImageData(N, N)
  const big = noise(7, 6)
  const mid = noise(8, 24)
  const fine = noise(9, 128)
  const [depth, wb, wm, wf] = kind === 'grass' ? [62, 0.12, 0.38, 0.5] : kind === 'concrete' ? [30, 0.5, 0.3, 0.2] : [44, 0.4, 0.2, 0.4]
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4
    const s = big((x / N) * 6, (y / N) * 6) * wb + mid((x / N) * 24, (y / N) * 24) * wm + fine((x / N) * 128, (y / N) * 128) * wf
    const v = 255 - depth * s
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v
    img.data[k + 3] = 255
  }
  g.putImageData(img, 0, 0)
  if (kind === 'concrete') {
    // Slabs of 7.5 m with joints, some a little darker, and a few oil stains.
    const s = N / 4
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(60,66,72,${0.02 + ((i * 7) % 5) * 0.014})`
      g.fillRect((i % 4) * s, Math.floor(i / 4) * s, s, s)
    }
    g.fillStyle = 'rgba(60,62,64,0.26)'
    for (let i = 0; i < 4; i++) {
      g.fillRect(i * s, 0, 2, N)
      g.fillRect(0, i * s, N, 2)
    }
    for (const [x, y, r] of [[90, 130, 26], [330, 300, 18], [420, 90, 14]]) {
      const grad = g.createRadialGradient(x, y, 0, x, y, r)
      grad.addColorStop(0, 'rgba(40,40,44,0.2)')
      grad.addColorStop(1, 'rgba(40,40,44,0)')
      g.fillStyle = grad
      g.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Lays a ground texture over a mesh by its place in the world, so tiles run on from one piece to the next. */
export function layGround(m: THREE.Mesh, kind: Surface, tex: THREE.Texture) {
  m.updateMatrixWorld(true)
  const pos = m.geometry.getAttribute('position')
  const uv = new Float32Array(pos.count * 2)
  // Along the mesh's own direction, so joints and grain follow the taxiway or apron.
  const c = Math.cos(m.rotation.y)
  const s = Math.sin(m.rotation.y)
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
    uv[i * 2] = (p.x * c - p.z * s) / TILE[kind]
    uv[i * 2 + 1] = (p.x * s + p.z * c) / TILE[kind]
  }
  m.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  const mat = m.material as THREE.MeshLambertMaterial
  mat.map = tex
  mat.needsUpdate = true
}

/** Rows of crops with tractor tracks, or the light and dark lanes of a mower. One tile holds 8 rows. */
export function fieldTexture(kind: 'rows' | 'mown'): THREE.Texture {
  const N = 256
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  const img = g.createImageData(N, N)
  const big = noise(21, 5)
  const fine = noise(22, 64)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4
    const f = (y / N) * 8
    const n = big((x / N) * 5, (y / N) * 5) * 0.6 + fine((x / N) * 64, (y / N) * 64) * 0.4
    let v = 252 - 44 * n
    if (kind === 'rows') {
      v -= 34 * Math.pow(Math.abs((f % 1) - 0.5) * 2, 3)
      if (Math.abs(f - 2.5) < 0.18 || Math.abs(f - 4) < 0.18) v -= 34
    } else v -= f % 2 < 1 ? 20 : 0
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v
    img.data[k + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Blades of grass seen from above, for close by. */
function bladeTexture(): THREE.Texture {
  const N = 512
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d')!
  g.fillStyle = '#8a8f7c'
  g.fillRect(0, 0, N, N)
  let s = 7
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  g.lineCap = 'round'
  for (let i = 0; i < 9000; i++) {
    const x = r() * N
    const y = r() * N
    const a = r() * 6.3
    const L = 5 + r() * 11
    const v = 95 + (i / 9000) * 110 + r() * 40
    g.strokeStyle = `rgba(${v * (0.92 + r() * 0.12)},${v},${v * 0.78},0.75)`
    g.lineWidth = 0.8 + r() * 1.4
    // Drawn again across the edge, so the tiles join up.
    for (const dx of x < 16 ? [0, N] : x > N - 16 ? [0, -N] : [0]) for (const dy of y < 16 ? [0, N] : y > N - 16 ? [0, -N] : [0]) {
      g.beginPath()
      g.moveTo(x + dx, y + dy)
      g.lineTo(x + dx + Math.cos(a) * L, y + dy + Math.sin(a) * L)
      g.stroke()
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** Gives a ground material (with the `grass` texture on it) blades close by, and patches of drier and richer green far away. */
export function growGrass(mat: THREE.MeshLambertMaterial, snow: boolean) {
  const blades = { value: bladeTexture() }
  mat.addEventListener('dispose', () => blades.value.dispose())
  mat.onBeforeCompile = (s) => {
    s.uniforms.blades = blades
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D blades;').replace('#include <map_fragment>', `
      vec3 near1 = texture2D( map, vMapUv ).rgb;
      float mid1 = texture2D( map, vMapUv * 6.7 + 0.31 ).g;
      float far1 = texture2D( map, vMapUv * 0.093 + 0.17 ).g;
      vec3 blade = texture2D( blades, vMapUv * 47.0 ).rgb / 0.56;
      vec3 patchy = mix( vec3( 1.1, 1.02, 0.9 ), vec3( 0.88, 0.97, 0.92 ), smoothstep( 0.72, 0.9, far1 ) );
      diffuseColor.rgb *= near1 * mix( 0.8, 1.12, mid1 ) * ${snow ? '1.0' : 'patchy * mix( vec3( 1.0 ), blade, 0.75 )'};`)
  }
}
