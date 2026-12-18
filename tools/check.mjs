import { capture } from './capture.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
const args = process.argv.slice(2)
const remote = args.find((s) => s.startsWith('https://'))
const tall = args.includes('tall'),
  mobile = tall || args.includes('mobile'),
  monitor = args.includes('monitor')
const sweep = args.includes('sweep'),
  strict = args.includes('strict')
const duration = args.includes('minute') ? 60000 : 5000
const only = args.find((x) => x.startsWith('phase='))
const bench = args.includes('bench'),
  uncap = args.includes('uncapped')
const chosen = args.find((v) => ['max', 'auto', 'fast', 'ultra', 'balanced'].includes(v))
const quality = chosen || 'max'
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const server = createServer(async (req, res) => {
  const f = new URL(req.url, 'http://127.0.0.1').pathname
  const path = resolve('dist', f === '/' ? 'index.html' : '.' + f)
  if (!path.startsWith(resolve('dist') + '/')) {
    res.writeHead(403)
    res.end()
    return
  }
  try {
    let file = await readFile(path)
    res.writeHead(200, {
      'Content-Type':
        {
          '.html': 'text/html; charset=utf-8',
          '.js': 'text/javascript',
          '.jpg': 'image/jpeg',
          '.css': 'text/css',
          '.woff2': 'font/woff2',
          '.svg': 'image/svg+xml',
          '.webp': 'image/webp',
          '.mp3': 'audio/mpeg',
          '.webm': 'audio/webm',
        }[extname(path)] || 'application/octet-stream',
    })
    res.end(file)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
if (!remote) await new Promise((r) => server.listen(0, '127.0.0.1', r))
let browser
try {
  await mkdir('review', { recursive: true })
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-angle=metal',
      '--enable-gpu',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      ...(uncap ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
    ],
  })
  const page = await browser.newPage({
    viewport: args.includes('reel')
      ? { width: 1920, height: 1080 }
      : mobile
        ? tall
          ? { width: 412, height: 873 }
          : { width: 873, height: 412 }
        : monitor
          ? { width: 2560, height: 1440 }
          : { width: 1440, height: 810 },
    isMobile: mobile,
    hasTouch: mobile,
    deviceScaleFactor: 1,
  })
  const legacy = args.includes('fallback')
  if (legacy) {
    assert.ok(!remote, 'Fallback injection is for local builds')
    await page.addInitScript(() => {
      Object.defineProperty(window, 'Worker', { value: undefined })
      Object.defineProperty(window, 'WebAssembly', { value: undefined })
      const proto = WebGL2RenderingContext.prototype
      const get = proto.getExtension
      proto.getExtension = function (name) {
        if (name === 'WEBGL_multi_draw') return null
        return get.call(this, name)
      }
    })
  }
  if (args.includes('speakerless')) {
    // A locked worker's default audio device can stall the Web Audio clock.
    // Chromium still mixes the game in real time to a non-hardware sink.
    await page.addInitScript(() => {
      const Native = window.AudioContext
      window.AudioContext = class extends Native {
        constructor(options) {
          super({ ...options, sinkId: { type: 'none' } })
        }
      }
    })
  }
  if (args.includes('diagnose'))
    await page.addInitScript(() => {
      window.longCalls = []
      const proto = WebGL2RenderingContext.prototype
      for (const key of [
        'getProgramInfoLog',
        'createBuffer',
        'bindFramebuffer',
        'clear',
        'drawElementsInstanced',
        'drawElements',
        'drawArrays',
        'bufferData',
        'bufferSubData',
        'useProgram',
        'texImage2D',
        'blitFramebuffer',
        'compileShader',
        'bindVertexArray',
        'getProgramParameter',
        'checkFramebufferStatus',
        'uniformMatrix4fv',
      ]) {
        const orig = proto[key]
        proto[key] = function (...args) {
          const t = performance.now()
          const value = orig.apply(this, args)
          const dt = performance.now() - t
          if (dt > 13)
            window.longCalls.push([
              key,
              Math.round(t),
              Math.round(dt),
              typeof args[1] === 'number' ? args[1] : null,
            ])
          return value
        }
      }
    })
  const profile = args.includes('cpu') ? await page.context().newCDPSession(page) : null
  const errors = []
  const responseErrors = []
  const report = () => page.evaluate(() => window.game.report())
  page.on('response', (r) => {
    if (r.status() >= 400) {
      console.log('Resource error', r.status(), r.url())
      responseErrors.push([r.status(), r.url()])
    }
  })
  if (chosen)
    await page.addInitScript((q) => {
      localStorage.setItem(
        'kurukshetra.road.v2.config',
        JSON.stringify({ quality: q, qualityChosen: true }),
      )
    }, chosen)
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) {
      console.log(m.type(), m.text().slice(0, 1450))
      if (/GL_INVALID|feedback loop|Framebuffer is incomplete/i.test(m.text())) errors.push(m.text())
      if (m.type() === 'error' && !(args.includes('retry') && m.text().includes('ERR_FAILED')))
        errors.push(m.text())
    }
  })
  page.on('pageerror', (err) => {
    console.log(err.stack)
    errors.push(err.message)
  })
  const url = remote || 'http://127.0.0.1:' + server.address().port
  if (args.includes('retry')) {
    await page.route('**/art/diff.jpg', (route) => route.abort(), { times: 1 })
  }
  const modes = args.filter((a) => ['passes', 'cells'].includes(a))
  await page.goto(modes.length && !remote ? url + '/?' + modes.join('&') : url, {
    waitUntil: 'domcontentloaded',
    timeout: 45000,
  })
  const shot = async (name) => {
    if (bench) return
    const bytes = await page.screenshot({ type: 'jpeg', quality: 95 })
    if (name === 'play' && !mobile && quality === 'max') {
      // At dawn the right ranks are behind sunlit haze. Near-black specks
      // here catch invalid UV frames leaking into the HDR display filter.
      const { width, height } = page.viewportSize()
      const rgb = await sharp(bytes)
        .extract({
          left: Math.floor(width * 0.82),
          top: Math.floor(height * 0.31),
          width: Math.floor(width * 0.15),
          height: Math.floor(height * 0.14),
        })
        .removeAlpha()
        .raw()
        .toBuffer()
      let specks = 0
      for (let j = 0; j < rgb.length; j += 3)
        if (Math.max(rgb[j], rgb[j + 1], rgb[j + 2]) < 35) specks++
      console.log('Near-black pixels in the sunlit ranks', specks)
      assert.ok(specks < 4, 'Check the distant soldiers for invalid normal-map samples')
    }
    await shots.image(name, bytes)
  }
  await page.waitForFunction(() => window.game?.ready || window.startFailed, null, { timeout: 55000 })
  console.log('ready', await page.evaluate(() => window.game?.report?.() || window.startFailed))
  assert.equal(await page.evaluate(() => window.startFailed), undefined)
  assert.equal((await report()).state, 'title')
  const entry = await page.locator('script[type=module]').getAttribute('src')
  const shots = await capture(
    entry,
    (legacy ? 'fallback-' : remote ? 'public-' : '') +
      (tall
        ? 'rotated'
        : mobile
          ? 'phone'
          : bench
            ? 'bench'
            : args.includes('reel')
              ? 'reel'
              : 'desktop'),
  )
  console.log('Game bundle', entry)
  if (remote)
    assert.ok(
      (await readFile('dist/index.html', 'utf8')).includes('src="' + entry + '"'),
      'Stale production entry point',
    )
  await delay(640)
  async function landscape(rotated) {
    await page.waitForFunction(
      (expected) => {
        const {
          landscape: [w, h, r],
          size,
        } = window.game.report()
        return (
          w >= h &&
          size[0] >= size[1] &&
          r === expected &&
          Math.abs(w - 873) <= 1 &&
          Math.abs(h - 412) <= 1
        )
      },
      rotated,
      { timeout: 6000 },
    )
  }
  if (mobile) await landscape(tall)
  await shot('title')
  if (args.includes('reel')) {
    const { film } = await import('./reel.mjs')
    await film(page, shot, report, shots.folder)
  } else if (!args.includes('short') && !errors.length) {
    await page.locator('#enter').click()
    await delay(477)
    await shot('fighters')
    if (args.includes('roles')) {
      for (let i = 1; i < 4; i++) {
        await page.locator('[data-role="' + i + '"]').click()
        await delay(310)
        await shot('hero' + i)
      }
      await page.locator('[data-role="0"]').click()
    }
    await page.locator('#begin').click()
    await delay(842)
    await shot('play')
    assert.equal((await report()).fighter, 'Arjuna')
    assert.equal((await report()).state, 'play')
    if (quality === 'max' || quality === 'ultra')
      await page.waitForFunction(() => window.game.report().hd === 4)
    const measured = []
    const diag = (await report()).diagnostics
    if (diag.scenery || !remote) {
      assert.ok(diag.scenery?.visible > 0 && diag.scenery.visible <= diag.scenery.tested)
      assert.ok(diag.scenery.draws <= diag.scenery.cells)
    }
    if (legacy) {
      assert.equal(diag.preparation.meshes, 0)
      assert.equal(diag.terrainMultiDraw, false)
      assert.equal(diag.ranks, null)
      assert.ok(diag.preparation.maps >= 1)
    } else {
      if (args.includes('cells')) assert.equal(diag.ranks, null)
      else assert.ok(diag.ranks?.indexed > 7000 && diag.ranks.groups > 0, 'Missing native draw list')
      if (args.includes('accelerated')) assert.equal(diag.terrainMultiDraw, true)
      await page.waitForFunction(() => window.game.report().diagnostics.preparation.maps === 3, null, {
        timeout: 9000,
      })
      assert.equal((await report()).diagnostics.preparation.meshes, 11)
    }
    const initialShaders = diag.prewarmed
    assert.equal((await report()).diagnostics.shaders, initialShaders, 'Shader compiled after warm-up')
    const opened = await report()
    assert.equal(opened.quality, quality)
    if (quality === 'max') {
      assert.deepEqual(opened.render, opened.size)
      assert.equal(opened.size[0], 7680)
      assert.ok(opened.size[1] <= 4320)
      assert.deepEqual(diag.shadowSides, [3072, 4096])
      assert.equal(diag.ambientPass, true)
      assert.equal(diag.motion, null)
    } else assert.ok(opened.size[0] <= 3840)
    if (mobile && !bench) {
      const touch = await page.context().newCDPSession(page)
      for (const rotate of [tall, !tall, tall]) {
        await page.setViewportSize(rotate ? { width: 412, height: 873 } : { width: 873, height: 412 })
        await landscape(rotate)
        for (const id of ['#joy', '#hit', '#gift', '#guard', '#fly', '#pause']) {
          const box = await page.locator(id).boundingBox(),
            vp = page.viewportSize()
          assert.ok(
            box &&
              box.x >= 0 &&
              box.y >= 0 &&
              box.x + box.width <= vp.width + 1 &&
              box.y + box.height <= vp.height + 1,
            id + ' clipped',
          )
        }
        const menu = await page.locator('#pause').boundingBox()
        assert.ok(menu.x > page.viewportSize().width * 0.6, 'Menu overlaps objective')
        const b = await page.locator('#joy').boundingBox()
        const x = b.x + b.width / 2,
          y = b.y + b.height / 2
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (rotate ? 39 : 0), y: y - (rotate ? 0 : 39) }],
        })
        await page.waitForFunction(
          () => new DOMMatrix(document.querySelector('#knob').style.transform).m42 < -18,
          null,
          { timeout: 3000 },
        )
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      await touch.detach()
    }
    if (!bench) {
      await page.waitForFunction(() => window.game.report().audio?.decoded === 16)
      console.log('Decoded mix', (await report()).audio)
      await page.waitForFunction(() => window.game.report().audio?.peak > 0)
      const sound = (await report()).audio
      assert.deepEqual(sound.calls.slice(0, 5), [
        'Bhishma',
        'Panchajanya',
        'Devadatta',
        'Paundra',
        'Anantavijaya',
      ])
      await page.waitForFunction(() => window.game.report().audio?.score)
      console.log('audio', sound)
      assert.equal((await report()).hp, 104)
      await page.waitForFunction(
        () => {
          const g = window.game.report()
          return g.active > 0 && g.distance < 14
        },
        {},
        { timeout: 24000 },
      )
      if (mobile) {
        await page.locator('#gift').tap()
        await delay(840)
        await page.locator('#heavy').tap()
        await delay(920)
        for (let tap = 0; tap < 9 && !(await report()).won; tap++) {
          await page.locator('#hit').tap()
          await delay(364)
        }
      } else {
        await page.keyboard.press('v')
        await page.keyboard.down('f')
      }
      await delay(1240)
      await page.keyboard.up('f')
      if (!mobile) {
        await page.keyboard.down('x')
        await page.waitForFunction(() => window.game.report().draw > 0.08, null, { timeout: 5200 })
        await shot('draw')
        await page.keyboard.up('x')
        await page.keyboard.down('f')
      }
      await page.keyboard.press('r')
      await page.waitForFunction(() => window.game.report().won > 0)
      await page.keyboard.up('f')
      await shot('clash')
      await page.keyboard.press('g')
      await delay(412)
      assert.equal((await report()).sight, true)
      await shot('aerial')
      await page.keyboard.press('g')
      await delay(290)
      if (args.includes('photo')) {
        await page.waitForFunction(() => window.game.report().hd >= 2)
        const download = page.waitForEvent('download', { timeout: 30000 })
        await page.keyboard.press('p')
        const shot = await download
        await shots.image('Kurukshetra-8k', await readFile(await shot.path()))
        const { width, height } = await sharp(shots.folder + '/Kurukshetra-8k.jpg').metadata()
        console.log('Photo', width, height)
        assert.deepEqual([width, height], [7680, 4320])
      }
      if (mobile) await page.locator('#pause').tap()
      else await page.keyboard.press('Escape')
      await page.waitForFunction(() => window.game.report().state === 'panel')
      const saved = await report()
      await page.locator('[data-page=credits]').click()
      assert.ok((await page.locator('#content a').count()) >= 33)
      await page.locator('[data-page=settings]').click()
      await shot('settings')
      assert.equal(await page.locator('#quality').inputValue(), quality)
      if (quality === 'max') {
        await page.selectOption('#quality', 'auto')
        assert.equal((await report()).quality, 'auto')
        assert.ok((await report()).size[0] <= 3840)
        await page.selectOption('#quality', 'max')
        const restored = await report()
        assert.deepEqual(restored.size, opened.size)
        assert.deepEqual(restored.render, opened.size)
      }
      if (!mobile) {
        const raw = page.locator('#rawMouse')
        if (await raw.count()) {
          assert.ok(await raw.isChecked())
          await raw.uncheck()
          assert.equal(
            await page.evaluate(
              () => JSON.parse(localStorage.getItem('kurukshetra.road.v2.config')).rawMouse,
            ),
            false,
          )
          await raw.check()
        }
      }
      await page.locator('#exit').click()
      await page.locator('#continue').click()
      assert.ok((await report()).won >= saved.won)
      await page.keyboard.down('w')
      await delay(414)
      await page.keyboard.up('w')
    }
    for (let i = 0; i < 3; i++) {
      if (only && i !== Number(only.split('=')[1])) continue
      if (i || !bench) await page.keyboard.press(String(i + 1))
      await delay(bench ? 3100 : 585)
      const initial = await report()
      assert.equal(initial.scene, i)
      assert.equal(initial.state, 'play')
      if (quality === 'max') {
        assert.equal(initial.quality, 'max')
        assert.deepEqual(initial.render, opened.size)
        assert.deepEqual(initial.size, opened.size)
      }
      if (bench) {
        await page.keyboard.down('f')
        await page.keyboard.down('d')
        if (profile) {
          await profile.send('Profiler.enable')
          await profile.send('Profiler.setSamplingInterval', { interval: 1300 })
          await profile.send('Profiler.start')
        }
        const result = await page.evaluate(
          async ({ duration, sweep }) => {
            // Sustain real combat with legal defensive inputs in long sweeps.
            // The view rotates independently. No health or AI overrides.
            const defend = (b, input) => {
              const h = b.hero
              input.side = input.forward = 0
              input.block = input.sprint = false
              let guard = null,
                incoming = 0
              for (const e of b.threats)
                if (!e.hidden && !e.down && !e.archer && e.wind > 0) {
                  if (!guard || guard.wind > e.wind) guard = e
                  if (e.wind < 0.17) incoming++
                }
              if (guard && guard.wind < 0.37) {
                const yaw = Math.atan2(h.x - guard.x, h.z - guard.z)
                if (guard.wind < 0.145) {
                  input.block = true
                  input.side = guard.side
                }
                if (incoming > 1) b.action('dodge', yaw)
                return yaw
              }
              if (b.world.arrows.some((a) => a.hostile && !a.stuck && a.duration - a.age < 0.14))
                b.action('dodge', 0)
              const enemy = b.nextEnemy()
              if (!enemy) return 0
              if (!b.special && h.hp < b.stats.life - 18) b.action('call', 0)
              const d = Math.hypot(h.x - enemy.x, h.z - enemy.z)
              input.forward = d > 3 ? 1 : d < 1.6 ? -0.7 : 0
              input.side = Math.sin(b.age * 0.92) * 0.7
              if (
                d < 6 &&
                h.stamina > 41 &&
                (!guard || guard.wind > 0.63) &&
                Math.sin(b.age * 2.4) > 0.81 &&
                b.won < b.c.goal - 3
              )
                b.action('strike', 0)
              return Math.atan2(h.x - enemy.x, h.z - enemy.z)
            }
            if (sweep) window.game.orbit(true, duration > 5000 ? defend : undefined)
            const long = []
            const obs = new PerformanceObserver((l) => {
              for (const e of l.getEntries())
                long.push([Math.round(e.duration), e.scripts?.[0]?.sourceFunctionName || 'frame'])
            })
            if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'))
              obs.observe({ type: 'long-animation-frame' })
            const gl = document.getElementById('world').getContext('webgl2')
            const pixel = new Uint8Array(4)
            // Bound GPU queue skew at both ends of the moving interval.
            const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
            const before = performance.now()
            drain()
            const leadingDrain = +(performance.now() - before).toFixed(1)
            window.game.passTimings?.reset()
            let frames = [],
              previous = performance.now(),
              start = previous
            await new Promise((done) =>
              requestAnimationFrame(function frame() {
                let t = performance.now()
                frames.push(t - previous)
                previous = t
                if (t - start < duration) requestAnimationFrame(frame)
                else done()
              }),
            )
            const end = performance.now()
            drain()
            const trailingDrain = +(performance.now() - end).toFixed(1)
            const flushedFps = +((1000 * frames.length) / (performance.now() - start)).toFixed(1)
            obs.disconnect()
            if (sweep) window.game.orbit(false)
            frames = frames.slice(1)
            frames.sort((a, b) => a - b)
            const pct = (p) => +frames[Math.floor((frames.length - 1) * p)].toFixed(1)
            return {
              timings: window.game.passTimings?.report(),
              frames: frames.length,
              flushedFps,
              leadingDrain,
              trailingDrain,
              fps: +((1000 * frames.length) / frames.reduce((a, b) => a + b, 0)).toFixed(1),
              medianMs: pct(0.5),
              p95Ms: pct(0.95),
              p99Ms: pct(0.99),
              worstMs: pct(1),
              long,
              callsOver13: window.longCalls,
              over33: frames.filter((f) => f > 33).length,
              over50: frames.filter((f) => f > 50).length,
            }
          },
          { duration, sweep },
        )
        if (profile) {
          const info = await profile.send('Profiler.stop')
          await writeFile('review/cpu.json', JSON.stringify(info.profile))
          if (only || i === 2) await profile.detach()
        }
        await page.keyboard.up('f')
        await page.keyboard.up('d')
        const r = await report()
        if (quality === 'max') {
          assert.deepEqual(r.size, opened.size)
          assert.deepEqual(r.render, opened.size)
        }
        const gates = {
          playable:
            r.state === 'play' && r.scene === i && r.hp > 0 && r.age > initial.age + duration / 1800,
          tail: result.p99Ms <= (quality === 'fast' ? 8.33 : 16.67),
          jitter: result.p95Ms <= 1.35 * result.medianMs,
          noStall: !result.over33,
          noNewShaders: r.diagnostics.shaders === initialShaders,
          textureBudget: r.diagnostics.estimatedTextureMiB < 400,
        }
        measured.push({ ...r, ...result, gates })
        console.log('measured', JSON.stringify(measured.at(-1)))
      } else {
        if (legacy) assert.equal(initial.diagnostics.preparation.maps, i + 1)
        console.log('Verified phase', i + 1, initial.quality, initial.size, initial.tri)
      }
      if (!bench && i === 1) {
        // A spatial voice can be scheduled before the synchronized score
        // starts. Check both on the audio clock, including after a scene cut.
        await page.waitForFunction(
          () => {
            const { audio } = window.game.report()
            return audio.spatial > 0 && audio.score && audio.state === 'running'
          },
          null,
          { timeout: 8000 },
        )
        assert.ok((await report()).audio.score)
      }
      await shot('act' + i)
    }
    if (bench)
      await writeFile(
        'review/benchmark-' +
          quality +
          (uncap ? '-uncapped' : '') +
          (monitor ? '-monitor' : '') +
          (sweep ? '-sweep' : '') +
          modes.map((s) => '-' + s).join('') +
          (only ? '-' + only : '') +
          '.json',
        JSON.stringify(
          {
            url: remote || 'local',
            bundle: entry,
            viewport: page.viewportSize(),
            quality,
            uncap,
            chrome: browser.version(),
            duration,
            sweep,
            initialShaders,
            measured,
          },
          null,
          2,
        ),
      )
    if (strict)
      for (const phase of measured)
        assert.ok(Object.values(phase.gates).every(Boolean), JSON.stringify(phase.gates))
  }
  assert.deepEqual(responseErrors, [])
  if (errors.length) throw Error(errors.length + ' browser errors')
  if (!bench) await shots.publish()
} finally {
  await browser?.close()
  server.close()
}
