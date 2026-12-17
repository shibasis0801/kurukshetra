import { checkSlots } from './texture.mjs'
import { build } from 'esbuild'
import { cp, rm, rename, readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
await checkSlots()
await rm('.stage', { recursive: true, force: true })
const include = (name) => !name.endsWith('/sandfine.jpg') && !name.endsWith('-8k.jpg')
await cp('public', '.stage', { recursive: true, filter: include })
const markup = await readFile('index.html', 'utf8')
const hash = createHash('sha256').update(markup)
for (const file of (await readdir('public', { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && include('/' + f.name))
  .map((f) => path.join(f.parentPath, f.name))
  .sort()) {
  hash.update(file).update(await readFile(file))
}
const version = hash.digest('hex').slice(0, 16)
const worker = await build({
  entryPoints: ['src/prepare.js'],
  bundle: true,
  minify: true,
  entryNames: '[name]-[hash]',
  target: 'es2022',
  format: 'esm',
  outdir: '.stage',
  loader: { '.bin': 'binary' },
  metafile: true,
})
const workerName = path.basename(Object.keys(worker.metafile.outputs)[0])
const output = await build({
  define: { __FIELD_WORKER__: JSON.stringify(workerName) },
  banner: { js: '/* ' + version + ' */' },
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  entryNames: '[name]-[hash]',
  target: 'es2022',
  format: 'esm',
  outdir: '.stage',
  loader: { '.bin': 'binary', '.wasm': 'binary' },
  metafile: true,
})
const js = Object.keys(output.metafile.outputs).find((x) => x.endsWith('.js'))
await writeFile(
  '.stage/index.html',
  markup
    .replace('src/main.js', path.basename(js))
    .replace('href="game.css"', 'href="game.css?v=' + version + '"'),
)
const assets = {}
for (const name of await readdir('.stage', { recursive: true, withFileTypes: true })) {
  if (!name.isFile()) continue
  const file = path.join(name.parentPath, name.name)
  const data = await readFile(file)
  if (data.length > 24 * 1024 * 1024) throw Error('Asset too large ' + file)
  assets[path.relative('.stage', file)] = {
    bytes: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
  }
}
await writeFile('.stage/assets.json', JSON.stringify(assets))
await rm('.previous', { recursive: true, force: true })
await rename('dist', '.previous').catch((e) => {
  if (e.code !== 'ENOENT') throw e
})
await rename('.stage', 'dist')
console.log(
  'Built',
  js,
  Object.keys(assets).length,
  'files',
  Math.round(Object.values(assets).reduce((n, x) => n + x.bytes, 0) / 1e5) / 10,
  'MB',
)
