import fs from 'node:fs'
import { build } from 'esbuild'
import sharp from 'sharp'
import { MeshoptSimplifier as lib } from 'meshoptimizer'
await lib.ready
const tmp = './tools/.input.mjs'
await build({
  entryPoints: ['src/people.js'],
  outfile: tmp,
  bundle: true,
  platform: 'node',
  format: 'esm',
  loader: { '.bin': 'binary' },
  external: ['three'],
})
const { human } = await import('./.input.mjs')
fs.unlinkSync(tmp)
const blobs = [],
  meta = {}
let size = 0
function save(label, kind, data) {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  if (!meta[label]) meta[label] = {}
  meta[label][kind] = [size, data.length]
  blobs.push(bytes)
  size += bytes.length
  const pad = (4 - (size % 4)) % 4
  if (pad) {
    blobs.push(Buffer.alloc(pad))
    size += pad
  }
}
function write(label, attributes, triangles, targets) {
  const p = attributes.position
  for (let l = 0; l < targets.length; l++) {
    const tag = label + l
    const [ids] =
      l > 0 && attributes.joints
        ? lib.simplifySloppy(new Uint32Array(triangles), p, 3, null, targets[l] * 3, 1)
        : lib.simplify(
            new Uint32Array(triangles),
            p,
            3,
            Math.min(targets[l] * 3, triangles.length),
            0.072,
            ['Permissive'],
          )
    const [remap, n] = lib.compactMesh(ids)
    console.log(tag, n, ids.length / 3)
    save(tag, 'indices', new Uint16Array(ids))
    for (let [name, arr] of Object.entries(attributes)) {
      let k = arr.length / (p.length / 3)
      const out = new arr.constructor(n * k)
      for (let j = 0; j < remap.length; j++)
        if (remap[j] < n) for (let i = 0; i < k; i++) out[k * remap[j] + i] = arr[k * j + i]
      save(tag, name, out)
    }
  }
}
for (const label of ['guard', 'woman', 'carrier', 'prince', 'drummer', 'elder']) {
  const g = human(label, 0)
  const a = Object.fromEntries(
    Object.entries(g.attributes)
      .filter(([k]) => !k.endsWith('Delta'))
      .map(([k, v]) => [k, v.array]),
  )
  write(label, a, g.index.array, label === 'guard' ? [5490, 740, 132] : [4800, 700])
}
const parts = [[], []]
for (const [i, n] of ['wicker', 'fruit', 'brass', 'bowl'].entries()) {
  const path = 'assets/scans/' + n,
    def = JSON.parse(fs.readFileSync(path + '.gltf')),
    raw = fs.readFileSync(path + '.bin')
  const streams = def.accessors.map((a) => {
    const v = def.bufferViews[a.bufferView],
      C = a.componentType === 5126 ? Float32Array : a.componentType === 5123 ? Uint16Array : Uint32Array
    return new C(
      raw.buffer,
      raw.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0),
      v.byteLength / C.BYTES_PER_ELEMENT,
    )
  })
  const { attributes, indices } = def.meshes[0].primitives[0]
  const position = streams[attributes.POSITION],
    normal = streams[attributes.NORMAL],
    uv = streams[attributes.TEXCOORD_0],
    idx = streams[indices]
  const pigment = new Float32Array((position.length / 3) * 4)
  const left = (i % 2) * 512,
    top = Math.floor(i / 2) * 512
  for (let k = 0; k < 2; k++)
    parts[k].push({
      input: await sharp(
        'assets/scans/' +
          def.images[
            def.textures[
              k === 0
                ? def.materials[0].normalTexture.index
                : def.materials[0].pbrMetallicRoughness.baseColorTexture.index
            ].source
          ].uri,
      )
        .resize(512, 512)
        .png()
        .toBuffer(),
      left,
      top,
    })
  for (let j = 0; j < position.length / 3; j++) {
    uv[j * 2] = (left + 1 + 510 * uv[j * 2]) / 1024
    uv[j * 2 + 1] = 1 - (top + 1 + 510 * uv[j * 2 + 1]) / 1024
    pigment.set([1, 1, 1, 16 + i], j * 4)
  }
  write(n, { position, normal, uv, pigment }, idx, [4700, 346])
}
for (let i = 0; i < 2; i++)
  await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#666' } })
    .composite(parts[i])
    .webp({ quality: 93 })
    .toFile('public/art/goods' + i + '.webp')
fs.writeFileSync('src/baked.bin', Buffer.concat(blobs))
fs.writeFileSync('src/baked.json', JSON.stringify(meta))
