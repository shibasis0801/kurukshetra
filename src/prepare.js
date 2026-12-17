// A short-lived worker builds all three contact maps and decodes the optional
// intermediate index buffers while the main thread warms shaders and textures.
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { field } from './field.js'
import { footprints } from './ground-marks.js'
import data from './armor.bin'
import meta from './armor.json'

self.onmessage = async ({ data: { veil, armor } }) => {
  if (armor && MeshoptDecoder.supported) {
    try {
      await MeshoptDecoder.ready
      const meshes = {},
        transfers = []
      for (const [k, [start, size, count, vertices, original]] of Object.entries(meta)) {
        const index = new Uint32Array(count)
        MeshoptDecoder.decodeIndexBuffer(
          new Uint8Array(index.buffer),
          count,
          4,
          data.subarray(start, start + size),
        )
        if (index.some((i) => i >= vertices)) throw Error('Index outside ' + k)
        meshes[k] = { vertices, original, index }
        transfers.push(index.buffer)
      }
      postMessage({ meshes }, transfers)
    } catch {
      // Full detail meshes remain available in the main thread.
    }
  }
  for (let act = 0; act < 3; act++) {
    const pixels = footprints(field(act, veil).entries)
    postMessage({ act, pixels }, [pixels.buffer])
  }
  self.close()
}
