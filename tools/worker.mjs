// Event-driven local source mirror. Compilation and the preview stay on the worker.
import { readdirSync, statSync, watch } from 'node:fs'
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
// Respect the configured SSH connection, including shared worker sessions.
const ssh = [
  '-oBatchMode=yes',
  '-oConnectTimeout=8',
  '-oServerAliveInterval=10',
  '-oServerAliveCountMax=3',
]
const sources = ['src', 'public', 'tools', 'assets', 'index.html', 'package.json', 'package-lock.json']
// macOS can deliver sibling directory events to these watchers. A screenshot,
// benchmark report or Git update should not start a build on the play machine.
function sourceStamp() {
  const files = []
  for (const root of sources) {
    const s = statSync(root, { bigint: true })
    if (!s.isDirectory()) {
      files.push([root, s.size.toString(), s.mtimeNs.toString()])
      continue
    }
    for (const name of readdirSync(root, { recursive: true }).sort()) {
      if (name.endsWith('.log') || name.endsWith('.DS_Store')) continue
      const path = root + '/' + name
      const file = statSync(path, { bigint: true, throwIfNoEntry: false })
      if (file?.isFile()) files.push([path, file.size.toString(), file.mtimeNs.toString()])
    }
  }
  return JSON.stringify(files)
}
let builtStamp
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
    const current = sourceStamp()
    if (current === builtStamp) return
    await run('rsync', [
      '-a',
      '-e',
      'ssh ' + ssh.join(' '),
      '--exclude=.DS_Store',
      '--exclude=*.log',
      ...sources,
      host + ':' + dir + '/',
    ])
    const result = await run('ssh', [
      ...ssh,
      host,
      'cd ' +
        dir +
        ' && export PATH=/opt/homebrew/opt/node@24/bin:/opt/homebrew/bin:/usr/local/bin:$PATH && npm run build',
    ])
    builtStamp = current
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
  for (const f of sources) watch(f, { recursive: true }, () => queue())
}
await build()
