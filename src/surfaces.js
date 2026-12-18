import * as T from 'three'
import {
  read,
  VK_FORMAT_ASTC_6x6_SRGB_BLOCK,
  VK_FORMAT_ASTC_6x6_UNORM_BLOCK,
} from 'three/addons/libs/ktx-parse.module.js'
import { assetRequest } from './load.js'
import { maps, colors } from './materials.js'
const files = {
  skinMap: 'faces',
  skyMap: 'sky',
  leaves: 'canopy',
  soilMap: 'sand-01-diff',
  terrainMap: 'brown_mud_dry',
  linenMap: 'rough_linen',
  woodMap: 'wood',
  detailMap: 'earth-normal',
}
export function surfaces(gl, uniforms) {
  const loader = new T.TextureLoader(),
    installed = []
  const astc = gl.extensions.has('WEBGL_compressed_texture_astc')
  let bytes = 0
  async function compressed(name) {
    const raw = await assetRequest('art/' + name + '.ktx2', async (url) => {
      const r = await fetch(url)
      if (!r.ok) throw Error('Failed to load ' + url)
      return new Uint8Array(await r.arrayBuffer())
    })
    const c = read(raw)
    if (
      ![VK_FORMAT_ASTC_6x6_UNORM_BLOCK, VK_FORMAT_ASTC_6x6_SRGB_BLOCK].includes(c.vkFormat) ||
      c.levels.length !== Math.floor(Math.log2(c.pixelWidth)) + 1
    )
      throw Error('Invalid ASTC texture')
    const levels = c.levels.map(({ levelData: data }, i) => ({
      data,
      width: Math.max(1, c.pixelWidth >> i),
      height: Math.max(1, c.pixelHeight >> i),
    }))
    const map = new T.CompressedTexture(levels, c.pixelWidth, c.pixelHeight, T.RGBA_ASTC_6x6_Format)
    map.minFilter = T.LinearMipmapLinearFilter
    map.needsUpdate = true
    return map
  }
  const ready = Promise.all(
    Object.entries(maps).map(async ([key, name]) => {
      uniforms[key] = { value: null }
      let t
      if (astc && files[key])
        try {
          t = await compressed(files[key])
        } catch (e) {
          console.warn('Using fallback for ' + key, e)
        }
      if (!t) t = await assetRequest('art/' + name, (url) => loader.loadAsync(url))
      bytes += t.isCompressedTexture
        ? t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0)
        : Math.ceil((t.image.width * t.image.height * 16) / 3)
      if (colors.includes(key)) t.colorSpace = T.SRGBColorSpace
      t.wrapS = t.wrapT = T.RepeatWrapping
      // Preserve fine relief on the receding ground, fabric and faces.
      t.anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(),
        ['terrainMap', 'soilMap', 'detailMap', 'woodMap', 'linenMap'].includes(key) ? 16 : 8)
      gl.initTexture(t)
      uniforms[key].value = t
      if (['terrainMap', 'detailMap', 'woodMap', 'linenMap'].includes(key)) installed.push(key)
    }),
  )
  return {
    ready,
    installed,
    stats() {
      return {
        format: uniforms.terrainMap.value?.isCompressedTexture ? 'ASTC 6x6' : 'fallback',
        materialMiB: +(bytes / 1048576).toFixed(2),
      }
    },
  }
}
