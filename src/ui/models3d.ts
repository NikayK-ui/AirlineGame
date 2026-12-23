// The detailed 3D models (made by scripts/blender): loading, and packing them into few draw calls.
import * as THREE from 'three'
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
const PAINTED: Record<string, string> = { body: 'body', belly: 'body', tail: 'tail', engine: 'engine', winglet: 'winglet', facade: 'facade' }

function finish(m: THREE.MeshStandardMaterial): string {
  if (PAINTED[m.name]) return PAINTED[m.name]
  if (/glass/i.test(m.name)) return 'glass'
  if (m.metalness > 0.7) return 'metal'
  return m.roughness > 0.55 ? 'matte' : 'gloss'
}

async function load(url: string): Promise<Model> {
  const { scene } = await new GLTFLoader().loadAsync(url)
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
      const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
      const n = src.getAttribute('position').count
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', src.getAttribute('position'))
      geo.setAttribute('normal', src.getAttribute('normal'))
      geo.setAttribute('uv', src.getAttribute('uv') ?? new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2))
      // Own colour times the soft shadow that was baked into the vertices.
      const tint = PAINTED[mat.name] ? new THREE.Color(1, 1, 1) : mat.color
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
  return { gloss: std(0.36, 0.12), metal: std(0.2, 1), glass: std(0.07, 0.35), matte: std(0.85, 0) }
}

/** Many copies of one kit piece, each with its own place. */
export class Copies {
  readonly meshes: THREE.InstancedMesh[]
  constructor(parts: Part[], mats: Record<string, THREE.Material>, at: THREE.Matrix4[], moving = false, shadow = true) {
    this.meshes = parts.map((p) => {
      const m = new THREE.InstancedMesh(p.geo, mats[p.surface], at.length)
      at.forEach((x, i) => m.setMatrixAt(i, x))
      m.castShadow = shadow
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
