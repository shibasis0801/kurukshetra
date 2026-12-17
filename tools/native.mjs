// Any LLVM build with the Wasm target and wasm-ld works. Emscripten
// supplies a matching pair. The normal JS build uses the checked-in result.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const llvm =
  process.env.WASM_LLVM_BIN || execFileSync('em-config', ['LLVM_ROOT'], { encoding: 'utf8' }).trim()
const temp = mkdtempSync(join(tmpdir(), 'kuru-'))
try {
  const output = join(temp, 'ranks.wasm')
  execFileSync(
    join(llvm, 'clang++'),
    [
      '--target=wasm32',
      '-std=c++23',
      '-O3',
      '-msimd128',
      '-nostdlib',
      '-fno-exceptions',
      '-fno-rtti',
      '-fno-builtin',
      '-Wall',
      '-Wextra',
      '-Werror',
      '-Wl,--no-entry,--export-memory,--strip-all',
      'src/ranks.cpp',
      '-o',
      output,
    ],
    { stdio: 'inherit' },
  )
  const bytes = readFileSync(output)
  const module = await WebAssembly.compile(bytes)
  assert.deepEqual(WebAssembly.Module.imports(module), [])
  const path = 'src/ranks.wasm'
  if (process.argv.includes('--check')) assert.deepEqual(bytes, readFileSync(path))
  else writeFileSync(path, bytes)
  console.log('C++ ranks', bytes.length, 'bytes')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
