// Generate an index-only combat LOD. Keep every attribute (skin binding,
// expression morphs, pigment and normals) on its original vertex.
import { build } from 'esbuild'
import { unlink, writeFile, readFile } from 'node:fs/promises'
import { MeshoptSimplifier as lib, MeshoptEncoder as codec, MeshoptDecoder as check } from 'meshoptimizer'
import assert from 'node:assert/strict'
await Promise.all([lib.ready, codec.ready, check.ready])
const tmp = './tools/.combat-' + process.pid + '.mjs'
await build({
  stdin: {
    contents: "export {human} from './src/people.js';export {baked} from './src/baked.js'",
    resolveDir: process.cwd(),
  },
  outfile: tmp,
  bundle: true,
  platform: 'node',
  format: 'esm',
  loader: { '.bin': 'binary' },
  external: ['three'],
})
const { human, baked } = await import('../' + tmp).finally(() => unlink(tmp))
const parts = [],
  meta = {}
let cursor = 0
for (const name of [
  'hero0',
  'hero1',
  'hero2',
  'hero3',
  'guard',
  'carrier',
  'lancer',
  'brute',
  'archer',
  'guard-mid',
  'carrier-mid',
]) {
  const mid = name.endsWith('-mid')
  const g = mid ? baked(name.slice(0, -4), 0) : human(name, 0)
  const a = g.attributes,
    p = a.position.array
  const locks = new Uint8Array(a.position.count)
  for (let i = 0; i < locks.length; i++) {
    // Keep lids, teeth, eye highlights and the grips and weapons in the wrist frames.
    const part = a.pigment.getW(i),
      bone = a.joints.getX(i)
    if (
      (!mid && (part === 8 || part === 11 || a.blinkDelta.getY(i) !== 0)) ||
      ((bone === 7 || bone === 10) && part === 1 && a.weights.getX(i) > 0.99)
    )
      locks[i] = 1
  }
  const original = g.index.array
  const count = mid ? 2280 : name.startsWith('hero') ? 31800 : 14500
  const tolerance = mid ? 0.012 : 0.006
  const [indices, error] = lib.simplifyWithAttributes(
    new Uint32Array(original),
    p,
    3,
    a.normal.array,
    3,
    [0.002, 0.002, 0.002],
    locks,
    count * 3,
    tolerance,
    ['Permissive', 'ErrorAbsolute', 'PreserveFolds'],
  )
  assert.ok(
    error < tolerance + 0.0001 &&
      indices.length < original.length &&
      indices.every((i) => i < locks.length),
  )
  const used = new Set(indices)
  for (const i of original) if (locks[i]) assert.ok(used.has(i), 'Removed locked detail in ' + name)
  const data = codec.encodeIndexBuffer(new Uint8Array(indices.buffer), indices.length, 4)
  const verify = new Uint32Array(indices.length)
  check.decodeIndexBuffer(new Uint8Array(verify.buffer), indices.length, 4, data)
  // Index compression may rotate a triangle, never reverse its winding.
  for (let i = 0; i < verify.length; i += 3) {
    const k = verify[i] === indices[i] ? 0 : verify[i] === indices[i + 1] ? 1 : 2
    for (let j = 0; j < 3; j++) assert.equal(verify[i + j], indices[i + ((k + j) % 3)])
  }
  console.log(
    name,
    original.length / 3,
    indices.length / 3,
    (error * 1000).toFixed(2) + 'mm',
    data.length,
  )
  meta[name] = [cursor, data.length, indices.length, a.position.count, original.length]
  parts.push(data)
  cursor += data.length
}
for (const [file, contents] of [
  ['src/armor.bin', Buffer.concat(parts)],
  ['src/armor.json', Buffer.from(JSON.stringify(meta) + '\n')],
]) {
  if (process.argv.includes('--check'))
    assert.ok(contents.equals(await readFile(file)), file + ' needs npm run armor')
  else await writeFile(file, contents)
}
