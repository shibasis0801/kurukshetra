// Run serially under the worker GPU lease. Every sample launches a fresh Chrome profile.
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const main = (await readFile('dist/index.html', 'utf8')).match(/main-([A-Z0-9]+)\.js/)
assert.ok(main, 'Build the game before running the qualification suite')
const root = 'review/builds/' + main[1]
await mkdir(root, { recursive: true })
const dir = await mkdtemp(root + '/sweeps-')
const trials = []
console.log('Saving qualification runs to', dir)
for (let trial = 1; trial <= 3; trial++)
  for (const preset of ['fast', 'auto'])
    for (let phase = 0; phase < 3; phase++) {
      const result = spawnSync(
        process.execPath,
        [
          'tools/check.mjs',
          'bench',
          preset,
          'monitor',
          'uncapped',
          'sweep',
          'minute',
          'phase=' + phase,
          ...(process.argv.includes('speakerless') ? ['speakerless'] : []),
        ],
        { stdio: 'inherit', timeout: 160000 },
      )
      if (result.error) throw result.error
      assert.equal(result.status, 0, 'Incomplete sweep')
      const f = 'review/benchmark-' + preset + '-uncapped-monitor-sweep-phase=' + phase + '.json'
      const raw = await readFile(f, 'utf8'),
        report = JSON.parse(raw)
      assert.equal(report.bundle, main[0], 'Build changed during qualification')
      assert.equal(report.duration, 60000)
      assert.equal(report.measured.length, 1)
      const m = report.measured[0]
      assert.equal(m.scene, phase)
      const file = trial + '-' + preset + '-' + phase + '.json'
      await writeFile(dir + '/' + file, raw)
      const failed = Object.keys(m.gates).filter((k) => !m.gates[k])
      trials.push({ file, renderer: m.renderer, flushedFps: m.flushedFps, p99: m.p99Ms, failed })
      await writeFile(dir + '/summary.json', JSON.stringify({ bundle: main[0], trials }, null, 2))
    }
const failures = trials.filter((t) => t.failed.length)
console.log('Qualification failures', failures)
if (failures.length) process.exitCode = 1
