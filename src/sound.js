import { assetRequest } from './load.js'
// All recordings are distributed with the game. No requests are made to third parties.
const clips = {
  conch: 570665,
  end: 570666,
  horses: 547967,
  cart: 437078,
  night: 459675,
  fire: 813328,
  neigh: 385947,
  hoof: 400703,
}
export function sound() {
  let ctx,
    master,
    volume = 0.78,
    phase = -1,
    paused = false,
    cache = {},
    playing = [],
    generation = 0,
    noise,
    analyser,
    tap,
    decoded = 0
  async function start() {
    if (ctx) {
      await ctx.resume()
      return
    }
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = volume
    analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    master.connect(analyser)
    analyser.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    let prev = 0
    const raw = noise.getChannelData(0)
    for (let i = 0; i < raw.length; i++) raw[i] = prev = 0.735 * prev + 0.238 * (Math.random() * 2 - 1)
    for (const [k, n] of Object.entries(clips)) {
      cache[k] = assetRequest('audio/' + n + '.mp3', async (url) => {
        const res = await fetch(url)
        if (!res.ok) throw Error(String(res.status))
        return res.arrayBuffer()
      })
        .then((b) => ctx.decodeAudioData(b))
        .then((b) => {
          decoded++
          return b
        })
        .catch(() => null)
    }
    await ctx.resume()
  }
  function gain(v, pan) {
    const g = ctx.createGain(),
      p = ctx.createStereoPanner()
    g.gain.value = v
    p.pan.value = pan
    g.connect(p)
    p.connect(master)
    return g
  }
  async function play(id, level, loop = false, speed = 1, pan = 0, delay = 0) {
    if (!ctx) return
    const revision = generation,
      buffer = await cache[id]
    if (!buffer || revision !== generation) return
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = loop
    source.playbackRate.value = speed
    source.connect(gain(level, pan))
    playing.push(source)
    source.onended = () => {
      const i = playing.indexOf(source)
      if (i >= 0) playing.splice(i, 1)
    }
    source.start(ctx.currentTime + delay)
  }
  function impulse(freq, level, duration, noisy = false, pan = 0) {
    if (!ctx || paused) return
    const g = gain(level, pan),
      at = ctx.currentTime
    if (noisy) {
      const b = ctx.createBufferSource(),
        l = ctx.createBiquadFilter()
      b.buffer = noise
      l.type = 'lowpass'
      l.frequency.value = freq
      b.connect(l)
      l.connect(g)
      b.start(at)
      b.stop(at + duration)
    } else {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, at)
      osc.frequency.exponentialRampToValueAtTime(freq * 0.317, at + duration)
      osc.connect(g)
      osc.start()
      osc.stop(at + duration)
    }
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  }
  function stage(a) {
    if (!ctx) return
    generation++
    for (let p of playing) {
      try {
        p.stop()
      } catch {}
    }
    playing = []
    phase = a
    if (a === 0) {
      play('horses', 0.183, true, 0.79, -0.67)
      play('cart', 0.205, true, 0.95, 0.48)
      play('hoof', 0.17, true, 1.06, -0.38)
      play('neigh', 0.162, false, 0.96, 0.764, 3.1)
      play('conch', 0.56, false, 1, -0.45)
      play('end', 0.54, false, 1, -0.44, 1.764)
      play('conch', 0.319, false, 0.839, 0.615, 2.14)
      play('end', 0.321, false, 0.833, 0.62, 4.21)
    } else if (a === 1) {
      play('night', 0.45, true, 0.91)
      play('fire', 0.491, true, 0.92, -0.411)
      play('horses', 0.112, true, 0.66, 0.43)
    } else if (a === 2 || a === 3) {
      play('fire', 0.28, true, 0.68, -0.46)
      play('night', 0.112, true, 0.519, 0.76)
    }
  }
  function effect(k) {
    if (k === 'swing' || k === 'dodge') impulse(k === 'swing' ? 1150 : 831, 0.224, 0.222, true)
    if (k === 'strike') impulse(88, 0.218, 0.125)
    if (k === 'hurt' || k === 'hit' || k === 'block') {
      impulse(k === 'block' ? 366 : 159, 0.46, 0.187)
      impulse(2182, 0.59, 0.187, true)
    }
    if (k === 'parry') {
      impulse(941, 0.199, 0.42)
      impulse(1786, 0.126, 0.25)
    }
    if (k === 'power') {
      impulse(144, 0.55, 0.721)
      impulse(2816, 0.46, 0.581, true)
      impulse(509, 0.124, 0.67, false, 0.46)
    }
    if (k === 'step') impulse(792, 0.161, 0.184, true)
    if (k === 'rally' || k === 'moon') {
      play('conch', 0.48, false, 0.943)
      play('end', 0.44, false, 0.942, 0, 1.93)
    }
    if (k === 'saved' || k === 'carry') {
      impulse(488, 0.091, 0.602)
      impulse(733, 0.067, 0.833)
    }
    if (k === 'drum') {
      impulse(124, 0.246, 0.52, false, 0.433)
      impulse(1946, 0.114, 0.19, true, -0.519)
    }
  }
  return {
    start,
    stage,
    effect,
    tap() {
      if (!tap) {
        tap = ctx.createMediaStreamDestination()
        master.connect(tap)
      }
      return tap.stream
    },
    report() {
      if (!analyser) return null
      let wave = new Uint8Array(256)
      analyser.getByteTimeDomainData(wave)
      return { state: ctx.state, decoded, peak: Math.max(...wave) - Math.min(...wave) }
    },
    level(v) {
      volume = v
      if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.04)
    },
    pause(on) {
      paused = on
      if (ctx) {
        if (on) ctx.suspend().catch(() => {})
        else ctx.resume().catch(() => {})
      }
    },
  }
}
