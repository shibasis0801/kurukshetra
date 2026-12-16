import * as T from 'three'
import meta from './baked.json'
import bytes from './baked.bin'
export const goods = new Set(['wicker', 'brass', 'bowl', 'fruit'])
export function baked(k, d) {
  let g = new T.InstancedBufferGeometry()
  for (let [name, [i, n]] of Object.entries(meta[k + d])) {
    const C =
      name === 'indices'
        ? Uint16Array
        : name === 'joints' || name === 'weights'
          ? Uint8Array
          : Float32Array
    const a = new T.BufferAttribute(
      new C(bytes.buffer, bytes.byteOffset + i, n),
      { indices: 1, uv: 2, position: 3, normal: 3 }[name] || 4,
      name === 'weights',
    )
    if (name === 'indices') g.setIndex(a)
    else g.setAttribute(name, a)
  }
  return g
}
