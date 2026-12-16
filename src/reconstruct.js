import * as T from 'three'
// Temporal filter adapted from our Konark renderer. Depth reprojection is in camera space.

// Each group covers all four quadrants. The full cycle visits every cell
// of a 4x4 grid and sums to zero. A camera cut invalidates the history.
const pattern = [
  [1, -3],
  [-1, 3],
  [-3, -1],
  [3, 1],
  [-3, 3],
  [3, -3],
  [1, 1],
  [-1, -1],
  [3, -1],
  [-3, 1],
  [1, 3],
  [-1, -3],
  [-3, -3],
  [3, 3],
  [-1, 1],
  [1, -1],
]
export function reconstruction(renderer, camera, post, quad, screen) {
  const make = () => new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const history = [make(), make()]
  const last = new T.Matrix4(),
    eye = new T.Vector3(),
    look = new T.Quaternion()
  const u = {
    frame: { value: null },
    depth: { value: null },
    lastFrame: { value: null },
    previous: { value: new T.Matrix4() },
    prevOrigin: { value: new T.Vector3() },
    valid: { value: false },
    stillCam: { value: false },
    size: { value: new T.Vector2() },
    offset: { value: new T.Vector2() },
    frustum: { value: new T.Vector4() },
  }
  const settings = {
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  }
  const accumulate = new T.ShaderMaterial({
    ...settings,
    uniforms: u,
    vertexShader: `
    uniform mat4 previous;
    uniform vec4 frustum;
    varying vec2 st;
    varying vec3 vRayClip;

    void main(){
      st=uv;
      vec3 vRayEye=vec3((uv*2.-1.)*frustum.xy,-1.);

      vRayClip=(previous*vec4(vRayEye,0.)).xyw;

      gl_Position=vec4(position.xy,0.,1.);
    }`,
    fragmentShader: `
    varying vec2 st;
    varying vec3 vRayClip;

    uniform sampler2D frame,depth,lastFrame;

    uniform vec3 prevOrigin;
    uniform bool valid,stillCam;
    uniform vec4 frustum;
    uniform vec2 size,offset;
    // Alpha preserves the distance of the visible surface in logarithmic
    // metres (used to reject history after disocclusion).
    float encode(float z){return log2(max(.05,z))*.058+.262;}
    float tone(vec3 c){return dot(c,vec3(.299,.587,.114));}
    // A figure in motion leaves no useful past behind its outline, so the
    // coarse grid of this frame would show there as a staircase. Find the
    // step the outline makes through this cell, measure how far that step
    // runs each way, and draw the outline as the slope those runs imply.
    vec3 mend(vec2 at,vec2 mid,vec2 px,float fine,vec3 m,vec3 w,vec3 e,vec3 s,vec3 n){
      vec3 soft=texture2D(frame,at).rgb;
      float lm=tone(m),lw=tone(w),le=tone(e),ls=tone(s),ln=tone(n);
      float lo=min(lm,min(min(lw,le),min(ls,ln))),hi=max(lm,max(max(lw,le),max(ls,ln)));
      float range=hi-lo;
      if(range<max(.02,hi*.11))return soft;
      float lnw=tone(texture2D(frame,mid+vec2(-px.x,px.y)).rgb),lne=tone(texture2D(frame,mid+px).rgb);
      float lsw=tone(texture2D(frame,mid-px).rgb),lse=tone(texture2D(frame,mid+vec2(px.x,-px.y)).rgb);
      bool level=abs(lnw+lsw-2.*lw)+2.*abs(ln+ls-2.*lm)+abs(lne+lse-2.*le)>=
                 abs(lnw+lne-2.*ln)+2.*abs(lw+le-2.*lm)+abs(lsw+lse-2.*ls);
      float l1=level?ls:lw,l2=level?ln:le;
      bool first=abs(l1-lm)>=abs(l2-lm);
      vec3 beyond=level?(first?s:n):(first?w:e);
      float limit=.25*max(abs(l1-lm),abs(l2-lm));
      float mean=.5*((first?l1:l2)+lm),side=first?-1.:1.;
      vec2 across=level?vec2(0.,px.y*side):vec2(px.x*side,0.),along=level?vec2(px.x,0.):vec2(0.,px.y);
      vec2 start=mid+across*.5;
      float back=1.,ahead=1.;
      float e1=tone(texture2D(frame,start-along).rgb)-mean,e2=tone(texture2D(frame,start+along).rgb)-mean;
      bool end1=abs(e1)>=limit,end2=abs(e2)>=limit;
      for(int i=0;i<4;i++){
        if(end1&&end2)break;
        if(!end1){back+=2.0;e1=tone(texture2D(frame,start-along*back).rgb)-mean;end1=abs(e1)>=limit;}
        if(!end2){ahead+=2.0;e2=tone(texture2D(frame,start+along*ahead).rgb)-mean;end2=abs(e2)>=limit;}
      }
      // Where the step ends by this cell's row changing, the outline has
      // come half way into the cell. Where the row beyond changes, it has
      // gone half way out. Between the two it crosses in a straight line.
      vec2 rel=(at-mid)/px;
      float run=level?rel.x:rel.y,rise=(level?rel.y:rel.x)*side;
      float d1=back+run,d2=ahead-run;
      float lean=.5-min(d1,d2)/(d1+d2);
      if(((d1<d2?e1:e2)<0.)==(lm<mean))lean=-lean;
      vec3 drawn=mix(m,beyond,smoothstep(-fine,fine,rise-.5+lean));
      return mix(soft,drawn,smoothstep(.11,.3,range/hi));
    }
    void main(){
      vec2 samplePos=st*size+offset,base=clamp(floor(samplePos)+.5,vec2(.5),size-.5),px=1./size;
      vec2 centre=base*px,err=samplePos-base;
      float fine=.62*fwidth(samplePos.x);
      ivec2 cell=ivec2(base);
      float value=texelFetch(depth,cell,0).r;
      float z=1./(frustum.z+frustum.w*value);
      vec3 now=texture2D(frame,samplePos*px).rgb;
      float zCode=encode(z);
      if(!valid){gl_FragColor=vec4(now,zCode);return;}
      // Fast-path sky pixels using vertex-interpolated rayClip (zero mat4*vec4 at 33.2M px)
      if(value>=1.){
        vec4 oldSky;
        bool lostSky=false;
        if(stillCam){
          oldSky=texelFetch(lastFrame,ivec2(gl_FragCoord.xy),0);
        }else{
          vec2 uvSky=vRayClip.xy/vRayClip.z*.5+.5;
          lostSky=vRayClip.z<=0.||min(uvSky.x,uvSky.y)<0.||max(uvSky.x,uvSky.y)>1.;
          oldSky=texture2D(lastFrame,clamp(uvSky,vec2(0.),vec2(1.)));
        }
        float skyGap=abs(zCode-oldSky.a);
        float keepSky=lostSky?0.:.86*(1.-smoothstep(.0031,.0104,skyGap));
        vec3 deltaSky=oldSky.rgb-now;
        keepSky*=1.-.84*smoothstep(.029,.172,abs(dot(deltaSky,vec3(.21,.69,.10))));
        gl_FragColor=vec4(now+keepSky*clamp(deltaSky,-.069,.069),zCode);
        return;
      }
      float surf=0.;
      vec2 uv=st;
      float wasCode=zCode;
      bool lost=false;
      bool exactFetch=stillCam;
      if(!stillCam){
        vec3 prevXYW=vRayClip*z+prevOrigin;
        uv=prevXYW.xy/prevXYW.z*.5+.5;
        wasCode=encode(prevXYW.z);
        lost=prevXYW.z<=0.;
      }
      vec4 old=exactFetch?texelFetch(lastFrame,ivec2(gl_FragCoord.xy),0):texture2D(lastFrame,uv);
      float gap=abs(wasCode-old.a);
      float reject=smoothstep(.0031,.0104,gap);
      if(lost||min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.)reject=1.;
      // Fast-path converged static/smooth pixels: skip 5 neighbor fetches and
      // edge-mending completely across ~85% of the 33.2M 8K output grid.
      float hit=1.-smoothstep(.007,.26,dot(err,err));
      vec3 dFast=abs(old.rgb-now);
      float maxFast=max(dFast.r,max(dFast.g,dFast.b));
      if(reject<.05&&maxFast<.036&&surf<.15){
        float wFast=mix(.022,.42,hit);
        // If the jittered centre landed on this output pixel, retain the
        // actual texture sample. Bilinear filtering twice blurs fine relief.
        vec3 centreRGB=texelFetch(frame,cell,0).rgb;
        vec3 detail=clamp(centreRGB-now,vec3(-.037),vec3(.037));
        gl_FragColor=vec4(mix(old.rgb,now+.78*hit*detail,wFast),zCode);
        return;
      }
      // Current centre and its nearest neighbours bound the colour of a
      // moving edge via fast integer texelFetch (zero bilinear filter cost at 8K).
      ivec2 hiCell=ivec2(size)-1;
      vec3 c=texelFetch(frame,cell,0).rgb;
      vec3 a=texelFetch(frame,max(cell-ivec2(1,0),ivec2(0)),0).rgb;
      vec3 b=texelFetch(frame,min(cell+ivec2(1,0),hiCell),0).rgb;
      vec3 d=texelFetch(frame,max(cell-ivec2(0,1),ivec2(0)),0).rgb;
      vec3 e=texelFetch(frame,min(cell+ivec2(0,1),hiCell),0).rgb;
      vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));
      vec3 margin=(hi-lo)*.043+.004;
      vec3 prior=clamp(old.rgb,lo-margin,hi+margin);
      vec3 loss=abs(old.rgb-prior);
      reject=max(reject,smoothstep(.024,.168,max(loss.r,max(loss.g,loss.b))));
      float moving=min(1.,length((uv-st)*size)*.14);
      float diff=abs(dot(c-prior,vec3(.21,.69,.10)));
      float react=smoothstep(.076,.34,diff);
      float w=mix(.017,.423,hit)+(.036+.098*react)*moving;
      if(reject>.52||(reject>.3&&moving>.08))now=mend(samplePos*px,centre,px,fine,c,a,b,d,e);
      vec3 sampleRGB=mix(c,now,clamp(.075+.25*moving+.23*react+reject,.0,1.));
      sampleRGB=mix(sampleRGB,now,surf*.94);
      w=mix(w,.39+.27*react,surf);
      gl_FragColor=vec4(mix(prior,sampleRGB,mix(w,1.,reject)),zCode);
    }`,
  })
  // In motion most history is reprojected, so avoid a long edge search on
  // every newly visible pixel. Two diagonal bilinear samples bound the
  // surviving history. Keep the full edge treatment when the camera rests.
  const travel = new T.ShaderMaterial({
    ...settings,
    uniforms: u,
    vertexShader: accumulate.vertexShader,
    fragmentShader: `
      varying vec2 st;
      varying vec3 vRayClip;
      uniform sampler2D frame,depth,lastFrame;
      uniform vec3 prevOrigin;
      uniform vec4 frustum;
      uniform vec2 size,offset;
      float code(float z){return log2(max(.05,z))*.058+.262;}
      void main(){
        vec2 at=st*size+offset;
        ivec2 cell=ivec2(clamp(floor(at),vec2(0.),size-1.));
        vec2 error=at-vec2(cell)-.5;
        float zRaw=texelFetch(depth,cell,0).r;
        float invZ=frustum.z+frustum.w*zRaw;
        vec3 p=vRayClip+prevOrigin*invZ;
        vec2 uv=p.xy*(.5/p.z)+.5;
        vec4 old=texture2D(lastFrame,uv);
        vec2 px=1./size;
        vec3 now=texture2D(frame,at*px).rgb;
        float z=1./invZ;
        float zCode=code(z);
        vec3 centre=texelFetch(frame,cell,0).rgb;
        float trust=1.-smoothstep(.003,.01,abs(code(p.z*z)-old.a));
        if(p.z<=0.||min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.)trust=0.;
        float hit=1.-smoothstep(.009,.28,dot(error,error));
        vec3 delta=old.rgb-now;
        float diff=max(abs(delta.r),max(abs(delta.g),abs(delta.b)));
        if(diff>.039){
          vec2 dx=vec2(.576,error.x*error.y<0.?-.576:.576)*px;
          vec3 a=texture2D(frame,at*px-dx).rgb;
          vec3 b=texture2D(frame,at*px+dx).rgb;
          vec3 lo=min(now,min(centre,min(a,b))),hi=max(now,max(centre,max(a,b)));
          vec3 limited=clamp(old.rgb,lo-.014,hi+.014);
          vec3 excess=abs(limited-old.rgb);
          trust*=1.-smoothstep(.015,.149,max(excess.x,max(excess.y,excess.z)));
          old.rgb=limited;
          now+=clamp(now-.5*(a+b),-.072,.072)*.33;
        }
        vec3 fresh=now+clamp(centre-now,-.082,.082)*(.83*hit);
        float keep=trust*(.913-.355*hit-.157*smoothstep(.06,.281,diff));
        gl_FragColor=vec4(mix(fresh,old.rgb,keep),zCode);
      }`,
  })
  const tex = { value: null }
  const present = new T.ShaderMaterial({
    ...settings,
    uniforms: { image: tex },
    fragmentShader: `
   uniform sampler2D image;
   // Restore subpixel contrast only on the display pass. The next frame
   // never accumulates sharpened light, preventing ringing over time.
   void main(){
     ivec2 at=ivec2(gl_FragCoord.xy),hiPixel=textureSize(image,0)-1;
     vec3 c=texelFetch(image,at,0).rgb;
     vec3 a=texelFetch(image,max(at-ivec2(1,0),ivec2(0)),0).rgb;
     vec3 b=texelFetch(image,min(at+ivec2(1,0),hiPixel),0).rgb;
     vec3 d=texelFetch(image,max(at-ivec2(0,1),ivec2(0)),0).rgb;
     vec3 e=texelFetch(image,min(at+ivec2(0,1),hiPixel),0).rgb;
     vec3 lo=min(min(a,b),min(d,e)),hi=max(max(a,b),max(d,e));
     vec3 change=c-(a+b+d+e)*.25;
     vec3 bound=.5*min(c,1.-c)+.006;
     float strength=.99-.68*smoothstep(.12,.52,dot(hi-lo,vec3(.21,.69,.1)));
     vec3 sharpen=clamp(change*strength,-bound,bound);
     // Dither once at the final pixel pitch to avoid a magnified pattern.
     vec3 hash=fract(gl_FragCoord.xyx*vec3(.1031,.1030,.0973));
     hash+=dot(hash,hash.yzx+33.33);
     float grain=fract((hash.x+hash.y)*hash.z)-.5;
     gl_FragColor=vec4(clamp(c+sharpen,min(c,lo)-.019,max(c,hi)+.019)+grain*.0059,1.);
   }`,
  })
  let index = 0,
    sequence = 0,
    active = false,
    fov = 0,
    cut = -1
  function reset() {
    if (active) for (const target of history) target.setSize(1, 1)
    active = false
    sequence = 0
  }
  function begin(scene, display, raw, id) {
    camera.updateMatrixWorld()

    if (
      !active ||
      id !== cut ||
      Math.abs(fov - camera.fov) > 2.2 ||
      eye.distanceToSquared(camera.position) > 9 ||
      Math.abs(look.dot(camera.quaternion)) < 0.992 ||
      history[0].width !== display.x ||
      history[0].height !== display.y
    )
      sequence = 0
    const camStill =
      sequence > 0 &&
      Math.abs(fov - camera.fov) < 1e-4 &&
      eye.distanceToSquared(camera.position) < 1e-8 &&
      Math.abs(look.dot(camera.quaternion)) > 0.9999998
    active = true
    fov = camera.fov
    cut = id
    for (const target of history) target.setSize(display.x, display.y)
    u.frame.value = scene.texture
    eye.copy(camera.position)
    look.copy(camera.quaternion)
    u.size.value.copy(raw)
    u.depth.value = scene.depthTexture
    u.previous.value.multiplyMatrices(last, camera.matrixWorld)
    const pe = u.previous.value.elements
    u.prevOrigin.value.set(pe[12], pe[13], pe[15])
    u.stillCam.value = camStill
    u.valid.value = sequence > 0
    const projection = camera.projectionMatrix
    last.multiplyMatrices(projection, camera.matrixWorldInverse)
    u.frustum.value.set(
      1 / projection.elements[0],
      1 / projection.elements[5],
      1 / camera.near,
      1 / camera.far - 1 / camera.near,
    )
    const tap = pattern[sequence++ % pattern.length]
    u.offset.value.set(tap[0] / 8, tap[1] / 8)
    projection.elements[8] -= (2 * u.offset.value.x) / raw.x
    projection.elements[9] -= (2 * u.offset.value.y) / raw.y
    camera.projectionMatrixInverse.copy(projection).invert()
  }
  function resolve() {
    const gl = renderer.getContext()

    // Sample the scene buffer directly. The previous pass copied every pixel once more.
    camera.updateProjectionMatrix()
    u.lastFrame.value = history[1 - index].texture
    const target = history[index]
    index = 1 - index
    screen.material = u.valid.value && !u.stillCam.value ? travel : accumulate
    renderer.setRenderTarget(target)
    renderer.autoClear = false
    renderer.render(post, quad)
    renderer.autoClear = true
    // The backbuffer is opaque. Keep the depth code in the temporal
    // targets and let the browser own the final alpha channel.
    const fbo = renderer.properties.get(target)?.__webglFramebuffer
    if (fbo && gl.blitFramebuffer) {
      const w = target.width,
        h = target.height
      renderer.setRenderTarget(null)
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo)
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
      gl.blitFramebuffer(
        0,
        0,
        w,
        h,
        0,
        0,
        renderer.domElement.width,
        renderer.domElement.height,
        gl.COLOR_BUFFER_BIT,
        renderer.domElement.width === w ? gl.NEAREST : gl.LINEAR,
      )
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      return
    }
    tex.value = target.texture
    screen.material = present
    renderer.setRenderTarget(null)
    renderer.render(post, quad)
  }
  return { begin, resolve, reset }
}
