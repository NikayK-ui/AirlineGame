// Makes the model files small: node scripts/blender/pack.mjs scripts/blender/raw public/models
// Needs (not part of the game): npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
import { readdirSync } from 'node:fs'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [from, to, only] = process.argv.slice(2)
await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
for (const f of readdirSync(from).filter((x) => x.endsWith('.glb') && (!only || x.includes(only)))) {
  const doc = await io.read(`${from}/${f}`)
  doc.setLogger(new Logger(Logger.Verbosity.WARN))
  doc.getRoot().listAnimations().forEach((a) => a.dispose())
  await doc.transform(dedup({ keepUniqueNames: true }), weld(), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14, quantizeColor: 8 }))
  await io.write(`${to}/${f}`, doc)
}
