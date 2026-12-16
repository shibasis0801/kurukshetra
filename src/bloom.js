import * as T from 'three'

// Probe once whether 32-bit R11G11B10F (half the bandwidth of RGBA16F) is
// color-renderable on this GPU; fall back to RGBA16F if any mobile driver rejects it.
let rgbFormat
export function hdrRGB(renderer) {
  if (rgbFormat) return rgbFormat
  let ok = renderer.extensions.has('EXT_color_buffer_float')
  if (!ok && !renderer.extensions.has('EXT_color_buffer_half_float'))
    return (rgbFormat = { format: T.RGBAFormat, type: T.UnsignedByteType })
  if (ok) {
    const gl = renderer.getContext(),
      tex = gl.createTexture(),
      fbo = gl.createFramebuffer()
    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING),
      prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R11F_G11F_B10F,
      1,
      1,
      0,
      gl.RGB,
      gl.UNSIGNED_INT_10F_11F_11F_REV,
      null,
    )
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo)
    gl.bindTexture(gl.TEXTURE_2D, prevTex)
    gl.deleteFramebuffer(fbo)
    gl.deleteTexture(tex)
  }
  return (rgbFormat = ok
    ? { format: T.RGBFormat, type: T.UnsignedInt101111Type }
    : { format: T.RGBAFormat, type: T.HalfFloatType })
}

// Light spreads inside a lens and an eye over many scales at once. Each
// level halves the one before it. The return path adds the levels together,
// so a lamp has a tight core and a wide, faint veil from the same energy.
export function bloomChain(renderer, post, quad, screen) {
  const fmt = hdrRGB(renderer)
  const make = () => new T.WebGLRenderTarget(1, 1, { ...fmt, depthBuffer: false })
  const down = [],
    up = []
  const settings = {
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  }
  const u = { source: { value: null }, texel: { value: new T.Vector2() } }
  // First reduction lands directly at quarter resolution with 4 bilinear-centered
  // Karis-weighted taps (covering 4×4 source pixels at 1/4 the fill cost).
  const first = new T.ShaderMaterial({
    ...settings,
    uniforms: u,
    fragmentShader: `
   uniform sampler2D source;uniform vec2 texel;varying vec2 st;
   vec3 tap(vec2 d){
     vec3 c=texture2D(source,st+d*texel).rgb;
     if(any(isnan(c))||any(isinf(c)))c=vec3(0.);
     return clamp(c,0.,96.);
   }
   void main(){
     vec3 a=tap(vec2(-1.,-1.)),b=tap(vec2(1.,-1.)),c=tap(vec2(-1.,1.)),d=tap(vec2(1.,1.));
     vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b)))*.42);
     gl_FragColor=vec4((a*w.x+b*w.y+c*w.z+d*w.w)/(w.x+w.y+w.z+w.w),1.);
   }`,
  })
  const reduce = new T.ShaderMaterial({
    ...settings,
    uniforms: u,
    fragmentShader: `
   uniform sampler2D source;uniform vec2 texel;varying vec2 st;
   vec3 tap(float x,float y){return texture2D(source,st+vec2(x,y)*texel).rgb;}
   void main(){
     vec3 e=tap(0.,0.);
     vec3 corners=tap(-2.,2.)+tap(2.,2.)+tap(-2.,-2.)+tap(2.,-2.);
     vec3 edges=tap(0.,2.)+tap(-2.,0.)+tap(2.,0.)+tap(0.,-2.);
     vec3 inner=tap(-1.,1.)+tap(1.,1.)+tap(-1.,-1.)+tap(1.,-1.);
     gl_FragColor=vec4(e*.125+corners*.03125+edges*.0625+inner*.125,1.);
   }`,
  })
  const v = {
    wide: { value: null },
    near: { value: null },
    texel: { value: new T.Vector2() },
    spread: { value: 0.62 },
  }
  const expand = new T.ShaderMaterial({
    ...settings,
    uniforms: v,
    fragmentShader: `
   uniform sampler2D wide,near;uniform vec2 texel;uniform float spread;varying vec2 st;
   vec3 tap(float x,float y){return texture2D(wide,st+vec2(x,y)*texel).rgb;}
   void main(){
     vec3 s=4.*tap(0.,0.)+2.*(tap(0.,1.)+tap(0.,-1.)+tap(-1.,0.)+tap(1.,0.))+
            tap(-1.,1.)+tap(1.,1.)+tap(-1.,-1.)+tap(1.,-1.);
     gl_FragColor=vec4(mix(texture2D(near,st).rgb,s*.0625,spread),1.);
   }`,
  })
  function pass(material, target) {
    screen.material = material
    renderer.setRenderTarget(target)
    renderer.render(post, quad)
  }
  // Returns a quarter-resolution texture holding every level of the glow.
  return function render(source, width, height) {
    const count = Math.max(3, Math.min(4, Math.round(Math.log2(Math.max(64, height) / 48))))
    while (down.length <= count) {
      down.push(make())
      up.push(make())
    }
    let w = Math.max(1, Math.round(width / 4)),
      h = Math.max(1, Math.round(height / 4))
    for (let i = 0; i <= count; i++) {
      down[i].setSize(w, h)
      if (i < count) up[i].setSize(w, h)
      w = Math.max(1, Math.round(w / 2))
      h = Math.max(1, Math.round(h / 2))
    }
    for (let i = count + 1; i < down.length; i++) {
      down[i].setSize(1, 1)
      up[i].setSize(1, 1)
    }
    u.source.value = source
    u.texel.value.set(1 / width, 1 / height)
    pass(first, down[0])
    for (let i = 1; i <= count; i++) {
      u.source.value = down[i - 1].texture
      u.texel.value.set(1 / down[i - 1].width, 1 / down[i - 1].height)
      pass(reduce, down[i])
    }
    let wide = down[count]
    for (let i = count - 1; i >= 0; i--) {
      v.wide.value = wide.texture
      v.near.value = down[i].texture
      v.texel.value.set(1 / wide.width, 1 / wide.height)
      pass(expand, up[i])
      wide = up[i]
    }
    return wide.texture
  }
}
