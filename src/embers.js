import * as T from 'three'
import { sin, cos, rng, rgb, ground } from './base.js'

// One reusable draw for embers, airborne dust and the champion's light trails.
export function embers(scene) {
  const capacity = 4500
  const geo = new T.BufferGeometry()
  const vertices = new T.InterleavedBuffer(new Float32Array(capacity * 8), 8)
  vertices.setUsage(T.DynamicDrawUsage)
  for (const [key, size, off] of [
    ['position', 3, 0],
    ['light', 3, 3],
    ['radius', 1, 6],
    ['strength', 1, 7],
  ]) {
    geo.setAttribute(key, new T.InterleavedBufferAttribute(vertices, size, off))
  }
  const uniforms = { height: { value: 1000 } }
  const mesh = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true,
      blending: T.NormalBlending,
      vertexShader: `attribute vec3 light;
   attribute float radius,strength;
   uniform float height;
   varying vec4 color;
   void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(height*radius/max(.5,-p.z),1.2,312.);
    color=vec4(light,strength*smoothstep(.18,.91,-p.z));
   }`,
      fragmentShader: `varying vec4 color;
    float grain(vec2 x){
      vec3 p=fract(x.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
    }
    float billow(vec2 x){
      vec2 p=floor(x),a=fract(x);a=a*a*(3.-2.*a);
      return mix(mix(grain(p),grain(p+vec2(1.,0.)),a.x),mix(grain(p+vec2(0.,1.)),grain(p+1.),a.x),a.y);
    }
   void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float w=max(0.,1.-dot(q,q));
    if(color.a<0.){
      float plume=.56*billow(q*3.71)+.44*billow(q*8.63);
      float a=-color.a*w*w*(.41+1.34*plume);
      gl_FragColor=vec4(color.rgb*a*(.62+.73*plume),a);
    }else gl_FragColor=vec4(color.rgb*w*w*color.a,0.);
   }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 50
  scene.add(mesh)
  let fires = [],
    last = null,
    offset = 0
  const rand = rng(83)
  const drift = Array.from({ length: 415 }, () => [
    rand() * 54 - 27,
    rand() ** 2 * 4.9,
    rand() * 52 - 26,
    rand(),
  ])
  function add(x, y, z, r, g, b, size, a) {
    if (offset >= vertices.array.length) return
    const zbuf = vertices.array
    zbuf[offset++] = x
    zbuf[offset++] = y
    zbuf[offset++] = z
    zbuf[offset++] = r
    zbuf[offset++] = g
    zbuf[offset++] = b
    zbuf[offset++] = size
    zbuf[offset++] = a
  }
  function draw(world, eye, time, height, prints) {
    if (last !== world) {
      fires = world.fires
      last = world
    }
    offset = 0
    uniforms.height.value = height
    // One draw with the existing dust. Negative strengths use the soft,
    // premultiplied billow shader, so kicked earth occludes instead of glowing.
    const night = world.act === 1
    const red = night ? 0.14 : 0.51,
      green = night ? 0.126 : 0.316,
      blue = night ? 0.118 : 0.164
    for (const p of prints) {
      const age = time - p.at
      if (age < 0 || age > 0.56) continue
      const amount = p.force * (1 - age / 0.56)
      for (let j = 0; j < 3; j++) {
        const drift = age * (0.31 + 0.21 * j) * p.force,
          spread = age * (j - 1) * 0.44
        add(
          p.x - p.dx * drift + p.dz * spread + age * 0.26,
          p.y + 0.065 + age * (0.21 + 0.18 * j),
          p.z - p.dz * drift - p.dx * spread,
          red,
          green,
          blue,
          0.11 + age * 0.76,
          -amount * 0.24,
        )
      }
    }
    for (const ring of world.arcs || []) {
      const age = ring.age / 0.82
      for (let j = 0; j < 40; j++) {
        const a = j * 2.39996,
          seed = 0.5 + 0.5 * sin(j * 57.87)
        const d = 0.19 + (1 - Math.exp(-age * 4.2)) * (1.31 + 2.5 * seed)
        const x = ring.x + cos(a) * d,
          z = ring.z + sin(a) * d
        const lift = (0.15 + 0.5 * seed) * sin(Math.PI * age)
        add(
          x,
          ground(x, z) + 0.08 + lift,
          z,
          red,
          green,
          blue,
          0.31 + 0.86 * age + 0.25 * seed,
          -0.55 * (1 - age) ** 2,
        )
      }
    }
    for (const fx of world.effects || []) {
      const [r, g, b] = rgb(fx.color),
        a = Math.min(1, fx.life * 6),
        s = fx.size || 0.046
      add(fx.x, fx.y, fx.z, r, g, b, s, a * 1.7)
      add(fx.x, fx.y, fx.z, r, g, b, s * 5, a * 0.225)
    }
    for (const { x, y, z, scale, seed } of fires) {
      const dist = (eye.x - x) ** 2 + (eye.z - z) ** 2
      if (dist > 19000) continue
      const l = 1 + 0.112 * sin(time * 13 + z) + 0.075 * sin(time * 24 + x)
      add(x, y + 0.71, z, 1, 0.319, 0.043, 4.5 * l, world.act === 1 ? 0.335 : 0.15)
      add(x, y + 0.61, z, 1, 0.372, 0.077, 2.1 * l, 0.63)
      const count = dist > 5400 ? 5 : dist > 1200 ? 8 : 14
      for (let i = 0; i < count; i++) {
        const f = (time * 0.119 + seed + i / count) % 1
        const tint = world.act === 1 ? 0.038 : 0.112
        const alpha = Math.sin(Math.PI * f) ** 0.68
        add(
          x + f * f * 5.3 + sin(seed * 31 + f * 14) * f,
          y + 0.48 + f * 8.7 * scale,
          z + f * (1.36 + cos(seed * 37 + f * 6)),
          tint + 0.147 * (1 - f) ** 7,
          tint * 0.9 + 0.053 * (1 - f) ** 6,
          tint * 0.92,
          scale * (0.96 + 5.78 * f),
          -alpha * (0.097 + 1.01 / count),
        )
      }
      if (dist > 3600) continue
      for (let i = 0; i < 43; i++) {
        const p = i * 32.73 + x,
          h = (0.401 * time + i * 0.757) % 1
        add(
          x + 0.4 * sin(p) + h * h * 1.56 + 0.23 * sin(time * 4 + p) * h,
          y + 0.6 + h * 2.86,
          z + 0.42 * cos(p) + 0.12 * sin(p * 4 + h * 3),
          1,
          0.39 + 0.21 * cos(p),
          0.085,
          0.011 + 0.034 * (1 - h),
          1.9 * (1 - h),
        )
      }
    }
    // Dust follows the advancing ranks and settles while the torches are out.
    if (world.advance > 0.2 && world.act !== 2 && !world.settled) {
      const drift = world.advance
      const shift = 8.45 * (1 - Math.exp(-0.156 * drift))
      const alpha = (1 - (world.rest || 0)) * Math.min(1, drift / 2)
      for (const div of world.divisions) {
        const side = div.side ? 1 : -1
        for (let j = 0; j < 7; j++) {
          const f = (j * 0.846 + drift * 0.136) % 1
          const x = div.x + side * (j * 1.74 - shift) + f * f * 3.65
          const z = div.z - 9 + j * 3.4
          if ((x - eye.x) ** 2 + (z - eye.z) ** 2 > 190 ** 2) continue
          const day = world.act === 0
          add(
            x,
            0.81 + f * 3.1,
            z,
            day ? 0.56 : 0.115,
            day ? 0.346 : 0.14,
            day ? 0.16 : 0.168,
            5 + f * 8,
            -0.181 * alpha * sin(Math.PI * f),
          )
        }
      }
    }
    if (eye.y < 12) {
      const alpha = world.act === 1 ? 0.076 : 0.135
      for (const [u, y, v, p] of drift) {
        let x = ((u + time * 0.661 - eye.x + 540) % 54) - 27 + eye.x,
          z = ((v - eye.z + 520) % 52) - 26 + eye.z
        add(
          x,
          world.act === 2 ? (y - time * 0.349 + 5000) % 5 : y + 0.81 + 0.25 * sin(p * 55 + time),
          z,
          1,
          0.798,
          0.56,
          0.015 + 0.043 * p,
          (world.act === 2 ? 0.247 : alpha) * (1 + sin(p * 120 + time * 1.4)),
        )
      }
    }
    geo.setDrawRange(0, offset / 8)
    vertices.clearUpdateRanges()
    if (offset) {
      vertices.addUpdateRange(0, offset)
      vertices.needsUpdate = true
    }
    mesh.visible = offset > 0
  }
  return { mesh, draw }
}
