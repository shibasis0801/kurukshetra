import * as T from 'three'

// Two compact passes on the un-tonemapped image. Reconstruct in camera space
// from the current off-axis projection, including the 96px guard band in photos.
const vertexShader = `varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`
const common = `
varying vec2 uv0;
uniform sampler2D zMap,sceneColor;
uniform vec2 pixel,planes;
uniform vec4 lens;
uniform vec3 direction;
uniform mat4 toWorld,lightVP;
uniform highp sampler2DShadow sunAtlas;
uniform float dawn;
uniform vec4 fires[2];
float distanceAt(vec2 at){
  float d=texture2D(zMap,at).r;
  return planes.x*planes.y/(planes.x+(1.-d)*(planes.y-planes.x));
}
vec3 positionAt(vec2 at){
  // The half- and quarter-resolution passes land on depth texel boundaries.
  // Reconstruct the ray through the exact texel whose depth was read. Mixing
  // a continuous ray with nearest depth creates bands on grazing surfaces.
  at=(floor(at/pixel+.001)+.5)*pixel;
  float z=distanceAt(at);
  return vec3((at*2.-1.+lens.zw)*z/lens.xy,-z);
}
vec2 project(vec3 p){return .5+.5*(lens.xy*p.xy/max(.01,-p.z)-lens.zw);}
vec3 derivativeAt(vec3 p,vec2 d){
  vec3 u=positionAt(uv0+d)-p,v=p-positionAt(uv0-d);
  return abs(u.z)<abs(v.z)?u:v;
}
vec3 surface(vec3 p){
  vec3 n=cross(derivativeAt(p,vec2(pixel.x,0.)),derivativeAt(p,vec2(0.,pixel.y)));
  return n*inversesqrt(max(1.e-18,dot(n,n)));
}
const mat2 spin=mat2(-.737369,.67549,-.67549,-.737369);
float jitter(){return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));}
`
const local =
  common +
  `
float traceContact(vec3 p,vec3 n,vec3 dir,float reach) {
  if(dot(dir,n)<.03)return 0.;
  float hit=0.;
  for(int i=0;i<6;i++){
    float t=(float(i)+.77)*.1666667;
    vec3 q=p+n*.011+dir*reach*t*t;
    vec2 uv=project(q);
    float dz=-q.z-distanceAt(uv);
    float valid=step(max(abs(uv.x-.5),abs(uv.y-.5)),.499);
    hit=max(hit,valid*smoothstep(.011,.036,dz)*(1.-smoothstep(.06,.19,dz))*(1.-.59*t));
  }
  return hit;
}
void main(){
 vec3 p=positionAt(uv0);
 float z=-p.z,occlusion=0.,contact=0.;
 if(z<80.){
   vec3 n=surface(p);
   float extent=clamp(.18+z*.023,.2,1.1);
   vec2 reach=clamp(.5*extent*lens.xy/z,2.*pixel,pixel*42.);
   // Paired, opposing horizons on three slices through each visible point.
   float phi=1.04719755*jitter();
   vec2 d=vec2(cos(phi),sin(phi));
   for(int i=0;i<3;i++){
     vec2 horizon=vec2(0.);
     for(int j=0;j<3;j++){
       float t=(float(j)+.76)/3.;
       vec2 delta=d*reach*t*t;
       vec3 a=positionAt(uv0+delta)-p,b=p-positionAt(uv0-delta);
       vec2 ds=vec2(dot(a,a),dot(b,b));
       vec2 c=vec2(dot(a,n),-dot(b,n))*inversesqrt(ds+.000001);
       horizon=max(horizon,(c-.085)*clamp(1.-ds/(extent*extent),0.,1.));
     }
     occlusion+=dot(horizon,vec2(.154));
     d=mat2(.5,.866025,-.866025,.5)*d;
   }
   occlusion*=1.-smoothstep(33.,80.,z);
   if(z<31.){
     contact=traceContact(p,n,direction,.394)*.51;
     for(int j=0;j<2;j++){
       vec3 ray=fires[j].xyz-p;
       float sq=dot(ray,ray);
       if(fires[j].w>.001&&sq<65.)contact=max(contact,traceContact(p,n,normalize(ray),.68)*.71*fires[j].w*(1.-sq/65.));
     }
     contact*=1.-smoothstep(19.,31.,z);
   }
 }
 gl_FragColor=vec4(1.-min(.73,occlusion),1.-contact,z/(z+10.),1.);
}`
const indirect =
  common +
  `
void main(){
 vec3 p=positionAt(uv0), bounce=vec3(0.);
 float z=-p.z;
 if(z<83.){
   vec3 n=surface(p);
   float reach=.79+.049*z;
   vec2 radius=clamp(.5*reach*lens.xy/z,4.*pixel,pixel*69.);
   vec2 dir=vec2(.731,.682);
   for(int i=0;i<8;i++){
     float t=(float(i)+.72)*.125;
     vec2 q=uv0+dir*radius*t*t;
     dir=spin*dir;
     vec3 ray=positionAt(q)-p;
     float sq=dot(ray,ray);
     float w=clamp(dot(n,ray)*inversesqrt(.0001+sq)-.09,0.,1.)*max(0.,1.-sq/(reach*reach));
     bounce+=min(vec3(1.8),texture2D(sceneColor,q).rgb)*w;
   }
   bounce*=.105*(1.-smoothstep(42.,83.,z));
 }
 float air=0.;
 if(dawn>.5){
   vec3 ray=normalize(p);
   float facing=pow(max(0.,dot(direction,ray)),6.);
   float depth=min(length(p),86.);
   if(facing>.025){
     float offset=jitter();
     for(int i=0;i<10;i++){
       vec3 world=(toWorld*vec4(ray*depth*(float(i)+offset)*.1,1.)).xyz;
       vec3 uv=(lightVP*vec4(world,1.)).xyz*.5+.5;
       float exposed=texture(sunAtlas,vec3(uv.xy,uv.z-.00036));
       air+=exposed*exp(-max(world.y-1.,0.)*.143);
     }
     air*=facing*(1.-exp(-depth*.026))*.091;
   }
 }
 gl_FragColor=vec4(bounce,air);
}`
export function atmosphere(gl, post, quad, screen, state) {
  const buffer = () => new T.WebGLRenderTarget(2, 2, { depthBuffer: false })
  const shade = buffer(),
    scatter = buffer()
  const u = {
    zMap: { value: null },
    sceneColor: { value: null },
    pixel: { value: new T.Vector2() },
    planes: { value: new T.Vector2() },
    lens: { value: new T.Vector4() },
    toWorld: { value: new T.Matrix4() },
    lightVP: { value: state.broadMatrix },
    sunAtlas: { value: state.broadMap },
    dawn: { value: 0 },
    direction: { value: new T.Vector3() },
    fires: { value: [new T.Vector4(), new T.Vector4()] },
  }
  const pass = (fragmentShader) =>
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader,
      fragmentShader,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    })
  const occlude = pass(local),
    radiance = pass(indirect)
  const temp = new T.Vector3()
  const maps = { shade: shade.texture, scatter: scatter.texture, depth: null, planes: u.planes.value }
  function draw(cam, input, act) {
    const w = input.width,
      h = input.height,
      p = cam.projectionMatrix.elements
    maps.depth = u.zMap.value = input.depthTexture
    u.sceneColor.value = input.texture
    u.pixel.value.set(1 / w, 1 / h)
    u.planes.value.set(cam.near, cam.far)
    u.lens.value.set(p[0], p[5], p[8], p[9])
    u.toWorld.value.copy(cam.matrixWorld)
    u.direction.value.copy(state.sun).transformDirection(cam.matrixWorldInverse)
    u.dawn.value = +(act === 0)
    for (let j = 0; j < 2; j++) {
      const f = state.hearths[j]
      temp.set(f.x, f.y, f.z).applyMatrix4(cam.matrixWorldInverse)
      u.fires.value[j].set(temp.x, temp.y, temp.z, act ? f.w : 0)
    }
    shade.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    scatter.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
    gl.setRenderTarget(shade)
    screen.material = occlude
    gl.render(post, quad)
    gl.setRenderTarget(scatter)
    screen.material = radiance
    gl.render(post, quad)
    return maps
  }
  return {
    draw,
    release() {
      shade.setSize(2, 2)
      scatter.setSize(2, 2)
    },
    get bytes() {
      return 4 * (shade.width * shade.height + scatter.width * scatter.height)
    },
  }
}
