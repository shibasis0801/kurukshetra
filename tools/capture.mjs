import { mkdir, readFile, writeFile, rename, symlink, mkdtemp } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
// Preserve the JPEG bitstream and pixel dimensions. Every file includes the
// release identifier as a JPEG comment, even after copying out of this folder.
export async function capture(entry, mode) {
  if (!/^main-[A-Z0-9]+\.js$/.test(entry)) throw Error('Unknown build')
  const tag = entry.slice(5, -3)
  const root = 'review/builds/' + tag
  await mkdir(root, { recursive: true })
  const folder = await mkdtemp(root + '/' + mode + '-')
  const records = {}
  async function image(name, bytes) {
    if (bytes.readUInt16BE(0) !== 0xffd8) throw Error('JPEG required')
    const mark = Buffer.from('Kurukshetra ' + entry + ' ' + name)
    const h = Buffer.from([255, 254, 0, 0])
    h.writeUInt16BE(mark.length + 2, 2)
    const data = Buffer.concat([bytes.subarray(0, 2), h, mark, bytes.subarray(2)])
    const { width, height } = await sharp(data).metadata()
    let clipped = 0
    if (/^(play|clash|act[012])$/.test(name)) {
      const rgb = await sharp(data).removeAlpha().toColourspace('srgb').raw().toBuffer()
      for (let j = 0; j < rgb.length; j += 3)
        if (Math.min(rgb[j], rgb[j + 1], rgb[j + 2]) >= 250) clipped++
      clipped /= width * height
      console.log(name, 'clipped white', (clipped * 100).toFixed(4) + '%')
      if (clipped >= 0.02) throw Error('Clipped highlights ' + name + ' ' + clipped)
    }
    const file = name + '.jpg'
    await writeFile(folder + '/' + file, data)
    records[file] = { width, height, clipped, sha256: createHash('sha256').update(data).digest('hex') }
  }
  async function publish() {
    const source = await readFile('dist/index.html', 'utf8')
    if (!source.includes(entry)) throw Error('Build changed mid-run')
    for (const [file, r] of Object.entries(records)) {
      const data = await readFile(folder + '/' + file)
      if (
        !data.subarray(0, 96).includes(entry) ||
        createHash('sha256').update(data).digest('hex') !== r.sha256
      )
        throw Error('Stale capture ' + file)
    }
    await writeFile(folder + '/captures.json', JSON.stringify({ entry, mode, records }, null, 2))
    const ptr = 'review/.' + mode + '-' + process.pid
    await symlink(folder.slice(7), ptr)
    await rename(ptr, 'review/current-' + mode)
    console.log('Verified captures', entry, mode, Object.keys(records).length, folder)
  }
  return { image, publish, folder }
}
