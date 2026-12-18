import * as T from 'three'

// A 2 MiB table caches the display transform after bloom. The grid is
// uniform in log radiance, retaining much finer steps near black. Keep
// the analytical shader for photographs and very bright speculars.
export const sampleFilm = `
  uniform highp sampler3D filmTable;
  uniform bool tableReady;
  vec3 filmSample(vec3 signal){
    if(tableReady && max(max(signal.r,signal.g),signal.b)<63.99){
      vec3 index=log2(1.+signal*256.)*(63./14.);
      return texture(filmTable,(index+.5)/64.).rgb;
    }
    return grade(signal);
  }`

export function filmColor(renderer, post, camera, screen, grade) {
  const table = { value: null }
  const ready = { value: false }
  const supported = renderer.extensions.has('EXT_color_buffer_float')
  let target
  function prepare() {
    target = new T.WebGL3DRenderTarget(64, 64, 64, {
      type: T.HalfFloatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
    })
    const layer = { value: 0 }
    const bake = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: { layer, toneMappingExposure: { value: 1 } },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        grade +
        `
        uniform float layer;
        void main(){
          vec3 index=vec3(gl_FragCoord.xy-.5,layer);
          gl_FragColor=vec4(grade((exp2(index*(14./63.))-1.)/256.),1.);
        }`,
    })
    const previous = renderer.getRenderTarget()
    const material = screen.material
    try {
      screen.material = bake
      for (let i = 0; i < 64; i++) {
        layer.value = i
        renderer.setRenderTarget(target, i)
        renderer.render(post, camera)
      }
      table.value = target.texture
    } finally {
      screen.material = material
      renderer.setRenderTarget(previous)
      bake.dispose()
    }
  }
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    target?.dispose()
    target = table.value = null
  })
  return {
    uniforms: { filmTable: table, tableReady: ready },
    get bytes() {
      return target ? 64 ** 3 * 8 : 0
    },
    select(active) {
      if (supported && active && !target) prepare()
      ready.value = active && !!table.value
    },
  }
}
