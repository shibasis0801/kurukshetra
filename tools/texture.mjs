import sharp from 'sharp'
import fs from 'node:fs/promises'
sharp.concurrency(1)
sharp.cache(false)
for (const name of ['brown_mud_dry', 'rough_linen', 'wood', 'earth-normal']) {
  let input = 'review/hd/' + name + '.jpg',
    out = 'public/art/' + name + '-8k.jpg'
  if (!(await fs.stat(input).catch(() => null))) continue
  const image = sharp(input)
  const m = await image.metadata()
  if (m.width < 8192) throw Error('Insufficient input resolution')
  const info = await image
    .resize(8192, 8192, { fit: 'fill' })
    .jpeg({
      quality: name === 'earth-normal' ? 84 : 87,
      chromaSubsampling: name === 'earth-normal' ? '4:4:4' : '4:2:0',
    })
    .toFile(out)
  console.log(name, info.width, info.height, info.size)
  if (info.size > 24500000)
    await sharp(input).resize(8192, 8192, { fit: 'fill' }).jpeg({ quality: 79 }).toFile(out)
}
