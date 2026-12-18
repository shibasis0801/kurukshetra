import { fullDetail, maximumSize } from './graphics.js'
import { fieldDraws } from './field-draws.js'
import { preparation } from './preparation.js'
import { ranks } from './ranks.js'
import rankKernel from './ranks.wasm'
import { passTimings } from './pass-timings.js'
import { stage } from './landscape.js'
import { streaks } from './streaks.js'
import { atmosphere } from './atmosphere.js'
import { finish } from './film.js'
import { hdrRGB } from './bloom.js'
import { contacts } from './contact.js'
import { surfaces } from './surfaces.js'
import * as T from 'three'
import { v, max, min, clamp, ramp, sin, cos, exp, PI, tau, ground, hypot, abs } from './base.js'
import { baked, goods } from './baked.js'
import { reconstruction } from './reconstruct.js'
import { embers } from './embers.js'
import { rigMap } from './rig.js'
import { human } from './people.js'
import { recumbent, mount, vehicle, stuff, standard } from './models.js'
import { field, units } from './field.js'
import { vertex, terrainVertex, motionFragment, frag, skyFrag, skyVertex } from './light.js'

function landscape(material, multi) {
  const n = 320,
    g = new T.PlaneGeometry(1, 1, n, n),
    p = g.attributes.position
  const edge = (i) => i * 155 + Math.sign(i) * Math.abs(i) ** 5 * 418
  for (let i = 0; i < p.count; i++) {
    const x = edge(2 * p.getX(i)),
      z = edge(-2 * p.getY(i))
    p.setXYZ(i, x, ground(x, z), z)
  }
  g.computeVertexNormals()
  if (!multi) return new T.Mesh(g, material)
  // Partition the original grid after computing normals. Shared edges stay
  // bit-identical and BatchedMesh only submits visible patches in one multi-draw.
  const tiles = 16,
    side = n / tiles,
    stride = side + 1
  const soil = new T.BatchedMesh(tiles * tiles, tiles * tiles * stride * stride, n * n * 6, material)
  soil.sortObjects = false
  const patch = new T.PlaneGeometry(1, 1, side, side)
  for (let iz = 0; iz < n; iz += side)
    for (let ix = 0; ix < n; ix += side) {
      for (const name of ['position', 'normal', 'uv']) {
        const dst = patch.attributes[name],
          src = g.attributes[name]
        for (let z = 0; z < stride; z++) {
          const first = ((iz + z) * (n + 1) + ix) * src.itemSize
          dst.array.set(
            src.array.subarray(first, first + stride * src.itemSize),
            z * stride * src.itemSize,
          )
        }
      }
      patch.computeBoundingSphere()
      patch.computeBoundingBox()
      soil.addInstance(soil.addGeometry(patch))
    }
  return soil
}
function groundTexture(dat) {
  const side = dat.length === 1 ? 1 : 2048
  const t = new T.DataTexture(dat, side, side, T.RedFormat)
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
const namedModels = { krishna: 'prince', gandhari: 'woman' }
const specialists = ['lancer', 'brute', 'archer']
const person = new Set([
  ...units,
  ...Object.keys(namedModels),
  ...specialists,
  'hero0',
  'hero1',
  'hero2',
  'hero3',
])
function asset(kind, d) {
  if (kind.startsWith('rest-')) return recumbent(kind === 'rest-elephant', d)
  if (namedModels[kind] && d > 0) return baked(namedModels[kind], d - 1)
  if (goods.has(kind)) return baked(kind, d)
  if (kind === 'far') return baked('guard', 2)
  if (specialists.includes(kind) && d > 0) return baked('guard', d - 1)
  if (person.has(kind) && d > 0) return baked(kind, d - 1)
  if (person.has(kind)) return human(kind, d)
  if (kind === 'horse' || kind === 'elephant') return mount(kind === 'elephant', d)
  if (kind === 'standard') return standard(d)
  if (['wagon', 'team', 'wheel', 'ruin'].includes(kind)) return vehicle(kind, d)
  return stuff(kind, d)
}
export function world(canvas) {
  const prepared = preparation()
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
  const meter =
    location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('passes')
      ? passTimings(context)
      : null
  gl.info.autoReset = false
  const scene = new T.Scene(),
    trails = new T.Scene(),
    cam = new T.PerspectiveCamera(54, 1, 0.056, 880),
    light = new T.OrthographicCamera(-22, 22, 22, -22, 1, 312)
  // Every mesh in these three scenes uses identity transforms. Their vertices
  // are positioned in world space by the per-instance and skeleton shaders.
  const casters = new T.Scene()
  scene.matrixWorldAutoUpdate = trails.matrixWorldAutoUpdate = casters.matrixWorldAutoUpdate = false
  const sparks = embers(scene),
    ribbons = streaks(scene)
  const limit = min(gl.capabilities.maxTextureSize, context.getParameter(context.MAX_RENDERBUFFER_SIZE), ...context.getParameter(context.MAX_VIEWPORT_DIMS))
  const mapSide = mobile ? 768 : 1536
  const depth = new T.DepthTexture(mapSide, mapSide, T.UnsignedIntType)
  const rt = new T.WebGLRenderTarget(mapSide, mapSide, { depthTexture: depth })
  const broad = new T.WebGLRenderTarget(2048, 2048, {
    depthTexture: new T.DepthTexture(2048, 2048, T.UnsignedIntType),
  })
  for (const map of [broad, rt]) {
    map.depthTexture.compareFunction = T.LessEqualCompare
    map.depthTexture.magFilter = map.depthTexture.minFilter = T.LinearFilter
    map.texture.generateMipmaps = false
  }
  const contact = contacts()
  const state = {
    hearths: Array.from({ length: 4 }, () => new T.Vector4()),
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
    broadMap: broad.depthTexture,
    broadMatrix: new T.Matrix4(),
    advance: 0,
    pressure: 0,
    respite: 0,
    printMap: null,
    rigPoses: rigMap(),
    previousPose: v(),
    stridePose: new T.Vector3(),
    lightPass: 0,
    priorVP: new T.Matrix4(),
    motionSize: new T.Vector2(),
  }
  const uniforms = Object.fromEntries(Object.entries(state).map(([k, value]) => [k, { value }]))
  let dirty = true
  const { ready: surfacesReady, installed, stats: surfaceStats } = surfaces(gl, uniforms)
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
  const soil = landscape(
    material(terrainVertex, frag, { SOIL: 1 }),
    gl.extensions.has('WEBGL_multi_draw'),
  )
  soil.renderOrder = 1
  scene.add(soil)
  let world,
    focus = null,
    quality = 'max',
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
  const resolve = reconstruction(gl, cam, post, quad, screen, state.priorVP)
  const film = finish(gl, post, quad, screen),
    lightField = atmosphere(gl, post, quad, screen, state)
  const fmt = hdrRGB(gl)
  const smooth = new T.WebGLRenderTarget(2, 2, {
    ...fmt,
    samples: Math.min(4, gl.capabilities.maxSamples),
    resolveDepthBuffer: false,
    resolveStencilBuffer: false,
  })
  const framed = new T.WebGLRenderTarget(2, 2, { ...fmt, depthBuffer: false })
  const velocity = new T.WebGLRenderTarget(2, 2, {
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  const color = new T.WebGLRenderTarget(2, 2, {
    ...fmt,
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
     if(any(isnan(c))||any(isinf(c)))c=vec3(0.);
     vec3 light=c;
     float w=1.;
     vec2 disc=vec2(1.,0.);
     for(int i=0;i<24;i++){
       disc=mat2(-.73737,.67549,-.67549,-.73737)*disc;
       vec2 pt=st+pixel*disc*sqrt(float(i)+.5)*mask;
       float k=smoothstep(.963,.975,texture2D(zMap,pt).r);
       vec3 b=texture2D(frame,pt).rgb;
       if(any(isnan(b))||any(isinf(b)))continue;
       light+=b*k;
       w+=k;
     }
     c=mix(c,(light/w)*vec3(.873,.815,.766),mask);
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
    total = 0
  function scale() {
    const a = cam.aspect,
      maxWidth = quality === 'ultra' ? 3360 : mobile ? 1392 : 2560
    const x = min(
      display.x,
      resolution,
      maxWidth,
      Math.round(Math.sqrt(maxWidth * maxWidth * 0.625 * a)),
    )
    raw.set(x, Math.round(x / a))
    color.setSize(raw.x, raw.y)
  }
  function tune(ms) {
    if (quality !== 'auto' || !temporal || ms > 112 || ms < 3) return
    total += ms
    since++
    if (since < 180) return
    let avg = total / since
    since = total = 0
    const diff = avg > 19.2 ? -192 : avg < 13.8 ? 128 : 0
    const target = clamp(resolution + diff, mobile ? 800 : 1344, mobile ? 1392 : min(w, 2176))
    if (target !== resolution) {
      resolution = target
      scale()
    }
  }
  const geometries = new Map(),
    templates = new Map(),
    cells = [],
    dynamic = [],
    actors = [],
    groups = new Map(),
    numbers = new Map()
  let indexed = null,
    entryCount = 0,
    reindex = true,
    settled = false,
    drawFrame = 0,
    prewarmed = 0
  const types = [
    ...specialists,
    ...Object.keys(namedModels),
    'guard',
    'carrier',
    'prince',
    'woman',
    'elder',
    'drummer',
    'hero0',
    'hero1',
    'hero2',
    'hero3',
    'far',
    'horse',
    'elephant',
    'rest-elephant',
    'rest-horse',
    'tree',
    'standard',
    'wagon',
    'team',
    'ruin',
    'wheel',
    'tuft',
    'rock',
    'disc',
    'kit',
    'cover',
    'awning',
    'pot',
    'crack',
    'pyre',
    ...goods,
  ]
  for (const kind of types) numbers.set(kind, numbers.size)
  const stride = 24
  function get(kind, d, close = false) {
    const key = numbers.get(kind) * 8 + d * 2 + (close ? 1 : 0)
    let template = templates.get(key)
    if (template) return template
    const id = key & ~1
    let model = geometries.get(id)
    if (!model) {
      model = asset(kind, d)
      geometries.set(id, model)
    }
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
              : kind === 'tree'
                ? { LEAVES: 1 }
                : kind === 'pyre'
                  ? { FLAMES: 1 }
                  : {}
    if (kind.startsWith('hero')) flags.PLAYER = 1
    if (flags.PERSON && d === 0) flags.EXPRESSION = 1
    if (close && flags.HUMAN && !flags.PLAYER) flags.NEAR_FADE = 1
    const closed =
      kind === 'rock' ||
      kind === 'pot' ||
      kind === 'disc' ||
      kind === 'wheel' ||
      goods.has(kind) ||
      kind === 'far'
    const type = Object.keys(flags).join(',') + Number(closed)
    let mats = matrices.get(type)
    if (!mats) {
      mats = [material(vertex, frag, flags), material(vertex, frag, { ...flags, SHADOW: 1 })]
      mats[1].colorWrite = false
      if (flags.PERSON || flags.ANIMAL)
        mats.push(material(vertex, motionFragment, { ...flags, MOTION: 1 }))
      if (closed) for (const m of mats) m.side = T.FrontSide
      matrices.set(type, mats)
    }
    let reach = 0
    if (!person.has(kind) && kind !== 'far') {
      if (!model.boundingSphere) model.computeBoundingSphere()
      const bounds = model.boundingSphere
      reach = bounds.center.length() + bounds.radius + (kind === 'tree' ? 2 : 1.25)
    }
    template = { key, k: kind, d, model, mats, reach }
    templates.set(key, template)
    return template
  }
  function attach(template, attr) {
    const geo = new T.InstancedBufferGeometry()
    geo.index = template.model.index
    Object.assign(geo.attributes, template.model.attributes)
    const attrs = ['home', 'pose', 'tint', 'oldHome', 'oldAction', 'blendPose']
    for (let j = 0; j < attr.stride / 4; j++)
      geo.setAttribute(attrs[j], new T.InterleavedBufferAttribute(attr, 4, j * 4))
    geo.instanceCount = 0
    return geo
  }
  function instance(template, cap, dyn = false, width = stride) {
    const attr = new T.InstancedInterleavedBuffer(new Float32Array(cap * width), width, 1)
    if (dyn) attr.setUsage(T.DynamicDrawUsage)
    const geom = attach(template, attr),
      m = new T.Mesh(geom, template.mats[0])
    m.frustumCulled = false
    m.visible = false
    scene.add(m)
    const b = {
      ...template,
      cap,
      attr,
      m,
      geom,
      n: 0,
      views: new Map([[template.key, geom]]),
      visible: false,
    }
    if (dyn && template.mats[2]) {
      b.ghost = new T.Mesh(geom, template.mats[2])
      b.ghost.visible = b.ghost.frustumCulled = false
      trails.add(b.ghost)
    }
    all.push(b)
    return b
  }
  function variant(b, template) {
    let g = b.views.get(template.key)
    if (!g) {
      g = attach(template, b.attr)
      b.views.set(template.key, g)
    }
    return g
  }
  function capacity(b, n) {
    if (n <= b.cap) return
    b.cap = 2 ** Math.ceil(Math.log2(n))
    const old = b.attr
    b.attr = new T.InstancedInterleavedBuffer(new Float32Array(b.cap * old.stride), old.stride, 1)
    b.attr.array.set(old.array)
    b.attr.setUsage(old.usage)
    for (const g of b.views.values()) {
      for (const a of Object.values(g.attributes))
        if (a.isInterleavedBufferAttribute && a.data === old) a.data = b.attr
      delete g._maxInstanceCount
    }
  }
  const combatMeshes = new Map()
  function combatMesh(model, dd, warming = false) {
    if (!warming && (!interactive || fullDetail(quality) || quality === 'ultra')) return model
    if (model.d > 1 || dd < (model.d === 1 ? 9.5 : 3.15)) return model
    const key = model.d === 0 ? model.k : (specialists.includes(model.k) ? 'guard' : model.k) + '-mid'
    const replacement = prepared.index(key)
    if (!replacement) return model
    let lighter = combatMeshes.get(model.key)
    if (!lighter) {
      // Preserve the original vertex streams, including facial expressions,
      // grip bones, tangents and garment detail. Only the index buffer differs.
      const g = model.model
      if (
        g.attributes.position.count !== replacement.vertices ||
        g.index.count !== replacement.original
      )
        return model
      const alt = new T.InstancedBufferGeometry()
      Object.assign(alt.attributes, g.attributes)
      alt.setIndex(new T.BufferAttribute(replacement.index, 1))
      lighter = { ...model, key: model.key + 4096, model: alt }
      combatMeshes.set(model.key, lighter)
    }
    return lighter
  }
  function level(k, dd, actor) {
    if (namedModels[k] && dd < 13) return get(k, 0, dd < 3.1)
    if (k.startsWith('hero')) return get(k, 0)
    if (specialists.includes(k) && dd < 15) return get(k, 0, dd < 3.1)
    if (person.has(k))
      return dd > 45
        ? get('far', 2)
        : dd > (actor ? 25 : 18)
          ? get('guard', 2)
          : get(k, dd > (actor ? 4.2 : 5.74) ? 1 : 0, dd < 3.1)
    if (goods.has(k)) return dd > 39 ? null : get(k, dd > 4.8 ? 1 : 0)
    if (k === 'tree') return get(k, dd < 29 ? 0 : dd < 79 ? 1 : 2)
    if (k === 'tuft' || k === 'rock') return dd > 54 ? null : get(k, dd > 11 ? 1 : 0)
    if (k === 'horse' || k === 'elephant' || k.startsWith('rest-'))
      return get(k, dd < 15 ? 0 : dd < 46 ? 1 : 2)
    if (k === 'standard') return get(k, dd < 21 ? 0 : dd < 72 ? 1 : 2)
    if (k === 'team' || k === 'wheel' || k === 'wagon' || k === 'ruin')
      return get(k, dd < 11 ? 0 : dd < 36 ? 1 : 2)
    if (k === 'disc' || k === 'kit') return dd > 84 ? null : get(k, dd > 27 ? 2 : dd > 11 ? 1 : 0)
    if (k === 'pot' || k === 'crack') return dd > 99 ? null : get(k, dd > 31 ? 2 : dd > 8 ? 1 : 0)
    if (k === 'awning') return get(k, dd > 49 ? 2 : dd > 18 ? 1 : 0)
    if (k === 'cover') return dd > 188 ? null : get(k, dd < 16 ? 0 : 1)
    return get(k, dd > 27 ? 1 : 0)
  }
  function actorBatch(t) {
    let b = groups.get(t.key)
    if (!b) {
      b = instance(t, t.k === 'far' || t.k === 'guard' ? 768 : t.k.startsWith('hero') ? 2 : 128, true)
      b.m.renderOrder = b.d - 2
      dynamic.push(b)
      groups.set(t.key, b)
    }
    return b
  }
  // Reuse the middle-distance skeleton with a 533-triangle silhouette for
  // animated shadow casters. The visible front ranks keep their full outfits.
  const proxy = { ...get('guard', 2), mats: get('guard', 1).mats }
  const hiddenCasters = instance(proxy, 384, true)
  dynamic.push(hiddenCasters)
  const props = fieldDraws((...args) => {
    const b = instance(...args)
    b.attr.setUsage(T.DynamicDrawUsage)
    return b
  }, capacity)
  const cellPool = new Map()
  const rankBatches = []
  let ranker,
    compact = false
  const nativeReady = (
    location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('cells')
      ? Promise.resolve(null)
      : ranks(rankKernel)
  )
    .then((native) => {
      ranker = native
    })
    .catch(() => {
      ranker = null
    })
  function showRanks(eye, far, lod) {
    const dirty = ranker.visible(frustum, eye, far, lod, world.advance || 0, world.pressure || 0)
    let first = 0
    for (let k = 0; k < ranker.lengths.length; k++) {
      const n = ranker.lengths[k]
      let b = rankBatches[k]
      if (!b && n) {
        const model =
          k === 9
            ? get('far', 2)
            : k === 8
              ? get('guard', 2)
              : get(k % 2 ? 'carrier' : 'guard', k >= 4 ? 1 : 0, k < 2)
        // Unrigged formations have no velocity or pose blend attributes.
        b = rankBatches[k] = instance(
          model,
          k === 9 ? 8192 : k === 8 ? 2048 : k >= 4 ? 256 : 32,
          false,
          k >= 8 ? 12 : stride,
        )
        b.attr.setUsage(T.DynamicDrawUsage)
        b.m.renderOrder = k < 8 ? 0 : k === 8 ? 2 : 3
      }
      if (!b) continue
      // The same attribute buffers are shared by photo mode and play.
      if (n && (k === 2 || k === 3 || k === 6 || k === 7)) {
        const base = get(k % 2 ? 'carrier' : 'guard', k >= 4 ? 1 : 0)
        const selected = combatMesh(base, k >= 4 ? 12 : 3.6)
        b.m.geometry = b.geom = variant(b, selected)
      }
      b.n = b.geom.instanceCount = n
      b.visible = b.m.visible = n > 0
      if (n && dirty & (1 << k)) {
        capacity(b, n)
        const width = b.attr.stride
        b.attr.array.set(ranker.packed.subarray(first * stride, first * stride + n * width))
        b.attr.clearUpdateRanges()
        b.attr.addUpdateRange(0, n * width)
        b.attr.needsUpdate = true
      }
      first += n
    }
  }
  function index() {
    actors.length = 0
    props.reset()
    compact = ranker?.index(world.entries) || false
    if (!compact) for (const b of rankBatches) if (b) b.visible = b.m.visible = false
    for (const c of cells) {
      c.b.m.visible = c.b.visible = false
      c.b.n = 0
      c.reset = true
      c.entries.length = 0
    }
    cells.length = 0
    for (const e of world.entries) {
      if (e.mobile) {
        actors.push(e)
        continue
      }
      if (e.hidden) continue
      const k = e.model || e.kind
      const size =
        k === 'guard' || k === 'carrier' || k === 'tuft' || k === 'rock' || k === 'cover' ? 32 : 64
      const key =
        numbers.get(k) * 65536 + (Math.floor(e.x / size) + 128) * 256 + Math.floor(e.z / size) + 128
      let c = cellPool.get(key)
      if (!c) {
        const b = instance(get(k, 0), 16)
        c = { b, k, reset: true, entries: [], bounds: new T.Box3() }
        cellPool.set(key, c)
      }
      const b = c.b
      if (c.reset) {
        c.reset = false
        cells.push(c)
        c.left = c.right = e.x
        c.near = c.far = e.z
      }
      if (!person.has(k)) c.entries.push(e)
      c.left = min(c.left, e.x)
      c.right = max(c.right, e.x)
      c.near = min(c.near, e.z)
      c.far = max(c.far, e.z)
      capacity(b, b.n + 1)
      const a = b.attr.array,
        j = stride * b.n++
      a.set(e.data, j)
      a.set(e.data.slice(0, 4), j + 12)
    }
    for (const c of cells) {
      c.x = (c.left + c.right) * 0.5
      c.z = (c.near + c.far) * 0.5
      c.y = ground(c.x, c.z)
      c.radius = Math.hypot(c.right - c.left, c.far - c.near) * 0.5 + 3
      const margin = c.k === 'tree' ? 11 : c.k === 'horse' || c.k === 'elephant' ? 6 : 4
      const reach = person.has(c.k) ? 15 : margin
      c.bounds.min.set(c.left - reach, -4, c.near - margin)
      c.bounds.max.set(c.right + reach, c.k === 'tree' ? 26 : 15, c.far + margin)
      c.b.attr.needsUpdate = true
    }
    entryCount = world.entries.length
    indexed = world
    reindex = false
    settled = world.settled
    broadDirty = true
  }
  const pairPool = []
  const frustum = new T.Frustum(),
    clip = new T.Matrix4(),
    bodyBounds = new T.Sphere(v(), 2.7)
  function batch(t) {
    drawFrame++
    cam.updateMatrixWorld()
    cam.getWorldDirection(dir)
    if (
      indexed !== world ||
      reindex ||
      world.settled !== settled ||
      entryCount !== world.entries.length
    )
      index()
    const eye = cam.position,
      hi = eye.y > 35,
      far = hi ? 405 : world.act === 1 ? 211 : 349
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    const lod = quality === 'fast' ? 0.68 : fullDetail(quality) ? 1.42 : mobile ? 0.75 : 1
    moving.length = 0
    props.begin()
    for (const c of cells) {
      const { b, k, radius: r } = c
      if (compact && (k === 'guard' || k === 'carrier')) {
        b.visible = b.m.visible = false
        continue
      }
      const x = c.x - eye.x,
        y = c.y - eye.y,
        z = c.z - eye.z,
        d = Math.sqrt(x * x + y * y + z * z)
      b.visible = b.m.visible = false
      if (d > far + r || !frustum.intersectsBox(c.bounds)) continue
      const dd = Math.max(d - r * 0.19, d * 0.7) / lod
      const model = level(k, dd, false)
      if (!model) continue
      const order = dd < 18 ? 0 : dd < 46 ? 2 : 3
      if (c.entries.length) {
        props.add(c, model, order, frustum.planes)
        continue
      }
      b.m.geometry = b.geom = variant(b, model)
      b.m.renderOrder = order
      b.m.material = model.mats[0]
      b.geom.instanceCount = b.n
      b.visible = b.m.visible = true
    }
    props.finish()
    if (compact) showRanks(eye, far, lod)
    for (const b of dynamic) b.n = 0
    for (const e of actors) {
      if (e.hidden) continue
      const x = e.x - eye.x,
        y = e.y - eye.y,
        z = e.z - eye.z,
        d = Math.sqrt(x * x + y * y + z * z)
      if (d > far) continue
      // Keep shadow casters just outside the view, but never submit an invisible
      // face or high-resolution outfit to either the color or velocity pass.
      bodyBounds.center.set(e.x, e.y + 0.96, e.z)
      const inFrame = frustum.intersectsSphere(bodyBounds)
      if (!inFrame && d > 28) continue
      const b = inFrame ? actorBatch(combatMesh(level(e.kind, d / lod, true), d)) : hiddenCasters
      capacity(b, b.n + 1)
      const i = b.n++,
        j = i * stride,
        a = b.attr.array
      a.set(e.data, j)
      const previous = e.drawn || (e.drawn = new Float32Array(8))
      if (e.lastFrame !== drawFrame - 1) {
        for (let h = 0; h < 4; h++) previous[h] = e.data[h]
        previous[4] = e.data[7]
        previous[5] = e.data[11]
        previous[6] = e.data[6]
      }
      a.set(previous, j + 12)
      if (previous[4] !== e.data[7]) {
        e.outMode = previous[4]
        e.outProgress = previous[5]
        e.switched = t
      }
      if (e.switched != null && d < 25 && t - e.switched < 0.139) {
        a[j + 20] = e.outMode
        a[j + 21] = e.outProgress
        a[j + 22] = 1 - ramp(0, 0.139, t - e.switched)
      } else a[j + 22] = 0
      for (let h = 0; h < 4; h++) previous[h] = e.data[h]
      previous[4] = e.data[7]
      previous[5] = e.data[11]
      previous[6] = e.data[6]
      e.lastFrame = drawFrame
      const index = moving.length
      const pair = pairPool[index] || (pairPool[index] = [null, 0, null])
      pair[0] = b
      pair[1] = i
      pair[2] = e
      moving.push(pair)
    }
    for (const b of dynamic) {
      b.visible = b.m.visible = b.n > 0 && b !== hiddenCasters
      if (b.ghost) b.ghost.visible = b.visible
      if (!b.n) continue
      b.geom.instanceCount = b.n
      b.attr.clearUpdateRanges()
      b.attr.addUpdateRange(0, b.n * stride)
      b.attr.needsUpdate = true
    }
  }
  async function warm() {
    await Promise.all([surfacesReady, nativeReady])
    await prepared.ready()
    const scratch = new T.Scene()
    const attr = new T.InstancedInterleavedBuffer(new Float32Array(stride), stride, 1)
    const seen = new Set()
    for (const k of types) {
      for (const dist of [1, 3.6, 8, 22, 29, 38, 61, 98]) {
        const model = level(k, dist, false)
        if (!model) continue
        if (person.has(k)) {
          actorBatch(model)
          if (dist === 3.6 || dist === 8 || dist === 22) {
            const lighter = combatMesh(model, Math.max(dist, model.d === 1 ? 12 : 0), true)
            if (lighter !== model) {
              const b = actorBatch(lighter)
              b.geom.instanceCount = 1
              const mesh = new T.Mesh(b.geom, lighter.mats[0])
              mesh.frustumCulled = false
              scratch.add(mesh)
            }
          }
        }
        for (const m of model.mats)
          if (!seen.has(m)) {
            seen.add(m)
            const geo = attach(model, attr)
            geo.instanceCount = 1
            const mesh = new T.Mesh(geo, m)
            mesh.frustumCulled = false
            scratch.add(mesh)
          }
      }
    }
    scratch.add(soil)
    for (const m of [sky, sparks.mesh, ribbons.mesh, screen])
      scratch.add(new T.Mesh(m.geometry, m.material))
    for (const target of [rt, broad]) gl.initRenderTarget(target)
    await gl.compileAsync(scratch, cam)
    state.motionSize.set(2, 2)
    const warmTarget = new T.WebGLRenderTarget(4, 4)
    for (const target of [warmTarget, color, smooth]) {
      gl.setRenderTarget(target)
      await gl.compileAsync(scratch, cam)
      gl.render(scratch, cam)
      gl.setRenderTarget(null)
    }
    scene.add(soil)
    warmTarget.dispose()
    // Portrait and temporal passes have their own programs. Exercise both before
    // enabling the title controls, even on a non-temporal initial preset.
    screen.material = lens
    gl.setRenderTarget(framed)
    gl.render(post, quad)
    if (fmt.type !== T.UnsignedByteType) {
      const probe = new T.Vector2(2, 2)
      gl.initRenderTarget(velocity)
      resolve.begin(color, probe, probe, cut, velocity)
      resolve.resolve()
      gl.setRenderTarget(null)
      resolve.reset()
    }
    film(color.texture, 2, 2, 0, 0.31, lightField.draw(cam, color, 0))
    // compileAsync links programs. First-use reflection still asks the driver for a
    // compile log, which can synchronously drain an entire queued frame on Metal.
    for (const program of gl.info.programs) {
      program.getUniforms()
      program.getAttributes()
    }
    prewarmed = gl.info.programs.length
  }
  let broadDirty = true
  const center = v(),
    direction = v(),
    right = v(),
    up = v(),
    lastCenter = v(1000, 0, 0),
    zenith = v(0, 1, 0)
  const buckets = []
  function shadows(wide, sun) {
    const radius = wide ? 98 : 22,
      target = wide ? broad : rt
    const pitch = (2 * radius) / target.width
    center.copy(cam.position).addScaledVector(dir, wide ? 13 : 5)
    // The cached centre lies on the ground even when the eye is high above
    // the armies. Compare like coordinates, or tactical view redraws every frame.
    center.y = ground(center.x, center.z)
    if (wide && !broadDirty && center.distanceToSquared(lastCenter) < 36 ** 2) return
    if (wide) {
      lastCenter.copy(center)
      broadDirty = false
    }
    direction.copy(sun)
    if (world.act === 1 && direction.y < 0.12) direction.set(-0.28, 0.28, 0.92).normalize()
    right.crossVectors(zenith, direction).normalize()
    up.crossVectors(direction, right)
    for (const axis of [right, up]) {
      const t = center.dot(axis)
      center.addScaledVector(axis, Math.round(t / pitch) * pitch - t)
    }
    light.left = light.bottom = -radius
    light.right = light.top = radius
    light.position.copy(center).addScaledVector(direction, 152)
    light.updateProjectionMatrix()
    light.lookAt(center)
    light.updateMatrixWorld()
    uniforms[wide ? 'broadMatrix' : 'lightMatrix'].value.multiplyMatrices(
      light.projectionMatrix,
      light.matrixWorldInverse,
    )
    buckets.length = 0
    for (const c of cells) {
      const k = c.k
      if (k === 'rock' || k === 'tuft' || k === 'pyre' || goods.has(k)) continue
      const d = (c.x - center.x) ** 2 + (c.z - center.z) ** 2
      if (d > (radius + c.radius + 10) ** 2) continue
      if (!wide && (!person.has(k) || d > 31 ** 2)) continue
      if (wide && person.has(k) && d < 24 * 24) continue
      const model = person.has(k) ? get('guard', 2) : level(k, 49, false)
      if (!model) continue
      shadowBucket(c.b, model)
    }
    if (!wide)
      for (const b of dynamic) {
        if (!b.n || (b.d > 1 && b !== hiddenCasters)) continue
        shadowBucket(
          b,
          fullDetail(quality) && b !== hiddenCasters
            ? b
            : b.d === 0 ? combatMesh(get('guard', 1), b.k.startsWith('hero') ? 0 : 12) : proxy,
        )
      }
    gl.setRenderTarget(target)
    gl.render(casters, light)
    gl.setRenderTarget(null)
    for (const mesh of buckets) mesh.visible = false
  }
  function shadowBucket(b, model) {
    const g = variant(b, model)
    g.instanceCount = b.n
    if (!b.shadow) {
      b.shadow = new T.Mesh(g, model.mats[1])
      b.shadow.frustumCulled = false
      casters.add(b.shadow)
    }
    b.shadow.geometry = g
    b.shadow.material = model.mats[1]
    b.shadow.visible = true
    buckets.push(b.shadow)
  }

  function change(act, veil = false) {
    world = field(act, veil)
    cut++
    uniforms.act.value = act
    uniforms.night.value = +(act === 1)
    uniforms.mourning.value = +(act === 2)
    prepared.change(world, veil, (pixels) => {
      const data = pixels || new Uint8Array([255])
      if (uniforms.printMap.value?.image.data === data) return
      uniforms.printMap.value?.dispose()
      uniforms.printMap.value = groundTexture(data)
    })
    dirty = true
  }
  function resize(q = quality) {
    quality = q
    stage.measure()
    const a = stage.width / stage.height
    const nearSide = min(limit, fullDetail(q) ? 3072 : mapSide)
    const farSide = min(limit, fullDetail(q) ? 4096 : 2048)
    if (rt.width !== nearSide || broad.width !== farSide) {
      rt.setSize(nearSide, nearSide)
      broad.setSize(farSide, farSide)
      broadDirty = true
    }
    const cap = q === 'photo' ? 1920 : q === 'fast' ? 1920 : q === 'balanced' ? 2560 : 3840
    const px = q === 'photo' ? 2073600 : q === 'fast' ? 2073600 : mobile ? 2500000 : 8294400
    const desired = q === 'photo' ? 1920 : stage.width * devicePixelRatio
    w = q === 'photo' ? 2112 : Math.round(min(cap, limit, limit * a, Math.sqrt(px * a), desired))
    h = q === 'photo' ? 1272 : Math.round(w / a)
    if (q === 'max') {
      // Check the actual allocation. A browser can clamp the drawing buffer
      // even when MAX_TEXTURE_SIZE admits the requested dimensions.
      for (const width of [7680, 6144, 5120, 3840, 2560, 1920]) {
        ;[w, h] = maximumSize(a, limit, width)
        if (gl.domElement.width !== w || gl.domElement.height !== h) gl.setSize(w, h, false)
        if (context.drawingBufferWidth === w && context.drawingBufferHeight === h) break
        if (width === 1920) throw Error('Could not allocate a fixed drawing buffer.')
      }
    } else if (gl.domElement.width !== w || gl.domElement.height !== h) gl.setSize(w, h, false)
    display.set(w, h)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
    dirty = true
    temporal =
      fmt.type !== T.UnsignedByteType && !fullDetail(q) && q !== 'fast' && (!mobile || q === 'balanced')
    if (!temporal && !fullDetail(q)) lightField.release()
    if (fullDetail(q)) smooth.setSize(2, 2)
    if (q === 'ultra') resolution = min(3328, w)
    else resolution = min(mobile ? 1272 : 2176, w)
    if (temporal) {
      scale()
      smooth.setSize(2, 2)
    } else {
      raw.set(w, h)
      resolve.reset()
      velocity.setSize(2, 2)
    }
    since = total = 0
  }
  const displayFootprint = () => quality === 'max' ? w / (stage.width * devicePixelRatio) : 1
  const nearest = new Float32Array(4)
  function draw(t, age, portrait = false) {
    if (!world) return
    gl.info.reset()
    uniforms.time.value = t
    uniforms.age.value = age
    if (world.act) {
      nearest.fill(1521)
      const lights = state.hearths
      for (const l of lights) l.w = 0
      for (const e of world.fires) {
        const d = (cam.position.x - e.x) ** 2 + (cam.position.z - e.z) ** 2
        if (d >= nearest[3]) continue
        let j = 3
        for (; j > 0 && nearest[j - 1] > d; j--) {
          nearest[j] = nearest[j - 1]
          lights[j].copy(lights[j - 1])
        }
        nearest[j] = d
        lights[j].set(e.x, e.y + 0.86, e.z, (1 - ramp(17, 39, Math.sqrt(d))) * e.scale)
      }
    }
    const pp = world.player?.previousPose
    uniforms.stridePose.value.set(pp?.stride ?? 0, pp?.gait ?? 0, pp?.clip ?? 28)
    if (pp) uniforms.previousPose.value.set(pp.mode, pp.progress, pp.weight)
    else uniforms.previousPose.value.set(0, 0, 0)
    let moon = world.moon ?? 0
    uniforms.respite.value = world.rest || 0
    uniforms.moon.value = moon
    const sun = uniforms.sun.value
    sun
      .set(0.236, world.act === 1 ? -0.024 + 0.243 * moon : world.act === 0 ? 0.148 : 0.084, -0.972)
      .normalize()
    uniforms.advance.value = world.advance || 0
    uniforms.pressure.value = world.pressure || 0
    batch(t)
    meter?.boundary('batch')
    if (!portrait) contact.update(t, cam.position, moving, dirty, world.player)
    meter?.boundary('feet', 'shadows')
    shadows(true, sun)
    if (cam.position.y < 37) shadows(false, sun)
    meter?.boundary('shadows')
    sparks.draw(world, cam.position, t, raw.y, contact.prints)
    ribbons.draw(world, cam.position)
    dirty = false
    if (portrait) {
      color.setSize(w, h)
      gl.setRenderTarget(color)
      gl.render(scene, cam)
      gl.setRenderTarget(null)
      lens.uniforms.pixel.value.set((0.0021 * h) / w, 0.0021)
      framed.setSize(w, h)
      gl.setRenderTarget(framed)
      screen.material = lens
      gl.render(post, quad)
      film(framed.texture, w, h, world.act, 0.31, null, displayFootprint())
      resolve.reset()
      return
    }
    if (framed.width > 2) framed.setSize(2, 2)
    meter?.boundary('effects', temporal ? 'motion' : 'scene')
    if (temporal) {
      if (color.width !== raw.x || color.height !== raw.y) color.setSize(raw.x, raw.y)
      velocity.setSize(Math.ceil(raw.x * 0.5), Math.ceil(raw.y * 0.5))
      state.motionSize.set(velocity.width, velocity.height)
      resolve.begin(color, display, raw, cut, velocity)
      gl.setRenderTarget(velocity)
      gl.setClearColor(0, 0)
      gl.render(trails, cam)
      meter?.boundary('motion', 'scene')
      gl.setClearColor(0, 1)
      gl.setRenderTarget(color)
      gl.render(scene, cam)
      meter?.boundary('scene', 'light')
      const light = lightField.draw(cam, color, world.act)
      meter?.boundary('light', 'resolve')
      const resolved = resolve.resolve()
      meter?.boundary('resolve', 'film')
      film(resolved, display.x, display.y, world.act, 0.48, light)
    } else {
      // The native raster uses the photograph's HDR + depth path. No
      // temporal history, jitter, lower-resolution scene or 8K MSAA resolve.
      const target = fullDetail(quality) ? color : smooth
      if (target === smooth && color.width > 2) color.setSize(2, 2)
      target.setSize(w, h)
      gl.setRenderTarget(target)
      gl.render(scene, cam)
      meter?.boundary('scene', 'film')
      film(
        target.texture,
        w,
        h,
        world.act,
        quality === 'max' ? 0.33 : 0.25,
        target === color ? lightField.draw(cam, color, world.act) : null,
        displayFootprint(),
      )
    }
    meter?.boundary('film')
  }
  function photograph(t, age) {
    const dest = document.createElement('canvas')
    dest.width = 7680
    dest.height = 4320
    const ctx = dest.getContext('2d', { alpha: false })
    const prior = quality
    try {
      resize('photo')
      for (let y = 0; y < 4320; y += 1080)
        for (let x = 0; x < 7680; x += 1920) {
          cam.setViewOffset(7680, 4320, x - 96, y - 96, 2112, 1272)
          draw(t, age)
          ctx.drawImage(canvas, 96, 96, 1920, 1080, x, y, 1920, 1080)
        }
    } finally {
      cam.clearViewOffset()
      resize(prior)
    }
    return dest
  }
  return {
    gl,
    meter,
    cam,
    draw,
    resize,
    change,
    tune,
    scene,
    photograph,
    stats() {
      // Account for resident game textures and render attachments including
      // both multisample storage and its resolve. Driver allocations, geometry
      // buffers and browser compositing sit outside this estimate.
      const sizes = surfaceStats()
      const cost = {}
      for (const b of all) {
        if (!b.visible) continue
        const n = (b.geom.index || b.geom.attributes.position).count / 3
        cost[b.k] = (cost[b.k] || 0) + b.n * n
      }
      const rgbBytes = fmt.type === T.HalfFloatType ? 8 : 4
      const pixels = raw.x * raw.y
      const persistent =
        film.bytes +
        lightField.bytes +
        (rt.width ** 2 + broad.width ** 2) * 8 +
        state.soleMap.image.data.byteLength +
        state.rigPoses.image.data.byteLength +
        ((uniforms.printMap.value?.image.data.byteLength || 0) * 4) / 3
      const targets = temporal
        ? display.x * display.y * 16 + pixels * (rgbBytes + 4) + velocity.width * velocity.height * 12
        : pixels * (fullDetail(quality) ? 1 : smooth.samples + 1) * (rgbBytes + 4)
      const bloom = ((temporal ? display.x * display.y : pixels) * rgbBytes) / 6
      return {
        ...sizes,
        cost,
        ambientPass: temporal || fullDetail(quality),
        shadowSides: [rt.width, broad.width],
        estimatedTextureMiB: +(sizes.materialMiB + (persistent + targets + bloom) / 1048576).toFixed(2),
        preparation: prepared.info(),
        terrainMultiDraw: !!soil.isBatchedMesh,
        ranks: compact ? { ...ranker.report } : null,
        cells: cells.length,
        scenery: { ...props.report },
        shaders: gl.info.programs.length,
        prewarmed,
        hdr:
          fmt.type === T.UnsignedInt101111Type
            ? 'R11G11B10F'
            : fmt.type === T.HalfFloatType
              ? 'RGBA16F'
              : 'RGBA8',
        msaa: temporal || fullDetail(quality) ? 0 : smooth.samples,
        motion: temporal ? state.motionSize.toArray() : null,
        geometries: geometries.size,
        actors: actors.length,
      }
    },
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
    },
    ready: warm(),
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
      reindex = dirty = true
    },
  }
}
