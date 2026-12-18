import { stage, requestLandscape } from './landscape.js'
import { initialQuality } from './graphics.js'
import { world } from './view.js'
import { v, clamp, ground, cos, sin, PI, ramp, mix, hypot, atan2, abs, max, min, rgb } from './base.js'
import { chapters, eras, flags } from './field.js'
import { input, bindings, keyName } from './input.js'
import { screenAwake } from './play-session.js'
import { sound } from './sound.js'
import { battle, roster, campaigns } from './battle.js'
import { pages } from './pages.js'
const $ = (id) => document.getElementById(id),
  canvas = $('world'),
  saveKey = 'kurukshetra.road.v2'
const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
const write = (key, v) => {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {}
}
function text(id, s) {
  let node = $(id)
  if (node.textContent !== s) node.textContent = s
}
const angle = (a, b) => Math.atan2(sin(b - a), cos(b - a))
const touch = matchMedia('(pointer:coarse)').matches
const dis = (p, q) => hypot(p.x - q.x, p.z - q.z)
async function start() {
  stage.measure()
  const app = world(canvas),
    cam = app.cam,
    sfx = sound()
  const settings = read(saveKey + '.config')
  const cfg = {
    volume: 0.83,
    sensitivity: 1,
    rawMouse: true,
    keepAwake: touch,
    subtitles: true,
    narrate: false,
    veil: false,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    meter: false,
    ...settings,
    quality: initialQuality(settings, touch),
  }
  cfg.keys = { ...bindings, ...cfg.keys }
  sfx.level(cfg.volume)
  let saved = read(saveKey),
    record = { role: saved?.role || 0, saved: [], done: [false, false, false] }
  let state = 'title',
    prior = 'title',
    scene = 0,
    run = null,
    preview = null,
    meter = 0,
    ready = false,
    time = 0,
    age = 0,
    yaw = 0,
    pitch = 0.19,
    zoom = 4.42,
    sky = false,
    eye = v(),
    cursor = null,
    focusIndex = 0,
    hide = false,
    hint = '',
    hintTime = 0,
    caption = '',
    captionTime = 0,
    was = '',
    previous = 0,
    frames = 0,
    loadMs = 0,
    lastSave = 0,
    stamp = 0,
    shot = false,
    activeTab = 'pause',
    sceneStart = 0
  const stats = document.createElement('div')
  stats.id = 'meter'
  stats.style =
    'position:fixed;bottom:2px;right:4px;background:#130d0b99;color:#fff0ce;padding:4px;font:11px monospace;pointer-events:none'
  document.body.append(stats)
  const awake = screenAwake(navigator.wakeLock)
  const playing = () => state === 'play'
  function persist() {
    if (!run || run.hero.hp <= 0) return
    saved = { ...record, ...run.serialize(), yaw, pitch, zoom }
    write(saveKey, saved)
    $('continue').hidden = false
  }
  function show(k) {
    if (k !== 'pick' && cam.view?.enabled) {
      cam.clearViewOffset()
      cam.fov = 54
      cam.updateProjectionMatrix()
    }
    state = k
    awake(playing() && !document.hidden && cfg.keepAwake)
    for (let id of ['title', 'pick', 'hud', 'panel']) $(id).hidden = id !== (k === 'play' ? 'hud' : k)
    if (k !== 'play') {
      if (voicing) window.speechSynthesis?.cancel()
      io.stop()
      sky = false
    }
    if (k === 'panel') {
      sfx.pause(true)
      $('panel').scrollTop = 0
    } else if (k === 'play') {
      sfx.pause(false)
      canvas.focus({ preventScroll: true })
      io.lock()
    } else sfx.pause(false)
  }
  function message(s, t = 1.7) {
    hint = s
    hintTime = time + t
  }
  function say(s, t = 4.6) {
    caption = s
    captionTime = time + t
  }
  let voicing = false
  function sanjaya(line, seconds = 6.1) {
    say('Sanjaya  ·  ' + line, seconds)
    const speech = window.speechSynthesis
    if (!cfg.narrate || !speech || !cfg.volume) return
    const voices = speech.getVoices().filter((v) => v.localService && /^en[-_]/.test(v.lang))
    const voice = voices.find((v) => v.lang === 'en-IN') || voices[0]
    if (!voice) return
    if (voicing) speech.cancel()
    const sentence = new SpeechSynthesisUtterance(line)
    sentence.voice = voice
    sentence.rate = 0.91
    sentence.volume = Math.min(cfg.volume, 1)
    sentence.onend = sentence.onerror = () => {
      voicing = false
    }
    voicing = true
    speech.speak(sentence)
  }
  function emit(k, p) {
    sfx.effect(k, p, record.role)
    if (k === 'hit' || k === 'hurt' || k === 'parry') io.rumble(k !== 'hit')
    if (k === 'hurt') damageYaw = run.hurtYaw
    if (k === 'witness') say(p, 5.1)
    if (k === 'unanswered') {
      persist()
      say('', 0)
      silence = time + 4.45
    }
    if (k === 'rally') message('The line rallies')
    if (k === 'power') message(p)
    if (k === 'parry') message('Perfect guard', 0.82)
    if (k === 'saved') {
      message(p + ' is safe')
      persist()
    }
    if (k === 'carry') message('Carrying ' + p)
    if (k === 'hint') message(p)
    if (k === 'clear') {
      record.results ??= {}
      record.results[p] = { repelled: run.won, swept: run.swept, parries: run.parries }
      sfx.stage(3)
      persist()
      if (p === 2) sanjaya('O King, the road is open. The mothers are coming to look for their sons.')
      else say('The road holds. You can stay or travel onward.', 5.9)
    }
  }
  function change(i) {
    scene = i
    age = 0
    app.change(scene, cfg.veil)
    cursor = null
    document
      .querySelectorAll('[data-scene]')
      .forEach((b) => b.classList.toggle('active', +b.dataset.scene === scene))
  }
  function title() {
    persist()
    run = null
    preview = null
    show('title')
    sfx.stage(-1)
    change(0)
    app.play(false, cfg.quality)
  }
  function pick(i) {
    record.role = i
    const p = roster[i]
    document.documentElement.style.setProperty('--accent', p.accent)
    $('portrait').innerHTML = `${p.name}<small>${p.style}</small>`
    document
      .querySelectorAll('[data-role]')
      .forEach((b) => b.classList.toggle('on', i === +b.dataset.role))
    if (preview) {
      const j = app.world.entries.indexOf(preview)
      if (j >= 0) app.world.entries.splice(j, 1)
    }
    const x = -0.53,
      z = 7.819
    preview = {
      kind: 'hero' + i,
      x,
      z,
      y: ground(x, z),
      yaw: PI,
      scale: p.body,
      mobile: true,
      color: p.color,
      data: [x, ground(x, z), z, PI, p.body, 0.27, 0, 4, ...rgb(p.color), 0],
    }
    // Keep the portrait plane clear of soldiers placed for the opening shot.
    for (const e of app.world.entries)
      if (Math.abs(x - e.x) < 2.6 && Math.abs(z - e.z) < 2.9) e.hidden = true
    app.world.entries.push(preview)
    app.refresh()
  }
  function choose() {
    sfx.start()
    sfx.stage(-1)
    sfx.effect('moon')
    record = { role: saved?.role || 0, saved: [], done: [false, false, false] }
    run = null
    show('pick')
    pick(record.role)
  }
  function play(i, restore = null) {
    sceneStart = performance.now()
    sfx.start()
    change(i)
    run = battle(app.world, record, emit, restore)
    app.refresh()
    was = ''
    age = run.age
    hintTime = 0
    sky = false
    hide = false
    cursor = null
    yaw = restore?.yaw ?? -0.31
    pitch = restore?.pitch ?? 0.186
    follow = zoom = restore?.zoom ?? 4.14
    arm = 1
    nearCount = 0
    document.documentElement.style.setProperty('--accent', run.stats.accent)
    show('play')
    if (!restore || !restore.finished) sfx.stage(i)
    else sfx.stage(3)
    app.play(true, cfg.quality)
    silence = 0
    $('hud').classList.toggle('aftermath', run.finished && scene === 2)
    say(run.finished ? 'The road holds.' : run.c.line, 5.1)
    if (!restore && scene === 0)
      sanjaya('O King, Bhishma sounds his conch. Across the field, the sons of Pandu answer.', 5.2)
    if (!restore && scene === 2)
      sanjaya('O King, the last of the wounded are still on the road. The camp is burning.', 5.7)
    text('champion', run.stats.name)
    text('a1', keyName(cfg.keys.power))
    text('a2', keyName(cfg.keys.call))
    text('era', eras[scene] + '  ·  Pandava')
    text('task', run.finished ? (i === 2 ? 'The field of mourning' : 'The crossing holds') : run.c.name)

    lastSave = time
    persist()
  }
  function resume() {
    if (prior === 'play') {
      if (run.hero.hp <= 0) {
        play(scene)
        return
      }
      show('play')
    } else show(prior)
  }
  function pause() {
    if (state === 'panel') {
      resume()
      return
    }
    if (state === 'pick') {
      title()
      return
    }
    if (!playing()) return
    persist()
    panel('pause')
  }
  function panel(tab) {
    if (state !== 'panel') {
      prior = state
      show('panel')
    }
    activeTab = tab
    const dead = run?.hero.hp <= 0
    $('content').innerHTML = pages(tab, app, run, cfg, record, dead)
    text('resume', dead ? 'Try again' : prior === 'play' ? 'Resume' : 'Back')
    $('restart').hidden = prior !== 'play' || dead
    $('exit').hidden = prior === 'title'
    document
      .querySelectorAll('[data-page]')
      .forEach((b) => b.classList.toggle('on', b.dataset.page === tab))
    document.querySelectorAll('[data-bind]').forEach(
      (b) =>
        (b.onclick = () => {
          b.textContent = 'Press a key'
          io.remap(b.dataset.bind)
        }),
    )
    for (let id of [
      'quality',
      'volume',
      'sensitivity',
      'rawMouse',
      'keepAwake',
      'reduced',
      'subtitles',
      'narrate',
      'veil',
      'meter',
    ]) {
      let node = $(id)
      if (!node) continue
      node.oninput = () => {
        cfg[id] =
          node.type === 'checkbox'
            ? node.checked
            : node.type === 'range'
              ? Number(node.value)
              : node.value
        if (id === 'quality') cfg.qualityChosen = true
        write(saveKey + '.config', cfg)
        if (id === 'quality') {
          app.play(prior === 'play', cfg.quality)
          panel('settings')
        }
        if (id === 'volume') sfx.level(cfg.volume)
      }
    }
  }
  function accept() {
    if (state === 'panel') {
      resume()
      return
    }
    if (state === 'title') {
      if (ready) choose()
      return
    }
    if (state === 'pick') {
      play(scene)
      return
    }
    if (run.finished) {
      if (run.transition > 0) return
      if (scene === 2) {
        panel('roll')
        return
      }
      play(scene + 1)
    }
  }
  function photo() {
    if (shot) return
    shot = true
    try {
      const picture = app.photograph(time, run.age)
      const { width: w, height: h } = picture
      picture.toBlob(
        (file) => {
          if (!file) {
            message('Photo unavailable')
            return
          }
          const link = document.createElement('a')
          link.href = URL.createObjectURL(file)
          link.download = `Kurukshetra-${scene + 1}-${w}x${h}.jpg`
          link.click()
          setTimeout(() => URL.revokeObjectURL(link.href), 8000)
          message('Saved ' + w + ' × ' + h)
        },
        'image/jpeg',
        0.96,
      )
    } finally {
      shot = false
    }
  }
  function sight() {
    sky = !sky
    cursor = null
    if (sky) {
      eye.set(run.hero.x, 82, run.hero.z)
      message('Sanjaya’s sight  ·  ' + keyName(cfg.keys.focus) + ' finds a standard')
    } else {
      pitch = 0.17
      message('Back on the field')
    }
  }
  function action(k) {
    if (!playing()) return
    if (k === 'sight') {
      sight()
      return
    }
    if (k === 'focus') {
      if (!sky) sight()
      cursor = app.world.marks.find((m) => m.id === 18 + focusIndex)
      focusIndex = (focusIndex + 1) % 18
      if (cursor) {
        eye.x = cursor.x
        eye.z = cursor.z
        message(cursor.name)
      }
      return
    }
    if (k === 'hide') {
      hide = !hide
      $('hud').hidden = hide
      return
    }
    if (k === 'photo') {
      photo()
      return
    }
    if (!sky) run.action(k, yaw)
  }
  const io = input(canvas, cfg, {
    playing,
    pause,
    action,
    accept,
    finished: () => run?.finished,
    chooseRole(dir) {
      if (state === 'pick') {
        pick((record.role + dir + roster.length) % roster.length)
        $('begin').focus({ preventScroll: true })
        return true
      }
    },
    change: (i) => play(i),
    context() {
      const e = run?.reach()
      return run?.carried || (e && dis(run.hero, e) < 2.55) ? 'help' : 'lock'
    },
    mapping() {
      write(saveKey + '.config', cfg)
      panel('controls')
    },
    look(dx, dy) {
      yaw -= dx
      pitch = clamp(pitch + dy, -0.723, 1.046)
    },
    zoom(d) {
      if (sky) eye.y = clamp(eye.y + d * 7, 7, 155)
      else zoom = clamp(zoom + d, 1.41, 7.82)
    },
  })
  $('roster').innerHTML = roster
    .map(
      (p, i) =>
        `<button data-role="${i}"><strong>${p.name}</strong><span>${p.style}</span><p>${p.gift}</p></button>`,
    )
    .join('')
  for (let b of document.querySelectorAll('[data-role]'))
    b.onclick = () => {
      pick(+b.dataset.role)
      sfx.effect('drum')
    }
  $('enter').onclick = choose
  $('back').onclick = title
  $('continue').hidden = !saved
  $('continue').onclick = () => {
    if (!saved || !ready) return
    record = { role: saved.role, saved: saved.saved, done: saved.done, results: saved.results }
    play(saved.act, saved)
  }
  $('begin').onclick = () => play(scene)
  $('openSettings').onclick = () => panel('settings')
  $('pause').onclick = pause
  $('next').onclick = accept
  $('resume').onclick = resume
  $('exit').onclick = title
  $('restart').onclick = () => play(scene)
  for (let b of document.querySelectorAll('[data-page]')) b.onclick = () => panel(b.dataset.page)
  for (let b of document.querySelectorAll('[data-scene]'))
    b.onclick = () => {
      if (ready) {
        change(+b.dataset.scene)
        sfx.start()
        sfx.effect('drum')
      }
    }
  function fit() {
    if (stage.measure()) io.clear()
    app.resize()
  }
  addEventListener('resize', fit)
  new ResizeObserver(() => {
    if (stage.measure()) {
      io.clear()
      app.resize()
    }
  }).observe(document.body)
  for (const id of ['enter', 'continue', 'begin', 'resume'])
    $(id).addEventListener('click', requestLandscape, { capture: true })
  addEventListener('pagehide', () => {
    awake(false)
    persist()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing()) pause()
  })
  const point = v()
  let follow = 4.14,
    arm = 1,
    damageYaw = 0,
    nearCount = 0
  function marker(id, e, dy = 0, keep = false) {
    const el = $(id)
    if (!e) {
      el.hidden = true
      return
    }
    point.set(e.x, (e.y ?? ground(e.x, e.z)) + dy, e.z).project(cam)
    const behind = point.z > 1
    el.hidden = !keep && (behind || abs(point.x) > 1 || abs(point.y) > 1)
    const xx = behind ? (point.x < 0 ? 0.91 : -0.91) : clamp(point.x, -0.86, 0.86)
    el.style.left = 50 + xx * 50 + '%'
    el.style.top = 50 - 43 * clamp(behind ? -0.47 : point.y, -0.76, 0.82) + '%'
  }
  function updateHud() {
    const g = run,
      h = g.hero,
      a = g.nextEnemy(),
      target = g.lock || a
    const finish = g.finished,
      rest = g.phase() === 'truce'
    const mourning = finish && scene === 2
    $('hud').classList.toggle('aftermath', mourning)
    $('hud').style.setProperty(
      '--dusk',
      cfg.reduced ? 0 : Math.pow(sin((PI * g.transition) / 2.5), 1.75) * 0.74,
    )
    text('era', (scene === 2 ? 'The field of mourning' : eras[scene]) + '  ·  Pandava')
    text(
      'task',
      finish
        ? scene === 2
          ? 'The field of mourning'
          : 'The crossing holds'
        : rest
          ? 'Until moonrise'
          : g.c.name,
    )
    text(
      'progress',
      finish
        ? mourning
          ? g.lastCall
            ? 'The plain is silent.'
            : 'Sound your conch'
          : record.saved.length + ' brought to safety'
        : rest
          ? Math.ceil(g.remainingRest) + ' s  ·  Bring the wounded to water'
          : `Repel  ${min(g.won, g.c.goal)} / ${g.c.goal}   ·   Rescue  ${g.rescueCount()}${g.c.rescues ? ' / ' + g.c.rescues : ''}`,
    )
    text('spirit', 'Morale  ' + Math.round(g.morale))
    for (const [id, v] of [
      ['hp', h.hp / g.stats.life],
      ['stamina', h.stamina / 100],
      ['morale', g.morale / 100],
    ])
      $(id).firstElementChild.style.width = clamp(v) * 100 + '%'
    const wait = g.power > 0 ? Math.ceil(g.power) + 's' : g.stats.style
    text('power', wait)
    const call = mourning
      ? g.lastCall
        ? 'Silence'
        : 'Conch'
      : g.special > 0
        ? Math.ceil(g.special) + 's'
        : 'Rally'
    text('rally', call)
    text('call', call)
    $('call').hidden = mourning && g.lastCall
    text('gift', g.power > 0 ? Math.ceil(g.power) + 's' : 'Power')
    text(
      'aid',
      g.carried ? 'Drop' : g.reach() && dis(h, g.reach()) < 2.55 ? 'Carry' : g.lock ? 'Release' : 'Lock',
    )
    $('damage').style.opacity = cfg.reduced ? 0 : g.damage * 1.7
    $('flare').style.opacity = cfg.reduced ? 0 : g.flash * 1.21
    text('event', hintTime > time ? hint : '')
    text('sub', cfg.subtitles && captionTime > time ? caption : '')
    const help = g.reach(),
      dest = g.carried ? g.safe : help
    const showHelp =
      !sky && dest && (g.carried || rest || dis(h, dest) < 3.1 || g.rescueCount() < g.c.rescues || finish)
    marker('destination', showHelp ? dest : sky && cursor ? cursor : null, sky ? 1 : 0.84, true)
    if (showHelp)
      text(
        'destination',
        (g.carried ? 'Water stop' : help.name) + '  ·  ' + Math.round(dis(h, dest)) + ' m',
      )
    if (sky && cursor) text('destination', cursor.name)
    text(
      'prompt',
      showHelp && !g.carried && dis(h, dest) < 2.55
        ? (touch ? 'Carry' : keyName(cfg.keys.help)) + '  ·  Lift ' + help.name
        : '',
    )
    const see = target && !sky && !rest && !finish && dis(h, target) < 15
    marker('rival', see ? target : null, 2.116, true)
    if (see) {
      $('rival').querySelector('span').textContent =
        (g.lock ? '◆  ' : '') + (target.boss ? target.name + ' · Kuru captain' : target.name)
      $('rival').querySelector('i').style.width = clamp(target.hp / target.life) * 100 + '%'
    }
    let threat = null,
      boss = null
    nearCount = 0
    for (const e of g.threats) {
      if (e.down || e.hidden) continue
      if (e.boss) boss = e
      if ((e.x - h.x) ** 2 + (e.z - h.z) ** 2 < 5.8 ** 2) nearCount++
      if (e.wind > 0 && (!threat || threat.wind > e.wind)) threat = e
    }
    const bar = $('captain')
    bar.hidden = !boss || sky || finish
    if (!bar.hidden) {
      if (bar.firstElementChild.textContent !== boss.name) bar.firstElementChild.textContent = boss.name
      bar.querySelector('i').style.transform = 'scaleX(' + clamp(boss.hp / boss.life) + ')'
    }
    $('bearing').hidden = sky || g.damage <= 0 || finish
    if (!$('bearing').hidden) {
      $('bearing').style.transform = 'translate(-50%,-50%) rotate(' + (yaw - damageYaw) + 'rad)'
      $('bearing').style.opacity = clamp(g.damage * 1.9)
    }
    marker('cue', rest || sky || finish ? null : threat, 1.31, true)
    if (threat) {
      const label = threat.archer
        ? 'Evade'
        : threat.brute || (threat.boss && threat.hp < threat.life * 0.5)
          ? 'Break'
          : 'Guard'
      text('cue', label)
      const c = $('cue')
      c.style.setProperty('--beat', (1 - threat.wind / threat.windTime) * 360 + 'deg')
      c.classList.toggle('open', threat.wind <= 0.226)
      c.classList.toggle('left', threat.side < 0)
    }
    $('next').hidden = !finish || sky || g.transition > 0
    if (finish)
      text('next', (touch ? '' : 'Enter  ·  ') + (scene === 2 ? 'Who remains  →' : 'Continue  →'))
    const key = (k) => keyName(cfg.keys[k])
    text('a1', key('power'))
    text('a2', key('call'))
    text(
      'tips',
      mourning
        ? g.lastCall
          ? ''
          : key('call') + '   Sound your conch'
        : sky
          ? `${key('sight')} Return  ·  ${key('focus')} Next division  ·  Scroll Altitude`
          : g.age < 16
            ? `${['forward', 'left', 'back', 'right'].map(key).join('')} Move   ·   Click  Strike   ·   Shift + Click  Heavy   ·   Right click  Guard   ·   ${key('dodge')} Dodge   ·   ${key('lock')} Lock   ·   ${key('help')} Carry`
            : `${key('sight')} Sight   ·   ${key('focus')} Standard   ·   ${key('photo')} Photo   ·   Esc  Pause`,
    )
  }
  let silence = 0,
    orbitStart = 0,
    reviewInput
  function frame(dt) {
    app.meter?.begin()
    const input = io.sample(dt)
    if (!playing()) return
    const hero = run.hero
    const heading = reviewInput ? reviewInput(run, input, dt) : yaw
    if (!reviewInput && (input.strike || input.heavy) && !sky)
      run.action(input.heavy ? 'heavy' : 'strike', yaw)
    if (sky) {
      const speed = (input.sprint ? 72 : 35) * dt
      eye.x = clamp(eye.x + speed * (input.side * cos(yaw) - input.forward * sin(yaw)), -170, 170)
      eye.z = clamp(eye.z + speed * (-input.side * sin(yaw) - input.forward * cos(yaw)), -184, 180)

      let tilt = clamp(0.858 + pitch * 0.69, 0.35, 1.48),
        r = eye.y / Math.tan(tilt)
      cam.position.set(eye.x + r * sin(yaw), eye.y + ground(eye.x, eye.z), eye.z + r * cos(yaw))
      cam.rotation.set(-tilt, yaw, 0, 'YXZ')
    } else {
      run.update(dt, input, heading, false)
      app.meter?.boundary('simulation')
      if (run.lock) {
        const diff = atan2(hero.x - run.lock.x, hero.z - run.lock.z)
        yaw += angle(yaw, diff) * (1 - Math.exp(-dt * 8.9))
      }
      if (orbitStart) yaw = (performance.now() - orbitStart) * 0.001 * PI
      const impulse = cfg.reduced ? 0 : run.kick
      const fov = 54 + impulse * 3.6 - (cfg.reduced ? 0 : Math.min(1, run.draw * 3.7) * 7)
      if (Math.abs(cam.fov - fov) > 0.01) {
        cam.fov = fov
        cam.updateProjectionMatrix()
      }
      const lockRange = run.lock ? dis(hero, run.lock) : 0
      const framing =
        zoom +
        (cfg.reduced
          ? 0
          : Math.min(1.14, 0.14 * Math.max(0, lockRange - 3) + 0.225 * Math.max(0, nearCount - 2)))
      follow += (framing - follow) * (1 - Math.exp(-dt * (cfg.reduced ? 42 : 9.4)))
      const d = follow * cos(pitch),
        bob = cfg.reduced ? 0 : 0.082 * sin(time * 40) * run.damage + 0.052 * cos(time * 33) * run.flash
      const recoil = impulse * run.kickSide * 0.115 * sin(time * 52)
      const offset = (run.lock ? 0.3 : 0.488) + recoil
      let x = hero.x + d * sin(yaw) + offset * cos(yaw),
        z = hero.z + d * cos(yaw) - offset * sin(yaw)
      let pull = 1
      const dx = x - hero.x,
        dz = z - hero.z
      for (const [a, b, r] of run.world.solid) {
        if (abs(a - hero.x) > follow + r + 0.82 || abs(b - hero.z) > follow + r + 0.82) continue
        const t = clamp(((a - hero.x) * dx + (b - hero.z) * dz) / (dx * dx + dz * dz))
        const q = (a - hero.x - t * dx) ** 2 + (b - hero.z - t * dz) ** 2
        if (q < (r + 0.29) ** 2)
          pull = min(pull, max(0.06, t - Math.sqrt(((r + 0.29) ** 2 - q) / (dx * dx + dz * dz))))
      }
      arm = Math.min(pull, arm + (pull - arm) * (1 - Math.exp(-dt * 10)))
      pull = arm
      x = hero.x + pull * dx
      z = hero.z + pull * dz
      cam.position.set(
        x,
        max(
          ground(x, z) + 0.342,
          hero.y + 1.481 + pull * follow * sin(pitch) + bob + impulse * 0.066 * cos(time * 47),
        ),
        z,
      )
      cam.rotation.set(-pitch, yaw, 0, 'YXZ')
    }
    age = run.age
    const p = run.phase()
    if (silence && time > silence) {
      silence = 0
      sanjaya('O King, you asked who answered. I heard only the wind.')
    }
    if (p !== was) {
      if (p === 'truce')
        sanjaya('Both armies have lowered their weapons. There is time to carry the wounded to water.', 7)
      if (p === 'moon') {
        say('The moon clears the ridge. Only a few rise.')
        sfx.effect('moon')
      }
      was = p
    }
    sfx.update(run, cam, yaw, sky)
    if (run.death >= 1.2) panel('pause')
    if (time - lastSave > 3.21) {
      persist()
      lastSave = time
    }
  }
  function render(now) {
    if (!previous) previous = now
    const ms = now - previous
    if ((state === 'title' || state === 'pick') && ms < 33) {
      requestAnimationFrame(render)
      return
    }
    previous = now
    const dt = clamp(ms * 0.001, 0, 0.096)
    if (state !== 'panel') {
      time += dt
      age += dt
      if (state === 'title') {
        cam.position.set(4.51 + (cfg.reduced ? 0 : sin(time * 0.083) * 0.421), 2.18, 10.28)
        cam.lookAt(stage.width < 750 ? 1.76 : -1, 1.91, 0)
      } else if (state === 'pick') {
        const px = preview.x,
          pz = preview.z,
          y = preview.y
        const body = preview.scale
        cam.fov = 34.5
        cam.setViewOffset(stage.width, stage.height, -stage.width * 0.183, 0, stage.width, stage.height)
        cam.position.set(px + 0.144 * body, y + 1.548 * body, pz + 1.318 * body)
        cam.lookAt(px, y + 1.53 * body, pz)
        preview.data[3] =
          PI +
          0.108 +
          [0.246, -0.334, 0.16, -0.252][record.role] +
          (cfg.reduced ? 0 : sin(time * 0.52) * 0.091)
      } else {
        frame(dt)
        app.meter?.boundary('cameraAudio')
      }
      app.draw(time, age, state === 'pick')
      if (playing()) {
        updateHud()
        app.meter?.boundary('hud')
        if (now - sceneStart > 1150) app.tune(ms)
      }
      if (!ready) {
        ready = true
        game.ready = true
        loadMs = Math.round(performance.now())
        $('enter').disabled = false
        text('enter', 'Choose your fighter  →')
      }
      frames++
      if (now - stamp > 661) {
        meter = Math.round((frames * 1000) / (now - stamp))
        frames = 0
        stamp = now
      }
    } else io.sample(dt)
    stats.hidden = !cfg.meter
    if (cfg.meter)
      stats.textContent = `${meter} fps · ${app.samples.join('×')} → ${app.reconstructionSize.join('×')} → ${app.size.join('×')} · ${app.installed.length} HD`
    requestAnimationFrame(render)
  }
  const game = (window.game = {
    ready,
    persist,
    report() {
      const ctx = app.gl.getContext(),
        ext = ctx.getExtension('WEBGL_debug_renderer_info')
      return {
        scene,
        state,
        landscape: [stage.width, stage.height, stage.rotated],
        audio: sfx.report(),
        sight: sky,
        stamina: run?.hero.stamina,
        parries: run?.parries,
        active: run?.threats.filter((e) => !e.hidden && !e.down).length,
        incoming: run?.threats.filter((e) => !e.down && e.wind > 0).length,
        distance: run?.nextEnemy() ? dis(run.hero, run.nextEnemy()) : null,
        airborne: run?.world.arrows.filter((e) => !e.stuck).length,
        draw: run?.draw,
        age: +age.toFixed(2),
        ms: loadMs,
        fighter: run?.stats.name ?? (state === 'pick' ? roster[record.role].name : undefined),
        hp: run?.hero.hp,
        won: run?.won,
        phase: run?.phase(),
        truce: run?.remainingRest,
        moon: run?.world.moon,
        lastCall: run?.lastCall,
        rescued: record.saved.length,
        render: app.samples,
        reconstruction: app.reconstructionSize,
        size: app.size,
        quality: app.quality,
        hd: app.installed.length,
        diagnostics: app.stats(),
        objects: app.world.entries.length,
        loc: cam.position.toArray().map((a) => +a.toFixed(2)),
        tri: app.gl.info.render.triangles,
        calls: app.gl.info.render.calls,
        fps: meter,
        renderer: ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      }
    },
  })
  // Local review only. Capture this canvas and its own sound graph.
  if (location.hostname === '127.0.0.1') {
    game.passTimings = app.meter
    game.orbit = (on, driver) => {
      reviewInput = on ? driver : null
      orbitStart = on ? performance.now() : 0
    }
    game.recordStream = () => {
      const stream = canvas.captureStream(30)
      const audio = sfx.tap()
      for (const t of audio.getAudioTracks()) stream.addTrack(t)
      return stream
    }
  }
  app.resize(cfg.quality)
  change(0)
  await app.ready
  // The worker's optional silent cast preview yields on the first input.
  if (location.hash === '#cast' && location.hostname === '127.0.0.1') {
    record = { role: 0, saved: [], done: [false, false, false] }
    show('pick')
    pick(0)
    const loop = setInterval(() => {
      if (state !== 'pick') return stop()
      pick((record.role + 1) % roster.length)
    }, 8600)
    const stop = () => {
      clearInterval(loop)
      window.removeEventListener('pointerdown', stop)
      window.removeEventListener('keydown', stop)
    }
    window.addEventListener('pointerdown', stop)
    window.addEventListener('keydown', stop)
  }
  requestAnimationFrame(render)
}
start().catch((err) => {
  window.startFailed = String(err)
  $('notice').textContent = err.message
  console.error(err)
})
