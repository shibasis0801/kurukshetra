import { assetRequest } from './load.js'
import { clamp, cos, sin } from './base.js'

const source = {
  conch: 570665,
  end: 570666,
  horses: 547967,
  cart: 437078,
  night: 459675,
  fire: 813328,
  neigh: 385947,
  hoof: 400703,
}
const themes = ['morning', 'moon', 'ashes']
for (const n of [...themes, ...themes.map((k) => k + '-pulse'), 'host', 'foley']) source[n] = n
const calls = {
  Bhishma: [0.704, 0.68, 0.55],
  Panchajanya: [1.025, -0.65, 0.63],
  Devadatta: [1.14, -0.32, 0.53],
  Paundra: [0.785, 0.21, 0.66],
  Anantavijaya: [0.92, 0.44, 0.54],
}
const heroCalls = ['Devadatta', 'Paundra', 'Anantavijaya', 'Panchajanya']
export function sound() {
  let ctx,
    tap,
    master,
    analyser,
    limiter,
    volume = 0.78,
    paused = false,
    phase = -1,
    generation = 0,
    decoded = 0,
    spatial = 0
  let prev = -5,
    nextFire = 0,
    nextBreath = 0,
    nextAnimal = 0,
    nearby = [],
    lastWorld,
    position,
    filter,
    echo,
    started = 0,
    scoreAt = -1,
    musicSource,
    lastLoose = -1
  const playing = new Set(),
    cache = {},
    bus = {},
    sequence = []
  function gain(level, dest) {
    const g = ctx.createGain()
    g.gain.value = level
    g.connect(dest)
    return g
  }
  function start() {
    if (ctx) {
      ctx.resume().catch(() => {})
      return
    }
    ctx = new AudioContext({ latencyHint: 'interactive' })
    analyser = ctx.createAnalyser()
    analyser.fftSize = 512
    analyser.connect(ctx.destination)
    limiter = ctx.createDynamicsCompressor()
    for (const [k, v] of Object.entries({
      threshold: -8,
      knee: 5,
      ratio: 17,
      attack: 0.002,
      release: 0.13,
    }))
      limiter[k].value = v
    limiter.connect(analyser)
    master = gain(volume, limiter)
    filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 19300
    filter.connect(master)
    for (const name of ['music', 'pulse', 'crowd', 'field', 'action', 'voice', 'ui'])
      bus[name] = gain(name === 'pulse' ? 0 : 1, filter)
    // Sparse early reflections. No continuous room tail over the open field.
    const impulse = ctx.createBuffer(2, Math.round(ctx.sampleRate * 1.38), ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const x = impulse.getChannelData(ch)
      for (let i = Math.floor(ctx.sampleRate * 0.061); i < x.length; i++)
        if (Math.random() < 0.075) x[i] = (Math.random() - 0.5) * Math.exp((-i / ctx.sampleRate) * 4.8)
    }
    echo = ctx.createConvolver()
    echo.buffer = impulse
    echo.connect(gain(0.151, master))
    bus.voice.connect(echo)
    bus.action.connect(echo)
    for (const [id, v] of Object.entries(source)) {
      const url = 'audio/' + v + (typeof v === 'number' ? '.mp3' : '.webm')
      cache[id] = assetRequest(url, async (path) => {
        const res = await fetch(path)
        if (!res.ok) throw Error('Missing audio ' + id)
        return ctx.decodeAudioData(await res.arrayBuffer())
      })
        .then((x) => {
          decoded++
          return x
        })
        .catch((e) => {
          console.warn(e.message)
          return null
        })
    }
    ctx.resume().catch(() => {})
  }
  function target(name, level, speed = 0.25) {
    if (!ctx) return
    bus[name].gain.setTargetAtTime(level, ctx.currentTime, speed)
  }
  async function play(id, level, group = 'action', options = {}) {
    if (!ctx) return
    const token = generation,
      b = await cache[id]
    // Keep eight voices for the phase loops while cold streams decode.
    if (!b || generation !== token || playing.size >= (options.loop ? 52 : 44)) return
    const { pan = 0, point, loop = false, rate = 1, delay = 0, slot = -1, length = 1.85, at } = options
    const src = ctx.createBufferSource()
    src.buffer = b
    src.loop = loop
    src.playbackRate.value = rate
    const g = gain(level, bus[group])
    let channel
    if (point && position && Math.hypot(point.x - position.x, point.z - position.z) < 25) {
      channel = ctx.createPanner()
      channel.panningModel = 'HRTF'
      channel.refDistance = 4.5
      channel.maxDistance = 25
      channel.rolloffFactor = 0.82
      channel.positionX.value = point.x
      channel.positionY.value = (point.y || 0) + 0.86
      channel.positionZ.value = point.z
      spatial++
    } else {
      channel = ctx.createStereoPanner()
      channel.pan.value = pan
    }
    src.connect(channel)
    channel.connect(g)
    playing.add(src)
    if (group === 'music' && loop) musicSource = src
    src.onended = () => {
      src.disconnect()
      channel.disconnect()
      g.disconnect()
      playing.delete(src)
    }
    const when = at ?? ctx.currentTime + delay
    if (slot < 0 && options.length) src.start(when, 0, options.length)
    else if (slot < 0) src.start(when)
    else src.start(when, slot * 2, Math.min(1.95, length))
  }
  function signal(name, delay = 0, gain = 1) {
    const [rate, pan, level] = calls[name]
    sequence.push(name)
    play('conch', gain * level, 'voice', { pan, rate, delay })
    play('end', gain * level * 0.91, 'voice', { pan, rate, delay: delay + 1.78 / rate })
  }
  function fx(slot, level, rate = 1, point, group = 'action', delay = 0) {
    play('foley', level, group, { slot, rate: rate * (0.952 + Math.random() * 0.093), point, delay })
  }
  function stage(a) {
    if (!ctx) return
    generation++
    for (const voice of playing) voice.stop()
    playing.clear()
    phase = a
    sequence.length = 0
    started = ctx.currentTime
    prev = -1
    spatial = nextFire = nextBreath = 0
    nextAnimal = 0
    scoreAt = -1
    musicSource = null
    for (const key of ['music', 'crowd', 'pulse']) bus[key].gain.cancelScheduledValues(started)
    bus.music.gain.value = 0.65
    bus.crowd.gain.value = 0
    bus.pulse.gain.value = 0
    if (a === -1) return
    if (a === 3) {
      play('night', 0.154, 'field', { loop: true, rate: 0.59, pan: 0.41 })
      play('fire', 0.095, 'field', { loop: true, rate: 0.73, pan: -0.59 })
      return
    }
    const token = generation,
      key = themes[a]
    Promise.all([cache[key], cache[key + '-pulse']]).then(() => {
      if (token !== generation) return
      scoreAt = ctx.currentTime + 0.066
      play(key, 0.386, 'music', { loop: true, at: scoreAt })
      play(key + '-pulse', 0.377, 'pulse', { loop: true, at: scoreAt })
    })
    play('host', 0.22, 'crowd', { loop: true, rate: 0.91 })
    if (a === 0) {
      play('horses', 0.197, 'field', { loop: true, rate: 0.81, pan: -0.63 })
      play('cart', 0.162, 'field', { loop: true, rate: 0.93, pan: 0.49 })
      play('hoof', 0.141, 'field', { loop: true, rate: 1.07, pan: -0.38 })
      play('neigh', 0.235, 'field', { rate: 0.98, pan: 0.73, delay: 4.6 })
      const token = generation
      Promise.all([cache.conch, cache.end]).then(() => {
        if (generation !== token) return
        const times = [0, 1.59, 2.42, 3.08, 3.71]
        Object.keys(calls).forEach((name, i) => signal(name, times[i], i === 0 ? 0.91 : 0.67))
      })
    } else {
      play('night', a === 1 ? 0.347 : 0.189, 'field', {
        loop: true,
        rate: a === 1 ? 0.89 : 0.674,
        pan: 0.49,
      })
      play('fire', a === 1 ? 0.135 : 0.102, 'field', { loop: true, rate: 0.869, pan: -0.445 })
    }
  }
  function effect(k, p, role = 0) {
    if (!ctx || paused) return
    if (k === 'wind') fx(6, 0.274, 0.87, p)
    if (k === 'draw') fx(6, 0.31, 1.03)
    if (k === 'loose' && ctx.currentTime - lastLoose > 0.06) {
      lastLoose = ctx.currentTime
      fx(5, 0.81, 1.04, p)
      fx(0, 0.23, 1.51, p)
    }
    if (k === 'step') fx(9, 0.33, 0.95)
    if (k === 'swing' || k === 'heavy' || k === 'dodge')
      fx(0, k === 'heavy' ? 0.5 : 0.347, k === 'heavy' ? 0.671 : k === 'dodge' ? 0.84 : 1.12)
    if (k === 'hurt' || k === 'hit') {
      fx(4, 0.69, k === 'hurt' ? 0.74 : 1)
      fx(role === 1 ? 2 : 1, 0.39, role === 1 ? 0.73 : 1)
    }
    if (k === 'strike') fx(role === 1 ? 4 : 11, 0.398, role === 3 ? 1.3 : 1)
    if (k === 'block' || k === 'parry') {
      fx(2, 0.71, 0.93)
      if (k === 'parry') {
        fx(3, 0.65, 1.146)
        fx(11, 0.39, 1.38, null, 'action', 0.063)
      }
    }
    if (k === 'unanswered') signal(heroCalls[role], 0.11, 0.93)
    if (k === 'fieldDrum') fx(10, 0.398, 0.843, p, 'field')
    if (k === 'drum') fx(10, 0.436, 0.92, null, 'ui')
    if (k === 'power') {
      fx(10, 0.741, 0.78)
      fx(0, 0.414, 0.77)
      fx(3, 0.251, 1.33)
    }
    if (k === 'saved' || k === 'carry') fx(6, 0.31, 0.8)
    if (k === 'rally' || k === 'moon') signal(k === 'moon' ? 'Anantavijaya' : heroCalls[role], 0, 0.89)
  }
  function update(game, cam, yaw, sky) {
    if (!ctx || paused || ctx.currentTime - prev < 0.053) return
    const now = (prev = ctx.currentTime)
    position = cam.position
    const l = ctx.listener
    for (const [axis, pos] of [
      ['X', position.x],
      ['Y', position.y],
      ['Z', position.z],
    ])
      l['position' + axis].setTargetAtTime(pos, now, 0.036)
    l.forwardX.setTargetAtTime(-sin(yaw), now, 0.038)
    l.forwardZ.setTargetAtTime(-cos(yaw), now, 0.038)
    filter.frequency.setTargetAtTime(sky ? 1270 : 19000, now, 0.223)
    if (phase < 0 || phase === 3) return
    const truce = game.phase() === 'truce',
      targetActor = game.nextEnemy()
    const threat = targetActor
      ? clamp(1 - Math.hypot(game.hero.x - targetActor.x, game.hero.z - targetActor.z) / 19)
      : 0
    const opening = phase === 0 && now - started < 4.28
    target('crowd', opening || truce ? 0.02 : 0.39 + threat * 0.51, 0.6)
    target('music', opening ? 0.06 : truce ? 0.14 : 0.64 + threat * 0.17)
    target('pulse', truce || opening ? 0 : threat * (0.32 + 0.005 * game.morale), 0.32)
    if (sky) return
    if (phase > 0 && now > nextFire) {
      let nearest,
        dist = 25
      for (const e of game.world.fires) {
        const d = Math.hypot(e.x - position.x, e.z - position.z)
        if (d < dist) {
          dist = d
          nearest = e
        }
      }
      if (nearest) play('fire', 0.34, 'field', { point: nearest, length: 2.16, rate: 0.898 })
      nextFire = now + (nearest ? 2.36 : 0.65)
    }
    if (phase === 1 && now > nextBreath) {
      const e = game.reach()
      if (e && Math.hypot(e.x - position.x, e.z - position.z) < 25)
        fx(7, truce ? 0.44 : 0.24, 0.89, e, 'voice')
      nextBreath = now + 2.4 + Math.random() * 0.7
    }
    if (now > nextAnimal && !truce && !opening) {
      if (lastWorld !== game.world) {
        lastWorld = game.world
        nearby = lastWorld.entries.filter((e) => e.kind === 'elephant' && e.model === 'elephant')
      }
      const e = nearby.find((e) => Math.hypot(e.x - position.x, e.z - position.z) < 25)
      if (e) fx(8, 0.377, 0.84, e, 'field')
      nextAnimal = now + 9.4 + Math.random() * 6
    }
  }
  const wave = new Uint8Array(512)
  return {
    start,
    stage,
    effect,
    update,
    tap() {
      if (!tap) {
        tap = ctx.createMediaStreamDestination()
        analyser.connect(tap)
      }
      return tap.stream
    },
    report() {
      if (!analyser) return null
      analyser.getByteTimeDomainData(wave)
      return {
        state: ctx.state,
        decoded,
        expected: Object.keys(source).length,
        peak: Math.max(...wave) - Math.min(...wave),
        calls: sequence.slice(),
        spatial,
        voices: playing.size,
        score: playing.has(musicSource) && scoreAt > 0 && ctx.currentTime > scoreAt,
        reduction: limiter.reduction,
      }
    },
    level(v) {
      volume = v
      if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.04)
    },
    pause(on) {
      paused = on
      if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => {})
    },
  }
}
