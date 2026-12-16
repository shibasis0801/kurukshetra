import {
  createDefaultContainer,
  write,
  read,
  KHR_DF_MODEL_ASTC,
  VK_FORMAT_ASTC_6x6_SRGB_BLOCK,
  VK_FORMAT_ASTC_6x6_UNORM_BLOCK,
} from 'three/addons/libs/ktx-parse.module.js'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile, mkdir, rm, access } from 'node:fs/promises'
sharp.cache(false)
sharp.concurrency(1)
const folder = 'review/packed'
await mkdir(folder, { recursive: true })
const extra = {
  faces: [6144, 2048, 'faces.jpg'],
  sky: [4096, 2048, 'sky.jpg'],
  canopy: [2048, 2048, 'canopy.webp'],
  'sand-01-diff': [2048, 2048, 'sand-01-diff.jpg'],
}
const sources = {
  brown_mud_dry: [4096, 4096],
  'earth-normal': [4096, 4096],
  rough_linen: [2048, 2048],
  wood: [2048, 2048],
  ...extra,
}
for (const [name, [width, height, copy]] of Object.entries(
  process.argv.includes('extra') ? extra : sources,
)) {
  const input = copy
    ? 'public/art/' + copy
    : await access('review/hd/' + name + '.jpg').then(
        () => 'review/hd/' + name + '.jpg',
        () => 'public/art/' + name + '-8k.jpg',
      )
  const c = createDefaultContainer(),
    normal = name === 'earth-normal'
  c.vkFormat = normal ? VK_FORMAT_ASTC_6x6_UNORM_BLOCK : VK_FORMAT_ASTC_6x6_SRGB_BLOCK
  c.pixelWidth = width
  c.pixelHeight = height
  const d = c.dataFormatDescriptor[0]
  d.texelBlockDimension = [5, 5, 0, 0]
  d.bytesPlane[0] = 16
  d.transferFunction = normal ? 1 : 2
  d.colorModel = KHR_DF_MODEL_ASTC
  d.samples = [
    {
      bitOffset: 0,
      bitLength: 127,
      channelType: 0,
      samplePosition: [0, 0, 0, 0],
      sampleLower: 0,
      sampleUpper: 0xffffffff,
    },
  ]
  const base = await sharp(input).resize(width, height).ensureAlpha().raw().toBuffer()
  for (let i = 0; i <= Math.floor(Math.log2(width)); i++) {
    const w = Math.max(1, width >> i),
      h = Math.max(1, height >> i)
    const image = sharp(base, { raw: { width, height, channels: 4 } })
    if (!normal) image.gamma()
    await image
      .resize(w, h)
      .flip()
      .png({ compressionLevel: 1 })
      .toFile(folder + '/input.png')
    execFileSync(process.env.ASTCENC || 'astcenc', [
      normal ? '-cl' : '-cs',
      folder + '/input.png',
      folder + '/out.astc',
      '6x6',
      '-fast',
      '-j',
      '2',
      '-silent',
    ])
    const levelData = (await readFile(folder + '/out.astc')).subarray(16)
    if (levelData.length !== 16 * Math.ceil(w / 6) * Math.ceil(h / 6)) throw Error('Bad ASTC block count')
    c.levels.push({ levelData, uncompressedByteLength: levelData.length })
  }
  c.levelCount = c.levels.length
  const bytes = write(c)
  if (read(bytes).levels.length !== 1 + Math.floor(Math.log2(width))) throw Error('Incomplete chain')
  await writeFile(folder + '/' + name + '.ktx2', bytes)
  console.log(name, c.levelCount, bytes.length)
}
for (const f of ['input.png', 'out.astc']) await rm(folder + '/' + f)
