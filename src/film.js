import * as T from 'three'
import { bloomChain } from './bloom.js'

// One display transform for every camera, including portraits and photo tiles.
export function finish(gl, post, quad, screen) {
  const glow = bloomChain(gl, post, quad, screen)
  const u = {
    image: { value: null },
    shade: { value: null },
    scatter: { value: null },
    zMap: { value: null },
    planes: { value: new T.Vector2() },
    useLight: { value: false },
    diffusion: { value: null },
    pixel: { value: new T.Vector2() },
    exposure: { value: 1 },
    strength: { value: 0 },
    footprint: { value: 1 },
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
    uniform sampler2D image,diffusion,shade,scatter,zMap;
    uniform bool useLight;
    uniform vec2 planes;
    // Jimenez multi-bounce approximation in the same linear space as Konark.
    vec3 bounceAO(float v,vec3 a){
      a=clamp(a,0.,1.);
      return max(vec3(v),(((2.0404*a-.3324)*v+(.6417-4.7951*a))*v+2.7552*a+.6903)*v);
    }
    uniform vec2 pixel;
    uniform float exposure,strength,footprint;
    varying vec2 st;
    vec3 sampleAt(vec2 p){return texture2D(image,st+p*pixel).rgb;}
    void main(){
      vec3 c=sampleAt(vec2(0.));
      // A compositor's bilinear lookup can miss fine geometry between
      // display pixels. Reuse the four detail taps to integrate its footprint.
      float coverage=smoothstep(1.2,3.6,footprint);
      vec2 u=coverage>0.?vec2(.28,.28)*min(footprint,6.):vec2(1.,0.);
      vec2 v=vec2(-u.y,u.x);
      vec3 a=sampleAt(u),b=sampleAt(-u),d=sampleAt(v),e=sampleAt(-v);
      vec3 lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));
      vec3 contrast=(hi-lo)/(hi+lo+.015);
      vec3 mean=.25*(a+b+d+e);
      vec3 sharpen=strength*clamp(c-mean,-.33*c,.45*c)*(1.-.85*contrast);
      c+=mix(sharpen,.83*(mean-c),coverage);
      if(useLight){
        vec3 g=texture2D(shade,st).rgb;
        float z=planes.x*planes.y/(planes.y-texture2D(zMap,st).r*(planes.y-planes.x));
        float bilateral=1.-smoothstep(.006,.061,abs(g.b-z/(z+10.)));
        vec4 fill=texture2D(scatter,st);
        c*=mix(vec3(1.),bounceAO(g.r,c*.791)*g.g,bilateral);
        c+=fill.rgb*bilateral*(.186+.36*clamp(c,0.,1.));
        c+=fill.a*vec3(.192,.124,.061);
      }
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
  return (input, w, h, act, detail = 0.31, light = null, footprint = 1) => {
    u.footprint.value = footprint
    u.useLight.value = !!light
    u.shade.value = light?.shade ?? null
    u.scatter.value = light?.scatter ?? null
    u.zMap.value = light?.depth ?? null
    if (light) u.planes.value.copy(light.planes)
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
