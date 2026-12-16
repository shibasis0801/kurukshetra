import { contacts } from './contact.js'
import { assetRequest } from './load.js'
import * as T from 'three'
import { v, max, min, clamp, ramp, sin, cos, exp, PI, tau, ground, hypot, abs } from './base.js'
import { baked, goods } from './baked.js'
import { reconstruction } from './reconstruct.js'
import { embers } from './embers.js'
import { rigMap } from './rig.js'
import { human } from './people.js'
import { mount, vehicle, stuff, standard } from './models.js'
import { field, units } from './field.js'
import { vertex, terrainVertex, frag, skyFrag, skyVertex } from './light.js'

function landscape() {
  const n = 392,
    g = new T.PlaneGeometry(1, 1, n, n),
    p = g.attributes.position
  const edge = (i) => i * 155 + Math.sign(i) * Math.abs(i) ** 5 * 418
  for (let i = 0; i < p.count; i++) {
    const x = edge(2 * p.getX(i)),
      z = edge(-2 * p.getY(i))
    p.setXYZ(i, x, ground(x, z), z)
  }
  g.computeVertexNormals()
  return g
}
function footprints(list) {
  const side = 2048,
    dat = new Uint8Array(side * side).fill(255)
  for (const e of list) {
    if (e.kind === 'tuft' || e.kind === 'rock') continue
    let w = 0.45,
      h = 0.416
    if (e.kind === 'elephant') {
      w = 2.49
      h = 1.34
    }
    if (e.kind === 'tree') {
      w = 4.3
      h = 3.4
    }
    if (e.kind === 'horse' || e.kind === 'wagon' || e.kind === 'ruin') {
      w = 1.67
      h = 1.08
    }
    if (e.kind === 'awning') {
      w = 3.75
      h = 3.56
    }
    if (e.tilt || e.kind === 'cover') h *= 2.93
    const cx = (e.x + 256) * 4,
      cz = (e.z + 256) * 4,
      s = sin(e.yaw),
      c = cos(e.yaw),
      r = Math.ceil(6 * max(w, h))
    for (let z = max(0, ~~cz - r); z <= min(side - 1, ~~cz + r); z++)
      for (let x = max(0, ~~cx - r); x <= min(side - 1, ~~cx + r); x++) {
        const a = x + 0.5 - cx,
          b = z + 0.5 - cz,
          d = ((a * c - b * s) / w) ** 2 + ((a * s + b * c) / h) ** 2
        if (d < 34) dat[x + z * side] *= 1 - 0.61 * exp(-d * 0.118)
      }
  }
  const t = new T.DataTexture(dat, side, side, T.RedFormat)
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
const person = new Set([...units, 'hero0', 'hero1', 'hero2', 'hero3'])
function asset(kind, d) {
  if (goods.has(kind)) return baked(kind, d)
  if (kind === 'far') return baked('guard', 2)
  if (person.has(kind) && d > 0) return baked(kind, d - 1)
  if (person.has(kind)) return human(kind, d)
  if (kind === 'horse' || kind === 'elephant') return mount(kind === 'elephant', d)
  if (kind === 'standard') return standard(d)
  if (['wagon', 'wheel', 'ruin'].includes(kind)) return vehicle(kind, d)
  return stuff(kind, d)
}
export function world(canvas) {
  const mobile = matchMedia('(pointer:coarse)').matches
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  if (!context) throw Error('WebGL 2 is unavailable on this display.')
  const gl = new T.WebGLRenderer({
    canvas,
    context,
    alpha: false,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  gl.info.autoReset = false
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(54, 1, 0.056, 880),
    light = new T.OrthographicCamera(-22, 22, 22, -22, 1, 165)
  const sparks = embers(scene)
  const mapSide = mobile ? 1024 : 2048
  const depth = new T.DepthTexture(mapSide, mapSide, T.UnsignedIntType)
  const rt = new T.WebGLRenderTarget(mapSide, mapSide, { depthTexture: depth })
  const contact = contacts()
  const state = {
    soleMap: contact.map,
    soleArea: contact.area,
    time: 0,
    act: 0,
    age: 0,
    night: 0,
    mourning: 0,
    moon: 0,
    sun: v(),
    lightMatrix: new T.Matrix4(),
    shadowMap: depth,
    printMap: null,
    rigPoses: rigMap(),
    previousPose: v(),
    stridePose: new T.Vector2(),
    lightPass: 0,
  }
  const uniforms = Object.fromEntries(Object.entries(state).map(([k, value]) => [k, { value }]))
  let dirty = true
  const loader = new T.TextureLoader()
  const loaded = []
  for (const [key, name] of Object.entries({
    terrainMap: 'diff',
    detailMap: 'nor_gl',
    skinMap: 'faces',
    facePaint: 'face-paint.webp',
    faceNormals: 'face-detail.webp',
    patina: 'patina.webp',
    skyMap: 'sky',
    soilMap: 'sandfine',
    woodMap: 'timber-lite.webp',
    linenMap: 'linen.webp',
    leaves: 'canopy.webp',
    barkNormal: 'canopyform',
    goodsMap: 'goods1.webp',
    goodsNormal: 'goods0.webp',
  })) {
    uniforms[key] = { value: null }
    const path = 'art/' + name + (name.includes('.') ? '' : '.jpg')
    loaded.push(
      assetRequest(path, (url) => loader.loadAsync(url)).then((t) => {
        t.wrapS = t.wrapT = T.RepeatWrapping
        t.anisotropy = key === 'terrainMap' ? 4 : 2
        uniforms[key].value = t
        dirty = true
      }),
    )
  }
  function material(vs, fs, defines = {}) {
    return new T.ShaderMaterial({
      vertexShader: vs,
      fragmentShader: fs,
      defines,
      uniforms,
      side: T.DoubleSide,
    })
  }
  const sky = new T.Mesh(new T.SphereGeometry(1, 38, 24), material(skyVertex, skyFrag))
  sky.material.depthWrite = false
  sky.frustumCulled = false
  sky.renderOrder = 22
  scene.add(sky)
  const soil = new T.Mesh(landscape(), material(terrainVertex, frag, { SOIL: 1 }))
  scene.add(soil)
  let world,
    focus = null,
    quality = 'auto',
    lastUpdate = -1,
    lastShadow = -1,
    origin = v(1000, 1000, 1000),
    lastDir = v(),
    dir = v(),
    matrices = new Map(),
    pool = new Map(),
    w = 0,
    h = 0
  const all = [],
    moving = []
  const post = new T.Scene(),
    quad = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const screen = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial())
  screen.frustumCulled = false
  post.add(screen)
  const display = new T.Vector2(),
    raw = new T.Vector2()
  const resolve = reconstruction(gl, cam, post, quad, screen)
  const color = new T.WebGLRenderTarget(2, 2, {
    depthTexture: new T.DepthTexture(2, 2, T.UnsignedIntType),
  })
  const lens = new T.ShaderMaterial({
    uniforms: {
      frame: { value: color.texture },
      zMap: { value: color.depthTexture },
      pixel: { value: new T.Vector2() },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `
 varying vec2 st;
 uniform sampler2D frame,zMap;
 uniform vec2 pixel;
 void main(){
   vec3 c=texture2D(frame,st).rgb;
   float z=texture2D(zMap,st).r;
   float mask=smoothstep(.968,.984,z);
   if(mask>.001){
     vec3 light=c*c;
     float w=1.;
     vec2 disc=vec2(1.,0.);
     for(int i=0;i<24;i++){
       disc=mat2(-.73737,.67549,-.67549,-.73737)*disc;
       vec2 pt=st+pixel*disc*sqrt(float(i)+.5)*mask;
       float k=smoothstep(.963,.975,texture2D(zMap,pt).r);
       vec3 b=texture2D(frame,pt).rgb;
       light+=b*b*k;
       w+=k;
     }
     c=mix(c,sqrt(light/w)*vec3(.873,.815,.766),mask);
   }
   float v=length((st-vec2(.66,.546))*vec2(1.35,1.));
   gl_FragColor=vec4(c*(1.-.31*smoothstep(.29,.79,v)),1.);
 }`,
  })
  let temporal = false,
    resolution = 2176,
    cut = 0,
    interactive = false,
    since = 0,
    total = 0,
    miss = 0
  function scale() {
    const a = cam.aspect,
      maxWidth = quality === 'ultra' ? 3360 : mobile ? 1392 : 2560
    const x = min(display.x, resolution, maxWidth, Math.round(Math.sqrt(maxWidth * maxWidth * 0.625 * a)))
    raw.set(x, Math.round(x / a))
    color.setSize(raw.x, raw.y)
  }
  function tune(ms) {
    if (!temporal || ms > 112 || ms < 3 || quality === 'ultra') return
    total += ms
    since++
    if (since < 40) return
    let avg = total / since
    since = total = 0
    const diff = avg > 19.2 ? -192 : avg < 17.4 ? 128 : 0
    if (avg > 18.9) miss++
    else miss = Math.max(0, miss - 1)
    if (quality === 'auto' && miss >= 3 && display.x > 4000) {
      // Keep the existing canvas so the compositor never needs to rebuild its swapchain mid-fight.
      miss = 0
      display.set(Math.round(w * 0.5), Math.round(h * 0.5))
      resolution = Math.min(2176, display.x)
      scale()
      return
    }
    const target = clamp(resolution + diff, mobile ? 800 : 1344, mobile ? 1392 : 2560)
    if (target !== resolution) {
      resolution = target
      scale()
    }
  }
  function get(kind, d) {
    const key = kind + d
    if (pool.has(key)) return pool.get(key)
    const geom = asset(kind, d)
    const flags =
      kind === 'far'
        ? { HUMAN: 1 }
        : person.has(kind)
          ? d <= 1
            ? { HUMAN: 1, PERSON: 1 }
            : { HUMAN: 1 }
          : kind === 'elephant'
            ? { ANIMAL: 1, BIG: 1 }
            : kind === 'horse'
              ? { ANIMAL: 1 }
              : {}
    if (kind.startsWith('hero')) flags.PLAYER = 1
    if (flags.PERSON && d === 0) flags.EXPRESSION = 1
    const type = Object.keys(flags).join(',')
    let mats = matrices.get(type)
    if (!mats) {
      mats = [material(vertex, frag, flags), material(vertex, frag, { ...flags, SHADOW: 1 })]
      matrices.set(type, mats)
    }
    const m = new T.Mesh(geom, mats[0])
    m.frustumCulled = false
    m.visible = false
    scene.add(m)
    let b = { m, mats, geom, k: kind, d, records: [], capacity: 0, shadows: 0 }
    pool.set(key, b)
    all.push(b)
    return b
  }
  function flush(b) {
    const n = b.records.length
    b.m.visible = n > 0
    if (!n) return
    if (n > b.capacity) {
      if (b.capacity) b.geom.dispose()
      b.capacity = Math.max(16, 2 ** Math.ceil(Math.log2(n)))
      b.attr = new T.InstancedInterleavedBuffer(new Float32Array(b.capacity * 12), 12, 1)
      b.attr.setUsage(T.DynamicDrawUsage)
      for (const [i, k] of ['home', 'pose', 'tint'].entries())
        b.geom.setAttribute(k, new T.InterleavedBufferAttribute(b.attr, 4, i * 4))
    }
    let i = 0
    for (let rec of b.records) {
      if (rec.mobile) moving.push([b, i, rec])
      b.attr.array.set(rec.data, 12 * i++)
    }
    b.attr.needsUpdate = true
    b.geom.instanceCount = n
  }
  function batch(t) {
    cam.updateMatrixWorld()
    cam.getWorldDirection(dir)
    const eye = cam.position
    if (!dirty && t - lastUpdate < 0.14 && origin.distanceToSquared(eye) < 1 && dir.dot(lastDir) > 0.994)
      return
    origin.copy(eye)
    lastDir.copy(dir)
    lastUpdate = t
    const limit = Math.cos(Math.atan(Math.tan((cam.fov * PI) / 360) * Math.hypot(cam.aspect, 1)) + 0.235)
    const lod = quality === 'fast' ? 0.71 : quality === 'photo' ? 1.27 : mobile ? 0.78 : 1
    moving.length = 0
    for (let b of all) b.records.length = b.shadows = 0
    const hi = eye.y > 35,
      far = hi ? 405 : world.act === 1 ? 211 : 349
    for (let e of world.entries) {
      if (e.hidden) continue
      let k = e.kind,
        dx = e.x - eye.x,
        dy = e.y - eye.y,
        dz = e.z - eye.z
      let dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (dist > far || (dist > 32 && dir.x * dx + dir.y * dy + dir.z * dz + 7 < limit * dist)) continue
      let dd = dist / lod,
        d = 0
      if (person.has(k)) {
        if (k.startsWith('hero')) d = 0
        else if (dd > 47) {
          k = 'far'
          d = 2
        } else if (dd > 19) {
          k = 'guard'
          d = 2
        } else if (dd > (e.mobile ? 4.2 : 5.74)) d = 1
      } else if (goods.has(k)) {
        if (dd > 39) continue
        d = dd > 4.8 ? 1 : 0
      } else if (k === 'tree') d = dd < 29 ? 0 : dd < 79 ? 1 : 2
      else if (k === 'tuft' || k === 'rock') {
        if (dd > 54) continue
        d = dd > 11 ? 1 : 0
      } else if (k === 'horse' || k === 'elephant') d = dd < 15 ? 0 : dd < 46 ? 1 : 2
      else if (k === 'standard') d = dd < 21 ? 0 : dd < 72 ? 1 : 2
      else if (k === 'wheel' || k === 'wagon' || k === 'ruin') d = dd < 11 ? 0 : dd < 36 ? 1 : 2
      else if (k === 'disc' || k === 'kit') {
        if (dd > 84) continue
        d = dd > 11 ? 1 : 0
      } else if (k === 'cover') {
        if (dd > 188) continue
        d = dd < 16 ? 0 : 1
      } else d = dd > 27 ? 1 : 0
      let b = get(k, d)
      if (dist < 36 && k !== 'tuft' && k !== 'rock' && k !== 'pyre') {
        let at = b.shadows++
        b.records.push(e)
        if (at !== b.records.length - 1) {
          b.records[b.records.length - 1] = b.records[at]
          b.records[at] = e
        }
      } else b.records.push(e)
    }
    for (let b of all) flush(b)
  }
  function change(act, veil = false) {
    world = field(act, veil)
    cut++
    uniforms.act.value = act
    uniforms.night.value = +(act === 1)
    uniforms.mourning.value = +(act === 2)
    uniforms.printMap.value?.dispose()
    uniforms.printMap.value = footprints(world.entries)
    dirty = true
  }
  function resize(q = quality) {
    miss = 0
    quality = q
    const a = innerWidth / innerHeight,
      limit = min(gl.capabilities.maxTextureSize, 8192)
    const large = !mobile && limit >= 7680 && (q === 'auto' || q === 'ultra') && interactive
    const cap =
      q === 'photo' || large ? 7680 : q === 'fast' ? 1920 : q === 'balanced' ? 3200 : mobile ? 1570 : 2560
    const px = q === 'photo' || large ? 33177600 : cap * cap * 0.625
    const desired =
      q === 'photo' || large
        ? cap
        : innerWidth * devicePixelRatio * (q === 'fast' ? (mobile ? 1.33 : 1) : 1.38)
    w = Math.floor(min(cap, limit, limit * a, Math.sqrt(px * a), desired))
    h = Math.floor(w / a)
    if (gl.domElement.width !== w || gl.domElement.height !== h) gl.setSize(w, h, false)
    w = gl.domElement.width
    h = gl.domElement.height
    display.set(w, h)
    cam.aspect = a
    cam.updateProjectionMatrix()
    dirty = true
    temporal = q !== 'photo' && q !== 'fast' && (!mobile || q === 'balanced')
    if (q === 'ultra') resolution = 3328
    else resolution = min(mobile ? 1272 : 2176, w)
    if (temporal) scale()
    else {
      raw.set(w, h)
      resolve.reset()
    }
    since = total = 0
  }
  function draw(t, age, portrait = false) {
    if (!world) return
    gl.info.reset()
    uniforms.time.value = t
    uniforms.age.value = age
    const pp = world.player?.previousPose
    uniforms.stridePose.value.set(pp?.stride ?? 0, pp?.gait ?? 0)
    if (pp) uniforms.previousPose.value.set(pp.mode, pp.progress, pp.weight)
    else uniforms.previousPose.value.set(0, 0, 0)
    let moon = ramp(3, 38, age)
    uniforms.moon.value = moon
    const sun = uniforms.sun.value
    sun
      .set(0.236, world.act === 1 ? -0.024 + 0.243 * moon : world.act === 0 ? 0.148 : 0.301, -0.972)
      .normalize()
    batch(t)
    for (const [b, i, e] of moving) {
      b.attr.array.set(e.data, 12 * i)
      b.attr.needsUpdate = true
    }
    if (!portrait) contact.update(t, cam.position, moving, dirty)
    if ((dirty || t - lastShadow > 0.12) && cam.position.y < 37) {
      lastShadow = t
      let p = cam.position.clone().addScaledVector(dir, 7.41)
      p.y = ground(p.x, p.z)
      let l = sun.clone()
      l.y = max(0.369, l.y)
      light.position.copy(p).addScaledVector(l, 73)
      light.lookAt(p)
      light.updateMatrixWorld()
      uniforms.lightMatrix.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse)
      sky.visible = soil.visible = sparks.mesh.visible = false
      for (let b of all) {
        b.m.material = b.mats[1]
        b.m.visible = b.shadows > 0
        b.geom.instanceCount = b.shadows
      }
      gl.setRenderTarget(rt)
      gl.render(scene, light)
      gl.setRenderTarget(null)
      sky.visible = soil.visible = true
      for (let b of all) {
        b.m.material = b.mats[0]
        b.m.visible = b.records.length > 0
        b.geom.instanceCount = b.records.length
      }
    }
    sparks.draw(world, cam.position, t, raw.y)
    dirty = false
    if (portrait) {
      color.setSize(w, h)
      gl.setRenderTarget(color)
      gl.render(scene, cam)
      gl.setRenderTarget(null)
      lens.uniforms.pixel.value.set((0.0021 * h) / w, 0.0021)
      screen.material = lens
      gl.render(post, quad)
      resolve.reset()
      return
    }
    if (temporal) {
      if (color.width !== raw.x || color.height !== raw.y) color.setSize(raw.x, raw.y)
      resolve.begin(color, display, raw, cut)
      gl.setRenderTarget(color)
      gl.render(scene, cam)
      resolve.resolve()
    } else gl.render(scene, cam)
  }
  let streaming = false
  const installed = []
  async function stream(q) {
    if (streaming || mobile || gl.capabilities.maxTextureSize < 8192 || q === 'fast' || q === 'balanced')
      return
    streaming = true
    try {
      for (const [k, n] of Object.entries({
        terrainMap: 'brown_mud_dry',
        linenMap: 'rough_linen',
        woodMap: 'wood',
        detailMap: 'earth-normal',
      })) {
        if (installed.includes(n)) continue
        if (q === 'auto' && installed.length >= 2 && quality !== 'ultra') break
        const map = await assetRequest('art/' + n + '-8k.jpg', (url) => loader.loadAsync(url))
        map.wrapS = map.wrapT = T.RepeatWrapping
        map.anisotropy = k === 'terrainMap' ? 4 : 2
        await new Promise((done) => requestAnimationFrame(done))
        const old = uniforms[k].value
        uniforms[k].value = map
        old.dispose()
        installed.push(n)
        await new Promise((done) => setTimeout(done, 630))
      }
    } catch (e) {
      console.warn('High resolution texture unavailable', e)
    } finally {
      streaming = false
    }
  }
  return {
    gl,
    cam,
    draw,
    resize,
    change,
    tune,
    scene,
    stream,
    installed,
    get samples() {
      return raw.toArray()
    },
    get reconstructionSize() {
      return display.toArray()
    },
    play(v, q) {
      const change = v !== interactive || q !== quality
      interactive = v
      if (change) resize(q)
      if (v) stream(q)
    },
    ready: Promise.all(loaded),
    get world() {
      return world
    },
    get quality() {
      return quality
    },
    get size() {
      return [w, h]
    },
    refresh() {
      dirty = true
    },
  }
}
