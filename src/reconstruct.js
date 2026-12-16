import * as T from 'three'
const taps = [
  [0, -1 / 6],
  [-0.25, 1 / 6],
  [0.25, -7 / 18],
  [-0.375, -1 / 18],
  [0.125, 5 / 18],
  [-0.125, -5 / 18],
  [0.375, 1 / 18],
  [-0.4375, 7 / 18],
]
export function reconstruction(gl, cam, post, quad, screen, priorVP) {
  const history = [0, 1].map(
    () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false }),
  )
  const vp = new T.Matrix4(),
    inverse = new T.Matrix4(),
    projection = new T.Matrix4()
  let index = 0,
    serial = 0,
    lastCut = -1
  const u = {
    current: { value: null },
    depth: { value: null },
    motion: { value: null },
    prior: { value: null },
    inv: { value: inverse },
    before: { value: priorVP },
    pixel: { value: new T.Vector2() },
    jitter: { value: new T.Vector2() },
    reuse: { value: 0 },
  }
  const mat = new T.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
 varying vec2 st;
 uniform mat4 inv,before;
 uniform sampler2D current,depth,motion,prior;
 uniform vec2 pixel,jitter;
 uniform float reuse;
 vec3 packC(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,c.g-.5*(c.r+c.b));}
 vec3 unpackC(vec3 c){return c.xxx+.5*vec3(c.y-c.z,c.z,-c.y-c.z);}
 vec3 tap(vec2 p){return packC(texture2D(current,st+jitter+p*pixel).rgb);}
 void main(){
  vec2 xy=st+jitter;
  float z=texture2D(depth,xy).r;
  vec4 world=inv*vec4(st*2.-1.,z*2.-1.,1.);
  float iz=max(world.w,.00001);
  vec4 proj=before*world;
  vec2 uv=.5+.5*proj.xy/max(proj.w,.00001);
  float expected=proj.w/iz;
  vec4 v=texture2D(motion,xy);
  bool actor=v.a>0.&&abs(v.z-iz)<.045*iz;
  if(actor){uv=xy-v.xy;expected=v.w;}
  vec4 old=texture2D(prior,uv);
  vec3 c=tap(vec2(0.));
  vec3 a=tap(vec2(1.,0.)),b=tap(vec2(-1.,0.)),d=tap(vec2(0.,-1.)),e=tap(vec2(0.,1.));
  vec3 lo=min(c,min(min(a,b),min(d,e))), hi=max(c,max(max(a,b),max(d,e)));
  vec3 range=(hi-lo)*vec3(.058,.036,.036)+.0007;
  vec3 h=clamp(packC(old.rgb),lo-range,hi+range);
  float valid=float(expected>0.&&abs(old.a-log2(max(.001,expected)))<.056&&min(uv.x,uv.y)>.0&&max(uv.x,uv.y)<1.);
  float travel=length((uv-st)/pixel);
  float weight=(actor?.56:.89)/(1.+travel*.062);
  gl_FragColor=vec4(max(unpackC(mix(c,h,weight*valid*reuse)),vec3(0.)),-log2(iz));
 }`,
  })
  return {
    reset() {
      serial = 0
      for (const target of history) target.setSize(1, 1)
    },
    begin(color, display, raw, cut, velocity) {
      if (history[0].width !== display.x || history[0].height !== display.y || cut !== lastCut) serial = 0
      for (const target of history) target.setSize(display.x, display.y)
      lastCut = cut
      projection.copy(cam.projectionMatrix)
      vp.multiplyMatrices(projection, cam.matrixWorldInverse)
      inverse.copy(vp).invert()
      if (!serial) priorVP.copy(vp)
      const [dx, dy] = taps[serial % taps.length]
      u.pixel.value.set(1 / raw.x, 1 / raw.y)
      u.jitter.value.set(dx / raw.x, dy / raw.y)
      cam.projectionMatrix.elements[8] -= 2 * u.jitter.value.x
      cam.projectionMatrix.elements[9] -= 2 * u.jitter.value.y
      u.current.value = color.texture
      u.depth.value = color.depthTexture
      u.motion.value = velocity.texture
      u.reuse.value = serial ? 1 : 0
    },
    resolve() {
      cam.projectionMatrix.copy(projection)
      u.prior.value = history[1 - index].texture
      const dst = history[index]
      gl.setRenderTarget(dst)
      screen.material = mat
      gl.render(post, quad)
      priorVP.copy(vp)
      serial++
      index = 1 - index
      return dst.texture
    },
  }
}
