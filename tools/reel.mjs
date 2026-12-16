import { writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Normal game input in a fresh browser context. The recorder sees only the
// WebGL canvas and game mix. No desktop, microphone or other audio is read.
export async function film(page, shot, report, folder) {
  const parts = []
  for (let role = 0; role < 4; role++) {
    if (role) {
      await page.reload()
      await page.waitForFunction(() => window.game?.ready)
    }
    await page.locator('#enter').click()
    await page.locator('[data-role="' + role + '"]').click()
    await wait(580)
    await shot('portrait-' + role)
    await page.locator('#begin').click()
    const phase = [0, 0, 1, 2][role]
    if (phase) await page.keyboard.press(String(phase + 1))
    await page.waitForFunction(() => window.game.report().audio?.decoded === 16)
    await page.waitForFunction(
      () => {
        const g = window.game.report()
        return g.distance && g.distance < 9
      },
      null,
      { timeout: 25000 },
    )
    await page.mouse.wheel(0, -455)
    await page.evaluate(() => {
      const stream = window.game.recordStream()
      const type = ['video/webm;codecs=vp8,opus', 'video/webm'].find((s) =>
        MediaRecorder.isTypeSupported(s),
      )
      const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 14000000 })
      const data = []
      recorder.ondataavailable = (e) => data.push(e.data)
      window.stopFilm = () =>
        new Promise((resolve, reject) => {
          recorder.onstop = () => {
            stream.getTracks().forEach((t) => t.stop())
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result.split(';base64,').at(-1))
            reader.onerror = reject
            reader.readAsDataURL(new Blob(data, { type }))
          }
          recorder.stop()
        })
      recorder.start()
    })
    await wait(378)
    await page.keyboard.down('w')
    await wait(439)
    await page.keyboard.up('w')
    await page.keyboard.down('c')
    await wait(382)
    await page.keyboard.up('c')
    await page.keyboard.down('f')
    await wait(1130)
    await page.keyboard.up('f')
    await wait(336)
    await page.keyboard.press('v')
    await wait(1134)
    await page.keyboard.down('a')
    await page.keyboard.press('Space')
    await wait(377)
    await page.keyboard.up('a')
    await page.keyboard.down('f')
    await wait(1333)
    await page.keyboard.up('f')
    const path = folder + '/film-' + role + '.webm'
    const bytes = Buffer.from(await page.evaluate(() => window.stopFilm()), 'base64')
    await writeFile(path, bytes)
    const r0 = await report()
    console.log('Output', bytes.length, r0.age, r0.render)
    assert.ok(bytes.length > 100000)
    parts.push("file 'film-" + role + ".webm'")
    let r = await report()
    assert.equal(r.scene, phase)
    assert.equal(r.state, 'play')
    console.log('Recorded', r.fighter, r.render, r.audio?.decoded, bytes.length)
  }
  await writeFile(folder + '/clips.txt', parts.join('\n') + '\n')
  const result = spawnSync(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-threads',
      '2',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      folder + '/clips.txt',
      '-vf',
      'fps=30,format=yuv420p',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '18',
      '-threads',
      '2',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      folder + '/Kurukshetra.mp4',
    ],
    { stdio: 'inherit' },
  )
  assert.equal(result.status, 0)
}
