import * as T from 'three'
import { bloomChain } from './bloom.js'

// One display transform for every camera, including portraits and photo tiles.
export function finish(gl, post, quad, screen) {
  const glow = bloomChain(gl, post, quad, screen)
  const u = {
    image: { value: null },
    diffusion: { value: null },
    pixel: { value: new T.Vector2() },
    exposure: { value: 1 },
    strength: { value: 0 },
    toneMappingExposure: { value: 1 },
  }
  const mat = new T.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    vertexShader: `varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
    #include <tonemapping_pars_fragment>
    uniform sampler2D image,diffusion;
    uniform vec2 pixel;
    uniform float exposure,strength;
    varying vec2 st;
    vec3 sampleAt(vec2 p){return texture2D(image,st+p*pixel).rgb;}
    void main(){
      vec3 c=sampleAt(vec2(0.));
      vec3 a=sampleAt(vec2(1.,0.)),b=sampleAt(vec2(-1.,0.)),d=sampleAt(vec2(0.,1.)),e=sampleAt(vec2(0.,-1.));
      vec3 lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));
      vec3 contrast=(hi-lo)/(hi+lo+.015);
      c+=strength*clamp(c-.25*(a+b+d+e),-.33*c,.45*c)*(1.-.85*contrast);
      c=mix(c,texture2D(diffusion,st).rgb,.078);
      c=AgXToneMapping(max(c,vec3(0.))*exposure);
      c=pow(max(c,vec3(0.)),vec3(1.194));
      float y=dot(c,vec3(.2126,.7152,.0722));
      c=max(vec3(0.),mix(vec3(y),c,1.15));
      vec3 outColor=sRGBTransferOETF(vec4(c,1.)).rgb;
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      gl_FragColor=vec4(outColor+(grain-.5)/255.,1.);
    }`,
  })
  return (input, w, h, act, detail = 0.31) => {
    u.image.value = input
    u.diffusion.value = glow(input, w, h)
    u.pixel.value.set(1 / w, 1 / h)
    u.strength.value = detail
    u.exposure.value = [1.28, 1.09, 1.02][act] ?? 1.2
    gl.setRenderTarget(null)
    screen.material = mat
    gl.render(post, quad)
  }
}
