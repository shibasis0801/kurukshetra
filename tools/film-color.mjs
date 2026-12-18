// Compare the shipping display curve with its 3D texture on 131,072 HDR colours.
// Run from the directory containing package.json with Chrome installed.
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  const grade = readFileSync('src/film.js', 'utf8').match(/const gradeShader\s*=\s*`([\s\S]*?)`/)[1]
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID/.test(m.text())) errors.push(m.text().slice(0, 300))
  })
  const { outputFiles } = await build({
    write: false,
    bundle: true,
    stdin: {
      resolveDir: process.cwd(),
      contents: `
  import * as T from 'three'
  import { filmColor, sampleFilm } from './src/film-color.js'
  const grade=${JSON.stringify(grade)}
  const gl = new T.WebGLRenderer({antialias:false,alpha:false})
  gl.setSize(512,256)
  const scene=new T.Scene(), cam=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2))
  scene.add(mesh)
  const color=filmColor(gl,scene,cam,mesh,grade)
  mesh.material = new T.ShaderMaterial({
    toneMapped:false,depthWrite:false,depthTest:false,
    uniforms:{toneMappingExposure:{value:1},...color.uniforms},
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: grade+sampleFilm+\`
      void main(){
        vec2 uv=gl_FragCoord.xy/vec2(512.,256.);
        vec3 dye=.53+.47*cos(6.283185*(uv.y*4.+vec3(0.,.333,.667)));
        dye=mix(vec3(1.),dye,floor(uv.y*4.)/3.);
        float ev=(exp2(uv.x*14.)-1.)/256.;
        gl_FragColor=vec4(filmSample(ev*dye),1.);
      }\`
  })
  const check=active=>{
    color.select(active)
    gl.render(scene,cam)
    const g=gl.getContext(), data = new Uint8Array(512*256*4)
    g.readPixels(0,0,512,256,g.RGBA,g.UNSIGNED_BYTE,data)
    if(g.getError())throw Error('Readback failed')
    return data
  }
  const a=check(false),b=check(true),d=[]
  for(let i=0;i<a.length;i++)if((i%4)!==3)d.push(Math.abs(a[i]-b[i]))
  d.sort((a,b)=>a-b)
  window.result={bytes:color.bytes,samples:d.length/3,meanDelta:d.reduce((sum,x)=>sum+x,0)/d.length,p99:d[Math.floor(d.length*.99)],max:d.at(-1),white:b[511*4],black:b[0]}
 `,
    },
  })
  await page.addScriptTag({ content: outputFiles[0].text })
  const result = await page.evaluate(() => window.result)
  console.log('AgX comparison', result)
  assert.deepEqual(errors, [])
  assert.ok(
    result?.bytes === 64 ** 3 * 8 &&
      result.max <= 3 &&
      result.white > 235 &&
      result.black < 5 &&
      result.p99 <= 1,
  )
  await page.close()
} finally {
  await browser.close()
}
