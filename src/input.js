import { captureMouse } from './play-session.js'
import { stage } from './landscape.js'
import { clamp, hypot } from './base.js'
export const bindings = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  strike: 'KeyF',
  heavy: 'KeyX',
  power: 'KeyV',
  lock: 'KeyL',
  block: 'KeyC',
  dodge: 'Space',
  help: 'KeyE',
  call: 'KeyR',
  sight: 'KeyG',
  focus: 'KeyQ',
  hide: 'KeyH',
  photo: 'KeyP',
}
export const commands = {
  forward: 'Move forward',
  back: 'Move back',
  left: 'Move left',
  right: 'Move right',
  sprint: 'Sprint',
  strike: 'Strike',
  heavy: 'Heavy attack or charged draw',
  power: 'Hero power',
  lock: 'Target lock',
  block: 'Guard',
  dodge: 'Dodge',
  help: 'Carry or put down',
  call: 'Rally',
  sight: 'Sanjaya’s sight',
  focus: 'Find a standard',
  hide: 'Hide HUD',
  photo: '8K still',
}
export const keyName = (k) => k.replace(/^Key/, '').replace('ShiftLeft', 'Shift').replace('Arrow', '')
export function input(canvas, options, api) {
  const byId = (id) => document.getElementById(id),
    held = new Set()
  let drag = null,
    stick = null,
    joyX = 0,
    joyY = 0,
    pinch = null,
    trigger = null,
    padPrev = [],
    nextMapping = null,
    hasLock = false,
    tapAt = 0,
    ignoreUntil = 0
  const joystick = byId('joy'),
    knob = byId('knob')
  function clear() {
    drag = stick = pinch = trigger = null
    joyX = joyY = 0
    held.clear()
    knob.style.transform = ''
    joystick.style.opacity = ''
  }
  function lock() {
    if (!matchMedia('(any-pointer:fine)').matches || document.pointerLockElement || !api.playing()) return
    captureMouse(canvas, options.rawMouse, api.playing)
  }
  function key(k, on) {
    if (!on) {
      held.delete(k)
      return
    }
    if (!held.has(k)) {
      held.add(k)
      api.action(k === 'strike' && held.has('sprint') ? 'heavy' : k)
    }
  }
  function look(x, y, speed) {
    if (!api.playing() || Math.abs(x) > 500 || Math.abs(y) > 500) return
    api.look(x * speed * options.sensitivity, y * speed * options.sensitivity)
  }
  document.addEventListener('pointerlockchange', () => {
    if (hasLock && document.pointerLockElement !== canvas && api.playing()) {
      ignoreUntil = performance.now() + 327
      api.pause()
    }
    hasLock = document.pointerLockElement === canvas
    if (hasLock && !api.playing()) document.exitPointerLock?.()
  })
  document.addEventListener('mousemove', (e) => {
    if (hasLock)
      look(stage.rotated ? e.movementY : e.movementX, stage.rotated ? -e.movementX : e.movementY, 0.0021)
  })
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
    if (nextMapping) {
      e.preventDefault()
      if (e.code !== 'Escape' && !/^(Digit[123]|Enter|Tab)$/.test(e.code)) {
        let swap = Object.keys(options.keys).find((k) => options.keys[k] === e.code)
        if (swap) options.keys[swap] = options.keys[nextMapping]
        options.keys[nextMapping] = e.code
      }
      nextMapping = null
      api.mapping()
      return
    }
    if (e.code === 'Escape') {
      if (performance.now() > ignoreUntil) api.pause()
      return
    }
    if (!api.playing()) {
      if (
        e.code.startsWith('Arrow') &&
        api.chooseRole(['ArrowDown', 'ArrowRight'].includes(e.code) ? 1 : -1)
      ) {
        e.preventDefault()
        return
      }
      if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') {
        api.accept()
        e.preventDefault()
      }
      return
    }
    if (/^Digit[123]$/.test(e.code)) {
      api.change(+e.code.slice(-1) - 1)
      e.preventDefault()
      return
    }
    if (e.code === 'Enter') {
      api.accept()
      e.preventDefault()
      return
    }
    const k = Object.keys(options.keys).find((k) => options.keys[k] === e.code)
    if (k) {
      key(k, true)
      e.preventDefault()
    }
  })
  addEventListener('keyup', (e) => {
    for (let k in options.keys) if (options.keys[k] === e.code) key(k, false)
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (!api.playing()) return
    const pointer = stage.point(e.clientX, e.clientY)
    if (e.pointerType === 'mouse') {
      if (!hasLock) {
        lock()
        drag = { id: e.pointerId, ...pointer }
      }
      if (e.button === 1) key('lock', true)
      if (e.button === 0) key('strike', true)
      if (e.button === 2) key('block', true)
      return
    }
    canvas.setPointerCapture(e.pointerId)
    if (drag && pointer.x >= stage.width * 0.433) {
      pinch = { id: e.pointerId, ...pointer }
      return
    }
    drag = { id: e.pointerId, ...pointer }
  })
  joystick.addEventListener('pointerdown', (e) => {
    joystick.setPointerCapture(e.pointerId)
    e.preventDefault()
    const r = joystick.getBoundingClientRect()
    stick = { id: e.pointerId, ...stage.point(r.left + r.width * 0.5, r.top + r.height * 0.5) }
    joystick.style.opacity = 1
  })
  addEventListener('pointermove', (e) => {
    if (!api.playing() || hasLock) return
    const pointer = stage.point(e.clientX, e.clientY)
    if (e.pointerId === stick?.id) {
      let x = pointer.x - stick.x,
        y = pointer.y - stick.y,
        d = Math.max(42, hypot(x, y))
      joyX = x / d
      joyY = -y / d
      knob.style.transform = 'translate(' + joyX * 31 + 'px,' + -joyY * 31 + 'px)'
      return
    }
    if (pinch && drag && (e.pointerId === drag.id || e.pointerId === pinch.id)) {
      const l = hypot(pinch.x - drag.x, pinch.y - drag.y)
      const z = e.pointerId === pinch.id ? pinch : drag
      z.x = pointer.x
      z.y = pointer.y
      api.zoom((l - hypot(pinch.x - drag.x, pinch.y - drag.y)) * 0.016)
      return
    }
    if (drag?.id === e.pointerId) {
      look(pointer.x - drag.x, pointer.y - drag.y, e.pointerType === 'mouse' ? 0.0037 : 0.0054)
      drag.x = pointer.x
      drag.y = pointer.y
    }
  })
  function up(e) {
    if (e.pointerType === 'mouse') {
      if (e.button === 1) key('lock', false)
      if (e.button === 0) key('strike', false)
      if (e.button === 2) key('block', false)
    }
    if (stick?.id === e.pointerId) {
      stick = null
      joyX = joyY = 0
      knob.style.transform = ''
      joystick.style.opacity = ''
    }
    if (drag?.id === e.pointerId) drag = null
    if (pinch?.id === e.pointerId) pinch = null
  }
  addEventListener('pointerup', up)
  addEventListener('pointercancel', up)
  for (const el of document.querySelectorAll('[data-key]')) {
    el.onpointerdown = (e) => {
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      key(el.dataset.key === 'context' ? api.context() : el.dataset.key, true)
    }
    el.onlostpointercapture = () => {
      if (el.dataset.key === 'context') {
        key('lock', false)
        key('help', false)
      } else key(el.dataset.key, false)
    }
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      api.zoom(clamp(e.deltaY * (e.deltaMode ? 12 : 1), -125, 125) * 0.007)
    },
    { passive: false },
  )
  addEventListener('blur', () => {
    clear()
    if (api.playing()) api.pause()
  })
  let currentPad
  function rumble(heavy) {
    const motor = currentPad?.vibrationActuator
    if (!motor?.playEffect || options.reduced) return
    try {
      motor
        .playEffect('dual-rumble', {
          duration: heavy ? 106 : 52,
          weakMagnitude: heavy ? 0.49 : 0.23,
          strongMagnitude: heavy ? 0.7 : 0.19,
        })
        .catch(() => {})
    } catch {}
  }
  function sample(dt) {
    const pad = navigator.getGamepads?.()?.find((p) => p && p.connected)
    currentPad = pad
    const axis = (k) => {
      let x = pad?.axes[k] || 0
      const n = clamp((Math.abs(x) - 0.15) / 0.85)
      return Math.sign(x) * n * (k < 2 ? 0.7 + 0.3 * n : 0.32 + 0.68 * n * n)
    }
    if (pad) {
      const names = [
        'dodge',
        'help',
        'strike',
        'call',
        'block',
        'power',
        'block',
        'heavy',
        'focus',
        'pause',
        'sprint',
        'lock',
        'sight',
        'down',
        'prev',
        'next',
      ]
      names.forEach((k, i) => {
        const down = !!pad.buttons[i]?.pressed
        if (down !== !!padPrev[i]) {
          if (down && i >= 12 && !api.playing()) api.chooseRole(i === 12 || i === 14 ? -1 : 1)
          else if (down && k === 'pause') api.pause()
          else if (down && i === 0 && (!api.playing() || api.finished?.())) api.accept()
          else if (api.playing()) key(k, down)
        }
        padPrev[i] = down
      })
      look(axis(2), axis(3), dt * 2.66)
    }
    const h = (k) => (held.has(k) ? 1 : 0)
    return {
      side: h('right') - h('left') + axis(0) + joyX,
      forward: h('forward') - h('back') - axis(1) + joyY,
      sprint: h('sprint') || hypot(joyX, joyY) > 0.94,
      block: h('block'),
      strike: h('strike'),
      heavy: h('heavy') || (h('sprint') && h('strike')),
      aim: h('heavy') || (h('sprint') && h('strike')),
    }
  }
  return {
    sample,
    rumble,
    lock,
    clear,
    remap(k) {
      nextMapping = k
    },
    stop() {
      nextMapping = null
      clear()
      document.exitPointerLock?.()
    },
  }
}
