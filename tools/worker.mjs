// Event-driven local source mirror. Compilation and the preview stay on the worker.
import { watch } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const run = promisify(execFile)
const host = process.env.BUILD_HOST || 'm1-worker',
  dir = process.env.BUILD_DIR
if (
  !/^[a-zA-Z0-9_.-]+$/.test(host) ||
  !/^[\w./-]+$/.test(dir || '') ||
  !dir.startsWith('/') ||
  dir.length < 12
)
  throw Error('Set BUILD_DIR to a dedicated absolute worker checkout')
const ssh = [
  '-S',
  'none',
  '-oBatchMode=yes',
  '-oConnectTimeout=8',
  '-oServerAliveInterval=10',
  '-oServerAliveCountMax=3',
]
let pending = false,
  busy = false,
  timeout
const loop = process.argv.includes('--watch')
function queue(ms = 850) {
  pending = true
  clearTimeout(timeout)
  timeout = setTimeout(build, ms)
}
async function build() {
  if (busy) return
  busy = true
  pending = false
  try {
    await run('rsync', [
      '-a',
      '-e',
      'ssh ' + ssh.join(' '),
      '--exclude=.DS_Store',
      '--exclude=*.log',
      'src',
      'public',
      'tools',
      'assets',
      'index.html',
      'package.json',
      'package-lock.json',
      host + ':' + dir + '/',
    ])
    const result = await run('ssh', [
      ...ssh,
      host,
      'cd ' +
        dir +
        ' && export PATH=/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH && npm run build',
    ])
    console.log(new Date().toISOString(), result.stdout.trim().split('\n').at(-1))
  } catch (e) {
    console.error(e.stderr || e.message)
    if (loop && [12, 30, 35, 255].includes(e.code)) queue(4000)
    if (!loop) process.exitCode = 1
  } finally {
    busy = false
    if (pending) queue(1250)
  }
}
if (loop) {
  for (const f of ['src', 'public', 'tools', 'assets', 'index.html', 'package.json', 'package-lock.json'])
    watch(f, { recursive: true }, () => queue())
}
await build()
