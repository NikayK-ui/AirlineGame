// The detailed 3D models (made by scripts/blender): loading, and packing them into few draw calls.
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** One part of a model: a geometry and the kind of surface it has. */
export interface Part {
  /** A paintable part ('body', 'tail', 'engine', 'winglet', 'facade' ...) or a finish: 'gloss', 'metal', 'glass' or 'matte'. */
  surface: string
  geo: THREE.BufferGeometry
}

export type Model = Map<string, Part[]> // by object name in the file

const files = new Map<string, Promise<Model>>()

/** Parts the game paints itself; everything else keeps its own colour, stored in the vertices. */
const PAINTED: Record<string, string> = { body: 'body', belly: 'body', tail: 'tail', engine: 'engine', winglet: 'winglet', facade: 'facade', prop: 'prop', disc: 'disc', brand: 'brand', roof: 'roof', sign: 'sign', tint: 'tint' }
const OWN_COLOUR = new Set(['prop', 'disc'])

function finish(m: THREE.MeshStandardMaterial): string {
  if (PAINTED[m.name]) return PAINTED[m.name]
  if (/glass/i.test(m.name)) return 'glass'
  if (m.metalness > 0.7) return 'metal'
  return m.roughness > 0.55 ? 'matte' : 'gloss'
}

/** The files store small whole numbers; the game merges and moves geometries, which needs plain ones. */
function plain(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const out = new Float32Array(a.count * a.itemSize)
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k)
  return new THREE.BufferAttribute(out, a.itemSize)
}

async function load(url: string): Promise<Model> {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
  scene.updateMatrixWorld(true)
  const out: Model = new Map()
  // A mesh with several materials arrives as a group of meshes under the object's name.
  for (const ob of scene.children) {
    const by = new Map<string, THREE.BufferGeometry[]>()
    ob.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mat = mesh.material as THREE.MeshStandardMaterial
      const surface = finish(mat)
      const src = mesh.geometry
      const n = src.getAttribute('position').count
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', plain(src.getAttribute('position')))
      geo.setAttribute('normal', plain(src.getAttribute('normal')))
      geo.setAttribute('uv', src.getAttribute('uv') ? plain(src.getAttribute('uv')) : new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
      const index = src.getIndex()
      geo.setIndex(index ? [...index.array] : [...Array(n).keys()])
      // Own colour times the soft shadow that was baked into the vertices.
      const tint = PAINTED[mat.name] && !OWN_COLOUR.has(mat.name) ? new THREE.Color(1, 1, 1) : mat.color
      const shade = src.getAttribute('color')
      const col = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        const k = shade ? shade.getX(i) : 1
        col[i * 3] = tint.r * k
        col[i * 3 + 1] = tint.g * k
        col[i * 3 + 2] = tint.b * k
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
      geo.applyMatrix4(mesh.matrixWorld)
      by.set(surface, [...(by.get(surface) ?? []), geo])
    })
    out.set(ob.name, [...by].map(([surface, list]) => ({ surface, geo: list.length > 1 ? mergeGeometries(list) : list[0] })))
  }
  return out
}

/** A model file from public/models, loaded once. */
export function model(name: string): Promise<Model> {
  let p = files.get(name)
  if (!p) {
    p = load(import.meta.env.BASE_URL + 'models/' + name + '.glb')
    p.catch(() => files.delete(name))
    files.set(name, p)
  }
  return p
}

/** Materials for the parts that keep their own colour. */
export function finishes(): Record<string, THREE.MeshStandardMaterial> {
  const std = (roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness })
  return {
    gloss: std(0.36, 0.12), metal: std(0.2, 1), glass: std(0.07, 0.35), matte: std(0.85, 0), prop: std(0.5, 0.1),
    disc: new THREE.MeshStandardMaterial({ color: '#5a626a', roughness: 0.6, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }),
  }
}

/** Many copies of one kit piece, each with its own place (and its own colour on the `tint` parts).
 *  `shadow` can name the one surface that throws it, which saves work. */
export class Copies {
  readonly meshes: THREE.InstancedMesh[]
  constructor(parts: Part[], mats: Record<string, THREE.Material>, at: THREE.Matrix4[], moving = false, shadow: boolean | string = true, colours?: THREE.Color[]) {
    this.meshes = parts.map((p) => {
      const m = new THREE.InstancedMesh(p.geo, mats[p.surface], at.length)
      at.forEach((x, i) => m.setMatrixAt(i, x))
      if (p.surface === 'tint') colours?.forEach((c, i) => m.setColorAt(i, c))
      m.castShadow = shadow === true || shadow === p.surface
      m.receiveShadow = true
      if (moving) m.frustumCulled = false
      return m
    })
  }
  set(i: number, m: THREE.Matrix4) {
    for (const x of this.meshes) {
      x.setMatrixAt(i, m)
      x.instanceMatrix.needsUpdate = true
    }
  }
}
