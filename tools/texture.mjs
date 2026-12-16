import sharp from 'sharp'
import fs from 'node:fs/promises'
sharp.concurrency(1)
sharp.cache(false)
import {maps,colors} from '../src/materials.js'
import {pathToFileURL} from 'node:url'
export async function inspect(path, crop=false){
 const image=sharp(path)
 const data=await (crop ? image.extract({left:288,top:160,width:256,height:256}) : image.resize(96,96,{fit:'fill'})).removeAlpha().raw().toBuffer()
 let n=data.length/3,r=0,g=0,b=0,xx=0,yy=0,s=0
 for(let i=0;i<data.length;i+=3){
  let x=data[i],y=data[i+1],z=data[i+2]
  r+=x;g+=y;b+=z;xx+=(x-y)**2;yy+=(z-y)**2;s+=x*x+y*y+z*z
 }
 r/=n;g/=n;b/=n
 const chroma=(xx+yy)/n-(r-g)**2-(b-g)**2
 const variance=s/n-r*r-g*g-b*b
 // The original packed road scan has neutral blue and decorrelated channels.
 const wrong=(b>184&&Math.abs(g-128)<40&&Math.abs(r-128)<41&&b>g+35)||
   (b>r+5&&Math.abs(g-128)<36&&chroma>240&&chroma>variance*.58)
 return {chroma,wrong}
}
export async function checkSlots(){
 for(const k of colors){
  const path='public/art/'+maps[k]
  if((await inspect(path)).wrong)throw Error('Non-colour channels in '+k+' · '+path)
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 await checkSlots()
 if(process.argv.includes('compare')){
  const original=process.argv.at(-1), current='public/art/'+maps.soilMap
  if(!(await inspect(original)).wrong)throw Error('Road guard missed old material')
  const before=(await inspect(original,true)).chroma,after=(await inspect(current,true)).chroma
  console.log({before,after,reduction:1-after/before})
  if(after>before*.4)throw Error('Road chroma regression')
 }
 if(process.argv.includes('source')) {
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

}
}
